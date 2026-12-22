// The Quick Settings flyout (docs/SPEC.md "Quick Settings"; ADR 0005): a card above the Dock's end block with a 3-column grid of
// tiles (Wi-Fi with the network's name under it, Bluetooth, Do Not Disturb), then a brightness row (only with a backlight), a
// volume row (the speaker is the mute toggle) and, with a battery, a footer. It shows only what the machine has, as
// QuickSettings.tiles and rows say. It is an Item of the panel, like the Start menu, not a window: the panel claims the
// keyboard while it is open (Service.qml) and this Item takes the focus.
//
// It reads `quick` (QuickSettingsState.qml) and changes things only through `quick.run(name, value)`, which runs the one argv
// QuickSettings.command builds. Colours come in as properties from the panel's palette; nothing here reaches for the theme.
// Keys: Tab and the arrows move (QuickSettings.moveFocus), Space or Return switch the focused tile (or mute on the volume row),
// Left and Right on a slider step it 5 %, Escape closes.
pragma ComponentBehavior: Bound
import QtQuick
import QtQuick.Effects
import qs.Commons
import "QuickSettings.js" as QuickSettings
import "DockPlacement.js" as DockPlacement

Item {
  id: view

  // QuickSettingsState.qml's object, null while it is not loaded.
  property var quick: null
  property bool open: false
  property int motionMs: 150          // the slide in and out (FlyoutMotion.qml)
  required property var edge          // DockGeometry.edge(): which edge of the screen the Dock is on
  required property real panelWidth
  required property real panelHeight
  property var block: ({ x: 0, y: 0, width: 0, height: 0 })  // the Dock's end block (the Status button and the clock)
  property real barHeight: 0
  property real margin: 0
  property real gap: 0
  // The panel's palette: the card, its text, the accent and the text on the accent.
  property color colSurface: "black"
  property color colText: "white"
  property color colAccent: "blue"
  property color colOnAccent: "black"
  property int cardRadius: 8
  property int shadowSize: 14

  signal closeRequested

  readonly property int pad: Style.space(14)
  readonly property int columns: 3
  readonly property var tileNames: QuickSettings.tiles(view.quick)
  readonly property var rowNames: QuickSettings.rows(view.quick)
  readonly property bool empty: view.tileNames.length === 0 && view.rowNames.length === 0
  // The keyboard's order: the tiles, then the sliders.
  readonly property var order: view.tileNames.map(function (name) { return { id: name, kind: "tile" } })
    .concat(view.rowNames.filter(function (name) { return name === "brightness" || name === "volume" })
      .map(function (name) { return { id: name, kind: "slider" } }))
  // The focused id, "" until a key is pressed; the ring is drawn only then.
  property string current: ""

  // The card's size always; this Item's own size (the panel's input region) only while open, so a flyout fading out takes no click.
  readonly property real cardWidth: Style.space(360)
  readonly property real cardHeight: content.implicitHeight + view.pad * 2
  width: view.open ? view.cardWidth : 0
  height: view.open ? view.cardHeight : 0
  visible: motion.present
  focus: view.open

  FlyoutMotion {
    id: motion
    open: view.open
    edge: view.edge
    durationMs: view.motionMs
  }

  readonly property var place: DockPlacement.quickSettings({
    edge: view.edge,
    block: view.block,
    size: { width: view.cardWidth, height: view.cardHeight },
    panel: { width: view.panelWidth, height: view.panelHeight },
    barHeight: view.barHeight,
    margin: view.margin,
    gap: view.gap,
  })
  x: view.place.x
  y: view.place.y

  onOpenChanged: {
    view.current = ""
    if (view.open) Qt.callLater(function () { view.forceActiveFocus() })
  }

  // What a click or a key on a tile does.
  function toggle(name) {
    if (!view.quick) return
    const action = QuickSettings.tileAction(name, view.quick)
    if (action) view.quick.run(action.name, action.value)
  }

  function mute() {
    if (view.quick) view.quick.run("mute")
  }

  function setLevel(name, percent) {
    const value = QuickSettings.sliderValue(name, percent)
    if (view.quick && value !== null) view.quick.run(name, value)
  }

  Keys.onPressed: function (event) {
    const names = {}
    names[Qt.Key_Tab] = "Tab"
    names[Qt.Key_Backtab] = "Backtab"
    names[Qt.Key_Up] = "Up"
    names[Qt.Key_Down] = "Down"
    names[Qt.Key_Left] = "Left"
    names[Qt.Key_Right] = "Right"
    const key = names[event.key]
    event.accepted = true
    if (event.key === Qt.Key_Escape) {
      view.closeRequested()
    } else if (key !== undefined) {
      const onSlider = view.current === "brightness" || view.current === "volume"
      if (onSlider && (key === "Left" || key === "Right")) {
        (view.current === "volume" ? volumeRow : brightnessRow).step(key === "Left" ? -1 : 1)
      } else {
        view.current = QuickSettings.moveFocus(view.order, view.current, key, view.columns)
      }
    } else if (event.key === Qt.Key_Space || event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
      if (view.current === "volume") view.mute()
      else if (view.current !== "" && view.current !== "brightness") view.toggle(view.current)
    } else {
      event.accepted = false
    }
  }

  RectangularShadow {
    anchors.fill: card
    radius: card.radius
    blur: view.shadowSize
    offset.y: Style.space(4)
    color: Qt.rgba(0, 0, 0, 0.6)
  }

  Rectangle {
    id: card
    x: motion.dx
    y: motion.dy
    width: view.cardWidth
    height: view.cardHeight
    opacity: motion.progress
    radius: view.cardRadius
    color: view.colSurface
    border.width: Style.normalBorderWidth
    border.color: Util.alpha(view.colText, 0.12)

    // A click inside the card is the card's: the dismiss catcher behind it is not reached.
    MouseArea {
      anchors.fill: parent
      acceptedButtons: Qt.LeftButton | Qt.RightButton | Qt.MiddleButton
    }

    Column {
      id: content
      x: view.pad
      y: view.pad
      width: parent.width - view.pad * 2
      spacing: Style.space(10)

      Grid {
        visible: view.tileNames.length > 0
        width: parent.width
        columns: view.columns
        spacing: Style.space(8)

        Repeater {
          model: view.tileNames

          QuickTile {
            id: tile
            required property string modelData
            width: (parent.width - Style.space(8) * (view.columns - 1)) / view.columns
            label: QuickSettings.tileLabel(tile.modelData)
            sub: QuickSettings.tileSub(tile.modelData, view.quick)
            glyph: QuickSettings.tileGlyph(tile.modelData, view.quick)
            on: QuickSettings.tileOn(tile.modelData, view.quick)
            focused: view.current === tile.modelData
            colText: view.colText
            colAccent: view.colAccent
            colOnAccent: view.colOnAccent
            onClicked: view.toggle(tile.modelData)
          }
        }
      }

      QuickSlider {
        id: brightnessRow
        visible: view.rowNames.indexOf("brightness") >= 0
        width: parent.width
        value: view.quick ? view.quick.backlight : 0
        glyph: QuickSettings.GLYPH.brightness
        focused: view.current === "brightness"
        colText: view.colText
        colAccent: view.colAccent
        onChangeRequested: function (percent) { view.setLevel("brightness", percent) }
      }

      QuickSlider {
        id: volumeRow
        visible: view.rowNames.indexOf("volume") >= 0
        width: parent.width
        value: view.quick ? Math.max(0, view.quick.volume) * 100 : 0
        glyph: QuickSettings.volumeGlyph(view.quick ? view.quick.volume : -1, view.quick ? view.quick.muted : false)
        glyphClickable: true
        dimmed: view.quick ? view.quick.muted : false
        focused: view.current === "volume"
        colText: view.colText
        colAccent: view.colAccent
        onChangeRequested: function (percent) { view.setLevel("volume", percent) }
        onGlyphClicked: view.mute()
      }

      Row {
        visible: view.rowNames.indexOf("battery") >= 0
        width: parent.width
        height: Style.space(28)
        spacing: Style.space(10)

        Text {
          textFormat: Text.PlainText
          anchors.verticalCenter: parent.verticalCenter
          text: view.quick ? QuickSettings.batteryGlyph(view.quick.batteryPercent, view.quick.charging) : ""
          color: view.colText
          font.family: Style.font.family
          font.pixelSize: Style.space(18)
        }

        Text {
          textFormat: Text.PlainText
          anchors.verticalCenter: parent.verticalCenter
          text: view.quick ? QuickSettings.percentText(view.quick.batteryPercent) : ""
          color: view.colText
          font.family: Style.font.family
          font.pixelSize: Style.font.body
        }

        Text {
          textFormat: Text.PlainText
          anchors.verticalCenter: parent.verticalCenter
          visible: !!(view.quick && view.quick.charging)
          text: "Charging"
          color: Util.alpha(view.colText, 0.7)
          font.family: Style.font.family
          font.pixelSize: Style.font.caption
        }
      }

      Text {
        textFormat: Text.PlainText
        visible: view.empty
        width: parent.width
        horizontalAlignment: Text.AlignHCenter
        text: "Nothing to control here"
        color: Util.alpha(view.colText, 0.7)
        font.family: Style.font.family
        font.pixelSize: Style.font.body
      }
    }
  }
}
