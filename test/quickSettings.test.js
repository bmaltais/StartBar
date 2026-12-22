// QuickSettings.js: the Status button's glyphs, the flyout's tiles and rows, and the one table of commands.
const test = require("node:test");
const assert = require("node:assert/strict");
const Q = require("../QuickSettings.js");

const G = Q.GLYPH;

test("every glyph is one Nerd Font code point from the Material Design block, with no image assets", () => {
  const all = [].concat(...Object.values(G).map((glyph) => (Array.isArray(glyph) ? glyph : [glyph])));
  assert.ok(all.length >= 30);
  for (const glyph of all) {
    assert.equal(Array.from(glyph).length, 1, "one code point");
    const point = glyph.codePointAt(0);
    assert.ok(point >= 0xf0001 && point <= 0xf1af0, point.toString(16));
  }
});

test("a wired link wins; with no Wi-Fi device and no wire the network is down; Wi-Fi off is its own glyph", () => {
  assert.equal(Q.networkGlyph({ wired: true, wifiPresent: true, wifiOn: true, signalStrength: 0.9 }), G.ethernet);
  assert.equal(Q.networkGlyph({ wired: true }), G.ethernet);
  assert.equal(Q.networkGlyph({}), G.networkDown);
  assert.equal(Q.networkGlyph(undefined), G.networkDown);
  assert.equal(Q.networkGlyph({ wifiPresent: false, wifiOn: true, signalStrength: 1 }), G.networkDown);
  assert.equal(Q.networkGlyph({ wifiPresent: true, wifiOn: false, signalStrength: 1 }), G.wifiOff);
});

test("Wi-Fi bars follow the signal at 25, 50 and 75 %, and on-but-not-joined has its own glyph", () => {
  const wifi = (signal) => Q.networkGlyph({ wifiPresent: true, wifiOn: true, signalStrength: signal });
  assert.equal(wifi(0), G.wifiSignal[0]);
  assert.equal(wifi(0.24), G.wifiSignal[0]);
  assert.equal(wifi(0.25), G.wifiSignal[1]);
  assert.equal(wifi(0.49), G.wifiSignal[1]);
  assert.equal(wifi(0.5), G.wifiSignal[2]);
  assert.equal(wifi(0.74), G.wifiSignal[2]);
  assert.equal(wifi(0.75), G.wifiSignal[3]);
  assert.equal(wifi(1), G.wifiSignal[3]);
  assert.equal(wifi(7), G.wifiSignal[3]);
  for (const none of [-1, undefined, null, NaN, "0.9"]) assert.equal(wifi(none), G.wifiSearching, String(none));
});

test("the speaker glyph: muted or silent is crossed, then low, medium and high at a third and two thirds", () => {
  assert.equal(Q.volumeGlyph(0.8, true), G.volumeOff);
  assert.equal(Q.volumeGlyph(0, false), G.volumeOff);
  assert.equal(Q.volumeGlyph(-0.5, false), G.volumeOff);
  assert.equal(Q.volumeGlyph(NaN, false), G.volumeOff);
  assert.equal(Q.volumeGlyph(undefined, false), G.volumeOff);
  assert.equal(Q.volumeGlyph(0.01, false), G.volumeLow);
  assert.equal(Q.volumeGlyph(0.33, false), G.volumeLow);
  assert.equal(Q.volumeGlyph(1 / 3, false), G.volumeMedium);
  assert.equal(Q.volumeGlyph(0.66, false), G.volumeMedium);
  assert.equal(Q.volumeGlyph(2 / 3, false), G.volumeHigh);
  assert.equal(Q.volumeGlyph(1, false), G.volumeHigh);
  assert.equal(Q.volumeGlyph(1.5, false), G.volumeHigh);
});

test("the battery glyph steps by tenths, the charging set has a bolt, and an unknown level is the outline", () => {
  assert.equal(Q.batteryGlyph(100, false), G.battery[10]);
  assert.equal(Q.batteryGlyph(95, false), G.battery[9]);
  assert.equal(Q.batteryGlyph(84, false), G.battery[8]);
  assert.equal(Q.batteryGlyph(10, false), G.battery[1]);
  assert.equal(Q.batteryGlyph(9, false), G.battery[0]);
  assert.equal(Q.batteryGlyph(0, false), G.battery[0]);
  assert.equal(Q.batteryGlyph(150, false), G.battery[10]);
  assert.equal(Q.batteryGlyph(-3, false), G.battery[0]);
  assert.equal(Q.batteryGlyph(84, true), G.batteryCharging[8]);
  assert.equal(Q.batteryGlyph(100, true), G.batteryCharging[10]);
  assert.equal(Q.batteryGlyph(3, true), G.batteryCharging[0]);
  assert.equal(Q.batteryGlyph(NaN, true), G.batteryUnknown);
  assert.equal(Q.batteryGlyph(undefined, false), G.batteryUnknown);
  // Charging and discharging draw different glyphs at every tenth that has a bolt variant.
  for (let tenths = 1; tenths <= 10; tenths++) assert.notEqual(G.battery[tenths], G.batteryCharging[tenths], String(tenths));
  assert.equal(new Set(G.battery).size, G.battery.length);
});

test("the Status button always shows the volume, the network when there is one, the battery when present", () => {
  const ids = (state) => Q.statusGlyphs(state).map((entry) => entry.id);
  assert.deepEqual(ids({}), ["volume"]);
  assert.deepEqual(ids(undefined), ["volume"]);
  assert.deepEqual(ids({ wifiPresent: true }), ["network", "volume"]);
  assert.deepEqual(ids({ wired: true }), ["network", "volume"]);
  assert.deepEqual(ids({ wifiPresent: true, batteryPresent: true }), ["network", "volume", "battery"]);
  assert.deepEqual(ids({ batteryPresent: true }), ["volume", "battery"]);
});

test("the Status glyphs are the same glyphs the helpers give", () => {
  const state = { wifiPresent: true, wifiOn: true, signalStrength: 0.6, volume: 0.5, muted: false, batteryPresent: true, batteryPercent: 42, charging: true };
  assert.deepEqual(Q.statusGlyphs(state), [
    { id: "network", glyph: G.wifiSignal[2] },
    { id: "volume", glyph: G.volumeMedium },
    { id: "battery", glyph: G.batteryCharging[4] },
  ]);
  assert.equal(Q.statusGlyphs({ volume: 0.9, muted: true })[0].glyph, G.volumeOff);
});

test("tiles show only for what the machine has, in order", () => {
  assert.deepEqual(Q.tiles({ wifiPresent: true, btPresent: true, dnd: 0 }), ["wifi", "bluetooth", "dnd"]);
  assert.deepEqual(Q.tiles({ wifiPresent: true, btPresent: true, dnd: 1 }), ["wifi", "bluetooth", "dnd"]);
  assert.deepEqual(Q.tiles({ wifiPresent: false, btPresent: true, dnd: 0 }), ["bluetooth", "dnd"]);
  assert.deepEqual(Q.tiles({ wifiPresent: true, btPresent: false, dnd: -1 }), ["wifi"]);
  assert.deepEqual(Q.tiles({ dnd: -1 }), []);
  assert.deepEqual(Q.tiles({}), []);
  assert.deepEqual(Q.tiles(undefined), []);
  assert.deepEqual(Q.tiles({ dnd: "1" }), [], "an unread DND is not a tile");
});

test("rows: brightness only with a backlight, volume with a sink, the battery footer with a battery", () => {
  assert.deepEqual(Q.rows({ backlight: 60, volumePresent: true, batteryPresent: true }), ["brightness", "volume", "battery"]);
  assert.deepEqual(Q.rows({ backlight: 0, volumePresent: true }), ["brightness", "volume"], "a backlight at 0 % is still a backlight");
  assert.deepEqual(Q.rows({ backlight: -1, volumePresent: true, batteryPresent: false }), ["volume"]);
  assert.deepEqual(Q.rows({ backlight: -1, batteryPresent: true }), ["battery"]);
  assert.deepEqual(Q.rows({}), []);
  assert.deepEqual(Q.rows(undefined), []);
});

test("percentText rounds, keeps 0..100 and says nothing for an unknown value", () => {
  assert.equal(Q.percentText(84), "84%");
  assert.equal(Q.percentText(84.4), "84%");
  assert.equal(Q.percentText(84.5), "85%");
  assert.equal(Q.percentText(0), "0%");
  assert.equal(Q.percentText(0.5 * 100), "50%");
  assert.equal(Q.percentText(140), "100%");
  assert.equal(Q.percentText(-4), "0%");
  for (const unknown of [NaN, undefined, null, "84", Infinity]) assert.equal(Q.percentText(unknown), "", String(unknown));
});

test("the radios and Do Not Disturb are fixed argvs; a value that is not a boolean runs nothing", () => {
  assert.deepEqual(Q.command("wifi", true), ["omarchy-network-wifi", "on"]);
  assert.deepEqual(Q.command("wifi", false), ["omarchy-network-wifi", "off"]);
  assert.deepEqual(Q.command("bluetooth", true), ["omarchy-bluetooth-power", "on"]);
  assert.deepEqual(Q.command("bluetooth", false), ["omarchy-bluetooth-power", "off"]);
  assert.deepEqual(Q.command("dnd"), ["omarchy-toggle-notification-silencing"]);
  assert.deepEqual(Q.command("dnd", "anything; rm -rf /"), ["omarchy-toggle-notification-silencing"], "a toggle takes no value");
  for (const bad of [undefined, null, 1, 0, "on", "true", {}]) {
    assert.equal(Q.command("wifi", bad), null, String(bad));
    assert.equal(Q.command("bluetooth", bad), null, String(bad));
  }
});

test("Bluetooth goes through Omarchy's own power helper, never bluetoothctl (a soft-blocked radio cannot be powered by it)", () => {
  for (const value of [true, false]) assert.equal(Q.command("bluetooth", value)[0], "omarchy-bluetooth-power");
  assert.deepEqual(Q.command("bluetooth", true), ["omarchy-bluetooth-power", "on"]);
});

test("a slider's percent becomes the value its command takes: brightness as is (never under 1), volume as 0..1", () => {
  const argv = (name, percent) => Q.command(name, Q.sliderValue(name, percent));
  const brightness = (value) => ["brightnessctl", "-c", "backlight", "set", value];
  const volume = (value) => ["wpctl", "set-volume", "-l", "1.0", "@DEFAULT_AUDIO_SINK@", value];
  assert.deepEqual(argv("brightness", 50), brightness("50%"));
  assert.deepEqual(argv("volume", 50), volume("0.50"));
  assert.deepEqual(argv("brightness", 100), brightness("100%"));
  assert.deepEqual(argv("volume", 100), volume("1.00"));
  assert.deepEqual(argv("volume", 0), volume("0.00"));
  for (const low of [0, 0.4, -10]) assert.deepEqual(argv("brightness", low), brightness("1%"), `brightness ${low}`);
  for (let percent = 0; percent <= 100; percent++) {
    assert.ok(Q.sliderValue("brightness", percent) >= 1, `brightness ${percent}`);
    assert.ok(Math.abs(Q.sliderValue("volume", percent) - percent / 100) < 1e-9, `volume ${percent}`);
  }
  for (const bad of [NaN, undefined, null, "50", Infinity]) {
    assert.equal(Q.sliderValue("brightness", bad), null, String(bad));
    assert.equal(Q.sliderValue("volume", bad), null, String(bad));
  }
  for (const name of ["wifi", "mute", "", "constructor", undefined]) assert.equal(Q.sliderValue(name, 50), null, String(name));
});

test("a joined network that reports no strength (0) reads as unknown, not the weakest bar", () => {
  const joined = {};
  assert.equal(Q.wifiSignal(joined, 0, true), 0.5);
  assert.equal(Q.wifiSignal(joined, NaN, true), 0.5);
  assert.equal(Q.wifiSignal(joined, undefined, true), 0.5);
  assert.equal(Q.wifiSignal(joined, 0.3, true), 0.3);
  assert.equal(Q.wifiSignal(joined, 1.4, true), 1);
  assert.equal(Q.wifiSignal(null, -1, true), 0.5, "connected with no network object");
  assert.equal(Q.wifiSignal(null, -1, false), -1, "not joined");
  const bars = (signal) => Q.networkGlyph({ wifiPresent: true, wifiOn: true, signalStrength: signal });
  assert.notEqual(bars(Q.wifiSignal(joined, 0, true)), Q.GLYPH.wifiSignal[0]);
  assert.notEqual(bars(Q.wifiSignal(joined, 0, true)), Q.GLYPH.wifiSearching);
});

test("a press on the Start button while the flyout is open opens Start; one elsewhere only closes the flyout", () => {
  const start = { x: 4, y: 1000, width: 42, height: 42 };
  assert.equal(Q.dismissOpensStart({ x: 10, y: 1010 }, start), true);
  assert.equal(Q.dismissOpensStart({ x: 4, y: 1000 }, start), true);
  assert.equal(Q.dismissOpensStart({ x: 46, y: 1010 }, start), false, "right edge is outside");
  assert.equal(Q.dismissOpensStart({ x: 10, y: 999 }, start), false);
  assert.equal(Q.dismissOpensStart({ x: 800, y: 500 }, start), false);
  assert.equal(Q.dismissOpensStart({ x: 10, y: 1010 }, { x: 4, y: 1000, width: 0, height: 0 }), false, "a hidden Start button");
  assert.equal(Q.dismissOpensStart(undefined, start), false);
  assert.equal(Q.dismissOpensStart({ x: 10, y: 1010 }, undefined), false);
});

test("a press on another flyout's button while one is open names that button, so one click switches flyouts", () => {
  const rects = { start: { x: 4, y: 1000, width: 42, height: 42 }, tray: { x: 1700, y: 1000, width: 30, height: 42 }, status: { x: 1730, y: 1000, width: 60, height: 42 } };
  assert.equal(Q.dismissOpens({ x: 10, y: 1010 }, rects), "start");
  assert.equal(Q.dismissOpens({ x: 1710, y: 1010 }, rects), "tray");
  assert.equal(Q.dismissOpens({ x: 1750, y: 1010 }, rects), "status");
  assert.equal(Q.dismissOpens({ x: 800, y: 500 }, rects), "");
  assert.equal(Q.dismissOpens({ x: 1710, y: 1010 }, { tray: { x: 1700, y: 1000, width: 0, height: 0 } }), "", "a hidden button");
  assert.equal(Q.dismissOpens(undefined, rects), "");
  assert.equal(Q.dismissOpens({ x: 10, y: 1010 }, undefined), "");
});

test("volume: the sink's own, clamped 0..1, two decimals, never above 100 %; mute is a toggle", () => {
  const set = (value) => ["wpctl", "set-volume", "-l", "1.0", "@DEFAULT_AUDIO_SINK@", value];
  assert.deepEqual(Q.command("volume", 0.45), set("0.45"));
  assert.deepEqual(Q.command("volume", 0), set("0.00"));
  assert.deepEqual(Q.command("volume", 1), set("1.00"));
  assert.deepEqual(Q.command("volume", 0.456), set("0.46"));
  assert.deepEqual(Q.command("volume", 3), set("1.00"));
  assert.deepEqual(Q.command("volume", -2), set("0.00"));
  assert.deepEqual(Q.command("mute"), ["wpctl", "set-mute", "@DEFAULT_AUDIO_SINK@", "toggle"]);
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, "0.5", {}]) assert.equal(Q.command("volume", bad), null, String(bad));
});

test("brightness: a whole percent of 1..100, never 0, the backlight class only", () => {
  const set = (value) => ["brightnessctl", "-c", "backlight", "set", value];
  assert.deepEqual(Q.command("brightness", 60), set("60%"));
  assert.deepEqual(Q.command("brightness", 60.4), set("60%"));
  assert.deepEqual(Q.command("brightness", 60.5), set("61%"));
  assert.deepEqual(Q.command("brightness", 1), set("1%"));
  assert.deepEqual(Q.command("brightness", 100), set("100%"));
  assert.deepEqual(Q.command("brightness", 0), set("1%"));
  assert.deepEqual(Q.command("brightness", -50), set("1%"));
  assert.deepEqual(Q.command("brightness", 250), set("100%"));
  for (const bad of [NaN, Infinity, undefined, null, "50"]) assert.equal(Q.command("brightness", bad), null, String(bad));
});

test("an unknown name runs nothing, including names an object would inherit", () => {
  for (const name of ["", "reboot", "shutdown", "Wifi", "constructor", "__proto__", "toString", "hasOwnProperty", undefined, null, 5]) {
    assert.equal(Q.command(name, true), null, String(name));
  }
});

test("every argv is plain strings: no shell is involved and no value is spliced into one", () => {
  const argvs = [
    Q.command("wifi", true), Q.command("bluetooth", false), Q.command("dnd"), Q.command("mute"),
    Q.command("volume", 0.5), Q.command("brightness", 50),
  ];
  for (const argv of argvs) {
    assert.ok(Array.isArray(argv) && argv.length >= 1);
    for (const word of argv) assert.equal(typeof word, "string");
    assert.ok(!/^(bash|sh|env)$/.test(argv[0]), "never through a shell");
  }
});

test("Do Not Disturb reads on, off, or unknown (-1) for anything else, including a failed command's empty output", () => {
  assert.equal(Q.parseDnd("on\n"), 1);
  assert.equal(Q.parseDnd("off"), 0);
  assert.equal(Q.parseDnd(" on "), 1);
  for (const bad of ["", "ON", "error: no such target", null, undefined, 1]) assert.equal(Q.parseDnd(bad), -1, String(bad));
});

test("brightness reads the first backlight's percentage from brightnessctl's machine output, -1 when there is none", () => {
  assert.equal(Q.parseBrightness("intel_backlight,backlight,1200,50%,2400\n"), 50);
  assert.equal(Q.parseBrightness("a,backlight,0,0%,255\nb,backlight,255,100%,255\n"), 0);
  assert.equal(Q.parseBrightness("a,backlight,255,100%,255"), 100);
  assert.equal(Q.parseBrightness("a,backlight,1,250%,255"), 100);
  for (const bad of ["", "\n", "no backlight", "a,backlight,1,x%,255", "a,backlight,1,50,255", null, undefined]) assert.equal(Q.parseBrightness(bad), -1, String(bad));
});

// The QML side (QuickSettingsState.qml, StatusButton.qml, Service.qml's wiring): nothing here can run under Node, so these read the
// source for the rules that keep Quick Settings from touching the machine by any road but the argv table.
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const readQml = (file) => fs.readFileSync(path.join(root, file), "utf8").split("\n").map((line) => line.replace(/\/\/.*$/, "")).join("\n");

test("only QuickSettingsState.qml imports the modules a Quickshell update could remove", () => {
  const modules = /^\s*import\s+Quickshell\.(Networking|Bluetooth|Services\.Pipewire|Services\.UPower)\b/m;
  const importing = fs.readdirSync(root).filter((name) => name.endsWith(".qml") && modules.test(readQml(name)));
  assert.deepEqual(importing, ["QuickSettingsState.qml"]);
  for (const name of ["Networking", "Bluetooth", "Services.Pipewire", "Services.UPower"]) {
    assert.ok(readQml("QuickSettingsState.qml").includes("import Quickshell." + name), name);
  }
});

test("the new QML never writes to the system in process: no volume, mute, enabled or Wi-Fi assignment", () => {
  for (const file of ["QuickSettingsState.qml", "StatusButton.qml", "QuickSettingsView.qml", "QuickTile.qml", "QuickSlider.qml"]) {
    const code = readQml(file);
    assert.deepEqual(code.match(/\.(volume|muted|enabled|wifiEnabled|powered|state)\s*=(?!=)/g) || [], [], file);
    assert.deepEqual(code.match(/\b(Networking|Bluetooth|Pipewire|UPower)\.\w+\s*=(?!=)/g) || [], [], file);
  }
});

test("the state runs only what QuickSettings.command built: execDetached takes that argv and nothing else", () => {
  const code = readQml("QuickSettingsState.qml");
  const calls = code.match(/execDetached\([^)]*\)/g) || [];
  assert.deepEqual(calls, ["execDetached(argv)"]);
  assert.match(code, /const argv = QuickSettings\.command\(name, value\)\s*\n\s*if \(!argv\) return\s*\n\s*Quickshell\.execDetached\(argv\)/);
  // the reads are the only other commands, each one fixed
  const commands = (code.match(/command: \[[^\]]*\]/g) || []).sort();
  assert.deepEqual(commands, [
    'command: ["ls", "/sys/class/backlight"]',
    'command: ["timeout", "-k", "1", "2", "brightnessctl", "-m", "-c", "backlight"]',
    'command: ["timeout", "-k", "1", "2", "omarchy-shell", "notifications", "isDnd"]',
  ]);
});

test("Service.qml loads the state through a Loader that is active only while showQuickSettings is on", () => {
  const code = readQml("Service.qml");
  assert.match(code, /Loader \{\s*\n\s*id: quickSettingsLoader\s*\n\s*active: root\.taskbar\.showQuickSettings\s*\n\s*source: "QuickSettingsState\.qml"/);
  assert.equal((code.match(/QuickSettingsState/g) || []).length, 1);
});

test("the Status button takes a left click only, so a right click reaches the bar's menu", () => {
  const code = readQml("StatusButton.qml");
  assert.match(code, /acceptedButtons: Qt\.LeftButton/);
  assert.equal((code.match(/MouseArea \{/g) || []).length, 1);
});

test("the read commands run under `timeout`, so a hung one cannot stop every later refresh", () => {
  const code = readQml("QuickSettingsState.qml");
  assert.match(code, /command: \["timeout", "-k", "1", "2", "omarchy-shell", "notifications", "isDnd"\]/);
  assert.match(code, /command: \["timeout", "-k", "1", "2", "brightnessctl", "-m", "-c", "backlight"\]/);
  assert.match(code, /signalStrength: QuickSettings\.wifiSignal\(/);
});

test("a hidden Status button is not hovered, so the bar's reveal flag cannot stick", () => {
  assert.match(readQml("StatusButton.qml"), /readonly property bool hovered: hoverHandler\.hovered && button\.visible/);
});

test("the flyout asks for a slider's value through QuickSettings.sliderValue, not a bare division", () => {
  const code = readQml("QuickSettingsView.qml");
  assert.match(code, /QuickSettings\.sliderValue\(name, percent\)/);
  assert.doesNotMatch(code, /percent \/ 100/);
});

test("a click on another button while a flyout is open goes through dismissOpens: Start from both, the tray's ^ from Quick Settings and Status from the tray", () => {
  const code = readQml("Service.qml");
  assert.equal((code.match(/if \(hit === "start"\) startMenu\.send\(\{ type: "buttonClick" \}\)/g) || []).length, 2);
  assert.match(code, /start: panel\.boundsOf\(startButton\), tray: panel\.boundsOf\(trayButton\) \}\)\s*\n\s*if[^\n]*\n\s*else if \(hit === "tray"\) root\.toggleTray\(panel\.screen\.name\)/);
  assert.match(code, /start: panel\.boundsOf\(startButton\), status: panel\.boundsOf\(statusButton\) \}\)\s*\n\s*if[^\n]*\n\s*else if \(hit === "status"\) root\.toggleQuickSettings\(panel\.screen\.name\)/);
});

// --- The flyout's pure logic ---

test("each tile has a label, a glyph that follows its state, and a sub line (the network's name for Wi-Fi)", () => {
  assert.deepEqual(["wifi", "bluetooth", "dnd"].map(Q.tileLabel), ["Wi-Fi", "Bluetooth", "Do not disturb"]);
  assert.equal(Q.tileLabel("nope"), "");
  const on = { wifiPresent: true, wifiOn: true, signalStrength: 0.9, ssid: "Home", btOn: true, dnd: 1 };
  const off = { wifiPresent: true, wifiOn: false, signalStrength: -1, ssid: "", btOn: false, dnd: 0 };
  assert.deepEqual(["wifi", "bluetooth", "dnd"].map((n) => Q.tileOn(n, on)), [true, true, true]);
  assert.deepEqual(["wifi", "bluetooth", "dnd"].map((n) => Q.tileOn(n, off)), [false, false, false]);
  assert.equal(Q.tileOn("dnd", { dnd: -1 }), false);
  assert.equal(Q.tileGlyph("wifi", on), G.wifiSignal[3]);
  assert.equal(Q.tileGlyph("wifi", off), G.wifiOff);
  assert.equal(Q.tileGlyph("bluetooth", on), G.bluetoothOn);
  assert.equal(Q.tileGlyph("bluetooth", off), G.bluetoothOff);
  assert.equal(Q.tileGlyph("dnd", on), G.dndOn);
  assert.equal(Q.tileGlyph("dnd", off), G.dndOff);
  assert.equal(Q.tileSub("wifi", on), "Home");
  assert.equal(Q.tileSub("wifi", off), "Off");
  assert.equal(Q.tileSub("wifi", { wifiOn: true, signalStrength: -1, ssid: "" }), "Not connected");
  assert.equal(Q.tileSub("wifi", { wifiOn: true, signalStrength: 0.5, ssid: "" }), "Connected");
  assert.equal(Q.tileSub("bluetooth", on), "On");
  assert.equal(Q.tileSub("dnd", off), "Off");
});

test("a click on a tile asks for the opposite, and every action is one the argv table accepts", () => {
  assert.deepEqual(Q.tileAction("wifi", { wifiOn: true }), { name: "wifi", value: false });
  assert.deepEqual(Q.tileAction("wifi", { wifiOn: false }), { name: "wifi", value: true });
  assert.deepEqual(Q.tileAction("bluetooth", { btOn: false }), { name: "bluetooth", value: true });
  assert.deepEqual(Q.tileAction("dnd", { dnd: 0 }), { name: "dnd", value: undefined });
  assert.equal(Q.tileAction("other", {}), null);
  for (const name of ["wifi", "bluetooth", "dnd"]) {
    const action = Q.tileAction(name, { wifiOn: true, btOn: true, dnd: 1 });
    assert.ok(Q.command(action.name, action.value), name);
  }
});

test("a slider key moves it by 5 percent and stays in 0..100", () => {
  assert.equal(Q.stepPercent(50, 1), 55);
  assert.equal(Q.stepPercent(50, -1), 45);
  assert.equal(Q.stepPercent(98, 1), 100);
  assert.equal(Q.stepPercent(2, -1), 0);
  assert.equal(Q.stepPercent(NaN, 1), 5);
});

test("a drag sends at most every 100 ms and always on release", () => {
  let st = { last: -Infinity };
  const sends = [];
  for (const [type, now] of [["move", 0], ["move", 30], ["move", 99], ["move", 100], ["move", 150], ["move", 205], ["release", 210]]) {
    const out = Q.dragSend(st, { type, now });
    st = out.state;
    sends.push(out.send);
  }
  assert.deepEqual(sends, [true, false, false, true, false, true, true]);
  assert.equal(Q.dragSend(undefined, { type: "move", now: 5 }).send, true);
});

test("a held key (~25 repeats a second) is throttled like a drag, and the value held back says when to send it", () => {
  let st = { last: -Infinity };
  let sent = 0;
  let held = 0;
  for (let now = 0; now < 1000; now += 40) {
    const out = Q.dragSend(st, { type: "move", now });
    st = out.state;
    if (out.send) sent++;
    else {
      held++;
      assert.ok(out.wait > 0 && out.wait <= Q.SEND_INTERVAL, `wait ${out.wait}`);
    }
  }
  assert.ok(sent <= 1000 / Q.SEND_INTERVAL + 1, `${sent} sends in a second`);
  assert.ok(held > 0);
  assert.equal(Q.dragSend({ last: 0 }, { type: "move", now: 30 }).wait, 70);
  assert.equal(Q.dragSend({ last: 0 }, { type: "move", now: 100 }).wait, 0);
  assert.equal(Q.dragSend({ last: 0 }, { type: "release", now: 30 }).wait, 0);
});

test("keyboard focus: Tab wraps, arrows move through the tile grid then the sliders", () => {
  const order = [
    { id: "wifi", kind: "tile" }, { id: "bluetooth", kind: "tile" }, { id: "dnd", kind: "tile" },
    { id: "brightness", kind: "slider" }, { id: "volume", kind: "slider" },
  ];
  const go = (current, key) => Q.moveFocus(order, current, key, 3);
  assert.equal(go("", "Tab"), "wifi");
  assert.equal(go("nope", "Down"), "wifi");
  assert.equal(go("wifi", "Tab"), "bluetooth");
  assert.equal(go("volume", "Tab"), "wifi");
  assert.equal(go("wifi", "Backtab"), "volume");
  assert.equal(go("wifi", "Right"), "bluetooth");
  assert.equal(go("dnd", "Right"), "dnd");
  assert.equal(go("wifi", "Left"), "wifi");
  assert.equal(go("bluetooth", "Down"), "brightness");
  assert.equal(go("brightness", "Down"), "volume");
  assert.equal(go("volume", "Down"), "volume");
  assert.equal(go("volume", "Up"), "brightness");
  assert.equal(go("brightness", "Up"), "dnd");
  assert.equal(go("wifi", "Up"), "wifi");
  assert.equal(go("brightness", "Left"), "brightness");
  // two rows of tiles
  const wide = [0, 1, 2, 3].map((i) => ({ id: "t" + i, kind: "tile" }));
  assert.equal(Q.moveFocus(wide, "t0", "Down", 3), "t3");
  assert.equal(Q.moveFocus(wide, "t3", "Up", 3), "t0");
  assert.equal(Q.moveFocus(wide, "t1", "Down", 3), "t1");
  assert.equal(Q.moveFocus([], "x", "Tab", 3), "");
});

test("a toggle opens on the asked monitor, closes on the same one, moves to another, and does nothing before the state loads", () => {
  assert.equal(Q.toggleScreen("", "DP-1", true), "DP-1");
  assert.equal(Q.toggleScreen("DP-1", "DP-1", true), "");
  assert.equal(Q.toggleScreen("DP-1", "HDMI-A-1", true), "HDMI-A-1");
  assert.equal(Q.toggleScreen("", "DP-1", false), "");
  assert.equal(Q.toggleScreen("DP-1", "DP-1", false), "");
  assert.equal(Q.toggleScreen("DP-1", "", true), "DP-1");
});

test("the flyout draws the state and asks `run` for changes: it starts no process and imports nothing of Quickshell", () => {
  for (const file of ["QuickSettingsView.qml", "QuickTile.qml", "QuickSlider.qml"]) {
    const code = readQml(file);
    assert.doesNotMatch(code, /execDetached|\bProcess\b|import Quickshell/, file);
    assert.doesNotMatch(code, /\bColor\./, file + " takes its colours from properties");
  }
  const view = readQml("QuickSettingsView.qml");
  const runs = (view.match(/\.run\([^)]*\)/g) || []).sort();
  assert.deepEqual(runs, ['.run("mute")', ".run(action.name, action.value)", ".run(name, value)"].sort());
});

test("Service.qml wires the flyout: IPC, one monitor, the Start menu exclusion, the keyboard, the mask and the Dock hold", () => {
  const code = readQml("Service.qml");
  assert.match(code, /function quickSettings\(\): void \{ root\.toggleQuickSettings\(root\.focusedScreenName\(\)\) \}/);
  assert.match(code, /function closeQuickSettings\(\): void \{ root\.quickSettingsScreen = "" \}/);
  assert.match(code, /QuickSettings\.toggleScreen\(root\.quickSettingsScreen, screenName, root\.quickSettingsReady\)/);
  assert.match(code, /keyboardFocus: \(startMenu\.open \|\| panel\.quickOpen \|\| panel\.trayOpen\) \? WlrKeyboardFocus\.Exclusive/);
  assert.match(code, /Region \{ item: quickSettings \}/);
  assert.match(code, /Region \{ item: quickDismiss \}/);
  assert.match(code, /revealState\.set\("quickSettings", quickSettings\.open\)/);
  assert.match(code, /if \(startMenu\.open\) \{\s*root\.quickSettingsScreen = ""/);
  assert.match(code, /startMenu\.send\(\{ type: "command", action: "close" \}\)/);
  assert.match(code, /colSurface: root\.colPopupBackground[\s\S]*cardRadius: root\.menuRadius[\s\S]*shadowSize: root\.menuShadow/);
});
