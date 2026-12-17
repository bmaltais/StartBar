require("./qmlimport");
// DockReorderFlow.js: the steps between dropping a workspace label and the Dock drawing the new order.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const F = require("../DockReorderFlow.js");

const FLOATING = (id) => `o.workspace_mode({ workspace = "${id}", mode = "floating" })\n`;
const WORKSPACES = JSON.stringify([
  { id: 151, name: "151", monitor: "DVI-I-1" }, { id: 153, name: "153", monitor: "DVI-I-1" }, { id: 154, name: "154", monitor: "DVI-I-1" },
]);

function factsText(extra) {
  const e = Object.assign({ workspaces: WORKSPACES, clients: "[]", merged: "", layouts: {} }, extra);
  let text = "\n@@workspaces\n" + e.workspaces + "\n\n@@clients\n" + e.clients + "\n\n@@merged\n" + e.merged;
  for (const [id, body] of Object.entries(e.layouts)) text += "\n@@layout " + id + "\n" + body;
  return text + "\n@@end\n";
}
function run(state, ...events) {
  const log = [];
  let now = state;
  for (const event of events) {
    const result = F.transition(now, event);
    log.push(result);
    now = result.state;
  }
  return { state: now, log };
}
const types = (result) => result.effects.map((effect) => effect.type);

test("a drop reads the facts, and the rows are held from then on", () => {
  const start = F.transition(F.initial(), { type: "drop", path: [154, 153, 151] });
  assert.equal(F.busy(start.state), true);
  assert.deepEqual(start.effects, [{ type: "read", path: [154, 153, 151] }]);
  assert.equal(start.timers.guard, "start", "a guard so a command that never answers cannot hold the rows for ever");
  assert.equal(F.busy(F.initial()), false);
});

test("a drop that is not a reorder, or comes while one is running, does nothing", () => {
  assert.equal(F.transition(F.initial(), { type: "drop", path: [] }).state.phase, "idle");
  assert.equal(F.transition(F.initial(), { type: "drop", path: [151] }).state.phase, "idle");
  const busy = F.transition(F.initial(), { type: "drop", path: [154, 153] }).state;
  const second = F.transition(busy, { type: "drop", path: [153, 151] });
  assert.equal(second.state, busy);
  assert.deepEqual(second.effects, []);
});

test("a refusal shows its reason and changes nothing", () => {
  const { state, log } = run(F.initial(), { type: "drop", path: [154, 153, 151] },
    { type: "facts", text: factsText({ clients: JSON.stringify([{ address: "0x1", tags: ["omarchy-minimized-from-153"] }]) }) });
  assert.deepEqual(log[1].effects, [{ type: "notice", text: "Workspace 153 has a minimized window" }]);
  assert.equal(state.phase, "idle");
  assert.equal(log[1].timers.guard, "stop");
});

test("a guest and a pair of workspaces on different monitors are refused by the engine's own reasons", () => {
  const refuse = (extra, path) => run(F.initial(), { type: "drop", path }, { type: "facts", text: factsText(extra) }).log[1].effects[0].text;
  assert.equal(refuse({ merged: "153\t23\tDELL\n" }, [154, 153]), "Workspace 153 is from an unplugged monitor");
  assert.equal(refuse({ workspaces: JSON.stringify([{ id: 153, name: "153", monitor: "A" }, { id: 154, name: "154", monitor: "B" }]) }, [154, 153]),
    "These workspaces are on different monitors");
});

test("facts that did not come through are not read as a Hyprland with no workspaces", () => {
  const cut = run(F.initial(), { type: "drop", path: [154, 153] }, { type: "facts", text: "\n@@workspaces\n[{\"id\"" });
  assert.deepEqual(cut.log[1].effects, [{ type: "notice", text: "Hyprland did not answer, nothing was changed" }]);
  const none = run(F.initial(), { type: "drop", path: [154, 153] }, { type: "facts", text: "" });
  assert.equal(none.state.phase, "idle");
  assert.equal(none.log[1].effects[0].type, "notice");
});

test("facts the engine accepts run the reorder script, with the layout files read", () => {
  const { state, log } = run(F.initial(), { type: "drop", path: [154, 153] },
    { type: "facts", text: factsText({ layouts: { 154: FLOATING(154), default: FLOATING("default").replace('workspace = "default"', "default = \"dwindle\"") } }) });
  assert.deepEqual(types(log[1]), ["reorder"]);
  assert.equal(state.phase, "running");
  assert.ok(log[1].effects[0].argv[2].includes("hyprctl repl"));
  assert.equal(state.files[154], FLOATING(154), "read as written");
});

test("only on ok: the Pins rotate, the layout files follow, then Omarchy's bar is told", () => {
  const files = { 154: FLOATING(154) };
  const text = factsText({ layouts: files });
  const { state, log } = run(F.initial(), { type: "drop", path: [154, 153] }, { type: "facts", text }, { type: "ran", text: "ok\n" });
  assert.deepEqual(types(log[2]), ["pins", "layouts"]);
  assert.deepEqual(log[2].effects[0], { type: "pins", path: [154, 153] });
  assert.equal(state.phase, "layouts");
  const after = run(state, { type: "layouts", ok: true }, { type: "refreshed" });
  assert.deepEqual(types(after.log[0]), ["refresh"]);
  assert.equal(after.log[1].timers.settle, "start");
  const settled = F.transition(after.state, { type: "settled" });
  assert.equal(settled.state.phase, "idle");
  assert.equal(settled.timers.guard, "stop");
});

test("with no layout files the refresh follows the Pins at once", () => {
  const { log } = run(F.initial(), { type: "drop", path: [154, 153] }, { type: "facts", text: factsText() }, { type: "ran", text: "ok" });
  assert.deepEqual(types(log[2]), ["pins", "refresh"]);
});

test("an error from the reorder changes nothing else", () => {
  const ran = (text) => run(F.initial(), { type: "drop", path: [154, 153] }, { type: "facts", text: factsText({ layouts: { 154: FLOATING(154) } }) }, { type: "ran", text });
  const failed = ran("error: workspace 153 is in the way");
  assert.deepEqual(failed.log[2].effects, [{ type: "notice", text: "Workspaces were not reordered: workspace 153 is in the way" }]);
  assert.equal(failed.state.phase, "idle");
  assert.equal(ran("").log[2].effects[0].text, "Workspaces were not reordered: Hyprland did not answer");
  assert.equal(ran("what\nerror: boom\n").log[2].effects[0].text, "Workspaces were not reordered: boom");
  assert.equal(ran("okay").log[2].effects[0].type, "notice", "only a line that is exactly ok counts");
  assert.ok(!types(failed.log[2]).includes("pins"));
});

test("saved layouts that could not be written are said, and the reorder stands", () => {
  const { log } = run(F.initial(), { type: "drop", path: [154, 153] }, { type: "facts", text: factsText({ layouts: { 154: FLOATING(154) } }) },
    { type: "ran", text: "ok" }, { type: "layouts", ok: false });
  assert.deepEqual(types(log[3]), ["notice", "refresh"]);
});

test("the guard frees the rows from any phase, and says so only while nothing had happened", () => {
  let state = F.initial();
  for (const event of [{ type: "drop", path: [154, 153] }, { type: "facts", text: factsText() }, { type: "ran", text: "ok" }, { type: "refreshed" }]) {
    const early = F.busy(state) && (state.phase === "facts" || state.phase === "running");
    const timeout = F.transition(state, { type: "timeout" });
    if (F.busy(state)) {
      assert.equal(timeout.state.phase, "idle");
      assert.equal(types(timeout).includes("notice"), early, state.phase);
      assert.equal(types(timeout)[0], "abort");
    } else assert.deepEqual(timeout.effects, []);
    state = F.transition(state, event).state;
  }
});

test("an answer that comes after its phase is over is ignored", () => {
  const idle = F.initial();
  assert.equal(F.transition(idle, { type: "ran", text: "ok" }).state, idle);
  assert.equal(F.transition(idle, { type: "settled" }).state, idle);
  const waiting = F.transition(idle, { type: "drop", path: [154, 153] }).state;
  assert.equal(F.transition(waiting, { type: "ran", text: "ok" }).state, waiting, "a reorder is never started without its facts");
});

test("the facts are read back in the shape the engine takes", () => {
  const parsed = F.parseFacts(factsText({ merged: "153\t23\tDELL\n", layouts: { 154: FLOATING(154), default: "o.workspace_mode({ default = \"floating\" })" } }));
  assert.equal(parsed.complete, true);
  assert.equal(parsed.workspacesJson.trim(), WORKSPACES);
  assert.equal(parsed.clientsJson.trim(), "[]");
  assert.equal(parsed.mergedText, "153\t23\tDELL\n");
  assert.deepEqual(parsed.files, { 154: FLOATING(154), default: "o.workspace_mode({ default = \"floating\" })" });
  assert.equal(F.parseFacts("").complete, false);
});

test("the facts command prints what parseFacts reads, from hyprctl, the merged file and the layout files that exist", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "startbar-flow-"));
  try {
    const bin = path.join(home, "bin");
    const layouts = path.join(home, "omarchy", "workspace-layouts");
    fs.mkdirSync(bin);
    fs.mkdirSync(layouts, { recursive: true });
    fs.writeFileSync(path.join(bin, "hyprctl"), "#!/bin/bash\n[ \"$1 $2\" = '-j workspaces' ] && echo '[{\"id\":1}]'; [ \"$1 $2\" = '-j clients' ] && echo '[]'\nexit 0\n", { mode: 0o755 });
    fs.writeFileSync(path.join(layouts, "154.lua"), FLOATING(154));
    fs.writeFileSync(path.join(layouts, "default.lua"), "no newline at the end");
    fs.writeFileSync(path.join(home, "merged"), "153\t23\tDELL\n");
    const argv = F.factsCommand([154, 153], path.join(home, "merged"));
    assert.equal(spawnSync("bash", ["-n"], { input: argv[2] }).status, 0);
    const result = spawnSync(argv[0], argv.slice(1), { encoding: "utf8", env: { ...process.env, XDG_STATE_HOME: home, PATH: bin + ":" + process.env.PATH } });
    const parsed = F.parseFacts(result.stdout);
    assert.equal(parsed.complete, true);
    assert.equal(parsed.workspacesJson.trim(), "[{\"id\":1}]");
    assert.equal(parsed.mergedText, "153\t23\tDELL\n");
    assert.deepEqual(parsed.files, { 154: FLOATING(154), default: "no newline at the end" }, "153 has no file, so it is left out");
    const missing = F.parseFacts(spawnSync(argv[0], argv.slice(1), { encoding: "utf8", env: { ...process.env, XDG_STATE_HOME: path.join(home, "none"), PATH: bin + ":" + process.env.PATH } }).stdout);
    assert.deepEqual(missing.files, {});
    assert.equal(missing.complete, true);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("the Omarchy refresh is quiet, and never fails the reorder", () => {
  const argv = F.refreshCommand();
  assert.equal(spawnSync("bash", ["-n"], { input: argv[2] }).status, 0);
  assert.match(argv[2], /omarchy-shell -q omarchy\.workspaces refresh/);
  assert.match(argv[2], /exit 0/);
});
