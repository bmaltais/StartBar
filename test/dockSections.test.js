require("./qmlimport");
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../DockSections.js");

const APPS = { firefox: { id: "firefox" }, foot: { id: "foot" }, mail: { id: "mail" }, code: { id: "code" } };
const resolveApp = (window) => APPS[window.class] || null;
const resolveAppById = (id) => APPS[id] || null;

let counter = 0;
function win(cls, workspaceId, extra) {
  counter += 1;
  return Object.assign(
    { id: "0x" + counter, class: cls, workspace: String(workspaceId), workspaceId, monitor: "DVI-I-1", openedAt: counter },
    extra,
  );
}
function ctx(extra) {
  return Object.assign(
    { monitor: "DVI-I-1", blocks: { "DVI-I-1": 15 }, activeId: 151, pins: [], workspacePins: {}, resolveApp, resolveAppById, grouped: false },
    extra,
  );
}
const keys = (sections) => sections.map((s) => s.key);
const labels = (sections) => Object.fromEntries(sections.map((s) => [s.key, s.label]));
const kinds = (rows) => rows.map((r) => r.kind);

const FILE = ["13\tHDMI-A-1\tVendor A", "15\tDVI-I-1\tHewlett Packard HP 27es", "4\t\tgliff-1", "7\t\tDEVTEST", ""].join("\n");

test("Omarchy's monitors/workspaces file: block per connector, monitors that are not plugged in skipped", () => {
  assert.deepEqual(S.parseMonitorBlocks(FILE), { "HDMI-A-1": 13, "DVI-I-1": 15 });
  assert.deepEqual(S.parseMonitorBlocks("15\tDP-1\r\n"), { "DP-1": 15 });
  assert.deepEqual(S.parseMonitorBlocks(undefined), {});
  assert.deepEqual(S.parseMonitorBlocks("x\tDP-1\tid\n15"), {});
  assert.equal(S.blockOf(S.parseMonitorBlocks(FILE), "DVI-I-1"), 15);
  assert.equal(S.blockOf(S.parseMonitorBlocks(FILE), "DP-9"), null);
  assert.equal(S.blockOf(S.parseMonitorBlocks(FILE), "constructor"), null);
});

test("workspaces-merged: a guest's id maps to the id it had, and Pins are stored under that", () => {
  const merged = S.parseMergedWorkspaces("154\t23\tOld monitor\n155\tnope\tx\n");
  assert.deepEqual(merged, { 154: 23 });
  assert.equal(S.pinKeyOf(154, merged), 23);
  assert.equal(S.pinKeyOf(153, merged), 153);
});

test("a monitor in block 15 labels 151 as 1 and 160 as 0; an id outside shows in full; no block shows the name", () => {
  assert.equal(S.slotLabel(151, 15, "151"), "1");
  assert.equal(S.slotLabel(155, 15, "155"), "5");
  assert.equal(S.slotLabel(160, 15, "160"), "0");
  assert.equal(S.slotLabel(23, 15, "23"), "23");
  assert.equal(S.slotLabel(161, 15, "161"), "161");
  assert.equal(S.slotLabel(3, 0, "3"), "3");
  assert.equal(S.slotLabel(153, null, "web"), "web");
  assert.equal(S.slotLabel(153, null, ""), "153");
  assert.equal(S.slotLabel(-1337, 15, "notes"), "notes");
});

test("Sections exist for workspaces with Windows or Pins and the active one, sorted by id, labelled by slot", () => {
  const windows = [win("firefox", 160), win("foot", 153)];
  const sections = S.buildSections(windows, ctx({ activeId: 151, workspacePins: { 152: ["mail"], 170: ["code"], 20: ["code"] } }));
  assert.deepEqual(keys(sections), ["ws:151", "ws:152", "ws:153", "ws:160"]);
  assert.deepEqual(labels(sections), { "ws:151": "1", "ws:152": "2", "ws:153": "3", "ws:160": "0" });
  assert.deepEqual(sections.map((s) => s.active), [true, false, false, false]);
  assert.deepEqual(sections.map((s) => s.running), [false, false, true, true]);
});

test("another monitor's Windows make no Section here; a guest id shows in full and is flagged", () => {
  const windows = [win("foot", 153), win("firefox", 133, { monitor: "HDMI-A-1" }), win("mail", 23), win("code", 154)];
  const sections = S.buildSections(windows, ctx({ merged: { 154: 9 } }));
  assert.deepEqual(keys(sections), ["ws:23", "ws:151", "ws:153", "ws:154"]);
  assert.equal(sections[0].label, "23");
  assert.deepEqual(sections.map((s) => s.guest), [true, false, false, true]);
  assert.equal(sections[3].label, "4");
});

test("with no block known, the active Section and Window Sections are labelled by workspace name", () => {
  const sections = S.buildSections([win("foot", 5, { workspace: "web" })], ctx({ blocks: {}, activeId: 5, workspacePins: { 6: ["mail"] } }));
  assert.deepEqual(keys(sections), ["ws:5"]);
  assert.equal(sections[0].label, "web");
});

test("a Pin under a guest's original id puts a Section on the merged id", () => {
  const sections = S.buildSections([], ctx({ merged: { 154: 9 }, workspacePins: { 9: ["mail"] } }));
  assert.deepEqual(keys(sections), ["ws:151", "ws:154"]);
  assert.deepEqual(sections[1].items.map((i) => i.key), ["pin:mail"]);
});

test("a Section lists the workspace's Pins in pin order, then its other Windows in Launch Order", () => {
  const windows = [win("firefox", 152), win("foot", 152), win("mail", 152)];
  const sections = S.buildSections(windows, ctx({ workspacePins: { 152: ["code", "mail"] } }));
  const items = sections.find((s) => s.key === "ws:152").items;
  assert.deepEqual(items.map((i) => i.kind + ":" + (i.appId || i.app.id)), ["pin:code", "window:mail", "window:firefox", "window:foot"]);
  assert.deepEqual(items.map((i) => i.home), ["workspace", "workspace", null, null]);
});

test("groupWindows on makes one Group Item per App per Section", () => {
  const windows = [win("foot", 151), win("foot", 151), win("foot", 152), win("foot", 152), win("firefox", 152)];
  const sections = S.buildSections(windows, ctx({ grouped: true }));
  const groups = (key) => sections.find((s) => s.key === key).items.map((i) => [i.key.split(":")[0], i.count]);
  assert.deepEqual(groups("ws:151"), [["group", 2]]);
  assert.deepEqual(groups("ws:152"), [["group", 2], ["window", 1]]);
  const grouped = sections.flatMap((s) => s.items).filter((i) => i.key === "group:app:foot");
  assert.equal(grouped.length, 2);
  assert.equal(S.buildSections(windows, ctx({ grouped: false })).flatMap((s) => s.items).filter((i) => i.key.startsWith("group")).length, 0);
});

test("an App pinned to the shelf with Windows on two workspaces shows in both Sections, unpinned, and once on the shelf", () => {
  const windows = [win("foot", 151), win("foot", 152), win("foot", 152)];
  const sections = S.buildSections(windows, ctx({ pins: ["foot", "mail"], grouped: true }));
  assert.deepEqual(keys(sections), ["shelf", "ws:151", "ws:152"]);
  const shelf = sections[0];
  assert.deepEqual(shelf.items.map((i) => i.key), ["pin:foot", "pin:mail"]);
  assert.equal(shelf.items[0].count, 1, "the shelf Pin counts the Windows on the active workspace");
  assert.equal(shelf.items[1].count, 0);
  assert.deepEqual(sections[1].items.map((i) => [i.kind, i.home, i.pinned]), [["window", "shelf", true]]);
  assert.deepEqual(sections[2].items.map((i) => [i.key, i.count, i.home]), [["group:app:foot", 2, "shelf"]]);
  assert.equal(sections.flatMap((s) => s.items).filter((i) => i.kind === "pin" && i.appId === "foot").length, 1);
});

test("Show desktop and minimized Windows stay in the Section they came from; the rest of the special ones go to a trailing scratchpad Section", () => {
  const hidden = win("foot", -98, { workspace: "special:showdesktop0" });
  const minimized = win("firefox", -98, { workspace: "special:minimized" });
  const unknownOrigin = win("code", -98, { workspace: "special:minimized" });
  const scratch = win("mail", -99, { workspace: "special:scratchpad" });
  const sections = S.buildSections([hidden, minimized, unknownOrigin, scratch], ctx({ activeId: 151, origins: { [hidden.id]: 153, [minimized.id]: 152 } }));
  assert.deepEqual(keys(sections), ["ws:151", "ws:152", "ws:153", "scratch"]);
  const ids = (key) => sections.find((s) => s.key === key).items.map((i) => i.app.id);
  assert.deepEqual(ids("ws:151"), ["code"], "no origin known: the active workspace, where it comes back to");
  assert.deepEqual(ids("ws:153"), ["foot"]);
  assert.deepEqual(ids("scratch"), ["mail"]);
  assert.equal(sections[3].label, S.SCRATCH_LABEL);
  assert.equal(sections[3].active, false);
});

test("a hidden Window is on the monitor whose block holds the workspace it came from, not the special workspace's monitor", () => {
  const blocks = { "DVI-I-1": 15, "HDMI-A-1": 13 };
  const mine = win("foot", -98, { workspace: "special:minimized", monitor: "HDMI-A-1" });
  const theirs = win("firefox", -98, { workspace: "special:showdesktop1", monitor: "DVI-I-1" });
  const origins = { [mine.id]: 153, [theirs.id]: 133 };
  const here = S.buildSections([mine, theirs], ctx({ blocks, origins }));
  assert.deepEqual(keys(here), ["ws:151", "ws:153"]);
  assert.deepEqual(here.find((s) => s.key === "ws:153").items.map((i) => i.app.id), ["foot"]);
  const there = S.buildSections([mine, theirs], ctx({ monitor: "HDMI-A-1", blocks, activeId: 131, origins }));
  assert.deepEqual(keys(there), ["ws:131", "ws:133"]);
  assert.deepEqual(there.find((s) => s.key === "ws:133").items.map((i) => i.app.id), ["firefox"]);
});

test("a hidden Window whose origin no block holds stays with the monitor of its own workspace", () => {
  const stray = win("foot", -98, { workspace: "special:minimized", monitor: "DVI-I-1" });
  const sections = S.buildSections([stray], ctx({ origins: { [stray.id]: 5 } }));
  assert.deepEqual(sections.find((s) => s.key === "ws:5").items.map((i) => i.app.id), ["foot"]);
  assert.deepEqual(keys(S.buildSections([stray], ctx({ monitor: "HDMI-A-1", blocks: { "HDMI-A-1": 13 }, activeId: 131, origins: { [stray.id]: 5 } }))), ["ws:131"]);
});

test("special means a name starting special:, not a negative id: a named workspace gets a Section after the numbered ones", () => {
  const named = win("foot", -1337, { workspace: "notes" });
  const sections = S.buildSections([named, win("firefox", 160)], ctx({ activeId: 151 }));
  assert.deepEqual(keys(sections), ["ws:151", "ws:160", "ws:-1337"]);
  assert.equal(sections[2].label, "notes");
  assert.equal(S.buildSections([named], ctx({ activeId: -1337 }))[0].active, true);
});

test("rows: label, then the Items, a split between the workspace's Pins and the rest; the shelf has no label", () => {
  const windows = [win("firefox", 152), win("foot", 152), win("mail", 153), win("code", 154), win("foot", 154)];
  const sections = S.buildSections(windows, ctx({ pins: ["firefox", "foot"], workspacePins: { 154: ["code"] } }));
  const rows = S.rows(sections, {});
  const of = (key) => rows.filter((r) => r.section === key);
  assert.deepEqual(kinds(of("shelf")), ["item", "item"]);
  assert.deepEqual(of("shelf").map((r) => r.key), ["shelf/pin:firefox", "shelf/pin:foot"]);
  assert.deepEqual(kinds(of("ws:154")), ["label", "item", "split", "item"]);
  assert.deepEqual(of("ws:154").map((r) => r.count), [0, 1, 0, 1]);
  assert.deepEqual(kinds(of("ws:153")), ["label", "item"]);
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length);
});

test("rows with fold: Sections not active fold to a stack of at most three Apps, a one-App Section to its icon, the shelf when it has several Pins", () => {
  const windows = [win("foot", 152), win("firefox", 152), win("mail", 152), win("code", 152), win("foot", 153), win("foot", 153)];
  const sections = S.buildSections(windows, ctx({ pins: ["firefox", "foot"], workspacePins: { 152: ["code"] }, activeId: 151 }));
  const rows = S.rows(sections, { fold: true });
  const of = (key) => rows.filter((r) => r.section === key);
  assert.deepEqual(kinds(of("shelf")), ["stack"]);
  assert.deepEqual(kinds(of("ws:151")), ["label"], "the active, empty Section stays open");
  const stack = of("ws:152")[1];
  assert.equal(stack.kind, "stack");
  assert.equal(stack.count, 3);
  assert.equal(stack.items[0].home, "workspace", "pinned first");
  assert.equal(stack.items.length, S.MAX_STACK);
  assert.deepEqual(kinds(of("ws:153")), ["label", "item"]);
  assert.equal(of("ws:153")[1].key, "ws:153/window:" + windows[4].id);
  assert.ok(S.rows(sections, { fold: false }).every((r) => r.kind !== "stack"));
});

test("rows: an opened Section shows its Items again, and a one-Pin shelf does not fold", () => {
  const sections = S.buildSections([win("foot", 152), win("firefox", 152)], ctx({ pins: ["foot"] }));
  assert.deepEqual(kinds(S.rows(sections, { fold: true }).filter((r) => r.section === "shelf")), ["item"]);
  assert.deepEqual(kinds(S.rows(sections, { fold: true }).filter((r) => r.section === "ws:152")), ["label", "stack"]);
  assert.deepEqual(kinds(S.rows(sections, { fold: true, openKeys: ["ws:152"] }).filter((r) => r.section === "ws:152")), ["label", "item", "item"]);
  assert.deepEqual(kinds(S.rows(sections, { fold: true, openKeys: { "ws:152": true } }).filter((r) => r.section === "ws:152")), ["label", "item", "item"]);
});

test("rows: the same Group Item in two Sections has two Row keys", () => {
  const windows = [win("foot", 151), win("foot", 151), win("foot", 152), win("foot", 152)];
  const rows = S.rows(S.buildSections(windows, ctx({ grouped: true })), {});
  const itemKeys = rows.filter((r) => r.kind === "item").map((r) => r.key);
  assert.deepEqual(itemKeys, ["ws:151/group:app:foot", "ws:152/group:app:foot"]);
});

test("placePin moves an App between homes, one home only, at the index", () => {
  const view = { pins: ["a", "b"], workspacePins: { 152: ["c", "d"] } };
  assert.deepEqual(S.placePin(view, "a", 152, 1), { pins: ["b"], workspacePins: { 152: ["c", "a", "d"] } });
  assert.deepEqual(S.placePin(view, "c", "shelf", 0), { pins: ["c", "a", "b"], workspacePins: { 152: ["d"] } });
  assert.deepEqual(S.placePin(view, "d", "153", 9), { pins: ["a", "b"], workspacePins: { 152: ["c"], 153: ["d"] } });
  assert.deepEqual(S.placePin(view, "b", 152), { pins: ["a"], workspacePins: { 152: ["c", "d", "b"] } });
  assert.deepEqual(S.placePin(view, "c", 152, 1), { pins: ["a", "b"], workspacePins: { 152: ["d", "c"] } });
  assert.deepEqual(S.placePin({ pins: ["a"], workspacePins: { 152: ["c"] } }, "c", "shelf"), { pins: ["a", "c"], workspacePins: {} });
  assert.deepEqual(S.placePin(view, "e", 0, 0), view, "an unusable target changes nothing");
  assert.deepEqual(S.placePin(view, "e", "nowhere", 0), view);
  assert.deepEqual(view, { pins: ["a", "b"], workspacePins: { 152: ["c", "d"] } }, "the argument is not changed");
});

test("withoutPin takes an App out of both homes", () => {
  assert.deepEqual(S.withoutPin({ pins: ["a", "b"], workspacePins: { 152: ["a"], 153: ["c"] } }, "a"), { pins: ["b"], workspacePins: { 153: ["c"] } });
});

test("rotatePins for path [154,153,152,151]: 154 becomes 151 and the others shift up, Pins going with their workspace", () => {
  const pins = { 151: ["a"], 152: ["b"], 154: ["d"], 160: ["z"] };
  assert.deepEqual(S.rotatePins(pins, [154, 153, 152, 151]), { 152: ["a"], 153: ["b"], 151: ["d"], 160: ["z"] });
  assert.deepEqual(S.rotatePins(pins, [151, 152]), { 152: ["a"], 151: ["b"], 154: ["d"], 160: ["z"] });
  assert.deepEqual(S.rotatePins(pins, ["154", "153"]), { 153: ["d"], 151: ["a"], 152: ["b"], 160: ["z"] });
  for (const bad of [[154], [], [154, 154], [154, 0], [154, "x"], null]) assert.deepEqual(S.rotatePins(pins, bad), pins);
});

test("classicPins: the shelf, then workspace Pins by ascending workspace id, without repeats", () => {
  assert.deepEqual(S.classicPins(["a"], { 160: ["d"], 152: ["b", "a"], 153: ["c"] }), ["a", "b", "c", "d"]);
  assert.deepEqual(S.classicPins(undefined, undefined), []);
});
