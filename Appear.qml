// How a row of a Section comes and goes while the Section opens or folds (DockRows.qml marks the rows: `fresh` for one
// inserted by that change, `leaving` for one it is about to remove). `grow` (0..1) is its length along the bar,
// over DockFold.OPEN_MS; `fade` its opacity, over DockFold.FADE_MS. A row inserted by any other change is there at once.
import QtQuick

QtObject {
  id: appear

  property bool fresh: false
  property bool leaving: false
  property int openMs: 220
  property int fadeMs: 180
  // A fresh row waits for its first frame, so growing from nothing is a change that animates.
  property bool arrived: false
  readonly property bool shown: (!appear.fresh || appear.arrived) && !appear.leaving

  property real grow: appear.shown ? 1 : 0
  property real fade: appear.shown ? 1 : 0

  Behavior on grow { NumberAnimation { duration: appear.openMs; easing.type: Easing.OutCubic } }
  Behavior on fade { NumberAnimation { duration: appear.fadeMs } }

  Component.onCompleted: appear.arrived = true
}
