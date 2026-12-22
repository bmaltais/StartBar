// What Quick Settings knows about the machine, read only (docs/SPEC.md "Quick Settings"; ADR 0005). Service.qml loads it
// through a Loader that is active only while `showQuickSettings` is on, and it is the only file that imports Quickshell's
// networking, Bluetooth, PipeWire and UPower modules: a module a Quickshell update removes fails this Loader and nothing else.
//
// Reads happen in process (the properties follow the system by themselves) except Do Not Disturb and the brightness, which
// are read by a command when `refresh()` runs, and only when the tool is there. Nothing is written in process: `run` executes
// the one argv QuickSettings.command builds for a name, or nothing. A test keeps `.volume =`, `.muted =` and the like out of
// this file (test/quickSettings.test.js).
import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Networking
import Quickshell.Bluetooth
import Quickshell.Services.Pipewire
import Quickshell.Services.UPower
import "QuickSettings.js" as QuickSettings

QtObject {
  id: state

  // Network: the Wi-Fi device (the connected one when there are several), a wired link, the joined network's name and signal
  // (0..1; -1 when not joined).
  readonly property var devices: Networking.devices ? Networking.devices.values : []
  readonly property var wifiDevice: state.findDevice(DeviceType.Wifi)
  readonly property var wiredDevice: state.findDevice(DeviceType.Wired)
  readonly property var joined: state.findJoined(state.wifiDevice)
  readonly property bool wifiPresent: !!state.wifiDevice
  readonly property bool wifiOn: Networking.wifiEnabled
  readonly property bool wired: !!(state.wiredDevice && state.wiredDevice.connected)
  // A strength of 0 on a joined network, and a device that says it is connected while no network object is (a hidden SSID, an
  // OWE transition), read as half strength: unknown, not the weakest bar (QuickSettings.wifiSignal).
  readonly property real signalStrength: QuickSettings.wifiSignal(state.joined, state.joined ? state.joined.signalStrength : -1, !!(state.wifiDevice && state.wifiDevice.connected))
  readonly property string ssid: state.joined && state.joined.name ? String(state.joined.name).substring(0, 64) : ""

  // Bluetooth.
  readonly property bool btPresent: !!Bluetooth.defaultAdapter
  readonly property bool btOn: !!(Bluetooth.defaultAdapter && Bluetooth.defaultAdapter.enabled)

  // Sound: the default output. -1 volume while there is none.
  readonly property var sink: Pipewire.defaultAudioSink
  readonly property bool volumePresent: !!(state.sink && state.sink.audio)
  readonly property real volume: state.volumePresent ? state.sink.audio.volume : -1
  readonly property bool muted: state.volumePresent && state.sink.audio.muted

  // Battery: UPower's display device, present only on a machine with a battery.
  readonly property var battery: UPower.displayDevice
  readonly property bool batteryPresent: !!(state.battery && state.battery.isPresent)
  readonly property int batteryPercent: state.batteryPresent ? Math.round(Number(state.battery.percentage || 0) * 100) : -1
  readonly property bool charging: state.batteryPresent && state.battery.state === UPowerDeviceState.Charging

  // Read by commands in refresh(): Do Not Disturb (1 on, 0 off, -1 unknown) and the backlight's percentage (-1 none).
  property int dnd: -1
  property int backlight: -1

  function findDevice(type) {
    const list = state.devices || []
    let fallback = null
    for (let i = 0; i < list.length; i++) {
      const device = list[i]
      if (!device || device.type !== type) continue
      if (device.connected) return device
      if (!fallback) fallback = device
    }
    return fallback
  }

  function findJoined(device) {
    const list = device && device.networks ? device.networks.values : []
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].connected) return list[i]
    }
    return null
  }

  // Runs the change `name` stands for (QuickSettings.command's table), or nothing for a name or value that is not in it, and
  // reads Do Not Disturb and the brightness again a moment later.
  function run(name, value) {
    const argv = QuickSettings.command(name, value)
    if (!argv) return
    Quickshell.execDetached(argv)
    state.settle.restart()
  }

  // Reads Do Not Disturb and the brightness. Called when Quick Settings opens and after a change.
  function refresh() {
    if (!state.dndRead.running) state.dndRead.running = true
    if (!state.backlightProbe.running) state.backlightProbe.running = true
  }

  property Timer settle: Timer {
    interval: 400
    onTriggered: state.refresh()
  }

  // The tools are read-only here. `omarchy-shell notifications isDnd` answers "on" or "off".
  property Process dndRead: Process {
    // `timeout` so a hung omarchy-shell cannot keep `running` true and stop every later refresh (2 s, then killed).
    command: ["timeout", "-k", "1", "2", "omarchy-shell", "notifications", "isDnd"]
    stdout: StdioCollector {
      onStreamFinished: state.dnd = QuickSettings.parseDnd(text)
    }
    onExited: function (code) {
      if (code !== 0) state.dnd = -1
    }
  }

  // brightnessctl is run only when the machine has a backlight, so a desktop never starts it.
  property Process backlightProbe: Process {
    command: ["ls", "/sys/class/backlight"]
    stdout: StdioCollector {
      onStreamFinished: {
        if (text.trim() !== "") {
          if (!state.brightnessRead.running) state.brightnessRead.running = true
        } else {
          state.backlight = -1
        }
      }
    }
  }

  property Process brightnessRead: Process {
    command: ["timeout", "-k", "1", "2", "brightnessctl", "-m", "-c", "backlight"]
    stdout: StdioCollector {
      onStreamFinished: state.backlight = QuickSettings.parseBrightness(text)
    }
    onExited: function (code) {
      if (code !== 0) state.backlight = -1
    }
  }

  // PipeWire only reports a node's volume and mute while something tracks it.
  property PwObjectTracker tracker: PwObjectTracker {
    objects: state.sink ? [state.sink] : []
  }
}
