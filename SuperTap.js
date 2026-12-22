// The Super tap (docs/keyboard.md "Open Start on a Super tap", ADR 0004): with `startOnSuperTap` on, a bare
// tap of Super toggles the Start menu. The deciding is done by SuperTap.lua inside Hyprland; this file only
// says when that file should be loaded or taken down, from the setting and `hyprctl -j binds`, and builds the
// `hyprctl eval` chunks that do it. No Quickshell or QML imports, so the file loads under Node for the test
// suite.
//
//   SETTING, KEYS                 the setting, and the two Super keys it listens on
//   reconcile(enabled, binds)     { start: [keys to listen on], stop, taken } given `hyprctl -j binds`
//   luaStart(file, keys)          the chunk that loads SuperTap.lua at `file` and starts it on those keys
//   luaStop(file)                 the chunk that takes it down
//   luaFor(plan, file)            the chunk for a `reconcile` plan, "" when there is nothing to do
//   settingsField()               the settings window's row

.import "CommandKeys.js" as CommandKeys

var SETTING = "startOnSuperTap";
var KEYS = ["Super_L", "Super_R"];
var LABEL = "Start menu on Super tap";
var COMMAND = "omarchy-shell " + CommandKeys.IPC_TARGET + " startMenu";

function description() { return CommandKeys.DESCRIPTION_PREFIX + LABEL; }

function sameName(bind, key) { return String(bind.key).toLowerCase() === key.toLowerCase(); }

// What to do given the setting (`enabled`) and Hyprland's `binds` (parsed `hyprctl -j binds`), read afresh
// each time like CommandKeys.reconcile, so a reload (which drops the Lua state and our binds with it), a
// restart of the shell or a changed setting all come out right. A bind of someone else on a Super key, with
// any modifier, is never touched: that key is left to it, and `taken` says who holds it, for the settings
// row ("" when none does). `start` is the keys to listen on, empty when nothing is to change; `stop` is
// true when what is running must come down.
function reconcile(enabled, binds) {
  var all = Array.isArray(binds) ? binds.filter(function (b) { return b && b.submap === ""; }) : [];
  var ours = all.filter(function (b) { return b.description === description(); });
  var running = ours.map(function (b) { return String(b.key).toLowerCase(); });
  var held = [];
  var free = [];
  KEYS.forEach(function (key) {
    var holder = all.filter(function (b) { return !CommandKeys.isOurs(b) && sameName(b, key); })[0];
    if (holder) held.push(CommandKeys.owner(holder) + " (" + key + ")");
    else free.push(key);
  });
  if (!enabled) return { start: [], stop: ours.length > 0, taken: "" };
  var same = free.length === running.length && free.every(function (key) { return running.indexOf(key.toLowerCase()) !== -1; });
  return { start: same ? [] : free, stop: free.length === 0 && ours.length > 0, taken: held.join(", ") };
}

function luaStart(file, keys) {
  return "local tap = dofile(" + CommandKeys.lua(file) + "); tap.start({" + keys.map(CommandKeys.lua).join(", ") + "}, "
    + CommandKeys.lua(COMMAND) + ", " + CommandKeys.lua(description()) + ")";
}

function luaStop(file) {
  return "dofile(" + CommandKeys.lua(file) + ").stop()";
}

// The chunk for a plan from `reconcile`; "" when there is nothing to do.
function luaFor(plan, file) {
  if (plan.start.length > 0) return luaStart(file, plan.start);
  return plan.stop ? luaStop(file) : "";
}

function settingsField() {
  return {
    key: SETTING, label: "Open Start on a Super tap", type: "bool",
    hint: "A bare tap of Super opens the Start menu, as in Windows. Super with another key, a mouse drag or the wheel does not",
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    SETTING: SETTING, KEYS: KEYS, COMMAND: COMMAND, description: description, reconcile: reconcile,
    luaStart: luaStart, luaStop: luaStop, luaFor: luaFor, settingsField: settingsField,
  };
}
