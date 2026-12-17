require("./qmlimport");
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const H = require("../DockHyprland.js");
const Snap = require("../DockSnap.js");
const { windowActions } = require("../DockModel.js");

const ADDR = "0x56538020a4f0";
const scriptOf = (argv) => argv[2];

// Every command the module can produce, for the syntax check.
const all = {
  focusWindow: H.focusWindow(ADDR),
  focusWindowAndWarp: H.focusWindowAndWarp(ADDR),
  closeWindow: H.closeWindow(ADDR),
  peekWindow: H.peekWindow(ADDR),
  peekRestore: H.peekRestore(),
  peekCommit: H.peekCommit(),
  rescueWindows: H.rescueWindows([ADDR, "0xabc"]),
  glassRule: H.glassRule(),
  snapWindow: Snap.snapWindow(ADDR, { x: 0, y: 0, w: 0.5, h: 1 }),
  snapWindowFill: Snap.snapWindow(ADDR, { x: 0, y: 0, w: 0.5, h: 1 }, [{ x: 0.5, y: 0, w: 0.5, h: 1 }]),
  maximizeWindow: Snap.maximizeWindow(ADDR),
  swapTiles: Snap.swapTiles(ADDR, "0xabc"),
  reshapeTiles: Snap.reshapeTiles(ADDR, "H", { x: 0, y: 0, w: 0.5, h: 1 }),
  reshapeTilesThree: Snap.reshapeTiles(ADDR, "HV", { x: 0, y: 0, w: 0.5, h: 1 }),
  openOnOwnWorkspace: H.openOnOwnWorkspace(ADDR, "maximized"),
  openOnOwnWorkspaceFullscreen: H.openOnOwnWorkspace(ADDR, "fullscreen"),
  openOnOwnWorkspaceNormal: H.openOnOwnWorkspace(ADDR, "normal"),
};
for (const id of H.windowActionIds) all["windowAction " + id] = H.windowAction(id, ADDR);

for (const [name, argv] of Object.entries(all)) {
  test(`${name} is a bash -lc argv whose script parses`, () => {
    assert.deepEqual(argv.slice(0, 2), ["bash", "-lc"]);
    assert.equal(argv[3], "bash");
    const result = spawnSync("bash", ["-n"], { input: scriptOf(argv) });
    assert.equal(result.status, 0, result.stderr.toString());
  });
}

test("addresses are normalized and never spliced into a script", () => {
  assert.equal(H.normalizedAddress("56538020a4f0"), ADDR);
  assert.equal(H.normalizedAddress(ADDR), ADDR);
  assert.equal(H.normalizedAddress("0x"), null);
  assert.equal(H.normalizedAddress("x; rm -rf ~"), null);
  assert.equal(H.normalizedAddress(null), null);
  const argv = H.focusWindow("56538020a4f0");
  assert.equal(argv[4], ADDR);
  assert.ok(!scriptOf(argv).includes("56538020a4f0"));
});

test("a bad address produces no command", () => {
  for (const fn of [H.focusWindow, H.focusWindowAndWarp, H.closeWindow, H.peekWindow]) {
    assert.equal(fn("not hex"), null);
  }
  assert.equal(H.windowAction("maximize", "nope"), null);
});

test("focusing keeps the pointer put and raises a floating Window before focus", () => {
  const script = scriptOf(all.focusWindow);
  assert.match(script, /no_warps = true/);
  assert.match(script, /hl\.dsp\.focus\(\{ window = \\"address:\$addr\\" \}\)/);
  assert.match(script, /raise "\$addr"/);
  assert.ok(script.indexOf('raise "$addr"') < script.indexOf("hl.dsp.focus"));
  assert.match(script, /sleep 0\.25; raise "\$addr"/);
  assert.match(script, /no_warps = \$orig/);
});

test("focus-and-warp moves the pointer to the Window instead", () => {
  const script = scriptOf(all.focusWindowAndWarp);
  assert.match(script, /hl\.dsp\.cursor\.move/);
  assert.doesNotMatch(script, /no_warps/);
});

test("every Window-state row has a dispatch aimed by address, and no others exist", () => {
  const ids = new Set();
  for (const window of [
    { fullscreen: 0, floating: false, workspace: "1" },
    { fullscreen: 1, floating: true, pinned: true, workspace: "1" },
    { fullscreen: 2, floating: true, workspace: "special:scratchpad" },
  ]) for (const a of windowActions(window, { move: true })) ids.add(a.id);
  assert.deepEqual([...ids].sort(), [...H.windowActionIds].sort());
  for (const id of ids) {
    const argv = H.windowAction(id, ADDR);
    assert.ok(argv[4].includes(`window = "address:${ADDR}"`), id);
    assert.match(argv[4], /^hl\.dsp\.window\./);
  }
  assert.equal(H.windowAction("rm -rf", ADDR), null);
  assert.equal(H.windowAction("constructor", ADDR), null);
});

test("close dispatches window.close at the address argument", () => {
  assert.match(scriptOf(all.closeWindow), /hl\.dsp\.window\.close/);
});

test("peek scripts share one lock and one state file", () => {
  for (const name of ["peekWindow", "peekRestore", "peekCommit"]) {
    assert.match(scriptOf(all[name]), /startbar-peek-\$\{HYPRLAND_INSTANCE_SIGNATURE:-0\}\.lock/, name);
    assert.match(scriptOf(all[name]), /startbar-peek-\$\{HYPRLAND_INSTANCE_SIGNATURE:-0\}"/, name);
  }
});

test("a first peek saves state, a later one undoes the previous peek first", () => {
  const script = scriptOf(all.peekWindow);
  assert.match(script, /if \[ -f "\$state" \]/);
  assert.ok(script.indexOf("undo\n") < script.indexOf("} > \"$state\""));
});

test("restore puts back state and focus, commit only drops the state", () => {
  const restore = scriptOf(all.peekRestore);
  assert.match(restore, /rm -f "\$state"/);
  assert.match(restore, /focus\(\{ window = \\"address:\$prev\\"/);
  const commit = scriptOf(all.peekCommit);
  assert.match(commit, /flock 9; rm -f /);
  assert.doesNotMatch(commit, /hyprctl/);
});

for (const name of ["focusWindow", "focusWindowAndWarp"]) {
  test(`${name} brings a Window minimized to special:minimized back before focusing it`, () => {
    const script = scriptOf(all[name]);
    assert.match(script, /special:minimized/);
    assert.ok(script.indexOf('restore "$addr"') < script.indexOf("hl.dsp.focus({ window"));
  });
}

test("openOnOwnWorkspace refuses a mode it does not know", () => {
  assert.equal(H.openOnOwnWorkspace(ADDR, "off"), null);
  assert.equal(H.openOnOwnWorkspace(ADDR, "x; rm -rf ~"), null);
  assert.equal(H.openOnOwnWorkspace(ADDR), null);
});

for (const name of ["focusWindow", "focusWindowAndWarp"]) {
  test(`${name} rescues a Window outside every monitor before focusing it`, () => {
    const script = scriptOf(all[name]);
    assert.match(script, /hl\.dsp\.window\.center/);
    assert.ok(script.indexOf('rescue "$addr"') < script.indexOf("hl.dsp.focus({ window"));
  });
}

// Runs the focus script against a stub `hyprctl` that serves the given clients
// and monitors and records each dispatch, and returns the recorded dispatches.
function dispatchesFor(clients, monitors, argv = H.focusWindow(ADDR), env = () => ({}), files = {}) {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "startbar-rescue-"));
  try {
    fs.writeFileSync(path.join(dir, "clients.json"), JSON.stringify(clients));
    fs.writeFileSync(path.join(dir, "monitors.json"), JSON.stringify(monitors));
    fs.writeFileSync(path.join(dir, "hyprctl"),
      '#!/bin/sh\n'
      + `case "$1 $2" in\n`
      + `  "-j clients") cat "${dir}/clients.json" ;;\n`
      + `  "-j monitors") cat "${dir}/monitors.json" ;;\n`
      + `  "dispatch "*) echo "$2" >> "${dir}/dispatches" ;;\n`
      + `esac\n`, { mode: 0o755 });
    for (const [name, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), content);
    }
    spawnSync(argv[0], argv.slice(1), { env: { ...process.env, PATH: dir + ":" + process.env.PATH, ...env(dir) } });
    const file = path.join(dir, "dispatches");
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const monitor = (x, scale = 1) => ({ x, y: 0, width: 1920 * scale, height: 1080 * scale, scale });
const client = (at, over = {}) => ({ address: ADDR, floating: true, at, size: [1100, 700], workspace: { name: "2" }, ...over });
const centers = (dispatches) => dispatches.filter((d) => d.includes("window.center"));

test("a floating Window outside every monitor is centered", () => {
  assert.equal(centers(dispatchesFor([client([362, 125])], [monitor(1920)])).length, 1);
  assert.equal(centers(dispatchesFor([client([-1100, 125])], [monitor(0)])).length, 1);
  // Only a sliver (40 px) left on the monitor.
  assert.equal(centers(dispatchesFor([client([3800, 100])], [monitor(1920)])).length, 1);
});

test("a Window on some monitor is left where it is", () => {
  assert.equal(centers(dispatchesFor([client([2400, 300])], [monitor(1920)])).length, 0);
  // On the second of two monitors.
  assert.equal(centers(dispatchesFor([client([2400, 300])], [monitor(0), monitor(1920)])).length, 0);
  // Half off the edge, with plenty still showing.
  assert.equal(centers(dispatchesFor([client([3300, 300])], [monitor(1920)])).length, 0);
  // A scaled monitor is measured in layout pixels: 3840 px at scale 2 is 1920 wide.
  assert.equal(centers(dispatchesFor([client([2400, 300])], [{ x: 1920, y: 0, width: 3840, height: 2160, scale: 2 }])).length, 0);
});

test("a tiled Window is never moved, and the focus still goes ahead", () => {
  const dispatches = dispatchesFor([client([362, 125], { floating: false })], [monitor(1920)]);
  assert.equal(centers(dispatches).length, 0);
  assert.ok(dispatches.some((d) => d.includes("hl.dsp.focus({ window")));
});

test("opening a Preview rescues each of its Windows that is outside every monitor", () => {
  const other = "0xabc";
  const clients = [client([362, 125]), client([2400, 300], { address: other }), client([100, 100], { address: "0xdef" })];
  const dispatches = dispatchesFor(clients, [monitor(1920)], H.rescueWindows([ADDR, other]));
  // ADDR is lost and is centered; `other` is on screen; 0xdef is lost but not asked for.
  assert.deepEqual(centers(dispatches).map((d) => d.match(/address:(\w+)/)[1]), [ADDR]);
  assert.equal(H.rescueWindows([]), null);
  assert.equal(H.rescueWindows(["nope"]), null);
});

const Script = require("../HyprlandScript.js");

test("argv takes no argument, one or a list", () => {
  assert.deepEqual(Script.argv("echo"), ["bash", "-lc", "echo", "bash"]);
  assert.deepEqual(Script.argv("echo", "a"), ["bash", "-lc", "echo", "bash", "a"]);
  assert.deepEqual(Script.argv("echo", ["a", "b"]), ["bash", "-lc", "echo", "bash", "a", "b"]);
});

test("normalizedAddress takes bare or 0x hex and nothing else", () => {
  for (const [input, want] of [["56538020a4f0", "0x56538020a4f0"], ["0xAB", "0xAB"], ["0x", null], ["", null], ["xyz", null], ["0x12; rm -rf /", null], [null, null], [12, null]]) {
    assert.equal(Script.normalizedAddress(input), want, JSON.stringify(input));
  }
});

test("unsetFullscreen is valid shell for the given window selector", () => {
  const fragment = Script.unsetFullscreen('window = \\"address:$a\\"');
  assert.match(fragment, /action = \\"unset\\", window = \\"address:\$a\\" \}\)/);
  assert.equal(spawnSync("bash", ["-n"], { input: fragment }).status, 0);
});

// --- openOnOwnWorkspace picks a workspace in the window's monitor's Omarchy block ---

// Omarchy's monitors/workspaces file: block, connector, identity. Blocks with
// no monitor plugged in have an empty connector.
const BLOCKS = [
  "0\t\tMicrostep Optix G27C2 0000000000001",
  "1\t\tFALLBACK",
  "15\tDVI-I-1\tHewlett Packard HP 27es 3CM6390DTF",
  "16\tHDMI-A-1\tDell U2720Q ABC123",
  "17\t\tgliff-1",
].join("\n") + "\n";
const monitors = [{ id: 0, name: "DVI-I-1" }, { id: 1, name: "HDMI-A-1" }];
const OTHER = "0x00000000000000b2";
const win = (ws, monitorId, over = {}) => ({
  address: ADDR, floating: false, fullscreen: 0, tags: [], monitor: monitorId, workspace: { id: ws }, ...over,
});
const other = (ws, n = 0) => ({ address: "0x" + (0xb2 + n).toString(16).padStart(16, "0"), floating: false, fullscreen: 0, tags: [], monitor: 0, workspace: { id: ws } });

// Runs the script against a fake hyprctl and an Omarchy state folder holding
// `blocks` (none when null); returns the workspace the Window was sent to, or null.
function movedTo(clients, blocks, mode = "normal") {
  const dispatches = dispatchesFor(clients, monitors, H.openOnOwnWorkspace(ADDR, mode),
    (dir) => ({ XDG_RUNTIME_DIR: dir, XDG_STATE_HOME: dir + "/state", HOME: dir + "/home" }),
    blocks === null ? {} : { "state/omarchy/monitors/workspaces": blocks });
  const move = dispatches.find((d) => d.includes("window.move"));
  const m = move && move.match(/workspace = "(\d+)"/);
  return m ? Number(m[1]) : null;
}

test("a new Window goes to the lowest free workspace of its monitor's block", () => {
  // 153 holds two Windows; 151 and 152 are taken; the lowest free of 151-160 is 154
  assert.equal(movedTo([win(153, 0), other(153), other(151, 1), other(152, 2)], BLOCKS), 154);
  assert.equal(movedTo([win(153, 0), other(153)], BLOCKS), 151);
  // the other monitor's Windows count against their own workspaces only
  assert.equal(movedTo([win(161, 1), other(161), other(162, 1), other(151, 2)], BLOCKS), 163);
});

test("Windows on other blocks' workspaces do not matter, and a gap in the block is used", () => {
  assert.equal(movedTo([win(155, 0), other(155), other(151, 1), other(153, 2), other(1, 3), other(2, 4)], BLOCKS), 152);
});

test("a monitor in block 0 keeps 1-10", () => {
  const blocks = "0\tDVI-I-1\tx\n";
  assert.equal(movedTo([win(3, 0), other(3), other(1, 1)], blocks), 2);
});

test("with no Omarchy file, or none for the monitor, it is the lowest free from 1", () => {
  assert.equal(movedTo([win(153, 0), other(153), other(1, 1)], null), 2);
  assert.equal(movedTo([win(153, 0), other(153), other(1, 1)], "5\tHDMI-A-2\tx\n"), 2);
  assert.equal(movedTo([win(153, 0), other(153), other(1, 1)], "6\t\tDVI-I-1-identity\n"), 2, "an empty connector names no monitor");
});

test("with every id of the block taken it falls back to the lowest free from 1", () => {
  const full = [win(155, 0), other(155)];
  for (let id = 151; id <= 160; id++) if (id !== 155) full.push(other(id, id));
  assert.equal(movedTo(full, BLOCKS), 1);
});

test("a Window alone on its workspace stays put", () => {
  assert.equal(movedTo([win(153, 0)], BLOCKS), null);
});

test("moveWindows moves each Window without following it, the workspace and addresses as arguments", () => {
  const argv = H.moveWindows(153, [ADDR, "56538020a4f1", "bad address"]);
  assert.deepEqual(argv.slice(4), ["153", ADDR, "0x56538020a4f1"]);
  const script = scriptOf(argv);
  assert.match(script, /hl\.dsp\.window\.move\(\{ workspace = \\"\$ws\\", follow = false, window = \\"address:\$a\\" \}\)/);
  assert.ok(!script.includes("153") && !script.includes(ADDR));
  assert.equal(spawnSync("bash", ["-n"], { input: script }).status, 0);
});

test("moveWindows takes a maximized or full screen Window of the target workspace out of that state, then moves", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mv-"));
  const clients = [{ address: "0xmax", workspace: { id: 153 }, fullscreen: 1 }, { address: "0xplain", workspace: { id: 153 }, fullscreen: 0 }, { address: "0xelse", workspace: { id: 151 }, fullscreen: 2 }];
  fs.writeFileSync(path.join(dir, "hyprctl"), `#!/usr/bin/env bash
if [ "$1" = -j ]; then echo '${JSON.stringify(clients)}'; else echo "$2" >> "${dir}/log"; fi
`, { mode: 0o755 });
  const argv = H.moveWindows(153, [ADDR]);
  spawnSync("bash", argv.slice(1), { env: { ...process.env, PATH: dir + ":" + process.env.PATH } });
  const log = fs.readFileSync(path.join(dir, "log"), "utf8");
  fs.rmSync(dir, { recursive: true });
  assert.match(log, /mode = "maximized", action = "unset", window = "address:0xmax"/);
  assert.doesNotMatch(log, /0xplain|0xelse/);
  assert.ok(log.indexOf("unset") < log.indexOf("window.move"), "the state goes first, then the move");
  assert.match(log, /window\.move\(\{ workspace = "153", follow = false, window = "address:0x56538020a4f0" \}\)/);
});

test("moveWindows with no usable workspace or Window produces no command", () => {
  assert.equal(H.moveWindows(153, []), null);
  assert.equal(H.moveWindows(153, ["not hex"]), null);
  for (const bad of [0, -1, 1.5, "153; reboot", undefined]) assert.equal(H.moveWindows(bad, [ADDR]), null);
});
