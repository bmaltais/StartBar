# Contributing to StartBar

The agreed behaviour is in [docs/SPEC.md](docs/SPEC.md) and the vocabulary in [CONTEXT.md](CONTEXT.md). Candidates that are not issues yet are in [docs/IDEAS.md](docs/IDEAS.md). Accepted work is tracked in the GitHub issues.

## Development install

Clone with `git clone --recurse-submodules` (or run `git submodule update --init` in an existing clone): `scripts/devkit`, the test session and recorder, is a submodule of the shared [omarchy-plugin-devkit](https://github.com/bmaltais/omarchy-plugin-devkit). It is development tooling, so it is not in what `omarchy plugin add` installs; without it `npm run check` still passes, skipping the devkit's rules.

This repository's root is the plugin directory (`manifest.json` at the root), with id `io.github.bmaltais.startbar`.

1. Symlink the checkout into the Omarchy plugins directory:

   ```sh
   ln -s "$(pwd)" ~/.config/omarchy/plugins/io.github.bmaltais.startbar
   ```

2. Enable it in the shell:

   ```sh
   omarchy plugin enable io.github.bmaltais.startbar
   ```

3. Confirm it's loaded:

   ```sh
   omarchy plugin list        # io.github.bmaltais.startbar should show as enabled, third-party, service
   omarchy plugin validate .  # validates manifest.json against the shell's plugin schema
   ```

The shell watches `~/.config/omarchy/plugins/` for changes and reloads automatically, but its watcher does not follow directory symlinks, so edits made in this checkout are not picked up on save when it's symlinked in this way. After editing, force a reload with:

```sh
omarchy-shell shell rescanPlugins
```

Changes to `Service.qml` or `StartMenuView.qml` (loaded as part of the `keepLoaded` service) need `omarchy restart shell` instead of a rescan. Check `journalctl --user -t omarchy-shell` for load warnings or errors.

### Tests

The rules live in pure JavaScript modules with no Quickshell imports, so they run under Node:

| Module | What it decides |
| --- | --- |
| `DockModel.js` | Which Items the Dock shows and in what order: Launch Order, Pins, Placed; what an Item stands for (`windowsOf`, `nextWindow`, `appIdOf`). It also takes Hyprland's toplevels to Items (`refreshItems`: Launch Order ranks, Windows held back until they have a class, App lookup, what changed) and decides where a drop is stored (`dropPlaced`: a Pin's position for settings, a Window's or Group's in memory). Tests give it plain objects shaped like the toplevels |
| `DockConfig.js` | Settings: defaults, the effective view of the config entry, and every change to it |
| `DockSections.js` | Workspace Sections (`workspaceSections`): `buildSections` (one Dock's Sections: the shelf, a monitor's workspaces labelled by slot, the scratchpad), `rows` (the Rows to draw, folded or open), where a Pin lives (`placePin`, `rotatePins`, `pinKeyOf`, `classicPins`) and the parse of Omarchy's `monitors/workspaces` and `workspaces-merged` files. It `.import`s `DockModel.js` |
| `DockLayoutFiles.js` | The one bash command that replaces the layout files after a reorder, all or nothing (`layoutScript`) |
| `DockWorkspaceOrder.js` | Reordering workspaces by dragging a Section's label: the path a drop renumbers (`reorderPath`), when to refuse it (`refusal`, from `factsOf`: special, another monitor, a minimized Window, a guest), the one `hyprctl repl` Lua chunk that renumbers through a spare id and undoes itself on failure (`reorderScript`), and the all-or-nothing rewrite of Omarchy's `workspace-layouts/<id>.lua` files, each checked against the text read before the renumbering so a layout saved meanwhile is never lost (`layoutMoves`; `DockLayoutFiles.js` replaces them). It `.import`s `DockSections.js` and `HyprlandScript.js` |
| `DockSectionsFeed.js` | What a Dock panel feeds into `DockSections.js` and gets back: Omarchy's and Show desktop's file paths, a Window's origin when hidden (`origins`), the Rows of classic mode and of Sections (`classicRows`, `sectionRows`), `describe` (Rows by key, each Row's slot for `DockGeometry` and its place by key, the Items drawn), `transitionRows` (the Rows to measure while a Section opens or folds) and `signature` (when what a Dock draws changed). It `.import`s `DockSections.js` |
| `DockFold.js` | When a Dock's folded Sections open and fold again (`transition`): the dwell (450 ms, after a 3 px move) that opens the hovered stack, the spring (400 ms) that opens the folded Section a dragged Item rests on, the leave (350 ms) that folds every opened one, the Section that was active staying open after a switch, the hold of the opened Section's start (released when everything has folded), and the open and fade times |
| `DockSectionActions.js` | What a click and the Item menu do in a Section: `itemClick` (focus, step to the next Window, or launch, switching to the Section's workspace first: `launchTarget`), `exempt` and `takeExemption` (a launch's App keeps its first Window where it opens), `labelClick` (go to the workspace, start its Pins when nothing runs there), `switchWorkspace` and `pinRows` (the pin rows of the Item menu: Pin to workspace N, Pin to shelf, Unpin) |
| `DockSectionDrag.js` | What a drop does in Sections mode: the Section (or the shelf) and Pin index a slot lands in (`dropTarget`, read from the order with the dragged row taken out; a folded Section takes it at the end of its Pins), the folded Section a ghost rests on (`springTarget`), the `pinAppTo` write and the Windows to move (`plan`: none for a drop that changes nothing, a shelf Pin or a drop on the shelf; the Window only for an Item with no desktop entry), and the 2 s route table that stops a lagging snapshot moving a Window twice (`planMoves`). It `.import`s `DockModel.js`, `DockSections.js` and `HyprlandScript.js` |
| `DockLabelDrag.js` | Dragging a Section's label to reorder workspaces: which rows lift with it and where the Sections it passes step aside (`begin`, `move`, `shiftOf`: only the numbered Sections of its Omarchy block that the Dock shows are places, and a pointer off them, across the bar or over the shelf cancels), and what the release asks for (`drop`: the `reorderPath`, or none). It `.import`s `DockWorkspaceOrder.js` |
| `DockReorderFlow.js` | The steps from a label's drop to the Dock drawing the new order (`transition`): read the facts (`factsCommand`, `parseFacts`), refuse or run `reorderScript`, and only on `ok` rotate the Pins, run `layoutScript` and tell Omarchy's bar (`refreshCommand`); the Dock's rows are held (`busy`) until it is idle, and a guard frees them whatever happens. It `.import`s `DockWorkspaceOrder.js` and `HyprlandScript.js` |
| `DockBarMenu.js` | The Bar menu: its rows (`barMenuRows`, each with the `setSettings` patch it writes) and the labels that size it and its submenu |
| `DockSettingsSchema.js` | The settings window's pages and fields (`settingsSchema`: groups of fields with their type, range and `enabledWhen`); `DockConfig.settingsSchema` is the same function |
| `DockSettingsWindow.js` | The settings window's search over `settingsSchema` and whether a field is enabled |
| `DockInteraction.js` | Reveal and hide (one hold per holder: strip, dock, menus, Start menu, drag), and where a dragged Item lands (`dragMove`, `slotShift`, `clampGhostX`, `landingStart`: all from the rows' slot offsets, not `index * step`; `dragRebase` when the rows change under a drag) |
| `DockGeometry.js` | Where the bar and what stands on it sit on each of the four edges (`layout`: the bar, Reveal Strip, Start button, clock, the optional Status button before the clock (`status` input, `END_GAP`) and Items as rectangles; `iconSize`; `slot` and `dots` for an Item's icon and running dots; `slotLength`, `labelLead` and `slotOffsets`: the length of each row (Item, label with its gap from the Section before, stack, split) along the bar and where it starts, which fit and drag both use; `fitsAt`, `rowBounds` and `holdOrigin`: whether rows fit at an icon size, and where the row's origin goes to keep an opening Section's start under the pointer). The QML binds to these instead of choosing per edge |
| `DockPlacement.js` | Where popups stand for the Dock's edge: a Preview and the Item menu beside their Item, the Bar menu beside the bar, its submenu, the Start menu and the Quick Settings and tray flyouts (`beside`, `barTarget`, `submenu`, `startMenu`, `quickSettings`, `trayFlyout`, `slide`), and `union`, the box round the end block's rectangles |
| `QuickSettings.js` | Quick Settings (`showQuickSettings`): the Status button's glyphs (`networkGlyph`, `volumeGlyph`, `batteryGlyph`, `statusGlyphs`), which tiles and rows the flyout shows for what the machine has (`tiles`, `rows`), each tile's label, glyph, sub line and click (`tileLabel`, `tileGlyph`, `tileSub`, `tileOn`, `tileAction`), a slider's key step and its send rate (`stepPercent`, `dragSend`), keyboard focus (`moveFocus`), which monitor's flyout is open after a toggle (`toggleScreen`), `percentText`, and `command`, the one table of argv writes (Wi-Fi, Bluetooth, Do Not Disturb, volume, mute, brightness; an unknown name or a bad value returns null) |
| `TrayOverflow.js` | The tray overflow (`showTray`): which tray items show (`visibleItems`, no Passive ones), the chevron's glyph for the Dock's edge (`chevron`), the grid's size (`gridSize`), what a click does (`pressAction`), how an item's menu is shown (`menuMode`), the one command (`contextMenuCommand`), which icons load (`iconSource`, `iconSymbolic`) and which rows of an app's menu are left out (`menuRowHidden`) |
| `HyprlandScript.js` | What every Hyprland command is built from: the address check (`normalizedAddress`), the argv shape (`argv`), the cursor:no_warps guard (`NO_WARPS`, `WARPS_BACK`) and `unsetFullscreen`. The `Dock*.js` command modules `.import` it |
| `DockHyprland.js` | How to ask Hyprland for each thing the Dock wants: focus, raise, close, move to a workspace (`moveWindows`), Window-state rows, Peek. Returns the command; tests run `bash -n` over every script |
| `HiddenWindows.js` | Windows hidden on a special workspace, and how they come back: the workspace names (`kind`, `isSpecial`), Show desktop's state file (its path, columns, the `place` and `restore` shell functions) shared by `DockShowDesktop.js` and the click path in `DockHyprland.js`. Modules `.import` it; `test/qmlimport.js` lets Node load such files |
| `DockShowDesktop.js` | Show desktop: the one toggle command that moves every Window to a hidden special workspace and, on the next press, puts back the ones it moved |
| `DockMonitors.js` | Move to monitor: the command that sends a Window to the workspace a monitor is showing (Omarchy's workspace modes then float or tile it), which monitor a Window is on, and the scaled map of the monitors that `MonitorPicker.qml` draws |
| `DockSnap.js` | How snap layouts are applied to Hyprland: snap a floating Window to a zone (filling the others if asked), maximize, reshape two or three tiles, swap tiles. Returns the command, like `DockHyprland.js` |
| `CommandKeys.js` | The Command keys (`super+z`, `ctrl+u`): the four keys StartBar binds itself, their settings and defaults, and `reconcile`, which turns `hyprctl -j binds` plus the settings into the binds to add, the ones to drop and the keys that are taken; `Service.qml` runs the result |
| `SuperTap.js` | The Super tap (`startOnSuperTap`): from the setting and `hyprctl -j binds`, whether `SuperTap.lua` is to be started, on which Super keys, or taken down, and who holds a key that is not taken (`reconcile`); the `hyprctl eval` chunks that do it (`luaFor`). It `.import`s `CommandKeys.js` |
| `SuperTap.lua` | Not JavaScript: the Lua that runs inside Hyprland and decides whether a release of Super was a tap (`tracker:release`, the one place that says "was this hold a chord"). `test/superTap.test.lua` plays it against a mock of `hl`, and `test/superTap.test.js` runs that with every `lua` or `luajit` the machine has (nothing is tested where there is none) |
| `SnapKeys.js` | The Super+Z picker's key chords ("f", "up", "ctrl+m"): the chord a key event makes, a stored chord in canonical form, and its label; `KeyField.qml` records one in the settings window |
| `DockIcons.js` | Finding an App's icon file when Qt's lookup has missed: the command that searches the icon directories, which file is best, and when to search again |
| `IconResolver.qml` | The QML side of `DockIcons.js`, one instance shared by the Dock and the Start menu: `source(name)` is Qt's icon path, else a found file, else "" while it searches |
| `PlainText.js` | What a plain text field does with a key or a paste (`PlainField.qml` draws it): typing, Backspace, Ctrl+U, and the bounded `wl-paste` command |
| `DockPreview.js` | The hover Preview, Peek and the Preview menu: when a Preview shows and goes, what is peeked, kept or put back, and that the Preview's menu holds it up |
| `StartMenu.js` | The Start menu: opening and closing, Hover mode, search, selection, Escape, Start Pin reorder |
| `StartMenuApps.js` | The Start menu's app lists: search results (`filterApps`), the A-Z groups and jump letters, and saved Pins and recents mapped to installed Apps (`catalog`, `resolveApps`) |
| `StartPlaces.js` | The Places the Start menu lists: the user's XDG folders or a `startPlaces` setting |
| `StartMenuActions.js` | The rows the Start menu's overlays offer (`overlayRows`), the account's name, the command that opens a Place and the argv that runs a command of the user's (`shellArgv`: `startCommand` and `taskViewCommand` both) |
| `SnapLayouts.js` | Snap layouts: the layouts a Window's picker shows (`layoutsFor`), the Window the Super+Z key means (`windowAt`), and what a picked zone does (`plan`: maximize, reshape tiles, swap tiles or snap a floating Window, with or without filling the other zones). `DockSnap.snapCommand` turns a plan into the command |
| `PopupDismiss.js` | When the Item menu closes because the pointer left it (the settle time after the grab, entered, the leave timer), and when the snap popup does (`farOutside`) |

Every `Text` in the QML says `textFormat: Text.PlainText`: Qt's default renders anything that looks like HTML, and rich text loads `<img>` files synchronously, so a window title or a pasted string could hang the shell. `test/textFormat.test.js` fails on one that doesn't. [docs/SECURITY.md](docs/SECURITY.md) lists every place outside data reaches the plugin and what bounds it; add a row when you add one.

```sh
npm test
```

### Where things are in `Service.qml`

It is one long file. Search for these names:

| Name | What it is |
| --- | --- |
| `focusWindow`, `focusWindowAndWarp`, `runWindowAction`, `closeWindow` | Run what `DockHyprland.js` builds for a click or a menu row |
| `peekWindow`, `peekRestore`, `peekCommit` | Peek: run the scripts (`DockHyprland.js`) that show a Window and put things back (`DockPreview.js` decides when) |
| `previewState`, `previewPopup` | The state, timers and effects of `DockPreview.js`, and the Preview itself with its thumbnails |
| `contextMenu` | The Item menu, and the Preview menu (`previewWindowId`); `sendDismiss` runs `PopupDismiss.js` |
| `applySnap`, `snapPopup`, `activeAsk` | Snap layouts: run what `SnapLayouts.plan` decides; the Super+Z card and the query for the active Window it opens for |
| `barMenu` | The Bar menu |
| `dockState` | Holds what `DockModel.refreshItems` returns and calls it on every Hyprland event; `placeItem` stores a drop through `DockModel.dropPlaced` |
| `rowFeed`, `reorder` | Each panel's Rows (`DockRows.qml`) and the workspace reorder a label drop starts (`ReorderRunner.qml`) |
| `syncCommandKeys` | Reads `hyprctl -j binds` and runs what `CommandKeys.reconcile` says |
| `dockRow` | The rows (Items, and with Sections labels, splits, stacks), drag and drop: `DragShift.qml` steps the rows aside, `finishDrag` stores a drop (`placeItem` in classic mode, `dropInSections` with Sections) |
| `quickSettingsLoader`, `statusButton`, `quickSettings`, `quickDismiss`, `quickSettingsScreen` | Quick Settings: the Loader that loads `QuickSettingsState.qml` only while `showQuickSettings` is on, the Status button before the clock (placed by `panel.geo.status`), the flyout (`QuickSettingsView.qml`, placed by `DockPlacement.quickSettings`), its outside-click catcher, and the monitor whose Quick Settings is open (`toggleQuickSettings`; one at a time; opening it closes the Start menu and the reverse) |
| `taskViewButton` | The Task View button (`TaskViewButton.qml`) between the Start button and the Items: shown by `DockConfig.taskViewShown`, runs `taskViewCommand` through `StartMenuActions.shellArgv` on a click; its size feeds `DockGeometry` as `taskView` |
| `trayLoader`, `trayButton`, `trayView`, `trayDismiss`, `trayScreen` | The tray overflow: the Loader that loads `TrayState.qml` only while `showTray` is on, the `^` button before the Status button (a `StatusButton` with one chevron, placed by `panel.geo.tray`), the flyout (`TrayView.qml`, placed by `DockPlacement.trayFlyout`, centred over the `^`), its outside-click catcher, and the monitor whose flyout is open. `quickSettings.onOpenChanged`, `trayView.onOpenChanged` and the Start menu's `Connections` close each other |
| `panel.geo`, `panel.edge` | Where everything on the Dock sits (`DockGeometry.layout`) and which edge it is on |

The QML files beside it: `DockRows.qml` (a panel's Rows, the fold timers), `DockStack.qml`, `SectionLabel.qml` and `SectionSplit.qml` (what a Section draws), `SlotLength.qml`, `DragShift.qml` and `Appear.qml` (row length, stepping aside, appearing), `FlyoutMotion.qml` (a flyout's slide and fade in and out), `ReorderRunner.qml`, `StatusButton.qml` (a button with a strip of glyphs: the Status button, and the tray's `^` with one), `TaskViewButton.qml` (the Task View button: one glyph, `clicked`; it runs nothing itself), `QuickSettingsView.qml` with `QuickTile.qml` and `QuickSlider.qml` (the flyout, its tiles and its sliders: they draw the state and ask `run` for changes, nothing else) and `QuickSettingsState.qml` (what Quick Settings reads, and its one `run`; the only file that imports Quickshell's networking, Bluetooth, PipeWire and UPower modules), `TrayView.qml` with `TrayCell.qml` (an icon) and `TrayMenu.qml` (an app's menu, drawn from `QsMenuOpener`) and `TrayState.qml` (the system tray's items and the one way to act on one; the only file that imports the SystemTray module), `StartMenuView.qml`, `SnapLayouts.qml`, `MonitorPicker.qml`, `KeyField.qml` and `PlainField.qml`.

### Checks

```sh
npm run check
```

runs everything that can be checked without the shell:

- the tests above, which also keep the docs in step with the code: every setting has a row in `docs/SETTINGS.md`, every `SPEC.md "…"` section a comment cites exists, `manifest.json` and `package.json` agree on the version, and the Dock and what rises from it take their colours from the colour scheme instead of the theme directly;
- `omarchy plugin validate .`;
- the shell scripts (`bash -n`, and `shellcheck` when it is installed, with the rules in `.shellcheckrc`) and the project rules no linter knows (`scripts/devkit/bin/lint`): both are steps of the devkit's `scripts/check`, which `npm run check` runs;
- `npm run lint:qml`, which fails on any `qmllint` warning not already listed in `scripts/qmllint-baseline.txt`. `qmllint` can't see Quickshell's types, so the QML carries standing warnings; a new one is usually a misspelt or removed id. Accept a legitimate new one with `npm run lint:qml -- --update` (it refuses to baseline a real bug such as a property override).

Run it on every commit with the pre-commit hook:

```sh
git config core.hooksPath .githooks   # or: scripts/devkit/bin/pre-commit --install
```

The hook also runs `scripts/check-file-size.sh`, which rejects a staged source file over ~5000 tokens (bytes/4) and says how to split it. Files already over are listed in `.file-size-guard-ignore`; `scripts/check-file-size.sh --all` audits every tracked file.

Pull requests run the devkit's `check` on GitHub (its shell, rules and `npm test` steps); the manifest and QML checks need Omarchy and Qt, so they only run locally.

### Trying a change: the test session

`Service.qml` (the Dock, the menus, the settings window) and `StartMenuView.qml` (the Start menu's view) draw what the modules decide. They depend on Quickshell and Hyprland, so try a change in the test session, a second Hyprland and Omarchy shell running this checkout that your mouse and keyboard cannot reach, with a home of its own and a guard that refuses the Start menu's Shut down, Restart, Sign out and Lock. Nothing of yours is restarted, moved or changed. [docs/testing.md](docs/testing.md) is the guide; in short:

```sh
scripts/dev up                  # the session, and a view-only window of it on your screen
scripts/dev run foot -a foot sleep 600     # a window for the Dock to show
scripts/dev startmenu           # or: settings, close
scripts/dev move 78 776         # hover an Item: its Preview opens. click, rclick, scroll, type, key, set, layout: scripts/dev --help
scripts/dev shot /tmp/a.png     # then look at it
scripts/dev reload              # after editing a .qml file; the session loads uncommitted files
scripts/dev down
```

`npm run smoke` does the standing part for you: it starts the session, fails if the plugin logs anything, and screenshots the Dock, the Start menu and the settings window in each colour scheme (`--position`, `--type`, `--out`). Look at the screenshots: the script only knows the plugin loaded quietly. It cannot hover or drag; use `scripts/dev` for a Preview, the Item menu and the Bar menu. Drag, a second monitor and anything it could not reach still need the checklist below, on a real desktop.

To see a change on your own shell, `scripts/reload` restarts it with this checkout. `scripts/pointer` (a real pointer through `ydotool`, `docs/hyprland-notes.md` "Moving the pointer") and `scripts/try-setting` act on your real desktop, so use them only when you mean to.

### Retaking screenshots and animations

The README's animations and images are in `screenshots/`: `hero.avif` (the tour at the top), `taskbar-clip.avif`, `icon-menu-clip.avif`, `start-menu-clip.avif`, `bar-menu-clip.avif`, `settings-clip.avif`, `snap-layouts-clip.avif`, `super-z-clip.avif`, `show-desktop-clip.avif` and `focus-clip.avif`, and the stills (`start-menu-light.png`, `start-menu-dark.png`, `sections.png`, `preview.png` and the rest). Retake one only when its subject changed: a new row in the settings window changes `settings-clip.avif`; a new look for the Dock or Start menu changes the clips and the stills; the Preview and the bar's menu have `taskbar-clip.avif`, `preview.png` and `bar-menu-clip.avif`.

```sh
scripts/hero.sh --install       # the tour at the top of the README (about three minutes)
scripts/clips.sh                # the ten clips, installed (or: scripts/clips.sh start-menu settings)
scripts/screenshots.sh --install   # the stills (--only NAME,NAME takes some; `sections` is the Dock grouped by workspace)
scripts/make-preview.sh         # preview.png at the repo root, the marketplace's picture: rerun it after retaking a still it uses
```

They all run in the test session, so they do not touch your desktop, your windows or your pins: the Dock shows five apps pinned in `scripts/tours/common.sh` (edit `TOUR_PINS` if one is not installed) and terminals posing as apps. The wallpaper and colours are the Omarchy theme's. Look at every image before committing it. [docs/recording-tours.md](docs/recording-tours.md) says how to write or change a tour, and `scripts/sheet FILE` makes a contact sheet of one to look at.

Releasing is described in [docs/agents/release.md](docs/agents/release.md).

## Manual verification checklist

Walk through this after any change to the QML, on a two-monitor Omarchy machine. Have at least one Pin, one unpinned App with a Window, and one Window with no matching desktop entry so the Letter Tile is reachable. Leave `startCommand` at its default, `builtin`, for the Start menu items.

### Last run

- **Date:** 2026-10-10, version 1.1.0
- **Machine:** Omarchy, two monitors (DP-1, DP-3)
- **Method:** `grim` screenshots after driving the plugin with `omarchy-shell` commands, typed keys (`wtype`), a warped pointer and temporary config edits. No real mouse: a warped pointer reaches the Reveal Strip but does not trigger hover inside the Dock, and nothing here can click or drag.
- **Result:** the ticked items passed. Unticked items were not exercised; none was seen to fail.

### The Dock

- [x] The Dock is a full-width bar along the bottom of the monitor with the Start button, the Items and, with `showClock`, a clock.
- [x] `"alignment": "left"` moves the Start button and Items to the left; `center` centres them.
- [ ] With `workspaceSections` off, every monitor's Dock shows the same Items, in the same order.
- [ ] One Window Item exists per open Window, across every workspace and monitor, including special workspaces.
- [ ] A Window whose App can't be resolved shows a Letter Tile (first letter of the window class).
- [ ] Icons shrink as Items are added, keeping every Item on screen.
- [x] The Dock floats on the Top layer and reserves no space.
- [x] `"colorScheme": "light"` and `"dark"` recolour the bar and the Start menu.
- [ ] ...and the Item menu, the Bar menu and the Previews.
- [ ] Switching the Omarchy theme updates the Dock live with `"colorScheme": "theme"`.
- [x] A leftover `"style": "dock"` in the entry changes nothing.

### Hidden / Revealed

These need `"autoHide": true`. With it off the Dock is always visible.

- [x] The Dock is Hidden until the pointer rests on the bottom edge, then slides up.
- [ ] A quick pass across the edge does not reveal it.
- [ ] The Dock returns to Hidden shortly after the pointer leaves it.
- [ ] It stays Revealed while a menu or the Start menu is open, while the pointer is on the Start button, and for the whole of a drag.
- [ ] If the Omarchy bar is at the bottom, the Reveal Strip and the Dock sit above its reserved space.

### Indicators and Previews

- [ ] Every Window Item shows a pill under its icon, wide and accent-coloured for the Active Window; a Pin with no Windows shows none.
- [ ] The Active Window's highlight moves at once when focus changes.
- [ ] With `showWorkspaceBadge` on, every Window Item shows its workspace; a special-workspace Window shows the workspace's name.
- [ ] A Window requesting Attention gets the urgent-colour tint until focused, and the Dock does not reveal itself for it.
- [ ] Hovering a Window Item shows its Preview: a live thumbnail, the title and a close button.
- [ ] Right-clicking a thumbnail in a Preview opens a menu with its bottom-left corner at the pointer, with that Window's state rows and Close Window; the Preview stays up while it is open, and the rows act on that Window even if it is not focused. In a group, try it on each thumbnail.
- [ ] A floating Window hidden behind another floating Window (a full-size floating terminal, say): hovering its Preview peeks it to the front, and clicking the Preview or its Item brings it to the front and makes it the focused Window.
- [ ] Clicking a Preview focuses the Window and, with `previewWarpPointer`, moves the pointer to its middle.
- [ ] Sweeping across Items next to a busy browser shows no flicker.
- [ ] With `showPreviews` off, hovering a Window Item shows a tooltip with its title and workspace. A Pin with no Windows always shows a tooltip with the App's name.

### Input

- [ ] Left click on a Window Item focuses that Window, switching workspace and monitor as needed.
- [ ] Left click on the Active Window's own Item does nothing.
- [ ] Left click on a special-workspace Window's Item toggles it into view.
- [ ] Left click on a Pin with no Windows launches its App.
- [ ] Middle click on an Item with a resolvable App launches a new instance; on a Letter Tile it does nothing.
- [ ] Clicking in another window while using the Dock shows the Dock never took keyboard focus.

### Item menu

- [ ] Right click on an Item opens the Item menu: Pin/Unpin, New Window and the App's own actions; for a Window, Maximize, Full screen, Float (plus Center and Pin on top when floating) and Move to scratchpad; then the app and Pin/Unpin; last, Close window (Close all windows on a group, whose icon shows stacked copies).
- [ ] Pin shows for an unpinned App and Unpin for a pinned one; Pin is disabled on a Letter Tile.
- [ ] Each window-state row shows its undo label while active (Restore, Exit full screen, Tile).
- [ ] New Window launches another instance; Close Window closes that specific Window.
- [ ] The menu closes when a row is chosen, on a click outside it, or when the pointer leaves it.

### Pins and drag

- [ ] Pinning an App keeps it in the Dock after its last Window closes, and its Windows occupy the Pin's slot instead of showing a second icon.
- [ ] Unpinning an App with open Windows leaves them as ordinary Window Items.
- [ ] A Pin whose App is no longer installed shows a Letter Tile with a "missing" tooltip and stays until Unpin.
- [ ] Pins survive an `omarchy restart shell`.
- [ ] Pressing an Item shrinks it; dragging it lifts it a little bigger than the rest, the Items in between step aside, and it stops at the first and last slot (never over the Start button) while the pointer goes on. Dropping puts it there. Dragging it up off the bar still unpins a pinned Item.
- [ ] A Placed Pin keeps its position across an `omarchy restart shell`.
- [ ] A Placed Window Item keeps its position until that Window closes, then falls back to Launch Order.
- [ ] Dragging one Window of a pinned App with several Windows moves only that Window.
- [ ] Dragging a pinned Item out of the Dock unpins its App; dragging an unpinned Window Item out snaps it back.
- [ ] Pinning an App and then placing it straight away keeps both changes.

### Workspace Sections

These need `"workspaceSections": true`.

- [ ] Each monitor's Dock shows the shelf, then the Sections of its own workspaces, numbered as Omarchy's bar numbers them; scratchpad Windows share a trailing `S`.
- [ ] Workspaces not shown fold into stacks; resting on one opens it without moving its start, and it folds after the pointer leaves the Dock.
- [ ] A label click goes to its workspace, and on an empty one starts its Pins.
- [ ] "Pin to workspace N" and "Pin to shelf" move the Pin; dragging an Item onto a Section pins it there and moves its Windows.
- [ ] Dragging a label reorders the workspaces with their Windows and Pins; a refused one says why.

### Command keys

- [ ] Super+D shows the desktop and, with `snapLayouts` on, Super+Z opens the picker; both still work after a Hyprland reload.
- [ ] On the Keyboard page a new key takes effect at once, and a key bound elsewhere says "Taken by ..." and is left alone.

### Start menu

- [x] `omarchy-shell io.github.bmaltais.startbar startMenu` opens and closes the menu on the focused monitor, above the Start button (centred with centred icons).
- [ ] Clicking the Start button opens it; clicking again closes it; a click outside closes it.
- [ ] Hover mode: resting the pointer on the Start button opens the menu after a moment; it stays while the pointer is on the button or the menu and closes shortly after it leaves, or at once on reaching an Item. Clicking the Start button does not make it stay.
- [ ] Typing a key, or clicking the search box, in a hover-opened menu keeps it open after the pointer leaves.
- [x] Typing filters every installed App and the first result is highlighted.
- [ ] Up/Down move the highlight and Enter launches; the App then appears under Recommended.
- [ ] With nothing typed, the arrow keys walk Pinned then Recommended and Enter launches the selection.
- [ ] All apps lists A-Z; Up/Down walk it; a letter heading opens the jump grid and a letter jumps to its first App.
- [ ] Escape backs out one layer at a time: overlay menu, jump grid, search text, All apps, then the menu.
- [ ] Right-click an App: Pin to / Unpin from Start and Dock leave the menu open; Open launches it.
- [ ] Dragging a Start Pin works like the Dock's drag (shrinks on press, bigger when lifted, the tiles in between step aside, stops at the first and last pin), across rows too; the order survives a restart; a plain click still launches; dropping well outside the grid changes nothing.
- [ ] Places opens Home, Documents and Downloads in the file manager.
- [ ] The footer shows the account name and a `~/.face` picture in a circle; it offers Lock and Sign out, and the power button Restart and Shut down (try Lock first).
- [ ] Keyboard focus returns to the previous window when the menu closes.
- [ ] With a `startCommand` other than `builtin`, the Start button and the command run it and never open the menu.

### Quick Settings

Turn on `showQuickSettings`. Only you can check these: the test session shares the real radios, sound server and Do Not Disturb, so it never clicks a tile or slider. Battery and brightness need a laptop.

- [ ] The Status button's glyphs follow real changes: the Wi-Fi's bars (and off), the speaker (muted, low, high), Bluetooth and sound changed from Omarchy's own panels.
- [ ] Each tile really switches its radio or Do Not Disturb, and Omarchy's Do Not Disturb indicator follows; the Wi-Fi tile shows the network's name.
- [ ] Bluetooth: turn it off in Omarchy's Bluetooth panel, then on from the tile; and off from the tile, then on in the panel. Both directions work (the tile never gets stuck), the glyph follows, and the state you leave it in survives a reboot.
- [ ] Brightness: dragging the slider to the middle sets about half brightness (not 1 %); holding Left on it steps smoothly and the screen follows.
- [ ] While the flyout is open, one click on the Start button closes it and opens the Start menu.
- [ ] The volume slider and the speaker (mute) change real loudness; dragging is smooth, and Left or Right on it steps 5 %.
- [ ] The flyout looks right and stands at the bottom right above the bar (and below a top Dock, beside a side Dock), in the dark and light schemes and with the theme.
- [ ] Escape, a click outside and a second click on the Status button close it; opening the Start menu closes it and the reverse; the `quickSettings` command and, once set, `keyQuickSettings` toggle it.
- [ ] With auto-hide on, the Dock stays up while the flyout is open and hides after it closes.
- [ ] On a second monitor, only one monitor's flyout is open at a time.
- [ ] On a laptop: the battery footer (glyph, percent, "Charging") and the brightness slider (the screen really dims, never to black).
- [ ] A right click on the Status button opens the Bar menu.

### Task View button

Turn on `showTaskView` and set `taskViewCommand`.

- [ ] The button (two overlapping windows) stands right after the Start button and before the first Item, on a bottom, top, left and right Dock, with the Start button first; centred and left alignment both keep the group together, and the Items still fit.
- [ ] A click runs the command (try `touch /tmp/taskview-clicked`, or your overview plugin's toggle); a right click opens the Bar menu.
- [ ] With an empty command, or `showTaskView` off, the button is gone and the Items move back; the settings row's hint says what to enter.
- [ ] The hover and press look matches the Start button's in the theme, dark and light schemes; with auto-hide on, resting on the button keeps the Dock up.

### Tray overflow

Turn on `showTray`. Only you can check these: the test session shares your session bus, so it never clicks an icon or opens an app's menu (it only opens the flyout and looks).

- [ ] The flyout is centred over the `^` (above a bottom Dock, below a top one, level with it beside a side one), kept on screen near the screen's end, and slides in from the bar's edge and out again on close (Quick Settings' flyout too, which stays right-aligned).
- [ ] Open and close it, and the Quick Settings flyout, many times fast, and switch between the two mid-slide: no click is lost or blocked while one fades, nothing stays half-drawn, Escape still works.
- [ ] The `^` button stands before the Status button (or the clock), pointing up on a bottom Dock, down on a top one, and toward the screen on a left or right one; the Items still fit.
- [ ] The icons match Omarchy's tray (the same apps, none of the Passive ones); an app that starts, quits or hides its icon appears or goes while the flyout is open.
- [ ] Left click on an icon activates the app (a window opens or toggles) and closes the flyout; an icon with only a menu shows its menu.
- [ ] Right click shows the app's own menu in the card: separators, check marks, icons, greyed rows and submenus (the header row goes back a level, then to the icons); choosing an entry does what the app says and closes the flyout; the menu does not stay behind.
- [ ] Right click on a Wine app's icon (no menu layout) shows the app's own menu at the icon.
- [ ] Middle click is the app's secondary action; the wheel on an icon scrolls it (a volume applet's, say).
- [ ] Escape (one menu level, then the flyout), a click outside and a second click on the `^` close it; opening Quick Settings or the Start menu closes it and the reverse; the `tray` command and, once set, `keyTray` toggle it.
- [ ] With auto-hide on, the Dock stays up while the flyout is open and hides after it closes.
- [ ] On a second monitor, only one monitor's flyout is open at a time.
- [ ] With no tray icons it says "No tray icons"; the dark and light schemes and the theme look right, symbolic icons included.
- [ ] A right click on the `^` opens the Bar menu.

### Bar menu and settings window

- [ ] Right-clicking an empty part of the Dock opens the Bar menu; each row changes its setting live.
- [x] `omarchy-shell io.github.bmaltais.startbar settings` opens the settings window on the focused monitor.
- [ ] "Settings…" in the Bar menu opens it on that monitor; Escape and the close button close it.
- [ ] Each switch, choice, stepper, slider, text field and list change takes effect live and survives a shell restart.
- [ ] "Reset to defaults" asks twice and leaves Pins, Placed positions, Start Pins and Recommended alone.

### Install path

- [ ] From a clean plugins directory, `omarchy plugin add https://github.com/bmaltais/StartBar --enable` succeeds and the Dock appears on every monitor without further setup.
- [x] `omarchy plugin validate .` accepts the manifest.
