// The settings window's contents (docs/SPEC.md "Settings window"). No Quickshell or
// QML imports, so Node loads it with test/qmlimport.js, like DockConfig.js, which
// re-exports `settingsSchema` and resets every field listed here.

.import "SnapKeys.js" as SnapKeys
.import "CommandKeys.js" as CommandKeys
.import "SuperTap.js" as SuperTap

// Groups of fields, each { key, label, type, ... } with type one of bool, choice
// (options: [{ value, label }]), int and slider (min, max, step), text and list. Pins, Placed positions, startPins and recentApps are not here: the
// Dock and Start menu manage those themselves. A test checks this covers
// exactly the keys effectiveView understands.
function settingsSchema() {
  var groups = [
    {
      title: "Taskbar",
      fields: [
        {
          key: "alignment", label: "Icon alignment", type: "choice",
          options: [{ value: "center", label: "Center" }, { value: "left", label: "Left" }],
        },
        {
          key: "position", label: "Position", type: "choice",
          options: [{ value: "top", label: "Top" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }, { value: "bottom", label: "Bottom" }],
          hint: "Which screen edge the Dock sits on",
        },
        {
          key: "colorScheme", label: "Colors", type: "choice",
          options: [{ value: "theme", label: "Theme" }, { value: "dark", label: "Dark" }, { value: "light", label: "Light" }],
          hint: "Follow the Omarchy theme, or a fixed palette",
        },
        { key: "barHeight", label: "Bar height", type: "int", min: 24, max: 96, step: 2, unit: "px" },
        { key: "edgeSpacing", label: "Edge spacing", type: "int", min: 0, max: 48, step: 2, unit: "px", hint: "Space at the bar's start, and between the bar and what rises from it" },
        { key: "iconSize", label: "Icon size", type: "int", min: 16, max: 128, step: 2, unit: "px", hint: "Largest icon; icons also fit inside the bar height" },
        { key: "transparent", label: "Transparent bar", type: "bool", hint: "Icons only, no background" },
        { key: "opacity", label: "Bar opacity", type: "slider", min: 0, max: 1, step: 0.05, enabledWhen: { key: "transparent", is: false } },
        { key: "showClock", label: "Clock", type: "bool" },
        { key: "showQuickSettings", label: "Quick Settings", type: "bool", hint: "Network, volume and battery icons before the clock" },
        { key: "showTaskView", label: "Task View button", type: "bool", hint: "A button after Start that runs the command below; hidden while the command is empty" },
        { key: "taskViewCommand", label: "Task View command", type: "text", hint: "A shell command, e.g. omarchy-shell shell toggle io.github.bmaltais.omaview; empty hides the button", enabledWhen: { key: "showTaskView", is: true } },
        { key: "showTray", label: "Tray overflow", type: "bool", hint: "A ^ button at the right end that opens the system tray's icons" },
        { key: "showWorkspaceBadge", label: "Workspace badge", type: "bool", hint: "Workspace number or name over each icon" },
        { key: "autoHide", label: "Auto-hide", type: "bool", hint: "Hide the bar until the pointer rests on the bottom edge" },
        { key: "reserveSpace", label: "Reserve space", type: "bool", hint: "Windows stop at the Dock instead of running under it", enabledWhen: { key: "autoHide", is: false } },
        { key: "revealDelayMs", label: "Reveal delay", type: "int", min: 50, max: 2000, step: 50, unit: "ms", hint: "Pointer rests on the edge this long", enabledWhen: { key: "autoHide", is: true } },
        { key: "hideDelayMs", label: "Hide delay", type: "int", min: 50, max: 3000, step: 50, unit: "ms", hint: "After the pointer leaves", enabledWhen: { key: "autoHide", is: true } },
      ],
    },
    {
      title: "Windows",
      fields: [
        { key: "groupWindows", label: "Group windows of one app", type: "bool", hint: "One stacked icon per app; hover it to pick a window" },
        { key: "workspaceSections", label: "Group by workspace", type: "bool", hint: "The Dock shows each workspace's apps as a Section with its number; pin an app to a workspace" },
        { key: "foldSections", label: "Fold other workspaces", type: "bool", hint: "A workspace you are not on becomes a stack of its icons; rest the pointer on it to open it", enabledWhen: { key: "workspaceSections", is: true } },
        { key: "showPreviews", label: "Window previews", type: "bool", hint: "Hover thumbnails" },
        { key: "previewSlide", label: "Slide-up preview", type: "bool", hint: "The preview rises out of the Dock edge when it appears", enabledWhen: { key: "showPreviews", is: true } },
        { key: "previewPeek", label: "Show window on preview hover", type: "bool", hint: "Hovering a thumbnail brings that window into view; moving away puts things back", enabledWhen: { key: "showPreviews", is: true } },
        { key: "previewWarpPointer", label: "Pointer follows preview click", type: "bool", hint: "Move the pointer into the window you click", enabledWhen: { key: "showPreviews", is: true } },
        {
          key: "newWindowWorkspace", label: "New windows on their own workspace", type: "choice",
          options: [{ value: "off", label: "Off" }, { value: "normal", label: "Normal" }, { value: "maximized", label: "Maximized" }, { value: "fullscreen", label: "Full screen" }],
          hint: "A window that opens beside others moves to an empty workspace, shown this way",
        },
        { key: "focusFollowsMouse", label: "Focus follows mouse", type: "bool", hint: "Hovering a window gives it keyboard focus, without a click" },
        { key: "raiseOnFocus", label: "Raise window on focus", type: "bool", hint: "A floating window that gets focus, by hover or otherwise, comes to the front" },
        { key: "snapLayouts", label: "Snap layouts", type: "bool", hint: "A window's menu offers screen layouts: a floating window is placed in a zone, tiles are reshaped or swapped" },
        { key: "snapFillOthers", label: "Snap fills the other windows", type: "bool", hint: "The workspace's other windows, most recent first, take the layout's remaining zones (they become floating)", enabledWhen: { key: "snapLayouts", is: true } },
        { key: "hideOmarchyDock", label: "Hide Omarchy's dock", type: "bool", hint: "Turns off the dock Omarchy shows on floating workspaces" },
      ],
    },
    {
      title: "Start menu",
      fields: [
        { key: "showStart", label: "Start button", type: "bool" },
        { key: "startHoverOpen", label: "Open built-in menu on hover", type: "bool", hint: "Rest the pointer on the Start button to open it (built-in menu only)", enabledWhen: { key: "showStart", is: true } },
        { key: "startCommand", label: "Start button action", type: "text", hint: "\"builtin\" for the built-in menu, or a shell command", enabledWhen: { key: "showStart", is: true } },
        { key: "startIcon", label: "Start icon", type: "text", hint: "grid, omarchy, arch, linux, an icon name, or an image path", enabledWhen: { key: "showStart", is: true } },
        SuperTap.settingsField(),
        { key: "startPlaces", label: "Places", type: "list", hint: "Folders in the Start menu's left column" },
      ],
    },
  ];
  // The Keyboard page: the Command keys, then the picker's own keys.
  groups.push({ title: "Keyboard", fields: CommandKeys.settingsFields().concat(SnapKeys.settingsFields()) });
  return groups;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { settingsSchema: settingsSchema };
}
