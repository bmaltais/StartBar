// DockFold.js: when a Dock's folded Sections open and fold again.
const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../DockFold.js");

function run(state, events) {
  let s = state;
  const out = [];
  for (const event of events) {
    const r = F.transition(s, event);
    s = r.state;
    out.push(r);
  }
  return { state: s, results: out };
}

const on = { type: "dock", on: true };
const hover = (key, x = 100, y = 20) => ({ type: "hover", key, x, y });
const dwell = { type: "dwell", fits: true, anchored: true };

test("the timings are the design's", () => {
  assert.equal(F.DWELL_MS, 450);
  assert.equal(F.LEAVE_MS, 350);
  assert.equal(F.MOVE_PX, 3);
  assert.equal(F.OPEN_MS, 220);
  assert.equal(F.FADE_MS, 180);
});

test("resting on a folded Section starts the dwell, and the dwell opens it and holds its start", () => {
  const a = run(F.initial(), [on, hover("ws:152")]);
  assert.deepEqual(a.results[1].timers, { dwell: "start" });
  const b = F.transition(a.state, dwell);
  assert.deepEqual(b.state.open, ["ws:152"]);
  assert.equal(b.state.hold, "ws:152");
  assert.deepEqual(b.effects, [{ type: "open", key: "ws:152" }]);
});

test("moving on to something else, or an open Section, cancels the dwell", () => {
  const a = run(F.initial(), [on, hover("ws:152"), hover("")]);
  assert.deepEqual(a.results[2].timers, { dwell: "stop" });
  assert.deepEqual(F.transition(a.state, dwell).state.open, []);
  const b = run(F.initial(), [on, hover("ws:152"), dwell, hover("ws:152", 130)]);
  assert.deepEqual(b.results[3].timers, { dwell: "stop" });
});

test("a pointer that has not moved 3 px since the last dwell does not open another", () => {
  const a = run(F.initial(), [on, hover("ws:152", 100, 20), dwell]);
  // A stack slides under the resting pointer: hover arrives with the same position.
  const b = run(a.state, [hover("ws:153", 101, 22), dwell]);
  assert.deepEqual(b.state.open, ["ws:152"]);
  // The pointer moves 3 px: that is a visit.
  const c = run(a.state, [hover("ws:153", 103, 20), dwell]);
  assert.deepEqual(c.state.open, ["ws:152", "ws:153"]);
  assert.equal(c.state.hold, "ws:153");
});

test("a move of 3 px restarts the dwell, a smaller one does not", () => {
  const a = run(F.initial(), [on, hover("ws:152", 100, 20)]);
  assert.deepEqual(F.transition(a.state, { type: "move", x: 102, y: 21 }).timers, {});
  const b = F.transition(a.state, { type: "move", x: 100, y: 23 });
  assert.deepEqual(b.timers, { dwell: "start" });
  assert.deepEqual(b.state.rest, { x: 100, y: 23 });
  assert.deepEqual(F.transition(F.initial(), { type: "move", x: 0, y: 0 }).timers, {});
});

test("a Section that does not fit the bar when opened stays folded", () => {
  const a = run(F.initial(), [on, hover("ws:152")]);
  const b = F.transition(a.state, { type: "dwell", fits: false });
  assert.deepEqual(b.state.open, []);
  assert.deepEqual(b.effects, []);
});

test("leaving the Dock for the leave time folds every opened Section; coming back in time keeps them", () => {
  const open = run(F.initial(), [on, hover("ws:152"), dwell, hover("ws:153", 140), dwell]).state;
  assert.deepEqual(open.open, ["ws:152", "ws:153"]);
  const left = F.transition(open, { type: "dock", on: false });
  assert.deepEqual(left.timers, { leave: "start" });
  const back = F.transition(left.state, on);
  assert.deepEqual(back.timers, { leave: "stop" });
  assert.deepEqual(F.transition(back.state, { type: "leave" }).state.open, ["ws:152", "ws:153"]);
  const closed = F.transition(left.state, { type: "leave" });
  assert.deepEqual(closed.state.open, []);
  assert.deepEqual(closed.effects, [{ type: "close" }]);
});

test("leaving with nothing open arms nothing", () => {
  const a = run(F.initial(), [on]);
  assert.deepEqual(F.transition(a.state, { type: "dock", on: false }).timers, { leave: "stop" });
});

test("the Section that was active stays open while the pointer is on the Dock after a switch", () => {
  const a = run(F.initial(), [{ type: "active", key: "ws:151" }, on, { type: "active", key: "ws:152" }]);
  assert.deepEqual(a.state.open, ["ws:151"]);
  // Off the Dock a switch folds it as it goes.
  const b = run(F.initial(), [{ type: "active", key: "ws:151" }, { type: "active", key: "ws:152" }]);
  assert.deepEqual(b.state.open, []);
  // Going back: the Section now active is no longer a hover-opened one, the one just left stays open.
  const c = run(a.state, [{ type: "active", key: "ws:151" }]);
  assert.deepEqual(c.state.open, ["ws:152"]);
  const d = run(F.initial(), [on, { type: "active", key: "ws:151" }, { type: "active", key: "ws:152" }, { type: "active", key: "ws:151" }, { type: "active", key: "ws:152" }]);
  assert.deepEqual(d.state.open, ["ws:151"]);
});

test("a Section that disappears is dropped, and the hold goes with the hovered one", () => {
  const open = run(F.initial(), [on, hover("ws:152"), dwell]).state;
  const kept = F.transition(open, { type: "sections", keys: ["ws:151", "ws:152"] });
  assert.deepEqual(kept.state.open, ["ws:152"]);
  assert.deepEqual(kept.effects, []);
  const gone = F.transition(open, { type: "sections", keys: ["ws:151"] });
  assert.deepEqual(gone.state.open, []);
  assert.equal(gone.state.hold, "");
  assert.deepEqual(gone.effects, [{ type: "release" }]);
});

test("the hold lasts until everything has folded and settled", () => {
  const open = run(F.initial(), [on, hover("ws:152"), dwell]).state;
  assert.deepEqual(F.transition(open, { type: "settled" }).effects, []);
  const closed = run(open, [{ type: "dock", on: false }, { type: "leave" }]).state;
  assert.equal(closed.hold, "ws:152");
  const done = F.transition(closed, { type: "settled" });
  assert.equal(done.state.hold, "");
  assert.deepEqual(done.effects, [{ type: "release" }]);
});

test("a dwell after the pointer left the Dock, or on the Section this monitor shows, opens nothing", () => {
  // A stack destroyed while hovered never reports the pointer leaving; the dwell timer still fires.
  const gone = run(F.initial(), [on, hover("ws:152"), { type: "dock", on: false }]).state;
  assert.deepEqual(F.transition(gone, dwell).state.open, []);
  assert.deepEqual(F.transition(gone, dwell).effects, []);
  const shown = run(F.initial(), [{ type: "active", key: "ws:152" }, on, hover("ws:152")]).state;
  assert.deepEqual(F.transition(shown, dwell).state.open, []);
});

test("a Section whose start is not known opens without a hold", () => {
  const a = run(F.initial(), [on, hover("ws:152")]);
  const b = F.transition(a.state, { type: "dwell", fits: true, anchored: false });
  assert.deepEqual(b.state.open, ["ws:152"]);
  assert.equal(b.state.hold, "");
  assert.deepEqual(b.effects, [{ type: "open", key: "ws:152" }]);
  // Another Section's hold is left as it was.
  const held = run(F.initial(), [on, hover("ws:152"), dwell, hover("ws:153", 140)]);
  const c = F.transition(held.state, { type: "dwell", fits: true, anchored: false });
  assert.equal(c.state.hold, "ws:152");
});

test("the row where a Section starts: its label, or the shelf's first row", () => {
  const rows = [
    { key: "shelf/stack", kind: "stack", section: "shelf" },
    { key: "ws:151/label", kind: "label", section: "ws:151" },
    { key: "ws:151/foot", kind: "item", section: "ws:151" },
    { key: "ws:152/label", kind: "label", section: "ws:152" },
  ];
  assert.equal(F.anchorRow(rows, "shelf"), "shelf/stack");
  assert.equal(F.anchorRow(rows, "ws:151"), "ws:151/label");
  assert.equal(F.anchorRow(rows, "ws:153"), "");
});

test("an empty workspace that goes while another Section is held leaves the hold to settle", () => {
  // Hover-open stack A on empty workspace B, click an Item in A: the pointer is on the Dock, A becomes the active Section.
  const s = run(F.initial(), [{ type: "active", key: "ws:6" }, on, hover("ws:5"), dwell, { type: "active", key: "ws:5" }, { type: "sections", keys: ["ws:5"] }]);
  assert.deepEqual(s.state.open, []);
  assert.equal(s.state.hold, "ws:5");
  // The rebuild has the same rows as before, so the Dock reports the rows settled itself (DockRows.rebuild).
  const done = F.transition(s.state, { type: "settled" });
  assert.equal(done.state.hold, "");
  assert.deepEqual(done.effects, [{ type: "release" }]);
});

test("coming back to the pixel where a Section opened is a new visit", () => {
  const a = run(F.initial(), [on, hover("ws:152", 100, 20), dwell, { type: "dock", on: false }, { type: "leave" }, on, hover("ws:152", 100, 20)]);
  assert.deepEqual(F.transition(a.state, dwell).state.open, ["ws:152"]);
});

const over = (key) => ({ type: "dragOver", key });
const spring = { type: "spring", fits: true, anchored: true };

test("a drag resting on a folded Section arms the spring timer, and leaving it stops it", () => {
  const a = F.transition(F.initial(), over("ws:152"));
  assert.deepEqual(a.timers, { spring: "start" });
  assert.equal(a.state.over, "ws:152");
  assert.deepEqual(F.transition(a.state, over("ws:152")).timers, {});
  assert.deepEqual(F.transition(a.state, over("")).timers, { spring: "stop" });
  assert.equal(F.SPRING_MS, 400);
});

test("the spring opens the Section through the same state as hover, with the hold", () => {
  const s = run(F.initial(), [{ type: "active", key: "ws:151" }, on, over("ws:152"), spring]);
  assert.deepEqual(s.state.open, ["ws:152"]);
  assert.equal(s.state.hold, "ws:152");
  assert.deepEqual(s.results[3].effects, [{ type: "open", key: "ws:152" }]);
  // It folds again by the leave timer once the drag and the pointer are off the Dock
  const left = run(s.state, [{ type: "dock", on: false }, { type: "leave" }]);
  assert.deepEqual(left.state.open, []);
});

test("the spring opens nothing that is open, active, does not fit, or that the ghost has left", () => {
  const active = run(F.initial(), [{ type: "active", key: "ws:152" }, on, over("ws:152")]);
  assert.deepEqual(active.results[2].timers, { spring: "stop" });
  assert.deepEqual(F.transition(active.state, spring).state.open, []);
  const open = run(F.initial(), [on, over("ws:152"), spring]);
  assert.deepEqual(F.transition(open.state, spring).effects, []);
  assert.deepEqual(F.transition(F.transition(F.initial(), over("ws:152")).state, { type: "spring", fits: false, anchored: true }).state.open, []);
  assert.deepEqual(F.transition(F.initial(), spring).effects, []);
  assert.deepEqual(F.transition(run(F.initial(), [over("ws:152"), over("")]).state, spring).effects, []);
});

test("a Section that goes while the ghost is on it stops being the spring's", () => {
  const s = run(F.initial(), [over("ws:152"), { type: "sections", keys: ["ws:151"] }]);
  assert.equal(s.state.over, "");
});
