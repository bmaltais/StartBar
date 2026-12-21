# shellcheck shell=bash
# A short clip of the Dock grouped by workspace, cropped from the session: the pointer rests on folded Sections, which open,
# then a click on a workspace's number goes there. It ends on the workspace it began on, so that the animation loops. Run it with
# scripts/tour.sh scripts/tours/sections-clip.sh [--install].
#
# It runs in a sandbox, like the hero tour (see scripts/tours/common.sh).

# shellcheck source=tours/common.sh
source "$TOUR_DIR/common.sh"
TOUR_OUT=screenshots/sections-clip.avif
# The Dock, over the theme's wallpaper, with a margin.
TOUR_CROP=640x120+0+680
TOUR_MAX_SECONDS=120

with_settings '{"workspaceSections": true, "pins": ["com.mitchellh.ghostty"], "workspacePins": {"2": ["microsoft-edge"], "4": ["com.microsoft.VSCode"]}}'

tour_setup() {
  pose folio "Documents" 2a3550 2
  pose obsidian "Notes" 3d3a52 3
  pose btop "btop" 4a2f3a 4
  item_center '.key == "ws:4/stack"' >/dev/null || item_center '.appId == "btop"' >/dev/null
  hyprctl dispatch 'hl.dsp.focus({ workspace = "2" })' >/dev/null
  item_center '.key == "ws:4/stack"' >/dev/null
  settle_focus
}

tour_play() {
  local x y
  glide 500 690; sleep 1.2
  # Rest on a folded Section: it opens to show the workspace's Pins and windows.
  read -r x y < <(item_center '.key == "ws:4/stack"')
  glide "$x" "$y"; sleep 2.2
  # Its window's icon goes to that workspace, and that Section stays the open one.
  read -r x y < <(item_center '.appId == "btop"')
  glide "$x" "$y"; sleep 1.0
  click "$x" "$y" 2.0
  # A number goes to its workspace.
  read -r x y < <(item_center '.key == "ws:2/label"')
  glide "$x" "$y"; sleep 0.8
  click "$x" "$y" 1.8
  glide 500 690; sleep 1.0
}
