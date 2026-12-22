// Dock settings (see docs/SPEC.md "Configuration"; vocabulary in CONTEXT.md).
// No Quickshell or QML imports, so the exact same file loads as a JS import
// inside the shell and via `require` under Node for the test suite, same as
// DockModel.js.
//
// Settings live in the Dock's own entry in the shell config's `plugins[]`
// array: `{ id: "io.github.bmaltais.startbar", iconSize, revealDelayMs, hideDelayMs, pins,
// placements, startPins, recentApps, startPlaces, ...bar settings }`.
// This file is the one place that knows those keys and their defaults, and
// its interface is two functions:
//
//   effectiveView(entry)       the raw entry -> everything any reader needs
//                              (settings, taskbar, Pins, Placed positions,
//                              Start pins, recent apps, Start places),
//                              defaulting anything missing or hand-edited
//                              into something unusable.
//   applyIntent(entry, intent) a named intent -> the next entry. Callers
//                              say what happened ("pinApp", "setPlacements",
//                              "setSettings"...), never which keys change.
//
// findPluginEntry locates the entry (or null if the Dock has never been
// enabled or the config can't be read). An intent folds onto the whole
// entry rather than replacing it, so keys it doesn't mention survive a
// write-back. A Placed Pin's `{ key, index }` (CONTEXT.md "Placed") is the
// only placement persisted: a Placed Window Item's position (docs/SPEC.md
// "Ordering") lives in memory for as long as its Window stays open.

.import "SnapKeys.js" as SnapKeys
.import "CommandKeys.js" as CommandKeys
.import "DockSettingsSchema.js" as DockSettingsSchema
.import "DockSections.js" as DockSections

var DEFAULT_ICON_SIZE = 48;
var DEFAULT_REVEAL_DELAY_MS = 200;
var DEFAULT_HIDE_DELAY_MS = 300;

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function uniqueStrings(value) {
  var raw = Array.isArray(value) ? value : [];
  var seen = {};
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    if (typeof raw[i] === "string" && raw[i].length > 0 && !seen[raw[i]]) {
      seen[raw[i]] = true;
      out.push(raw[i]);
    }
  }
  return out;
}

function positiveNumberOr(value, fallback) {
  var number = Number(value);
  return isFinite(number) && number > 0 ? number : fallback;
}

// Zero is a valid value (no space), unlike positiveNumberOr.
function nonNegativeNumberOr(value, fallback) {
  var number = Number(value);
  return isFinite(number) && number >= 0 ? number : fallback;
}

function findPluginEntry(shellConfig, pluginId) {
  var plugins =
    isPlainObject(shellConfig) && Array.isArray(shellConfig.plugins)
      ? shellConfig.plugins
      : [];
  for (var i = 0; i < plugins.length; i++) {
    if (isPlainObject(plugins[i]) && plugins[i].id === pluginId) {
      return plugins[i];
    }
  }
  return null;
}

function effectiveSettings(entry) {
  var source = isPlainObject(entry) ? entry : {};
  return {
    iconSize: positiveNumberOr(source.iconSize, DEFAULT_ICON_SIZE),
    revealDelayMs: positiveNumberOr(
      source.revealDelayMs,
      DEFAULT_REVEAL_DELAY_MS,
    ),
    hideDelayMs: positiveNumberOr(source.hideDelayMs, DEFAULT_HIDE_DELAY_MS),
  };
}

function effectivePlacements(entry) {
  var source = isPlainObject(entry) ? entry : {};
  var rawPlacements = Array.isArray(source.placements) ? source.placements : [];
  var seen = {};
  var placements = [];
  for (var i = 0; i < rawPlacements.length; i++) {
    var candidate = rawPlacements[i];
    if (!isPlainObject(candidate)) continue;
    var key = candidate.key;
    var index = Number(candidate.index);
    if (typeof key !== "string" || key.indexOf("pin:") !== 0) continue; // DockModel.PIN_KEY_PREFIX
    if (seen[key]) continue;
    if (!isFinite(index) || index < 0) continue;
    seen[key] = true;
    placements.push({ key: key, index: Math.floor(index) });
  }
  return placements;
}

// The bar's settings (docs/SPEC.md "The bar").
var DEFAULT_BAR_HEIGHT = 48;
var DEFAULT_EDGE_SPACING = 12;
var DEFAULT_OPACITY = 0.9;
var DEFAULT_START_COMMAND = "builtin";
var DEFAULT_START_ICON = "grid";

function oneOf(value, allowed, fallback) {
  return allowed.indexOf(value) >= 0 ? value : fallback;
}

function booleanOr(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

function nonBlankStringOr(value, fallback) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : fallback;
}

function opacityOr(value, fallback) {
  if (typeof value !== "number" || !isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

// "off", or how a new Window is shown on its own workspace. A leftover true
// from when this was a switch means "maximized".
function newWindowWorkspaceOr(value) {
  if (value === true) return "maximized";
  return oneOf(value, ["off", "normal", "maximized", "fullscreen"], "off");
}

function effectiveTaskbar(entry) {
  var source = isPlainObject(entry) ? entry : {};
  var taskbar = {
    alignment: oneOf(source.alignment, ["center", "left"], "left"),
    position: oneOf(source.position, ["bottom", "top", "left", "right"], "bottom"),
    colorScheme: oneOf(source.colorScheme, ["theme", "dark", "light"], "theme"),
    autoHide: booleanOr(source.autoHide, false),
    reserveSpace: booleanOr(source.reserveSpace, true),
    barHeight: positiveNumberOr(source.barHeight, DEFAULT_BAR_HEIGHT),
    edgeSpacing: nonNegativeNumberOr(source.edgeSpacing, DEFAULT_EDGE_SPACING),
    opacity: opacityOr(source.opacity, DEFAULT_OPACITY),
    transparent: booleanOr(source.transparent, false),
    showStart: booleanOr(source.showStart, true),
    startCommand: nonBlankStringOr(source.startCommand, DEFAULT_START_COMMAND),
    startIcon: nonBlankStringOr(source.startIcon, DEFAULT_START_ICON),
    showTaskView: booleanOr(source.showTaskView, false),
    taskViewCommand: nonBlankStringOr(source.taskViewCommand, ""),
    showClock: booleanOr(source.showClock, false),
    showQuickSettings: booleanOr(source.showQuickSettings, false),
    showTray: booleanOr(source.showTray, false),
    showPreviews: booleanOr(source.showPreviews, true),
    previewWarpPointer: booleanOr(source.previewWarpPointer, true),
    previewPeek: booleanOr(source.previewPeek, true),
    previewSlide: booleanOr(source.previewSlide, true),
    showWorkspaceBadge: booleanOr(source.showWorkspaceBadge, false),
    groupWindows: booleanOr(source.groupWindows, true),
    workspaceSections: booleanOr(source.workspaceSections, false),
    foldSections: booleanOr(source.foldSections, true),
    startHoverOpen: booleanOr(source.startHoverOpen, false),
    startOnSuperTap: booleanOr(source.startOnSuperTap, false),
    hideOmarchyDock: booleanOr(source.hideOmarchyDock, true),
    focusFollowsMouse: booleanOr(source.focusFollowsMouse, false),
    raiseOnFocus: booleanOr(source.raiseOnFocus, false),
    snapLayouts: booleanOr(source.snapLayouts, false),
    snapFillOthers: booleanOr(source.snapFillOthers, false),
    newWindowWorkspace: newWindowWorkspaceOr(source.newWindowWorkspace),
  };
  for (var i = 0; i < SnapKeys.ACTIONS.length; i++) {
    taskbar[SnapKeys.ACTIONS[i].key] = SnapKeys.valueOr(source[SnapKeys.ACTIONS[i].key], SnapKeys.ACTIONS[i].fallback);
  }
  for (var c = 0; c < CommandKeys.COMMANDS.length; c++) {
    taskbar[CommandKeys.COMMANDS[c].key] = CommandKeys.valueOr(source[CommandKeys.COMMANDS[c].key], CommandKeys.COMMANDS[c].fallback);
  }
  return taskbar;
}

// Whether the Task View button is on the bar: the setting is on and there is a command for it to run (docs/SPEC.md "Task View
// button"). There is no built-in command, so an empty one hides the button.
function taskViewShown(taskbar) {
  return !!taskbar && taskbar.showTaskView === true && typeof taskbar.taskViewCommand === "string"
    && taskbar.taskViewCommand.trim().length > 0;
}

// null means "use the Omarchy theme"; otherwise a fixed palette in the same
// roles the bar reads from the theme.
function schemeColors(scheme) {
  if (scheme === "dark") {
    return { background: "#202020", foreground: "#ffffff", muted: "#3b3b3b", accent: "#60cdff", border: "#2f2f2f" };
  }
  if (scheme === "light") {
    return { background: "#f3f3f3", foreground: "#1a1a1a", muted: "#d9d9d9", accent: "#005fb8", border: "#e0e0e0" };
  }
  return null;
}

var ICON_ALIASES = { arch: "archlinux", linux: "tux" };

function resolveStartIcon(value) {
  var name = nonBlankStringOr(value, DEFAULT_START_ICON);
  if (name === "grid") return { kind: "grid" };
  if (name.charAt(0) === "/") return { kind: "path", value: name };
  return { kind: "icon", value: ICON_ALIASES[name] || name };
}

function mergeSettings(entry, patch) {
  var next = {};
  var source = isPlainObject(entry) ? entry : {};
  var updates = isPlainObject(patch) ? patch : {};
  for (var key in source) next[key] = source[key];
  // A patched value of undefined or null removes the key, so a setting can
  // be put back to its default (the settings window's reset).
  for (var patchKey in updates) {
    if (updates[patchKey] === undefined || updates[patchKey] === null) delete next[patchKey];
    else next[patchKey] = updates[patchKey];
  }
  return next;
}

// Pins to workspaces (DockSections.js): { "<workspace id>": [appId] } with positive-integer keys, each an
// App id, in one home only: an App on the shelf (`pins`) is on no workspace, and on the lowest workspace id
// that lists it otherwise. A workspace with none is dropped.
function effectiveWorkspacePins(source, pins) {
  var raw = isPlainObject(source.workspacePins) ? source.workspacePins : {};
  var taken = {};
  for (var p = 0; p < pins.length; p++) taken[pins[p]] = true;
  var ids = Object.keys(raw).filter(function (key) { return DockSections.idOf(key) !== null; });
  ids.sort(function (a, b) { return a - b; });
  var out = {};
  for (var i = 0; i < ids.length; i++) {
    var list = uniqueStrings(raw[ids[i]]).filter(function (appId) { return !taken[appId]; });
    for (var a = 0; a < list.length; a++) taken[list[a]] = true;
    if (list.length > 0) out[ids[i]] = list;
  }
  return out;
}

// The settings window's pages: DockSettingsSchema.js holds them.
function settingsSchema() {
  return DockSettingsSchema.settingsSchema();
}

// The complete effective view of a config entry (see the header). `settings`
// and `taskbar` are the Dock's own values; `values` is every settings-window
// field's current value in one object, with an unset startPlaces left null
// (the Start menu then uses the XDG folders, as `startPlaces` does here).
// A Start menu with no `startPins` of its own starts out showing the Pins.
function effectiveView(entry) {
  var source = isPlainObject(entry) ? entry : {};
  var settings = effectiveSettings(source);
  var taskbar = effectiveTaskbar(source);
  var pins = uniqueStrings(source.pins);
  var workspacePins = effectiveWorkspacePins(source, pins);
  var allPins = DockSections.classicPins(pins, workspacePins);
  var startPlaces = Array.isArray(source.startPlaces) ? uniqueStrings(source.startPlaces) : null;
  var values = {};
  for (var k in settings) values[k] = settings[k];
  for (var t in taskbar) values[t] = taskbar[t];
  values.startPlaces = startPlaces;
  return {
    settings: settings,
    taskbar: taskbar,
    pins: pins,
    workspacePins: workspacePins,
    allPins: allPins,
    placements: effectivePlacements(source),
    startPins: Array.isArray(source.startPins) ? uniqueStrings(source.startPins) : allPins.slice(),
    recentApps: uniqueStrings(source.recentApps),
    startPlaces: startPlaces,
    values: values,
  };
}

var MAX_RECENT_APPS = 6;

// `list` with `id` added at the end, unless it is already there.
function withId(list, id) {
  return list.indexOf(id) === -1 ? list.concat([id]) : list.slice();
}

// `list` without `id`; a no-op when it isn't there.
function withoutId(list, id) {
  return list.filter(function (other) { return other !== id; });
}

// `placements` without `key`'s Placed position; a no-op when never Placed.
function unplaced(placements, key) {
  return placements.filter(function (placement) { return placement.key !== key; });
}

// The Start menu's Recommended list after launching `appId`: most recent
// first, no duplicates, at most MAX_RECENT_APPS.
function pushedRecent(recent, appId) {
  return [appId].concat(withoutId(recent, appId)).slice(0, MAX_RECENT_APPS);
}

// A Pins patch: the shelf and the workspace Pins, an empty workspace Pins object left out of the entry.
function pinHomes(next) {
  return { pins: next.pins, workspacePins: emptyToUnset(next.workspacePins) };
}

function emptyToUnset(workspacePins) {
  return Object.keys(workspacePins).length > 0 ? workspacePins : undefined;
}

// The next entry after a named intent (see the header). Intents:
//   { type: "pinApp", appId } / { type: "unpinApp", appId }
//       add to / remove from the Dock's Pins (the shelf; unpinApp also takes the
//       App off every workspace); a no-op when already so. An App has one home,
//       so pinApp takes it off the workspaces.
//   { type: "pinAppTo", appId, target, index }
//       pin to `target`, "shelf" or a workspace's Pin key (DockSections.pinKeyOf),
//       at `index` of that list, and nowhere else (DockSections.placePin).
//   { type: "rotateWorkspacePins", path }
//       the workspace Pins after workspaces were renumbered along `path`
//       (DockSections.rotatePins).
//   { type: "unpinAppFromDrag", appId }
//       unpin, and drop that Pin's Placed position in the same entry
//       (docs/SPEC.md "Input": drag out of the Dock).
//   { type: "setPlacements", placements }
//       the Placed positions after a drop within the Dock; only a Pin's
//       ("pin:<appId>") is kept, a Window Item's never persists.
//   { type: "pinStartApp", appId } / { type: "unpinStartApp", appId }
//       the same for the Start menu's own pinned list.
//   { type: "reorderStartPins", order }
//       the Start menu's pinned list, in a new order.
//   { type: "pushRecentApp", appId }
//       an App was launched from the Start menu.
//   { type: "setSettings", patch }
//       settings changed; a patched value of undefined or null puts that
//       setting back to its default. { type: "setSetting", key, value } is
//       the one-setting form.
//   { type: "resetSettings" }
//       every settings-window field back to its default; Pins, their Placed
//       positions, Start pins and recent apps are left alone.
// An intent folds onto `entry` and returns a new object; to apply several in
// a row, fold each onto the previous result. An unknown intent or one with
// no usable App id changes nothing.
function applyIntent(entry, intent) {
  var view = effectiveView(entry);
  var kind = isPlainObject(intent) ? intent.type : null;
  var appId = isPlainObject(intent) && typeof intent.appId === "string" && intent.appId.length > 0 ? intent.appId : null;
  var patch = {};
  if (kind === "pinApp" && appId) patch = pinHomes(view.pins.indexOf(appId) >= 0 ? view : DockSections.placePin(view, appId, "shelf"));
  else if (kind === "pinAppTo" && appId) patch = pinHomes(DockSections.placePin(view, appId, intent.target, intent.index));
  else if (kind === "unpinApp" && appId) patch = pinHomes(DockSections.withoutPin(view, appId));
  else if (kind === "rotateWorkspacePins") patch.workspacePins = emptyToUnset(DockSections.rotatePins(view.workspacePins, intent.path));
  else if (kind === "unpinAppFromDrag" && appId) {
    patch = pinHomes(DockSections.withoutPin(view, appId));
    patch.placements = unplaced(view.placements, "pin:" + appId); // DockModel.pinKey
  } else if (kind === "setPlacements") {
    patch.placements = effectivePlacements({ placements: intent.placements });
  } else if (kind === "pinStartApp" && appId) patch.startPins = withId(view.startPins, appId);
  else if (kind === "unpinStartApp" && appId) patch.startPins = withoutId(view.startPins, appId);
  else if (kind === "reorderStartPins") patch.startPins = uniqueStrings(intent.order);
  else if (kind === "pushRecentApp" && appId) patch.recentApps = pushedRecent(view.recentApps, appId);
  else if (kind === "setSettings") patch = intent.patch;
  else if (kind === "setSetting" && typeof intent.key === "string") patch[intent.key] = intent.value;
  else if (kind === "resetSettings") {
    var groups = settingsSchema();
    for (var g = 0; g < groups.length; g++) {
      for (var f = 0; f < groups[g].fields.length; f++) patch[groups[g].fields[f].key] = undefined;
    }
  }
  return mergeSettings(entry, patch);
}
// Whether `intent` would change `entry` at all: the shell's updateEntryInline answers false both for a write that failed
// and for one with nothing to write, so a caller that wants to tell a failure apart asks this first.
function intentChanges(entry, intent) {
  return JSON.stringify(applyIntent(entry, intent)) !== JSON.stringify(isPlainObject(entry) ? entry : {});
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    DEFAULT_ICON_SIZE: DEFAULT_ICON_SIZE,
    DEFAULT_REVEAL_DELAY_MS: DEFAULT_REVEAL_DELAY_MS,
    DEFAULT_HIDE_DELAY_MS: DEFAULT_HIDE_DELAY_MS,
    findPluginEntry: findPluginEntry,
    effectiveView: effectiveView,
    applyIntent: applyIntent,
    intentChanges: intentChanges,
    schemeColors: schemeColors,
    taskViewShown: taskViewShown,
    resolveStartIcon: resolveStartIcon,
    settingsSchema: settingsSchema,
  };
}
