// The rows one Dock panel draws (docs/SPEC.md "Workspace Sections"): today's Items in classic mode, or with
// `sectionsMode` the Sections of the panel's own monitor, built by DockSections.js. Each panel owns one, so each
// monitor's Dock can show its own workspaces. `model` (key and kind per row) is synced by key, so a row that stays
// keeps its delegate; `info` finds a row by key, `slotRows` is what DockGeometry sizes and fits, `itemList` the
// Items drawn (for the Preview). DockSectionsFeed.js holds the rules.
import QtQuick
import QtQml.Models
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland
import "DockModel.js" as DockModel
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
  property string signature: ""
  readonly property alias model: rowModel

  ListModel { id: rowModel }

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

  onSectionsModeChanged: feed.request()
  onItemsChanged: feed.request()
  onPinsChanged: feed.schedule()
  onWorkspacePinsChanged: feed.schedule()
  onGroupedChanged: feed.schedule()
  onActiveIdChanged: feed.schedule()
  onNamesChanged: feed.schedule()
  onWindowsChanged: {
    if (feed.sectionsMode && Feed.hasShowDesktop(feed.windows)) showDesktopFile.reload()
    feed.schedule()
  }
  Component.onCompleted: feed.request()

  // The Items of Section `key`, for a click on its label.
  function itemsOf(key) {
    for (let i = 0; i < feed.sections.length; i++) if (feed.sections[i].key === key) return feed.sections[i].items
    return []
  }

  function rebuild() {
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
      })
      // An active-workspace change flips no Item, so Sections have a signature of their own.
      // Omarchy's guest map can change with nothing else drawn differently, and a menu reads it.
      feed.merged = built.merged
      next = "s" + Feed.signature(built.sections, built.rows)
      if (next === feed.signature) return
      feed.signature = next
    } else {
      built = Feed.classicRows(feed.items)
      feed.signature = "c"
    }
    var described = Feed.describe(built.sections, built.rows)
    feed.sections = built.sections
    feed.rows = built.rows
    feed.info = described.info
    feed.slotRows = described.slotRows
    feed.itemList = described.items
    feed.syncModel(built.rows)
  }

  // Replacing the rows would tear down and rebuild every delegate on any reorder, so a drop made every icon
  // flash as it loaded again. Here a row that stays keeps its delegate, and a reorder is a `move`
  // (DockModel.keyOps works out the steps).
  function syncModel(rows) {
    var kinds = {}
    var nextKeys = []
    for (let n = 0; n < rows.length; n++) {
      kinds[rows[n].key] = rows[n].kind
      nextKeys.push(rows[n].key)
    }
    var current = []
    for (let r = 0; r < rowModel.count; r++) current.push(rowModel.get(r).key)
    var ops = DockModel.keyOps(current, nextKeys)
    for (let o = 0; o < ops.length; o++) {
      if (ops[o].op === "remove") rowModel.remove(ops[o].at)
      else if (ops[o].op === "move") rowModel.move(ops[o].from, ops[o].to, 1)
      else rowModel.insert(ops[o].at, { key: ops[o].key, kind: kinds[ops[o].key] })
    }
  }
}
