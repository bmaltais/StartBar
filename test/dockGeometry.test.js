// DockGeometry.js: where the bar and what stands on it sit, on each edge.
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../DockGeometry.js");

// A 1920 × 1054 panel, a 50 px bar, five Items, a Start button, a clock.
function opts(position, extra) {
  const column = position === "left" || position === "right";
  return Object.assign({
    position,
    alignment: "left",
    barHeight: 50,
    panelWidth: 1920,
    panelHeight: 1054,
    shown: 1,
    autoHide: false,
    revealStripHeight: 4,
    edgePad: 12,
    start: { size: 42 },
    clock: column ? { visible: true, width: 40, height: 30 } : { visible: true, width: 60, height: 30 },
    row: column ? { width: 44, height: 300 } : { width: 300, height: 35 },
  }, extra);
}

test("edge names the four edges, and anything else is the bottom", () => {
  assert.deepEqual(G.POSITIONS, ["top", "left", "right", "bottom"]);
  assert.equal(G.edge("top").top, true);
  assert.equal(G.edge("left").vertical, true);
  assert.equal(G.edge("right").vertical, true);
  assert.equal(G.edge("bottom").vertical, false);
  assert.equal(G.edge("middle").position, "bottom");
  assert.equal(G.edge(undefined).bottom, true);
});

test("bottom: the bar fills the foot of the panel and the group sits centred in it", () => {
  const l = G.layout(opts("bottom"));
  assert.deepEqual(l.bar, { x: 0, y: 1004, width: 1920, height: 50 });
  assert.deepEqual(l.border, { x: 0, y: 0, width: 1920, height: 1 });
  // Items start after the Start button (42 + 4) and the edge padding.
  assert.deepEqual(l.row, { x: 58, y: 1011.5, width: 300, height: 35 });
  assert.deepEqual(l.start, { x: 12, y: 1008, width: 42, height: 42 });
  assert.deepEqual(l.clock, { x: 1844, y: 1014, width: 60, height: 30 });
});

test("top mirrors the bottom, with the border on the lower edge", () => {
  const l = G.layout(opts("top"));
  assert.deepEqual(l.bar, { x: 0, y: 0, width: 1920, height: 50 });
  assert.deepEqual(l.border, { x: 0, y: 49, width: 1920, height: 1 });
  assert.equal(l.row.y, 7.5);
  assert.equal(l.start.y, 4);
  assert.equal(l.clock.y, 10);
  assert.equal(l.row.x, 58);
});

test("left is a column down the left edge, the clock at its foot", () => {
  const l = G.layout(opts("left"));
  assert.equal(l.vertical, true);
  assert.deepEqual(l.bar, { x: 0, y: 0, width: 50, height: 1054 });
  assert.deepEqual(l.border, { x: 49, y: 0, width: 1, height: 1054 });
  assert.deepEqual(l.row, { x: 3, y: 58, width: 44, height: 300 });
  assert.deepEqual(l.start, { x: 4, y: 12, width: 42, height: 42 });
  assert.deepEqual(l.clock, { x: 5, y: 1008, width: 40, height: 30 });
});

test("right is the left turned to face the other way, the border on the bar's inner side", () => {
  const l = G.layout(opts("right"));
  assert.deepEqual(l.bar, { x: 1870, y: 0, width: 50, height: 1054 });
  assert.deepEqual(l.border, { x: 0, y: 0, width: 1, height: 1054 });
  assert.equal(l.row.x, 1873);
  assert.equal(l.start.x, 1874);
  assert.equal(l.clock.x, 1875);
  assert.equal(l.row.y, 58);
});

test("centred icons centre the Start button and Items together along the bar", () => {
  const row = G.layout(opts("bottom", { alignment: "center" }));
  assert.equal(row.row.x, (1920 - (46 + 300)) / 2 + 46);
  assert.equal(row.start.x, row.row.x - 46);
  const column = G.layout(opts("left", { alignment: "center" }));
  assert.equal(column.row.y, (1054 - (46 + 300)) / 2 + 46);
  assert.equal(column.start.y, column.row.y - 46);
});

test("hidden parks every element just beyond the edge, and shown 0.5 is halfway", () => {
  const bottom = G.layout(opts("bottom", { shown: 0 }));
  assert.equal(bottom.bar.y, 1054);
  assert.equal(bottom.row.y, 1054);
  assert.equal(bottom.start.y, 1054);
  assert.equal(bottom.clock.y, 1054);
  const top = G.layout(opts("top", { shown: 0 }));
  assert.equal(top.bar.y, -50);
  assert.equal(top.row.y + top.row.height, 0);
  const left = G.layout(opts("left", { shown: 0 }));
  assert.equal(left.bar.x, -50);
  assert.equal(left.row.x + left.row.width, 0);
  const right = G.layout(opts("right", { shown: 0 }));
  assert.equal(right.bar.x, 1920);
  assert.equal(right.row.x, 1920);
  const half = G.layout(opts("bottom", { shown: 0.5 }));
  assert.equal(half.bar.y, (1004 + 1054) / 2);
});

test("the Reveal Strip is a band along the Dock's edge, only with auto-hide", () => {
  assert.equal(G.layout(opts("bottom")).strip.height, 0);
  assert.deepEqual(G.layout(opts("bottom", { autoHide: true })).strip, { x: 0, y: 1050, width: 1920, height: 4 });
  assert.deepEqual(G.layout(opts("top", { autoHide: true })).strip, { x: 0, y: 0, width: 1920, height: 4 });
  assert.deepEqual(G.layout(opts("left", { autoHide: true })).strip, { x: 0, y: 0, width: 4, height: 1054 });
  assert.deepEqual(G.layout(opts("right", { autoHide: true })).strip, { x: 1916, y: 0, width: 4, height: 1054 });
});

test("an absent Start button takes no room and a hidden clock none either", () => {
  const l = G.layout(opts("bottom", { start: { size: 0 }, clock: { visible: false, width: 0, height: 0 } }));
  assert.equal(l.row.x, 12);
  assert.equal(l.start.width, 0);
});

test("every element stays inside the bar's thickness when shown, on every edge", () => {
  for (const position of G.POSITIONS) {
    const l = G.layout(opts(position));
    const e = G.edge(position);
    const across = (r) => (e.vertical ? [r.x - l.bar.x, r.x - l.bar.x + r.width] : [r.y - l.bar.y, r.y - l.bar.y + r.height]);
    for (const name of ["row", "start", "clock"]) {
      const [near, far] = across(l[name]);
      assert.ok(near >= 0 && far <= 50, `${position} ${name} ${near}..${far}`);
    }
  }
});

function fit(position, count, extra) {
  const column = position === "left" || position === "right";
  return G.iconSize(Object.assign({
    position, panelWidth: 1920, panelHeight: 1054, barHeight: 50, iconSize: 48, pad: 16, spacing: 2,
    edgePad: 12, rows: G.itemRows(count), start: { size: 42 }, clock: { visible: false, width: 0, height: 0 },
  }, extra));
}

test("icons are iconSize at most and fit inside the bar", () => {
  assert.equal(fit("bottom", 5), 30);
  assert.equal(fit("bottom", 5, { iconSize: 20 }), 20);
  assert.equal(fit("bottom", 5, { barHeight: 24 }), 16);
  assert.equal(fit("bottom", 0), 30);
});

test("icons shrink to fit the bar's length, a column's being the panel's height", () => {
  assert.equal(fit("bottom", 40), 27);
  assert.ok(fit("left", 40) < 30, "a 1054 px column cannot hold 40 icons at full size");
  assert.equal(fit("left", 10), 30);
  assert.ok(fit("bottom", 200) >= 16);
});

test("the clock's room is taken off the bar's length, along the other axis for a column", () => {
  const wide = fit("bottom", 40, { clock: { visible: true, width: 80, height: 30 } });
  assert.ok(wide <= fit("bottom", 40));
  const tall = fit("left", 20, { clock: { visible: true, width: 40, height: 30 } });
  assert.ok(tall <= fit("left", 20));
});

test("an Item's slot: dots below, above, or beside the icon", () => {
  assert.deepEqual(G.slot("bottom", 30, 2), { height: 35, iconTopMargin: 0, iconOffset: 0 });
  assert.deepEqual(G.slot("top", 30, 2), { height: 35, iconTopMargin: 5, iconOffset: 0 });
  assert.deepEqual(G.slot("left", 30, 2), { height: 38, iconTopMargin: 4, iconOffset: 2 });
  assert.deepEqual(G.slot("right", 30, 2), { height: 38, iconTopMargin: 4, iconOffset: -4 });
});

test("where the dots stand in a slot, for a row of three and a column of one", () => {
  const icon = { y: 0, height: 30 };
  assert.deepEqual(G.dots("bottom", 46, icon, { width: 18, height: 3 }, 2), { x: 14, y: 32 });
  assert.deepEqual(G.dots("top", 46, { y: 5, height: 30 }, { width: 18, height: 3 }, 2), { x: 14, y: 0 });
  assert.deepEqual(G.dots("left", 46, { y: 4, height: 30 }, { width: 3, height: 6 }, 2), { x: 2, y: 16 });
  assert.deepEqual(G.dots("right", 46, { y: 4, height: 30 }, { width: 3, height: 6 }, 2), { x: 41, y: 16 });
});

// --- Slots of different lengths ---------------------------------------------

const stack = (count) => ({ key: "s" + count, kind: "stack", count });
const label = (count) => ({ key: "l" + count, kind: "label", count });
const item = (key) => ({ key, kind: "item", count: 1 });
const split = { key: "split", kind: "split", count: 1 };

test("an Item's slot is its icon plus what it takes beside it, as the uniform row had", () => {
  assert.equal(G.slotLength(item("a"), 30, 16), 46);
  assert.equal(G.slotLength(item("a"), 30, 8, true), 38);
  assert.equal(G.slotExtra(G.edge("bottom"), 16), 16);
  assert.equal(G.slotExtra(G.edge("left"), 16), 8);
});

test("a stack is Spacedock's: a small icon plus an offset for each icon after the first", () => {
  // small = round(30 * 0.82) = 25, step = round(25 * 0.42) = 11
  assert.equal(G.slotLength(stack(1), 30, 16), 25);
  assert.equal(G.slotLength(stack(2), 30, 16), 36);
  assert.equal(G.slotLength(stack(3), 30, 16), 47);
  assert.equal(G.slotLength(stack(9), 30, 16), 47, "a stack shows at most three icons");
  assert.equal(G.slotLength(stack(3), 30, 8, true), 47, "along a column too");
});

test("a label fits 1-3 digits and a split is a thin divider", () => {
  // 8 px of room plus round(30 * 0.3) = 9 px a character
  assert.deepEqual([1, 2, 3].map((n) => G.slotLength(label(n), 30, 16)), [17, 26, 35]);
  assert.equal(G.slotLength(label(0), 30, 16), 17, "an empty label still takes one character");
  // in a column the digits stand side by side: one line of text, 8 + round(30 * 0.5)
  assert.deepEqual([1, 3].map((n) => G.slotLength(label(n), 30, 8, true)), [23, 23]);
  assert.equal(G.slotLength(split, 30, 16), 9);
  assert.equal(G.slotLength(split, 48, 16), 9);
});

test("a label after another Section starts with a gap of three quarters of an icon, along a row or a column", () => {
  const next = (count) => Object.assign(label(count), { gap: true });
  assert.equal(G.labelLead(next(1), 30), 23);
  assert.equal(G.labelLead(label(1), 30), 0, "the first label has no one to be set apart from");
  assert.equal(G.slotLength(next(1), 30, 16), 17 + 23);
  assert.equal(G.slotLength(next(1), 30, 8, true), 23 + 23);
  assert.equal(G.slotLength(Object.assign(item("a"), { gap: true }), 30, 16), 46, "only a label has one");
  const rows = [item("a"), next(1), item("b")];
  assert.deepEqual(G.slotOffsets(rows, 30, 16, 2), [
    { start: 0, length: 46 }, { start: 48, length: 40 }, { start: 90, length: 46 },
  ]);
  const fit = (gap) => G.iconSize({ position: "bottom", panelWidth: 160, panelHeight: 80, barHeight: 80, iconSize: 48, pad: 16, spacing: 2, edgePad: 0, start: { size: 0 }, clock: { visible: false, width: 0, height: 0 }, rows: [item("a"), gap ? next(1) : label(1), item("b")] });
  assert.equal(fit(false), 48);
  assert.ok(fit(true) < 48, "the fit counts the gap");
});

test("slotOffsets lays the rows end to end with the spacing between", () => {
  const rows = [label(1), stack(3), item("a"), split, item("b")];
  assert.deepEqual(G.slotOffsets(rows, 30, 16, 2), [
    { start: 0, length: 17 },
    { start: 19, length: 47 },
    { start: 68, length: 46 },
    { start: 116, length: 9 },
    { start: 127, length: 46 },
  ]);
  assert.deepEqual(G.slotOffsets([], 30, 16, 2), []);
});

test("a uniform row's offsets are index * step, as before", () => {
  const offsets = G.slotOffsets(G.itemRows(5), 30, 16, 2);
  offsets.forEach((o, i) => assert.deepEqual(o, { start: i * 48, length: 46 }));
});

test("with only Items the fit is what counting them gave", () => {
  // the formula before rows: natural fit, else floor(available / count) - extra, never under 16
  const before = (position, count, extra) => {
    const o = Object.assign({
      position, panelWidth: 1920, panelHeight: 1054, barHeight: 50, iconSize: 48, pad: 16, spacing: 2,
      edgePad: 12, start: { size: 42 }, clock: { visible: true, width: 60, height: 30 },
    }, extra);
    const e = G.edge(position);
    const base = Math.max(16, Math.min(o.iconSize, o.barHeight - 20));
    if (count <= 0) return base;
    const reserve = (o.start.size + 4) + (e.vertical ? o.clock.height + 16 : o.clock.width + 32);
    const maxLength = Math.max(0, (e.vertical ? o.panelHeight : o.panelWidth) - o.edgePad * 2 - 2 * reserve);
    const available = Math.max(0, maxLength - o.spacing * Math.max(0, count - 1));
    const slotExtra = e.vertical ? 8 : o.pad;
    return (base + slotExtra) * count <= available ? base : Math.max(16, Math.floor(available / count) - slotExtra);
  };
  for (const position of G.POSITIONS) {
    for (const barHeight of [24, 50, 90]) {
      for (const panelWidth of [300, 1920]) {
        for (let count = 0; count <= 60; count++) {
          const extra = { barHeight, panelWidth, panelHeight: panelWidth === 300 ? 500 : 1054, clock: { visible: true, width: 60, height: 30 } };
          assert.equal(fit(position, count, extra), before(position, count, extra), `${position} ${barHeight} ${panelWidth} x${count}`);
        }
      }
    }
  }
});

test("a row of a label, a stack and Items fits: the largest icon whose row is inside the bar", () => {
  const rows = [label(2), stack(3), item("a"), item("b"), split, label(1), stack(2), item("c"), item("d"), item("e")];
  const length = (icon) => {
    const offsets = G.slotOffsets(rows, icon, 16, 2);
    return offsets[offsets.length - 1].start + offsets[offsets.length - 1].length;
  };
  assert.equal(fit("bottom", 0, { rows }), 30, "plenty of room: the bar's own size");
  for (const panelWidth of [380, 420, 460, 490]) {
    const icon = fit("bottom", 0, { rows, panelWidth });
    const room = panelWidth - 24 - 2 * 46;
    assert.ok(icon >= 16 && icon < 30, `${panelWidth}: ${icon}`);
    assert.ok(length(icon) <= room, `${panelWidth}: ${icon} fits ${length(icon)} <= ${room}`);
    assert.ok(length(icon + 1) > room, `${panelWidth}: ${icon + 1} would not fit`);
  }
  assert.equal(fit("bottom", 0, { rows, panelWidth: 200 }), 16, "never under the floor");
});

test("labels and stacks take less of the bar than the Items they stand for", () => {
  const items = G.itemRows(6);
  const folded = [label(1), stack(3), label(1), stack(2), label(1), stack(1)];
  const tight = { panelWidth: 520 };
  assert.ok(fit("bottom", 0, Object.assign({ rows: folded }, tight)) >= fit("bottom", 0, Object.assign({ rows: items }, tight)));
});

// --- Anchor hold ---
const holdOpts = {
  position: "bottom", panelWidth: 1000, panelHeight: 80, barHeight: 50, iconSize: 48, pad: 16, spacing: 2, edgePad: 12,
  start: { size: 40 }, clock: { visible: true, width: 60, height: 30 },
};

test("fitsAt says whether rows fit the bar's length at an icon size", () => {
  const rows = G.itemRows(10);
  // 10 Items of icon 40 + 16 pad, 2 apart = 578; the room is 1000 - 24 - 2 * (44 + 92) = 704.
  assert.equal(G.fitsAt(holdOpts, rows, 40), true);
  assert.equal(G.fitsAt(holdOpts, G.itemRows(14), 40), false);
  assert.equal(G.fitsAt(holdOpts, G.itemRows(14), 16), true);
});

test("the hold's room runs from the Start button's end to the clock's start, on a row or a column", () => {
  assert.deepEqual(G.rowBounds(holdOpts), { min: 56, max: 908 });
  const column = Object.assign({}, holdOpts, { position: "left", panelHeight: 600, clock: { visible: true, width: 40, height: 30 } });
  assert.deepEqual(G.rowBounds(column), { min: 56, max: 600 - 46 });
});

test("the hold puts the Section's start back where the pointer found it", () => {
  const bounds = G.rowBounds(holdOpts);
  // The Section started 300 px along the bar; its start is now 140 px into a longer row.
  assert.equal(G.holdOrigin(300, 140, 500, bounds), 160);
  // The row grew further and its start is 100 px further in: the origin moves back by as much.
  assert.equal(G.holdOrigin(300, 240, 500, bounds), 60);
});

test("the hold is clamped at the bar's ends, and a row longer than the room starts at the bar's start", () => {
  const bounds = G.rowBounds(holdOpts);
  assert.equal(G.holdOrigin(300, 290, 500, bounds), 56);
  assert.equal(G.holdOrigin(900, 10, 500, bounds), 408);
  assert.equal(G.holdOrigin(500, 0, 2000, bounds), 56);
});

test("a stack's icons are 0.82 of the icon, each offset 0.42 of that along the bar and a tenth of it up", () => {
  assert.equal(G.stackSmall(48), 39);
  assert.equal(G.stackStep(48), 16);
  assert.equal(G.stackRise(48), 4);
  assert.equal(G.slotLength({ kind: "stack", count: 3 }, 48, 16, false), 39 + 16 * 2);
  assert.equal(G.slotLength({ kind: "stack", count: 3 }, 48, 8, true), 39 + 16 * 2, "a column measures a stack the same way along y");
});

// --- The Status button, before the clock (docs/SPEC.md "The bar") ---

const status = () => ({ visible: true, width: 36, height: 36 });

test("bottom: the Status button stands 4 px before the clock, centred across the bar", () => {
  const l = G.layout(opts("bottom", { status: status() }));
  assert.deepEqual(l.status, { x: 1804, y: 1011, width: 36, height: 36 });
  // The clock is where it was.
  assert.deepEqual(l.clock, { x: 1844, y: 1014, width: 60, height: 30 });
  assert.equal(l.status.x + l.status.width + G.END_GAP, l.clock.x);
});

test("top mirrors it, and a column stacks the Status button above the clock", () => {
  assert.deepEqual(G.layout(opts("top", { status: status() })).status, { x: 1804, y: 7, width: 36, height: 36 });
  const left = G.layout(opts("left", { status: status() }));
  assert.deepEqual(left.status, { x: 7, y: 968, width: 36, height: 36 });
  assert.deepEqual(left.clock, { x: 5, y: 1008, width: 40, height: 30 });
  assert.equal(left.status.y + left.status.height + G.END_GAP, left.clock.y);
  assert.deepEqual(G.layout(opts("right", { status: status() })).status, { x: 1877, y: 968, width: 36, height: 36 });
});

test("with no clock the Status button takes the block's far end, 16 px in", () => {
  const noClock = { clock: { visible: false, width: 0, height: 0 } };
  assert.deepEqual(G.layout(opts("bottom", Object.assign({ status: status() }, noClock))).status, { x: 1868, y: 1011, width: 36, height: 36 });
  assert.deepEqual(G.layout(opts("left", Object.assign({ status: status() }, noClock))).status, { x: 7, y: 1002, width: 36, height: 36 });
});

test("an absent or hidden Status button takes no room and changes nothing else", () => {
  for (const position of G.POSITIONS) {
    const plain = G.layout(opts(position));
    for (const hidden of [undefined, { visible: false, width: 36, height: 36 }]) {
      const l = G.layout(opts(position, { status: hidden }));
      for (const name of ["bar", "border", "strip", "start", "clock", "row"]) assert.deepEqual(l[name], plain[name], `${position} ${name}`);
      assert.equal(l.status.width, 0);
      assert.equal(l.status.height, 0);
    }
    assert.deepEqual(G.rowBounds(opts(position, { status: { visible: false, width: 36, height: 36 } })), G.rowBounds(opts(position)));
  }
});

test("the end block's room is the Status button, the gap and the clock, with the clock's own margins", () => {
  // A row: (36 + 4 + 60) + 32; a column: (36 + 4 + 30) + 16 (the old clock: 60 + 32 and 30 + 16).
  assert.equal(G.rowBounds(opts("bottom", { status: status() })).max, 1920 - 132);
  assert.equal(G.rowBounds(opts("left", { status: status() })).max, 1054 - 86);
  // With no clock, the Status button alone: 36 + 32 and 36 + 16.
  const noClock = { clock: { visible: false, width: 0, height: 0 } };
  assert.equal(G.rowBounds(opts("bottom", Object.assign({ status: status() }, noClock))).max, 1920 - 68);
  assert.equal(G.rowBounds(opts("left", Object.assign({ status: status() }, noClock))).max, 1054 - 52);
});

test("the Status button's room is taken off the Items' length, so icons shrink as for the clock", () => {
  const withClock = { clock: { visible: true, width: 60, height: 30 } };
  const plain = fit("bottom", 40, withClock);
  const wide = fit("bottom", 40, Object.assign({ status: { visible: true, width: 120, height: 36 } }, withClock));
  assert.ok(wide < plain, `${wide} < ${plain}`);
  const column = fit("left", 24, { clock: { visible: true, width: 40, height: 30 } });
  assert.ok(fit("left", 24, { clock: { visible: true, width: 40, height: 30 }, status: { visible: true, width: 36, height: 120 } }) < column);
  // A hidden one shrinks nothing, and the room is less by exactly the block's growth.
  assert.equal(fit("bottom", 40, { status: { visible: false, width: 120, height: 36 } }), fit("bottom", 40));
  // 12 Items of icon 40 are 694 long: they fit the 704 px of room without the Status button and not the 624 with it.
  const room = { position: "bottom", panelWidth: 1000, panelHeight: 80, edgePad: 12, pad: 16, spacing: 2, start: { size: 40 }, clock: { visible: true, width: 60, height: 30 } };
  assert.equal(G.fitsAt(room, G.itemRows(12), 40), true);
  assert.equal(G.fitsAt(Object.assign({ status: { visible: true, width: 36, height: 36 } }, room), G.itemRows(12), 40), false);
});

test("every edge keeps the Status button inside the bar's thickness and clear of the Items", () => {
  for (const position of G.POSITIONS) {
    const l = G.layout(opts(position, { status: status() }));
    const e = G.edge(position);
    const near = e.vertical ? l.status.x - l.bar.x : l.status.y - l.bar.y;
    const far = near + (e.vertical ? l.status.width : l.status.height);
    assert.ok(near >= 0 && far <= 50, `${position} ${near}..${far}`);
    const rowEnd = e.vertical ? l.row.y + l.row.height : l.row.x + l.row.width;
    assert.ok(rowEnd <= (e.vertical ? l.status.y : l.status.x), position);
  }
});

// --- The tray button, before the Status button (docs/SPEC.md "Tray overflow") ---

const tray = () => ({ visible: true, width: 32, height: 32 });

test("bottom: the tray button stands 4 px before the Status button, which and the clock stay where they were", () => {
  const l = G.layout(opts("bottom", { status: status(), tray: tray() }));
  assert.deepEqual(l.tray, { x: 1768, y: 1013, width: 32, height: 32 });
  assert.equal(l.tray.x + l.tray.width + G.END_GAP, l.status.x);
  assert.deepEqual(l.status, G.layout(opts("bottom", { status: status() })).status);
  assert.deepEqual(l.clock, { x: 1844, y: 1014, width: 60, height: 30 });
});

test("a column stacks the tray button above the Status button and the clock; with no Status button it sits against the clock", () => {
  const left = G.layout(opts("left", { status: status(), tray: tray() }));
  assert.deepEqual(left.tray, { x: 9, y: 932, width: 32, height: 32 });
  assert.equal(left.tray.y + left.tray.height + G.END_GAP, left.status.y);
  const alone = G.layout(opts("bottom", { tray: tray() }));
  assert.equal(alone.tray.x + alone.tray.width + G.END_GAP, alone.clock.x);
  const noClock = G.layout(opts("bottom", { tray: tray(), clock: { visible: false, width: 0, height: 0 } }));
  assert.equal(noClock.tray.x + noClock.tray.width, 1920 - 16);
});

test("top and right put the tray button on the bar's own side", () => {
  assert.equal(G.layout(opts("top", { tray: tray() })).tray.y, 9);
  assert.equal(G.layout(opts("right", { tray: tray() })).tray.x, 1879);
});

test("an absent or hidden tray button takes no room and changes nothing else", () => {
  for (const position of G.POSITIONS) {
    const plain = G.layout(opts(position, { status: status() }));
    for (const hidden of [undefined, { visible: false, width: 32, height: 32 }]) {
      const l = G.layout(opts(position, { status: status(), tray: hidden }));
      for (const name of ["bar", "border", "strip", "start", "clock", "status", "row"]) assert.deepEqual(l[name], plain[name], `${position} ${name}`);
      assert.equal(l.tray.width, 0);
      assert.equal(l.tray.height, 0);
    }
    assert.deepEqual(G.rowBounds(opts(position, { tray: { visible: false, width: 32, height: 32 } })), G.rowBounds(opts(position)));
  }
});

test("the end block's room grows by the tray button and one gap, and the Items shrink for it", () => {
  assert.equal(G.rowBounds(opts("bottom", { status: status(), tray: tray() })).max, 1920 - 132 - 36);
  assert.equal(G.rowBounds(opts("left", { status: status(), tray: tray() })).max, 1054 - 86 - 36);
  // With the tray button alone: 32 + 32 and 32 + 16.
  const noClock = { clock: { visible: false, width: 0, height: 0 } };
  assert.equal(G.rowBounds(opts("bottom", Object.assign({ tray: tray() }, noClock))).max, 1920 - 64);
  assert.equal(G.rowBounds(opts("left", Object.assign({ tray: tray() }, noClock))).max, 1054 - 48);
  const room = { position: "bottom", panelWidth: 1000, panelHeight: 80, edgePad: 12, pad: 16, spacing: 2, start: { size: 40 }, clock: { visible: true, width: 60, height: 30 } };
  assert.equal(G.fitsAt(room, G.itemRows(12), 40), true);
  assert.equal(G.fitsAt(Object.assign({ tray: { visible: true, width: 32, height: 32 } }, room), G.itemRows(12), 40), false);
});

test("every edge keeps the tray button inside the bar's thickness and clear of the Items", () => {
  for (const position of G.POSITIONS) {
    const l = G.layout(opts(position, { status: status(), tray: tray() }));
    const e = G.edge(position);
    const near = e.vertical ? l.tray.x - l.bar.x : l.tray.y - l.bar.y;
    assert.ok(near >= 0 && near + 32 <= 50, `${position} ${near}`);
    const rowEnd = e.vertical ? l.row.y + l.row.height : l.row.x + l.row.width;
    assert.ok(rowEnd <= (e.vertical ? l.tray.y : l.tray.x), position);
  }
});

// --- The Task View button, after the Start button (docs/SPEC.md "Task View button") ---

const taskView = () => ({ size: 42 });

test("bottom: the Task View button stands 4 px after the Start button and 4 px before the Items, which move over by its room", () => {
  const before = G.layout(opts("bottom"));
  const l = G.layout(opts("bottom", { taskView: taskView() }));
  assert.equal(l.start.x, before.start.x);
  assert.equal(l.taskView.x, l.start.x + l.start.width + 4);
  assert.equal(l.row.x, l.taskView.x + l.taskView.width + 4);
  assert.equal(l.row.x, before.row.x + 42 + 4);
  assert.equal(l.taskView.y, l.start.y);
});

test("a column stacks the Task View button under the Start button, above the Items, on both side edges", () => {
  for (const position of ["left", "right"]) {
    const l = G.layout(opts(position, { taskView: taskView() }));
    assert.equal(l.taskView.y, l.start.y + l.start.height + 4);
    assert.equal(l.row.y, l.taskView.y + l.taskView.height + 4);
    assert.equal(l.taskView.x, l.start.x);
  }
});

test("top keeps the Task View button on the bar's own side, in line with the Start button", () => {
  const l = G.layout(opts("top", { taskView: taskView() }));
  assert.equal(l.taskView.y, l.start.y);
  assert.equal(l.taskView.x, l.start.x + l.start.width + 4);
});

test("centred icons centre the Start button, the Task View button and the Items together", () => {
  const l = G.layout(opts("bottom", { alignment: "center", taskView: taskView() }));
  const group = (l.row.x + l.row.width) - l.start.x;
  assert.equal(l.start.x, (1920 - group) / 2);
});

test("without the Task View button, or at size 0, nothing else moves", () => {
  const plain = G.layout(opts("bottom"));
  for (const extra of [{}, { taskView: { size: 0 } }]) {
    const l = G.layout(opts("bottom", extra));
    assert.deepEqual(Object.assign({}, l, { taskView: plain.taskView }), Object.assign({}, plain, { taskView: plain.taskView }));
    assert.equal(l.taskView.width, 0);
  }
});

test("a Task View button with no Start button leads on its own", () => {
  const l = G.layout(opts("bottom", { start: { size: 0 }, taskView: taskView() }));
  assert.equal(l.taskView.x, 12);
  assert.equal(l.row.x, 12 + 42 + 4);
});

test("the Task View button's room moves the hold's bounds and shrinks the icons that fit", () => {
  const base = opts("bottom", { edgePad: 0, iconSize: 48, pad: 16, spacing: 2, panelWidth: 300, clock: { visible: false, width: 0, height: 0 }, rows: [item("a"), item("b"), item("c"), item("d"), item("e")] });
  const withButton = Object.assign({}, base, { taskView: taskView() });
  assert.equal(G.rowBounds(withButton).min, G.rowBounds(base).min + 46);
  assert.equal(G.rowBounds(withButton).max, G.rowBounds(base).max);
  assert.ok(G.iconSize(withButton) < G.iconSize(base));
});

test("every edge keeps the Task View button inside the bar's thickness and clear of the Start button and the Items", () => {
  for (const position of G.POSITIONS) {
    const o = opts(position, { taskView: taskView() });
    const l = G.layout(o);
    const along = (r) => (l.vertical ? [r.y, r.y + r.height] : [r.x, r.x + r.width]);
    const across = (r) => (l.vertical ? [r.x, r.x + r.width] : [r.y, r.y + r.height]);
    const bar = across(l.bar);
    const [a0, a1] = across(l.taskView);
    assert.ok(a0 >= bar[0] && a1 <= bar[1], position + ": inside the bar across it");
    assert.ok(along(l.start)[1] <= along(l.taskView)[0], position + ": after Start");
    assert.ok(along(l.taskView)[1] <= along(l.row)[0], position + ": before the Items");
  }
});
