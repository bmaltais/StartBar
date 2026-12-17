// What dropping an Item does in Sections mode (docs/SPEC.md "Workspace Sections"; design decisions 9 and 13, amendment F).
// No Quickshell or QML imports, so the same file loads as a JS import inside the shell and via `require`
// (test/qmlimport.js) under Node. DockInteraction.js decides which slot the ghost is over; this reads the slot as a
// Section and an index, and says what to pin and which Windows to move. Service.qml runs what `plan` returns.
//
// `rows` are DockRows.qml's rows ({ key, kind, section, item }), `sections` its Sections, `from` the slot of the
// dragged row and `to` the slot under the ghost. The row ends up in `to` of the order with itself taken out, so a
// drop on a label or after a Section's last row lands in whichever Section that order puts it in.

.import "DockModel.js" as DockModel
.import "DockSections.js" as Sections
.import "HyprlandScript.js" as Script

// A Window moved by a drop stays on its route this long: a lagging snapshot still shows it where it was.
var ROUTE_MS = 2000;

var NONE = { kind: "none" };

function sectionOf(sections, key) {
  for (var i = 0; i < sections.length; i++) if (sections[i].key === key) return sections[i];
  return null;
}

// Whether `row` is one of its Section's Pins (the shelf holds nothing else).
function isPinRow(row, shelf) {
  return row.kind === "item" && (shelf || row.item.home === "workspace");
}

// Where a drop of row `from` into slot `to` lands: { kind: "shelf" } or { kind: "workspace", section, id (the
// workspace), index (in the Section's Pin list without the dragged App, null at the end: a folded Section), zone:
// "pins" | "windows" (past the Section's split or its first unpinned Window) }, else { kind: "none" } for the scratchpad
// and named workspaces, which take no Pin.
function dropTarget(rows, sections, from, to) {
  if (!rows[from]) return NONE;
  var order = rows.slice();
  var dragged = order.splice(from, 1)[0];
  var at = Math.max(0, Math.min(to, order.length));
  order.splice(at, 0, dragged);
  var before = order.slice(0, at);
  // Before the first row there is no Section yet: the shelf, which is drawn first and has no label.
  var key = before.length > 0 ? before[before.length - 1].section : "shelf";
  var section = key === "shelf" ? { key: "shelf", kind: "shelf" } : sectionOf(sections, key);
  var shelf = !!section && section.kind === "shelf";
  if (!shelf && !(section && section.kind === "workspace" && section.id > 0)) return NONE;
  var app = DockModel.appIdOf(dragged.item);
  var pins = {};
  var count = 0;
  var windows = false;
  var folded = false;
  for (var i = 0; i < order.length; i++) {
    var row = order[i];
    if (row.section !== key) continue;
    if (row.kind === "stack") folded = true;
    if (i >= at) continue;
    if (row.kind === "split" || (row.kind === "item" && !isPinRow(row, shelf))) windows = true;
    var id = row.kind === "item" ? DockModel.appIdOf(row.item) : null;
    if (id !== null && isPinRow(row, shelf) && id !== app && !pins[id]) {
      pins[id] = true;
      count++;
    }
  }
  if (shelf) return { kind: "shelf", section: key, index: folded ? null : count, zone: "pins" };
  return { kind: "workspace", section: key, id: section.id, index: folded ? null : count, zone: windows ? "windows" : "pins" };
}

// The Section a folded stack or label under slot `to` belongs to, "" when the slot is not a folded Section's: the
// Section a drag resting there springs open (DockFold.js).
function springTarget(rows, to) {
  var row = rows[to];
  if (!row) return "";
  if (row.kind === "stack") return row.section;
  if (row.kind !== "label") return "";
  return rows.some(function (other) { return other.section === row.section && other.kind === "stack"; }) ? row.section : "";
}

function samePins(a, b) {
  var keys = Object.keys(a.workspacePins).concat(Object.keys(b.workspacePins));
  for (var i = 0; i < keys.length; i++) {
    if (JSON.stringify(a.workspacePins[keys[i]] || []) !== JSON.stringify(b.workspacePins[keys[i]] || [])) return false;
  }
  return JSON.stringify(a.pins) === JSON.stringify(b.pins);
}

// The Windows of a drop to move to `workspace`, and the routes after (a Window moved less than ROUTE_MS ago is on
// its route's workspace whatever the snapshot says): a Window already there is left alone, so two drops in quick
// succession never move it twice. `routes` is { address: { workspace, until } }; none of it is changed in place.
function planMoves(routes, windows, workspace, now) {
  var live = {};
  for (var known in routes || {}) if (routes[known].until > now) live[known] = routes[known];
  var moves = [];
  for (var i = 0; i < windows.length; i++) {
    var address = Script.normalizedAddress(windows[i].id);
    if (!address) continue;
    var at = live[address] ? live[address].workspace : windows[i].workspaceId;
    if (at === workspace) continue;
    moves.push(address);
    live[address] = { workspace: workspace, until: now + ROUTE_MS };
  }
  return { addresses: moves, routes: live };
}

// What dropping row `from` into slot `to` does: `{ intent, workspace, addresses, routes }`. `intent` is the Pin
// write (null when nothing would change, or the Item has no App to pin); `addresses` the Windows to move to
// `workspace` once it is written (amendment F: an Item with no desktop entry moves its Window only). `input`:
// { rows, sections, from, to, view ({ pins, workspacePins }), merged (Omarchy's guests), routes, now }.
function plan(input) {
  var out = { intent: null, workspace: 0, addresses: [], routes: input.routes || {} };
  // A drag that ends where it started changes nothing: not even an unpinned first Window gets a Pin.
  if (input.from === input.to) return out;
  var row = input.rows[input.from];
  var target = dropTarget(input.rows, input.sections, input.from, input.to);
  if (!row || !row.item || target.kind === "none") return out;
  var item = row.item;
  var appId = DockModel.appIdOf(item);
  var sameSection = row.section === target.section;
  // Windows keep Launch Order: one dropped past its own Section's Pins stays where it is.
  var stays = sameSection && target.zone === "windows" && item.home !== "workspace";
  if (appId && !stays) {
    var home = target.kind === "shelf" ? "shelf" : Sections.pinKeyOf(target.id, input.merged);
    if (!samePins(Sections.placePin(input.view, appId, home, target.index), Sections.copyPins(input.view))) {
      out.intent = { type: "pinAppTo", appId: appId, target: home };
      if (typeof target.index === "number") out.intent.index = target.index;
    }
  }
  var source = sectionOf(input.sections, row.section);
  if (target.kind === "workspace" && !sameSection && source && source.kind === "workspace") {
    // Only the Windows in view in the source Section move: a minimized or Show-desktop Window sits on a special
    // workspace (it stays hidden and keeps Omarchy's minimized tag), and the scratchpad's are not the Section's to move.
    var shown = DockModel.windowsOf(item).filter(function (window) { return window.workspaceId === source.id; });
    var moves = planMoves(input.routes, shown, target.id, input.now);
    out.workspace = target.id;
    out.addresses = moves.addresses;
    out.routes = moves.routes;
  }
  return out;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { ROUTE_MS: ROUTE_MS, dropTarget: dropTarget, springTarget: springTarget, planMoves: planMoves, plan: plan };
}
