require("./qmlimport");
// The Super tap: SuperTap.lua decides in Hyprland whether a release of Super was a tap (test/superTap.test.lua
// plays it against a mock of Hyprland's `hl`, here run by every Lua this machine has), and SuperTap.js decides
// when that file runs, from the setting and `hyprctl -j binds`.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const S = require("../SuperTap.js");

const root = path.join(__dirname, "..");

// Hyprland embeds PUC Lua (5.5 in 0.57); LuaJIT is the other one a machine may have. Whichever is installed runs it.
const interpreters = ["lua", "luajit"].filter((name) => spawnSync(name, ["-v"], { encoding: "utf8" }).status === 0);
if (interpreters.length === 0) {
  test("SuperTap.lua against a mock of Hyprland", { skip: "no lua or luajit installed" }, () => {});
}
for (const interpreter of interpreters) {
  const run = spawnSync(interpreter, [path.join(__dirname, "superTap.test.lua"), path.join(root, "SuperTap.lua")], { encoding: "utf8" });
  const lines = run.stdout.split("\n").filter(Boolean);
  test(interpreter + " runs the Super tap scenarios", () => {
    assert.equal(run.status, 0, run.stderr);
    assert.ok(lines.length >= 40, "the scenarios did not run: " + run.stdout + run.stderr);
  });
  for (const line of lines) {
    const match = line.match(/^(not ok|ok) (.*)$/);
    assert.ok(match, "unexpected output: " + line);
    test(interpreter + ": " + match[2].split(": ")[0], () => assert.equal(match[1], "ok", line));
  }
}

const bind = (key, description, extra) => Object.assign({ modmask: 64, key, description, submap: "", release: true, dispatcher: "__lua", arg: "" }, extra);
const ours = (key) => bind(key, "StartBar: Start menu on Super tap");

test("reconcile: off with nothing of ours does nothing", () => {
  assert.deepEqual(S.reconcile(false, []), { start: [], stop: false, taken: "" });
});

test("reconcile: on with free keys starts on both", () => {
  assert.deepEqual(S.reconcile(true, []), { start: ["Super_L", "Super_R"], stop: false, taken: "" });
});

test("reconcile: already running on both keys is left alone", () => {
  assert.deepEqual(S.reconcile(true, [ours("Super_L"), ours("Super_R")]), { start: [], stop: false, taken: "" });
});

test("reconcile: one of our binds missing starts again on both keys", () => {
  assert.deepEqual(S.reconcile(true, [ours("Super_L")]).start, ["Super_L", "Super_R"]);
});

test("reconcile: turning it off takes ours down", () => {
  assert.deepEqual(S.reconcile(false, [ours("Super_L"), ours("Super_R")]), { start: [], stop: true, taken: "" });
});

test("reconcile: a key another bind holds is not taken, and the row says who", () => {
  const plan = S.reconcile(true, [bind("Super_L", "Start menu")]);
  assert.deepEqual(plan.start, ["Super_R"]);
  assert.equal(plan.taken, "Start menu (Super_L)");
  assert.equal(plan.stop, false);
});

test("reconcile: a held key is held with any modifier, and a name in another case", () => {
  assert.deepEqual(S.reconcile(true, [bind("super_l", "x", { modmask: 0 })]).start, ["Super_R"]);
});

test("reconcile: both keys held means nothing starts, and ours comes down", () => {
  const plan = S.reconcile(true, [bind("Super_L", "", { dispatcher: "exec", arg: "foo" }), bind("Super_R", "Mine"), ours("Super_R")]);
  assert.deepEqual(plan.start, []);
  assert.equal(plan.taken, "exec foo (Super_L), Mine (Super_R)");
});

test("reconcile: a key ours holds is not 'taken', and a key that changed hands is started again", () => {
  assert.equal(S.reconcile(true, [ours("Super_L"), ours("Super_R")]).taken, "");
  const plan = S.reconcile(true, [ours("Super_L"), ours("Super_R"), bind("Super_R", "Mine")]);
  assert.deepEqual(plan.start, ["Super_L"]);
});

test("reconcile: other submaps and other keys are not looked at", () => {
  const plan = S.reconcile(true, [bind("Super_L", "x", { submap: "resize" }), bind("Z", "y")]);
  assert.deepEqual(plan, { start: ["Super_L", "Super_R"], stop: false, taken: "" });
  assert.deepEqual(S.reconcile(true, null).start, ["Super_L", "Super_R"]);
});

test("luaFor: the chunks, with the file path quoted", () => {
  assert.equal(S.luaFor({ start: ["Super_L", "Super_R"], stop: false }, "/p/it's/SuperTap.lua"),
    "local tap = dofile('/p/it\\'s/SuperTap.lua'); tap.start({'Super_L', 'Super_R'}, 'omarchy-shell io.github.bmaltais.startbar startMenu', 'StartBar: Start menu on Super tap')");
  assert.equal(S.luaFor({ start: [], stop: true }, "/p/SuperTap.lua"), "dofile('/p/SuperTap.lua').stop()");
  assert.equal(S.luaFor({ start: [], stop: false }, "/p/SuperTap.lua"), "");
});

test("the chunks are valid Lua and run against the mock", { skip: interpreters.length === 0 && "no lua" }, () => {
  const file = path.join(root, "SuperTap.lua");
  const driver = "hl = { on = function() return { remove = function() end } end, bind = function() return { remove = function() end } end }\n"
    + S.luaFor({ start: ["Super_L"], stop: false }, file) + "\n" + S.luaFor({ start: [], stop: true }, file) + "\nprint('done')";
  const run = spawnSync(interpreters[0], ["-e", driver], { encoding: "utf8" });
  assert.equal(run.stdout.trim(), "done", run.stderr);
});

test("the settings row", () => {
  const field = S.settingsField();
  assert.equal(field.key, "startOnSuperTap");
  assert.equal(field.type, "bool");
  assert.equal(field.enabledWhen, undefined);
});
