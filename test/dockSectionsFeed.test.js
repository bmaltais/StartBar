require("./qmlimport");
const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../DockSectionsFeed.js");

const APPS = { firefox: { id: "firefox" }, foot: { id: "foot" } };
const resolveApp = (window) => APPS[window.class] || null;
const resolveAppById = (id) => APPS[id] || null;
let n = 0;
function win(cls, workspaceId, extra) {
  n += 1;
  return Object.assign({ id: "0x" + n, class: cls, workspace: String(workspaceId), workspaceId, monitor: "DP-1", openedAt: n }, extra);
}
function input(windows, extra) {
  return Object.assign({
    windows, monitor: "DP-1", blocksText: "15\tDP-1\tid\n", mergedText: "", showDesktopText: "", activeId: 151, names: [],
    pins: [], workspacePins: {}, grouped: false, resolveApp, resolveAppById,
  }, extra);
}

test("paths follow XDG_STATE_HOME, HOME and the runtime folder as Omarchy and Show desktop do", () => {
  assert.deepEqual(F.paths({ HOME: "/h", XDG_RUNTIME_DIR: "/run/u", HYPRLAND_INSTANCE_SIGNATURE: "sig" }), {
    blocks: "/h/.local/state/omarchy/monitors/workspaces",
    merged: "/h/.local/state/omarchy/monitors/workspaces-merged",
    showDesktop: "/run/u/startbar-showdesktop-sig",
  });
  const custom = F.paths({ XDG_STATE_HOME: "/s", HOME: "/h" });
  assert.equal(custom.blocks, "/s/omarchy/monitors/workspaces");
  assert.equal(custom.showDesktop, "/tmp/startbar-showdesktop-0");
});

test("Show desktop's state file gives each hidden Window's workspace, addresses as 0x hex", () => {
  const text = "0xaaa\n0xabc 153 true 1 2 3 4 1\n0xdef 151 false 0 0 5 5 0\nbad\n";
  assert.deepEqual(F.parseShowDesktop(text), { "0xabc": 153, "0xdef": 151 });
  assert.deepEqual(F.parseShowDesktop(""), {});
  assert.deepEqual(F.parseShowDesktop(undefined), {});
  assert.equal(F.hasShowDesktop([win("foot", 1), win("foot", 1, { workspace: "special:showdesktop0" })]), true);
  assert.equal(F.hasShowDesktop([win("foot", 1)]), false);
});

test("a hidden Window's origin is Omarchy's minimize tag, else Show desktop's file", () => {
  const a = win("foot", -98, { workspace: "special:minimized", minimizedFrom: 153 });
  const b = win("foot", -99, { workspace: "special:showdesktop0", id: "0xabc" });
  const c = win("foot", 151);
  assert.deepEqual(F.origins([a, b, c], "x\n0xabc 152 false 0 0 1 1 0"), { [a.id]: 153, "0xabc": 152 });
});

test("a Window hidden by Show desktop or minimized draws in the Section it came from", () => {
  const hidden = win("foot", -99, { workspace: "special:minimized", minimizedFrom: 153 });
  const { sections } = F.sectionRows(input([win("firefox", 151), hidden]));
  assert.deepEqual(sections.map((s) => s.key), ["ws:151", "ws:153"]);
});

test("a Dock's Sections come from its own monitor's block files; named workspaces come from the list", () => {
  const out = F.sectionRows(input([win("foot", 153), win("foot", 161, { monitor: "DP-2" })], { names: [{ id: 153, name: "153" }, { id: -5, name: "mail" }, { id: -98, name: "special:minimized" }] }));
  assert.deepEqual(out.sections.map((s) => s.key), ["ws:151", "ws:153"]);
  assert.deepEqual(out.sections.map((s) => s.label), ["1", "3"]);
  assert.deepEqual(F.workspaceNames([{ id: -5, name: "mail" }, { id: -98, name: "special:minimized" }, { id: 2, name: "2" }, null].filter(Boolean)), { "-5": "mail", 2: "2" });
});

test("rows come unfolded: every Section lists its Items", () => {
  const out = F.sectionRows(input([win("foot", 151), win("firefox", 152)]));
  assert.deepEqual(out.rows.map((r) => r.kind), ["label", "item", "label", "item"]);
});

test("with fold on, Sections this monitor does not show fold into stacks, and an open key unfolds one", () => {
  const windows = [win("foot", 151), win("firefox", 152), win("foot", 152)];
  const folded = F.sectionRows(input(windows, { fold: true })).rows;
  assert.deepEqual(folded.map((r) => r.kind), ["label", "item", "label", "stack"]);
  assert.equal(folded[3].count, 2);
  const open = F.sectionRows(input(windows, { fold: true, openKeys: ["ws:152"] })).rows;
  assert.deepEqual(open.map((r) => r.kind), ["label", "item", "label", "item", "item"]);
  assert.deepEqual(F.sectionRows(input(windows, { fold: false })).rows.map((r) => r.kind), ["label", "item", "label", "item", "item"]);
});

test("describe finds a Row's slot by key, and transitionRows measures the Rows to come with the ones going", () => {
  const windows = [win("foot", 151), win("firefox", 152), win("foot", 152)];
  const folded = F.sectionRows(input(windows, { fold: true }));
  const open = F.sectionRows(input(windows, { fold: true, openKeys: ["ws:152"] }));
  const d = F.describe(open.sections, open.rows);
  assert.equal(d.slotIndex["ws:152/label"], 2);
  assert.equal(d.slotRows[d.slotIndex["ws:152/label"]].kind, "label");
  const both = F.transitionRows(open.rows, folded.rows);
  assert.deepEqual(both.map((r) => r.kind), ["label", "item", "label", "item", "item", "stack"]);
  assert.deepEqual(F.transitionRows(folded.rows, folded.rows), folded.rows);
});

test("describe: a label's slot counts its characters, a guest's mark included, and each Row is found by key", () => {
  const out = F.sectionRows(input([win("foot", 151), win("foot", 133, { workspace: "133" })], { mergedText: "133\t13\tgone" }));
  const d = F.describe(out.sections, out.rows);
  const labels = d.slotRows.filter((r) => r.kind === "label");
  assert.deepEqual(labels.map((r) => r.count), ["133".length + 1, 1]);
  assert.equal(d.info["ws:133/label"].section.label, "133" + F.GUEST_MARK);
  assert.equal(d.info["ws:133/label"].section.guest, true);
  assert.equal(d.info["ws:151/label"].section.active, true);
  assert.equal(d.items.length, 2);
  assert.deepEqual(d.slotRows.map((r) => r.key), out.rows.map((r) => r.key));
  assert.deepEqual(labels.map((r) => r.gap), [false, true], "only a label after another Section's rows starts with a gap");
  assert.ok(d.slotRows.filter((r) => r.kind !== "label").every((r) => !r.gap));
});

test("classic rows are today's Items under their own keys", () => {
  const items = [{ key: "window:1", kind: "window" }, { key: "pin:foot", kind: "pin" }];
  const out = F.classicRows(items);
  assert.deepEqual(out.rows.map((r) => [r.key, r.kind, r.count]), [["window:1", "item", 1], ["pin:foot", "item", 1]]);
  assert.deepEqual(F.describe(out.sections, out.rows).items, items);
});

test("the signature changes with the active workspace and the Windows, not with a title", () => {
  const w = win("foot", 151, { title: "a" });
  const sig = (windows, extra) => { const o = F.sectionRows(input(windows, extra)); return F.signature(o.sections, o.rows); };
  const base = sig([w]);
  assert.equal(sig([Object.assign({}, w, { title: "b" })]), base);
  assert.notEqual(sig([w], { activeId: 152 }), base);
  assert.notEqual(sig([Object.assign({}, w, { active: true })]), base);
  assert.notEqual(sig([w, win("foot", 151)]), base);
});

test("memoizeApps asks for each Window class's App once, and remembers a miss", () => {
  const asked = [];
  const apps = F.memoizeApps((window) => { asked.push(window.class); return Object.hasOwn(APPS, window.class) ? APPS[window.class] : null; });
  assert.equal(apps({ class: "foot" }), APPS.foot);
  assert.equal(apps({ class: "foot" }), APPS.foot);
  assert.equal(apps({ class: "nothing" }), null);
  assert.equal(apps({ class: "nothing" }), null);
  assert.equal(apps({ class: "constructor" }), null);
  assert.deepEqual(asked, ["foot", "nothing", "constructor"]);
});

test("sectionRows resolves each Window class once however many Windows and shelf Pins ask", () => {
  let asked = 0;
  const counting = (window) => { asked += 1; return resolveApp(window); };
  F.sectionRows({
    windows: [win("foot", 151), win("foot", 151), win("foot", 152), win("firefox", 152)],
    monitor: "DP-1", blocksText: "15\tDP-1\tx", mergedText: "", showDesktopText: "", activeId: 151, names: [],
    pins: ["foot", "firefox"], workspacePins: {}, grouped: false, resolveApp: counting, resolveAppById,
  });
  assert.equal(asked, 2);
});
