# The haunted files, relative to Herdr's home. bin/pull and bin/install both use this list.
HAUNTED_PATHS=(
  themes/haunted.json
  layouts/haunted.json
  layouts/haunted.png
  layouts/haunted.svg
  art/haunted
  mods/haunted-rooms
  mods/haunted-ghosts
  mods/haunted-tabs
  mods/haunted-pane
  mods/todo
)

# The house and wood backgrounds. The repo's layout always ships the SVG defaults;
# each user's own picks live only in their Herdr home.
HAUNTED_LAYOUT=layouts/haunted.json
DEFAULT_HOUSE_IMAGE=art/haunted/manor.svg
DEFAULT_WOOD_IMAGE=art/haunted/wood.svg

# Prints a layout's house and wood image paths, one per line.
haunted_backgrounds() {
  jq -r '.background.image, (.. | objects | select(.id? == "sidebar") | .background.image)' "$1"
}

# Sets a layout's house and wood image paths in place, without a trailing newline (as Herdr writes it).
set_haunted_backgrounds() {
  local file=$1 house=$2 wood=$3 json
  json=$(jq --arg h "$house" --arg w "$wood" \
    '.background.image = $h | (.. | objects | select(.id? == "sidebar")).background.image = $w' "$file")
  printf '%s' "$json" > "$file"
}
