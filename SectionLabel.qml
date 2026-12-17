// A workspace Section's label on the Dock: its slot number, in the accent colour for the workspace this monitor
// shows and dimmed when nothing runs there. A click goes to the workspace (Service.qml decides what else).
import QtQuick

Item {
  id: label

  // The Section's key, for finding its label on the Dock.
  property string sectionKey: ""
  property string text: ""
  property bool vertical: false
  property bool active: false
  property bool running: false
  // Along the bar and across it, in pixels (DockGeometry.slotLength; the Items' own height).
  property real length: 0
  property real thickness: 0
  // The gap before the label's own part when it follows another Section (DockGeometry.labelLead), in pixels along the bar.
  property real lead: 0
  property real iconSize: 32
  // From the theme (Service.qml gives Style's values), so this file needs no import of it.
  property real cornerRadius: 4
  property string fontFamily: ""
  property color foreground: "white"
  property color accent: "white"

  // The pointer entering or leaving, and moving over it, in window pixels (DockFold.js: a folded Section's label also opens it).
  signal hovered(bool inside, real x, real y)
  signal moved(real x, real y)
  signal clicked()

  width: label.vertical ? label.thickness : label.length
  height: label.vertical ? label.length : label.thickness

  // What the label draws and answers clicks on: its own part, after the gap.
  Item {
    id: body
    x: label.vertical ? 0 : label.lead
    y: label.vertical ? label.lead : 0
    width: label.vertical ? label.width : label.width - label.lead
    height: label.vertical ? label.height - label.lead : label.height
  }

  Rectangle {
    x: body.x + 2
    y: body.y + 2
    width: body.width - 4
    height: body.height - 4
    radius: label.cornerRadius
    color: Qt.rgba(label.foreground.r, label.foreground.g, label.foreground.b, 0.12)
    visible: mouse.containsMouse
  }

  Text {
    textFormat: Text.PlainText
    anchors.centerIn: body
    text: label.text
    color: label.active ? label.accent : label.foreground
    opacity: label.running || label.active ? 1 : 0.4
    font.family: label.fontFamily
    font.pixelSize: Math.max(9, Math.round(label.iconSize * 0.45))
    font.bold: label.active
  }

  MouseArea {
    id: mouse
    anchors.fill: body
    hoverEnabled: true
    onContainsMouseChanged: {
      var p = label.mapToItem(null, mouse.mouseX, mouse.mouseY)
      label.hovered(mouse.containsMouse, p.x, p.y)
    }
    onPositionChanged: function (event) {
      var p = label.mapToItem(null, event.x, event.y)
      label.moved(p.x, p.y)
    }
    onClicked: label.clicked()
  }
}
