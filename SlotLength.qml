// A row's length along the bar, from its slot in the Dock's offsets (DockGeometry.slotOffsets). A row that is going has
// no slot any more and keeps the length it last had, so it can shrink away from there (Appear.qml).
import QtQuick

QtObject {
  id: slotLength

  // The row's place in `offsets` (DockRows.slotOf), -1 when it has none, and the Dock's offsets.
  property int slot: -1
  property var offsets: []
  property bool leaving: false
  property real known: 0

  readonly property real along: slotLength.offsets[slotLength.slot] ? slotLength.offsets[slotLength.slot].length : slotLength.known
  onAlongChanged: if (!slotLength.leaving) slotLength.known = slotLength.along
}
