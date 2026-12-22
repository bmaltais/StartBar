// One tile of the Quick Settings flyout (docs/SPEC.md "Quick Settings"): a glyph, a name and a line under it, filled with the accent
// colour while its setting is on. It draws what it is given and reports a click; QuickSettingsView.qml decides what a click does.
pragma ComponentBehavior: Bound
import QtQuick
import qs.Commons

Rectangle {
  id: tile

  property string label: ""
  // The line under the name: the network's name for Wi-Fi, else On or Off. Drawn as plain text and cut to the tile.
  property string sub: ""
  property string glyph: ""
  property bool on: false
  // The keyboard's ring, shown only after a key has been pressed.
  property bool focused: false
  property color colText: "white"
  property color colAccent: "blue"
  property color colOnAccent: "black"
  readonly property bool hovered: hoverHandler.hovered
  readonly property color fg: tile.on ? tile.colOnAccent : tile.colText

  signal clicked

  implicitHeight: Style.space(76)
  radius: Math.max(Style.cornerRadius, Style.space(6))
  color: tile.on ? tile.colAccent : Util.alpha(tile.colText, tile.hovered ? 0.14 : 0.08)
  border.width: tile.focused ? 2 : 1
  border.color: tile.focused ? tile.colText : Util.alpha(tile.colText, tile.on ? 0 : 0.1)

  Column {
    anchors.fill: parent
    anchors.margins: Style.space(8)
    spacing: Style.space(2)

    Text {
      textFormat: Text.PlainText
      text: tile.glyph
      color: tile.fg
      font.family: Style.font.family
      font.pixelSize: Style.space(22)
    }

    Text {
      textFormat: Text.PlainText
      width: parent.width
      text: tile.label
      color: tile.fg
      elide: Text.ElideRight
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
      font.bold: true
    }

    Text {
      textFormat: Text.PlainText
      width: parent.width
      text: tile.sub
      color: Util.alpha(tile.fg, 0.8)
      elide: Text.ElideRight
      maximumLineCount: 1
      font.family: Style.font.family
      font.pixelSize: Style.font.caption
    }
  }

  HoverHandler {
    id: hoverHandler
    cursorShape: Qt.PointingHandCursor
  }

  MouseArea {
    anchors.fill: parent
    acceptedButtons: Qt.LeftButton
    onClicked: tile.clicked()
  }
}
