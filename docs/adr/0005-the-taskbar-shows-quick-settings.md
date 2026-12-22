# The taskbar shows Quick Settings

Reopens one part of the decline in `docs/IDEAS.md` ("Tray, widgets, battery, network, a touch spacing mode"): StartBar now draws a Status button before the clock and a Quick Settings flyout (Wi-Fi, Bluetooth, Do Not Disturb, volume, brightness, battery), opt-in by `showQuickSettings` (off by default; behaviour in `docs/SPEC.md` "Quick Settings"). Tray icons, widgets and a touch spacing mode stay declined, and the clock gets no calendar. [ADR 0002](0002-startbar-is-only-a-taskbar.md) is unchanged: this is still only a taskbar.

**Why reopen it.** The decline rested on "the Omarchy bar is at the top of the screen; the Dock's status is the optional clock". That holds for someone who keeps Omarchy's bar. A user who moves the Dock to the bottom as their only bar (omadows' `--taskbar` preset does) has no volume, network, Bluetooth or battery within reach, and a Windows 11-style taskbar has them at its right end. Only that part is reopened, and only as an option.

**D1. StartBar draws it natively; there is no separate Quick Settings plugin.** The plugin kit lets only a `kind: "bar"` plugin host another plugin's widget (`pluginShellForBarEntry`, `pluginHasBarCapabilities` in Omarchy's `shell.qml`) and a `PopupCard` needs a bar; StartBar is a `service`, so a widget plugin cannot be placed in its bar through the kit. Loading QML from another plugin's folder would make a marketplace-reviewed plugin run code it does not ship, with a wide, unversioned contract between two repositories. A window owned by another plugin would have to mirror the Dock's edge, bar height, reveal slide, auto-hide hold, per-monitor panels and Start menu exclusion, with IPC both ways, and the button would still be drawn by StartBar. A QML file vendored into two repositories is a second copy with no second host. Drawing it in StartBar also gives every StartBar user the Windows right end, not only omadows users.

**D2. The flyout lives inside StartBar's panel window**, as the Start menu does: the panel is already a full-screen layer surface with an input mask, an outside-click catcher and keyboard focus while a menu is open. No new layer surface and no popup grab (the grab broke the Item menu on top and left Docks, see `docs/testing.md`). Where it stands is a pure function (`DockPlacement.quickSettings`).

**D3. Reads happen in process; every write is one fixed command.** Wi-Fi, Bluetooth, volume and battery are read from Quickshell's own modules, Do Not Disturb and the backlight by a read-only command. Writes are argument lists from one table in `QuickSettings.js`, run with no shell (the table is in SPEC.md and `docs/SECURITY.md` once it ships). Why: the test session shares the machine's real radios and sound server, and a command run by name can be refused there by the session's guard, where an in-process write could not. One rule in one place, unit-tested, and one row each in the security table. A value is validated before it is placed in an argument (volume 0..1, brightness 1..100, a boolean for a radio); an unknown name runs nothing.

**D4. It degrades silently.** The modules it imports are loaded only while `showQuickSettings` is on and in one file, so a Quickshell update that drops one fails that loader and never the Dock. Each tile and row is hidden when its source is absent (no Wi-Fi device, no adapter, Do Not Disturb unreadable, no battery, no backlight). With nothing else the Status button still shows the volume.

**D5. The tray (StatusNotifier icons) and a calendar on the clock stay out.** Omarchy's bar already has both, and most users keep it. A tray host is a whole menu and overflow implementation with no one asking for it at the bottom of the screen. Both are candidates in `docs/IDEAS.md`, for a user whose Omarchy bar is hidden. The clock keeps its label and gets no click.

**Also decided:**
- Colours come only from StartBar's palette and `colorScheme`; the glyphs are Nerd Font code points in the shell's monospace font, as Omarchy's own bar does. No Windows assets: "Quick Settings" is a generic term (Android uses it too), the layout (tiles, a slider, a battery line) is a common one.
- The keys are the Command key `keyQuickSettings` (unset by default: Super+A is Omarchy's "Select all", and a bound key wins) and the IPC calls `quickSettings` and `closeQuickSettings`.
- Off by default, so a user who leaves it off sees no change on update.

**Consequences:**
- A new setting and its docs row, a new pure module (`QuickSettings.js`) and an optional `status` input to `DockGeometry.js` (callers that omit it, and their tests, are unchanged).
- The Dock's end block is the Status button and the clock: the Items give up its room, as they do for the clock.
- The Battery and brightness rows cannot be seen on a machine without them. They rest on unit tests until someone with a laptop runs it.
