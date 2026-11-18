# Herdr Haunted Wanderers

A haunted-house reskin for the [Herdr](https://herdr.dev) desktop app. Spaces become rooms in the house, agents become named ghosts and monsters, and they wander their space's room while they work.

The folders mirror Herdr's home (`~/.config/herdr-app/`), so each file goes back to the same path there.

## What's here

| Path | What it is |
|---|---|
| `themes/haunted.json` | Theme: near-black purple, ghost-green accent, candle-amber cursor |
| `layouts/haunted.json` | The layout (cloned from Herdr's `main`): SVG manor and wood backgrounds by default, see-through terminals, gilded pane frames |
| `layouts/haunted.png` | Preview shown in Settings → Look, drawn by `tools/layout_preview.py` (`haunted.svg` is the old, unused one) |
| `mods/haunted-rooms/` | "The House": each space is a room with its own backdrop, and its agents (its worktrees' too) walk the floor as their creatures. Click a room icon to move the space to another room, a creature to go to its pane. The picture button in its header opens Decorate (see below) (cloned from `spaces`) |
| `tools/room_backdrops.py` | Draws the room backdrops into `mods/haunted-rooms/backdrops/`. Not copied into Herdr |
| `tools/layout_preview.py` | Draws `layouts/haunted.png` from the default backgrounds with headless Chrome. Not copied into Herdr |
| `mods/haunted-ghosts/` | "Ghosts & Ghouls": agents as creatures (cloned from `agents`). Click a creature to name it and choose its kind |
| `mods/haunted-tabs/` | "Haunted Tabs": the tab bar, with each agent tab showing its agent's creature (the same pick or hashed kind as Ghosts & Ghouls) in place of the program icon. Tabs without an agent keep their program's icon (cloned from `tabs`) |
| `art/haunted/` | The default backgrounds: `manor.svg` (main panel) and `wood.svg` (side panel). `hallway.svg` is the old hallway strip, kept as the Ballroom backdrop's model |

Room and creature picks and names aren't stored here. Herdr keeps them in its own `shared.json` (`haunted.rooms`, `haunted.creatures`), along with the rooms the house gave out (`haunted.rooms.given`). A new space goes to a room nobody is in yet, at random; rooms only double up once every room is taken.

## Your own backgrounds

The layout ships with the SVG defaults. To use your own images, click the picture button in The House header to open **Decorate**. It has a gallery for each panel:

- **Main Panel:** the background behind everything
- **Side Panel:** the background behind the sidebar

Click an image to use it, drop an image from Finder onto a panel to add it, or click **×** to delete one you added (the defaults can't be deleted). **Open the images folder** opens the folder below.

Each panel's images are whatever image files (PNG, JPEG, GIF, WebP or SVG) are in its folder in Herdr's home, so you can also add them with Finder:

```
~/.config/herdr-app/art/haunted/custom/
  main-panel/
  side-panel/
```

Dropped images keep their names, plus `-2` and so on if the name is taken. These folders stay on your machine: `art/haunted/custom/` is gitignored, `bin/pull` doesn't copy it, and `bin/pull` always writes the SVG defaults into the repo's layout, so your own picks never get committed. `bin/install` keeps the backgrounds your layout already uses.

## Workflow

```zsh
bin/pull      # copy the live files from Herdr into this repo (backgrounds reset to the defaults), then commit
bin/install   # restore: copy this repo's files into Herdr (asks first, never deletes, keeps your backgrounds)
```

After installing, run `herdr-app check` on each mod and `herdr-app do layout.switch --name haunted`.

## Tuning

- **Terminal see-through:** `terminal_opacity` in `layouts/haunted.json`
- **Gap darkness:** the `work-body` node's `background` in `layouts/haunted.json`
- **Icon sizes:** constants at the top of `mods/haunted-rooms/main.js` and `mods/haunted-ghosts/main.js`
- **Room backdrops:** edit `tools/room_backdrops.py` and run it. Herdr caches images by path, so bump `VERSION` there and `BACKDROP_VERSION` in `mods/haunted-rooms/main.js` together, then delete the old `-<n>.svg` files
- **Room creature speed and size:** `ROAM_PERIOD`, `DRIFT_PERIOD`, `GUEST` in `mods/haunted-rooms/main.js`
- **Default backgrounds:** edit `art/haunted/manor.svg` and `wood.svg`. Herdr caches images by path, so an edit may not show until Herdr restarts
- **Darkening your own side panel image:** ImageMagick works well, for example
  `magick my-wood.jpg -modulate 42,100,100 -fill "#2a1206" -colorize 30% -quality 88 my-wood-dark.jpg`.
  Save it under a **new filename** (Herdr caches images by path), then add it through Decorate

## Watch out

- The cloned mods don't get Herdr's updates to the shipped `spaces` and `agents` mods. If a release improves those, re-clone them and re-apply the haunted edits.
- The creature list (and its hash) is copied into both `haunted-ghosts` and `haunted-rooms`, because mods can't import each other. Change it in both, in the same order.
- Herdr caches images by path. If you delete an image in Decorate and later add a different picture with the same name, the old one may show until Herdr restarts.
- Earlier commits contain raster backgrounds from outside sources (`haunted_house.png`, `wood.jpg` and its darkened copies). They're deleted now but still in the git history. Before making this repo public, rewrite the history (`git filter-repo`) or start a fresh repo from a clean commit.

The full build notes, decisions and gotchas are in the GHOST-1 note in Skyler's Obsidian vault.
