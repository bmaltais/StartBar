// What a click and the Item menu do in a workspace Section (docs/SPEC.md "Workspace Sections"; design decisions 11
// and 12). No Quickshell or QML imports, so the same file loads as a JS import inside the shell and via `require`
// (test/qmlimport.js) under Node. Service.qml runs what these return.

.import "DockSections.js" as Sections
.import "HyprlandScript.js" as Script

// A launch from a Section or a workspace set is not moved to a workspace of its own by `newWindowWorkspace`
// (design amendment C): Windows opening this long after one are left where they open.
var LAUNCH_EXEMPT_MS = 4000;

function windowsOf(item) {
  if (item.windows && item.windows.length > 0) return item.windows;
  return item.window ? [item.window] : [];
}

// The Window after the Active one in `windows`, wrapping round; the first when none is active.
function nextWindow(windows) {
  var at = -1;
  for (var i = 0; i < windows.length; i++) if (windows[i].active) at = i;
  return windows[(at + 1) % windows.length];
}

// A left click on an Item row of a Section. `item` is the row's Item, `section` its summary ({ kind, id }),
// `showPreviews` the setting. Returns one of
//   { type: "none" }
//   { type: "focus", address }   focus that Window (switching workspace as a click does)
//   { type: "launch", workspace } start the Item's App; `workspace` is the id to switch to first, or null
function itemClick(item, section, showPreviews) {
  var windows = windowsOf(item);
  if (item.kind === "pin" && windows.length === 0) {
    // A workspace Pin with no Window there goes to its workspace, then starts; a shelf Pin starts here.
    return { type: "launch", workspace: section && section.kind === "workspace" && section.id > 0 ? section.id : null };
  }
  // A shelf Pin's Windows are those on this monitor's active workspace: focus, again the next.
  if (item.kind === "pin") return { type: "focus", address: nextWindow(windows).id };
  if (item.count > 1) return showPreviews ? { type: "none" } : { type: "focus", address: nextWindow(windows).id };
  if (item.active) return { type: "none" };
  return { type: "focus", address: item.window.id };
}

// A click on a Section's label: go to its workspace; when nothing runs there, start every Pin of it (a workspace is a set).
// `items` are the Section's Items. Returns { type: "none" } or { type: "workspace", target, launch: [Item] }.
function labelClick(section, items) {
  var target = workspaceTarget(section);
  if (target === null) return { type: "none" };
  var launch = [];
  if (!section.running) {
    for (var i = 0; i < items.length; i++) if (items[i].kind === "pin") launch.push(items[i]);
  }
  return { type: "workspace", target: target, launch: launch };
}

// What Hyprland's `workspace` selector takes for a Section: its id, or `name:<name>` for a named workspace; null
// for the shelf and the scratchpad, and for a name with characters a selector should not carry.
function workspaceTarget(section) {
  if (!section || section.kind !== "workspace" || typeof section.id !== "number") return null;
  if (section.id > 0) return String(section.id);
  var name = String(section.name || section.label || "");
  return /^[A-Za-z0-9 _.-]+$/.test(name) ? "name:" + name : null;
}

// The command that makes `target` (a workspace selector from workspaceTarget) the one this monitor shows. The pointer stays.
function switchWorkspace(target) {
  if (typeof target !== "string" || !/^(name:)?[A-Za-z0-9 _.-]+$/.test(target)) return null;
  var script = "ws=\"$1\"; " + Script.NO_WARPS
    + "hyprctl dispatch \"hl.dsp.focus({ workspace = \\\"$ws\\\" })\" >/dev/null; " + Script.WARPS_BACK;
  return Script.argv(script, target);
}

// The pin rows the Item menu adds in Sections mode (design 12): "Pin to workspace N" (the Window's workspace, stored
// under its pin key), "Pin to shelf", and Unpin while the App is pinned anywhere. Each is { label, glyph?, intent }
// for `dockSettings.apply`. `pinned` is every App id pinned in either home (DockConfig's allPins), `merged` Omarchy's guest map.
function pinRows(item, section, pinned, merged) {
  var appId = item.kind === "pin" ? item.appId : item.app ? item.app.id : null;
  if (!appId || (item.kind === "window" && !item.pinnable)) return [];
  var rows = [];
  if (item.kind === "window" && section && section.kind === "workspace" && section.id > 0 && item.home !== "workspace") {
    rows.push({ label: "Pin to workspace " + section.label, glyph: "\u{f0403}", intent: { type: "pinAppTo", appId: appId, target: Sections.pinKeyOf(section.id, merged) } });
  }
  if (item.home !== "shelf") rows.push({ label: "Pin to shelf", glyph: "\u{f0403}", intent: { type: "pinAppTo", appId: appId, target: "shelf" } });
  if ((pinned || []).indexOf(appId) >= 0) rows.push({ label: "Unpin from taskbar", glyph: "\u{f0404}", intent: { type: "unpinApp", appId: appId } });
  return rows;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    LAUNCH_EXEMPT_MS: LAUNCH_EXEMPT_MS, itemClick: itemClick, labelClick: labelClick, workspaceTarget: workspaceTarget,
    switchWorkspace: switchWorkspace, pinRows: pinRows,
  };
}
