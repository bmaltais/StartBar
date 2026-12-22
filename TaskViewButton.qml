// The Task View button after the Start button (`showTaskView` with a `taskViewCommand`; docs/SPEC.md "Task View button"; vocabulary in
// CONTEXT.md): one Task View glyph that runs the command when clicked. It draws what it is given and runs nothing itself: Service.qml
// runs the command (StartMenuActions.shellArgv, as the Start button does) when `clicked` fires. The hover look is the Start
// button's; a right click is not taken, so it reaches the bar and opens the Bar menu as anywhere else. It has no tooltip, like the
// Start button.
pragma ComponentBehavior: Bound
import QtQuick

Rectangle {
  id: button

  // Nerd Font (Material Design) "window restore": two overlapping windows.
  readonly property string glyph: "\u{F05B2}"
  property color fg: "white"
  // The hover fill's colour (the Start button's: the foreground at 12%); a press is darker.
  property color hoverFill: "gray"
  property color pressFill: "gray"
  property string fontFamily: ""
  // False while hidden, so a hover that was in progress when the button hid is let go (the bar's reveal flag is cleared).
  readonly property bool hovered: hoverHandler.hovered && button.visible

  signal clicked

  radius: 4
  color: mouse.pressed ? button.pressFill : (hoverHandler.hovered ? button.hoverFill : "transparent")

  Text {
    textFormat: Text.PlainText
    anchors.centerIn: parent
    color: button.fg
    font.family: button.fontFamily
    font.pixelSize: Math.round(button.width * 0.6)
    text: button.glyph
  }

  // A HoverHandler beside the MouseArea, as the Start button has: the MouseArea alone would take hover from the bar's own handler.
  HoverHandler {
    id: hoverHandler
    cursorShape: Qt.PointingHandCursor
  }

  MouseArea {
    id: mouse
    anchors.fill: parent
    acceptedButtons: Qt.LeftButton
    onClicked: button.clicked()
  }
}
