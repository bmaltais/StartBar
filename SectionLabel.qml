// A workspace Section's label on the Dock: its slot number, in the accent colour for the workspace this monitor
// shows and dimmed when nothing runs there. A click goes to the workspace (Service.qml decides what else); pressed and
// moved past DockLabelDrag.THRESHOLD it is lifted instead, to reorder the workspaces (Service.qml moves the rows).
import QtQuick
import "DockLabelDrag.js" as DockLabelDrag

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
  // What the pointer drags (Service.qml's `dragProbe`), and whether this press may drag it: the press is announced
  // first, and the Dock says (`draggable`) whether this label has a Section to change places with.
  property Item probe: null
  property bool draggable: false
  // Left press that was a drag, so that its release is not a click.
  property bool wasDragged: false

  // The pointer entering or leaving, and moving over it, in window pixels (DockFold.js: a folded Section's label also opens it).
  signal hovered(bool inside, real x, real y)
  signal moved(real x, real y)
  signal clicked()
  // A left press, where it took the label (its own pixels); the pointer then going past the threshold, and the grab
  // ending in a release or being taken away.
  signal pressedAt(real x, real y)
  signal liftStarted()
  signal liftEnded()
  signal liftCanceled()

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
      var p = mouse.mapToItem(null, mouse.mouseX, mouse.mouseY)
      label.hovered(mouse.containsMouse, p.x, p.y)
    }
    onPositionChanged: function (event) {
      var p = mouse.mapToItem(null, event.x, event.y)
      label.moved(p.x, p.y)
    }
    // Only a left press drags: the other buttons are the Dock's own menus.
    drag.target: label.draggable ? label.probe : null
    drag.threshold: DockLabelDrag.THRESHOLD
    onPressed: function (event) {
      label.wasDragged = false
      label.draggable = false
      if (event.button === Qt.LeftButton) label.pressedAt(event.x + body.x, event.y + body.y)
    }
    drag.onActiveChanged: {
      if (mouse.drag.active) {
        label.wasDragged = true
        label.liftStarted()
      } else if (label.wasDragged) {
        label.liftEnded()
      }
    }
    onCanceled: if (label.wasDragged) label.liftCanceled()
    onClicked: if (!label.wasDragged) label.clicked()
  }
}
