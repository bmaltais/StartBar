// A workspace Section's label on the Dock: its slot number, in the accent colour for the workspace this monitor
// shows and dimmed when nothing runs there. A click goes to the workspace (Service.qml decides what else).
import QtQuick
import qs.Commons

Item {
  id: label

  property string text: ""
  property bool vertical: false
  property bool active: false
  property bool running: false
  // Along the bar and across it, in pixels (DockGeometry.slotLength; the Items' own height).
  property real length: 0
  property real thickness: 0
  property real iconSize: 32
  property color foreground: "white"
  property color accent: "white"

  signal clicked()

  width: label.vertical ? label.thickness : label.length
  height: label.vertical ? label.length : label.thickness

  Rectangle {
    anchors.fill: parent
    anchors.margins: 2
    radius: Style.cornerRadius
    color: Qt.rgba(label.foreground.r, label.foreground.g, label.foreground.b, 0.12)
    visible: mouse.containsMouse
  }

  Text {
    textFormat: Text.PlainText
    anchors.centerIn: parent
    text: label.text
    color: label.active ? label.accent : label.foreground
    opacity: label.running || label.active ? 1 : 0.4
    font.family: Style.font.family
    font.pixelSize: Math.max(9, Math.round(label.iconSize * 0.45))
    font.bold: label.active
  }

  MouseArea {
    id: mouse
    anchors.fill: parent
    hoverEnabled: true
    onClicked: label.clicked()
  }
}
