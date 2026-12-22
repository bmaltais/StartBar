// What the tray overflow knows about the system tray, and the only way it acts on an item (docs/SPEC.md "Tray overflow"; ADR 0006).
// Service.qml loads it through a Loader that is active only while `showTray` is on, and it is the only file that imports
// Quickshell's SystemTray module: a Quickshell update that drops the module fails this Loader and nothing else.
//
// `items` is Quickshell's list of StatusNotifier items, less the Passive ones (TrayOverflow.visibleItems); it follows the system by
// itself. Acting is `run`: an item's own methods (activate, secondaryActivate, display, scroll) or, for an item with no menu to
// read, the one command TrayOverflow.contextMenuCommand builds. Nothing else here or in the view writes to an item, apart from a
// menu entry's own `triggered()` (TrayMenu.qml). The icon names and titles of an item are the app's own strings: the view draws
// them as images and plain text and never runs them.
import QtQuick
import Quickshell
import Quickshell.Services.SystemTray
import "TrayOverflow.js" as TrayOverflow

QtObject {
  id: state

  readonly property var items: TrayOverflow.visibleItems(SystemTray.items ? SystemTray.items.values : [], Status.Passive)

  // `action` is TrayOverflow.pressAction's answer for a click, "display" (the app draws its menu at x, y of `window`) or
  // "contextMenu" (ask an item that publishes no menu to draw its own).
  function run(item, action, window, x, y) {
    if (!item) return
    if (action === "activate") item.activate()
    else if (action === "secondaryActivate") item.secondaryActivate()
    else if (action === "display") item.display(window, x, y)
    else if (action === "contextMenu") {
      const argv = TrayOverflow.contextMenuCommand(item)
      if (argv) Quickshell.execDetached(argv)
    }
  }

  function scroll(item, delta) {
    if (item && delta !== 0) item.scroll(delta, false)
  }
}
