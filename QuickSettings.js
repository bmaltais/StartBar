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
//   wifi, bluetooth: value true (on) or false (off)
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
      return typeof value === "boolean" ? ["bluetoothctl", "power", onOff] : null;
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
  };
}
