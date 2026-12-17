// When a Dock's folded Sections open and close (docs/SPEC.md "Workspace Sections"; design decision 10). No Quickshell
// or QML imports, so the same file loads as a JS import inside the shell and via `require` (test/qmlimport.js) under
// Node. Service.qml (DockRows.qml) keeps the state, arms the timers a result names and draws.
//
// Each Dock has its own state. A transition takes an event and returns `{ state, timers, effects }`: `timers` maps
// "dwell", "spring" and "leave" to "start" (restart it) or "stop"; `effects` are { type: "open", key } (a Section opened by
// hover: take the anchor before the rows change), { type: "close" } (every opened Section folds again) and
// { type: "release" } (the anchor hold ends).
//
// Events:
//   { type: "hover", key, x, y }   the pointer is on the folded Section `key` ("" for anything else)
//   { type: "move", x, y }         the pointer moved over a folded Section
//   { type: "dwell", fits, anchored }  the dwell timer fired; `fits`: the opened Section fits the bar at this icon size;
//                                  `anchored`: the Dock found where the Section starts (anchorRow), so the row can hold it
//   { type: "dragOver", key }     a dragged Item's ghost is over the folded Section `key` ("" for anything else)
//   { type: "spring", fits, anchored }  the spring timer fired: the Section the ghost rested on opens
//   { type: "dock", on }           the pointer is on the Dock or one of its popups, or left them
//   { type: "leave" }              the leave timer fired
//   { type: "active", key }        the Section this monitor shows (its key) is now `key`
//   { type: "sections", keys }     the Sections the Dock has now
//   { type: "settled" }            the rows have finished folding

var DWELL_MS = 450;
var LEAVE_MS = 350;
// A dragged Item resting on a folded Section this long opens it (Spacedock's spring).
var SPRING_MS = 400;
// The pointer must have moved this far since the last dwell, or a stack that slides under a resting pointer opens it.
var MOVE_PX = 3;
// A Section opens and closes over OPEN_MS (its width) and FADE_MS (its opacity).
var OPEN_MS = 220;
var FADE_MS = 180;

function initial() {
  // open: the keys of Sections opened by hover (or kept open after a switch); hold: the Section whose start the row keeps
  // under the pointer; rest: where the pointer last came to rest; dwelled: where the last dwell opened one; over: the
  // folded Section a drag's ghost is on.
  return { open: [], hold: "", hot: "", over: "", rest: null, dwelled: null, onDock: false, active: "" };
}

function far(a, b) {
  return !a || !b || Math.abs(a.x - b.x) >= MOVE_PX || Math.abs(a.y - b.y) >= MOVE_PX;
}

function without(list, key) {
  return list.filter(function (other) { return other !== key; });
}

function next(state, change) {
  return Object.assign({}, state, change);
}

function isOpen(state, key) {
  return state.open.indexOf(key) >= 0;
}

// The key of the row where Section `key` starts in `rows` (DockSectionsFeed.js): its label, or for the shelf, which
// has none, its first row. "" when the Section has no row.
function anchorRow(rows, key) {
  for (var i = 0; i < rows.length; i++) if (rows[i].section === key) return rows[i].key;
  return "";
}

function result(state, timers, effects) {
  return { state: state, timers: timers || {}, effects: effects || [] };
}

function transition(state, event) {
  var s = state;
  switch (event.type) {
  case "hover": {
    var key = event.key || "";
    var timers = key && !isOpen(s, key) ? { dwell: "start" } : { dwell: "stop" };
    return result(next(s, { hot: key, rest: { x: event.x, y: event.y } }), timers);
  }
  case "move": {
    if (!s.hot || !far(s.rest, event)) return result(s);
    return result(next(s, { rest: { x: event.x, y: event.y } }), { dwell: "start" });
  }
  case "dwell": {
    // A pointer that has not moved since the last dwell opened one is a layout change, not a visit. One that has left
    // the Dock, or a Section the monitor shows, opens nothing: a stack destroyed under the pointer never reported leaving.
    if (!s.onDock || !s.hot || s.hot === s.active || isOpen(s, s.hot) || !event.fits || !far(s.rest, s.dwelled)) return result(s);
    // A Section whose start is not known cannot be held: it opens without a hold, never with a stale one.
    return result(next(s, { open: s.open.concat([s.hot]), hold: event.anchored ? s.hot : s.hold, dwelled: s.rest }), {}, [{ type: "open", key: s.hot }]);
  }
  case "dragOver": {
    var over = event.key || "";
    if (over === s.over) return result(s);
    return result(next(s, { over: over }), { spring: over && !isOpen(s, over) && over !== s.active ? "start" : "stop" });
  }
  case "spring": {
    if (!s.over || s.over === s.active || isOpen(s, s.over) || !event.fits) return result(s);
    return result(next(s, { open: s.open.concat([s.over]), hold: event.anchored ? s.over : s.hold }), {}, [{ type: "open", key: s.over }]);
  }
  case "dock":
    if (!!event.on === s.onDock) return result(s);
    // Leaving with nothing open has nothing to fold: no timer.
    // A pointer that comes back is a new visit, even to the pixel where the last Section opened.
    return result(next(s, { onDock: !!event.on, dwelled: event.on ? s.dwelled : null }), event.on || s.open.length === 0 ? { leave: "stop" } : { leave: "start" });
  case "leave":
    if (s.onDock || s.open.length === 0) return result(s);
    return result(next(s, { open: [], hot: "" }), { dwell: "stop" }, [{ type: "close" }]);
  case "active": {
    var key2 = event.key || "";
    if (key2 === s.active) return result(s);
    // The Section that was active stays open while the pointer is on the Dock, so the click does not fold it under the pointer.
    var open = without(s.open, key2);
    if (s.active && s.onDock && !isOpen({ open: open }, s.active)) open = open.concat([s.active]);
    return result(next(s, { active: key2, open: open }));
  }
  case "sections": {
    var alive = {};
    for (var i = 0; i < event.keys.length; i++) alive[event.keys[i]] = true;
    var kept = s.open.filter(function (key3) { return alive[key3]; });
    var gone = s.hold && !alive[s.hold];
    if (kept.length === s.open.length && !gone && (!s.over || alive[s.over])) return result(s);
    return result(next(s, { open: kept, hold: gone ? "" : s.hold, hot: alive[s.hot] ? s.hot : "", over: alive[s.over] ? s.over : "" }), {}, gone ? [{ type: "release" }] : []);
  }
  case "settled":
    if (!s.hold || s.open.length > 0) return result(s);
    return result(next(s, { hold: "" }), {}, [{ type: "release" }]);
  }
  return result(s);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    DWELL_MS: DWELL_MS, LEAVE_MS: LEAVE_MS, SPRING_MS: SPRING_MS, MOVE_PX: MOVE_PX, OPEN_MS: OPEN_MS, FADE_MS: FADE_MS,
    initial: initial, transition: transition, anchorRow: anchorRow,
  };
}
