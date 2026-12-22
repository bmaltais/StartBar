// The tray overflow flyout (docs/SPEC.md "Tray overflow"; ADR 0006): a card above the Dock's end block with the system tray's icons
// as a grid, the "^" of Windows. A left click activates an item (or shows its menu when it has only one), a right click shows the
// app's own menu in the same card (TrayMenu.qml), a middle click is the item's secondary action and the wheel scrolls it. An empty
// tray says so. It is an Item of the panel, like Quick Settings' flyout, not a window: the panel claims the keyboard while it is
// open (Service.qml) and this Item takes the focus; Escape goes back a menu level, then closes.
//
// It reads `tray` (TrayState.qml) and acts only through `tray.run`; colours come in as properties from the panel's palette.
pragma ComponentBehavior: Bound
import QtQuick
import QtQuick.Effects
import Quickshell
import qs.Commons
import "TrayOverflow.js" as TrayOverflow
import "DockPlacement.js" as DockPlacement

Item {
  id: view

  // TrayState.qml's object, null while it is not loaded.
  property var tray: null
  property bool open: false
  required property var edge          // DockGeometry.edge(): which edge of the screen the Dock is on
  required property real panelWidth
  required property real panelHeight
  property var block: ({ x: 0, y: 0, width: 0, height: 0 })  // the Dock's end block (the tray button, the Status button, the clock)
  property real barHeight: 0
  property real margin: 0
  property real gap: 0
  // The panel's palette: the card, its text and the hover fill.
  property color colSurface: "black"
  property color colText: "white"
  property color colHover: "gray"
  property int cardRadius: 8
  property int shadowSize: 14

  signal closeRequested

  readonly property int pad: Style.space(12)
  readonly property int cell: Style.space(40)
  readonly property int cellGap: Style.space(4)
  readonly property var items: view.tray ? view.tray.items : []
  readonly property var grid: TrayOverflow.gridSize(view.items.length, view.cell, view.cellGap)
  // The item whose menu is shown in place of the icons, null for the icons.
  property var menuItem: null
  readonly property bool inMenu: view.menuItem !== null
  readonly property real innerWidth: view.inMenu ? menu.implicitWidth : Math.max(view.grid.width, Style.space(150))
  readonly property real innerHeight: view.inMenu ? menu.implicitHeight : (view.items.length > 0 ? view.grid.height : emptyText.implicitHeight)

  width: view.open ? view.innerWidth + view.pad * 2 : 0
  height: view.open ? view.innerHeight + view.pad * 2 : 0
  visible: view.open
  focus: view.open

  readonly property var place: DockPlacement.quickSettings({
    edge: view.edge,
    block: view.block,
    size: { width: view.innerWidth + view.pad * 2, height: view.innerHeight + view.pad * 2 },
    panel: { width: view.panelWidth, height: view.panelHeight },
    barHeight: view.barHeight,
    margin: view.margin,
    gap: view.gap,
  })
  x: view.place.x
  y: view.place.y

  onOpenChanged: {
    view.menuItem = null
    if (view.open) Qt.callLater(function () { view.forceActiveFocus() })
  }

  // An app that removes its icon while its menu is open: back to the icons.
  onItemsChanged: {
    if (view.menuItem && !TrayOverflow.listed(view.items, view.menuItem)) view.menuItem = null
  }

  // What a click on an icon does (TrayOverflow.pressAction); the app's menu is shown as TrayOverflow.menuMode says.
  function press(item, button, cell) {
    if (!view.tray) return
    const action = TrayOverflow.pressAction(button, item)
    if (action === "activate" || action === "secondaryActivate") {
      view.tray.run(item, action)
      view.closeRequested()
    } else if (action === "menu") {
      view.showMenu(item, cell)
    }
  }

  function showMenu(item, cell) {
    const mode = TrayOverflow.menuMode(item)
    if (mode === "list") {
      view.menuItem = item
      return
    }
    // The app draws its own menu: this flyout steps aside first, so it holds neither the keyboard nor the pointer.
    const where = cell.mapToItem(null, cell.width / 2, cell.height / 2)
    view.closeRequested()
    view.tray.run(item, mode === "display" ? "display" : "contextMenu", view.QsWindow.window, where.x, where.y)
  }

  Keys.onPressed: function (event) {
    if (event.key === Qt.Key_Escape) {
      event.accepted = true
      if (view.inMenu) menu.leave()
      else view.closeRequested()
    }
  }

  RectangularShadow {
    visible: view.open
    anchors.fill: card
    radius: card.radius
    blur: view.shadowSize
    offset.y: Style.space(4)
    color: Qt.rgba(0, 0, 0, 0.6)
  }

  Rectangle {
    id: card
    anchors.fill: parent
    radius: view.cardRadius
    color: view.colSurface
    border.width: Style.normalBorderWidth
    border.color: Util.alpha(view.colText, 0.12)

    // A click inside the card is the card's: the dismiss catcher behind it is not reached.
    MouseArea {
      anchors.fill: parent
      acceptedButtons: Qt.LeftButton | Qt.RightButton | Qt.MiddleButton
    }

    Item {
      x: view.pad
      y: view.pad
      width: view.innerWidth
      height: view.innerHeight

      Grid {
        visible: !view.inMenu && view.items.length > 0
        anchors.horizontalCenter: parent.horizontalCenter
        columns: Math.max(1, view.grid.columns)
        spacing: view.cellGap

        Repeater {
          model: view.items

          TrayCell {
            id: icon
            required property var modelData
            width: view.cell
            height: view.cell
            item: icon.modelData
            iconSize: Style.space(22)
            colText: view.colText
            colHover: view.colHover
            onClicked: function (button) { view.press(icon.modelData, button, icon) }
            onScrolled: function (delta) { if (view.tray) view.tray.scroll(icon.modelData, delta) }
          }
        }
      }

      Text {
        textFormat: Text.PlainText
        id: emptyText
        visible: !view.inMenu && view.items.length === 0
        width: parent.width
        horizontalAlignment: Text.AlignHCenter
        text: "No tray icons"
        color: Util.alpha(view.colText, 0.7)
        font.family: Style.font.family
        font.pixelSize: Style.font.body
      }

      TrayMenu {
        id: menu
        visible: view.inMenu
        width: parent.width
        height: parent.height
        item: view.menuItem
        colText: view.colText
        colHover: view.colHover
        colSurface: view.colSurface
        fontFamily: Style.font.family
        onBack: view.menuItem = null
        onDone: view.closeRequested()
      }
    }
  }
}
