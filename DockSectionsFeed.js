// What a Dock panel feeds into DockSections.js and what comes back (docs/SPEC.md "Workspace Sections"; CONTEXT.md
// "Section"). No Quickshell or QML imports, so the same file loads as a JS import inside the shell and via `require`
// (test/qmlimport.js) under Node.
//
// `classicRows` / `sectionRows` give the Rows one panel draws; `describe` turns them into what the QML needs (the
// Row by key, the slot of each Row for DockGeometry, the Items for the Preview); `signature` says whether they
// changed (an active-workspace change flips no Item, so the Items' own signature cannot say).

.import "DockSections.js" as Sections
.import "HyprlandScript.js" as Script

// Omarchy's files and Show desktop's, in the environment they are named by: { XDG_STATE_HOME, HOME, XDG_RUNTIME_DIR,
// HYPRLAND_INSTANCE_SIGNATURE } (as Quickshell.env gives them).
function paths(env) {
  var e = env || {};
  var state = e.XDG_STATE_HOME || (e.HOME || "") + "/.local/state";
  return {
    blocks: state + "/omarchy/monitors/workspaces",
    merged: state + "/omarchy/monitors/workspaces-merged",
    showDesktop: (e.XDG_RUNTIME_DIR || "/tmp") + "/startbar-showdesktop-" + (e.HYPRLAND_INSTANCE_SIGNATURE || "0"),
  };
}

// Show desktop's state file (HiddenWindows.js: the focused Window's address, then `addr ws fl x y w h mon` rows) as
// { address (as Script.normalizedAddress writes it, "0x...") : workspace id }.
function parseShowDesktop(text) {
  var origins = {};
  var lines = String(text || "").split("\n");
  for (var i = 1; i < lines.length; i++) {
    var fields = lines[i].trim().split(/\s+/);
    var id = Sections.idOf(fields[1]);
    var address = Script.normalizedAddress(fields[0]);
    if (address && id !== null) origins[address] = id;
  }
  return origins;
}

// Whether any of `windows` is hidden by Show desktop, so its state file is worth reading.
function hasShowDesktop(windows) {
  for (var i = 0; i < windows.length; i++) if (/^special:showdesktop/.test(String(windows[i].workspace || ""))) return true;
  return false;
}

// { window id: workspace id } for the Windows a hidden workspace holds: Omarchy's minimize tag, else Show desktop's file.
function origins(windows, showDesktopText) {
  var saved = parseShowDesktop(showDesktopText);
  var out = {};
  for (var i = 0; i < windows.length; i++) {
    var window = windows[i];
    var address = Script.normalizedAddress(window.id);
    if (window.minimizedFrom) out[window.id] = window.minimizedFrom;
    else if (address && saved[address]) out[window.id] = saved[address];
  }
  return out;
}

// { id: name } of the numbered and named workspaces Hyprland has, from `[{ id, name }]`.
function workspaceNames(list) {
  var names = {};
  var all = Array.isArray(list) ? list : [];
  for (var i = 0; i < all.length; i++) {
    if (typeof all[i].id === "number" && typeof all[i].name === "string" && all[i].name.indexOf("special:") !== 0) names[all[i].id] = all[i].name;
  }
  return names;
}

// The rows of classic mode: today's Items, one row each, under their own keys.
function classicRows(items) {
  var rows = [];
  for (var i = 0; i < items.length; i++) rows.push({ key: items[i].key, kind: "item", section: "", item: items[i], count: 1 });
  return { sections: [], rows: rows };
}

// `resolveApp` remembering each Window class's App, for one rebuild: Sections ask for every Window's App (and a shelf
// Pin for each Window again), and the shell's own lookup scans every installed App each time.
function memoizeApps(resolveApp) {
  var known = {};
  return function (window) {
    var key = "class:" + window.class;
    if (!Object.prototype.hasOwnProperty.call(known, key)) known[key] = resolveApp(window);
    return known[key];
  };
}

// The Rows of one Dock in Sections mode. `input`: { windows, monitor (name), blocksText, mergedText,
// showDesktopText, activeId, names ([{ id, name }]), pins (the shelf), workspacePins, grouped, resolveApp, resolveAppById,
// fold (the foldSections setting), openKeys (the Sections this Dock has open by hover) }.
function sectionRows(input) {
  var merged = Sections.parseMergedWorkspaces(input.mergedText);
  var sections = Sections.buildSections(input.windows, {
    monitor: input.monitor,
    blocks: Sections.parseMonitorBlocks(input.blocksText),
    merged: merged,
    activeId: input.activeId,
    origins: origins(input.windows, input.showDesktopText),
    workspaceNames: workspaceNames(input.names),
    pins: input.pins,
    workspacePins: input.workspacePins,
    resolveApp: memoizeApps(input.resolveApp),
    resolveAppById: input.resolveAppById,
    grouped: !!input.grouped,
  });
  return { sections: sections, rows: Sections.rows(sections, { fold: !!input.fold, openKeys: input.openKeys || [] }), merged: merged };
}

// The text a label draws: its slot number, a guest (a workspace of an unplugged monitor) with an arrow after it.
var GUEST_MARK = "↗";
function labelText(section) {
  return section.guest ? section.label + GUEST_MARK : section.label;
}

function summary(section) {
  return { key: section.key, kind: section.kind, id: section.id, label: labelText(section), guest: section.guest, active: section.active, running: section.running };
}

// For the QML: `info` by Row key ({ kind, item, items, section: summary }), `slotRows` for DockGeometry (a label
// counts its characters), `slotIndex` (a Row key's place in `slotRows`) and `items`, the Items drawn (for the Preview).
function describe(sections, rows) {
  var byKey = {};
  for (var s = 0; s < sections.length; s++) byKey[sections[s].key] = summary(sections[s]);
  var info = {};
  var slotRows = [];
  var slotIndex = {};
  var items = [];
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i];
    slotIndex[row.key] = i;
    var section = byKey[row.section] || null;
    info[row.key] = { kind: row.kind, item: row.item || null, items: row.items || [], section: section };
    // A label after another Section's rows starts with a gap (DockGeometry.labelLead).
    slotRows.push({
      key: row.key, kind: row.kind, count: row.kind === "label" ? Math.max(1, section ? section.label.length : 1) : row.count,
      gap: row.kind === "label" && i > 0,
    });
    if (row.item) items.push(row.item);
  }
  return { info: info, slotRows: slotRows, slotIndex: slotIndex, items: items };
}

// The Rows of `sections` with the Sections of `openKeys` open (the foldSections setting being `fold`).
function foldedRows(sections, fold, openKeys) {
  return Sections.rows(sections, { fold: fold, openKeys: openKeys });
}

// The Rows to measure while a Section opens or folds: the Rows to come and the ones going, which share the bar until they go.
function transitionRows(rows, previous) {
  var wanted = {};
  for (var i = 0; i < rows.length; i++) wanted[rows[i].key] = true;
  return rows.concat(previous.filter(function (row) { return !wanted[row.key]; }));
}

// A string that changes when what a Dock draws does. An Item's `title` is left out (tooltips and Previews read
// DockModel's titles) and its App reduced to its id, as DockModel.refreshItems does.
function signature(sections, rows) {
  return JSON.stringify([sections.map(summary), rows], function (key, value) {
    if (key === "title") return undefined;
    if (key === "app") return value ? value.id : null;
    return value;
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    GUEST_MARK: GUEST_MARK, paths: paths, parseShowDesktop: parseShowDesktop, hasShowDesktop: hasShowDesktop, origins: origins,
    memoizeApps: memoizeApps, workspaceNames: workspaceNames, classicRows: classicRows, sectionRows: sectionRows, labelText: labelText, describe: describe,
    foldedRows: foldedRows, transitionRows: transitionRows, signature: signature,
  };
}
