# What StartBar does with data it does not control

A reviewer's checklist, from the marketplace reviews of 1.2.1 to 1.2.4 and a pass over the whole source. Each row is a place where text, files or processes from outside the plugin reach it, and what bounds it. `test/textFormat.test.js`, `test/plainText.test.js`, `test/dockIcons.test.js` and `test/dockHyprland.test.js` hold the checks that can be automated.

| Outside data | Where it goes | What bounds it |
| --- | --- | --- |
| The clipboard | Nothing reads it on its own. No native `TextInput` exists in the plugin (`PlainField.qml`). Ctrl+V runs `wl-paste` | `timeout 1`, `head -c 4096`, one line, control characters dropped, at most the field's `maxLength` (`PlainText.js`) |
| Window titles and classes (any app sets them) | Tooltips, Previews, Letter Tiles, App matching | Cut to 256 characters when read (`DockModel.clipText`); drawn as `Text.PlainText`, elided |
| Every other string drawn (App names, paths, settings) | `Text` items | All are `Text.PlainText`, so no HTML or `<img>` is ever parsed, and a test fails on one that is not |
| Window addresses | Hyprland commands | Must be hex (`normalizedAddress`), passed to `bash` as an argument, never spliced into the script |
| Icon names (`Icon=` of a desktop entry) | `Quickshell.iconPath`, then a file search on a miss | Only `[A-Za-z0-9._+-]` names are searched for, as an argument; `find -type f` (no pipes or devices), `timeout 5`, 200 lines |
| Workspace ids and names, Omarchy's `monitors/workspaces`, `workspaces-merged` and `workspace-layouts/` files | Section labels, the reorder's Lua and file moves | Lines that do not parse are dropped (`DockSections.js`); only whole numbers reach the Lua chunk and the layout paths (`DockWorkspaceOrder.js`, `DockLayoutFiles.js`); the layout files are replaced all or nothing, each checked against the text that was read and never overwritten if saved again meanwhile, in a hidden `.startbar-reorder.*` folder of the layouts folder that has no `.lua` name, so Omarchy never loads it |
| Hyprland's binds (`hyprctl -j binds`) | Command keys, the "Taken by" note | Compared only; a bind's description is drawn as `Text.PlainText`, and the Lua run is built from StartBar's own tables and validated chords (`CommandKeys.js`) |
| Key and mouse events, while `startOnSuperTap` is on | `SuperTap.lua`, a listener inside Hyprland | It reads each key's code only to tell Super from anything else, keeps no code, writes nothing and sends nothing; the one thing it can do is run `omarchy-shell io.github.bmaltais.startbar startMenu`, a command fixed in `SuperTap.js`. The file path in the `hyprctl eval` chunk is the plugin's own, quoted (`CommandKeys.lua`) |
| Start menu search text | Filtering Apps | Plain `indexOf` (no regular expression), at most 256 characters |
| Places (your config) | `xdg-open` | An argv, never a shell; a path starting with `-` is made relative (`StartMenu.openCommand`) |
| `startCommand` and the Power rows | `bash -lc` | The command is yours (a setting) or fixed in `StartMenu.js`; nothing from a window or the clipboard is added to it |
| `shell.json`, `user-dirs.dirs`, `~/.face`, `startIcon` | Settings, Places, the avatar | Your own files. `JSON.parse` is wrapped in `try`; `~/.face` is checked with `test -f` first. They are read whole, as the shell reads its own config |

Not done: caret movement, selection and IME composition in the text fields, which a native `TextInput` would give but reads the clipboard to do.
