<p align="center">
  <picture>
    <img alt="A tour of StartBar: two windows snapped side by side from their icons' menus, the Super+Z picker moving one into a quarter and F maximizing it, Show desktop hiding everything and bringing it back, the bar's menu opening the settings window, and the Dock on the left in the light colours with a window preview" src="screenshots/hero.avif" width="100%" />
  </picture>
</p>

<h1 align="center">StartBar</h1>

<p align="center">
  <b>A taskbar with a Start menu for Omarchy.</b><br>
  Every open window on every workspace and monitor, your pinned apps, and a Start menu
  with search, all a click away.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#tour">Tour</a> ·
  <a href="#configure">Configure</a> ·
  <a href="#commands">Commands</a> ·
  <a href="docs/README.md">Docs</a>
</p>

> **Omarchy 4.5:** StartBar is compatible with the windowed mode coming in Omarchy 4.5.

## Install

```sh
omarchy plugin add https://github.com/bmaltais/StartBar --enable
```

It shows a taskbar along the bottom of every monitor, or any other edge you choose (top, left or right). Everything it needs comes with Omarchy; there is nothing else to install. The Start button opens StartBar's own Start menu. To open the Omarchy menu instead, right-click the bar, open **Start button** and choose **Open the Omarchy menu**.

## Tour

### The taskbar

<img src="screenshots/taskbar-clip.avif" alt="The taskbar with a Start button, pinned apps and open windows: the pointer goes over the icons, and resting on a group of two windows shows a live preview of each, with a thumbnail peeked" width="640">

- **Every window.** One icon per open window, across all workspaces and monitors. Click to jump to it.
- **Pins.** Keep apps in the bar whether or not they are running. Drag to reorder, drag out to unpin.
- **Grouped windows.** An app's windows stack into one icon (on by default); pick the window from the previews, as on Windows.
- **Any edge.** Bottom (the default), top, left or right, as a row or a column. Menus and previews open toward the screen, as on Windows 11.
- **Extras.** Auto-hide, a clock, workspace badges, a transparent bar, reserved space so maximized windows stop at the bar.

### The Start menu

<img src="screenshots/start-menu-clip.avif" alt="The Start menu opening from the Start button with pinned apps, recommended apps and folders; typing filters every installed app, the arrow keys move, Escape backs out, and All apps lists them A to Z" width="640">

Search every installed app, a Pinned grid you can reorder, an A-Z list, recent apps, your folders, and lock, sign out and power. Bind a key to toggle it, type to search, arrows to move, Enter to launch.

### Quick Settings

Off by default: turn on **Quick Settings** (settings window, Taskbar page; or the Bar menu) and a strip of glyphs (the network, the volume and, on a laptop, the battery) appears before the clock, as at the right end of the Windows 11 taskbar. Clicking it opens a card above it: tiles for Wi-Fi (with the network's name), Bluetooth and Do not disturb, a brightness slider (only with a backlight), a volume slider whose speaker mutes, and the battery (only with one). A tile you do not have is not shown. Escape, a click outside or the glyphs again close it; it shares the screen with the Start menu, never both. Bind a key to `quickSettings` (below) or set **Quick Settings** under Keyboard. Every change is one fixed command, none of them through a shell ([what it runs](docs/SECURITY.md)). [Read more](docs/SPEC.md#quick-settings).

### Tray overflow

Off by default: turn on **Tray overflow** (settings window, Taskbar page; or the Bar menu) and a `^` button appears at the right end, before the Quick Settings glyphs (or the clock), as on the Windows taskbar. Clicking it opens a card centred over the `^`, sliding up from the bar (Quick Settings' card slides too), with the system tray's icons: left click activates an app, right click shows the app's own menu in the card, middle click is its secondary action. With no icons it says so. Escape (a menu level first), a click outside or the button again close it; it shares the screen with Quick Settings and the Start menu, never two. Bind a key to `tray` (below) or set **Tray overflow** under Keyboard. The icons and menus are the apps' own; StartBar only draws them and calls the app's own methods ([what it runs](docs/SECURITY.md)). Widgets of the Omarchy bar stay on the Omarchy bar. [Read more](docs/SPEC.md#tray-overflow).

### Task View button

Off by default: turn on **Task View button** (settings window, Taskbar page; or the Bar menu) and set **Task View command**, and a button with two overlapping windows appears right after Start, as on the Windows taskbar. Clicking it runs that command the way the Start button runs its own (a shell command, `bash -lc`, nothing added to it), so it opens whatever you point it at: for example `omarchy-shell shell toggle io.github.bmaltais.omaview` for an overview plugin. There is no built-in action, so with an empty command the button stays hidden (the [omadows](https://github.com/bmaltais/omadows) taskbar preset fills the command in when it installs an overview). [Read more](docs/SPEC.md#the-bar).

### Hover previews

<img src="screenshots/preview.png" alt="Hovering a grouped icon shows one thumbnail per window to pick from" width="473">

Live thumbnails with a close button, ordered as the windows sit on screen. Hovering one shows that window, even from behind a maximized one; moving away puts things back.

### Colours

<table>
  <tr>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr valign="top">
    <td><img src="screenshots/start-menu-light.png" alt="The taskbar and Start menu with the fixed light colours"></td>
    <td><img src="screenshots/start-menu-dark.png" alt="The taskbar and Start menu with the fixed dark colours"></td>
  </tr>
</table>

Colours and fonts follow the current Omarchy theme live, or pick a fixed light or dark bar.

### Workspace Sections

<img src="screenshots/sections.png" alt="A Dock grouped by workspace: a pinned terminal on the shelf, then Sections numbered 2 to 5, workspace 2 open with its pinned browser and its window, the others folded into stacks" width="550">

<img src="screenshots/sections-clip.avif" alt="The Dock grouped by workspace: resting the pointer on a folded workspace opens it, and clicking an icon goes to its workspace" width="640">

Group the Dock by workspace, as in [Spacedock](https://github.com/priard/spacedock) (MIT), which inspired it. Each monitor's Dock shows the workspaces of that monitor, numbered as Omarchy's bar numbers them, after a **shelf** of Pins that are on every Dock.

- **A Section per workspace.** A number, the workspace's Pins, then the windows running there. Click the number to go to the workspace; if nothing runs there, it starts the workspace's Pins, as a set.
- **One home per app.** An app is pinned to the shelf or to one workspace, never both. Right-click an icon and choose **Pin to workspace N** or **Pin to shelf**.
- **Fold and hover-open.** A workspace you are not on folds into a small stack of icons; rest the pointer on it and it opens, and folds again when you leave.
- **Drag to pin.** Drag an icon onto another Section to pin it there and move its windows along, onto the shelf to pin it to the shelf, off the bar to unpin.
- **Drag a number to reorder workspaces.** Windows, focus, Pins and saved layouts follow their workspace; a workspace that cannot move (a special one, one with a minimized window) says why.

It is off by default, so updating does not regroup your Dock. Turn it on with **Group by workspace** in the bar's right-click menu or the settings window, or set `"workspaceSections": true` in StartBar's entry in `shell.json`. **Fold other workspaces** (`foldSections`) turns folding off. [Details](docs/SPEC.md#workspace-sections) and [the decision](docs/adr/0003-workspace-sections-are-opt-in-and-per-monitor.md).

### Right-click an icon

Every icon has its own menu: the app's actions, window actions (Maximize, Full screen, Float, Move to monitor, Move to scratchpad), Pin or Unpin, and Close window. With more than one monitor, **Move to monitor** opens a small map of your screens: click one to send the window there ([details](docs/windows-and-monitors.md#move-to-monitor)).

<img src="screenshots/icon-menu-clip.avif" alt="The menu of a running app that is not pinned, with its window actions, Close window, the app and Pin to taskbar, then the menu of a pinned app that is not running, with the app's actions, the app and Unpin from taskbar" width="640">

### Snap layouts

<img src="screenshots/snap-layouts-clip.avif" alt="A window's menu opens with the layout picker; clicking the left half snaps the window there, then the lower right quarter" width="640">

Place a window in a zone of the screen, as in Windows 11: halves, thirds, quarters, a main pane and more. A floating window goes to the zone; tiled windows are reshaped, never floated. Turn on **Snap layouts** in the settings. [Read more](docs/snap-layouts.md).

### The Super+Z picker

<img src="screenshots/super-z-clip.avif" alt="Super+Z opens the picker under the pointer; keys choose a layout, then F maximizes the window" width="640">

The same layouts from the keyboard, under the pointer. Letters act on the window: <kbd>F</kbd> maximizes, <kbd>T</kbd> floats, <kbd>S</kbd> puts it in the scratchpad, and you can give any action the key you like (arrows and <kbd>Ctrl</kbd> chords included) by pressing it in the settings. [Read more](docs/keyboard.md).

### Show desktop

<img src="screenshots/show-desktop-clip.avif" alt="Three windows are hidden by one command and brought back to where they were by the next" width="640">

One key hides every window on every monitor, and the next brings each one back where it was, even if monitors came or went in between. **Super+D** does it, bound by StartBar when the key is free. [Read more](docs/windows-and-monitors.md#show-desktop).

### Focus and stacking

<img src="screenshots/focus-clip.avif" alt="The pointer moves over the window behind, which comes to the front, then over the other one" width="640">

Focus can follow the mouse, floating windows can rise when they get focus, and new windows can open on a workspace of their own. [Read more](docs/windows-and-monitors.md#focus-and-stacking).

## Configure

Changes apply as you make them. There are two ways in.

### Right-click the bar

The common options, kept short: icon alignment, position (bottom, top, left or right), colours, the Start button and window previews open a submenu beside them, and the everyday toggles (auto-hide, clock, group windows, group by workspace, workspace badge, transparent background) sit below. Options that mean nothing while another is off are dimmed. The last row, **Settings…**, opens the full window.

<img src="screenshots/bar-menu-clip.avif" alt="The bar's right-click menu: the pointer goes down its rows, and Icon alignment, Position, Colors, Start button and Window previews each open a submenu beside them" width="640">

### The settings window

A control for every option, laid out like the Windows 11 settings: a search box at the top, the pages down the left (Taskbar, Windows, Start menu, Keyboard) and the chosen page on the right. Drag the title bar to move it. Options that follow another one are indented and dimmed while it is off.

<img src="screenshots/settings-clip.avif" alt="The settings window: the Taskbar, Windows and Start menu pages, a search for icon listing the matching settings from every page, and the clock switched on and off" width="640">

Type in the search box to find a setting on any page: every word must appear in a setting's name or description, or in its page's name.

### shell.json

Everything is saved in StartBar's own entry in `~/.config/omarchy/shell.json`, which you can also edit by hand:

```json
{
  "plugins": [
    {
      "id": "io.github.bmaltais.startbar",
      "alignment": "center",
      "position": "left",
      "startCommand": "builtin",
      "showQuickSettings": true
    }
  ]
}
```

Every key, its default, and how pinning and dragging behave are in [docs/SETTINGS.md](docs/SETTINGS.md).

## Commands

StartBar binds Super+Z (snap picker, with Snap layouts on) and Super+D (show desktop) itself, can open the Start menu on a bare tap of the Super key (**Open Start on a Super tap** in the settings window, off by default: [how it tells a tap from a chord](docs/keyboard.md#open-start-on-a-super-tap)), and answers commands you can bind to any key. Run them with `omarchy-shell io.github.bmaltais.startbar <command>`:

| Command | Does |
|---|---|
| `startMenu` | Toggles the Start menu on the focused monitor |
| `showDesktop` | Hides every window; run it again to bring them back |
| `snapPicker` | Opens the snap picker for the active window (needs **Snap layouts** on) |
| `quickSettings` | Toggles Quick Settings on the focused monitor (needs **Quick Settings** on) |
| `tray` | Toggles the tray overflow on the focused monitor (needs **Tray overflow** on) |
| `settings` | Opens the settings window |

`closeStartMenu`, `closeQuickSettings`, `closeTray`, `closeSettings` and `closeSnapPicker` close the matching one. The picker's own keys and how to change them are in [Keyboard and commands](docs/keyboard.md).

## Update and remove

```sh
omarchy plugin update io.github.bmaltais.startbar --yes && omarchy restart shell
```

Your settings and pins are kept, since they live in `shell.json` and not in the plugin folder. See the [releases page](https://github.com/bmaltais/StartBar/releases) for what changed.

```sh
omarchy plugin remove io.github.bmaltais.startbar
```

## Documentation

| | |
|---|---|
| [Snap layouts](docs/snap-layouts.md) | Layouts, tiled and floating windows, the Super+Z picker |
| [Windows and monitors](docs/windows-and-monitors.md) | Show desktop, Move to monitor, scratchpad, previews, focus |
| [Keyboard and commands](docs/keyboard.md) | Every command, the picker's keys, choosing your own |
| [Settings reference](docs/SETTINGS.md) | Every setting and its default |
| [Specification](docs/SPEC.md) | Exactly how it behaves |

Everything is indexed in [docs/README.md](docs/README.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development install, the tests and the manual checklist, and [docs/testing.md](docs/testing.md) for the test session that runs the plugin in a second desktop your mouse and keyboard cannot reach.

## License

MIT
