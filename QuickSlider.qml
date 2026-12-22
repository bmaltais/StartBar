// A row of the Quick Settings flyout: a glyph, a slider and its percentage (docs/SPEC.md "Quick Settings"). The brightness and volume
// rows are this. It sends a change (`changeRequested`, 0..100) at most every SEND_INTERVAL ms while dragging or while a key repeats
// (QuickSettings.dragSend; the last value held back goes out when the interval is over) and once on release; what the system then reports comes back through `value`. The glyph is a button
// when `glyphClickable` (the volume row's mute toggle).
pragma ComponentBehavior: Bound
import QtQuick
import qs.Commons
import "QuickSettings.js" as QuickSettings

Item {
  id: slider

  // What the system reports, 0..100, and the glyph and colours to draw it with.
  property real value: 0
  property string glyph: ""
  property bool glyphClickable: false
  property bool dimmed: false
  property bool focused: false
  property color colText: "white"
  property color colAccent: "blue"
  // Shown instead of `value` from a change until the system answers (or a moment passes), so a held key steps from where it is.
  property real pending: -1
  readonly property real shown: slider.pending >= 0 ? slider.pending : slider.value
  readonly property bool dragging: dragArea.pressed

  signal changeRequested(real percent)
  signal glyphClicked

  implicitHeight: Style.space(40)

  property var throttle: ({ last: -Infinity })

  onValueChanged: {
    if (!slider.dragging) slider.pending = -1
  }

  function request(percent, type) {
    slider.pending = percent
    settle.restart()
    const out = QuickSettings.dragSend(slider.throttle, { type: type, now: Date.now() })
    slider.throttle = out.state
    if (out.send) {
      trailing.stop()
      slider.changeRequested(percent)
    } else {
      trailing.interval = Math.max(1, out.wait)
      trailing.restart()
    }
  }

  // A Left or Right key: one step from what is shown. A held key repeats ~25 times a second, so it is throttled like a drag.
  function step(direction) {
    slider.request(QuickSettings.stepPercent(slider.shown, direction), "move")
  }

  // Sends the value a throttled change held back, once the interval since the last send is over.
  Timer {
    id: trailing
    onTriggered: {
      slider.throttle = { last: Date.now() }
      slider.changeRequested(slider.pending)
    }
  }

  Timer {
    id: settle
    interval: 1500
    onTriggered: slider.pending = -1
  }

  Rectangle {
    anchors.fill: parent
    radius: Math.max(Style.cornerRadius, Style.space(6))
    color: "transparent"
    border.width: slider.focused ? 2 : 0
    border.color: slider.colText
  }

  Item {
    id: glyphBox
    anchors.left: parent.left
    anchors.leftMargin: Style.space(6)
    anchors.verticalCenter: parent.verticalCenter
    width: Style.space(28)
    height: Style.space(28)

    Text {
      textFormat: Text.PlainText
      anchors.centerIn: parent
      text: slider.glyph
      color: Util.alpha(slider.colText, slider.dimmed ? 0.5 : 1)
      font.family: Style.font.family
      font.pixelSize: Style.space(18)
    }

    HoverHandler {
      enabled: slider.glyphClickable
      cursorShape: Qt.PointingHandCursor
    }

    MouseArea {
      anchors.fill: parent
      enabled: slider.glyphClickable
      acceptedButtons: Qt.LeftButton
      onClicked: slider.glyphClicked()
    }
  }

  Text {
    textFormat: Text.PlainText
    id: percentLabel
    anchors.right: parent.right
    anchors.rightMargin: Style.space(8)
    anchors.verticalCenter: parent.verticalCenter
    width: Style.space(40)
    horizontalAlignment: Text.AlignRight
    text: QuickSettings.percentText(slider.shown)
    color: Util.alpha(slider.colText, 0.8)
    font.family: Style.font.family
    font.pixelSize: Style.font.body
  }

  Item {
    id: track
    anchors.left: glyphBox.right
    anchors.leftMargin: Style.space(8)
    anchors.right: percentLabel.left
    anchors.rightMargin: Style.space(8)
    anchors.verticalCenter: parent.verticalCenter
    height: Style.space(20)

    Rectangle {
      id: rail
      anchors.verticalCenter: parent.verticalCenter
      width: parent.width
      height: Style.space(4)
      radius: height / 2
      color: Util.alpha(slider.colText, 0.2)

      Rectangle {
        width: Math.max(0, Math.min(1, slider.shown / 100)) * parent.width
        height: parent.height
        radius: parent.radius
        color: slider.colAccent
        opacity: slider.dimmed ? 0.5 : 1
      }
    }

    Rectangle {
      id: knob
      width: Style.space(14)
      height: width
      radius: width / 2
      anchors.verticalCenter: parent.verticalCenter
      x: Math.max(0, Math.min(1, slider.shown / 100)) * (track.width - width)
      color: slider.colText
    }

    MouseArea {
      id: dragArea
      anchors.fill: parent
      acceptedButtons: Qt.LeftButton
      cursorShape: Qt.PointingHandCursor

      function percentAt(x) {
        return Math.max(0, Math.min(100, Math.round((x - knob.width / 2) / Math.max(1, track.width - knob.width) * 100)))
      }
      onPressed: function (mouse) {
        slider.throttle = { last: -Infinity }
        slider.request(dragArea.percentAt(mouse.x), "move")
      }
      onPositionChanged: function (mouse) {
        if (dragArea.pressed) slider.request(dragArea.percentAt(mouse.x), "move")
      }
      onReleased: function (mouse) {
        slider.request(dragArea.percentAt(mouse.x), "release")
      }
    }
  }
}
