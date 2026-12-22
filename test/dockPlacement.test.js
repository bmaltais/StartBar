// DockPlacement.js: where popups stand, for each edge the Dock can sit on.
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../DockGeometry.js");
const P = require("../DockPlacement.js");

const bounds = { width: 1920, height: 1054 };
const popup = { width: 200, height: 160 };
const m = 4; // margin to the panel's edges
const s = 14; // shadow
const gap = 12; // between a card and the bar
const edge = G.edge;

// The bar on each edge: a 50 px bar of a 1920 × 1054 panel.
const bars = {
  bottom: { x: 0, y: 1004, width: 1920, height: 50 },
  top: { x: 0, y: 0, width: 1920, height: 50 },
  left: { x: 0, y: 0, width: 50, height: 1054 },
  right: { x: 1870, y: 0, width: 50, height: 1054 },
};
const place = (position, along) =>
  P.beside(edge(position), P.alongBar(edge(position), along, bars[position]), popup, bounds, m, s, gap);

test("a popup keeps `gap` clear of the bar's edge, not of the Item inside the bar", () => {
  const item = { x: 500, y: 1011, width: 44, height: 35 }; // inside the bar, 7 px from its edge
  // The card's bottom edge (window bottom less the shadow) is 12 px above the bar.
  const bottom = place("bottom", item);
  assert.equal(bottom.y + popup.height - s, 1004 - gap);
  const top = place("top", { x: 500, y: 8, width: 44, height: 35 });
  assert.equal(top.y + s, 50 + gap);
  const left = place("left", { x: 3, y: 300, width: 44, height: 38 });
  assert.equal(left.x + s, 50 + gap);
  const right = place("right", { x: 1873, y: 300, width: 44, height: 38 });
  assert.equal(right.x + popup.width - s, 1870 - gap);
});

test("across the bar a popup is centred on the Item", () => {
  assert.equal(place("bottom", { x: 500, y: 1011, width: 44, height: 35 }).x, 522 - 100);
  assert.equal(place("top", { x: 500, y: 8, width: 44, height: 35 }).x, 522 - 100);
  assert.equal(place("left", { x: 3, y: 300, width: 44, height: 38 }).y, 319 - 80);
  assert.equal(place("right", { x: 1873, y: 300, width: 44, height: 38 }).y, 319 - 80);
});

test("the Preview, the Item menu and the Start menu keep the same gap from the bar", () => {
  const menu = P.startMenu({
    edge: edge("bottom"), alignment: "left", button: { x: 12, y: 1008 }, size: { width: 760, height: 640 },
    panel: bounds, barHeight: 50, margin: m, gap,
  });
  assert.equal(menu.y + 640, 1004 - gap);
  assert.equal(menu.x, 12, "the same space to the screen's edge as to the bar");
});

test("a popup is kept inside the panel by the margin, on both axes", () => {
  assert.equal(place("bottom", { x: 0, y: 1011, width: 44, height: 35 }).x, m);
  assert.equal(place("bottom", { x: 1890, y: 1011, width: 44, height: 35 }).x, 1920 - 200 - m);
  assert.equal(place("left", { x: 3, y: 10, width: 44, height: 38 }).y, m);
  assert.equal(place("left", { x: 3, y: 1040, width: 44, height: 38 }).y, 1054 - 160 - m);
});

test("the Bar menu stands beside the bar at the pointer", () => {
  const at = (position, point) => place(position, { x: point.x, y: point.y, width: 0, height: 0 });
  const point = { x: 900, y: 600 };
  assert.deepEqual(at("left", point), { x: 50 + gap - s, y: 520 });
  assert.deepEqual(at("right", point), { x: 1870 - 200 - gap + s, y: 520 });
  assert.equal(at("bottom", point).x, 800);
  assert.equal(at("bottom", point).y, 1004 - 160 - gap + s);
  assert.equal(at("top", point).y, 50 + gap - s);
});

test("a Preview slides out of the Dock's edge, away from the screen", () => {
  assert.deepEqual(P.slide(edge("bottom")), { x: 0, y: 1 });
  assert.deepEqual(P.slide(edge("top")), { x: 0, y: -1 });
  assert.deepEqual(P.slide(edge("left")), { x: -1, y: 0 });
  assert.deepEqual(P.slide(edge("right")), { x: 1, y: 0 });
});

test("the Bar menu's submenu opens on its right, or on its left for a right Dock", () => {
  assert.deepEqual(P.submenu(edge("bottom"), 239 + 28, s), { opensLeft: false, x: 267 - 28 - 1 });
  assert.deepEqual(P.submenu(edge("left"), 267, s), { opensLeft: false, x: 238 });
  assert.deepEqual(P.submenu(edge("right"), 267, s), { opensLeft: true, x: 28 });
});

function start(position, alignment, extra) {
  return P.startMenu(Object.assign({
    edge: edge(position), alignment, button: { x: 12, y: 58 }, size: { width: 760, height: 640 },
    panel: bounds, barHeight: 50, margin: m, gap,
  }, extra));
}

test("the Start menu stands above a bottom Dock and below a top one, the gap away", () => {
  assert.deepEqual(start("bottom", "left"), { x: 12, y: 1054 - 50 - 640 - gap });
  assert.deepEqual(start("top", "left"), { x: 12, y: 50 + gap });
  assert.equal(start("bottom", "center").x, (1920 - 760) / 2);
});

test("beside a side Dock the Start menu lines up with the Start button, or is centred", () => {
  assert.deepEqual(start("left", "left"), { x: 50 + gap, y: 58 });
  assert.deepEqual(start("right", "left"), { x: 1920 - 50 - 760 - gap, y: 58 });
  assert.equal(start("left", "center").y, (1054 - 640) / 2);
});

test("the Start menu stays on screen", () => {
  assert.equal(start("bottom", "left", { button: { x: -30, y: 0 } }).x, m);
  assert.equal(start("bottom", "left", { button: { x: 1900, y: 0 } }).x, 1920 - 760 - m);
  assert.equal(start("left", "left", { button: { x: 0, y: 1000 } }).y, 1054 - 640 - m);
});

test("the Start menu's room is the panel less a bar along the top or bottom and the gap to it", () => {
  assert.equal(P.startMenuRoom(edge("bottom"), 1054, 50, m, gap), 1054 - 50 - gap - m);
  assert.equal(P.startMenuRoom(edge("top"), 1054, 50, m, gap), 1054 - 50 - gap - m);
  assert.equal(P.startMenuRoom(edge("left"), 1054, 50, m, gap), 1054 - 2 * m);
});

// The end block (Status button and clock) of the 50 px bar of the 1920 × 1054 panel, as DockGeometry lays it out.
const blocks = {
  bottom: { x: 1780, y: 1008, width: 124, height: 42 },
  top: { x: 1780, y: 4, width: 124, height: 42 },
  left: { x: 4, y: 960, width: 42, height: 78 },
  right: { x: 1874, y: 960, width: 42, height: 78 },
};
const quick = { width: 360, height: 420 };

function quickSettings(position, extra) {
  return P.quickSettings(Object.assign({
    edge: edge(position), block: blocks[position], size: quick, panel: bounds, barHeight: 50, margin: m, gap,
  }, extra));
}

test("the Quick Settings flyout rises from the bottom right, `margin` in from the panel's edge", () => {
  assert.deepEqual(quickSettings("bottom"), { x: 1920 - 360 - m, y: 1054 - 50 - 420 - gap });
  assert.deepEqual(quickSettings("top"), { x: 1920 - 360 - m, y: 50 + gap });
});

test("beside a side Dock the Quick Settings flyout's foot is level with the end block's", () => {
  const left = quickSettings("left");
  assert.deepEqual(left, { x: 50 + gap, y: 960 + 78 - 420 });
  assert.equal(left.y + quick.height, blocks.left.y + blocks.left.height);
  assert.deepEqual(quickSettings("right"), { x: 1920 - 50 - 360 - gap, y: 960 + 78 - 420 });
});

// The `^` button of the end block's rectangles above: 32 px, 4 px before the Status button.
const buttons = {
  bottom: { x: 1744, y: 1010, width: 32, height: 32 },
  top: { x: 1744, y: 8, width: 32, height: 32 },
  left: { x: 8, y: 900, width: 32, height: 32 },
  right: { x: 1880, y: 900, width: 32, height: 32 },
};
const small = { width: 220, height: 130 };

function tray(position, extra) {
  return P.trayFlyout(Object.assign({
    edge: edge(position), button: buttons[position], size: small, panel: bounds, barHeight: 50, margin: m, gap,
  }, extra));
}

test("the tray flyout is centred over the ^ button on a bottom Dock and under it on a top Dock, at Quick Settings' distance from the bar", () => {
  const bottom = tray("bottom");
  assert.deepEqual(bottom, { x: 1744 + 16 - 110, y: 1054 - 50 - 130 - gap });
  assert.equal(bottom.x + small.width / 2, buttons.bottom.x + buttons.bottom.width / 2);
  assert.equal(bottom.y, quickSettings("bottom", { size: small }).y);
  const top = tray("top");
  assert.deepEqual(top, { x: 1744 + 16 - 110, y: 50 + gap });
  assert.equal(top.y, quickSettings("top", { size: small }).y);
});

test("beside a side Dock the tray flyout is centred on the ^ button along the bar", () => {
  const left = tray("left");
  assert.deepEqual(left, { x: 50 + gap, y: 900 + 16 - 65 });
  assert.equal(left.y + small.height / 2, buttons.left.y + buttons.left.height / 2);
  assert.deepEqual(tray("right"), { x: 1920 - 50 - 220 - gap, y: 900 + 16 - 65 });
});

test("the tray flyout is clamped by `margin` at both ends of the screen", () => {
  const at = (position, x, y) => tray(position, { button: Object.assign({}, buttons[position], { x: x, y: y }) });
  // A button near the left end cannot push the card off it; one at the far right stops `margin` short of the edge.
  assert.equal(at("bottom", 0, 1010).x, m);
  assert.equal(at("bottom", 1888, 1010).x, 1920 - 220 - m);
  assert.equal(at("top", 0, 8).x, m);
  assert.equal(at("top", 1888, 8).x, 1920 - 220 - m);
  // The same up and down a side Dock.
  assert.equal(at("left", 8, 0).y, m);
  assert.equal(at("left", 8, 1022).y, 1054 - 130 - m);
  assert.equal(at("right", 1880, 0).y, m);
  assert.equal(at("right", 1880, 1022).y, 1054 - 130 - m);
});

test("the tray flyout does not move Quick Settings' placement: that one stays right-aligned", () => {
  assert.equal(quickSettings("bottom").x, 1920 - 360 - m);
  assert.notEqual(tray("bottom").x, 1920 - small.width - m);
});

test("the Quick Settings flyout stays on screen", () => {
  // A card taller than the room above the bar is pinned to the top margin; one wider than the panel to the left margin.
  assert.equal(quickSettings("bottom", { size: { width: 360, height: 2000 } }).y, m);
  assert.equal(quickSettings("bottom", { size: { width: 3000, height: 420 } }).x, m);
  // A block near the top of a side Dock cannot lift the card above the margin; one past the foot cannot push it below.
  assert.equal(quickSettings("left", { block: { x: 4, y: 0, width: 42, height: 40 } }).y, m);
  assert.equal(quickSettings("right", { block: { x: 1874, y: 1200, width: 42, height: 78 } }).y, 1054 - 420 - m);
});

test("union is the box around the visible rectangles, ignoring empty or missing ones", () => {
  assert.deepEqual(P.union([{ x: 1700, y: 1010, width: 60, height: 34 }, { x: 1764, y: 1010, width: 140, height: 34 }]), { x: 1700, y: 1010, width: 204, height: 34 });
  assert.deepEqual(P.union([{ x: 4, y: 900, width: 42, height: 40 }, { x: 4, y: 944, width: 42, height: 78 }]), { x: 4, y: 900, width: 42, height: 122 });
  assert.deepEqual(P.union([{ x: 0, y: 0, width: 0, height: 20 }, { x: 5, y: 6, width: 7, height: 8 }, null]), { x: 5, y: 6, width: 7, height: 8 });
  assert.deepEqual(P.union([]), { x: 0, y: 0, width: 0, height: 0 });
});
