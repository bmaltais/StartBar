require("./qmlimport");
// DockLabelDrag.js: what dragging a Section's label does to the rows (docs/SPEC.md "Workspace Sections").
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../DockSections.js");
const G = require("../DockGeometry.js");
const L = require("../DockLabelDrag.js");

const APPS = { foot: { id: "foot" }, mail: { id: "mail" }, firefox: { id: "firefox" } };
const resolveApp = (window) => APPS[window.class] || null;
const resolveAppById = (id) => APPS[id] || null;
const ICON = 32;
const SPACING = 2;

let counter = 0;
function win(cls, workspaceId, extra) {
  counter += 1;
  return Object.assign({ id: "0x" + counter.toString(16), class: cls, workspace: String(workspaceId), workspaceId, monitor: "DVI-I-1", openedAt: counter }, extra);
}

// Three Sections of block 15 (151, 153, 154: 152 has nothing to show), the shelf before them and the scratchpad after.
function fixture(extra) {
  const windows = [win("foot", 151), win("mail", 151), win("firefox", 153), win("foot", 154), win("mail", 154), win("firefox", 154), win("foot", 155, { workspace: "special:scratchpad", workspaceId: -99 })]
    .concat((extra && extra.windows) || []);
  const sections = S.buildSections(windows, {
    monitor: "DVI-I-1", blocks: { "DVI-I-1": 15 }, merged: (extra && extra.merged) || {}, activeId: 151, pins: ["mail"], workspacePins: {},
    resolveApp, resolveAppById, grouped: false,
  });
  const rows = S.rows(sections, {});
  const slotRows = rows.map((row, i) => ({ key: row.key, kind: row.kind, count: row.kind === "label" ? 1 : row.count, gap: row.kind === "label" && i > 0 }));
  const offsets = G.slotOffsets(slotRows, ICON, 16, SPACING, false);
  return { sections, rows, offsets };
}
const slotOf = (fix, key) => fix.rows.findIndex((row) => row.key === key);
function begin(fix, key, grab) {
  return L.begin({ rows: fix.rows, sections: fix.sections, offsets: fix.offsets, spacing: SPACING, key, grab: grab === undefined ? 4 : grab });
}

test("the spans are the numbered workspace Sections, each its label and rows", () => {
  const fix = fixture();
  const spans = L.spans(fix.rows, fix.sections, fix.offsets);
  assert.deepEqual(spans.map((span) => span.id), [151, 153, 154], "the shelf and the scratchpad are not spans");
  for (const span of spans) {
    assert.equal(fix.rows[span.first].kind, "label");
    assert.ok(fix.rows[span.last].section === span.key);
    assert.ok(span.end > span.start);
  }
  assert.equal(spans[1].first, spans[0].last + 1, "Sections follow each other");
});

test("a label can be lifted only with another Section of its block to change places with", () => {
  assert.equal(begin(fixture(), "ws:153").peers.length, 3);
  assert.deepEqual(begin(fixture(), "ws:153").ids, [151, 153, 154]);
  assert.equal(begin(fixture(), "shelf"), null);
  assert.equal(begin(fixture(), "scratch"), null);
  // 161 is block 16: alone in it, so there is nothing to change places with.
  const other = fixture({ windows: [win("foot", 161)] });
  assert.equal(begin(other, "ws:161"), null);
  assert.deepEqual(begin(other, "ws:154").ids, [151, 153, 154], "a Section of another block is not a place");
});

test("the lifted rows follow the pointer and stop at the first and last Section", () => {
  const fix = fixture();
  const plan = begin(fix, "ws:153");
  const far = L.move(plan, { raw: 5000, outside: false });
  assert.equal(far.delta, plan.peers[2].end - plan.end, "stops with its end at the last Section's end");
  assert.equal(far.valid, false, "the pointer is past the last Section");
  const back = L.move(plan, { raw: -5000, outside: false });
  assert.equal(back.delta, plan.peers[0].start - plan.start);
  assert.equal(L.move(plan, { raw: 10, outside: false }).delta, 10);
});

test("the Sections it passes step aside by its own length, and nothing else moves", () => {
  const fix = fixture();
  const plan = begin(fix, "ws:154");
  const length = plan.end - plan.start;
  const front = L.move(plan, { raw: plan.peers[0].start - plan.start, outside: false });
  assert.equal(front.to, 0, "its leading edge is at the first Section's start, whatever the widths");
  assert.equal(front.valid, true);
  // 154 goes to the front: 151 and 153 both step right by 154's length and a gap.
  for (let slot = plan.peers[0].first; slot < plan.first; slot++) assert.equal(L.shiftOf(front, slot), length + SPACING);
  for (let slot = 0; slot < plan.peers[0].first; slot++) assert.equal(L.shiftOf(front, slot), 0, "the shelf stays");
  for (let slot = plan.first; slot <= plan.last; slot++) assert.equal(L.shiftOf(front, slot), front.delta);
  assert.equal(L.shiftOf(front, fix.rows.length - 1), 0, "the scratchpad stays");
  assert.equal(front.landing, plan.peers[0].start - plan.start);
});

test("a Section is passed once the lifted one's leading edge is beyond its middle", () => {
  const fix = fixture();
  const plan = begin(fix, "ws:151");
  const middle = (span) => (span.start + span.end) / 2;
  const right = (edge) => L.move(plan, { raw: edge - plan.end, outside: false });
  assert.equal(right(middle(plan.peers[1]) - 1).to, 0, "not yet past 153's middle");
  assert.equal(right(middle(plan.peers[1]) + 1).to, 1);
  assert.equal(right(middle(plan.peers[2]) + 1).to, 2);
  const lift = right(middle(plan.peers[2]) + 1);
  const length = plan.end - plan.start;
  assert.equal(lift.passLo, plan.last + 1);
  assert.equal(lift.passHi, plan.peers[2].last);
  assert.equal(lift.passBy, -(length + SPACING));
  assert.equal(lift.landing, plan.peers[2].end - plan.end);
  const back = L.move(plan, { raw: 4, outside: false });
  assert.equal(back.to, 0, "a little way right is still home");
  const dragged = begin(fix, "ws:154");
  const left = (edge) => L.move(dragged, { raw: edge - dragged.start, outside: false });
  assert.equal(left(middle(dragged.peers[1]) + 1).to, 2);
  assert.equal(left(middle(dragged.peers[1]) - 1).to, 1);
  assert.equal(left(middle(dragged.peers[0]) - 1).to, 0);
});

test("every move leaves the Sections end to end, in the order the drop gives", () => {
  const fix = fixture();
  for (const key of ["ws:151", "ws:153", "ws:154"]) {
    const plan = begin(fix, key);
    for (let to = 0; to < plan.peers.length; to++) {
      // Take the lifted Section's leading edge to the far edge of the one whose place it takes.
      const target = plan.peers[to];
      const raw = to < plan.from ? target.start - plan.start : to > plan.from ? target.end - plan.end : 0;
      const lift = L.move(plan, { raw, outside: false });
      assert.equal(lift.to, to, key + " to " + to);
      const placed = plan.peers.map((span, i) => ({
        i, start: span.start + (i === plan.from ? lift.landing : L.shiftOf(lift, span.first)),
        end: span.end + (i === plan.from ? lift.landing : L.shiftOf(lift, span.first)),
      })).sort((a, b) => a.start - b.start);
      assert.equal(placed[to].i, plan.from, "it is in place " + to);
      assert.equal(placed[0].start, plan.peers[0].start, "the first starts where the first did");
      for (let n = 1; n < placed.length; n++) assert.equal(placed[n].start, placed[n - 1].end + SPACING, "no gap or overlap");
    }
  }
});

test("off the peers nothing steps aside and a drop cancels", () => {
  const fix = fixture();
  const plan = begin(fix, "ws:153", 4);
  const shelf = L.move(plan, { raw: plan.peers[0].start - plan.start - 40, outside: false });
  assert.equal(shelf.valid, false, "the pointer is over the shelf");
  assert.equal(shelf.to, plan.from);
  assert.equal(shelf.passBy, 0);
  assert.equal(L.shiftOf(shelf, plan.peers[0].first), 0);
  assert.deepEqual(L.drop(plan, shelf), { kind: "none" });
  const away = L.move(plan, { raw: plan.peers[2].start - plan.start, outside: true });
  assert.equal(away.valid, false, "the pointer left the row across the bar");
  assert.deepEqual(L.drop(plan, away), { kind: "none" });
  const past = L.move(plan, { raw: plan.peers[2].end - plan.start + 40, outside: false });
  assert.equal(past.valid, false, "past the last Section");
  assert.deepEqual(L.drop(plan, past), { kind: "none" });
});

test("a drop gives the path the reorder engine renumbers along", () => {
  const fix = fixture();
  const plan = begin(fix, "ws:154");
  const toFront = L.move(plan, { raw: plan.peers[0].start - plan.start, outside: false });
  assert.deepEqual(L.drop(plan, toFront), { kind: "reorder", path: [154, 153, 151] });
  assert.equal(L.settledDelta(toFront, L.drop(plan, toFront)), toFront.landing);
  const one = L.move(plan, { raw: plan.peers[1].start - plan.start + 20, outside: false });
  assert.deepEqual(L.drop(plan, one), { kind: "reorder", path: [154, 153] });
  const home = L.move(plan, { raw: 3, outside: false });
  assert.deepEqual(L.drop(plan, home), { kind: "none" }, "dropped where it started");
  assert.equal(L.settledDelta(home, L.drop(plan, home)), 0);
  assert.deepEqual(L.drop(null, home), { kind: "none" });
});

test("a guest Section is a place like any other: the engine refuses it, not the drag", () => {
  const fix = fixture({ merged: { 154: 22 } });
  const plan = begin(fix, "ws:154");
  assert.deepEqual(plan.ids, [151, 153, 154]);
});

test("only the lifted rows are lifted", () => {
  const fix = fixture();
  const plan = begin(fix, "ws:153");
  const lift = L.move(plan, { raw: 8, outside: false });
  assert.equal(L.isLifted(lift, plan.first), true);
  assert.equal(L.isLifted(lift, plan.last), true);
  assert.equal(L.isLifted(lift, plan.last + 1), false);
  assert.equal(L.isLifted(null, 0), false);
  assert.equal(L.shiftOf(null, 3), 0);
});
