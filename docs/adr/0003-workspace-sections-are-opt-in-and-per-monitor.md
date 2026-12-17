# Workspace Sections are opt-in, per monitor, and keyed by workspace id

StartBar 2.0 can group a Dock's Items by workspace (`workspaceSections`), as Spacedock does ([priard/spacedock](https://github.com/priard/spacedock), MIT; its behaviour was studied from its README and source, and StartBar's code is written for StartBar's own Dock). The decisions below shape it; the behaviour is in `docs/SPEC.md` "Workspace Sections".

**Opt-in, off by default.** Merging to `main` ships to every user, and a 1.x user's Dock must look the same after the update. Turning it on is a toggle in the bar's menu or the settings window.

**Per-monitor Sections, not "every Dock shows the same Items".** In classic mode every Dock shows the same Items. A Section is a workspace, and a workspace belongs to one monitor, so each Dock draws the Sections of its own monitor and the Docks differ. Omarchy gives each monitor a block of ten workspaces and counts Super+N within it, so a Section's label is its slot in the block, as on Omarchy's own bar. The shelf (`pins`) is the same on every Dock. Classic mode is unchanged.

**Pins keyed by absolute workspace id.** `workspacePins` maps a workspace id (any positive integer) to its Pins; Hyprland and Omarchy both use ids, and Omarchy keeps a monitor's block stable by the monitor's identity. A guest (a workspace Omarchy renumbered into the host's block when a monitor was unplugged) is read and written under the id it had before the merge, so its Pins come back with the monitor. Spacedock's limit of 1 to 99 would leave this machine's ids (151 to 160) unpinnable, so it is not copied.

**One home per App.** An App is pinned to the shelf or to one workspace, never both: pinning anywhere removes it elsewhere. A shelf Pin's Windows still show in the Section of the workspace they are on. Turning Sections off keeps every Pin: classic mode shows the shelf, then the workspace Pins.

**Placed is off in Sections mode.** Placed positions are absolute indexes in one row, which collide once the row is made of Sections of different lengths. A drop inside a Section pins the App to that workspace at that index, so order lives in `workspacePins`; unpinned Windows keep Launch Order.

**Reordering workspaces is one Lua chunk with undo, and no journal.** Dragging a label renumbers the workspaces between its place and the drop's through a spare id, in one `hyprctl repl` chunk that checks each step and puts everything back on any failure. Only after it says `ok` are the workspace Pins and Omarchy's saved layout files moved to follow. A crash between the two leaves a Pin or a saved layout mode one step off, which the user fixes by hand: a journal to repair that window would cost far more than the window is worth (Spacedock spends about a thousand lines on it).

**Consequences:**
- Nothing in the file or setting names changes for 1.x users; two new keys (`workspaceSections`, `foldSections`) and `workspacePins` are added.
- No drag between two Docks (each is its own window): pinning to another monitor's workspace is a menu action only.
- No overflow menu: with folding on (the default), an inactive Section is a label and one stack.
- Refused reorders (a special workspace, a guest, a workspace with a minimized Window, two monitors) say why in a tooltip and change nothing.
