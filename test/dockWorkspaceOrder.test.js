require("./qmlimport");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const W = require("../DockWorkspaceOrder.js");
const L = require("../DockLayoutFiles.js");
const Flow = require("../DockReorderFlow.js");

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
// The command for a path whose every workspace exists, unless said otherwise.
function script(path, files, present) {
  return W.reorderScript(path, files, present === undefined ? path : present);
}

test("the Lua chunk renumbers through a spare id and undoes itself in reverse", () => {
  const argv = script([154, 153, 152, 151], {});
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
  const lua = chunkOf(script([154, 153, 152, 151], files));
  // 154 (floating) ends at 151, 153 (default scrolling) at 154, 152 at 153, 151 (dwindle) at 152
  assert.match(lua, /local want = \{\[151\] = "floating", \[154\] = "scrolling", \[153\] = "scrolling", \[152\] = "dwindle"\}/);
  assert.match(lua, /local have = \{\[151\] = "dwindle", \[154\] = "floating", \[153\] = "scrolling", \[152\] = "scrolling"\}/);
  assert.match(lua, /type\(o\) == "table" and type\(o\.workspace_mode\) == "function"/);
  assert.match(lua, /if mode ~= have\[id\] then/);
  assert.match(lua, /pcall\(o\.workspace_mode, \{ workspace = tostring\(applied\[i\]\), mode = have\[applied\[i\]\] \}\)/);
  const plain = chunkOf(script([2, 1], {}));
  assert.match(plain, /local want = \{\[1\] = "dwindle", \[2\] = "dwindle"\}/);
});

test("a path that is not valid has no command", () => {
  assert.equal(script([], {}), null);
  assert.equal(script([1], {}), null);
  assert.equal(script([2, 2], {}), null);
  assert.equal(script([2, "1; os.exit()"], {}), null);
  assert.equal(script([2, 1.5], {}), null);
  assert.equal(script([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], {}), null);
  assert.equal(W.reorderScript([2, 1], {}), null, "what existed when the facts were read is needed");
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
  const argv = script([2, 1], {});
  assert.deepEqual(runWith(argv, "echo ok"), { out: "ok", status: 0 });
  assert.deepEqual(runWith(argv, "echo 'error: workspace 1 is in the way'"), { out: "error: workspace 1 is in the way", status: 1 });
  assert.deepEqual(runWith(argv, "echo 'error: boom'; exit 7"), { out: "error: boom", status: 1 });
  assert.deepEqual(runWith(argv, "echo something odd"), { out: "error: something odd", status: 1 });
  assert.deepEqual(runWith(argv, "exit 1"), { out: W.NO_ANSWER, status: 1 });
  assert.deepEqual(runWith(argv, "echo ok; exit 3"), { out: "error: ok", status: 1 }, "ok only counts with a clean exit");
});

test("the chunk goes to hyprctl as one argument, not into the script text", () => {
  const argv = script([2, 1], {});
  assert.equal(argv.length, 5);
  assert.doesNotMatch(argv[2], /change_id/);
  assert.match(argv[2], /hyprctl repl "\$1"/);
});

test("layout files follow their workspace: rewritten to the new id, deleted when the source had none, each with what it must replace", () => {
  const files = { 154: FLOATING(154), 152: DWINDLE(152), default: 'o.workspace_mode({ default = "dwindle" })\n' };
  assert.deepEqual(W.layoutMoves([154, 153, 152, 151], files), [
    // 154 -> 151, 153 -> 154 (none: 154's file goes), 152 -> 153, 151 -> 152 (none: 152's file goes)
    { id: 151, content: FLOATING(151), expected: null },
    { id: 152, content: null, expected: DWINDLE(152) },
    { id: 153, content: DWINDLE(153), expected: null },
    { id: 154, content: null, expected: FLOATING(154) },
  ]);
  const none = [{ id: 153, content: null, expected: null }, { id: 154, content: null, expected: null }];
  assert.deepEqual(W.layoutMoves([154, 153], {}), none, "no files: each id must still have none");
  assert.deepEqual(W.layoutMoves([154, 153], { 150: DWINDLE(150) }), none, "a file off the path is left alone");
  assert.deepEqual(W.layoutMoves([2, 1], { 1: DWINDLE(1) }), [{ id: 1, content: null, expected: DWINDLE(1) }, { id: 2, content: DWINDLE(2), expected: null }]);
  assert.deepEqual(W.layoutMoves([1], { 1: DWINDLE(1) }), []);
  assert.deepEqual(W.layoutMoves([2, 1], { 1: "", 2: "" }), [{ id: 1, content: "", expected: "" }, { id: 2, content: "", expected: "" }], "an empty file is not no file");
});

// The layout script run by real bash in a scratch state folder. `existing` is the layouts folder as it is found when the
// script runs (null: no folder); `opts.stubs` are commands put first on PATH ({ name: bash text }, each can `exec` the real
// one as /usr/bin/<name>); `opts.env` is added to the environment. `after` is everything left in the folder, hidden
// names included: a folder is "<dir>" and a hidden folder is listed by its contents under its name with the random part cut.
function runLayouts(moves, existing, opts) {
  const o = opts || {};
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "startbar-layouts-"));
  const dir = path.join(home, "omarchy", "workspace-layouts");
  try {
    if (existing) {
      fs.mkdirSync(dir, { recursive: true });
      for (const [name, text] of Object.entries(existing)) fs.writeFileSync(path.join(dir, name), text);
    }
    const bin = path.join(home, "bin");
    fs.mkdirSync(bin);
    for (const [name, text] of Object.entries(o.stubs || {})) fs.writeFileSync(path.join(bin, name), "#!/bin/bash\n" + text + "\n", { mode: 0o755 });
    const argv = L.layoutScript(moves);
    assert.equal(spawnSync("bash", ["-n"], { input: argv[2] }).status, 0);
    const result = spawnSync(argv[0], argv.slice(1), {
      encoding: "utf8", env: { ...process.env, ...o.env, DIR: dir, XDG_STATE_HOME: home, PATH: bin + ":" + process.env.PATH },
    });
    const after = {};
    if (fs.existsSync(dir)) {
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (!fs.statSync(full).isDirectory()) after[name] = fs.readFileSync(full, "utf8");
        else if (name.startsWith(".startbar-reorder.")) for (const inner of fs.readdirSync(full)) after[".startbar-reorder/" + inner] = fs.readFileSync(path.join(full, inner), "utf8");
        else after[name] = "<dir>";
      }
    }
    return { out: result.stdout.trim(), status: result.status, after, dir };
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

const CHANGED = "error: saved layouts changed meanwhile, left as they are";
// The files of a reorder of 154..151 as the facts read them, and the folder as it is then.
const FOUND = { "154.lua": FLOATING(154), "152.lua": DWINDLE(152), "default.lua": "x", "7.lua": DWINDLE(7) };
const FOUND_MOVES = W.layoutMoves([154, 153, 152, 151], { 154: FLOATING(154), 152: DWINDLE(152), default: "x" });

test("the layout script swaps the files in, and nothing hidden is left behind", () => {
  const result = runLayouts(FOUND_MOVES, FOUND);
  assert.deepEqual({ out: result.out, status: result.status }, { out: "ok", status: 0 });
  assert.deepEqual(result.after, { "151.lua": FLOATING(151), "153.lua": DWINDLE(153), "default.lua": "x", "7.lua": DWINDLE(7) });
});

test("the layout script needs no diffutils", () => {
  const stubs = { cmp: "exit 127", diff: "exit 127" };
  assert.equal(runLayouts(FOUND_MOVES, FOUND, { stubs }).out, "ok");
});

test("the layout script creates the folder, and texts are arguments: quotes and newlines survive, and an empty file is not no file", () => {
  const text = 'o.workspace_mode({ workspace = "5", mode = "dwindle" })\n-- $(touch /tmp/x) `y` \'z\'\n';
  const result = runLayouts([{ id: 5, content: text, expected: null }], null);
  assert.deepEqual({ out: result.out, status: result.status, after: result.after }, { out: "ok", status: 0, after: { "5.lua": text } });
  const empty = runLayouts([{ id: 5, content: "", expected: "" }, { id: 6, content: null, expected: "gone\n" }], { "5.lua": "", "6.lua": "gone\n" });
  assert.deepEqual({ out: empty.out, after: empty.after }, { out: "ok", after: { "5.lua": "" } });
});

test("a layout script with nothing to do, a bad id or no expected text is null", () => {
  assert.equal(L.layoutScript([]), null);
  assert.equal(L.layoutScript([{ id: "1; rm -rf ~", content: null, expected: null }]), null);
  assert.equal(L.layoutScript([{ id: 1, content: "x" }]), null, "a move must say what it replaces");
});

test("the text the facts read of a layout file is, byte for byte, what the script expects to replace", () => {
  const texts = { 151: "no newline", 152: "one\n", 153: "two\n\n", 154: "", default: "\n  spaced \n" };
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "startbar-facts-"));
  try {
    const dir = path.join(home, "omarchy", "workspace-layouts");
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, text] of Object.entries(texts)) fs.writeFileSync(path.join(dir, name + ".lua"), text);
    const bin = path.join(home, "bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "hyprctl"), "#!/bin/bash\necho '[]'\n", { mode: 0o755 });
    const argv = Flow.factsCommand([151, 152, 153, 154], "");
    const result = spawnSync(argv[0], argv.slice(1), {
      encoding: "utf8", env: { ...process.env, XDG_STATE_HOME: home, PATH: bin + ":" + process.env.PATH },
    });
    assert.deepEqual({ ...Flow.parseFacts(result.stdout).files }, texts);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("a file saved again meanwhile, even by a newline, is a conflict: nothing changes", () => {
  const moves = [{ id: 151, content: "a", expected: "old\n" }, { id: 152, content: null, expected: "keep\n" }];
  for (const now of ["newer\n", "old", "old\n\n", ""]) {
    const found = { "151.lua": now, "152.lua": "keep\n", "default.lua": "x" };
    const result = runLayouts(moves, found);
    assert.deepEqual({ out: result.out, status: result.status, after: result.after }, { out: CHANGED, status: 1, after: found }, JSON.stringify(now));
  }
});

test("a file that appeared or was deleted meanwhile is a conflict: every file is as it was found", () => {
  const moves = FOUND_MOVES;
  const appeared = { ...FOUND, "151.lua": "saved by someone\n" };
  const a = runLayouts(moves, appeared);
  assert.deepEqual({ out: a.out, status: a.status, after: a.after }, { out: CHANGED, status: 1, after: appeared });
  const emptied = { ...FOUND, "153.lua": "" };
  const e = runLayouts(moves, emptied);
  assert.deepEqual({ out: e.out, status: e.status, after: e.after }, { out: CHANGED, status: 1, after: emptied }, "an empty file is a file");
  const deleted = { ...FOUND };
  delete deleted["152.lua"];
  const d = runLayouts(moves, deleted);
  assert.deepEqual({ out: d.out, status: d.status, after: d.after }, { out: CHANGED, status: 1, after: deleted });
});

test("a layout saved on an id that had none is a conflict, though no file was to change", () => {
  const found = { "154.lua": "saved during the reorder\n" };
  const result = runLayouts(W.layoutMoves([154, 153], {}), found);
  assert.deepEqual({ out: result.out, status: result.status, after: result.after }, { out: CHANGED, status: 1, after: found });
  assert.equal(runLayouts(W.layoutMoves([154, 153], {}), {}).out, "ok");
});

test("a file that appears after the check and before the placing is never overwritten", () => {
  // the first hard link made finds 151.lua taken, as when the layout toggle writes it just then
  const stubs = { ln: "[ ! -e \"$DIR/.mark\" ] && { : > \"$DIR/.mark\"; printf 'saved just now\\n' > \"$DIR/151.lua\"; }\nexec /usr/bin/ln \"$@\"" };
  const result = runLayouts(FOUND_MOVES, FOUND, { stubs });
  assert.deepEqual({ out: result.out, status: result.status }, { out: CHANGED, status: 1 });
  const { ".mark": mark, ...rest } = result.after;
  assert.equal(mark, "");
  assert.deepEqual(rest, { ...FOUND, "151.lua": "saved just now\n" }, "the newer file stays, the others are back, nothing hidden is left");
  // where the file taken had an original, the original is kept in the hidden folder and named
  const kept = runLayouts([{ id: 151, content: "a", expected: "old\n" }], { "151.lua": "old\n" }, { stubs });
  assert.match(kept.out, /^error: saved layouts changed meanwhile, left as they are; the previous 151\.lua kept in .*\/\.startbar-reorder\.[A-Za-z0-9]{6}$/);
  assert.equal(kept.status, 1);
  assert.equal(kept.after["151.lua"], "saved just now\n");
  assert.equal(kept.after[".startbar-reorder/old-151"], "old\n");
  assert.ok(kept.out.includes(kept.dir + "/.startbar-reorder."), "the folder named is the one in the layouts folder");
});

test("a move or link that fails in the middle puts every original back, byte for byte", () => {
  const found = { "151.lua": "one\n", "152.lua": "two", "153.lua": "", "154.lua": "four\n\n", "7.lua": "other" };
  const moves = [
    { id: 151, content: "n1", expected: "one\n" }, { id: 152, content: "n2", expected: "two" },
    { id: 153, content: null, expected: "" }, { id: 154, content: "n4", expected: "four\n\n" },
  ];
  const mv = runLayouts(moves, found, { stubs: { mv: "for a; do case \"$a\" in */153.lua) exit 1;; esac; done\nexec /usr/bin/mv \"$@\"" } });
  assert.deepEqual({ out: mv.out, status: mv.status, after: mv.after }, { out: "error: cannot update 153.lua", status: 1, after: found }, "a move aside that fails");
  const ln = runLayouts(moves, found, { stubs: { ln: "for a; do case \"$a\" in */new-154) exit 1;; esac; done\nexec /usr/bin/ln \"$@\"" } });
  assert.deepEqual({ out: ln.out, status: ln.status, after: ln.after }, { out: "error: cannot update 154.lua", status: 1, after: found }, "a placing that fails after others succeeded");
});

// Runs `meanwhile` once 151..153 are placed, then fails the placing of 154.
const laterFailure = (meanwhile) => ({ ln: "for a; do case \"$a\" in */new-154) " + meanwhile + "; exit 1;; esac; done\nexec /usr/bin/ln \"$@\"" });
const PLACED = { "151.lua": "one\n", "154.lua": "four\n" };
const PLACED_MOVES = [{ id: 151, content: "n1", expected: "one\n" }, { id: 154, content: "n4", expected: "four\n" }];

test("undoing keeps a layout saved in place onto a placed file", () => {
  const result = runLayouts(PLACED_MOVES, PLACED, { stubs: laterFailure("printf 'saved\\n' > \"$DIR/151.lua\"") });
  assert.match(result.out, /^error: cannot update 154\.lua; the previous 151\.lua kept in /);
  assert.deepEqual(result.after, { "151.lua": "saved\n", "154.lua": "four\n", ".startbar-reorder/old-151": "one\n" });
});

test("undoing leaves a placed layout removed meanwhile removed", () => {
  const result = runLayouts(PLACED_MOVES, PLACED, { stubs: laterFailure("rm \"$DIR/151.lua\"") });
  assert.deepEqual({ out: result.out, after: result.after }, { out: "error: cannot update 154.lua", after: { "154.lua": "four\n" } });
});

test("a file that cannot be staged changes nothing", () => {
  const stubs = { tee: "for a; do case \"$a\" in */new-152) exit 1;; esac; done\nexec /usr/bin/tee \"$@\"" };
  const found = { "151.lua": "old", "152.lua": "old2" };
  const result = runLayouts([{ id: 151, content: "a", expected: "old" }, { id: 152, content: "b", expected: "old2" }], found, { stubs });
  assert.deepEqual({ out: result.out, status: result.status, after: result.after }, { out: "error: cannot write layouts", status: 1, after: found });
});

test("an original that cannot be put back is kept, named, and the rest still goes back", () => {
  const found = { "151.lua": "newer than expected", "152.lua": "two" };
  const stubs = { ln: "for a; do case \"$a\" in */old-151) exit 1;; esac; done\nexec /usr/bin/ln \"$@\"" };
  const result = runLayouts([{ id: 151, content: "a", expected: "old" }, { id: 152, content: "b", expected: "two" }], found, { stubs });
  assert.match(result.out, /^error: saved layouts changed meanwhile, left as they are; the previous 151\.lua kept in .*\/\.startbar-reorder\.[A-Za-z0-9]{6}$/);
  assert.equal(result.status, 1);
  assert.deepEqual(result.after, { "152.lua": "two", ".startbar-reorder/old-151": "newer than expected" });
});

// The chunk run by a real Lua against a stand-in `hl` that keeps a set of workspace ids.
const LUA = spawnSync("lua", ["-v"]).status === 0 ? "lua" : null;
function runChunk(argv, existing) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "startbar-lua-"));
  try {
    const harness = [
      `local ws = {${existing.map((id) => `[${id}] = true`).join(", ")}}`,
      "hl = { dsp = { workspace = { change_id = function(a) return a end } },",
      "  get_workspace = function(id) if ws[tonumber(id)] then return {} end end,",
      "  dispatch = function(a) ws[tonumber(a.workspace)] = nil; ws[a.id] = true end }",
      "local f = assert(io.open(arg[1])); local chunk = f:read('*a'); f:close()",
      "print(assert(load(chunk))())",
      "local ids = {}; for id in pairs(ws) do ids[#ids + 1] = id end; table.sort(ids); print(table.concat(ids, ' '))",
    ].join("\n");
    fs.writeFileSync(path.join(dir, "chunk.lua"), chunkOf(argv));
    fs.writeFileSync(path.join(dir, "harness.lua"), harness);
    const result = spawnSync(LUA, [path.join(dir, "harness.lua"), path.join(dir, "chunk.lua")], { encoding: "utf8" });
    const [answer, ids] = result.stdout.trim().split("\n");
    return { answer, ids, stderr: result.stderr };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("the chunk changes nothing when the workspaces of the path are not the ones that were read", { skip: !LUA }, () => {
  const argv = script([154, 153, 152, 151], {}, [154, 153, 151]);
  assert.match(chunkOf(argv), /local expect = \{\[154\] = true, \[153\] = true, \[152\] = false, \[151\] = true\}/);
  assert.deepEqual(runChunk(argv, [154, 153, 151]), { answer: "ok", ids: "151 152 154", stderr: "" }, "as read, 153 -> 154, 151 -> 152, 154 -> 151");
  const appeared = runChunk(argv, [154, 153, 152, 151]);
  assert.equal(appeared.answer, "error: workspaces changed since they were read");
  assert.equal(appeared.ids, "151 152 153 154", "nothing was moved");
  const gone = runChunk(argv, [154, 151]);
  assert.equal(gone.answer, "error: workspaces changed since they were read");
  assert.equal(gone.ids, "151 154");
});

test("hyprctl's clients say where each Window is", () => {
  const clients = JSON.stringify([{ address: "0x1", workspace: { id: 153 } }, { address: "0x2", workspace: { id: -99 } }, { address: 5 }, null, { address: "0x3" }]);
  assert.deepEqual(W.parsePlaces(clients), { "0x1": 153, "0x2": -99 });
  assert.deepEqual(W.parsePlaces("{"), {});
  const f = W.factsOf(JSON.stringify([{ id: 153, name: "153", monitor: "A" }, { id: 151, name: "151", monitor: "A" }]), "[]", "");
  assert.deepEqual(W.presentIds([154, 153, 152, 151], f), [153, 151]);
});

// A look at Hyprland: the workspaces that exist and where each Window is.
function look(ids, places) {
  return W.snapshotOf(JSON.stringify(ids.map((id) => ({ id, name: String(id), monitor: "A" }))),
    JSON.stringify(Object.entries(places).map(([address, id]) => ({ address, workspace: { id } }))));
}

test("a lost answer is told from a second look: the Windows are where the renumbering takes them, or where they were", () => {
  const path = [154, 153, 152];
  const before = look([154, 153, 152], { a: 154, b: 153, c: 152, d: 7 });
  // 154 takes 152, 153 takes 154, 152 takes 153
  assert.equal(W.outcome(path, before, look([154, 153, 152], { a: 152, b: 154, c: 153, d: 7 })), "done");
  assert.equal(W.outcome(path, before, look([154, 153, 152], { a: 154, b: 153, c: 152, d: 7 })), "untouched");
  assert.equal(W.outcome(path, before, look([154, 153, 152], { a: 152, b: 153, c: 152 })), "unknown", "half of it");
  assert.equal(W.outcome(path, before, look([154, 153, 152], { a: 9, b: 153, c: 152 })), "unknown", "somewhere else");
  assert.equal(W.outcome(path, before, look([154, 153, 152], { a: 152, b: 154 })), "done", "a closed Window says nothing");
  assert.equal(W.outcome(path, before, null), "unknown");
});

test("with no Window to say it, the ids that have a workspace do", () => {
  const path = [153, 152, 151];
  // 153 is empty but shown: its workspace exists alone; the renumbering gives it 151
  const before = look([153], {});
  assert.equal(W.outcome(path, before, look([151], {})), "done");
  assert.equal(W.outcome(path, before, look([153], {})), "untouched");
  assert.equal(W.outcome(path, before, look([152], {})), "unknown");
  assert.equal(W.outcome([153, 152], look([153, 152], {}), look([153, 152], {})), "unknown", "a set the renumbering leaves as it is tells nothing");
});
