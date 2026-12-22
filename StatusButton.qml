// The Status button at the Dock's end, before the clock: a strip of glyphs (the network, the volume and, with a battery, the
// battery) that opens Quick Settings (docs/SPEC.md "The bar", "Quick Settings"; vocabulary in CONTEXT.md). It draws what it is
// given: Service.qml passes the glyphs from QuickSettings.statusGlyphs and the colours from its palette. A left click emits
// `clicked`; a right click is not taken, so it reaches the bar and opens the Bar menu as anywhere else. It has no tooltip.
pragma ComponentBehavior: Bound
import QtQuick

Item {
  id: button

  // [{ id, glyph }], in order (QuickSettings.statusGlyphs).
  property var glyphs: []
  property color fg: "white"
  property color hover: "gray"
  property string fontFamily: ""
  // A glyph's square, in pixels, and the room around the strip and between glyphs.
  property int glyphSize: 16
  property int pad: 8
  property int gap: 4
  // True on a left or right Dock: the glyphs stack in a column.
  property bool vertical: false
  // True while the flyout is open: the pressed look.
  property bool open: false
  // False while hidden, so a hover that was in progress when the button hid is let go (the bar's reveal flag is cleared).
  readonly property bool hovered: hoverHandler.hovered && button.visible

  signal clicked

  readonly property int count: button.glyphs ? button.glyphs.length : 0
  readonly property real strip: button.count * button.glyphSize + Math.max(0, button.count - 1) * button.gap

  implicitWidth: button.vertical ? button.glyphSize + button.pad * 2 : button.strip + button.pad * 2
  implicitHeight: button.vertical ? button.strip + button.pad * 2 : button.glyphSize + button.pad * 2
  width: implicitWidth
  height: implicitHeight

  Rectangle {
    anchors.fill: parent
    radius: Math.min(width, height) / 4
    color: button.hover
    opacity: button.open ? 1 : (hoverHandler.hovered ? 0.6 : 0)
  }

  Grid {
    anchors.centerIn: parent
    columns: button.vertical ? 1 : Math.max(1, button.count)
    spacing: button.gap

    Repeater {
      model: button.glyphs

      Text {
        textFormat: Text.PlainText
        required property var modelData
        width: button.glyphSize
        height: button.glyphSize
        horizontalAlignment: Text.AlignHCenter
        verticalAlignment: Text.AlignVCenter
        color: button.fg
        font.family: button.fontFamily
        font.pixelSize: button.glyphSize
        text: modelData.glyph
      }
    }
  }

  HoverHandler {
    id: hoverHandler
    cursorShape: Qt.PointingHandCursor
  }

  MouseArea {
    anchors.fill: parent
    acceptedButtons: Qt.LeftButton
    onClicked: button.clicked()
  }
}
