// What a click and the Item menu do in a workspace Section (docs/SPEC.md "Workspace Sections"; design decisions 11
// and 12). No Quickshell or QML imports, so the same file loads as a JS import inside the shell and via `require`
// (test/qmlimport.js) under Node. Service.qml runs what these return.

.import "DockModel.js" as DockModel
.import "DockSections.js" as Sections
.import "HyprlandScript.js" as Script

// A launch from a Section or a workspace set is not moved to a workspace of its own by `newWindowWorkspace`
// (design amendment C): the first Window of that App to open within this long is left where it opens.
var LAUNCH_EXEMPT_MS = 15000;

// The launches waiting for their App's first Window, as { "app:<appId>": expiry (ms) }. `exempt` returns the map with `appId`
// added (expired entries dropped); `takeExemption` says whether a Window of `appId` opening at `now` is exempt, and
// the map without that entry. Neither changes the map passed in.
function exempt(map, appId, now) {
  var next = {};
  for (var id in map || {}) if (map[id] > now) next[id] = map[id];
  if (typeof appId === "string" && appId.length > 0) next["app:" + appId] = now + LAUNCH_EXEMPT_MS;
  return next;
}

function takeExemption(map, appId, now) {
  var live = exempt(map, null, now);
  var key = "app:" + appId;
  if (typeof appId !== "string" || !Object.prototype.hasOwnProperty.call(live, key)) return { exempt: false, map: live };
  delete live[key];
  return { exempt: true, map: live };
}

// A left click on an Item row of a Section. `item` is the row's Item, `section` its summary ({ kind, id }),
// `showPreviews` the setting, `busy` that a workspace reorder is running (the Sections still carry the ids the workspaces
// had, so a click would act on another workspace). Returns one of
//   { type: "none" }
//   { type: "focus", address }   focus that Window (switching workspace as a click does)
//   { type: "launch", workspace } start the Item's App; `workspace` is the selector to switch to first (launchTarget), or null
function itemClick(item, section, showPreviews, busy) {
  if (busy) return { type: "none" };
  var windows = DockModel.windowsOf(item);
  if (item.kind === "pin" && windows.length === 0) {
    // A workspace Pin with no Window there goes to its workspace, then starts; a shelf Pin starts here.
    return { type: "launch", workspace: launchTarget(section) };
  }
  // A shelf Pin's Windows are those on this monitor's active workspace: focus, again the next.
  if (item.kind === "pin") return { type: "focus", address: DockModel.nextWindow(windows).id };
  if (item.count > 1) return showPreviews ? { type: "none" } : { type: "focus", address: DockModel.nextWindow(windows).id };
  if (item.active) return { type: "none" };
  return { type: "focus", address: item.window.id };
}

// A click on a Section's label: go to its workspace; when nothing runs there, start every Pin of it (a workspace is a set).
// `items` are the Section's Items; `busy` as for itemClick. Returns { type: "none" } or { type: "workspace", target, launch: [Item] }.
function labelClick(section, items, busy) {
  if (busy) return { type: "none" };
  var target = workspaceTarget(section);
  if (target === null) return { type: "none" };
  var launch = [];
  if (!section.running) {
    for (var i = 0; i < items.length; i++) if (items[i].kind === "pin") launch.push(items[i]);
  }
  return { type: "workspace", target: target, launch: launch };
}

// What a launch from `section` switches to first: its numbered workspace's id as a selector, null for the shelf, the
// scratchpad, a named workspace and no Section (classic mode).
function launchTarget(section) {
  return section && section.kind === "workspace" && section.id > 0 ? String(section.id) : null;
}

// A workspace name Hyprland's `workspace` selector may carry (digits make an id).
var NAME = /^[A-Za-z0-9 _.-]+$/;

// What Hyprland's `workspace` selector takes for a Section: its id, or `name:<name>` for a named workspace; null
// for the shelf and the scratchpad, and for a name with characters a selector should not carry.
function workspaceTarget(section) {
  if (!section || section.kind !== "workspace" || typeof section.id !== "number") return null;
  if (section.id > 0) return String(section.id);
  var name = String(section.name || section.label || "");
  return NAME.test(name) ? "name:" + name : null;
}

// The command that makes `target` (a workspace selector from workspaceTarget) the one this monitor shows. The pointer stays.
function switchWorkspace(target) {
  if (typeof target !== "string" || !NAME.test(target.indexOf("name:") === 0 ? target.slice(5) : target)) return null;
  var script = "ws=\"$1\"; " + Script.NO_WARPS
    + "hyprctl dispatch \"hl.dsp.focus({ workspace = \\\"$ws\\\" })\" >/dev/null; " + Script.WARPS_BACK;
  return Script.argv(script, target);
}

// The pin rows the Item menu adds in Sections mode (design 12): "Pin to workspace N" (the Window's workspace, stored
// under its pin key), "Pin to shelf", and Unpin while the App is pinned anywhere. Each is { label, glyph?, intent }
// for `dockSettings.apply`. `pinned` is every App id pinned in either home (DockConfig's allPins), `merged` Omarchy's guest map.
function pinRows(item, section, pinned, merged) {
  var appId = DockModel.appIdOf(item);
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
    LAUNCH_EXEMPT_MS: LAUNCH_EXEMPT_MS, exempt: exempt, takeExemption: takeExemption, itemClick: itemClick,
    labelClick: labelClick, launchTarget: launchTarget, workspaceTarget: workspaceTarget, switchWorkspace: switchWorkspace,
    pinRows: pinRows,
  };
}
