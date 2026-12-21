// The rows one Dock panel draws (docs/SPEC.md "Workspace Sections"): today's Items in classic mode, or with
// `sectionsMode` the Sections of the panel's own monitor, built by DockSections.js. Each panel owns one, so each
// monitor's Dock can show its own workspaces. `model` (key and kind per row) is synced by key, so a row that stays
// keeps its delegate; `info` finds a row by key, `slotRows` is what DockGeometry sizes and fits, `itemList` the
// Items drawn (for the Preview). DockSectionsFeed.js holds the rules.
//
// Folding: with `fold` the Sections this monitor does not show are stacks, and the state of hover-opened ones is
// `foldState` (DockFold.js: the dwell and leave timers below arm what it names). A Section opening or folding keeps
// the rows that go in the model, marked `leaving`, until their animation (Appear.qml) is done.
import QtQuick
import QtQml.Models
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland
import "DockFold.js" as Fold
import "DockModel.js" as DockModel
import "DockSections.js" as Sections
import "DockSectionsFeed.js" as Feed

Scope {
  id: feed

  property var screen: null
  property bool sectionsMode: false
  // Classic mode: the Items (Pins from every home). Sections mode: the Windows, the shelf and the workspace Pins.
  property var items: []
  property var windows: []
  property var pins: []
  property var workspacePins: ({})
  property bool grouped: false
  property var resolveApp: null
  property var resolveAppById: null
  property bool fold: false
  // A drag is on (Service.qml: `dragInProgress`): the rows stay as they are, so the delegate under the pointer is not torn
  // down and nothing moves under the ghost. Only a Section springing open to take the drop (DockFold.js) changes them;
  // what else came in meanwhile is built once the drag is over.
  property bool frozen: false
  property bool stale: false
  // Do these slot rows fit the bar at the icon size drawn now? (Service.qml: a Section opens, or its animation runs, only if so.)
  property var fits: null

  readonly property var monitor: feed.screen ? Hyprland.monitorFor(feed.screen) : null
  // Only Sections care which workspace this monitor shows: a classic Dock must not rebuild on every switch.
  readonly property int activeId: feed.sectionsMode && feed.monitor && feed.monitor.activeWorkspace ? feed.monitor.activeWorkspace.id : 0
  readonly property var names: {
    var out = []
    var values = feed.sectionsMode ? Hyprland.workspaces.values : []
    for (let i = 0; i < values.length; i++) out.push({ id: values[i].id, name: values[i].name })
    return out
  }

  readonly property var paths: Feed.paths({
    XDG_STATE_HOME: Quickshell.env("XDG_STATE_HOME"),
    HOME: Quickshell.env("HOME"),
    XDG_RUNTIME_DIR: Quickshell.env("XDG_RUNTIME_DIR"),
    HYPRLAND_INSTANCE_SIGNATURE: Quickshell.env("HYPRLAND_INSTANCE_SIGNATURE"),
  })

  // What a rebuild produced.
  property var rows: []
  property var sections: []
  property var info: ({})
  property var slotRows: []
  property var itemList: []
  property var merged: ({})
  property var slotIndex: ({})
  property string signature: ""
  readonly property alias model: rowModel

  property var foldState: Fold.initial()
  readonly property bool opened: feed.foldState.open.length > 0
  readonly property string holdKey: feed.foldState.hold
  // The row where the held Section starts (DockFold.anchorRow), "" when none is held.
  readonly property string holdRow: feed.holdKey ? Fold.anchorRow(feed.rows, feed.holdKey) : ""
  // A Section is opening by hover: take its place on the Dock before the rows change. The hold ends: it will move
  // the row back to where the Dock puts it, so it should do that gently.
  signal opening(string key)
  signal releasing()

  ListModel { id: rowModel }

  Timer {
    id: dwellTimer
    interval: Fold.DWELL_MS
    onTriggered: {
      var key = feed.foldState.hot
      feed.dispatch({ type: "dwell", fits: !!key && feed.opensWithin(key), anchored: !!key && Fold.anchorRow(feed.rows, key) !== "" })
    }
  }

  // A dragged Item rests on a folded Section: it springs open.
  Timer {
    id: springTimer
    interval: Fold.SPRING_MS
    onTriggered: {
      var key = feed.foldState.over
      feed.dispatch({ type: "spring", fits: !!key && feed.opensWithin(key), anchored: !!key && Fold.anchorRow(feed.rows, key) !== "" })
    }
  }

  Timer {
    id: leaveTimer
    interval: Fold.LEAVE_MS
    onTriggered: feed.dispatch({ type: "leave" })
  }

  // Rows marked `leaving` are removed once their animation is done.
  Timer {
    id: goneTimer
    interval: Fold.OPEN_MS + 40
    onTriggered: {
      feed.dropLeaving()
      feed.dispatch({ type: "settled" })
    }
  }

  // Whether opening Section `key` leaves every row inside the bar at the icon size drawn now.
  function opensWithin(key) {
    if (!feed.fits) return true
    var rows = Sections.rows(feed.sections, { fold: true, openKeys: feed.foldState.open.concat([key]) })
    return feed.fits(Feed.describe(feed.sections, rows).slotRows)
  }

  // One step of DockFold.js: keep its state, arm the timers it names, and do what it asks.
  function dispatch(event) {
    var result = Fold.transition(feed.foldState, event)
    if (result.state === feed.foldState) return
    var effects = result.effects
    // Before the state changes: the row holds a Section only once it knows where its start was.
    for (let e = 0; e < effects.length; e++) {
      if (effects[e].type === "open") feed.opening(effects[e].key)
      else if (effects[e].type === "release") feed.releasing()
    }
    feed.foldState = result.state
    if (result.timers.dwell === "start") dwellTimer.restart()
    else if (result.timers.dwell === "stop") dwellTimer.stop()
    if (result.timers.spring === "start") springTimer.restart()
    else if (result.timers.spring === "stop") springTimer.stop()
    if (result.timers.leave === "start") leaveTimer.restart()
    else if (result.timers.leave === "stop") leaveTimer.stop()
    var changed = effects.some(function (effect) { return effect.type === "open" || effect.type === "close" })
    if (changed) feed.rebuild(true)
    else if (event.type === "active" || event.type === "sections") feed.schedule()
  }

  FileView {
    id: blocksFile
    path: feed.sectionsMode ? feed.paths.blocks : ""
    watchChanges: true
    printErrors: false
    onLoaded: feed.schedule()
    onLoadFailed: feed.schedule()
    onFileChanged: reload()
  }

  FileView {
    id: mergedFile
    path: feed.sectionsMode ? feed.paths.merged : ""
    watchChanges: true
    printErrors: false
    onLoaded: feed.schedule()
    onLoadFailed: feed.schedule()
    onFileChanged: reload()
  }

  // Show desktop's state file comes and goes with the press, so it is read when a Window is hidden by it
  // rather than watched.
  FileView {
    id: showDesktopFile
    path: feed.sectionsMode ? feed.paths.showDesktop : ""
    printErrors: false
    onLoaded: feed.schedule()
    onLoadFailed: feed.schedule()
  }

  // Sections wait a turn, so the many inputs that change together (Windows, Pins, the files) make one rebuild. Classic
  // rows are today's Items as they come, so they are synced at once: a drop must not show the old order for a frame.
  function schedule() {
    if (feed.sectionsMode) Qt.callLater(feed.rebuild)
  }

  function request() {
    if (feed.sectionsMode) feed.schedule()
    else feed.rebuild()
  }

  // Without folding, nothing is open and nothing waits.
  function resetFold() {
    dwellTimer.stop()
    springTimer.stop()
    leaveTimer.stop()
    feed.foldState = Fold.initial()
  }

  // The workspaces were renumbered (ReorderRunner.qml): what a hover had opened named Sections by their old ids, so they
  // fold again, and the Section the monitor shows is the one that was shown (ids follow the workspace, not its place).
  function refold() {
    feed.resetFold()
    feed.dispatch({ type: "active", key: feed.activeKey })
    feed.schedule()
  }

  onFrozenChanged: {
    if (feed.frozen || !feed.stale) return
    feed.stale = false
    feed.request()
  }
  onSectionsModeChanged: {
    if (!feed.sectionsMode) feed.resetFold()
    feed.request()
  }
  onFoldChanged: {
    if (!feed.fold) feed.resetFold()
    feed.schedule()
  }
  onItemsChanged: feed.request()
  onPinsChanged: feed.schedule()
  onWorkspacePinsChanged: feed.schedule()
  onGroupedChanged: feed.schedule()
  readonly property string activeKey: feed.activeId ? "ws:" + feed.activeId : ""
  onActiveKeyChanged: {
    feed.dispatch({ type: "active", key: feed.activeKey })
    feed.schedule()
  }
  onNamesChanged: feed.schedule()
  onWindowsChanged: {
    if (feed.sectionsMode && Feed.hasShowDesktop(feed.windows)) showDesktopFile.reload()
    feed.schedule()
  }
  Component.onCompleted: {
    feed.dispatch({ type: "active", key: feed.activeKey })
    feed.request()
  }

  // Where row `key` stands in `slotRows` and `offsets` (-1 when it is not one: rows that are going are in the model only).
  function slotOf(key) {
    return feed.slotIndex[key] !== undefined ? feed.slotIndex[key] : -1
  }

  // The Items of Section `key`, for a click on its label.
  function itemsOf(key) {
    for (let i = 0; i < feed.sections.length; i++) if (feed.sections[i].key === key) return feed.sections[i].items
    return []
  }

  // `animate`: a Section is opening or folding, so the rows that go leave gently and the ones that come grow.
  function rebuild(animate) {
    if (feed.frozen && !animate) {
      feed.stale = true
      return
    }
    var built
    var next
    if (feed.sectionsMode) {
      if (!feed.resolveApp) return
      built = Feed.sectionRows({
        windows: feed.windows,
        monitor: feed.screen ? feed.screen.name : "",
        blocksText: blocksFile.loaded ? blocksFile.text() : "",
        mergedText: mergedFile.loaded ? mergedFile.text() : "",
        showDesktopText: showDesktopFile.loaded ? showDesktopFile.text() : "",
        activeId: feed.activeId,
        names: feed.names,
        pins: feed.pins,
        workspacePins: feed.workspacePins,
        grouped: feed.grouped,
        resolveApp: feed.resolveApp,
        resolveAppById: feed.resolveAppById,
        fold: feed.fold,
        openKeys: feed.foldState.open,
      })
      // An active-workspace change flips no Item, so Sections have a signature of their own.
      // Omarchy's guest map can change with nothing else drawn differently, and a menu reads it.
      feed.merged = built.merged
      next = "s" + Feed.signature(built.sections, built.rows)
      if (next === feed.signature) {
        // Nothing changed, so no animation will say the rows settled: a hold waiting for that would wait for ever
        // (a Section whose open and folded rows are the same, or one that went with no row of its own to leave).
        if (!goneTimer.running) feed.dispatch({ type: "settled" })
        return
      }
      feed.signature = next
    } else {
      built = Feed.classicRows(feed.items)
      feed.signature = "c"
    }
    var described = Feed.describe(built.sections, built.rows)
    // The widest the bar gets while rows come and go together must fit, or the change snaps.
    var gentle = !!animate && !!feed.fits && feed.rows.length > 0
      && feed.fits(Feed.describe(built.sections, Feed.transitionRows(built.rows, feed.rows)).slotRows)
    feed.sections = built.sections
    feed.rows = built.rows
    feed.info = described.info
    feed.slotRows = described.slotRows
    feed.slotIndex = described.slotIndex
    feed.itemList = described.items
    feed.syncModel(built.rows, gentle)
    if (feed.sectionsMode) {
      feed.dispatch({ type: "sections", keys: built.sections.map(function (section) { return section.key }) })
    }
  }

  function dropLeaving() {
    goneTimer.stop()
    for (let i = rowModel.count - 1; i >= 0; i--) if (rowModel.get(i).leaving) rowModel.remove(i)
  }

  // The model's index of the `at`-th row that is staying.
  function stayingAt(at) {
    var seen = 0
    for (let i = 0; i < rowModel.count; i++) {
      if (rowModel.get(i).leaving) continue
      if (seen === at) return i
      seen++
    }
    return rowModel.count
  }

  // Replacing the rows would tear down and rebuild every delegate on any reorder, so a drop made every icon
  // flash as it loaded again. Here a row that stays keeps its delegate, and a reorder is a `move`
  // (DockModel.keyOps works out the steps). With `gentle` the rows that go stay, marked `leaving`, and the rows that
  // come are marked `fresh`; a reorder along with that snaps.
  function syncModel(rows, gentle) {
    var kinds = {}
    var nextKeys = []
    for (let n = 0; n < rows.length; n++) {
      kinds[rows[n].key] = rows[n].kind
      nextKeys.push(rows[n].key)
    }
    feed.dropLeaving()
    var current = []
    for (let r = 0; r < rowModel.count; r++) current.push(rowModel.get(r).key)
    var ops = DockModel.keyOps(current, nextKeys)
    var smooth = gentle && ops.every(function (op) { return op.op !== "move" })
    for (let o = 0; o < ops.length; o++) {
      if (ops[o].op === "remove") {
        if (smooth) rowModel.setProperty(feed.stayingAt(ops[o].at), "leaving", true)
        else rowModel.remove(ops[o].at)
      } else if (ops[o].op === "move") {
        rowModel.move(ops[o].from, ops[o].to, 1)
      } else {
        const at = smooth ? feed.stayingAt(ops[o].at) : ops[o].at
        rowModel.insert(at, { key: ops[o].key, kind: kinds[ops[o].key], fresh: smooth, leaving: false })
      }
    }
    if (smooth) goneTimer.restart()
    else feed.dispatch({ type: "settled" })
  }
}
