// Dragging a Section's label to reorder workspaces (docs/SPEC.md "Workspace Sections"; design decision 14): which rows
// are lifted with the label, where the others step aside to, and what a drop asks for. No Quickshell or QML imports,
// so the same file loads as a JS import inside the shell and via `require` (test/qmlimport.js) under Node.
// DockWorkspaceOrder.js turns the drop into a path and does the renumbering; Service.qml draws what `shiftOf` says.
//
// Everything is along the bar and in the row's own coordinates, the offsets of DockGeometry.slotOffsets. The Section is
// lifted whole (its label and every row up to the next Section's label); the Sections of the same Omarchy block that
// this Dock shows are the only places it can land, so the Sections it passes step aside by its own length and the
// others never move.
//
//   plan = begin({ rows, sections, offsets, spacing, key, grab })    null when this label cannot be dragged
//   lift = move(plan, { raw, outside })                              on every pointer move
//   drop(plan, lift)                                                  { kind: "none" } or { kind: "reorder", path }

.import "DockWorkspaceOrder.js" as Order

// How far the pointer has to go before a press is a drag, in pixels.
var THRESHOLD = 6;

// The numbered workspace Sections the rows draw, in order: { key, id, first, last (their row slots), start, end }.
function spans(rows, sections, offsets) {
  var byKey = {};
  for (var s = 0; s < sections.length; s++) byKey[sections[s].key] = sections[s];
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var section = byKey[rows[i].section];
    if (!section || section.kind !== "workspace" || !(section.id > 0) || !offsets[i]) continue;
    var end = offsets[i].start + offsets[i].length;
    var tail = out.length > 0 ? out[out.length - 1] : null;
    if (tail && tail.key === section.key) {
      tail.last = i;
      tail.end = end;
    } else {
      out.push({ key: section.key, id: section.id, first: i, last: i, start: offsets[i].start, end: end });
    }
  }
  return out;
}

// The lift of Section `key`: null when it is not a numbered workspace's, or when it has no other Section of its block
// on this Dock to change places with. `grab` is where the pointer took the row, along the bar from the row's start.
// `spacing` is the gap between rows.
function begin(input) {
  var all = spans(input.rows, input.sections, input.offsets);
  var dragged = null;
  for (var i = 0; i < all.length; i++) if (all[i].key === input.key) dragged = all[i];
  if (!dragged) return null;
  var peers = all.filter(function (span) { return Order.blockIndex(span.id) === Order.blockIndex(dragged.id); });
  if (peers.length < 2) return null;
  var from = peers.indexOf(dragged);
  return {
    key: dragged.key, first: dragged.first, last: dragged.last, start: dragged.start, end: dragged.end,
    spacing: input.spacing || 0, grab: input.grab || 0, from: from, peers: peers,
    ids: peers.map(function (span) { return span.id; }),
  };
}

// The lift when the pointer has taken the row `raw` pixels from where it was pressed, and `outside` says it has left
// the row across the bar. `delta` is how far the lifted rows are drawn (they stop at the first and last Section);
// `to` the place among the peers a drop would give it (the Sections whose middle its leading edge has passed are gone by); `valid` false while the pointer is off the peers (over the
// shelf, past the last of them, or away from the bar), when nothing steps aside and a drop cancels. The rows in
// `passLo..passHi` step aside by `passBy`.
function move(plan, input) {
  var length = plan.end - plan.start;
  var reachLo = plan.peers[0].start;
  var reachHi = plan.peers[plan.peers.length - 1].end;
  var raw = input.raw;
  var delta = Math.max(reachLo - plan.start, Math.min(raw, reachHi - plan.end));
  var pointer = plan.start + raw + plan.grab;
  var valid = !input.outside && pointer >= reachLo && pointer <= reachHi;
  // The edge the lifted Section leads with passes a Section's middle: it has gone by (a wider Section than the one it
  // takes the place of could never reach the end by its centre).
  var to = plan.from;
  if (valid) {
    var lead = plan.start + delta;
    var tail = plan.end + delta;
    for (var i = 0; i < plan.peers.length; i++) {
      var middle = (plan.peers[i].start + plan.peers[i].end) / 2;
      if (i > plan.from && middle < tail) to++;
      else if (i < plan.from && middle > lead) to--;
    }
  }
  var lift = {
    key: plan.key, first: plan.first, last: plan.last, delta: delta, valid: valid, from: plan.from, to: to,
    passLo: 1, passHi: 0, passBy: 0, landing: 0,
  };
  var pitch = length + plan.spacing;
  if (to > plan.from) {
    lift.passLo = plan.last + 1;
    lift.passHi = plan.peers[to].last;
    lift.passBy = -pitch;
    lift.landing = plan.peers[to].end - plan.end;
  } else if (to < plan.from) {
    lift.passLo = plan.peers[to].first;
    lift.passHi = plan.first - 1;
    lift.passBy = pitch;
    lift.landing = plan.peers[to].start - plan.start;
  }
  return lift;
}

// How far the row in slot `slot` is drawn from where it stands, while the label is dragged.
function shiftOf(lift, slot) {
  if (!lift) return 0;
  if (slot >= lift.first && slot <= lift.last) return lift.delta;
  if (slot >= lift.passLo && slot <= lift.passHi) return lift.passBy;
  return 0;
}

// Whether slot `slot` is one of the lifted rows.
function isLifted(lift, slot) {
  return !!lift && slot >= lift.first && slot <= lift.last;
}

// What releasing the label does: a cancel unless the pointer is on a valid place and it is not the place it started in.
function drop(plan, lift) {
  if (!plan || !lift || !lift.valid || lift.to === lift.from) return { kind: "none" };
  var path = Order.reorderPath(plan.ids, plan.ids[plan.from], lift.to);
  return path.length > 1 ? { kind: "reorder", path: path } : { kind: "none" };
}

// Where the lifted rows rest once released: the place they take for a drop, home for a cancel.
function settledDelta(lift, action) {
  return action && action.kind === "reorder" ? lift.landing : 0;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    THRESHOLD: THRESHOLD, spans: spans, begin: begin, move: move, shiftOf: shiftOf, isLifted: isLifted, drop: drop,
    settledDelta: settledDelta,
  };
}
