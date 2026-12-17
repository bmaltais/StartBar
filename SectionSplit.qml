// The thin divider between a workspace's Pins and the Windows running there.
import QtQuick

Item {
  id: split

  property bool vertical: false
  property real length: 0
  property real thickness: 0
  property real iconSize: 32
  property color color: "white"

  width: split.vertical ? split.thickness : split.length
  height: split.vertical ? split.length : split.thickness

  Rectangle {
    anchors.centerIn: parent
    width: split.vertical ? Math.round(split.iconSize * 0.6) : 1
    height: split.vertical ? 1 : Math.round(split.iconSize * 0.6)
    color: split.color
    opacity: 0.5
  }
}
