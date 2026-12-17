// Reordering workspaces by dragging a Section's label (StartBar 2.0, `workspaceSections`): which workspaces a drag
// moves, when to refuse it, and the two commands that carry it out. No Quickshell or QML imports, so the same file
// loads as a JS import inside the shell and via `require` (test/qmlimport.js) under Node.
//
// The order of work, for the caller:
//   1. path = reorderPath(visibleIds, fromId, toIndex); [] means the drag is not a reorder.
//   2. facts = factsOf(workspacesJson, clientsJson, mergedText); why = refusal(path, facts); a string is shown, nothing runs.
//   3. run reorderScript(path, files, presentIds(path, facts)): prints one line, `ok` or `error: <reason>`. Hyprland is
//      renumbered or untouched, and untouched when a workspace of the path appeared or went since the facts were read.
//      `error: Hyprland did not answer` (NO_ANSWER) says nothing about what happened: outcome() reads it from a second look.
//   4. only after `ok`: DockSections.rotatePins on the Pins, and run layoutScript(layoutMoves(path, files)).
// `files` is { "<id>": text of workspace-layouts/<id>.lua, default: text of default.lua }, an id that has no file left out.

.import "DockSections.js" as Sections
.import "HyprlandScript.js" as Script

var BLOCK_SIZE = 10;
// Hyprland workspaces are renumbered through an id nobody has: the first free one from here. Omarchy's blocks of ten
// would have to reach 100 monitors to get this far.
var SPARE_FROM = 1000;
var MODES = ["dwindle", "scrolling", "floating"];
// What the reorder command prints when hyprctl said nothing (killed by its timeout, or Hyprland gone).
var NO_ANSWER = "error: Hyprland did not answer";

function blockIndex(id) {
  return Math.floor((id - 1) / BLOCK_SIZE);
}

// The workspaces a drag renumbers: `visibleIds` is the ids the Dock shows in order, the label of `fromId` is dropped
// on the slot `toIndex` of that list. The path is the dragged id first, then each id it passes, in the order it passes
// them (Spacedock's `workspacePath`): [154, 153, 152, 151] for 154 dropped on 151. [] when it is not a reorder: the
// drop is where the label started, an id or index is not in the list, fewer than two ids, ids not strictly rising,
// not all in one Omarchy block, or more than a block.
function reorderPath(visibleIds, fromId, toIndex) {
  var list = Array.isArray(visibleIds) ? visibleIds.map(Sections.idOf) : [];
  var from = list.indexOf(Sections.idOf(fromId));
  if (from < 0 || typeof toIndex !== "number" || toIndex % 1 !== 0 || toIndex < 0 || toIndex >= list.length || toIndex === from) return [];
  var low = Math.min(from, toIndex);
  var span = list.slice(low, Math.max(from, toIndex) + 1);
  if (span.length > BLOCK_SIZE) return [];
  for (var i = 0; i < span.length; i++) {
    if (span[i] === null || (i > 0 && span[i] <= span[i - 1])) return [];
    if (blockIndex(span[i]) !== blockIndex(span[0])) return [];
  }
  return toIndex < from ? span.slice().reverse() : span;
}

// `hyprctl -j workspaces` as { "<id>": { id, name, monitor, special } }. Anything else is skipped.
function parseWorkspaces(json) {
  var out = {};
  var list = [];
  try { list = JSON.parse(String(json || "[]")); } catch (e) { list = []; }
  if (!Array.isArray(list)) return out;
  for (var i = 0; i < list.length; i++) {
    var w = list[i];
    if (!w || typeof w.id !== "number") continue;
    var name = String(w.name === undefined ? "" : w.name);
    out[w.id] = { id: w.id, name: name, monitor: String(w.monitor === undefined ? "" : w.monitor), special: name.indexOf("special:") === 0 };
  }
  return out;
}

// `hyprctl -j clients` as { "<id>": true } for each workspace that has a minimized Window: Omarchy parks it on
// special:minimized and tags it `omarchy-minimized-from-<id>`.
function parseMinimized(json) {
  var out = {};
  var list = [];
  try { list = JSON.parse(String(json || "[]")); } catch (e) { list = []; }
  if (!Array.isArray(list)) return out;
  for (var i = 0; i < list.length; i++) {
    var tags = list[i] && Array.isArray(list[i].tags) ? list[i].tags : [];
    for (var t = 0; t < tags.length; t++) {
      var found = /^omarchy-minimized-from-([0-9]+)$/.exec(String(tags[t]));
      if (found) out[Number(found[1])] = true;
    }
  }
  return out;
}

// `hyprctl -j clients` as { "<address>": workspace id } for every Window on a numbered workspace.
function parsePlaces(json) {
  var out = {};
  var list = [];
  try { list = JSON.parse(String(json || "[]")); } catch (e) { list = []; }
  if (!Array.isArray(list)) return out;
  for (var i = 0; i < list.length; i++) {
    var c = list[i];
    if (c && typeof c.address === "string" && c.workspace && typeof c.workspace.id === "number") out[c.address] = c.workspace.id;
  }
  return out;
}

// What `refusal` needs, from the two hyprctl answers and the text of Omarchy's workspaces-merged file.
function factsOf(workspacesJson, clientsJson, mergedText) {
  return {
    workspaces: parseWorkspaces(workspacesJson),
    minimized: parseMinimized(clientsJson),
    merged: Sections.parseMergedWorkspaces(mergedText),
  };
}

// The ids of `path` that have a workspace in `facts`: what the reorder command checks again just before it renumbers.
function presentIds(path, facts) {
  var known = (facts && facts.workspaces) || {};
  return (Array.isArray(path) ? path : []).filter(function (id) { return own(known, id); });
}

// What the Dock saw of Hyprland: the workspaces and where each Window is. `outcome` compares two of these.
function snapshotOf(workspacesJson, clientsJson) {
  return { workspaces: parseWorkspaces(workspacesJson), places: parsePlaces(clientsJson) };
}

// Whether a reorder whose answer was lost happened: "done", "untouched" or "unknown", from the snapshot before it
// (`before`) and one taken after (`after`). The Windows say it: each on a workspace of the path is either still where it
// was or where the renumbering takes it. With no Window to say it, the set of ids of the path that have a workspace does.
function outcome(path, before, after) {
  if (!validPath(path) || !before || !after) return "unknown";
  var to = {};
  destinations(path).forEach(function (m) { to[m.from] = m.to; });
  var moved = 0;
  var stayed = 0;
  var odd = 0;
  Object.keys(before.places).forEach(function (address) {
    var was = before.places[address];
    if (!own(to, was) || !own(after.places, address)) return;
    var now = after.places[address];
    if (now === to[was]) moved++;
    else if (now === was) stayed++;
    else odd++;
  });
  if (odd > 0 || (moved > 0 && stayed > 0)) return "unknown";
  if (moved > 0) return "done";
  if (stayed > 0) return "untouched";
  var had = presentIds(path, before);
  var expected = had.map(function (id) { return to[id]; });
  var has = presentIds(path, after);
  var same = function (a, b) { return a.length === b.length && a.every(function (id) { return b.indexOf(id) >= 0; }); };
  var changes = !same(had, expected);
  if (changes && same(has, expected)) return "done";
  if (changes && same(has, had)) return "untouched";
  return "unknown";
}

// null when the path may be renumbered, else a short reason for the user. Checked in the order the user would
// understand it; a workspace that does not exist (a Section drawn for a Pin) has nothing to refuse.
function refusal(path, facts) {
  var ids = Array.isArray(path) ? path : [];
  var known = (facts && facts.workspaces) || {};
  var minimized = (facts && facts.minimized) || {};
  var merged = (facts && facts.merged) || {};
  if (ids.length < 2) return "Nothing to reorder";
  var monitor = null;
  for (var i = 0; i < ids.length; i++) {
    var id = ids[i];
    var ws = Object.prototype.hasOwnProperty.call(known, id) ? known[id] : null;
    if (Sections.idOf(id) === null || (ws && ws.special)) return "A special workspace cannot be reordered";
    if (Object.prototype.hasOwnProperty.call(merged, id)) return "Workspace " + id + " is from an unplugged monitor";
    if (Object.prototype.hasOwnProperty.call(minimized, id)) return "Workspace " + id + " has a minimized window";
    if (ws) {
      if (monitor !== null && ws.monitor !== monitor) return "These workspaces are on different monitors";
      monitor = ws.monitor;
    }
  }
  return null;
}

// The mode a saved layout file names ("dwindle", "scrolling", "floating"), or null. The file is Omarchy's:
// `o.workspace_mode({ workspace = "151", mode = "dwindle" })`, or `{ default = "floating" }` for default.lua.
function parseLayoutMode(text) {
  var found = /(?:mode|default) = "(dwindle|scrolling|floating)"/.exec(String(text || ""));
  return found ? found[1] : null;
}

function own(map, key) {
  return !!map && Object.prototype.hasOwnProperty.call(map, key);
}

// The mode every id of the path has now: its own file's, else the default's, else dwindle (Omarchy's default).
function modesOf(path, files) {
  var fallback = parseLayoutMode(own(files, "default") ? files["default"] : "") || "dwindle";
  var modes = {};
  for (var i = 0; i < path.length; i++) modes[path[i]] = (own(files, path[i]) && parseLayoutMode(files[path[i]])) || fallback;
  return modes;
}

// The id each workspace of the path ends up with: the first takes the last id, each other the one before it in the path.
function destinations(path) {
  var out = [];
  for (var i = 0; i < path.length; i++) out.push({ from: path[i], to: path[i === 0 ? path.length - 1 : i - 1] });
  return out;
}

function validPath(path) {
  if (!Array.isArray(path) || path.length < 2 || path.length > BLOCK_SIZE) return false;
  var seen = {};
  for (var i = 0; i < path.length; i++) {
    if (Sections.idOf(path[i]) === null || seen[path[i]]) return false;
    seen[path[i]] = true;
  }
  return true;
}

// The Lua chunk. It is one synchronous call, so no event handler, focus change or new workspace can come between its
// steps. It moves each existing workspace of the path with hl.dsp.workspace.change_id through a spare id, checks every
// step, and on any failure puts everything back in reverse (workspaces, then modes) and answers `error: <reason>`.
// A path id with no workspace (a Section drawn for a Pin) is skipped. `present` is the ids of the path that had a
// workspace when the facts were read: if any workspace of the path has appeared or gone since, nothing is changed. Modes: where the workspace now at an id had
// another mode than the one that id had, `o.workspace_mode` (Omarchy's global, defined once its Hyprland config has
// loaded; `hyprctl eval` reaches it, as omarchy-hyprland-workspace-layout-toggle uses) is called for the new id. Without
// `o` (a bare Hyprland) the modes are left to the layout files.
function chunk(path, modes, present) {
  var moves = destinations(path);
  var lua = [];
  lua.push("return (function()");
  lua.push("local ids = {" + path.join(", ") + "}");
  lua.push("local want = {" + moves.map(function (m) { return "[" + m.to + "] = \"" + modes[m.from] + "\""; }).join(", ") + "}");
  lua.push("local have = {" + moves.map(function (m) { return "[" + m.to + "] = \"" + modes[m.to] + "\""; }).join(", ") + "}");
  lua.push("local expect = {" + path.map(function (id) { return "[" + id + "] = " + (present.indexOf(id) >= 0); }).join(", ") + "}");
  lua.push("local spare = " + SPARE_FROM);
  lua.push("local function exists(id) return hl.get_workspace(tostring(id)) ~= nil end");
  lua.push("while exists(spare) do spare = spare + 1 end");
  lua.push("local done, applied = {}, {}");
  lua.push("local function move(from, to, record)");
  lua.push("  hl.dispatch(hl.dsp.workspace.change_id({ workspace = tostring(from), id = to }))");
  lua.push("  assert(exists(to) and not exists(from), \"workspace \" .. from .. \" did not become \" .. to)");
  lua.push("  if record then done[#done + 1] = { from, to } end");
  lua.push("end");
  lua.push("local function step(from, to)");
  lua.push("  if not exists(from) then return end");
  lua.push("  assert(not exists(to), \"workspace \" .. to .. \" is in the way\")");
  lua.push("  move(from, to, true)");
  lua.push("end");
  lua.push("local function try()");
  lua.push("  for _, id in ipairs(ids) do assert(exists(id) == expect[id], \"workspaces changed since they were read\") end");
  lua.push("  local n = #ids");
  lua.push("  step(ids[1], spare)");
  lua.push("  for i = 2, n do step(ids[i], ids[i - 1]) end");
  lua.push("  step(spare, ids[n])");
  lua.push("  if type(o) == \"table\" and type(o.workspace_mode) == \"function\" then");
  lua.push("    for id, mode in pairs(want) do");
  lua.push("      if mode ~= have[id] then");
  lua.push("        applied[#applied + 1] = id");
  lua.push("        o.workspace_mode({ workspace = tostring(id), mode = mode })");
  lua.push("      end");
  lua.push("    end");
  lua.push("  end");
  lua.push("end");
  lua.push("local ok, err = pcall(try)");
  lua.push("if ok then return \"ok\" end");
  lua.push("for i = #applied, 1, -1 do pcall(o.workspace_mode, { workspace = tostring(applied[i]), mode = have[applied[i]] }) end");
  lua.push("for i = #done, 1, -1 do pcall(move, done[i][2], done[i][1], false) end");
  lua.push("return \"error: \" .. tostring(err):gsub(\"^[^:]*:%d+: \", \"\")");
  lua.push("end)()");
  return lua.join("\n");
}

// The command: `hyprctl repl` runs the chunk and prints what it returns (`hyprctl eval` runs it as well but only ever
// prints "ok", so it cannot carry a refusal back). The command prints one line, `ok` or `error: <reason>`, and exits
// non-zero for the second. null for a path that is not valid, or `present` not a list.
function reorderScript(path, files, present) {
  if (!validPath(path) || !Array.isArray(present)) return null;
  var script = "out=$(timeout 5 hyprctl repl \"$1\" 2>&1); rc=$?\n"
    + "out=${out##*$'\\n'}\n"
    + "[ \"$rc\" = 0 ] && [ \"$out\" = ok ] && { echo ok; exit 0; }\n"
    + "case \"$out\" in 'error: '*) echo \"$out\" ;; '') echo '" + NO_ANSWER + "' ;; *) echo \"error: $out\" ;; esac\n"
    + "exit 1";
  return Script.argv(script, chunk(path, modesOf(path, files), present));
}

// What happens to the layout files when the path is renumbered: for each id, the file `<id>.lua` is rewritten from the
// file of the workspace that moves there, its `workspace = "<old>"` made `workspace = "<id>"`, or deleted when that
// workspace had none. Ids where nothing changes (no file before or after) are left out. [{ id, content }], content
// null for a delete.
function layoutMoves(path, files) {
  if (!validPath(path)) return [];
  var moves = [];
  var all = destinations(path);
  for (var i = 0; i < all.length; i++) {
    var from = all[i].from;
    var to = all[i].to;
    var has = own(files, from) && typeof files[from] === "string";
    if (!has && !(own(files, to) && typeof files[to] === "string")) continue;
    moves.push({ id: to, content: has ? files[from].split("workspace = \"" + from + "\"").join("workspace = \"" + to + "\"") : null });
  }
  moves.sort(function (a, b) { return a.id - b.id; });
  return moves;
}

// The command that applies `layoutMoves`: every new file is written under a hidden name that does not end in `.lua`
// (Omarchy loads each `.lua` in the folder, so a stray copy must never look like one), then moved into place, and a
// deleted one removed. Ids and content are arguments, not script text. Prints `ok`, or `error: <reason>` and exits 1:
// a file that could not be written leaves everything as it was, a move or remove that failed is named (`cannot update
// 153.lua 154.lua`) after the others have been tried. The writes have their own short timeout (a stuck disk must not
// hang the script); the moves are local renames and never given one, so the script is never cut off between two of them.
// null when there is nothing to do.
function layoutScript(moves) {
  if (!Array.isArray(moves) || !moves.length) return null;
  var args = [];
  for (var i = 0; i < moves.length; i++) {
    if (Sections.idOf(moves[i].id) === null) return null;
    args.push(String(moves[i].id), moves[i].content === null ? "delete" : "write", moves[i].content === null ? "" : String(moves[i].content));
  }
  var script = "dir=\"${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/workspace-layouts\"\n"
    + "mkdir -p \"$dir\" || { echo 'error: cannot create the layouts folder'; exit 1; }\n"
    + "all=(\"$@\")\n"
    + "stage() { printf '%s' \"$3\" | timeout 3 tee -- \"$dir/.startbar-reorder-$1.tmp\" >/dev/null; }\n"
    + "while [ $# -ge 3 ]; do\n"
    + "  if [ \"$2\" = write ]; then stage \"$1\" \"$2\" \"$3\" || { rm -f \"$dir\"/.startbar-reorder-*.tmp; echo 'error: cannot write layouts'; exit 1; }; fi\n"
    + "  shift 3\n"
    + "done\n"
    + "set -- \"${all[@]}\"\n"
    + "bad=\n"
    + "while [ $# -ge 3 ]; do\n"
    + "  if [ \"$2\" = write ]; then mv -f \"$dir/.startbar-reorder-$1.tmp\" \"$dir/$1.lua\" || bad=\"$bad $1.lua\"; else rm -f \"$dir/$1.lua\" || bad=\"$bad $1.lua\"; fi\n"
    + "  shift 3\n"
    + "done\n"
    + "rm -f \"$dir\"/.startbar-reorder-*.tmp\n"
    + "[ -z \"$bad\" ] && { echo ok; exit 0; }\n"
    + "echo \"error: cannot update$bad\"; exit 1";
  return Script.argv(script, args);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    BLOCK_SIZE: BLOCK_SIZE, SPARE_FROM: SPARE_FROM, MODES: MODES, NO_ANSWER: NO_ANSWER, blockIndex: blockIndex, reorderPath: reorderPath,
    parseWorkspaces: parseWorkspaces, parseMinimized: parseMinimized, parsePlaces: parsePlaces, factsOf: factsOf, presentIds: presentIds,
    snapshotOf: snapshotOf, outcome: outcome, refusal: refusal, parseLayoutMode: parseLayoutMode,
    reorderScript: reorderScript, layoutMoves: layoutMoves, layoutScript: layoutScript,
  };
}
