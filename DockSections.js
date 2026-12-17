// Workspace Sections (StartBar 2.0, opt-in `taskbar.workspaceSections`): the
// Dock's Items grouped by Hyprland workspace, as Sections of Rows. No Quickshell
// or QML imports, so the same file loads as a JS import inside the shell and via
// `require` (test/qmlimport.js) under Node for the test suite.
//
// A Dock builds its own Sections from the Windows and `ctx` (one monitor):
//   buildSections(windows, ctx) -> [Section]   the shelf, then the monitor's workspaces by id, the named ones, the scratchpad
//   rows(sections, opts) -> [Row]              the flat list the Dock draws, folded or open as this Dock has it
//
// Section = { key: "shelf" | "ws:<id>" | "scratch", kind: "shelf" | "workspace" | "scratch", id, label, guest,
//             active, running, items: [Item] }
// Item = DockModel's Item, plus `home` ("workspace": pinned to this workspace, "shelf": its App is a shelf
//        Pin, or null); the shelf's Pin Items also carry `windows` and `count`, the App's Windows on the
//        monitor's active workspace.
// Row = { key: "<Section key>/<Item key>", kind: "label" | "item" | "stack" | "split", section: <Section key>,
//         item (item) | items (stack), count (icons drawn: 1 for an item, 2-3 for a stack, 0 otherwise) }.
//        The length of a Row's slot is DockGeometry's business.
//
// `ctx`: { monitor (name), blocks (parseMonitorBlocks), merged (parseMergedWorkspaces), activeId (the monitor's
// active workspace id), origins ({ windowId: workspaceId } for Windows a hidden workspace holds), workspaceNames
// ({ id: name }), pins (the shelf), workspacePins ({ "<pinKey>": [appId] }), resolveApp(window),
// resolveAppById(appId), grouped }. Pins are validated (DockConfig.effectiveView): an App is in one home only.

.import "DockModel.js" as DockModel
.import "HiddenWindows.js" as Hidden

var BLOCK_SIZE = 10;
var SCRATCH_LABEL = "S";
var MAX_ID = 2147483647;
// A folded Section's stack shows at most this many Apps.
var MAX_STACK = 3;

function own(map, key) {
  return !!map && typeof map === "object" && Object.prototype.hasOwnProperty.call(map, key);
}

// A workspace id from a number or a numeric string: a positive integer, else null.
function idOf(value) {
  var number = typeof value === "string" && /^[1-9][0-9]{0,9}$/.test(value) ? Number(value) : value;
  return typeof number === "number" && number >= 1 && number <= MAX_ID && number % 1 === 0 ? number : null;
}

// The id of a Section's workspace: a non-zero integer. Positive ids are numbered workspaces (and the only ones
// that take Pins); negative ones are named workspaces. Anything else is null.
function sectionIdOf(value) {
  return typeof value === "number" && value !== 0 && value % 1 === 0 && Math.abs(value) <= MAX_ID ? value : null;
}

// Omarchy's `monitors/workspaces-merged` (`id<TAB>originalId<TAB>identity`): the workspaces of an unplugged monitor,
// renumbered into a block still plugged in, as { id: originalId }.
function parseMergedWorkspaces(text) {
  var merged = {};
  var lines = String(text || "").split("\n");
  for (var i = 0; i < lines.length; i++) {
    var fields = lines[i].replace(/\r$/, "").split("\t");
    var id = idOf(fields[0]);
    var original = idOf(fields[1]);
    if (id !== null && original !== null) merged[id] = original;
  }
  return merged;
}

// The key workspace `id`'s Pins are stored under: the id the workspace had before Omarchy merged it into another
// block, so a guest keeps its Pins; its own id otherwise.
function pinKeyOf(id, merged) {
  return own(merged, id) ? merged[id] : id;
}

// Omarchy's `monitors/workspaces` (`block<TAB>connector<TAB>identity` per line) as { connector: block }. A line with
// no connector is a monitor that is not plugged in: skipped, as Omarchy's own bar does.
function parseMonitorBlocks(text) {
  var blocks = {};
  var lines = String(text || "").split("\n");
  for (var i = 0; i < lines.length; i++) {
    var fields = lines[i].replace(/\r$/, "").split("\t");
    if (/^[0-9]+$/.test(fields[0]) && fields[1]) blocks[fields[1]] = Number(fields[0]);
  }
  return blocks;
}

// The block of ten workspace ids Omarchy gave `monitor` (block b = ids 10b+1..10b+10), or null when the file
// does not name it.
function blockOf(blocks, monitor) {
  return own(blocks, monitor) ? blocks[monitor] : null;
}

function inBlock(id, block) {
  return block !== null && block !== undefined && id > block * BLOCK_SIZE && id <= (block + 1) * BLOCK_SIZE;
}

// The label of workspace `id` on a monitor whose block is `block`: its slot in the block, 10 drawn as "0" like
// Omarchy's bar; a named workspace (negative id) shows its name; an id outside the block shows in full; with no block known, the workspace `name`.
function slotLabel(id, block, name) {
  if (id < 0) return typeof name === "string" && name.length > 0 ? name : String(id);
  if (block === null || block === undefined) return typeof name === "string" && name.length > 0 ? name : String(id);
  if (!inBlock(id, block)) return String(id);
  var slot = ((id - 1) % BLOCK_SIZE) + 1;
  return slot === BLOCK_SIZE ? "0" : String(slot);
}

// The connector of the monitor whose block holds workspace `id`, or null when no known block does.
function monitorOfBlock(id, blocks) {
  for (var monitor in blocks || {}) if (own(blocks, monitor) && inBlock(id, blocks[monitor])) return monitor;
  return null;
}

// Whether `window` belongs on this Dock's monitor. A Window on a hidden workspace (minimized, Show desktop) is on that
// special workspace's monitor, which says nothing about where it lives: it goes to the monitor whose Omarchy block
// holds the workspace it came from (`ctx.origins`), and falls back to the Window's own monitor when that is unknown.
function isHere(window, ctx) {
  var hidden = Hidden.kind(window.workspace);
  if ((hidden === "minimized" || hidden === "showdesktop") && own(ctx.origins, window.id)) {
    var owner = monitorOfBlock(sectionIdOf(ctx.origins[window.id]), ctx.blocks);
    if (owner !== null) return owner === ctx.monitor;
  }
  return !window.monitor || window.monitor === ctx.monitor;
}

// The workspace id whose Section holds `window`, or "scratch"; special means a name starting "special:" (Hidden.kind),
// not a negative id. A Window hidden by Show desktop or minimized stays in
// the Section it came from (`origins`); with no origin known, or no workspace yet, in the monitor's active one,
// which is where it comes back to. Any other special workspace goes to the scratchpad Section.
function bucketOf(window, ctx) {
  var home = sectionIdOf(ctx.activeId) || "scratch";
  var kind = Hidden.kind(window.workspace);
  if (kind === "visible") return sectionIdOf(window.workspaceId) || home;
  if (kind === "minimized" || kind === "showdesktop") return (own(ctx.origins, window.id) && sectionIdOf(ctx.origins[window.id])) || home;
  return "scratch";
}

function appKey(item) {
  if (item.kind === "pin") return "app:" + item.appId;
  return item.app ? "app:" + item.app.id : "class:" + item.window.class;
}

function setOf(list) {
  var set = {};
  for (var i = 0; i < list.length; i++) set[list[i]] = true;
  return set;
}

function pinList(value) {
  return Array.isArray(value) ? value : [];
}

// An Item's `home`; an App pinned to the shelf is a Pin everywhere, so its Window Items offer Unpin.
function mark(items, workspaceSet, shelfSet) {
  for (var i = 0; i < items.length; i++) {
    var id = DockModel.appIdOf(items[i]);
    items[i].home = id !== null && workspaceSet[id] ? "workspace" : id !== null && shelfSet[id] ? "shelf" : null;
    if (items[i].home === "shelf") items[i].pinned = true;
  }
  return items;
}

// The Windows in `windows` that belong to App `appId`.
function windowsOf(windows, appId, resolveApp) {
  return windows.filter(function (window) {
    var app = resolveApp(window);
    return !!app && app.id === appId;
  });
}

function sectionOf(key, kind, id, label, active, running, items) {
  return { key: key, kind: kind, id: id, label: label, guest: false, active: active, running: running, items: items };
}

function buildSections(windows, ctx) {
  var c = ctx || {};
  var shelf = pinList(c.pins);
  var shelfSet = setOf(shelf);
  var workspacePins = c.workspacePins || {};
  var block = blockOf(c.blocks, c.monitor);
  var activeId = sectionIdOf(c.activeId);
  var resolveApp = c.resolveApp;
  var buckets = {};
  var names = {};
  var ids = [];
  var scratch = [];
  var seen = {};

  function addId(id) {
    if (!seen[id]) {
      seen[id] = true;
      ids.push(id);
    }
  }

  for (var w = 0; w < windows.length; w++) {
    var window = windows[w];
    if (!isHere(window, c)) continue;
    var bucket = bucketOf(window, c);
    if (bucket === "scratch") {
      scratch.push(window);
      continue;
    }
    addId(bucket);
    if (!buckets[bucket]) buckets[bucket] = [];
    buckets[bucket].push(window);
    if (Hidden.kind(window.workspace) === "visible" && window.workspace) names[bucket] = window.workspace;
  }
  for (var slot = 1; block !== null && slot <= BLOCK_SIZE; slot++) {
    var blockId = block * BLOCK_SIZE + slot;
    if (pinList(workspacePins[pinKeyOf(blockId, c.merged)]).length > 0) addId(blockId);
  }
  if (activeId !== null) addId(activeId);
  // Numbered workspaces by id, then the named ones (negative ids) in the order Hyprland made them.
  ids.sort(function (a, b) { return a > 0 !== b > 0 ? (a > 0 ? -1 : 1) : a > 0 ? a - b : b - a; });

  var sections = [];
  if (shelf.length > 0) {
    var shelfItems = mark(DockModel.buildDockItems([], resolveApp, shelf, c.resolveAppById, null, false), {}, shelfSet);
    for (var s = 0; s < shelfItems.length; s++) {
      shelfItems[s].windows = windowsOf(buckets[activeId] || [], shelfItems[s].appId, resolveApp);
      shelfItems[s].count = shelfItems[s].windows.length;
    }
    sections.push(sectionOf("shelf", "shelf", null, "", false, false, shelfItems));
  }
  for (var n = 0; n < ids.length; n++) {
    var id = ids[n];
    var pins = id > 0 ? pinList(workspacePins[pinKeyOf(id, c.merged)]) : [];
    var items = mark(DockModel.buildDockItems(buckets[id] || [], resolveApp, pins, c.resolveAppById, null, !!c.grouped), setOf(pins), shelfSet);
    var name = own(c.workspaceNames, id) ? c.workspaceNames[id] : names[id];
    var section = sectionOf("ws:" + id, "workspace", id, slotLabel(id, block, name), id === activeId, !!buckets[id], items);
    section.guest = id > 0 && (own(c.merged, id) || (block !== null && !inBlock(id, block)));
    sections.push(section);
  }
  if (scratch.length > 0) {
    var scratchItems = mark(DockModel.buildDockItems(scratch, resolveApp, [], c.resolveAppById, null, !!c.grouped), {}, shelfSet);
    sections.push(sectionOf("scratch", "scratch", null, SCRATCH_LABEL, false, true, scratchItems));
  }
  return sections;
}

// Whether this Dock draws `section` folded: Sections not active on the monitor fold (the shelf when it holds more
// than one Pin), unless a hover has opened it.
function isFolded(section, fold, open) {
  if (!fold || open[section.key]) return false;
  return section.kind === "shelf" ? section.items.length > 1 : !section.active;
}

// The Rows a Dock draws for `sections`. `opts`: { fold (the foldSections setting), openKeys (Section keys a hover
// opened, an array or { key: true }) }. A Section's label leads it (not the shelf's); its Items follow, a `split`
// between the workspace's Pins and the rest. A folded Section is one stack of at most MAX_STACK Apps (pinned
// first), or just its icon when it holds one App.
function rows(sections, opts) {
  var o = opts || {};
  var open = Array.isArray(o.openKeys) ? setOf(o.openKeys) : o.openKeys || {};
  var out = [];

  for (var s = 0; s < sections.length; s++) {
    var section = sections[s];
    var items = section.items;
    if (section.kind !== "shelf") out.push({ key: section.key + "/label", kind: "label", section: section.key, count: 0 });
    if (isFolded(section, !!o.fold, open) && items.length > 0) {
      var apps = [];
      var appSeen = {};
      for (var a = 0; a < items.length; a++) {
        var key = appKey(items[a]);
        if (!appSeen[key]) {
          appSeen[key] = true;
          apps.push(items[a]);
        }
      }
      if (apps.length === 1) {
        out.push({ key: section.key + "/" + apps[0].key, kind: "item", section: section.key, item: apps[0], count: 1 });
      } else {
        var shown = apps.slice(0, MAX_STACK);
        out.push({ key: section.key + "/stack", kind: "stack", section: section.key, items: shown, count: shown.length });
      }
      continue;
    }
    for (var i = 0; i < items.length; i++) {
      if (i > 0 && section.kind === "workspace" && items[i].home !== "workspace" && items[i - 1].home === "workspace") {
        out.push({ key: section.key + "/split", kind: "split", section: section.key, count: 0 });
      }
      out.push({ key: section.key + "/" + items[i].key, kind: "item", section: section.key, item: items[i], count: 1 });
    }
  }
  return out;
}

// Pins are `{ pins: [appId] (the shelf), workspacePins: { "<id>": [appId] } }`. These return the next value and
// never change the one passed in; a workspace left with no Pin loses its key.
function copyPins(view) {
  var workspacePins = {};
  var source = view && view.workspacePins ? view.workspacePins : {};
  for (var key in source) {
    var list = pinList(source[key]);
    if (idOf(key) !== null && list.length > 0) workspacePins[key] = list.slice();
  }
  return { pins: pinList(view && view.pins).slice(), workspacePins: workspacePins };
}

// `view` without `appId` in either home.
function withoutPin(view, appId) {
  var next = copyPins(view);
  next.pins = next.pins.filter(function (other) { return other !== appId; });
  for (var key in next.workspacePins) {
    next.workspacePins[key] = next.workspacePins[key].filter(function (other) { return other !== appId; });
    if (next.workspacePins[key].length === 0) delete next.workspacePins[key];
  }
  return next;
}

// `appId` pinned to `target` ("shelf" or a workspace id) at `index` of that list (the end when it is not a
// number), and nowhere else: an App has one home. An unusable target changes nothing.
function placePin(view, appId, target, index) {
  var id = target === "shelf" ? null : idOf(target);
  if (typeof appId !== "string" || appId.length === 0 || (target !== "shelf" && id === null)) return copyPins(view);
  var next = withoutPin(view, appId);
  var list = id === null ? next.pins : next.workspacePins[id] || [];
  var at = typeof index === "number" && isFinite(index) ? Math.max(0, Math.min(Math.floor(index), list.length)) : list.length;
  list.splice(at, 0, appId);
  if (id !== null) next.workspacePins[id] = list;
  return next;
}

// The workspace Pins after the workspaces along `path` were renumbered: the first id's workspace takes the last
// id, and each other takes the id before it in the path (dragging 154 to 151 on [154, 153, 152, 151] makes 154
// the new 151 and 151, 152, 153 the new 152, 153, 154), the Pins going with their workspace.
function rotatePins(workspacePins, path) {
  var ids = Array.isArray(path) ? path.map(idOf) : [];
  var distinct = setOf(ids);
  var valid = ids.length >= 2 && ids.indexOf(null) < 0 && Object.keys(distinct).length === ids.length;
  var next = copyPins({ workspacePins: workspacePins }).workspacePins;
  if (!valid) return next;
  var moved = {};
  for (var i = 0; i < ids.length; i++) {
    var to = ids[i === 0 ? ids.length - 1 : i - 1];
    if (own(next, ids[i])) moved[to] = next[ids[i]];
    delete next[ids[i]];
  }
  for (var key in moved) next[key] = moved[key];
  return next;
}

// The Pins classic mode shows when Sections are off: the shelf, then each workspace's by ascending id, with no App
// twice. Turning Sections off loses no Pin, and the Start menu's mirror reads the same list.
function classicPins(pins, workspacePins) {
  var list = pinList(pins).slice();
  var keys = Object.keys(workspacePins || {}).map(idOf).filter(function (id) { return id !== null; });
  keys.sort(function (a, b) { return a - b; });
  for (var i = 0; i < keys.length; i++) {
    var apps = pinList(workspacePins[keys[i]]);
    for (var a = 0; a < apps.length; a++) if (list.indexOf(apps[a]) < 0) list.push(apps[a]);
  }
  return list;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    SCRATCH_LABEL: SCRATCH_LABEL, MAX_STACK: MAX_STACK, idOf: idOf, parseMonitorBlocks: parseMonitorBlocks,
    parseMergedWorkspaces: parseMergedWorkspaces, pinKeyOf: pinKeyOf, blockOf: blockOf, slotLabel: slotLabel,
    classicPins: classicPins, copyPins: copyPins,
    buildSections: buildSections, rows: rows, placePin: placePin, withoutPin: withoutPin, rotatePins: rotatePins,
  };
}
