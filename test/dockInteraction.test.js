const test = require("node:test");
const assert = require("node:assert/strict");
const DI = require("../DockInteraction.js");

test("DockInteraction has no Quickshell or QML imports, so Node can load it directly", () => {
  assert.equal(typeof DI.setRevealFlag, "function");
});

test("the first held flag arms the reveal timer and stops the hide timer", () => {
  const r = DI.setRevealFlag(DI.initialReveal(), "strip", true);
  assert.deepEqual(r.timers, { hide: "stop", reveal: "start" });
  assert.equal(r.state.revealed, false);
  assert.equal(DI.revealTimerFired(r.state).state.revealed, true);
});

test("a second flag while one is held leaves the timers alone", () => {
  let s = DI.setRevealFlag(DI.initialReveal(), "strip", true).state;
  const r = DI.setRevealFlag(s, "dock", true);
  assert.deepEqual(r.timers, {});
  // dropping one of two doesn't start hiding
  s = r.state;
  assert.deepEqual(DI.setRevealFlag(s, "strip", false).timers, {});
});

test("when the last flag drops, reveal stops and hide starts, then Hidden", () => {
  let s = DI.revealTimerFired(DI.setRevealFlag(DI.initialReveal(), "dock", true).state).state;
  const r = DI.setRevealFlag(s, "dock", false);
  assert.deepEqual(r.timers, { reveal: "stop", hide: "start" });
  assert.equal(DI.hideTimerFired(r.state).state.revealed, false);
});

test("holding again while already Revealed only stops the hide timer", () => {
  let s = DI.revealTimerFired(DI.setRevealFlag(DI.initialReveal(), "dock", true).state).state;
  s = DI.setRevealFlag(s, "dock", false).state;
  assert.deepEqual(DI.setRevealFlag(s, "bar", true).timers, { hide: "stop" });
});

test("menu and drag hold the Dock up with no hover at all", () => {
  let s = DI.setRevealFlag(DI.initialReveal(), "menu", true).state;
  assert.equal(DI.isHeld(s), true);
  s = DI.setRevealFlag(s, "drag", true).state;
  s = DI.setRevealFlag(s, "menu", false).state;
  assert.equal(DI.isHeld(s), true);
  assert.deepEqual(DI.setRevealFlag(s, "drag", false).timers, { reveal: "stop", hide: "start" });
});

test("each holder of the Dock keeps its own hold: one closing does not drop another's", () => {
  let s = DI.setRevealFlag(DI.initialReveal(), "barMenu", true).state;
  s = DI.setRevealFlag(s, "startMenu", true).state;
  s = DI.setRevealFlag(s, "startMenu", false).state;
  assert.equal(DI.isHeld(s), true);
  assert.deepEqual(DI.setRevealFlag(s, "barMenu", false).timers, { reveal: "stop", hide: "start" });
});

test("setting a flag to its current value, or an unknown flag, changes nothing", () => {
  const s = DI.initialReveal();
  assert.deepEqual(DI.setRevealFlag(s, "strip", false).timers, {});
  assert.deepEqual(DI.setRevealFlag(s, "nope", true).timers, {});
  assert.equal(DI.isHeld(DI.setRevealFlag(s, "nope", true).state), false);
});

const row = { x: 100, y: 500, width: 400, height: 60 };
// n Items of length 48 with 2 px between them: a slot every 50 px from the row's start.
const uniform = (n) => Array.from({ length: n }, (_, i) => ({ start: i * 50, length: 48 }));

test("dragMove names the slot under the ghost's centre, never past the first or last Item", () => {
  const d = DI.dragStart("pin:x", 0);
  // 4 Items, 50px apart from x=100: slots start at 100, 150, 200, 250
  assert.equal(DI.dragMove(d, { x: 100 + 10, y: 530 }, row, uniform(4), 40).to, 0);
  assert.equal(DI.dragMove(d, { x: 100 + 2 * 50 + 10, y: 530 }, row, uniform(4), 40).to, 2);
  assert.equal(DI.dragMove(d, { x: 100 + 3 * 50 + 30, y: 530 }, row, uniform(4), 40).to, 3);
  assert.equal(DI.dragMove(d, { x: 100 + 900, y: 530 }, row, uniform(4), 40).to, 3);
  assert.equal(DI.dragMove(d, { x: 100 - 300, y: 530 }, row, uniform(4), 40).to, 0);
  assert.equal(DI.dragMove(d, { x: 300, y: 530 }, row, [], 40).to, 0);
});

test("a drag starts on its own slot, so dropping it unmoved lands where it was", () => {
  assert.equal(DI.finalIndex(DI.dragStart("pin:b", 1)), 1);
  const right = DI.dragMove(DI.dragStart("pin:a", 0), { x: 100 + 3 * 50 + 25, y: 530 }, row, uniform(4), 40);
  assert.equal(DI.finalIndex(right), 3);
  assert.deepEqual(DI.dragDrop(right, { x: 275, y: 530 }, row, 40, { pinned: true }), { action: "reorder", index: 3 });
  const left = DI.dragMove(DI.dragStart("pin:d", 3), { x: 100 + 60, y: 530 }, row, uniform(4), 40);
  assert.equal(DI.finalIndex(left), 1);
});

test("the dragged Item's slot holds still while the Items between it and the target step aside", () => {
  const right = DI.dragMove(DI.dragStart("a", 1), { x: 100 + 3 * 50 + 25, y: 530 }, row, uniform(5), 40);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => DI.slotShift(right, i, uniform(5), 2)), [0, 0, -50, -50, 0]);
  const left = DI.dragMove(DI.dragStart("d", 3), { x: 100 + 25, y: 530 }, row, uniform(5), 40);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => DI.slotShift(left, i, uniform(5), 2)), [50, 50, 50, 0, 0]);
  assert.deepEqual([0, 1, 2].map((i) => DI.slotShift(DI.dragStart("a", 1), i, uniform(5), 2)), [0, 0, 0]);
  assert.equal(DI.slotShift(DI.initialDrag(), 2, uniform(5), 2), 0);
});

test("the ghost's left edge stops at the first and last slot while the pointer goes on", () => {
  // 4 Items from x=100, 50px apart: the last slot starts at 250
  assert.equal(DI.clampGhostX(10, row, uniform(4)), 100);
  assert.equal(DI.clampGhostX(180, row, uniform(4)), 180);
  assert.equal(DI.clampGhostX(900, row, uniform(4)), 250);
  assert.equal(DI.clampGhostX(300, row, uniform(0)), 100);
});

test("a drag is outside only once it leaves the bar vertically, by half an icon", () => {
  const d = DI.dragStart("pin:x", 1);
  assert.equal(DI.dragMove(d, { x: 300, y: 530 }, row, uniform(5), 40).outside, false);
  assert.equal(DI.dragMove(d, { x: 300, y: 500 - 20 }, row, uniform(5), 40).outside, false);
  assert.equal(DI.dragMove(d, { x: 300, y: 500 - 21 }, row, uniform(5), 40).outside, true);
  assert.equal(DI.dragMove(d, { x: 300, y: 560 + 21 }, row, uniform(5), 40).outside, true);
  // sideways it only stops at the end of the row
  assert.equal(DI.dragMove(d, { x: 100 + 400 + 300, y: 530 }, row, uniform(5), 40).outside, false);
});

test("dragMove with no drag in progress returns the idle drag unchanged", () => {
  const idle = DI.initialDrag();
  assert.equal(DI.dragMove(idle, { x: 0, y: 0 }, row, uniform(5), 40), idle);
  assert.equal(DI.dragActive(idle), false);
});

test("dropping inside reorders to the slot it shows", () => {
  const d = DI.dragMove(DI.dragStart("pin:x", 3), { x: 100 + 2 * 50 + 25, y: 530 }, row, uniform(5), 40);
  assert.deepEqual(DI.dragDrop(d, { x: 225, y: 530 }, row, 40, { pinned: true }), { action: "reorder", index: 2 });
});

test("dropping outside unpins a pinned Item and snaps an unpinned one back", () => {
  const d = DI.dragStart("pin:x", 1);
  const far = { x: 300, y: 100 };
  assert.deepEqual(DI.dragDrop(d, far, row, 40, { pinned: true }), { action: "unpin" });
  assert.deepEqual(DI.dragDrop(d, far, row, 40, { pinned: false }), { action: "none" });
});

test("dropping with no drag in progress does nothing", () => {
  assert.deepEqual(DI.dragDrop(DI.initialDrag(), { x: 200, y: 530 }, row, 40, { pinned: true }), { action: "none" });
});

test("onAxis hands a column's drag to the rules along x, and leaves a row's alone", () => {
  const ghost = { x: 10, y: 200 };
  const row = { x: 4, y: 40, width: 50, height: 300 };
  assert.deepEqual(DI.onAxis(false, ghost, row), { ghost, row });
  assert.deepEqual(DI.onAxis(true, ghost, row), {
    ghost: { x: 200, y: 10 },
    row: { x: 40, y: 4, width: 300, height: 50 },
  });
  const d = DI.dragStart("pin:a", 0);
  const f = DI.onAxis(true, { x: 20, y: 40 + 2 * 50 + 10 }, { x: 4, y: 40, width: 50, height: 200 });
  assert.equal(DI.dragMove(d, f.ghost, f.row, uniform(4), 40).to, 2);
});

// --- Rows of different lengths ------------------------------------------------
//
// a (46), a stack of three (47), b (46) and a split (9), 2 px apart, from x=100:
// starts 0, 48, 97, 145.
const G = require("../DockGeometry.js");
const mixed = G.slotOffsets([
  { key: "a", kind: "item", count: 1 },
  { key: "s", kind: "stack", count: 3 },
  { key: "b", kind: "item", count: 1 },
  { key: "split", kind: "split", count: 1 },
  { key: "c", kind: "item", count: 1 },
], 30, 16, 2);

test("the target is the slot under the ghost's centre, whatever the slots' lengths", () => {
  const d = DI.dragStart("a", 0);
  const at = (x) => DI.dragMove(d, { x: 100 + x, y: 530 }, row, mixed, 40).to;
  assert.deepEqual(mixed.map((o) => o.start), [0, 48, 97, 145, 156]);
  assert.equal(at(10), 0);
  assert.equal(at(47), 0);
  assert.equal(at(48), 1, "the stack's first pixel");
  assert.equal(at(70), 1, "across the stack");
  assert.equal(at(96), 1);
  assert.equal(at(97), 2);
  assert.equal(at(150), 3, "the thin split is a slot of its own");
  assert.equal(at(156), 4);
  assert.equal(at(900), 4);
  assert.equal(at(-30), 0);
});

test("dragging an Item across a stack lands on the index after it", () => {
  const d = DI.dragMove(DI.dragStart("a", 0), { x: 100 + 110, y: 530 }, row, mixed, 40);
  assert.equal(d.to, 2);
  assert.deepEqual(DI.dragDrop(d, { x: 210, y: 530 }, row, 40, { pinned: true }), { action: "reorder", index: 2 });
  const back = DI.dragMove(DI.dragStart("b", 2), { x: 100 + 60, y: 530 }, row, mixed, 40);
  assert.equal(back.to, 1);
});

test("rows the dragged one passes move by its own length and the spacing", () => {
  // a (46) dragged right to slot 2: the stack and b step left by 48
  const right = DI.dragMove(DI.dragStart("a", 0), { x: 100 + 110, y: 530 }, row, mixed, 40);
  assert.deepEqual(mixed.map((_, i) => DI.slotShift(right, i, mixed, 2)), [0, -48, -48, 0, 0]);
  // the stack (47) dragged right past b: b steps left by 49
  const stackRight = DI.dragMove(DI.dragStart("s", 1), { x: 100 + 110, y: 530 }, row, mixed, 40);
  assert.deepEqual(mixed.map((_, i) => DI.slotShift(stackRight, i, mixed, 2)), [0, 0, -49, 0, 0]);
  // c (46) dragged left across the split and b: both step right by 48
  const left = DI.dragMove(DI.dragStart("c", 4), { x: 100 + 100, y: 530 }, row, mixed, 40);
  assert.equal(left.to, 2);
  assert.deepEqual(mixed.map((_, i) => DI.slotShift(left, i, mixed, 2)), [0, 0, 48, 48, 0]);
});

test("the ghost stops where its own length reaches the row's end", () => {
  // the row ends at 156 + 46 = 202: a stack (47) drawn from its left edge stops at 155
  assert.equal(DI.clampGhostX(900, row, mixed, 47), 100 + 202 - 47);
  assert.equal(DI.clampGhostX(900, row, mixed), 100 + 156);
  assert.equal(DI.clampGhostX(0, row, mixed, 47), 100);
});

test("the settle position is the slot's start once the rows have moved", () => {
  const rows = [
    { key: "a", kind: "item", count: 1 },
    { key: "s", kind: "stack", count: 3 },
    { key: "b", kind: "item", count: 2 - 1 },
    { key: "l", kind: "label", count: 2 },
    { key: "c", kind: "item", count: 1 },
  ];
  const before = G.slotOffsets(rows, 30, 16, 2);
  for (let from = 0; from < rows.length; from++) {
    for (let to = 0; to < rows.length; to++) {
      const moved = rows.slice();
      moved.splice(to, 0, moved.splice(from, 1)[0]);
      const after = G.slotOffsets(moved, 30, 16, 2);
      assert.equal(DI.landingStart(before, from, to), after[to].start, `${from} -> ${to}`);
      // and the rows that stepped aside are where slotShift put them
      const d = { key: "x", from, to, outside: false };
      moved.forEach((r, i) => {
        if (i === to) return;
        const was = rows.indexOf(r);
        assert.equal(before[was].start + DI.slotShift(d, was, before, 2), after[i].start, `${from} -> ${to}: ${r.key}`);
      });
    }
  }
});

test("a uniform row lands where index * step put it", () => {
  assert.equal(DI.landingStart(uniform(5), 0, 3), 150);
  assert.equal(DI.landingStart(uniform(5), 4, 1), 50);
  assert.equal(DI.landingStart(uniform(5), 2, 2), 100);
});

test("a Section opened by hover holds the Dock up, with no hover at all, until it folds", () => {
  let s = DI.setRevealFlag(DI.initialReveal(), "dock", true).state;
  s = DI.setRevealFlag(s, "stack", true).state;
  s = DI.setRevealFlag(s, "dock", false).state;
  assert.equal(DI.isHeld(s), true);
  assert.deepEqual(DI.setRevealFlag(s, "stack", false).timers, { reveal: "stop", hide: "start" });
});

test("rows of different lengths all step aside by the dragged row's own pitch", () => {
  // label (40), item (48), split (9), item (48), stack (30): drag the item in slot 1 to slot 4, spacing 2
  const offsets = [{ start: 0, length: 40 }, { start: 42, length: 48 }, { start: 92, length: 9 }, { start: 103, length: 48 }, { start: 153, length: 30 }];
  const drag = DI.dragMove(DI.dragStart("a", 1), { x: 160, y: 10 }, { x: 0, y: 0, width: 183, height: 48 }, offsets, 32);
  assert.equal(drag.to, 4);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => DI.slotShift(drag, i, offsets, 2)), [0, 0, -50, -50, -50]);
  const back = DI.dragMove(DI.dragStart("a", 3), { x: 20, y: 10 }, { x: 0, y: 0, width: 183, height: 48 }, offsets, 32);
  assert.equal(back.to, 0);
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => DI.slotShift(back, i, offsets, 2)), [50, 50, 50, 0, 0]);
});

test("a drop plans only while its slot still holds the dragged row", () => {
  const rows = [{ key: "a" }, { key: "b" }, { key: "c" }];
  assert.equal(DI.dragRowHeld(DI.dragStart("b", 1), rows), true);
  // The row went, or another one took its slot (a rebuild the drag was not told about)
  assert.equal(DI.dragRowHeld(DI.dragStart("b", 1), [{ key: "a" }, { key: "c" }]), false);
  assert.equal(DI.dragRowHeld(DI.dragStart("b", 2), rows), false);
  assert.equal(DI.dragRowHeld(DI.dragStart("b", -1), rows), false);
  assert.equal(DI.dragRowHeld(DI.initialDrag(), rows), false);
});

test("the rows changed under a drag: the dragged row's slot is rebased and the target kept", () => {
  const drag = DI.dragMove(DI.dragStart("a", 3), { x: 20, y: 10 }, { x: 0, y: 0, width: 183, height: 48 }, [{ start: 0, length: 48 }, { start: 50, length: 48 }], 32);
  assert.deepEqual(DI.dragRebase(drag, 5), { key: "a", from: 5, to: drag.to, outside: false });
  assert.equal(DI.dragRebase(drag, -1), drag);
  assert.deepEqual(DI.dragRebase(DI.initialDrag(), 4), DI.initialDrag());
});
