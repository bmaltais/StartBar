// How a flyout (Quick Settings, the tray overflow) comes and goes: it slides in from the Dock's edge with a fade and goes
// out the same way (docs/SPEC.md "The Dock's position"). `progress` (0..1) follows `open` over `durationMs`; `present` is true
// while the flyout is open or still fading out, so the view stays drawn until it is gone, while its input rectangle (the
// view's width and height) follows `open` alone and never blocks a click during the fade. `dx` and `dy` are the offset
// the card is drawn at: away from the screen's centre, as a Preview slides (DockPlacement.slide), shrinking to 0.
import QtQuick
import "DockPlacement.js" as DockPlacement

QtObject {
  id: motion

  property bool open: false
  required property var edge          // DockGeometry.edge()
  property int durationMs: 150        // the Dock's own slide (Service.qml `slideDurationMs`)
  property real distance: 24          // how far from its place the card starts

  property real progress: motion.open ? 1 : 0
  Behavior on progress { NumberAnimation { duration: motion.durationMs; easing.type: Easing.OutCubic } }

  readonly property bool present: motion.open || motion.progress > 0
  readonly property real dx: DockPlacement.slide(motion.edge).x * motion.distance * (1 - motion.progress)
  readonly property real dy: DockPlacement.slide(motion.edge).y * motion.distance * (1 - motion.progress)
}
