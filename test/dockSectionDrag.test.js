require("./qmlimport");
// DockSectionDrag.js: what a drop does in Sections mode (docs/SPEC.md "Workspace Sections").
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../DockSections.js");
const Feed = require("../DockSectionsFeed.js");
const D = require("../DockSectionDrag.js");

const APPS = { firefox: { id: "firefox" }, foot: { id: "foot" }, mail: { id: "mail" }, code: { id: "code" } };
const resolveApp = (window) => APPS[window.class] || null;
const resolveAppById = (id) => APPS[id] || null;

let counter = 0;
function win(cls, workspaceId) {
  counter += 1;
  return { id: "0x" + counter.toString(16), class: cls, workspace: String(workspaceId), workspaceId, monitor: "DVI-I-1", openedAt: counter };
}
function build(windows, extra, opts) {
  const ctx = Object.assign(
    { monitor: "DVI-I-1", blocks: { "DVI-I-1": 15 }, merged: {}, activeId: 151, pins: [], workspacePins: {}, resolveApp, resolveAppById, grouped: false },
    extra,
  );
  const sections = S.buildSections(windows, ctx);
  return { sections, rows: S.rows(sections, opts || {}), view: { pins: ctx.pins, workspacePins: ctx.workspacePins } };
}
const slot = (rows, key) => rows.findIndex((r) => r.key === key);
const drop = (fix, fromKey, toKey, extra) =>
  D.plan(Object.assign({ rows: fix.rows, sections: fix.sections, view: fix.view, merged: {}, routes: {}, now: 1000, from: slot(fix.rows, fromKey), to: slot(fix.rows, toKey) }, extra));

// ws 151: pinned foot + mail running; ws 153: firefox running, code pinned (not running). Rows:
// 151: label, foot(pin slot), split, mail | 153: label, code (pin), split, firefox
function fixture(extra) {
  const windows = [win("foot", 151), win("mail", 151), win("firefox", 153)];
  return Object.assign({ windows }, build(windows, Object.assign({ workspacePins: { 151: ["foot"], 153: ["code"] } }, extra)));
}
const keyOf = (fix, cls) => fix.rows.find((r) => r.item && r.item.app && r.item.app.id === cls).key;

test("a drop on another Section's Pin lands after it moving right and before it moving left; the Windows follow", () => {
  const fix = fixture({ workspacePins: { 151: ["foot"], 153: ["code", "mail2"] } });
  const right = drop(fix, keyOf(fix, "foot"), "ws:153/pin:code");
  assert.deepEqual(right.intent, { type: "pinAppTo", appId: "foot", target: 153, index: 1 });
  assert.equal(right.workspace, 153);
  assert.deepEqual(right.addresses, [fix.windows[0].id]);
  const left = drop(fix, keyOf(fix, "firefox"), keyOf(fix, "foot"));
  assert.deepEqual(left.intent, { type: "pinAppTo", appId: "firefox", target: 151, index: 0 });
  assert.equal(left.workspace, 151);
  assert.deepEqual(left.addresses, [fix.windows[2].id]);
});

test("a drop past the last Pin of a Section, or on its Windows, pins at the end of the Pins", () => {
  const fix = fixture();
  const toWindow = drop(fix, keyOf(fix, "mail"), keyOf(fix, "firefox"));
  assert.deepEqual(toWindow.intent, { type: "pinAppTo", appId: "mail", target: 153, index: 1 });
  const toSplit = drop(fix, keyOf(fix, "mail"), "ws:153/split");
  assert.equal(toSplit.intent.index, 1);
});

test("dropping on a Section's label moving right lands at the start of that Section", () => {
  const fix = fixture();
  const plan = drop(fix, keyOf(fix, "foot"), "ws:153/label");
  assert.deepEqual(plan.intent, { type: "pinAppTo", appId: "foot", target: 153, index: 0 });
});

test("Pin keys are the merged id for a guest Section", () => {
  const windows = [win("foot", 151), win("mail", 154)];
  const merged = S.parseMergedWorkspaces("154\t23\tOld");
  const fix = build(windows, { workspacePins: {}, merged });
  const plan = drop(fix, keyOf({ rows: fix.rows }, "foot"), "ws:154/" + fix.rows.find((r) => r.item && r.item.app.id === "mail").item.key, { merged });
  assert.equal(plan.intent.target, 23);
  assert.equal(plan.workspace, 154);
});

test("reordering a Section's Pins moves no Window and writes the new order", () => {
  const windows = [win("foot", 151)];
  const fix = build(windows, { workspacePins: { 151: ["foot", "mail", "code"] } });
  const plan = drop(fix, "ws:151/pin:code", keyOf(fix, "foot"));
  assert.deepEqual(plan.intent, { type: "pinAppTo", appId: "code", target: 151, index: 0 });
  assert.deepEqual(plan.addresses, []);
});

test("a drop that changes nothing changes nothing", () => {
  const windows = [win("foot", 151)];
  const fix = build(windows, { workspacePins: { 151: ["foot", "mail", "code"] } });
  // Onto its own slot, and onto the next one (the same order again)
  assert.equal(drop(fix, "ws:151/pin:mail", "ws:151/pin:mail").intent, null);
  const noop = drop(fix, "ws:151/pin:code", "ws:151/pin:code");
  assert.equal(noop.intent, null);
  assert.deepEqual(noop.addresses, []);
});

test("a Window dropped among its own Section's Windows stays in Launch Order; among the Pins it is pinned", () => {
  const windows = [win("foot", 151), win("mail", 151), win("code", 151)];
  const fix = build(windows, { workspacePins: { 151: ["foot"] } });
  // foot is pinned (its Window in its slot), mail and code run unpinned
  assert.equal(drop(fix, keyOf(fix, "mail"), keyOf(fix, "code")).intent, null);
  const pinned = drop(fix, keyOf(fix, "mail"), keyOf(fix, "foot"));
  assert.deepEqual(pinned.intent, { type: "pinAppTo", appId: "mail", target: 151, index: 0 });
  // a Pin dropped among the Windows goes to the end of the Pins
  const windowsOnly = build(windows, { workspacePins: { 151: ["foot", "mail"] } });
  assert.equal(drop(windowsOnly, keyOf(windowsOnly, "foot"), keyOf(windowsOnly, "code")).intent.index, 1);
});

test("dropping on the shelf pins to the shelf at that index and moves no Window", () => {
  const windows = [win("foot", 151), win("mail", 151)];
  const fix = build(windows, { pins: ["code", "firefox"], workspacePins: {} });
  const plan = drop(fix, keyOf(fix, "mail"), "shelf/pin:firefox");
  assert.deepEqual(plan.intent, { type: "pinAppTo", appId: "mail", target: "shelf", index: 1 });
  assert.deepEqual(plan.addresses, []);
});

test("a drop before the first row pins to the shelf even when there is no shelf yet", () => {
  const fix = fixture();
  const plan = drop(fix, keyOf(fix, "mail"), "ws:151/label");
  assert.equal(plan.intent.target, "shelf");
  assert.equal(plan.intent.index, 0);
});

test("a shelf Pin dropped on a Section moves no Window (Spacedock: nothing to follow)", () => {
  const windows = [win("foot", 151), win("firefox", 153)];
  const fix = build(windows, { pins: ["foot"], workspacePins: {} });
  const plan = drop(fix, "shelf/pin:foot", keyOf(fix, "firefox"));
  assert.equal(plan.intent.target, 153);
  assert.deepEqual(plan.addresses, []);
});

test("a Group Item moves every Window it has", () => {
  const windows = [win("foot", 151), win("foot", 151), win("firefox", 153)];
  const fix = build(windows, { workspacePins: {}, grouped: true });
  const plan = drop(fix, keyOf(fix, "foot"), keyOf(fix, "firefox"));
  assert.deepEqual(plan.addresses.sort(), [windows[0].id, windows[1].id].sort());
});

test("an Item with no desktop entry moves its Window only, with no pin (amendment F)", () => {
  const windows = [win("mystery", 151), win("firefox", 153)];
  const fix = build(windows, { workspacePins: {} });
  const plan = drop(fix, fix.rows.find((r) => r.item && !r.item.app).key, keyOf(fix, "firefox"));
  assert.equal(plan.intent, null);
  assert.equal(plan.workspace, 153);
  assert.deepEqual(plan.addresses, [windows[0].id]);
});

test("a Window on its way (a lagging snapshot) is not moved twice, and a drop back is a move", () => {
  const first = D.planMoves({}, [{ id: "0xa", workspaceId: 151 }], 153, 1000);
  assert.deepEqual(first.addresses, ["0xa"]);
  // The snapshot still says 151 and the same drop comes again
  assert.deepEqual(D.planMoves(first.routes, [{ id: "0xa", workspaceId: 151 }], 153, 1500).addresses, []);
  // Dropped back on the old Section while the snapshot lags: on its way to 153, so it moves
  const back = D.planMoves(first.routes, [{ id: "0xa", workspaceId: 151 }], 151, 1500);
  assert.deepEqual(back.addresses, ["0xa"]);
  // After the route expires the snapshot rules again
  assert.deepEqual(D.planMoves(first.routes, [{ id: "0xa", workspaceId: 153 }], 153, 1000 + D.ROUTE_MS).addresses, []);
  assert.deepEqual(D.planMoves(first.routes, [{ id: "0xa", workspaceId: 151 }], 153, 1000 + D.ROUTE_MS).addresses, ["0xa"]);
  assert.deepEqual(D.planMoves({}, [{ id: "not hex", workspaceId: 151 }], 153, 1000).addresses, []);
});

const hiddenWin = (cls, workspace, workspaceId) => {
  counter += 1;
  return { id: "0x" + counter.toString(16), class: cls, workspace, workspaceId, monitor: "DVI-I-1", openedAt: counter };
};

test("a drop moves only the Windows in view in the Item's Section: minimized and Show-desktop Windows stay, the Pin moves", () => {
  const minimized = hiddenWin("mail", "special:minimized", -98);
  const shown = hiddenWin("mail", "special:showdesktop1", -99);
  const windows = [win("foot", 151), minimized, win("mail", 151), shown, win("firefox", 153)];
  const fix = build(windows, { workspacePins: { 151: ["mail"] }, origins: { [minimized.id]: 151, [shown.id]: 151 }, grouped: true });
  const plan = drop(fix, keyOf(fix, "mail"), keyOf(fix, "firefox"));
  assert.deepEqual(plan.intent, { type: "pinAppTo", appId: "mail", target: 153, index: 0 });
  assert.deepEqual(plan.addresses, [windows[2].id]);
  // Only hidden Windows: the Pin moves, no Window does
  const lone = hiddenWin("mail", "special:minimized", -98);
  const only = build([lone, win("firefox", 153)], { workspacePins: { 151: ["mail"] }, origins: { [lone.id]: 151 } });
  const alone = drop(only, keyOf(only, "mail"), keyOf(only, "firefox"));
  assert.equal(alone.intent.target, 153);
  assert.deepEqual(alone.addresses, []);
});

test("an Item of the scratchpad Section moves no Window", () => {
  const windows = [hiddenWin("mail", "special:magic", -99), win("firefox", 153)];
  const fix = build(windows, { workspacePins: {} });
  const plan = drop(fix, keyOf(fix, "mail"), keyOf(fix, "firefox"));
  assert.deepEqual(plan.addresses, []);
});

test("a drag that ends where it started writes and moves nothing, even for an unpinned first Window", () => {
  const windows = [win("foot", 151), win("mail", 151)];
  const fix = build(windows, { workspacePins: {} });
  const key = keyOf(fix, "foot");
  const plan = drop(fix, key, key);
  assert.equal(plan.intent, null);
  assert.deepEqual(plan.addresses, []);
  assert.equal(plan.workspace, 0);
});

test("the scratchpad and named workspaces take no drop", () => {
  const windows = [win("foot", 151), { id: "0xff", class: "mail", workspace: "special:magic", workspaceId: -99, monitor: "DVI-I-1", openedAt: 99 }];
  const fix = build(windows, { workspacePins: {} });
  const scratch = fix.rows.findIndex((r) => r.section === "scratch" && r.kind === "item");
  assert.ok(scratch > 0);
  const plan = D.plan({ rows: fix.rows, sections: fix.sections, view: fix.view, merged: {}, routes: {}, now: 0, from: slot(fix.rows, keyOf(fix, "foot")), to: scratch });
  assert.equal(plan.intent, null);
  assert.deepEqual(plan.addresses, []);
});

test("a folded Section takes a drop at the end of its Pins, and a drag resting on it springs it open", () => {
  const fix = fixture();
  const folded = build(fix.windows, { workspacePins: { 151: ["foot"], 153: ["code"] } }, { fold: true });
  const stack = slot(folded.rows, "ws:153/stack");
  assert.ok(stack > 0);
  assert.equal(D.springTarget(folded.rows, stack), "ws:153");
  assert.equal(D.springTarget(folded.rows, slot(folded.rows, "ws:153/label")), "ws:153");
  assert.equal(D.springTarget(folded.rows, slot(folded.rows, "ws:151/label")), "");
  assert.equal(D.springTarget(fix.rows, slot(fix.rows, "ws:153/label")), "");
  const plan = D.plan({ rows: folded.rows, sections: folded.sections, view: folded.view, merged: {}, routes: {}, now: 0, from: slot(folded.rows, keyOf(folded, "mail")), to: stack });
  assert.deepEqual(plan.intent, { type: "pinAppTo", appId: "mail", target: 153 });
  assert.equal(plan.workspace, 153);
});

test("no rows, no drop", () => {
  assert.deepEqual(D.dropTarget([], [], 0, 0), { kind: "none" });
});

test("the index counts Apps, not rows: a second ungrouped Window of the dragged App is not a Pin", () => {
  const windows = [win("foot", 151), win("foot", 151)];
  const fix = build(windows, { workspacePins: { 151: ["mail", "foot", "code"] } });
  const [first, second] = fix.rows.filter((r) => r.item && r.item.app && r.item.app.id === "foot");
  // Dropped right after its twin: still the second Pin, so nothing changes
  assert.equal(drop(fix, first.key, second.key).intent, null);
  assert.equal(drop(fix, first.key, "ws:151/pin:code").intent.index, 2);
  assert.equal(drop(fix, second.key, "ws:151/pin:mail").intent.index, 0);
});

test("a Window dropped right after its Section's split is among the Windows, not the Pins", () => {
  const windows = [win("foot", 151), win("mail", 151), win("code", 151)];
  const fix = build(windows, { workspacePins: { 151: ["foot"] } });
  assert.equal(drop(fix, keyOf(fix, "code"), keyOf(fix, "mail")).intent, null);
});
