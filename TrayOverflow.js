// Pure logic of the tray overflow (`showTray`; docs/SPEC.md "Tray overflow"; ADR 0006): which system tray items the flyout
// shows, the chevron's glyph, what a click on an item does, how the grid is sized, and which rows of an app's menu are drawn.
// The items are Quickshell's SystemTrayItem objects (TrayState.qml is the one file that imports the module); these functions
// only read their properties, so tests use plain objects. No Quickshell or QML imports, so the same file loads as a JS import
// inside the shell and via `require` under Node for the test suite.

// Nerd Font (Material Design) chevrons. The button points the way the flyout opens.
var GLYPH = { up: "\u{F0143}", down: "\u{F0140}", left: "\u{F0141}", right: "\u{F0142}" };

var MAX_COLUMNS = 5; // icons per row of the grid

// The glyph of the chevron button for the Dock's edge (DockGeometry.edge()): the flyout opens above a bottom Dock, below a top
// one, and beside a side one, so the chevron points that way.
function chevron(edge) {
  if (edge && edge.vertical) return edge.right ? GLYPH.left : GLYPH.right;
  return edge && edge.top ? GLYPH.down : GLYPH.up;
}

// The items the flyout shows, in the order Quickshell lists them (registration order, as Omarchy's bar does): the ones that are
// not Passive. A Passive item is one the app itself marks as having nothing to show. `passive` is the SystemTray `Status.Passive`
// value. Omarchy's bar also hides the items its own widgets stand in for; those widgets are on the Omarchy bar, not here.
function visibleItems(items, passive) {
  var list = items || [];
  var shown = [];
  for (var i = 0; i < list.length; i++) {
    if (list[i] && list[i].status !== passive) shown.push(list[i]);
  }
  return shown;
}

// Whether `item` is still among `items` (an app that removes its icon while its menu is open).
function listed(items, item) {
  return !!item && (items || []).indexOf(item) >= 0;
}

// The grid for `count` icons in cells of `cell` pixels with `gap` between: { columns, rows, width, height }. Up to MAX_COLUMNS
// icons per row; nothing at all for no icons.
function gridSize(count, cell, gap) {
  var n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0) return { columns: 0, rows: 0, width: 0, height: 0 };
  var columns = Math.min(n, MAX_COLUMNS);
  var rows = Math.ceil(n / columns);
  return {
    columns: columns,
    rows: rows,
    width: columns * cell + (columns - 1) * gap,
    height: rows * cell + (rows - 1) * gap,
  };
}

// What a click on an icon does. button: "left", "middle" or "right". Returns "activate", "secondaryActivate" or "menu" (show the
// app's own menu), or "" for any other button. A left click on an item that has only a menu (`onlyMenu`) shows the menu.
function pressAction(button, item) {
  if (button === "right") return "menu";
  if (button === "middle") return "secondaryActivate";
  if (button === "left") return item && item.onlyMenu ? "menu" : "activate";
  return "";
}

// How an item's menu is shown. Quickshell's own platform menu (`SystemTrayItem.display`, `QsMenuAnchor`) needs a QApplication, which
// a plugin cannot ask for (ADR 0006 D3), so it is never called; Omarchy's own tray draws the same way for a menu it can read:
//   "list"    the item publishes a D-Bus menu: the flyout draws its entries (QsMenuOpener);
//   "script"  it has no menu to read (Wine apps, or a menu with no layout): `omarchy-tray-context-menu <id>` asks the app to draw
//             its own.
function menuMode(item) {
  return item && item.hasMenu && item.menu ? "list" : "script";
}

// Whether a click on the app's menu is acted on, `nowMs` after the menu (or one of its levels) was drawn at `openedAtMs`: not for
// `settleMs` after, because the rows land under a pointer that has not moved and the second click of a double-click would choose
// whatever is there (or go back to the icons and activate an app). A clock that went backwards is not trusted: also false.
function clickAllowed(nowMs, openedAtMs, settleMs) {
  var elapsed = Number(nowMs) - Number(openedAtMs);
  return isFinite(elapsed) && elapsed >= Number(settleMs);
}

// The command that asks a menu-less item to draw its own menu, or null when it has no id. An argument list, never a shell line:
// the id is the app's own string.
function contextMenuCommand(item) {
  var id = item && item.id !== undefined && item.id !== null ? String(item.id) : "";
  return id === "" ? null : ["omarchy-tray-context-menu", id];
}

// The image source for an item's icon: only what Quickshell's own providers hand out (`image://icon/...`, `image://qsimage/...`)
// or a local file; anything else (a web address an app put in its icon name) is no image at all.
function iconSource(icon) {
  var source = String(icon || "");
  return /^(image:\/\/|file:\/\/\/)/.test(source) ? source : "";
}

// Whether an icon is a symbolic one (a name ending "-symbolic", before any "?path=" query), which carries one fixed fill and is
// painted in the text colour so it shows on any theme.
function iconSymbolic(icon) {
  return String(icon || "").split("?")[0].slice(-9) === "-symbolic";
}

// Whether a row of the menu's root level is left out. Apps built on some toolkits put their own name first as a submenu entry
// and a separator after it; Omarchy's tray hides both, and so does this. `depth` is how many submenus deep the list is (0 at the
// root); `index` the row's place in it; `title` the item's title.
function menuRowHidden(entry, index, depth, title) {
  if (depth > 0 || !entry) return false;
  if (entry.isSeparator && index <= 1) return true;
  return index === 0 && !!entry.hasChildren && String(entry.text || "").toLowerCase() === String(title || "").toLowerCase();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    GLYPH: GLYPH,
    MAX_COLUMNS: MAX_COLUMNS,
    chevron: chevron,
    visibleItems: visibleItems,
    listed: listed,
    gridSize: gridSize,
    pressAction: pressAction,
    menuMode: menuMode,
    clickAllowed: clickAllowed,
    contextMenuCommand: contextMenuCommand,
    iconSource: iconSource,
    iconSymbolic: iconSymbolic,
    menuRowHidden: menuRowHidden,
  };
}
