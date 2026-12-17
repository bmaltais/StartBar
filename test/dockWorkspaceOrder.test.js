require("./qmlimport");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const W = require("../DockWorkspaceOrder.js");

const FLOATING = (id) => `o.workspace_mode({ workspace = "${id}", mode = "floating" })\n`;
const DWINDLE = (id) => `o.workspace_mode({ workspace = "${id}", mode = "dwindle" })\n`;

function ws(id, monitor, name) {
  return { id, name: name === undefined ? String(id) : name, monitor, windows: 1 };
}
function facts(extra) {
  return Object.assign({ workspaces: {}, minimized: {}, merged: {} }, extra);
}

test("dragging a label right or left gives the dragged id first, then the ids it passes", () => {
  assert.deepEqual(W.reorderPath([151, 152, 153, 154], 154, 0), [154, 153, 152, 151]);
  assert.deepEqual(W.reorderPath([151, 152, 153, 154], 151, 3), [151, 152, 153, 154]);
  assert.deepEqual(W.reorderPath([151, 152, 155, 157], 155, 0), [155, 152, 151], "hidden ids between visible ones are not on the path");
  assert.deepEqual(W.reorderPath([151, 152, 153, 154], 152, 2), [152, 153], "one step");
});

test("a drop that is not a reorder gives an empty path", () => {
  assert.deepEqual(W.reorderPath([151, 152, 153], 152, 1), [], "dropped where it started");
  assert.deepEqual(W.reorderPath([151], 151, 0), [], "fewer than two");
  assert.deepEqual(W.reorderPath([151, 152], 999, 0), [], "an id that is not shown");
  assert.deepEqual(W.reorderPath([151, 152], 152, 5), [], "a slot that is not there");
  assert.deepEqual(W.reorderPath([151, 152], 152, -1), []);
  assert.deepEqual(W.reorderPath([151, 152], 152, 0.5), []);
  assert.deepEqual(W.reorderPath([152, 151, 153], 153, 0), [], "ids that are not strictly rising");
  assert.deepEqual(W.reorderPath([151, 151], 151, 0), []);
  assert.deepEqual(W.reorderPath([160, 161], 161, 0), [], "different Omarchy blocks (160 ends block 15, 161 starts 16)");
  assert.deepEqual(W.reorderPath(null, 1, 0), []);
  assert.deepEqual(W.reorderPath([-1, 3], 3, 0), [], "a named workspace has a negative id");
});

test("a whole block of ten can be reordered", () => {
  const block = [151, 152, 153, 154, 155, 156, 157, 158, 159, 160];
  assert.equal(W.reorderPath(block, 160, 0).length, 10);
});

test("hyprctl's workspaces and clients are read for what the refusals need", () => {
  const workspaces = JSON.stringify([
    { id: 151, name: "151", monitor: "DVI-I-1", windows: 2 },
    { id: -98, name: "special:minimized", monitor: "DVI-I-1" },
    { id: -99, name: "scratchpad", monitor: "DVI-I-1" },
    { nope: true },
  ]);
  const parsed = W.parseWorkspaces(workspaces);
  assert.equal(parsed[151].monitor, "DVI-I-1");
  assert.equal(parsed[-98].special, true);
  assert.equal(parsed[-99].special, false);
  assert.deepEqual(W.parseWorkspaces("not json"), {});
  const clients = JSON.stringify([
    { address: "0x1", workspace: { name: "special:minimized" }, tags: ["x", "omarchy-minimized-from-153"] },
    { address: "0x2", tags: ["omarchy-minimized-from-1x", "omarchy-minimized-from-"] },
    { address: "0x3" },
  ]);
  assert.deepEqual(W.parseMinimized(clients), { 153: true });
  assert.deepEqual(W.parseMinimized("{"), {});
});

test("a plain reorder on one monitor is allowed, a Section with no workspace behind it too", () => {
  const f = facts({ workspaces: { 151: ws(151, "DVI-I-1"), 152: ws(152, "DVI-I-1") } });
  assert.equal(W.refusal([153, 152, 151], f), null);
  assert.equal(W.refusal([153, 152, 151], facts()), null);
});

test("refusals say why", () => {
  assert.match(W.refusal([151], facts()), /Nothing/);
  assert.match(W.refusal([], facts()), /Nothing/);
  assert.match(
    W.refusal([152, 151], facts({ workspaces: { 152: { id: 152, name: "special:x", monitor: "A", special: true } } })),
    /special/i,
  );
  assert.match(W.refusal([-1, 151], facts()), /special/i, "a named workspace is not numbered");
  assert.match(
    W.refusal([152, 151], facts({ workspaces: { 151: ws(151, "A"), 152: ws(152, "B") } })),
    /different monitors/,
  );
  assert.match(W.refusal([152, 151], facts({ minimized: { 151: true } })), /Workspace 151 has a minimized window/);
  assert.match(W.refusal([152, 151], facts({ merged: { 152: 12 } })), /Workspace 152 is from an unplugged monitor/);
});

test("factsOf feeds refusal from the raw answers and Omarchy's merged file", () => {
  const f = W.factsOf(
    JSON.stringify([{ id: 151, name: "151", monitor: "A" }, { id: 152, name: "152", monitor: "A" }]),
    JSON.stringify([{ tags: ["omarchy-minimized-from-152"] }]),
    "153\t3\tgliff\n",
  );
  assert.match(W.refusal([152, 151], f), /minimized/);
  assert.match(W.refusal([153, 151], f), /unplugged/);
  assert.equal(W.refusal([151, 150], f), null);
});

function chunkOf(argv) {
  return argv[4];
}

test("the Lua chunk renumbers through a spare id and undoes itself in reverse", () => {
  const argv = W.reorderScript([154, 153, 152, 151], {});
  assert.deepEqual(argv.slice(0, 4), ["bash", "-lc", argv[2], "bash"]);
  assert.equal(spawnSync("bash", ["-n"], { input: argv[2] }).status, 0);
  const lua = chunkOf(argv);
  assert.match(lua, /local ids = \{154, 153, 152, 151\}/);
  assert.match(lua, /spare = 1000/);
  assert.match(lua, /hl\.dsp\.workspace\.change_id/);
  // ids[0] -> spare, ids[i] -> ids[i-1], spare -> ids[last]
  assert.match(lua, /step\(ids\[1\], spare\)\n\s*for i = 2, n do step\(ids\[i\], ids\[i - 1\]\) end\n\s*step\(spare, ids\[n\]\)/);
  assert.match(lua, /assert\(exists\(to\) and not exists\(from\)/);
  assert.match(lua, /for i = #done, 1, -1 do pcall\(move, done\[i\]\[2\], done\[i\]\[1\], false\) end/);
  assert.match(lua, /return "error: "/);
  assert.doesNotMatch(lua, /--/, "no Lua comment can swallow the rest of a line");
});

test("modes are re-applied where the workspace now at an id had another one", () => {
  const files = { 154: FLOATING(154), 151: DWINDLE(151), default: 'o.workspace_mode({ default = "scrolling" })\n' };
  const lua = chunkOf(W.reorderScript([154, 153, 152, 151], files));
  // 154 (floating) ends at 151, 153 (default scrolling) at 154, 152 at 153, 151 (dwindle) at 152
  assert.match(lua, /local want = \{\[151\] = "floating", \[154\] = "scrolling", \[153\] = "scrolling", \[152\] = "dwindle"\}/);
  assert.match(lua, /local have = \{\[151\] = "dwindle", \[154\] = "floating", \[153\] = "scrolling", \[152\] = "scrolling"\}/);
  assert.match(lua, /type\(o\) == "table" and type\(o\.workspace_mode\) == "function"/);
  assert.match(lua, /if mode ~= have\[id\] then/);
  assert.match(lua, /pcall\(o\.workspace_mode, \{ workspace = tostring\(applied\[i\]\), mode = have\[applied\[i\]\] \}\)/);
  const plain = chunkOf(W.reorderScript([2, 1], {}));
  assert.match(plain, /local want = \{\[1\] = "dwindle", \[2\] = "dwindle"\}/);
});

test("a path that is not valid has no command", () => {
  assert.equal(W.reorderScript([], {}), null);
  assert.equal(W.reorderScript([1], {}), null);
  assert.equal(W.reorderScript([2, 2], {}), null);
  assert.equal(W.reorderScript([2, "1; os.exit()"], {}), null);
  assert.equal(W.reorderScript([2, 1.5], {}), null);
  assert.equal(W.reorderScript([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], {}), null);
});

// Run the command with a stand-in `hyprctl repl` that prints what it is told to.
function runWith(argv, hyprctl) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "startbar-order-"));
  try {
    fs.writeFileSync(path.join(dir, "hyprctl"), "#!/bin/bash\n" + hyprctl + "\n", { mode: 0o755 });
    const result = spawnSync(argv[0], argv.slice(1), { encoding: "utf8", env: { ...process.env, PATH: dir + ":" + process.env.PATH } });
    return { out: result.stdout.trim(), status: result.status };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("the command prints one line: ok, or error with the reason", () => {
  const argv = W.reorderScript([2, 1], {});
  assert.deepEqual(runWith(argv, "echo ok"), { out: "ok", status: 0 });
  assert.deepEqual(runWith(argv, "echo 'error: workspace 1 is in the way'"), { out: "error: workspace 1 is in the way", status: 1 });
  assert.deepEqual(runWith(argv, "echo 'error: boom'; exit 7"), { out: "error: boom", status: 1 });
  assert.deepEqual(runWith(argv, "echo something odd"), { out: "error: something odd", status: 1 });
  assert.deepEqual(runWith(argv, "exit 1"), { out: "error: Hyprland did not answer", status: 1 });
  assert.deepEqual(runWith(argv, "echo ok; exit 3"), { out: "error: ok", status: 1 }, "ok only counts with a clean exit");
});

test("the chunk goes to hyprctl as one argument, not into the script text", () => {
  const argv = W.reorderScript([2, 1], {});
  assert.equal(argv.length, 5);
  assert.doesNotMatch(argv[2], /change_id/);
  assert.match(argv[2], /hyprctl repl "\$1"/);
});

test("layout files follow their workspace: rewritten to the new id, deleted when the source had none", () => {
  const files = { 154: FLOATING(154), 152: DWINDLE(152), default: 'o.workspace_mode({ default = "dwindle" })\n' };
  assert.deepEqual(W.layoutMoves([154, 153, 152, 151], files), [
    // 154 -> 151, 153 -> 154 (none: 154's file goes), 152 -> 153, 151 -> 152 (none: 152's file goes)
    { id: 151, content: FLOATING(151) },
    { id: 152, content: null },
    { id: 153, content: DWINDLE(153) },
    { id: 154, content: null },
  ]);
  assert.deepEqual(W.layoutMoves([154, 153], {}), [], "no files, nothing to do");
  assert.deepEqual(W.layoutMoves([154, 153], { 150: DWINDLE(150) }), [], "a file off the path is left alone");
  assert.deepEqual(W.layoutMoves([2, 1], { 1: DWINDLE(1) }), [{ id: 1, content: null }, { id: 2, content: DWINDLE(2) }]);
  assert.deepEqual(W.layoutMoves([1], { 1: DWINDLE(1) }), []);
});

function applyLayouts(moves, existing) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "startbar-layouts-"));
  const dir = path.join(home, "omarchy", "workspace-layouts");
  try {
    if (existing) {
      fs.mkdirSync(dir, { recursive: true });
      for (const [name, text] of Object.entries(existing)) fs.writeFileSync(path.join(dir, name), text);
    }
    const argv = W.layoutScript(moves);
    assert.equal(spawnSync("bash", ["-n"], { input: argv[2] }).status, 0);
    const result = spawnSync(argv[0], argv.slice(1), { encoding: "utf8", env: { ...process.env, XDG_STATE_HOME: home } });
    const after = {};
    for (const name of fs.readdirSync(dir)) after[name] = fs.readFileSync(path.join(dir, name), "utf8");
    return { out: result.stdout.trim(), after };
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

test("the layout script swaps the files in, leaves no hidden temp behind, and never writes a backup that ends in .lua", () => {
  const files = { 154: FLOATING(154), 152: DWINDLE(152), default: "x" };
  const result = applyLayouts(W.layoutMoves([154, 153, 152, 151], files), {
    "154.lua": FLOATING(154),
    "152.lua": DWINDLE(152),
    "default.lua": "x",
    "7.lua": DWINDLE(7),
  });
  assert.equal(result.out, "ok");
  assert.deepEqual(result.after, { "151.lua": FLOATING(151), "153.lua": DWINDLE(153), "default.lua": "x", "7.lua": DWINDLE(7) });
});

test("the layout script creates the folder, and content is an argument: quotes and newlines survive", () => {
  const text = 'o.workspace_mode({ workspace = "5", mode = "dwindle" })\n-- $(touch /tmp/x) `y` \'z\'\n';
  const result = applyLayouts([{ id: 5, content: text }], null);
  assert.equal(result.out, "ok");
  assert.deepEqual(result.after, { "5.lua": text });
});

test("a layout script with nothing to do, or a bad id, is null", () => {
  assert.equal(W.layoutScript([]), null);
  assert.equal(W.layoutScript([{ id: "1; rm -rf ~", content: null }]), null);
});
