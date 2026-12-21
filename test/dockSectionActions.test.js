require("./qmlimport");
const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../DockSectionActions.js");

const ws = { kind: "workspace", id: 153, label: "3" };
const shelf = { kind: "shelf", id: null, label: "" };
const win = (id, active) => ({ id, active: !!active });
const windowItem = (w, extra) => Object.assign({ kind: "window", window: w, windows: [w], count: 1, active: !!w.active, app: { id: "foot" }, pinnable: true, home: null }, extra);
const groupItem = (ws, extra) => Object.assign({ kind: "window", window: ws[0], windows: ws, count: ws.length, active: ws.some((w) => w.active), app: { id: "foot" }, pinnable: true, home: null }, extra);

test("a Window Item focuses its Window, and does nothing when it is the Active one", () => {
  assert.deepEqual(A.itemClick(windowItem(win("0xa")), ws, true), { type: "focus", address: "0xa" });
  assert.deepEqual(A.itemClick(windowItem(win("0xa", true)), ws, true), { type: "none" });
});

test("a Group Item steps to the next Window of the group, or waits for a Preview pick", () => {
  const group = groupItem([win("0xa"), win("0xb", true), win("0xc")]);
  assert.deepEqual(A.itemClick(group, ws, false), { type: "focus", address: "0xc" });
  assert.deepEqual(A.itemClick(groupItem([win("0xa"), win("0xb"), win("0xc", true)]), ws, false), { type: "focus", address: "0xa" });
  assert.deepEqual(A.itemClick(groupItem([win("0xa"), win("0xb")]), ws, false), { type: "focus", address: "0xa" });
  assert.deepEqual(A.itemClick(group, ws, true), { type: "none" });
});

test("a workspace Pin with no Window there switches to its workspace, then launches", () => {
  const pin = { kind: "pin", appId: "foot", app: {}, home: "workspace", windows: undefined };
  assert.deepEqual(A.itemClick(pin, ws, true), { type: "launch", workspace: "153" });
});

test("a shelf Pin focuses, then cycles, its Windows on the active workspace, else launches here", () => {
  const none = { kind: "pin", appId: "foot", home: "shelf", windows: [], count: 0 };
  assert.deepEqual(A.itemClick(none, shelf, true), { type: "launch", workspace: null });
  const some = { kind: "pin", appId: "foot", home: "shelf", windows: [win("0xa"), win("0xb")], count: 2 };
  assert.deepEqual(A.itemClick(some, shelf, true), { type: "focus", address: "0xa" });
  const second = { kind: "pin", appId: "foot", home: "shelf", windows: [win("0xa", true), win("0xb")], count: 2 };
  assert.deepEqual(A.itemClick(second, shelf, true), { type: "focus", address: "0xb" });
});

test("a label goes to its workspace, and starts every Pin of it when nothing runs there", () => {
  const pins = [{ kind: "pin", appId: "a" }, { kind: "pin", appId: "b" }];
  assert.deepEqual(A.labelClick({ kind: "workspace", id: 153, running: false }, pins), { type: "workspace", target: "153", launch: pins });
  assert.deepEqual(A.labelClick({ kind: "workspace", id: 153, running: true }, pins), { type: "workspace", target: "153", launch: [] });
  assert.deepEqual(A.labelClick({ kind: "workspace", id: -5, label: "mail", running: false }, []), { type: "workspace", target: "name:mail", launch: [] });
  assert.deepEqual(A.labelClick({ kind: "scratch", id: null }, pins), { type: "none" });
  assert.equal(A.workspaceTarget({ kind: "workspace", id: -5, label: "a\"b" }), null);
});

test("switching workspace passes the selector as an argument and refuses anything odd", () => {
  const command = A.switchWorkspace("153");
  assert.equal(command[0], "bash");
  assert.equal(command[command.length - 1], "153");
  assert.ok(command[2].includes("hl.dsp.focus({ workspace"));
  assert.equal(A.switchWorkspace("1\"); os.exit()"), null);
  assert.equal(A.switchWorkspace(153), null);
  assert.deepEqual(A.switchWorkspace("name:mail").slice(-1), ["name:mail"]);
});

test("the Item menu offers Pin to workspace N and Pin to shelf, and Unpin while pinned anywhere", () => {
  const rows = A.pinRows(windowItem(win("0xa")), ws, [], {});
  assert.deepEqual(rows.map((r) => r.label), ["Pin to workspace 3", "Pin to shelf"]);
  assert.deepEqual(rows[0].intent, { type: "pinAppTo", appId: "foot", target: 153 });
  assert.deepEqual(rows[1].intent, { type: "pinAppTo", appId: "foot", target: "shelf" });
  const pinnedElsewhere = A.pinRows(windowItem(win("0xa")), ws, ["foot"], {});
  assert.deepEqual(pinnedElsewhere.map((r) => r.label), ["Pin to workspace 3", "Pin to shelf", "Unpin from taskbar"]);
  assert.deepEqual(pinnedElsewhere[2].intent, { type: "unpinApp", appId: "foot" });
});

test("a pin is stored under the id the workspace had before Omarchy merged it", () => {
  const rows = A.pinRows(windowItem(win("0xa")), { kind: "workspace", id: 152, label: "133" }, [], { 152: 133 });
  assert.equal(rows[0].intent.target, 133);
});

test("the menu leaves out what is already so", () => {
  assert.deepEqual(A.pinRows(windowItem(win("0xa"), { home: "workspace" }), ws, ["foot"], {}).map((r) => r.label), ["Pin to shelf", "Unpin from taskbar"]);
  assert.deepEqual(A.pinRows(windowItem(win("0xa"), { home: "shelf" }), ws, ["foot"], {}).map((r) => r.label), ["Pin to workspace 3", "Unpin from taskbar"]);
  const pin = { kind: "pin", appId: "foot", app: {}, home: "workspace" };
  assert.deepEqual(A.pinRows(pin, ws, ["foot"], {}).map((r) => r.label), ["Pin to shelf", "Unpin from taskbar"]);
  assert.deepEqual(A.pinRows(windowItem(win("0xa"), { pinnable: false, app: null }), ws, [], {}), []);
  assert.deepEqual(A.pinRows(windowItem(win("0xa")), { kind: "scratch", id: null, label: "S" }, [], {}).map((r) => r.label), ["Pin to shelf"]);
});

test("a launch from a workspace Section switches to its numbered workspace first; the shelf and no Section do not", () => {
  assert.equal(A.launchTarget(ws), "153");
  assert.equal(A.launchTarget(shelf), null);
  assert.equal(A.launchTarget({ kind: "workspace", id: -5, label: "mail" }), null);
  assert.equal(A.launchTarget(null), null);
});

test("a launch exempts its App's first Window for a while, and no other App", () => {
  const map = A.exempt({}, "foot", 1000);
  assert.equal(A.takeExemption(map, "firefox", 1100).exempt, false);
  const taken = A.takeExemption(map, "foot", 1100);
  assert.equal(taken.exempt, true);
  assert.equal(A.takeExemption(taken.map, "foot", 1200).exempt, false, "consumed by the first Window");
  assert.equal(A.takeExemption(map, "foot", 1000 + A.LAUNCH_EXEMPT_MS + 1).exempt, false, "expired");
  assert.equal(A.takeExemption(map, null, 1100).exempt, false);
  assert.equal(A.takeExemption(map, "constructor", 1100).exempt, false);
  assert.deepEqual(Object.keys(map), ["app:foot"], "the map passed in is not changed");
});

test("two launches of different Apps are both exempt, until each one's first Window", () => {
  let map = A.exempt(A.exempt({}, "foot", 1000), "mail", 1100);
  let taken = A.takeExemption(map, "mail", 1200);
  assert.equal(taken.exempt, true);
  taken = A.takeExemption(taken.map, "foot", 1300);
  assert.equal(taken.exempt, true);
});

test("while a workspace reorder runs a click does nothing: the Sections still carry the old ids", () => {
  const pin = { kind: "pin", windows: [], count: 0, app: { id: "foot" } };
  assert.deepEqual(A.itemClick(windowItem(win("0xa")), ws, true, true), { type: "none" });
  assert.deepEqual(A.itemClick(pin, ws, true, true), { type: "none" });
  assert.deepEqual(A.itemClick(pin, ws, true, false), { type: "launch", workspace: "153" });
  assert.deepEqual(A.labelClick({ kind: "workspace", id: 153, running: false }, [pin], true), { type: "none" });
  assert.deepEqual(A.labelClick({ kind: "workspace", id: 153, running: true }, [], true), { type: "none" });
  assert.equal(A.labelClick({ kind: "workspace", id: 153, running: true }, [], false).type, "workspace");
});
