// Pure Dock geometry (docs/SPEC.md "The Dock's position", "The bar"; vocabulary
// in CONTEXT.md). Where the bar and everything on it sits, for each of the four
// edges, in pixels from the top-left corner of the panel. No Quickshell or QML
// imports, so the exact same file loads as a JS import inside the shell and via
// `require` under Node for the test suite.
//
// The panel is the full area the Dock may use. `position` is the edge the Dock
// sits on: "bottom" (the default), "top", "left" or "right". On the top and
// bottom it is a row (full width); on the left and right a column (full
// height). Everything here is the same layout turned to face the edge, so the
// QML binds to these rectangles instead of choosing per edge itself.

var POSITIONS = ["top", "left", "right", "bottom"];
var DEFAULT_POSITION = "bottom";

// What the Dock's edge means, from its name. An unknown name is the default.
function edge(position) {
  var name = POSITIONS.indexOf(position) >= 0 ? position : DEFAULT_POSITION;
  var side = name === "left" || name === "right";
  return {
    position: name,
    top: name === "top",
    bottom: name === "bottom",
    left: name === "left",
    right: name === "right",
    // The Dock is a column, so its Items run along y.
    vertical: side,
  };
}

function rect(x, y, width, height) {
  return { x: x, y: y, width: width, height: height };
}

// How far an element's near side is from the Dock's edge, for `thickness` (the
// element's own size across the bar), `shown` in [0, 1] (0 hidden, 1 at rest):
// hidden parks it just beyond the edge, at rest it is centred across the bar.
function edgeGap(barThickness, thickness, shown) {
  var rest = (barThickness - thickness) / 2;
  return -thickness + (rest + thickness) * shown;
}

// Where an element of size w × h sits when it is `gap` from the Dock's edge and
// `along` the bar from its start (the left of a row, the top of a column).
function atEdge(e, panel, w, h, gap, along) {
  if (e.vertical) return rect(e.right ? panel.width - w - gap : gap, along, w, h);
  return rect(along, e.top ? gap : panel.height - h - gap, w, h);
}

// The Items shrink to fit the bar's length, so the icon size depends on the
// space the Start button and the clock take, not on where the row ends up.
// `slotExtra` is what an Item takes along the bar besides its icon.
function slotExtra(e, pad) {
  return e.vertical ? 8 : pad;
}

// The end block: the tray button, the Status button and the clock, each END_GAP
// from the next (a column stacks them top to bottom). Each is optional: `tray`
// and `status` are ({ visible, width, height }) and a Dock that never passes
// them is as before.
var END_GAP = 4;

function partLength(e, part) {
  return part && part.visible ? (e.vertical ? part.height : part.width) : 0;
}

function endBlock(e, status, clock, tray) {
  var parts = [tray, status, clock].filter(function (part) { return part && part.visible; });
  var t = partLength(e, tray);
  var s = partLength(e, status);
  var c = partLength(e, clock);
  var length = t + s + c + (parts.length > 1 ? (parts.length - 1) * END_GAP : 0);
  // What the Items must stay clear of: the block and the room at its far side
  // (16 at the foot of a column; 16 each side of a row).
  var reserve = parts.length > 0 ? length + (e.vertical ? 16 : 32) : 0;
  return { tray: t, status: s, clock: c, length: length, reserve: reserve };
}

// What the leading buttons take along the bar: `start` is all of it (the Start button, then the Task View button when there is
// one), `taskView` the Task View button's own share (its side and the 4 before the Items). `taskView` is optional: without it
// the Start button alone leads, as before.
function reserves(e, start, clock, status, tray, taskView) {
  var taskViewReserve = taskView && taskView.size > 0 ? taskView.size + 4 : 0;
  var startReserve = (start.size > 0 ? start.size + 4 : 0) + taskViewReserve;
  return { start: startReserve, taskView: taskViewReserve, clock: endBlock(e, status, clock, tray).reserve };
}

// --- Slots ------------------------------------------------------------------
//
// The Dock's row is a list of rows (slots) of different lengths along the bar:
// an Item, a workspace label, a folded stack of icons or a thin split. A row is
// { key, kind: "item" | "label" | "stack" | "split", count, gap }: `count` is the
// number of icons in a stack (1-3) or the characters of a label; a label with
// `gap` starts with a gap from the Section before it. `extra` is
// what an Item takes along the bar besides its icon (`slotExtra`); `vertical`
// is true for a column of rows. Fit and drag both work from these lengths and
// the offsets they make, never from `index * step`.

var MIN_ICON = 16;
// A stack's icons are STACK_SCALE of the icon size, each offset STACK_OFFSET of
// that along the bar (Spacedock's folded stack).
var STACK_SCALE = 0.82;
var STACK_OFFSET = 0.42;
var STACK_MAX = 3;
// A label is a number of 1-3 characters, each at most LABEL_GLYPH of the icon
// size wide (a font up to icon/2 high), between LABEL_PAD of room; in a column
// the digits stand side by side, so only one line of text, LABEL_LINE of the icon.
var LABEL_GLYPH = 0.3;
var LABEL_LINE = 0.5;
var LABEL_PAD = 8;
// A label that follows another Section is set apart from it by a gap of SECTION_GAP of the icon size (three quarters), so it reads
// as the start of the next Section and not as the end of the last (a row carries `gap: true`; the gap is the first
// part of the label's own slot, `labelLead`).
var SECTION_GAP = 0.75;
// A split is a 1 px divider with 4 px either side.
var SPLIT_LENGTH = 9;

function stackSmall(icon) {
  return Math.round(icon * STACK_SCALE);
}

function stackStep(icon) {
  return Math.round(stackSmall(icon) * STACK_OFFSET);
}

// A stack's icons rise by a tenth of their size each, across the bar.
function stackRise(icon) {
  return Math.round(stackSmall(icon) * 0.1);
}

function labelLead(row, icon) {
  return row.gap ? Math.round(icon * SECTION_GAP) : 0;
}

// How long a row is along the bar. An Item is its icon plus `extra`, exactly
// what the uniform row used (`iconSize + pad`, or the slot height in a column).
function slotLength(row, icon, extra, vertical) {
  var n = Math.max(1, Math.floor(row.count || 1));
  if (row.kind === "stack") return stackSmall(icon) + stackStep(icon) * (Math.min(n, STACK_MAX) - 1);
  if (row.kind === "label") return labelLead(row, icon) + LABEL_PAD + (vertical ? Math.round(icon * LABEL_LINE) : n * Math.round(icon * LABEL_GLYPH));
  if (row.kind === "split") return SPLIT_LENGTH;
  return icon + extra;
}

// Where each row starts along the bar from the row's own start, and its length.
function slotOffsets(rows, icon, extra, spacing, vertical) {
  var out = [];
  var at = 0;
  for (var i = 0; i < rows.length; i++) {
    var length = slotLength(rows[i], icon, extra, vertical);
    out.push({ start: at, length: length });
    at += length + spacing;
  }
  return out;
}

// `count` Items, for a row of nothing but Items (every Dock before Sections).
function itemRows(count) {
  var rows = [];
  for (var i = 0; i < count; i++) rows.push({ key: "item:" + i, kind: "item", count: 1 });
  return rows;
}

function totalLength(rows, icon, extra, spacing, vertical) {
  var total = spacing * Math.max(0, rows.length - 1);
  for (var i = 0; i < rows.length; i++) total += slotLength(rows[i], icon, extra, vertical);
  return total;
}

// The room the Items may take along the bar: the bar's length less the edge padding and, either side, what the Start
// button and the clock take (so a row of that length is centred whatever its alignment).
function maxLength(opts) {
  var e = edge(opts.position);
  var r = reserves(e, opts.start, opts.clock, opts.status, opts.tray, opts.taskView);
  var length = e.vertical ? opts.panelHeight : opts.panelWidth;
  return Math.max(0, length - opts.edgePad * 2 - 2 * (r.start + r.clock));
}

// Whether `rows` fit the bar's length with icons of `icon` pixels. `opts` is `iconSize`'s.
function fitsAt(opts, rows, icon) {
  var e = edge(opts.position);
  return totalLength(rows, icon, slotExtra(e, opts.pad), opts.spacing, e.vertical) <= maxLength(opts);
}

// The icon size: at most `iconSize`, inside the bar (`barHeight - 20`), and the
// largest that fits `rows` inside the bar's length, but never under 16.
// opts: { position, panelWidth, panelHeight, barHeight, iconSize, pad, spacing,
//         edgePad, rows, start: { size }, clock: { visible, width, height },
//         status: { visible, width, height }, tray: { visible, width, height } (both optional) }
function iconSize(opts) {
  var base = Math.max(MIN_ICON, Math.min(opts.iconSize, opts.barHeight - 20));
  var rows = opts.rows;
  if (!rows || rows.length <= 0) return base;
  if (fitsAt(opts, rows, base)) return base;
  // The length only grows with the icon: bisect for the largest that fits.
  var lo = MIN_ICON;
  var hi = base - 1;
  while (lo < hi) {
    var mid = Math.ceil((lo + hi) / 2);
    if (fitsAt(opts, rows, mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

// --- Anchor hold ------------------------------------------------------------
//
// While a hover-opened Section grows or shrinks, the row of Items would move it
// (the row is centred, or its far end is fixed), so the Section under the
// pointer would slide away. The hold sets the row's origin so that the Section's
// start stays where `anchor` was taken. All three are along the bar, in panel
// pixels.

// Where the row's origin may be: from the Start button's end to the clock's start.
function rowBounds(opts) {
  var e = edge(opts.position);
  var r = reserves(e, opts.start, opts.clock, opts.status, opts.tray, opts.taskView);
  var length = e.vertical ? opts.panelHeight : opts.panelWidth;
  return { min: opts.edgePad + r.start, max: length - r.clock };
}

// The row's origin that puts the Section's start (`startOffset` from the row's own start) at `anchor`, kept inside
// `bounds` for a row `rowLength` long (at the bar's start when the row is longer than the room).
function holdOrigin(anchor, startOffset, rowLength, bounds) {
  var origin = anchor - startOffset;
  return Math.max(bounds.min, Math.min(origin, bounds.max - rowLength));
}

// Where the bar and what stands on it sit.
// opts: { position, alignment ("left" | "center"), barHeight, panelWidth,
//         panelHeight, shown (0..1), autoHide, revealStripHeight, edgePad,
//         start: { size }  (the Start button's side, 0 when hidden),
//         taskView: { size } (optional: the Task View button's side after the Start button, absent or 0 takes no room),
//         clock: { visible, width, height },
//         status: { visible, width, height } (optional: the Status button
//         before the clock, absent or not visible takes no room),
//         tray: { visible, width, height } (optional, the same: the tray
//         button before the Status button),
//         row: { width, height } (the Items' own size) }
// Returns { vertical, bar, border, strip, start, taskView, clock, status, tray, row }: rectangles in
// panel pixels, `border` being the bar's 1 px edge facing the screen, relative
// to the bar.
function layout(opts) {
  var e = edge(opts.position);
  var panel = { width: opts.panelWidth, height: opts.panelHeight };
  var t = opts.barHeight;
  var s = opts.shown;
  var r = reserves(e, opts.start, opts.clock, opts.status, opts.tray, opts.taskView);

  var barW = e.vertical ? t : panel.width;
  var barH = e.vertical ? panel.height : t;
  var barGap = (s - 1) * (e.vertical ? barW : barH);
  var bar = e.vertical
    ? rect(e.right ? panel.width - barW - barGap : barGap, 0, barW, barH)
    : rect(0, e.top ? barGap : panel.height - barH - barGap, barW, barH);

  var border = e.vertical
    ? rect(e.left ? bar.width - 1 : 0, 0, 1, bar.height)
    : rect(0, e.top ? bar.height - 1 : 0, bar.width, 1);

  var strip;
  var stripThickness = opts.autoHide ? opts.revealStripHeight : 0;
  if (e.vertical) strip = rect(e.right ? panel.width - stripThickness : 0, 0, stripThickness, panel.height);
  else strip = rect(0, e.top ? 0 : panel.height - stripThickness, panel.width, stripThickness);

  // The Start button and the Items form one group along the bar, at its start
  // or centred; the Start button leads, then the Items.
  var length = e.vertical ? panel.height : panel.width;
  var rowLength = e.vertical ? opts.row.height : opts.row.width;
  var along = opts.alignment === "left"
    ? opts.edgePad + r.start
    : (length - (r.start + rowLength)) / 2 + r.start;
  var rowThickness = e.vertical ? opts.row.width : opts.row.height;
  var row = atEdge(e, panel, opts.row.width, opts.row.height, edgeGap(t, rowThickness, s), along);

  var startSize = opts.start.size;
  var start = atEdge(e, panel, startSize, startSize, edgeGap(t, startSize, s),
    (e.vertical ? row.y : row.x) - r.start);
  // The Task View button stands between the Start button and the Items.
  var taskViewSize = opts.taskView ? opts.taskView.size : 0;
  var taskView = atEdge(e, panel, taskViewSize, taskViewSize, edgeGap(t, taskViewSize, s),
    (e.vertical ? row.y : row.x) - r.taskView);

  // The end block is at the far end of the bar: the right of a row, the foot of
  // a column (centred across the bar either way). The clock is its last, the
  // Status button, when shown, END_GAP before it, and the tray button before that.
  var cw = opts.clock.width;
  var ch = opts.clock.height;
  var clockThickness = e.vertical ? cw : ch;
  var clock = atEdge(e, panel, cw, ch, edgeGap(t, clockThickness, s),
    e.vertical ? panel.height - ch - 16 : panel.width - cw - 16);

  var block = endBlock(e, opts.status, opts.clock, opts.tray);
  var sw = opts.status && opts.status.visible ? opts.status.width : 0;
  var sh = opts.status && opts.status.visible ? opts.status.height : 0;
  var statusThickness = e.vertical ? sw : sh;
  var statusEnd = (e.vertical ? panel.height : panel.width) - 16 - (opts.clock.visible ? block.clock + END_GAP : 0);
  var status = atEdge(e, panel, sw, sh, edgeGap(t, statusThickness, s), statusEnd - (e.vertical ? sh : sw));

  var tw = opts.tray && opts.tray.visible ? opts.tray.width : 0;
  var th = opts.tray && opts.tray.visible ? opts.tray.height : 0;
  var trayThickness = e.vertical ? tw : th;
  var trayEnd = statusEnd - (opts.status && opts.status.visible ? block.status + END_GAP : 0);
  var tray = atEdge(e, panel, tw, th, edgeGap(t, trayThickness, s), trayEnd - (e.vertical ? th : tw));

  return { vertical: e.vertical, bar: bar, border: border, strip: strip, start: start, taskView: taskView, clock: clock, status: status, tray: tray, row: row };
}

// An Item's slot. Its running dots stand on the side of the icon away from the
// Dock's inner side: below on the bottom Dock, above on the top, and in a
// column on the outer side on the left and right. `gap` is the small space
// between icon and dots. Returns the slot's height, the icon's place in it
// (a top margin and a sideways offset from the centre) and where the dots
// stand: given the slot's width, the icon's y and height, and the dots' own
// size.
function slot(position, iconSize, gap) {
  var e = edge(position);
  return {
    height: iconSize + (e.vertical ? 8 : 3 + gap),
    iconTopMargin: e.vertical ? 4 : (e.top ? 3 + gap : 0),
    iconOffset: e.left ? 2 : (e.right ? -4 : 0),
  };
}

function dots(position, slotWidth, icon, size, gap) {
  var e = edge(position);
  if (e.vertical) {
    return {
      x: e.right ? slotWidth - size.width - gap : gap,
      y: icon.y + (icon.height - size.height) / 2,
    };
  }
  return { x: (slotWidth - size.width) / 2, y: e.top ? 0 : icon.y + icon.height + gap };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    POSITIONS: POSITIONS,
    DEFAULT_POSITION: DEFAULT_POSITION,
    END_GAP: END_GAP,
    edge: edge,
    iconSize: iconSize,
    fitsAt: fitsAt,
    rowBounds: rowBounds,
    holdOrigin: holdOrigin,
    slotExtra: slotExtra,
    slotLength: slotLength,
    stackSmall: stackSmall,
    stackStep: stackStep,
    stackRise: stackRise,
    labelLead: labelLead,
    slotOffsets: slotOffsets,
    itemRows: itemRows,
    layout: layout,
    slot: slot,
    dots: dots,
  };
}
