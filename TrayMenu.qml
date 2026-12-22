// An app's own menu, drawn inside the tray overflow (TrayView.qml): the entries Quickshell reads from the item's D-Bus menu
// (QsMenuOpener), one level at a time, with a header row that goes back a level (from the root level, back to the icons). Quickshell
// can show a menu itself only in QApplication mode, which a plugin cannot ask for, so this draws the rows; the menu's content and
// what an entry does are still the app's (`triggered()` is the only call made on an entry). Every string is the app's: drawn as plain
// text. Omarchy's own tray does the same.
//
// Each submenu level keeps its own opener: a child entry belongs to its parent's opener, so one opener cannot be reused for both.
pragma ComponentBehavior: Bound
import QtQuick
import Quickshell
import qs.Commons
import "TrayOverflow.js" as TrayOverflow

Item {
  id: box

  // The SystemTrayItem whose menu is shown (its `menu` is a D-Bus menu handle).
  property var item: null
  property color colText: "white"
  property color colHover: "gray"
  property color colSurface: "black"
  property string fontFamily: ""

  // The user left the root level (back to the icons), or chose an entry (the flyout closes).
  signal back
  signal done

  // [{ opener, title }], one per submenu level entered.
  property var stack: []
  readonly property int depth: box.stack.length
  readonly property string title: box.depth > 0 ? box.stack[box.depth - 1].title : String(box.item ? (box.item.title || box.item.id || "") : "")
  readonly property var entries: box.depth > 0 ? box.stack[box.depth - 1].opener.children : rootOpener.children
  // Clicks are ignored for a beat after the menu or a level is drawn (TrayOverflow.clickAllowed): the new rows land under a pointer
  // that has not moved, and the second click of a double-click would choose one.
  readonly property int settleMs: 250
  property double drawnAt: 0
  function clickable() { return TrayOverflow.clickAllowed(Date.now(), box.drawnAt, box.settleMs) }
  function drawn() { box.drawnAt = Date.now() }

  readonly property int rowHeight: Style.space(30)
  implicitWidth: Style.space(232)
  implicitHeight: header.height + Math.min(column.implicitHeight, Style.space(320))

  QsMenuOpener {
    id: rootOpener
    menu: box.item ? box.item.menu : null
  }

  Component {
    id: openerComponent
    QsMenuOpener {}
  }

  onItemChanged: {
    box.reset()
    if (box.item) box.drawn()
  }

  function reset() {
    flick.contentY = 0
    const openers = box.stack
    box.stack = []
    for (let i = openers.length - 1; i >= 0; i--) openers[i].opener.destroy()
  }

  function enter(entry, title) {
    const opener = openerComponent.createObject(box, { menu: entry })
    if (!opener) return
    flick.contentY = 0
    box.stack = box.stack.concat([{ opener: opener, title: title }])
    box.drawn()
  }

  // One level up, or back to the icons from the root level.
  function leave() {
    if (box.depth === 0) {
      box.back()
      return
    }
    const top = box.stack[box.depth - 1]
    box.stack = box.stack.slice(0, box.depth - 1)
    top.opener.destroy()
    flick.contentY = 0
    box.drawn()
  }

  Component.onDestruction: box.reset()

  Rectangle {
    id: header
    width: parent.width
    height: box.rowHeight
    radius: Style.space(6)
    color: headerMouse.containsMouse ? box.colHover : "transparent"

    Text {
      textFormat: Text.PlainText
      id: backGlyph
      anchors.left: parent.left
      anchors.leftMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      text: "\u{F0141}"
      color: box.colText
      font.family: box.fontFamily
      font.pixelSize: Style.font.body
    }

    Text {
      textFormat: Text.PlainText
      anchors.left: backGlyph.right
      anchors.leftMargin: Style.space(8)
      anchors.right: parent.right
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      text: box.title
      color: box.colText
      font.family: Style.font.family
      font.pixelSize: Style.font.body
      font.bold: true
      elide: Text.ElideRight
    }

    MouseArea {
      id: headerMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: {
        if (box.clickable()) box.leave()
      }
    }
  }

  Flickable {
    id: flick
    anchors.top: header.bottom
    anchors.bottom: parent.bottom
    width: parent.width
    contentWidth: width
    contentHeight: column.implicitHeight
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    flickableDirection: Flickable.VerticalFlick
    interactive: contentHeight > height

    Column {
      id: column
      width: flick.width

      Repeater {
        model: box.entries

        delegate: Item {
          id: row
          required property var modelData
          required property int index

          readonly property bool hidden: TrayOverflow.menuRowHidden(row.modelData, row.index, box.depth, box.item ? box.item.title : "")
          readonly property string iconSource: TrayOverflow.iconSource(row.modelData.icon)

          visible: !row.hidden
          width: column.width
          height: row.hidden ? 0 : (row.modelData.isSeparator ? Style.space(11) : box.rowHeight)
          opacity: row.modelData.enabled ? 1 : 0.45

          Rectangle {
            visible: row.modelData.isSeparator
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.leftMargin: Style.space(10)
            anchors.rightMargin: Style.space(10)
            anchors.verticalCenter: parent.verticalCenter
            height: 1
            color: Util.alpha(box.colText, 0.2)
          }

          Rectangle {
            visible: !row.modelData.isSeparator
            anchors.fill: parent
            radius: Style.space(6)
            color: rowMouse.containsMouse && row.modelData.enabled ? box.colHover : "transparent"
          }

          // A check mark for a ticked item (a radio's mark too: the app's own state).
          Text {
            textFormat: Text.PlainText
            visible: !row.modelData.isSeparator && row.modelData.buttonType !== QsMenuButtonType.None
            anchors.left: parent.left
            anchors.verticalCenter: parent.verticalCenter
            width: Style.space(22)
            horizontalAlignment: Text.AlignHCenter
            text: row.modelData.checkState === Qt.Checked ? "\u{F012C}" : ""
            color: box.colText
            font.family: box.fontFamily
            font.pixelSize: Style.font.body
          }

          Image {
            id: rowIcon
            visible: row.iconSource !== "" && !row.modelData.isSeparator
            anchors.left: parent.left
            anchors.leftMargin: Style.space(24)
            anchors.verticalCenter: parent.verticalCenter
            width: Style.space(16)
            height: Style.space(16)
            fillMode: Image.PreserveAspectFit
            sourceSize.width: Math.round(width * Screen.devicePixelRatio)
            sourceSize.height: Math.round(height * Screen.devicePixelRatio)
            source: row.iconSource
          }

          Text {
            textFormat: Text.PlainText
            visible: !row.modelData.isSeparator
            anchors.left: parent.left
            anchors.leftMargin: rowIcon.visible ? Style.space(46) : Style.space(28)
            anchors.right: more.left
            anchors.rightMargin: Style.space(8)
            anchors.verticalCenter: parent.verticalCenter
            text: String(row.modelData.text || "")
            color: box.colText
            font.family: Style.font.family
            font.pixelSize: Style.font.body
            elide: Text.ElideRight
          }

          Text {
            textFormat: Text.PlainText
            id: more
            visible: !row.modelData.isSeparator && row.modelData.hasChildren
            anchors.right: parent.right
            anchors.rightMargin: Style.space(10)
            anchors.verticalCenter: parent.verticalCenter
            text: "\u{F0142}"
            color: box.colText
            font.family: box.fontFamily
            font.pixelSize: Style.font.body
          }

          MouseArea {
            id: rowMouse
            anchors.fill: parent
            hoverEnabled: true
            enabled: !row.modelData.isSeparator && row.modelData.enabled
            cursorShape: enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
            onClicked: {
              if (!box.clickable()) return
              if (row.modelData.hasChildren) {
                box.enter(row.modelData, String(row.modelData.text || ""))
              } else {
                row.modelData.triggered()
                box.done()
              }
            }
          }
        }
      }
    }
  }
}
