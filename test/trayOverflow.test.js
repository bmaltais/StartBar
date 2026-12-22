// TrayOverflow.js: which tray items the overflow shows, the chevron, what a click does, the grid and the menu's rows; and the rules that
// keep the QML (TrayState.qml, TrayView.qml, TrayMenu.qml, TrayCell.qml) to the item's own methods.
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../TrayOverflow.js");
const G = require("../DockGeometry.js");

const PASSIVE = 0;
const ACTIVE = 1;
const ATTENTION = 2;

test("the chevron points the way the flyout opens, for each edge", () => {
  assert.equal(T.chevron(G.edge("bottom")), T.GLYPH.up);
  assert.equal(T.chevron(G.edge("top")), T.GLYPH.down);
  assert.equal(T.chevron(G.edge("left")), T.GLYPH.right);
  assert.equal(T.chevron(G.edge("right")), T.GLYPH.left);
  assert.equal(T.chevron(undefined), T.GLYPH.up);
  for (const glyph of Object.values(T.GLYPH)) {
    assert.equal(Array.from(glyph).length, 1, "one code point");
    assert.ok(glyph.codePointAt(0) >= 0xf0001 && glyph.codePointAt(0) <= 0xf1af0, "Material Design block");
  }
});

test("visibleItems drops Passive items and keeps the order Quickshell lists them in", () => {
  const a = { id: "a", status: ACTIVE };
  const b = { id: "b", status: PASSIVE };
  const c = { id: "c", status: ATTENTION };
  const d = { id: "d", status: ACTIVE };
  assert.deepEqual(T.visibleItems([a, b, c, d], PASSIVE), [a, c, d]);
  assert.deepEqual(T.visibleItems([b], PASSIVE), []);
  assert.deepEqual(T.visibleItems([null, a, undefined], PASSIVE), [a]);
  assert.deepEqual(T.visibleItems(undefined, PASSIVE), []);
  assert.deepEqual(T.visibleItems([], PASSIVE), []);
});

test("listed says whether an item is still in the list (its app removed the icon while its menu was open)", () => {
  const a = { id: "a" };
  const b = { id: "b" };
  assert.equal(T.listed([a, b], a), true);
  assert.equal(T.listed([b], a), false);
  assert.equal(T.listed([a], null), false);
  assert.equal(T.listed(undefined, a), false);
});

test("the grid is up to five icons wide, and nothing for none", () => {
  assert.deepEqual(T.gridSize(0, 40, 4), { columns: 0, rows: 0, width: 0, height: 0 });
  assert.deepEqual(T.gridSize(1, 40, 4), { columns: 1, rows: 1, width: 40, height: 40 });
  assert.deepEqual(T.gridSize(3, 40, 4), { columns: 3, rows: 1, width: 128, height: 40 });
  assert.deepEqual(T.gridSize(5, 40, 4), { columns: 5, rows: 1, width: 216, height: 40 });
  assert.deepEqual(T.gridSize(6, 40, 4), { columns: 5, rows: 2, width: 216, height: 84 });
  assert.deepEqual(T.gridSize(11, 40, 4), { columns: 5, rows: 3, width: 216, height: 128 });
  assert.deepEqual(T.gridSize(-2, 40, 4), T.gridSize(0, 40, 4));
  assert.deepEqual(T.gridSize("x", 40, 4), T.gridSize(0, 40, 4));
});

test("left activates, middle is the secondary action, right shows the menu; an item with only a menu shows it on a left click", () => {
  const plain = { onlyMenu: false };
  const menuOnly = { onlyMenu: true };
  assert.equal(T.pressAction("left", plain), "activate");
  assert.equal(T.pressAction("left", menuOnly), "menu");
  assert.equal(T.pressAction("middle", plain), "secondaryActivate");
  assert.equal(T.pressAction("middle", menuOnly), "secondaryActivate");
  assert.equal(T.pressAction("right", plain), "menu");
  assert.equal(T.pressAction("right", menuOnly), "menu");
  assert.equal(T.pressAction("back", plain), "");
  assert.equal(T.pressAction("left", null), "activate");
});

test("an item's menu is drawn from its D-Bus menu, or the app is asked to draw its own (never SystemTrayItem.display, which needs a QApplication)", () => {
  assert.equal(T.menuMode({ hasMenu: true, menu: {} }), "list");
  assert.equal(T.menuMode({ hasMenu: true, menu: null }), "script");
  assert.equal(T.menuMode({ hasMenu: false, menu: null }), "script");
  assert.equal(T.menuMode({ hasMenu: false, menu: {} }), "script");
  assert.equal(T.menuMode(null), "script");
});

test("a click on the app's menu waits for the settle time after it was drawn, and a clock that went backwards is not trusted", () => {
  assert.equal(T.clickAllowed(1000, 1000, 250), false, "the double-click's second click");
  assert.equal(T.clickAllowed(1249, 1000, 250), false);
  assert.equal(T.clickAllowed(1250, 1000, 250), true);
  assert.equal(T.clickAllowed(5000, 1000, 250), true);
  assert.equal(T.clickAllowed(5000, 0, 250), true, "never drawn yet");
  assert.equal(T.clickAllowed(900, 1000, 250), false, "clock went back");
  assert.equal(T.clickAllowed(NaN, 1000, 250), false);
  assert.equal(T.clickAllowed(5000, undefined, 250), false);
});

test("the context-menu command is an argument list with the item's id as one argument, and nothing for no id", () => {
  assert.deepEqual(T.contextMenuCommand({ id: "wine-0x200d4-0" }), ["omarchy-tray-context-menu", "wine-0x200d4-0"]);
  assert.deepEqual(T.contextMenuCommand({ id: "a b; rm -rf ~" }), ["omarchy-tray-context-menu", "a b; rm -rf ~"]);
  assert.deepEqual(T.contextMenuCommand({ id: 7 }), ["omarchy-tray-context-menu", "7"]);
  for (const bad of [{ id: "" }, { id: null }, {}, null, undefined]) assert.equal(T.contextMenuCommand(bad), null, JSON.stringify(bad));
});

test("an icon loads only from Quickshell's providers or a local file, never a web address", () => {
  assert.equal(T.iconSource("image://icon/nm-signal-100"), "image://icon/nm-signal-100");
  assert.equal(T.iconSource("image://icon/steam_tray_mono?path=/home/u/.steam/public"), "image://icon/steam_tray_mono?path=/home/u/.steam/public");
  assert.equal(T.iconSource("image://qsimage/app/3"), "image://qsimage/app/3");
  assert.equal(T.iconSource("file:///usr/share/icons/a.png"), "file:///usr/share/icons/a.png");
  for (const bad of ["https://evil.example/a.png", "http://x/a.png", "ftp://x", "qrc:/a.png", "file://host/share/a.png", "/etc/passwd", "a.png", "", null, undefined]) {
    assert.equal(T.iconSource(bad), "", String(bad));
  }
});

test("a symbolic icon is recognised by its name, before any ?path= query", () => {
  assert.equal(T.iconSymbolic("image://icon/network-wireless-symbolic"), true);
  assert.equal(T.iconSymbolic("image://icon/network-wireless-symbolic?path=/x"), true);
  assert.equal(T.iconSymbolic("image://icon/steam"), false);
  assert.equal(T.iconSymbolic("image://icon/a?path=/x/foo-symbolic"), false);
  assert.equal(T.iconSymbolic(null), false);
});

test("the root menu hides the app's own name entry and the separators at its head; a submenu hides nothing", () => {
  const title = { text: "Dropbox", hasChildren: true };
  const sep = { isSeparator: true };
  const row = { text: "Quit", hasChildren: false };
  assert.equal(T.menuRowHidden(title, 0, 0, "dropbox"), true);
  assert.equal(T.menuRowHidden(title, 1, 0, "dropbox"), false);
  assert.equal(T.menuRowHidden({ text: "Dropbox", hasChildren: false }, 0, 0, "Dropbox"), false);
  assert.equal(T.menuRowHidden(sep, 0, 0, "x"), true);
  assert.equal(T.menuRowHidden(sep, 1, 0, "x"), true);
  assert.equal(T.menuRowHidden(sep, 2, 0, "x"), false);
  assert.equal(T.menuRowHidden(row, 0, 0, "x"), false);
  assert.equal(T.menuRowHidden(title, 0, 1, "dropbox"), false);
  assert.equal(T.menuRowHidden(sep, 0, 1, "x"), false);
  assert.equal(T.menuRowHidden(null, 0, 0, "x"), false);
});

// The QML side: nothing here runs under Node, so these read the source for the rules that keep the overflow to the item's own methods.
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const readQml = (file) => fs.readFileSync(path.join(root, file), "utf8").split("\n").map((line) => line.replace(/\/\/.*$/, "")).join("\n");
const TRAY_FILES = ["TrayState.qml", "TrayView.qml", "TrayMenu.qml", "TrayCell.qml"];

test("only TrayState.qml imports the SystemTray module a Quickshell update could remove", () => {
  const importing = fs.readdirSync(root).filter((name) => name.endsWith(".qml") && /^\s*import\s+Quickshell\.Services\.SystemTray\b/m.test(readQml(name)));
  assert.deepEqual(importing, ["TrayState.qml"]);
});

test("Service.qml loads the state through a Loader that is active only while showTray is on", () => {
  const code = readQml("Service.qml");
  assert.match(code, /Loader \{\s*\n\s*id: trayLoader\s*\n\s*active: root\.taskbar\.showTray\s*\n\s*source: "TrayState\.qml"/);
  assert.equal((code.match(/TrayState/g) || []).length, 1);
});

test("an item is acted on in TrayState.qml alone: its methods and the one command, run as an argument list", () => {
  const methods = /\.(activate|secondaryActivate|display|scroll)\(/;
  for (const file of TRAY_FILES.filter((name) => name !== "TrayState.qml")) {
    const code = readQml(file);
    assert.equal(methods.test(code.replace(/\bview\.tray\.(scroll|run)\(/g, "")), false, file + " calls a method of an item");
    assert.equal(/execDetached|Process\b|import Quickshell\.Io/.test(code), false, file + " runs a command");
  }
  const state = readQml("TrayState.qml");
  assert.deepEqual(state.match(/execDetached\([^)]*\)/g), ["execDetached(argv)"]);
  assert.match(state, /const argv = TrayOverflow\.contextMenuCommand\(item\)\s*\n\s*if \(argv\) Quickshell\.execDetached\(argv\)/);
});

test("the one call made on a menu entry is triggered(), and only in TrayMenu.qml", () => {
  assert.deepEqual(readQml("TrayMenu.qml").match(/\.triggered\(\)/g), [".triggered()"]);
  for (const file of TRAY_FILES.filter((name) => name !== "TrayMenu.qml")) assert.equal(/\.triggered\(\)/.test(readQml(file)), false, file);
});

test("an app's strings are drawn as plain text and its icons only through iconSource", () => {
  for (const file of TRAY_FILES) {
    const code = readQml(file);
    const texts = (code.match(/\bText \{/g) || []).length;
    const plain = (code.match(/textFormat: Text\.PlainText/g) || []).length;
    assert.equal(plain, texts, file + ": every Text is PlainText");
    for (const line of code.split("\n")) {
      if (/^\s*source:/.test(line)) assert.match(line, /iconSource|cell\.source/, file + ": " + line.trim());
    }
  }
  assert.match(readQml("TrayCell.qml"), /readonly property string source: TrayOverflow\.iconSource\(/);
});

test("every click in the app's menu is gated by the settle rule, and the menu is marked drawn when an item is set", () => {
  const code = readQml("TrayMenu.qml");
  assert.match(code, /function clickable\(\) \{ return TrayOverflow\.clickAllowed\(Date\.now\(\), box\.drawnAt, box\.settleMs\) \}/);
  assert.match(code, /onItemChanged: \{\s*\n\s*box\.reset\(\)\s*\n\s*if \(box\.item\) box\.drawn\(\)/);
  assert.match(code, /headerMouse[\s\S]*?onClicked: \{\s*\n\s*if \(box\.clickable\(\)\) box\.leave\(\)/);
  assert.match(code, /rowMouse[\s\S]*?onClicked: \{\s*\n\s*if \(!box\.clickable\(\)\) return/);
  assert.equal((code.match(/box\.drawn\(\)/g) || []).length, 3, "root, a level entered, a level left");
});

test("the view tears the menu's openers down before it clears the item they read, and never calls display()", () => {
  const view = readQml("TrayView.qml");
  assert.match(view, /function closeMenu\(\) \{\s*\n\s*menu\.reset\(\)\s*\n\s*view\.menuItem = null\s*\n\s*\}/);
  assert.equal((view.match(/view\.menuItem = null/g) || []).length, 1, "only closeMenu clears it");
  assert.equal((view.match(/view\.closeMenu\(\)/g) || []).length, 4, "open, gone (faded out), items changed, back");
  assert.equal(/\bdisplay\b/.test(readQml("TrayState.qml")), false);
});
