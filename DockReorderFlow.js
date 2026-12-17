// What happens between dropping a label and the Dock showing the new order (docs/SPEC.md "Workspace Sections";
// design decision 14): read the facts, refuse or renumber, then move what follows the workspaces. No Quickshell or
// QML imports, so the same file loads as a JS import inside the shell and via `require` (test/qmlimport.js) under Node.
// ReorderRunner.qml runs the commands this asks for and sends back what they printed; DockWorkspaceOrder.js holds the
// rules and the commands.
//
//   idle --drop--> facts --facts--> running --ran "ok"--> layouts --layouts--> refresh --refreshed--> settle --settled--> idle
//
// A refusal or an error in `facts` or `running` goes back to idle having changed nothing; `timeout` goes back to idle
// from any phase, so a command that never answers cannot keep the Dock's rows frozen. The Dock's rows are held from
// the drop until the phase is idle again (`busy`).
//
// `transition(state, event)` returns `{ state, effects, timers }`. An effect is one of
//   { type: "read", path }       run `factsCommand`, then send { type: "facts", text }
//   { type: "reorder", argv }    run it, then send { type: "ran", text } (what it printed)
//   { type: "pins", path }       write the `rotateWorkspacePins` intent
//   { type: "layouts", argv }    run it, then send { type: "layouts", ok }
//   { type: "refresh" }          run `refreshCommand`, then send { type: "refreshed" }
//   { type: "notice", text }     tell the user, briefly
//   { type: "abort" }            stop every command still running
// `timers` maps "guard" and "settle" to "start" or "stop"; one not named is left alone.

.import "DockWorkspaceOrder.js" as Order
.import "HyprlandScript.js" as Script

// The longest a reorder may hold the Dock's rows. The reorder script has its own 5 s limit; the facts are read in well under 1 s.
var GUARD_MS = 12000;
// How long the Dock waits after the last command for Hyprland's events about the renumbering to arrive before it draws again.
var SETTLE_MS = 500;

function initial() {
  return { phase: "idle", path: [], files: {} };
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
  return Script.argv("omarchy-shell -q omarchy.workspaces refresh >/dev/null 2>&1; exit 0");
}

// The last line a command printed.
function lastLine(text) {
  var lines = String(text || "").split("\n").map(function (line) { return line.trim(); }).filter(function (line) { return line.length > 0; });
  return lines.length > 0 ? lines[lines.length - 1] : "";
}

function step(state, phase, effects, timers) {
  return { state: { phase: phase, path: state.path, files: state.files }, effects: effects || [], timers: timers || {} };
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

function transition(state, event) {
  var phase = state.phase;
  if (event.type === "timeout") {
    if (phase === "idle") return stay(state);
    var early = phase === "facts" || phase === "running";
    return done([{ type: "abort" }].concat(early ? [notice("Reordering took too long, nothing was changed")] : []));
  }
  if (event.type === "drop" && phase === "idle") {
    var path = Array.isArray(event.path) ? event.path : [];
    if (path.length < 2) return stay(state);
    return { state: { phase: "facts", path: path, files: {} }, effects: [{ type: "read", path: path }], timers: { guard: "start" } };
  }
  if (event.type === "facts" && phase === "facts") {
    var facts = parseFacts(event.text);
    if (!facts.complete || facts.workspacesJson.trim() === "") return done([notice("Hyprland did not answer, nothing was changed")]);
    var why = Order.refusal(state.path, Order.factsOf(facts.workspacesJson, facts.clientsJson, facts.mergedText));
    if (why) return done([notice(why)]);
    var argv = Order.reorderScript(state.path, facts.files);
    if (!argv) return done([notice("Nothing to reorder")]);
    return { state: { phase: "running", path: state.path, files: facts.files }, effects: [{ type: "reorder", argv: argv }], timers: {} };
  }
  if (event.type === "ran" && phase === "running") {
    var line = lastLine(event.text);
    if (line !== "ok") {
      var reason = line.indexOf("error: ") === 0 ? line.slice(7) : line || "Hyprland did not answer";
      return done([notice("Workspaces were not reordered: " + reason)]);
    }
    var script = Order.layoutScript(Order.layoutMoves(state.path, state.files));
    var effects = [{ type: "pins", path: state.path }];
    if (script) {
      effects.push({ type: "layouts", argv: script });
      return step(state, "layouts", effects);
    }
    effects.push({ type: "refresh" });
    return step(state, "refresh", effects);
  }
  if (event.type === "layouts" && phase === "layouts") {
    var after = [{ type: "refresh" }];
    if (!event.ok) after.unshift(notice("Workspaces were reordered, but their saved layout modes could not be updated"));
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
