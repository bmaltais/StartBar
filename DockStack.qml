// A folded Section on the Dock: up to three of its icons overlapping, the first in front (docs/SPEC.md "Workspace
// Sections"). Each icon is 0.82 of the icon size, offset along the bar and a little up across it (DockGeometry.stack*);
// a row of dots counts the Windows running in it. Hovering it asks for the Section to open (DockFold.js decides),
// clicking goes to the workspace.
pragma ComponentBehavior: Bound
import QtQuick
import "DockGeometry.js" as DockGeometry

Item {
  id: stack

  // The Items shown, at most three, the front one first.
  property var items: []
  property string position: "bottom"
  property bool vertical: false
  // Along the bar (DockGeometry.slotLength) and across it, and the size the Dock draws its icons at.
  property real length: 0
  property real thickness: 0
  property real iconSize: 32
  // The icon's place in an Item of this Dock (DockGeometry.slot) and the gap to its dots.
  property real iconTop: 0
  property real iconOffset: 0
  property real dotGap: 2
  property real cornerRadius: 4
  property string fontFamily: ""
  property real letterSize: 14
  property color foreground: "white"
  property color muted: "gray"
  property color accent: "white"
  // From Service.qml: an Item's icon file ("" when none yet), whether it gets a Letter Tile, and the tile's letter.
  property var iconOf: function (item) { return "" }
  property var tileOf: function (item) { return false }
  property var letterOf: function (item) { return "" }
  // Opening and closing (Appear.qml), as a share of the length.
  property real grow: 1
  property real fade: 1

  signal hovered(bool inside, real x, real y)
  signal moved(real x, real y)
  signal clicked()

  readonly property real small: DockGeometry.stackSmall(stack.iconSize)
  readonly property real step: DockGeometry.stackStep(stack.iconSize)
  readonly property real rise: DockGeometry.stackRise(stack.iconSize)
  readonly property bool lit: mouse.containsMouse
  // One dot for each Window running in the Section, three at most; the accent pill leads when one of them is active.
  readonly property int running: {
    var n = 0
    for (let i = 0; i < stack.items.length; i++) n += stack.items[i].kind === "pin" ? (stack.items[i].count || 0) : (stack.items[i].count || 1)
    return Math.min(n, 3)
  }
  readonly property bool anyActive: {
    for (let i = 0; i < stack.items.length; i++) if (stack.items[i].active) return true
    return false
  }

  width: stack.vertical ? stack.thickness : stack.length * stack.grow
  height: stack.vertical ? stack.length * stack.grow : stack.thickness
  opacity: stack.fade

  Rectangle {
    anchors.fill: parent
    radius: stack.cornerRadius
    color: Qt.rgba(stack.foreground.r, stack.foreground.g, stack.foreground.b, 0.12)
    visible: stack.lit
  }

  Repeater {
    model: stack.items

    Item {
      id: slot
      required property var modelData
      required property int index
      // The front icon is lowest on a row (or nearest the inside on a column); the ones behind rise by `rise` each.
      readonly property real across: stack.vertical
        ? (stack.thickness - stack.small) / 2 + stack.iconOffset - slot.index * stack.rise
        : stack.iconTop + (stack.iconSize - stack.small) / 2 - slot.index * stack.rise
      x: stack.vertical ? slot.across : slot.index * stack.step
      y: stack.vertical ? slot.index * stack.step : slot.across
      z: -slot.index
      width: stack.small
      height: stack.small

      Image {
        visible: source.toString() !== ""
        anchors.fill: parent
        fillMode: Image.PreserveAspectFit
        asynchronous: true
        sourceSize.width: width * Screen.devicePixelRatio
        sourceSize.height: height * Screen.devicePixelRatio
        source: stack.iconOf(slot.modelData)
      }

      Rectangle {
        visible: stack.tileOf(slot.modelData)
        anchors.fill: parent
        radius: stack.cornerRadius
        color: stack.muted

        Text {
          textFormat: Text.PlainText
          anchors.centerIn: parent
          text: stack.letterOf(slot.modelData)
          color: stack.foreground
          font.family: stack.fontFamily
          font.pixelSize: stack.letterSize
        }
      }
    }
  }

  Grid {
    id: dots
    visible: stack.running > 0
    columns: stack.vertical ? 1 : 3
    spacing: 3
    readonly property var place: DockGeometry.dots(stack.position, stack.vertical ? stack.thickness : stack.length,
      stack.vertical ? { y: 0, height: stack.length } : { y: stack.iconTop, height: stack.iconSize },
      { width: dots.width, height: dots.height }, stack.dotGap)
    x: dots.place.x
    y: dots.place.y

    Repeater {
      model: stack.running

      Rectangle {
        required property int index
        readonly property bool lead: index === 0 && stack.anyActive
        readonly property real extent: lead ? 16 : 6
        width: stack.vertical ? 3 : extent
        height: stack.vertical ? extent : 3
        radius: 1.5
        color: lead ? stack.accent : stack.foreground
      }
    }
  }

  MouseArea {
    id: mouse
    anchors.fill: parent
    hoverEnabled: true
    cursorShape: Qt.PointingHandCursor
    onContainsMouseChanged: {
      var p = stack.mapToItem(null, mouse.mouseX, mouse.mouseY)
      stack.hovered(mouse.containsMouse, p.x, p.y)
    }
    onPositionChanged: function (event) {
      var p = stack.mapToItem(null, event.x, event.y)
      stack.moved(p.x, p.y)
    }
    onClicked: stack.clicked()
  }
}
