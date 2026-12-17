// How far a row is drawn from its slot while an Item is dragged: the rows the ghost has passed step aside by the
// dragged row's own length (DockInteraction.slotShift), whatever kind of row they are (an Item, a label, a split, a
// stack). A transform for the row; at a drop it snaps back with `animated` off, as the rows reorder.
import QtQuick
import "DockInteraction.js" as DockInteraction

Translate {
  id: shift

  // The row's place in the Dock's offsets (DockRows.slotOf), the drag state, the offsets and the spacing between rows.
  property int slot: -1
  property var drag: DockInteraction.initialDrag()
  property var offsets: []
  property real spacing: 0
  property bool vertical: false
  property bool animated: true

  readonly property real target: shift.slot >= 0 && DockInteraction.dragActive(shift.drag)
    ? DockInteraction.slotShift(shift.drag, shift.slot, shift.offsets, shift.spacing) : 0
  property real along: shift.target
  Behavior on along {
    enabled: shift.animated
    NumberAnimation { duration: 150; easing.type: Easing.OutCubic }
  }

  x: shift.vertical ? 0 : shift.along
  y: shift.vertical ? shift.along : 0
}
