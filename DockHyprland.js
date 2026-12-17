// How the Dock asks Hyprland for things (docs/hyprland-notes.md has the facts
// about the dispatch API). No Quickshell or QML imports, so the same file
// loads as a JS import inside the shell and via `require` under Node, where
// the tests check the text and run `bash -n` over every script.
//
// Every function returns the argv to run (`["bash", "-lc", script, "bash",
// arg]`), or null when given an address or id it cannot use, and Service.qml only runs it.
// An address is passed as an argument, never spliced into the script.

.import "HiddenWindows.js" as Hidden
.import "HyprlandScript.js" as Script

// Focusing a floating Window doesn't raise it: one under another floating
// Window is focused but stays hidden. So a click raises a floating Window
// after focusing it. A shell function: `raise ADDRESS`. Tiled Windows are
// left alone.
var RAISE = "raise() { hyprctl -j clients | jq -e --arg a \"$1\" '.[] | select(.address == $a and .floating)' >/dev/null "
  + "&& hyprctl dispatch \"hl.dsp.window.alter_zorder({ mode = \\\"top\\\", window = \\\"address:$1\\\" })\" >/dev/null; }; ";

// WORKAROUND, may need revisiting if Omarchy fixes it. A floating Window can be
// left outside every monitor (seen: two Edge web-app Windows at x=362 on a
// monitor that starts at x=1920, probably left on a monitor that was then
// unplugged or switched off), so focusing it from the Dock shows nothing. A shell function:
// `rescue ADDRESS` centers a floating Window that has less than 64x32 px on
// any monitor, and does nothing for any other (docs/hyprland-notes.md "Windows
// outside every monitor"). Positions are in layout pixels, so a monitor is its
// width and height over its scale.
var RESCUE = "rescue() { "
  + "lost=$(jq -n --arg a \"$1\" --argjson c \"$(hyprctl -j clients)\" --argjson m \"$(hyprctl -j monitors)\" '"
  + "first($c[] | select(.address == $a and .floating)) as $w | "
  + "if $w == null then false else "
  + "[$m[] | ((.width / .scale) as $mw | (.height / .scale) as $mh | "
  + "([$w.at[0] + $w.size[0], .x + $mw] | min) - ([$w.at[0], .x] | max) >= 64 and "
  + "([$w.at[1] + $w.size[1], .y + $mh] | min) - ([$w.at[1], .y] | max) >= 32)] | any | not end') || return 0; "
  + "[ \"$lost\" = true ] && hyprctl dispatch \"hl.dsp.window.center({ window = \\\"address:$1\\\" })\" >/dev/null; "
  + "}; ";

// Peek's saved state (the focused Window, each monitor's workspace, the
// fullscreen Windows) and the lock that keeps its scripts from overlapping.
// Both are named for the Hyprland instance, so a second Hyprland session of
// the same user (a nested test session, another login) has its own and never
// restores or locks another's.
var PEEK_LOCK = Hidden.SWEEP + "exec 9>\"${XDG_RUNTIME_DIR:-/tmp}/startbar-peek-${HYPRLAND_INSTANCE_SIGNATURE:-0}.lock\"; flock 9\n";
var PEEK_STATE = "\"${XDG_RUNTIME_DIR:-/tmp}/startbar-peek-${HYPRLAND_INSTANCE_SIGNATURE:-0}\"";

// Put back what an earlier peek changed, from the saved state in $rest: any
// Window that was maximized or full screen, then each monitor's workspace.
var PEEK_UNDO = "undo() {\n"
  + "  echo \"$rest\" | while read -r kind a b; do\n"
  + "    [ \"$kind\" = f ] || continue\n"
  + "    cur=$(hyprctl -j clients | jq -r --arg a \"$a\" '.[] | select(.address == $a) | .fullscreen')\n"
  + "    [ \"$cur\" = 0 ] || continue\n"
  + "    mode=maximized; [ \"$b\" = 2 ] && mode=fullscreen\n"
  + "    hyprctl dispatch \"hl.dsp.window.fullscreen({ mode = \\\"$mode\\\", action = \\\"set\\\", window = \\\"address:$a\\\" })\" >/dev/null\n"
  + "  done\n"
  + "  echo \"$rest\" | while read -r kind name ws; do\n"
  + "    [ \"$kind\" = m ] || continue\n"
  + "    cur=$(hyprctl -j monitors | jq -r --arg n \"$name\" '.[] | select(.name == $n) | .activeWorkspace.id')\n"
  + "    if [ \"$cur\" != \"$ws\" ]; then\n"
  + "      hyprctl dispatch \"hl.dsp.focus({ monitor = \\\"$name\\\" })\" >/dev/null\n"
  + "      hyprctl dispatch \"hl.dsp.focus({ workspace = \\\"$ws\\\" })\" >/dev/null\n"
  + "    fi\n"
  + "  done\n"
  + "}\n";

// alter_zorder raises, then Hyprland moves focus to whatever is under the
// pointer. A click has to raise first and focus after, or the Window underneath
// keeps focus and stays visually in front. The preview then closes and that
// same click can land on the Window underneath, which Hyprland raises on a
// press, so raise once more after that has happened.
var RAISE_SETTLE = "(sleep 0.25; raise \"$addr\"; hyprctl dispatch \"hl.dsp.focus({ window = \\\"address:$addr\\\" })\" >/dev/null) & ";

// A click on a Dock Item: focus the Window and raise it if floating. The
// pointer stays where it is.
function focusWindow(address) {
  var normalized = Script.normalizedAddress(address);
  if (!normalized) return null;
  var script = "addr=\"$1\"; "
    + Script.NO_WARPS
    + RAISE
    + Hidden.RESTORE
    + RESCUE
    + "restore \"$addr\"; "
    + "rescue \"$addr\"; "
    + "raise \"$addr\"; "
    + "hyprctl dispatch \"hl.dsp.focus({ window = \\\"address:$addr\\\" })\"; "
    + Script.WARPS_BACK
    + "; "
    + RAISE_SETTLE;
  return Script.argv(script, normalized);
}

// The Preview opening: rescue each of its Windows (see RESCUE), so a Window
// outside every monitor is on screen to be captured, not a blank thumbnail.
// Null when there is none to rescue.
function rescueWindows(addresses) {
  var list = (addresses || []).map(Script.normalizedAddress).filter(Boolean);
  if (list.length === 0) return null;
  return ["bash", "-lc", RESCUE + "for a in \"$@\"; do rescue \"$a\"; done", "bash"].concat(list);
}

// A click on a hover Preview can also bring the pointer along
// (previewWarpPointer): after focusing, move it to the middle of the Window,
// read from `hyprctl -j clients`, which also covers a Window on another
// workspace or monitor once focus has switched to it.
function focusWindowAndWarp(address) {
  var normalized = Script.normalizedAddress(address);
  if (!normalized) return null;
  var script = "addr=\"$1\"; "
    + RAISE
    + Hidden.RESTORE
    + RESCUE
    + "restore \"$addr\"; "
    + "rescue \"$addr\"; "
    + "raise \"$addr\"; "
    + "hyprctl dispatch \"hl.dsp.focus({ window = \\\"address:$addr\\\" })\" >/dev/null; "
    + "sleep 0.1; "
    + "pos=$(hyprctl -j clients | jq -r --arg a \"$addr\" '.[] | select(.address == $a) | \"\\(.at[0] + (.size[0] / 2) | floor) \\(.at[1] + (.size[1] / 2) | floor)\"'); "
    + "[ -n \"$pos\" ] && hyprctl dispatch \"hl.dsp.cursor.move({ x = ${pos% *}, y = ${pos#* } })\" >/dev/null; "
    + RAISE_SETTLE;
  return Script.argv(script, normalized);
}

// Move Windows to a numbered workspace without following them (a drop of an Item on another Section). `addresses` are
// the Windows' (normalized here); the workspace goes in as an argument, never into the script.
function moveWindows(workspace, addresses) {
  var list = (addresses || []).map(Script.normalizedAddress).filter(function (address) { return address !== null; });
  if (typeof workspace !== "number" || workspace < 1 || workspace % 1 !== 0 || list.length === 0) return null;
  // A Window maximized or full screen on the target workspace is taken out of that state first, as Move to monitor does.
  var script = "ws=\"$1\"; shift; " + Script.unsetFullscreenOn("$ws", "") + "; for a in \"$@\"; do "
    + Script.moveToWorkspace("$ws", "$a") + "; done";
  return Script.argv(script, [String(workspace)].concat(list));
}

function closeWindow(address) {
  var normalized = Script.normalizedAddress(address);
  if (!normalized) return null;
  return Script.argv("hyprctl dispatch \"hl.dsp.window.close({ window = \\\"address:$1\\\" })\"", normalized);
}

// The dispatch behind each Window-state row of the context menu. The ids and
// labels are DockModel.windowActions'; a test checks every id has one here.
var WINDOW_ACTIONS = {
  maximize: function (target) { return "hl.dsp.window.fullscreen({ mode = \"maximized\", " + target + " })"; },
  fullscreen: function (target) { return "hl.dsp.window.fullscreen({ mode = \"fullscreen\", " + target + " })"; },
  float: function (target) { return "hl.dsp.window.float({ action = \"toggle\", " + target + " })"; },
  moveLeft: function (target) { return "hl.dsp.window.move({ direction = \"left\", " + target + " })"; },
  moveRight: function (target) { return "hl.dsp.window.move({ direction = \"right\", " + target + " })"; },
  moveUp: function (target) { return "hl.dsp.window.move({ direction = \"up\", " + target + " })"; },
  moveDown: function (target) { return "hl.dsp.window.move({ direction = \"down\", " + target + " })"; },
  center: function (target) { return "hl.dsp.window.center({ " + target + " })"; },
  pin: function (target) { return "hl.dsp.window.pin({ " + target + " })"; },
  scratchpad: function (target) { return "hl.dsp.window.move({ workspace = \"" + Hidden.SCRATCHPAD + "\", follow = false, " + target + " })"; },
  // "+0" is the workspace now shown on the focused monitor.
  unscratchpad: function (target) { return "hl.dsp.window.move({ workspace = \"+0\", " + target + " })"; },
};

// One dispatch aimed at the Window by address, whether or not it is the
// focused one. The dispatch is passed as an argument, so nothing is escaped.
function windowAction(id, address) {
  var normalized = Script.normalizedAddress(address);
  if (!normalized) return null;
  var make = Object.prototype.hasOwnProperty.call(WINDOW_ACTIONS, id) ? WINDOW_ACTIONS[id] : null;
  if (!make) return null;
  return Script.argv("hyprctl dispatch \"$1\"", make("window = \"address:" + normalized + "\""));
}

// Peek: hovering a Preview thumbnail focuses its Window to show it. The first
// peek saves the original state; later ones undo the previous peek first,
// keeping that saved state.
function peekWindow(address) {
  var normalized = Script.normalizedAddress(address);
  if (!normalized) return null;
  var script = PEEK_LOCK
    + PEEK_UNDO
    + "addr=\"$1\"; state=" + PEEK_STATE + "\n"
    + "# Focusing a Window Show desktop hid would show every hidden Window.\n"
    + "hyprctl -j clients | jq -e --arg a \"$addr\" '.[] | select(.address == $a and (.workspace.name | startswith(\"" + Hidden.SHOWDESKTOP + "\")))' >/dev/null && exit 0\n"
    + Script.NO_WARPS
    + "if [ -f \"$state\" ]; then\n"
    + "  # Moving on from an earlier peek: put its changes back first, keeping the\n"
    + "  # saved original state, so only this window's peek is in effect.\n"
    + "  rest=$(tail -n +2 \"$state\")\n"
    + "  undo\n"
    + "else\n"
    + "  {\n"
    + "    hyprctl -j activewindow | jq -r '.address // \"\"'\n"
    + "    hyprctl -j monitors | jq -r '.[] | \"m \\(.name) \\(.activeWorkspace.id)\"'\n"
    + "    hyprctl -j clients | jq -r '.[] | select(.fullscreen != 0) | \"f \\(.address) \\(.fullscreen)\"'\n"
    + "  } > \"$state\"\n"
    + "fi\n"
    + "hyprctl -j clients | jq -r --arg a \"$addr\" '. as $c | ($c[] | select(.address == $a) | .workspace.id) as $w | $c[] | select(.workspace.id == $w and .fullscreen != 0 and .address != $a) | \"\\(.address) \\(.fullscreen)\"' | while read -r other fs; do\n"
    + "  mode=maximized; [ \"$fs\" = 2 ] && mode=fullscreen\n"
    + "  hyprctl dispatch \"hl.dsp.window.fullscreen({ mode = \\\"$mode\\\", action = \\\"unset\\\", window = \\\"address:$other\\\" })\" >/dev/null\n"
    + "done\n"
    + RAISE
    + "raise \"$addr\"\n"
    + "hyprctl dispatch \"hl.dsp.focus({ window = \\\"address:$addr\\\" })\" >/dev/null\n"
    + Script.WARPS_BACK;
  return Script.argv(script, normalized);
}

// Put everything a peek changed back, then forget the saved state.
function peekRestore() {
  var script = PEEK_LOCK
    + PEEK_UNDO
    + "state=" + PEEK_STATE + "; [ -f \"$state\" ] || exit 0\n"
    + "prev=$(head -n1 \"$state\"); rest=$(tail -n +2 \"$state\"); rm -f \"$state\"\n"
    + Script.NO_WARPS
    + "undo\n"
    + "[ -n \"$prev\" ] && hyprctl dispatch \"hl.dsp.focus({ window = \\\"address:$prev\\\" })\" >/dev/null\n"
    + Script.WARPS_BACK;
  return Script.argv(script);
}

// A click picked the peeked Window: keep how it looks and drop the saved state.
function peekCommit() {
  return Script.argv(PEEK_LOCK.replace("\n", "; ") + "rm -f " + PEEK_STATE);
}

// With newWindowWorkspace on: a Window that opens tiled beside other Windows
// moves to the lowest-numbered workspace with no Window on it, which is shown,
// and is maximized or full screen there as the mode says ("normal" leaves it as it is). A floating, full screen or special-workspace Window
// is left alone (dialogs, popups, Omarchy's minimized Windows), except that a
// Window Omarchy's floating workspace mode floated (tag omarchy-mode-floated)
// counts as tiled, since on such a workspace every Window floats. A Window
// that is already alone only gets the mode. Omarchy gives each monitor a block
// of ten workspaces (block b: 10b+1 to 10b+10, listed with the monitor's
// connector in its monitors/workspaces file), so the workspace is the lowest free
// one in the block of the monitor the Window is on; with no file, no entry for
// the monitor or a full block it is the lowest free from 1. The lock keeps
// Windows opening together (a restored session) from picking the same workspace.
function openOnOwnWorkspace(address, mode) {
  var normalized = Script.normalizedAddress(address);
  if (!normalized || ["normal", "maximized", "fullscreen"].indexOf(mode) < 0) return null;
  var script = [
    "addr=\"$1\"",
    "exec 9>\"${XDG_RUNTIME_DIR:-/tmp}/startbar-newws.lock\"; flock 9",
    "sleep 0.15",
    "clients=$(hyprctl -j clients)",
    "win=$(echo \"$clients\" | jq -c --arg a \"$addr\" 'first(.[] | select(.address == $a)) // empty')",
    "[ -n \"$win\" ] || exit 0",
    "echo \"$win\" | jq -e '(.floating and ((.tags // []) | index(\"omarchy-mode-floated\") | not)) or .fullscreen != 0 or .workspace.id < 1' >/dev/null && exit 0",
    "here=$(echo \"$win\" | jq '.workspace.id')",
    "others=$(echo \"$clients\" | jq --arg a \"$addr\" --argjson w \"$here\" '[.[] | select(.workspace.id == $w and .address != $a)] | length')",
    "if [ \"$others\" -gt 0 ]; then",
    "  used=$(echo \"$clients\" | jq -c --arg a \"$addr\" '[.[] | select(.workspace.id > 0 and .address != $a) | .workspace.id] | unique')",
    "  conn=$(hyprctl -j monitors | jq -r --argjson m \"$(echo \"$win\" | jq '.monitor')\" 'first(.[] | select(.id == $m) | .name) // empty')",
    "  blk=$(awk -F'\\t' -v c=\"$conn\" '$2 != \"\" && $2 == c && $1 ~ /^[0-9]+$/ { print $1; exit }' \"${XDG_STATE_HOME:-$HOME/.local/state}/omarchy/monitors/workspaces\" 2>/dev/null)",
    "  ws=",
    "  [ -z \"$blk\" ] || ws=$(jq -n --argjson u \"$used\" --argjson b \"$blk\" 'first(range($b * 10 + 1; $b * 10 + 11) | select(. as $i | $u | index($i) | not))')",
    "  [ -n \"$ws\" ] || ws=$(jq -n --argjson u \"$used\" 'first(range(1; 1000) | select(. as $i | $u | index($i) | not))')",
    "  hyprctl dispatch \"hl.dsp.window.move({ workspace = \\\"$ws\\\", window = \\\"address:$addr\\\" })\" >/dev/null",
    "fi",
    "mode=" + mode,
    "[ \"$mode\" = normal ] || hyprctl dispatch \"hl.dsp.window.fullscreen({ mode = \\\"$mode\\\", action = \\\"set\\\", window = \\\"address:$addr\\\" })\" >/dev/null",
  ].join("\n");
  return Script.argv(script, normalized);
}

// Omarchy's Glassy look blurs what is behind a see-through surface, but only
// for the layer surfaces its own rules name. This names ours (the Dock and
// Start menu, and the settings window) so a glassy StartBar is blurred the
// same way. It is inert while Hyprland's blur is off. Named, so running it
// again replaces the rule; a `hyprctl reload` drops it, so it is run again then.
function glassRule() {
  return Script.argv("hyprctl eval 'hl.layer_rule({ name = \"startbar-glass\", match = { namespace = \"^omarchy-startbar\" }, "
    + "blur = true, ignore_alpha = 0.3 })' >/dev/null");
}

// Hyprland's input:follow_mouse at runtime: 1 focuses a Window when the
// pointer enters it, 0 needs a click. float_switch_override_focus 2 makes that
// hold between two floating Windows too (Omarchy's windowed mode); its default,
// 1, only switches focus between a floating and a tiled Window. It is not persistent, so it is run again
// after a config reload (see Service.qml).
function followMouse(on) {
  return Script.argv("hyprctl eval 'hl.config({ input = { follow_mouse = " + (on ? 1 : 0)
    + ", float_switch_override_focus = " + (on ? 2 : 1) + " } })' >/dev/null");
}

// A Window that just took focus (Hyprland's activewindowv2 event): raise it if
// it floats, so hover focus (focusFollowsMouse) also brings it to the front.
function raiseWindow(address) {
  var normalized = Script.normalizedAddress(address);
  if (!normalized) return null;
  return Script.argv(RAISE + "raise \"$1\"", normalized);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    normalizedAddress: Script.normalizedAddress,
    focusWindow: focusWindow,
    rescueWindows: rescueWindows,
    focusWindowAndWarp: focusWindowAndWarp,
    closeWindow: closeWindow,
    moveWindows: moveWindows,
    windowAction: windowAction,
    windowActionIds: Object.keys(WINDOW_ACTIONS),
    peekWindow: peekWindow,
    peekRestore: peekRestore,
    peekCommit: peekCommit,
    openOnOwnWorkspace: openOnOwnWorkspace,
    glassRule: glassRule,
    followMouse: followMouse,
    raiseWindow: raiseWindow,
  };
}
