// Pure Quick Settings logic (docs/SPEC.md "The bar", "Quick Settings"; vocabulary
// in CONTEXT.md; the decision in docs/adr/0005-the-taskbar-shows-quick-settings.md).
// Which glyphs the Status button draws, which tiles and rows the flyout shows
// for what the machine has, and the one table of commands every change runs.
// No Quickshell or QML imports, so the exact same file loads as a JS import
// inside the shell and via `require` under Node for the test suite.
//
// The state is what the shell reads in process (the Quick Settings state's
// properties, QuickSettingsState.qml): a value that is absent is false, -1 or
// missing, never a guess. Every write is an argv from `command`, run with no
// shell, so a value can never be spliced into a command line.

// Nerd Font code points (Material Design block), drawn in the shell's monospace
// font as Omarchy's own bar does. No image assets.
var GLYPH = {
  wifiOff: "\u{F05AA}",
  wifiSearching: "\u{F092F}",
  wifiSignal: ["\u{F091F}", "\u{F0922}", "\u{F0925}", "\u{F0928}"],
  ethernet: "\u{F0200}",
  networkDown: "\u{F0321}",
  volumeOff: "\u{F0581}",
  volumeLow: "\u{F057F}",
  volumeMedium: "\u{F0580}",
  volumeHigh: "\u{F057E}",
  bluetoothOn: "\u{F00AF}",
  bluetoothOff: "\u{F00B2}",
  dndOff: "\u{F009A}",
  dndOn: "\u{F009B}",
  brightness: "\u{F00DF}",
  batteryUnknown: "\u{F008E}",
  batteryAlert: "\u{F0083}",
  // Index = tenths of a full battery, 0 (under 10 %) to 10 (full).
  battery: ["\u{F0083}", "\u{F007A}", "\u{F007B}", "\u{F007C}", "\u{F007D}", "\u{F007E}", "\u{F007F}", "\u{F0080}", "\u{F0081}", "\u{F0082}", "\u{F0079}"],
  batteryCharging: ["\u{F089C}", "\u{F089C}", "\u{F0086}", "\u{F0087}", "\u{F0088}", "\u{F089D}", "\u{F0089}", "\u{F089E}", "\u{F008A}", "\u{F008B}", "\u{F0085}"],
};

// A bar of Wi-Fi from the signal's strength (0..1) when the Wi-Fi is on and
// joined to a network (`signalStrength` below 0 or missing: on, not joined).
var SIGNAL_STEPS = [0.25, 0.5, 0.75];
// The volume glyph's steps (0..1): under a third, under two thirds, then loud.
var VOLUME_STEPS = [1 / 3, 2 / 3];

function number(value) {
  return typeof value === "number" && isFinite(value) ? value : NaN;
}

function clamp(value, low, high) {
  return Math.max(low, Math.min(value, high));
}

// The network glyph. net: { wired, wifiPresent, wifiOn, signalStrength }. A wired link
// wins; with no Wi-Fi device and no wire the network is down.
function networkGlyph(net) {
  var n = net || {};
  if (n.wired) return GLYPH.ethernet;
  if (!n.wifiPresent) return GLYPH.networkDown;
  if (!n.wifiOn) return GLYPH.wifiOff;
  var signal = number(n.signalStrength);
  if (isNaN(signal) || signal < 0) return GLYPH.wifiSearching;
  var step = 0;
  while (step < SIGNAL_STEPS.length && signal >= SIGNAL_STEPS[step]) step++;
  return GLYPH.wifiSignal[step];
}

// The speaker glyph for a volume of 0..1: muted or silent is the crossed
// speaker. An unknown volume reads as silent.
function volumeGlyph(volume, muted) {
  var v = number(volume);
  if (muted || isNaN(v) || v <= 0) return GLYPH.volumeOff;
  if (v < VOLUME_STEPS[0]) return GLYPH.volumeLow;
  if (v < VOLUME_STEPS[1]) return GLYPH.volumeMedium;
  return GLYPH.volumeHigh;
}

// The battery glyph for `percent` (0..100) in tenths, with the charging bolt
// while charging. An unknown percent is the outline.
function batteryGlyph(percent, charging) {
  var p = number(percent);
  if (isNaN(p)) return GLYPH.batteryUnknown;
  var tenths = clamp(Math.floor(p / 10), 0, 10);
  return (charging ? GLYPH.batteryCharging : GLYPH.battery)[tenths];
}

// What the Status button draws, in order: { id, glyph } for the network (when
// there is a Wi-Fi device or a wire), the volume (always, so the button is never
// empty) and the battery (only with one). state: the Quick Settings state.
function statusGlyphs(state) {
  var s = state || {};
  var out = [];
  if (s.wifiPresent || s.wired) out.push({ id: "network", glyph: networkGlyph(s) });
  out.push({ id: "volume", glyph: volumeGlyph(s.volume, s.muted) });
  if (s.batteryPresent) out.push({ id: "battery", glyph: batteryGlyph(s.batteryPercent, s.charging) });
  return out;
}

// The flyout's tiles, in order, for what the machine has. caps: { wifiPresent,
// btPresent, dnd } (`dnd` is -1 while Do Not Disturb cannot be read).
function tiles(caps) {
  var c = caps || {};
  var out = [];
  if (c.wifiPresent) out.push("wifi");
  if (c.btPresent) out.push("bluetooth");
  if (typeof c.dnd === "number" && c.dnd >= 0) out.push("dnd");
  return out;
}

// The flyout's rows under the tiles, in order: brightness (a backlight, so
// `backlight` is its percentage and -1 means none), volume, and the battery
// footer. caps: { backlight, volumePresent, batteryPresent }.
function rows(caps) {
  var c = caps || {};
  var out = [];
  if (typeof c.backlight === "number" && c.backlight >= 0) out.push("brightness");
  if (c.volumePresent) out.push("volume");
  if (c.batteryPresent) out.push("battery");
  return out;
}

// A percentage (0..100) as text: rounded and kept in range, "" when unknown.
// A volume of 0..1 is passed as `volume * 100`.
function percentText(percent) {
  var p = number(percent);
  return isNaN(p) ? "" : Math.round(clamp(p, 0, 100)) + "%";
}

// Do Not Disturb from `omarchy-shell notifications isDnd` ("on" or "off"):
// 1, 0, or -1 when the output is anything else (the command failed).
function parseDnd(text) {
  var t = String(text === undefined || text === null ? "" : text).trim();
  if (t === "on") return 1;
  if (t === "off") return 0;
  return -1;
}

// The backlight's percentage from `brightnessctl -m -c backlight` (one line per
// device: "name,class,current,NN%,max"), the first device's; -1 when there is
// none or the line does not read.
function parseBrightness(text) {
  var line = String(text === undefined || text === null ? "" : text).split("\n")[0];
  var field = line.split(",")[3];
  var match = field === undefined ? null : /^\s*(\d{1,3})%\s*$/.exec(field);
  return match ? clamp(parseInt(match[1], 10), 0, 100) : -1;
}

// The one table of writes. Returns the argv to run for `name`, or null for a
// name that is not here or a value that does not fit it (nothing is run then).
//   wifi, bluetooth: value true (on) or false (off). Bluetooth goes through Omarchy's omarchy-bluetooth-power, which moves the
//                    rfkill soft block (remembered across reboots); `bluetoothctl power on` fails while that block is set.
//   dnd, mute:       no value, a toggle
//   volume:          0..1 (clamped), at most 100 % even where the sink allows more
//   brightness:      1..100 (rounded and clamped; never 0, which would black the screen)
function command(name, value) {
  var onOff = value === true ? "on" : "off";
  var level;
  switch (name) {
    case "wifi":
      return typeof value === "boolean" ? ["omarchy-network-wifi", onOff] : null;
    case "bluetooth":
      return typeof value === "boolean" ? ["omarchy-bluetooth-power", onOff] : null;
    case "dnd":
      return ["omarchy-toggle-notification-silencing"];
    case "mute":
      return ["wpctl", "set-mute", "@DEFAULT_AUDIO_SINK@", "toggle"];
    case "volume":
      level = number(value);
      if (isNaN(level)) return null;
      return ["wpctl", "set-volume", "-l", "1.0", "@DEFAULT_AUDIO_SINK@", clamp(level, 0, 1).toFixed(2)];
    case "brightness":
      level = number(value);
      if (isNaN(level)) return null;
      return ["brightnessctl", "-c", "backlight", "set", Math.round(clamp(level, 1, 100)) + "%"];
    default:
      return null;
  }
}

// --- The flyout's tiles, sliders and keys ---

var TILE_LABEL = { wifi: "Wi-Fi", bluetooth: "Bluetooth", dnd: "Do not disturb" };
var SEND_INTERVAL = 100; // ms between the changes a slider sends while it is dragged
var SLIDER_STEP = 5;     // percent a Left or Right key moves a slider

// A slider's percent (0..100, what QuickSlider emits) as the value `command` takes for `name`: the volume's is 0..1, the
// brightness's is the percent itself and never under 1 (0 would black the screen). null for a name with no slider or a percent
// that is not a number, so nothing runs.
function sliderValue(name, percent) {
  var p = number(percent);
  if (isNaN(p)) return null;
  if (name === "volume") return clamp(p, 0, 100) / 100;
  if (name === "brightness") return clamp(p, 1, 100);
  return null;
}

// The Wi-Fi's signal (0..1; -1 when not joined) from the joined network's reported strength (`joined`: the network, or null) and
// whether the device says it is connected. A network that reads 0 or has no number is unknown, not "the weakest bar": it, and a
// device that is connected with no network object (a hidden SSID, an OWE transition), read as half strength.
function wifiSignal(joined, strength, deviceConnected) {
  var s = number(strength);
  if (joined) return isNaN(s) || s <= 0 ? 0.5 : clamp(s, 0, 1);
  return deviceConnected ? 0.5 : -1;
}

// Whether a press at `point` ({ x, y }, in the panel's coordinates) while the flyout is open lands on the Start button (`rect`:
// { x, y, width, height }, width 0 when it is hidden), so that one click closes the flyout and opens the Start menu.
function dismissOpensStart(point, rect) {
  var p = point || {};
  var r = rect || {};
  if (!(r.width > 0) || !(r.height > 0) || !isFinite(p.x) || !isFinite(p.y)) return false;
  return p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height;
}

// The button a press lands on while a flyout is open, so one click switches flyouts: `rects` maps a name to the button's { x, y, width,
// height } (width 0 when hidden); the answer is that name, or "" when the press is on none of them.
function dismissOpens(point, rects) {
  var all = rects || {};
  for (var name in all) {
    if (dismissOpensStart(point, all[name])) return name;
  }
  return "";
}

function tileLabel(name) {
  return TILE_LABEL[name] || "";
}

// Whether the tile's setting is on. state: the Quick Settings state.
function tileOn(name, state) {
  var s = state || {};
  if (name === "wifi") return !!s.wifiPresent && !!s.wifiOn;
  if (name === "bluetooth") return !!s.btOn;
  if (name === "dnd") return s.dnd === 1;
  return false;
}

// The tile's glyph. The Wi-Fi tile shows the Wi-Fi's own state, not the wire's.
function tileGlyph(name, state) {
  var s = state || {};
  if (name === "wifi") return networkGlyph({ wifiPresent: true, wifiOn: s.wifiOn, signalStrength: s.signalStrength });
  if (name === "bluetooth") return s.btOn ? GLYPH.bluetoothOn : GLYPH.bluetoothOff;
  if (name === "dnd") return s.dnd === 1 ? GLYPH.dndOn : GLYPH.dndOff;
  return "";
}

// The line under the tile's name: the network's name for Wi-Fi, else On or Off.
function tileSub(name, state) {
  var s = state || {};
  if (name === "wifi") {
    if (!s.wifiOn) return "Off";
    var ssid = typeof s.ssid === "string" ? s.ssid : "";
    return ssid !== "" ? ssid : (number(s.signalStrength) >= 0 ? "Connected" : "Not connected");
  }
  return tileOn(name, state) ? "On" : "Off";
}

// What a click on a tile asks `run` for: { name, value }, the opposite of now.
function tileAction(name, state) {
  var s = state || {};
  if (name === "wifi") return { name: "wifi", value: !s.wifiOn };
  if (name === "bluetooth") return { name: "bluetooth", value: !s.btOn };
  if (name === "dnd") return { name: "dnd", value: undefined };
  return null;
}

// A slider's value after a key: `direction` -1 or 1, SLIDER_STEP percent, kept in 0..100.
function stepPercent(percent, direction) {
  var p = number(percent);
  return clamp((isNaN(p) ? 0 : p) + (direction < 0 ? -SLIDER_STEP : SLIDER_STEP), 0, 100);
}

// Dragging a slider sends a change at most every SEND_INTERVAL ms and always on release.
// st: { last } (-Infinity at the start of a drag); ev: { type: "move" | "release", now }.
// Returns { state, send, wait }: whether to send the slider's value now and, when not, the ms after which the value held
// back is to be sent if nothing newer replaces it (a key's autorepeat sends at this rate too, not once per repeat).
function dragSend(st, ev) {
  var last = st && typeof st.last === "number" ? st.last : -Infinity;
  var send = ev.type === "release" || ev.now - last >= SEND_INTERVAL;
  return { state: { last: send ? ev.now : last }, send: send, wait: send ? 0 : Math.max(0, SEND_INTERVAL - (ev.now - last)) };
}

// Keyboard focus in the flyout. order: [{ id, kind }] top to bottom (the tiles, then the
// sliders), kind "tile" or "slider"; columns: the tile grid's. key: Tab, Backtab, Up, Down,
// Left, Right. Returns the id that has focus after the key (Left and Right on a slider are
// the slider's own, ±SLIDER_STEP). With nothing focused yet any of these keys lands on the first.
function moveFocus(order, current, key, columns) {
  var list = order || [];
  if (list.length === 0) return "";
  var at = -1;
  for (var i = 0; i < list.length; i++) if (list[i].id === current) at = i;
  if (at < 0) return list[0].id;
  var tilesEnd = 0;
  while (tilesEnd < list.length && list[tilesEnd].kind === "tile") tilesEnd++;
  var cols = Math.max(1, columns || 1);
  var to = at;
  if (key === "Tab") to = (at + 1) % list.length;
  else if (key === "Backtab") to = (at + list.length - 1) % list.length;
  else if (list[at].kind === "tile") {
    if (key === "Right") to = Math.min(at + 1, tilesEnd - 1);
    else if (key === "Left") to = Math.max(at - 1, 0);
    else if (key === "Down") to = at + cols < tilesEnd ? at + cols : (tilesEnd < list.length ? tilesEnd : at);
    else if (key === "Up") to = at - cols >= 0 ? at - cols : at;
  } else {
    if (key === "Down") to = Math.min(at + 1, list.length - 1);
    else if (key === "Up") to = at - 1 >= tilesEnd ? at - 1 : (tilesEnd > 0 ? tilesEnd - 1 : at);
  }
  return list[to].id;
}

// Which monitor's Quick Settings is open after a toggle on `requested` (a click on its Status
// button, or the IPC call on the focused monitor): "" closes, another name moves it. Nothing
// opens while the state it reads is not loaded.
function toggleScreen(current, requested, ready) {
  if (!ready) return "";
  if (!requested) return current || "";
  return current === requested ? "" : requested;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    GLYPH: GLYPH,
    networkGlyph: networkGlyph,
    volumeGlyph: volumeGlyph,
    batteryGlyph: batteryGlyph,
    statusGlyphs: statusGlyphs,
    tiles: tiles,
    rows: rows,
    percentText: percentText,
    parseDnd: parseDnd,
    parseBrightness: parseBrightness,
    command: command,
    sliderValue: sliderValue,
    wifiSignal: wifiSignal,
    dismissOpensStart: dismissOpensStart,
    dismissOpens: dismissOpens,
    tileLabel: tileLabel,
    tileOn: tileOn,
    tileGlyph: tileGlyph,
    tileSub: tileSub,
    tileAction: tileAction,
    stepPercent: stepPercent,
    dragSend: dragSend,
    moveFocus: moveFocus,
    toggleScreen: toggleScreen,
    SEND_INTERVAL: SEND_INTERVAL,
    SLIDER_STEP: SLIDER_STEP,
  };
}
