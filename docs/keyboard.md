# Keyboard and commands

StartBar binds a few **Command keys** itself, anywhere on the desktop, and answers commands you can bind to other keys yourself in your Hyprland configuration.

[README](../README.md) · [Open Start on a Super tap](#open-start-on-a-super-tap) · [Snap layouts](snap-layouts.md) · [Windows and monitors](windows-and-monitors.md) · [Settings reference](SETTINGS.md)

## Command keys

These are bound at runtime, with no configuration of yours, and bound again after a Hyprland reload.

| Command | Does | Default key |
|---|---|---|
| `snapPicker` | Opens the snap picker for the active window, under the pointer ([details](snap-layouts.md#from-the-keyboard-superz)); Escape closes it | Super+Z, only while **Snap layouts** is on |
| `showDesktop` | Hides every window on every monitor; again to bring them back ([details](windows-and-monitors.md#show-desktop)) | Super+D |
| `startMenu` | Toggles the Start menu on the focused monitor | none |
| `quickSettings` | Toggles Quick Settings on the focused monitor; `closeQuickSettings` closes it. Only while **Quick Settings** (`showQuickSettings`) is on | none |
| `tray` | Toggles the tray overflow on the focused monitor; `closeTray` closes it. Only while **Tray overflow** (`showTray`) is on | none |
| `settings` | Opens the settings window on the focused monitor | none |

Change or clear a key in the settings window, on the **Keyboard** page, **Commands**: click the row and press the key, such as `Ctrl+U` or `Super+Shift+F5`. It needs Super, Ctrl or Alt (Shift alone would take capital letters from every app). **Backspace** clears the row, **Escape** cancels. While a row waits for a key, StartBar lets go of its own keys, so you can press one it uses.

- A key already bound by you or by Omarchy always wins: StartBar does not bind it, and the row says what holds it ("Taken by ..."). So a Super+Z or Super+D bind of your own keeps working, and nothing fires twice.
- Two commands on one key: the first in the table keeps it.
- The keys are saved as `keySnapPicker`, `keyShowDesktop`, `keyStartMenu`, `keyQuickSettings`, `keyTray` and `keySettings`, as text such as `super+z` or `ctrl+u` ([SETTINGS.md](SETTINGS.md)). A key you never touched uses its default; an empty value leaves the command unbound.

## Open Start on a Super tap

Off by default. Turn on **Open Start on a Super tap** (settings window, Start menu page; `startOnSuperTap` in [SETTINGS.md](SETTINGS.md)) and a bare tap of the Super key, either one, toggles the Start menu on the focused monitor, as on Windows. With another `startCommand` it runs that command, like the `startMenu` command does.

A tap is Super pressed and released with nothing else done in between. These are not taps, and open nothing:

- Super with another key: Super+V (then Enter into the clipboard picker), Super+E, Super+Shift+S, even when a picker opens and swallows the release of the other key.
- Super with the mouse: a drag (Super+left button), a resize (Super+right button) or the wheel (Super+scroll).
- Super held while the active window moved or resized, however that happened (a snap, a script): the same window in another place or size when Super comes up.

A tap with the pointer moved, or held for a long time with nothing else, still opens it. A hold that never ends (a lock screen took the release) is forgotten after 10 seconds.

How it works: the tap cannot be told from a chord by a key binding alone, so StartBar loads a small Lua file, `SuperTap.lua`, into Hyprland while the setting is on. It listens to the key events (it reads key codes only to see whether anything besides Super was pressed, keeps none and sends nothing anywhere) and binds the release of Super_L and Super_R, plus a do-nothing twin on each Super+mouse chord that only marks the hold; it does not consume any of those events, so every app and Omarchy's own binds see them as before. One function, `tracker:release`, decides whether a hold was a chord. A Hyprland reload throws the Lua state away and StartBar starts it again; turning the setting off takes it down (like the Command keys, it is left in place if the plugin is switched off, until the next reload).

- A Super key that another binding already holds (yours, Omarchy's, or another tool's, with any modifier) is not taken, and the row says what holds it ("Taken by ..."). The other Super key still works.
- It lets go while a Command key row of the settings window waits for a key, like the Command keys.
- The binds show in Omarchy's keybinding menu as "StartBar: Start menu on Super tap" and run nothing from there.

### For tools that bind the Super tap themselves

A tool of your own that also opens the Start menu on a Super tap (omadows does) would toggle it twice, so it opens and closes at once. The contract between the two:

1. **StartBar defers to a bind that is already there.** If the tool's bind on `SUPER + Super_L` or `SUPER + Super_R` exists when StartBar looks (at start, on a settings change, after a reload), StartBar leaves that key alone and the setting's row says "Taken by <the bind's description>". So the tool's bind wins whenever it is loaded.
2. **The tool defers to the setting.** When it loads (at every Hyprland config load), the tool reads `startOnSuperTap` in StartBar's entry in `~/.config/omarchy/shell.json` (`plugins[]`, `id` `io.github.bmaltais.startbar`; `true` is on, absent or anything else is off). When it is `true` the tool binds neither Super key and listens to no key events for the tap. When it is off, absent, or StartBar is not installed, the tool binds as it does without StartBar.
3. The handoff is complete at the next config load: turning the setting on while the tool's bind is loaded leaves the tool's tap working until the next reload (StartBar says "Taken by ..."), and turning it off leaves no tap until the tool's next load. Nothing fires twice in either case.

## Other commands

Run `omarchy-shell io.github.bmaltais.startbar <command>`, for example from your own binding:

| Command | Does |
|---|---|
| `startMenu`, `closeStartMenu` | Toggle, close the Start menu |
| `quickSettings`, `closeQuickSettings` | Toggle, close Quick Settings on the focused monitor (only while `showQuickSettings` is on) |
| `tray`, `closeTray` | Toggle, close the tray overflow on the focused monitor (only while `showTray` is on) |
| `settings`, `closeSettings` | Open, close the settings window |
| `showDesktop` | Toggle show desktop |
| `snapPicker`, `closeSnapPicker` | Toggle, close the snap picker (the Command key only opens it) |

## Keys in Quick Settings

While the flyout is open it holds the keyboard.

| Key | Does |
|---|---|
| Tab, Shift+Tab | Step through the tiles, then the brightness and volume rows |
| ← → ↑ ↓ | Move across the tiles and down to the sliders |
| Space, Return | Switch the focused tile; on the volume row, mute or unmute |
| ← → on a slider | Change it by 5 % |
| Escape | Close |

## Keys in the tray overflow

While the flyout is open it holds the keyboard.

| Key | Does |
|---|---|
| Escape | Go back one menu level; from the icons, close |

The icons are for the mouse (there is no arrow-key movement across them yet).

## Keys in the picker

While the picker is open it holds the keyboard.

| Key | Does |
|---|---|
| 1–9 | Choose a layout |
| ← → | Step through the layout's zones |
| ↑ ↓ | Move a row |
| Return, Space | Apply the selected zone |
| M | Open the monitor map (more than one monitor); ← → then Return sends the window there |
| Escape | Close the map, then the picker |

### Window keys

A key pressed in the picker can act on the window straight away and close the picker. These are the defaults:

| Key | Action | For |
|---|---|---|
| F | Maximize (toggle) | any window |
| X | Full screen (toggle) | any window |
| T | Float or tile | any window |
| C | Center | floating |
| P | Pin on top | floating |
| S | Move to scratchpad | any window |
| H J K L | Move left, down, up, right | tiled |
| none | Close window | any window |

A key the window does not offer does nothing.

### Choose your own keys

Each action has a row in the settings window (Keyboard page, **In the snap picker**). Click it and press the key you want, with any Ctrl, Alt, Shift or Super: a letter, an arrow, `Ctrl+M`, `F5`. **Backspace** clears the row, **Escape** cancels.

- A key you bind wins over the picker's own use of it, so you can give an arrow or a digit a new job. Escape cannot be bound.
- Two actions on one key: the first in the table above keeps it.
- Close window has no key until you give it one.

The keys are saved as `snapKeyMaximize`, `snapKeyFullscreen`, `snapKeyFloat`, `snapKeyCenter`, `snapKeyPin`, `snapKeyScratchpad`, `snapKeyMoveLeft`, `snapKeyMoveDown`, `snapKeyMoveUp`, `snapKeyMoveRight` and `snapKeyClose`, as text such as `f`, `up` or `ctrl+m` (see [SETTINGS.md](SETTINGS.md)).

## In the Start menu

Type to search, ↑ ↓ to move, Return to launch, Escape to back out one step.
