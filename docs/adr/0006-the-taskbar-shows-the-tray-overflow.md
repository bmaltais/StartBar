# The taskbar shows the tray overflow

Reopens one more part of the decline in `docs/IDEAS.md` ("Tray icons"), the part [ADR 0005](0005-the-taskbar-shows-quick-settings.md) D5 left out: StartBar now draws a `^` button before the Status button and a flyout with the system tray's icons, opt-in by `showTray` (off by default; behaviour in `docs/SPEC.md` "Tray overflow"). Plugin widgets of the Omarchy bar, a touch spacing mode and a calendar on the clock stay declined. [ADR 0002](0002-startbar-is-only-a-taskbar.md) is unchanged: this is still only a taskbar.

**Why reopen it.** Same reason as Quick Settings: a user who moves the Dock to the bottom as their only bar (omadows' `--taskbar` preset) has no Omarchy bar, so the apps that live in the tray (a VPN client, a sync tool, a chat app, a Steam or Discord icon) have nowhere to be reached, and a Windows 11 taskbar has them behind the `^` left of Quick Settings. D5 expected a tray host to be "a whole menu and overflow implementation with no one asking"; someone asked, and a read of Quickshell and of Omarchy's own tray shows it is much less: the host (registration, icon, status, activation) is Quickshell's `SystemTray` module, and the menu is `QsMenuOpener`, so StartBar draws one grid and one list of rows.

**D1. Only the overflow, as one flyout; no icons in the bar itself.** Windows pins a few icons next to the clock and puts the rest behind `^`. Here every icon is behind the `^`: no pin or hide lists (Omarchy's tray has them), no icons beside the Status button. One surface, one way to open it, nothing to configure. Pinning would be a later row in `docs/IDEAS.md` if someone asks.

**D2. The flyout lives inside StartBar's panel window and shares Quick Settings' placement**, as ADR 0005 D2 says for that flyout: the same catcher, mask, exclusive keyboard focus and reveal hold, and `DockPlacement.quickSettings` places both, because both rise from the end block with the same rule. The three flyouts (Start menu, Quick Settings, the tray) are never open together.

**D3. The app's menu is drawn in the card, not by Quickshell.** The brief was to use Quickshell's own menu display (`SystemTrayItem.display`, `QsMenuAnchor`) and not reimplement DBusMenu. Checked against Quickshell 0.3.2 and Omarchy's tray: both draw a platform menu, which Quickshell refuses unless the shell's root file says `//@ pragma UseQApplication`, and Omarchy's `shell.qml` does not (a plugin cannot change it). Omarchy's own tray hit this and draws its menus with `QsMenuOpener` (`QsMenuEntry` rows, with a stack of openers for submenus); so does StartBar. The DBusMenu protocol, the entries and their state are still Quickshell's; StartBar draws rows (text, icon, separator, check, submenu arrow) and calls `triggered()`. `display()` is kept for an item that has a context menu but no menu layout, and Omarchy's `omarchy-tray-context-menu <id>` for one with neither (Wine apps), as Omarchy's tray does. The menu replaces the icons inside the same card, with a header row that goes back a level, so no second surface can be left open or take the keyboard.

**D4. Reads in process; acting is the item's own methods.** The tray is read from Quickshell's module, in one file (`TrayState.qml`) that a Loader loads only while `showTray` is on, so a Quickshell update that drops the module fails that loader and never the Dock (the `^` button then stays away). The write paths are `activate`, `secondaryActivate`, `scroll`, `display`, a menu entry's `triggered` and the one command above, all made on a click in the flyout (`docs/SECURITY.md`). Icon names, titles and menu text are the apps' strings: images through Quickshell's provider only (`TrayOverflow.iconSource`), text as `Text.PlainText`, never run.

**D5. The test session never clicks an icon.** The nested shell shares the user's session bus, so a click on an icon would activate their real app. The session is checked by opening the flyout and looking, and what a click does rests on the unit tests and the owner's checklist (`CONTRIBUTING.md`). `omarchy-tray-context-menu` is in the session's guard list.

**Also decided:**
- Passive items are left out, as Omarchy's tray does; the registration order is kept. Omarchy's hiding of items its own widgets replace (Dropbox, Superwhisper) is not copied: those widgets are on the Omarchy bar.
- Colours come only from StartBar's palette and `colorScheme`; the chevron is a Nerd Font glyph pointing the way the flyout opens. A symbolic icon is painted in the text colour, as Omarchy's tray does.
- Command key `keyTray` (unset by default) and the IPC calls `tray` and `closeTray`.
- Not done, for want of a present need: tooltips, arrow-key movement across the icons, double-click activation for Wine apps.
- Off by default, so a user who leaves it off sees no change on update.

**Consequences:**
- A new setting and its docs row, a new pure module (`TrayOverflow.js`), and an optional `tray` input to `DockGeometry.js` (callers that omit it, and their tests, are unchanged): the end block is `[^][status][clock]`, and the Items give up its room.
- Another 250 lines of QML for the menu rows; the part of Omarchy's tray that was written for the same reason is the model for them.
- Apps that publish no menu and no ContextMenu method have nothing to show; they are as dead here as in Omarchy's tray.
