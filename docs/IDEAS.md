# StartBar: ideas

What to build next. [SPEC.md](SPEC.md) is what the plugin does today. Vocabulary is in [CONTEXT.md](../CONTEXT.md). Decisions already taken are in [adr/](adr/).

An idea stays in the queue until it has a GitHub issue. Write the issue number in the table when you open it. When the behaviour ships, describe it in the spec, then delete the row here.

Status is `next` (do these first), `later`, or `declined`.

## Queue

| Idea | Status | Issue |
| --- | --- | --- |
| [Focus an App that already has Windows](#focus-an-app-that-already-has-windows) | next | |
| [Recommended: hide it](#recommended-hide-it) | next | |
| [Clock updates on the minute](#clock-updates-on-the-minute) | next | |
| [Compact Start menu, and All apps by category](#compact-start-menu-and-all-apps-by-category) | later | |
| [Skip the reveal slide](#skip-the-reveal-slide) | later | |
| [Scroll on the Status button changes the volume](#scroll-on-the-status-button-changes-the-volume) | later | |
| [More Quick Settings tiles](#more-quick-settings-tiles) | later | |
| [A clock calendar, when the Omarchy bar is hidden](#a-clock-calendar-when-the-omarchy-bar-is-hidden) | later | |

The three `next` rows stay inside the Start menu and the clock. The Quick Settings rows build on the Status button. [scripts/smoke.sh](../scripts/smoke.sh) already screenshots the Dock, the Start menu and the settings window. The `later` rows change the All apps catalog or the reveal.

## Next

### Focus an App that already has Windows

The Dock already focuses a Window on left click, and middle-click launches a new instance. The Start menu always launches. `StartMenu.launchApp` emits a launch, and `Service.qml` `launchApp` calls `app.execute()`. Searching for an App that is already open starts another process. Recommended then records that launch.

In search results, Start Pins and Recommended, focus an existing Window of that App. One Window focuses immediately. Several Windows list that App's Windows by title, and the chosen row focuses that Window. Keep launching a new instance as a second action, the same meaning middle-click has on an Item.

Touches `StartMenu.js` (`launchApp` and the app overlay), `StartMenuView.qml`, and `Service.qml` (`launchApp`, `focusWindow`). The Dock model already knows which Windows belong to which App.

### Recommended: hide it

Recommended is the last six Apps launched (`MAX_RECENT_APPS` in `DockConfig.js`). Places is the only section that can be hidden (`startPlaces: []`). Add a setting to hide Recommended.

### Clock updates on the minute

The clock draws the time and the date (`Locale.ShortFormat`) and refreshes on a 15-second timer (`clockTimer` in `Service.qml`). A new minute can show up late. Arm the timer for the next minute.

## Later

### Compact Start menu, and All apps by category

The menu is one shape. Width is `Style.space(600)` plus 150px when Places is showing. Height follows the screen and caps near `Style.space(640)`. Pinned is six columns (`PINNED_COLUMNS`) and Recommended is two (`RECENT_COLUMNS`). All apps is one A–Z list with the letter jump. The catalog keeps `id`, `name`, `genericName`, `keywords` and `noDisplay`. The desktop entry itself is on the flattened App as `entry`, and categories are not passed into `catalog`.

A compact preset (fewer columns, shorter height, Recommended hidden) comes before a free resize. A second All apps grouping reads categories from the desktop entry the menu already holds. User-made pages (a saved list in the shape of `startPins`) wait until that view has been used.

### Skip the reveal slide

With auto-hide on, the Dock slides over `slideDurationMs` (150) with an in-out cubic ease (`Service.qml`). Add a setting to show and hide it with no animation.

### Scroll on the Status button changes the volume

Scrolling the wheel over the Status button steps the volume (and a middle click mutes), as on the Windows taskbar. It would use the same `volume` and `mute` commands as the flyout (`QuickSettings.command`), so no new write path. Wait until the flyout has been used.

### More Quick Settings tiles

Night light (`omarchy-toggle-nightlight`) and stay awake (`omarchy-toggle-idle`) as tiles, and an arrow on the Wi-Fi and Bluetooth tiles that opens Omarchy's own network and Bluetooth panels for choosing a network or a device (the flyout only switches the radios). Each needs a way to read its state in process first, and a row in the command table of `QuickSettings.js`.

### A clock calendar, when the Omarchy bar is hidden

[ADR 0005](adr/0005-the-taskbar-shows-quick-settings.md) leaves it out because Omarchy's bar at the top has it. For a user who hides that bar, a month grid on a click of the clock is what the Dock then lacks. Not started: no request behind it. (The tray's icons are the tray overflow, [ADR 0006](adr/0006-the-taskbar-shows-the-tray-overflow.md).)

## Declined

Anything under [SPEC.md](SPEC.md) "Out of scope" stays declined, including the floating frame in [ADR 0002](adr/0002-startbar-is-only-a-taskbar.md). Reopen one by changing that decision first. Shipped behaviour stays in the spec. Do not re-file it here.

These are declined only here:

| Idea | Standing decision |
| --- | --- |
| Plugin widgets of the Omarchy bar, a touch spacing mode | A plugin widget is hosted by Omarchy's bar only (the plugin kit gives a `service` like StartBar no way to place one), so it stays on the Omarchy bar. The Dock's status is the optional clock, with `showQuickSettings` the Status button ([ADR 0005](adr/0005-the-taskbar-shows-quick-settings.md)) and with `showTray` the tray's icons behind a `^` ([ADR 0006](adr/0006-the-taskbar-shows-the-tray-overflow.md)). |
| A skin format, acrylic, or a private accent | Colours and fonts follow the Omarchy theme. The spec's `colorScheme`, opacity, `transparent` and `startIcon` are the look controls. |
| A matrix of click and modifier actions | Left click focuses or launches, middle click launches a new instance, right click opens the Item menu or the Bar menu. The Start button runs one command. |
| A backup button | The plugin's entry in `~/.config/omarchy/shell.json` is the backup, including Pins, Placed Pin positions, Start Pins and recent Apps. |
| Suggestions from a local model | Recommended can rank launches the plugin already stores. |
