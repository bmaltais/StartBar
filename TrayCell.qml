// One icon of the tray overflow (TrayView.qml): a StatusNotifier item's icon in a square, a hover fill, and its clicks. It draws
// the item's icon through Quickshell's own image provider (TrayOverflow.iconSource lets nothing else load) and paints a symbolic
// icon in the text colour so it shows on any theme, as Omarchy's tray does. It acts on nothing: it reports the button that was
// clicked and the wheel's delta, and the view decides (TrayOverflow.pressAction).
pragma ComponentBehavior: Bound
import QtQuick
import QtQuick.Effects
import "TrayOverflow.js" as TrayOverflow

Item {
  id: cell

  // The SystemTrayItem.
  property var item: null
  property color colText: "white"
  property color colHover: "gray"
  property int iconSize: 16

  // `button` is "left", "middle" or "right".
  signal clicked(string button)
  signal scrolled(int delta)

  readonly property string source: TrayOverflow.iconSource(cell.item ? cell.item.icon : "")
  readonly property bool symbolic: TrayOverflow.iconSymbolic(cell.item ? cell.item.icon : "")

  Rectangle {
    anchors.fill: parent
    radius: Math.min(width, height) / 5
    color: cell.colHover
    opacity: mouse.containsMouse ? 1 : 0
  }

  Image {
    id: icon
    anchors.centerIn: parent
    width: cell.iconSize
    height: cell.iconSize
    fillMode: Image.PreserveAspectFit
    // Decoded at physical pixels, so a PNG is not upscaled on a HiDPI screen.
    sourceSize.width: Math.round(cell.iconSize * Screen.devicePixelRatio)
    sourceSize.height: Math.round(cell.iconSize * Screen.devicePixelRatio)
    source: cell.source
    // A symbolic icon is a mask for the text colour; it is drawn by the effect below.
    visible: !cell.symbolic
    layer.enabled: cell.symbolic
  }

  Rectangle {
    anchors.fill: icon
    color: cell.colText
    visible: cell.symbolic
    layer.enabled: cell.symbolic
    layer.effect: MultiEffect {
      maskEnabled: true
      maskSource: icon
      maskThresholdMin: 0.5
      maskSpreadAtMin: 1.0
    }
  }

  MouseArea {
    id: mouse
    anchors.fill: parent
    hoverEnabled: true
    cursorShape: Qt.PointingHandCursor
    acceptedButtons: Qt.LeftButton | Qt.RightButton | Qt.MiddleButton
    onClicked: function (event) {
      cell.clicked(event.button === Qt.RightButton ? "right" : (event.button === Qt.MiddleButton ? "middle" : "left"))
    }
    onWheel: function (wheel) { cell.scrolled(wheel.angleDelta.y) }
  }
}
