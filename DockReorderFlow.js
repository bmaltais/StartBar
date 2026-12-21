// What happens between dropping a label and the Dock showing the new order (docs/SPEC.md "Workspace Sections";
// design decision 14): read the facts, refuse or renumber, then move what follows the workspaces. No Quickshell or
// QML imports, so the same file loads as a JS import inside the shell and via `require` (test/qmlimport.js) under Node.
// ReorderRunner.qml runs the commands this asks for and sends back what they printed; DockWorkspaceOrder.js holds the
// rules and the commands.
//
//   idle --drop--> facts --facts--> running --ran "ok"--> layouts --layouts--> refresh --refreshed--> settle --settled--> idle
//                                      |
//                                      +--ran, no answer--> verify --facts--> (as "ok" when the renumbering happened)
//
// A refusal or an error in `facts` or `running` goes back to idle having changed nothing. Hyprland not answering the
// renumbering says nothing about whether it ran (the answer may be lost after the work was done), so `verify` reads the
// facts again and compares them with the first ones (DockWorkspaceOrder.outcome). Each phase has its own guard
// (`GUARD_MS`): a `timeout` ends the phase, so a command that never answers cannot keep the Dock's rows frozen, and the
// flow goes on from there; only the layout files' script is never aborted, since it must not stop between two moves: past its guard the flow goes on,
// `saving` stays set until the script answers (a new drop is refused meanwhile, and a late failure is still said). The
// Dock's rows are held from the drop until the phase is idle again (`busy`).
//
// `transition(state, event)` returns `{ state, effects, timers }`. An effect is one of
//   { type: "read", path }       run `factsCommand`, then send { type: "facts", text } (in `facts` and in `verify`)
//   { type: "reorder", argv }    run it, then send { type: "ran", text } (what it printed)
//   { type: "pins", path }       write the `rotateWorkspacePins` intent
//   { type: "layouts", argv }    run it, then send { type: "layouts", ok, detail } (`detail` the reason when not ok)
//   { type: "refresh" }          run `refreshCommand`, then send { type: "refreshed" }
//   { type: "notice", text }     tell the user, briefly
//   { type: "abort" }            stop every command still running
// `timers` maps "guard" to the milliseconds to wait (restarts it) or "stop", and "settle" to "start" or "stop"; one not
// named is left alone.

.import "DockWorkspaceOrder.js" as Order
.import "DockLayoutFiles.js" as LayoutFiles
.import "HyprlandScript.js" as Script

// How long the Dock waits after the last command for Hyprland's events about the renumbering to arrive before it draws again.
var SETTLE_MS = 500;
// The longest each phase may take. The reorder script has its own 5 s limit and the refresh its 3 s (`refreshCommand`), the
// layout script's writes 3 s each; the facts are read in well under 1 s.
var GUARD_MS = { facts: 5000, running: 8000, verify: 5000, layouts: 10000, refresh: 5000, settle: SETTLE_MS + 2000 };

var UNKNOWN = "Hyprland did not answer; check whether the workspaces were reordered";
var LAYOUTS_SLOW = "Workspaces were reordered; saving their layout modes is taking long";
var STILL_SAVING = "Still saving the layout modes of the last reorder";
var LAYOUTS_FAILED = "Workspaces were reordered, but their saved layout modes could not be updated";

function initial() {
  return { phase: "idle", path: [], files: {}, before: null, saving: false };
}

function busy(state) {
  return state.phase !== "idle";
}

// The command that prints what the refusals and the rest need, one block after another, each after a line `@@name`:
// `workspaces` and `clients` (hyprctl -j), `merged` (Omarchy's workspaces-merged at `mergedPath`) and a `layout <id>`
// block for each of the path's ids, and `default`, whose layout file exists. Ids are arguments, not script text.
function factsCommand(path, mergedPath) {
  var script = "dir=\"${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/workspace-layouts\"\n"
    + "printf '\\n@@workspaces\\n'; hyprctl -j workspaces 2>/dev/null\n"
    + "printf '\\n@@clients\\n'; hyprctl -j clients 2>/dev/null\n"
    + "printf '\\n@@merged\\n'; cat -- \"$1\" 2>/dev/null\n"
    + "shift\n"
    + "for id in default \"$@\"; do\n"
    + "  [ -f \"$dir/$id.lua\" ] && { printf '\\n@@layout %s\\n' \"$id\"; cat -- \"$dir/$id.lua\"; }\n"
    + "done\n"
    + "printf '\\n@@end\\n'";
  return Script.argv(script, [String(mergedPath || "")].concat((path || []).map(String)));
}

// The text `factsCommand` printed as { workspacesJson, clientsJson, mergedText, files, complete }. `files` is the
// shape DockWorkspaceOrder.reorderScript takes ({ "<id>": text, default: text }); `complete` says the output got to its
// end, so a script cut short is not read as a Hyprland with no workspaces.
function parseFacts(text) {
  var out = { workspacesJson: "", clientsJson: "", mergedText: "", files: {}, complete: false };
  var all = "\n" + String(text || "");
  var marker = /\n@@([a-z]+)(?: ([0-9a-z]+))?\n/g;
  var found = [];
  var hit;
  while ((hit = marker.exec(all)) !== null) found.push({ name: hit[1], id: hit[2], from: marker.lastIndex, at: hit.index });
  for (var i = 0; i < found.length; i++) {
    var body = all.slice(found[i].from, i + 1 < found.length ? found[i + 1].at : all.length);
    if (found[i].name === "workspaces") out.workspacesJson = body;
    else if (found[i].name === "clients") out.clientsJson = body;
    else if (found[i].name === "merged") out.mergedText = body;
    else if (found[i].name === "layout" && found[i].id) out.files[found[i].id] = body;
    else if (found[i].name === "end") out.complete = true;
  }
  return out;
}

// What Omarchy's bar needs to be told once the layout files are in place, so it reads the modes again. Quiet when the
// shell is not there to answer.
function refreshCommand() {
  return Script.argv("timeout 3 omarchy-shell -q omarchy.workspaces refresh >/dev/null 2>&1; exit 0");
}

// The last line a command printed.
function lastLine(text) {
  var lines = String(text || "").split("\n").map(function (line) { return line.trim(); }).filter(function (line) { return line.length > 0; });
  return lines.length > 0 ? lines[lines.length - 1] : "";
}

// The state in `phase` (the same path, files and first look at Hyprland), the effects to run, and the guard of that phase.
function step(state, phase, effects, timers) {
  return {
    state: { phase: phase, path: state.path, files: state.files, before: state.before },
    effects: effects || [],
    timers: Object.assign({ guard: GUARD_MS[phase] }, timers || {}),
  };
}

function stay(state) {
  return { state: state, effects: [], timers: {} };
}

function notice(text) {
  return { type: "notice", text: text };
}

// The whole flow is idle again, the rows are free; `effects` say what to tell the user.
function done(effects, timers) {
  return { state: initial(), effects: effects || [], timers: Object.assign({ guard: "stop", settle: "stop" }, timers || {}) };
}

// Hyprland has been renumbered: the Pins follow, then the layout files, then Omarchy's bar.
function renumbered(state) {
  var script = LayoutFiles.layoutScript(Order.layoutMoves(state.path, state.files));
  var effects = [{ type: "pins", path: state.path }];
  if (script) {
    effects.push({ type: "layouts", argv: script });
    return step(state, "layouts", effects);
  }
  effects.push({ type: "refresh" });
  return step(state, "refresh", effects);
}

// The renumbering did not answer: look again at what Hyprland has.
function verify(state, effects) {
  return step(state, "verify", (effects || []).concat([{ type: "read", path: state.path }]));
}

// `advance`, plus what outlives a phase: `saving`, from the layout script's start until it answers.
function transition(state, event) {
  if (event.type === "drop" && state.phase === "idle" && state.saving) return { state: state, effects: [notice(STILL_SAVING)], timers: {} };
  var answered = event.type === "layouts";
  var result = answered && state.phase !== "layouts" ? late(state, event) : advance(state, event);
  var started = result.effects.some(function (effect) { return effect.type === "layouts"; });
  var saving = started || (state.saving && !answered);
  if (result.state.saving !== saving) result.state = Object.assign({}, result.state, { saving: saving });
  return result;
}

// The layout script's answer after its guard ran out: the bar reads the modes again, a failure is still said.
function late(state, event) {
  if (!state.saving) return stay(state);
  var effects = event.ok ? [{ type: "refresh" }] : [notice(layoutsFailed(event)), { type: "refresh" }];
  return { state: state, effects: effects, timers: {} };
}

function layoutsFailed(event) {
  return LAYOUTS_FAILED + (event.detail ? " (" + event.detail + ")" : "");
}

function advance(state, event) {
  var phase = state.phase;
  if (event.type === "timeout") {
    if (phase === "idle") return stay(state);
    var abort = { type: "abort" };
    if (phase === "facts") return done([abort, notice("Reading Hyprland took too long, nothing was changed")]);
    if (phase === "running") return verify(state, [abort]);
    if (phase === "verify") return done([abort, notice(UNKNOWN)]);
    // Never aborted: the script must not stop between two moves. Whatever it does, the flow goes on.
    if (phase === "layouts") return step(state, "refresh", [notice(LAYOUTS_SLOW), { type: "refresh" }]);
    if (phase === "refresh") return step(state, "settle", [abort], { settle: "start" });
    return done([abort]);
  }
  if (event.type === "drop" && phase === "idle") {
    var path = Array.isArray(event.path) ? event.path : [];
    if (path.length < 2) return stay(state);
    return step({ path: path, files: {}, before: null }, "facts", [{ type: "read", path: path }]);
  }
  if (event.type === "facts" && phase === "facts") {
    var facts = parseFacts(event.text);
    if (!facts.complete || facts.workspacesJson.trim() === "") return done([notice("Hyprland did not answer, nothing was changed")]);
    var known = Order.factsOf(facts.workspacesJson, facts.clientsJson, facts.mergedText);
    var why = Order.refusal(state.path, known);
    if (why) return done([notice(why)]);
    var argv = Order.reorderScript(state.path, facts.files, Order.presentIds(state.path, known));
    if (!argv) return done([notice("Nothing to reorder")]);
    var before = Order.snapshotOf(facts.workspacesJson, facts.clientsJson);
    return step({ path: state.path, files: facts.files, before: before }, "running", [{ type: "reorder", argv: argv }]);
  }
  if (event.type === "ran" && phase === "running") {
    var line = lastLine(event.text);
    if (line === "ok") return renumbered(state);
    if (line === "" || line === Order.NO_ANSWER) return verify(state);
    return done([notice("Workspaces were not reordered: " + (line.indexOf("error: ") === 0 ? line.slice(7) : line))]);
  }
  if (event.type === "facts" && phase === "verify") {
    var again = parseFacts(event.text);
    if (!again.complete || again.workspacesJson.trim() === "") return done([notice(UNKNOWN)]);
    var seen = Order.outcome(state.path, state.before, Order.snapshotOf(again.workspacesJson, again.clientsJson));
    if (seen === "done") return renumbered(state);
    if (seen === "untouched") return done([notice("Workspaces were not reordered: Hyprland did not answer")]);
    return done([notice(UNKNOWN)]);
  }
  if (event.type === "layouts" && phase === "layouts") {
    var after = [{ type: "refresh" }];
    if (!event.ok) after.unshift(notice(layoutsFailed(event)));
    return step(state, "refresh", after);
  }
  if (event.type === "refreshed" && phase === "refresh") return step(state, "settle", [], { settle: "start" });
  if (event.type === "settled" && phase === "settle") return done();
  return stay(state);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    GUARD_MS: GUARD_MS, SETTLE_MS: SETTLE_MS, initial: initial, busy: busy, factsCommand: factsCommand, parseFacts: parseFacts,
    refreshCommand: refreshCommand, lastLine: lastLine, transition: transition,
  };
}
