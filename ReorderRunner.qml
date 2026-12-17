// Runs the commands of a workspace reorder (DockReorderFlow.js decides what runs next and what to say): reading the
// facts, the renumbering, the layout files, Omarchy's bar. `busy` holds the Dock's rows from the drop until the new order
// has settled; a guard per phase (DockReorderFlow.js) frees them whatever happens. The Pins are the caller's to write (`pins`), as is telling the user
// (`notice`).
import QtQuick
import Quickshell
import Quickshell.Io
import "DockReorderFlow.js" as Flow

Scope {
  id: runner

  // Omarchy's workspaces-merged file, which the facts include.
  property string mergedPath: ""
  property var flow: Flow.initial()
  readonly property bool busy: Flow.busy(runner.flow)
  // The reorder has gone through in Hyprland: the Dock's Sections are about to have other ids.
  property bool reordered: false

  // The Pins follow their workspaces: write `rotateWorkspacePins { path }`. Something to tell the user, in plain words.
  signal pins(var path)
  signal notice(string text)

  function drop(path) {
    if (runner.busy) return
    runner.reordered = false
    runner.send({ type: "drop", path: path })
  }

  // One step of DockReorderFlow.js: keep its state, arm the timers it names, and do what it asks.
  function send(event) {
    var result = Flow.transition(runner.flow, event)
    runner.flow = result.state
    if (typeof result.timers.guard === "number") {
      guard.interval = result.timers.guard
      guard.restart()
    } else if (result.timers.guard === "stop") guard.stop()
    if (result.timers.settle === "start") settle.restart()
    else if (result.timers.settle === "stop") settle.stop()
    for (let i = 0; i < result.effects.length; i++) runner.run(result.effects[i])
  }

  function run(effect) {
    if (effect.type === "read") facts.start(Flow.factsCommand(effect.path, runner.mergedPath))
    else if (effect.type === "reorder") renumber.start(effect.argv)
    else if (effect.type === "pins") {
      runner.reordered = true
      runner.pins(effect.path)
    } else if (effect.type === "layouts") layouts.start(effect.argv)
    else if (effect.type === "refresh") refresh.start(Flow.refreshCommand())
    else if (effect.type === "notice") runner.notice(effect.text)
    else if (effect.type === "abort") {
      facts.running = false
      renumber.running = false
      layouts.running = false
      refresh.running = false
    }
  }

  // The guard of the phase the flow is in (its interval is set when it is started).
  Timer {
    id: guard
    onTriggered: runner.send({ type: "timeout" })
  }

  Timer {
    id: settle
    interval: Flow.SETTLE_MS
    onTriggered: runner.send({ type: "settled" })
  }

  // One command at a time: `start(argv)` runs it, and `finished(text)` says what it printed once it has ended.
  component Step: Process {
    id: step
    signal finished(string text)
    function start(argv) {
      step.command = argv
      step.running = true
    }
    stdout: StdioCollector {
      onStreamFinished: step.finished(this.text)
    }
  }

  Step {
    id: facts
    onFinished: function (text) { runner.send({ type: "facts", text: text }) }
  }

  Step {
    id: renumber
    onFinished: function (text) { runner.send({ type: "ran", text: text }) }
  }

  Step {
    id: layouts
    onFinished: function (text) {
      var line = Flow.lastLine(text)
      runner.send({ type: "layouts", ok: line === "ok", detail: line.indexOf("error: ") === 0 ? line.slice(7) : "" })
    }
  }

  Step {
    id: refresh
    onFinished: runner.send({ type: "refreshed" })
  }
}
