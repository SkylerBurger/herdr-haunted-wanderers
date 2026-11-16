# Haunted Wanderer

A haunted-house reskin for the [Herdr](https://herdr.dev) desktop app. Spaces become rooms in the house, agents become named ghosts and monsters, and they wander a candlelit hallway while they work.

The folders mirror Herdr's home (`~/.config/herdr-app/`), so each file goes back to the same path there.

## What's here

| Path | What it is |
|---|---|
| `themes/haunted.json` | Theme: near-black purple, ghost-green accent, candle-amber cursor |
| `layouts/haunted.json` | The layout (cloned from Herdr's `main`): woodcut manor background, wood sidebar, see-through terminals, gilded pane frames, hallway strip |
| `layouts/haunted.png` | Preview shown in Settings → Look (`haunted.svg` is the old, unused one) |
| `mods/haunted-rooms/` | "The House": each space is a room with its own backdrop, and its agents (its worktrees' too) walk the floor as their creatures. Click a room icon to move the space to another room, a creature to go to its pane (cloned from `spaces`) |
| `tools/room_backdrops.py` | Draws the room backdrops into `mods/haunted-rooms/backdrops/`. Not copied into Herdr |
| `mods/haunted-ghosts/` | "Ghosts & Ghouls": agents as creatures (cloned from `agents`). Click a creature to name it and choose its kind |
| `mods/haunted-wanderers/` | The hallway where each agent's creature wanders |
| `art/haunted/` | Background, wood and hallway art. In use: `haunted_house.png`, `wood-dark-2.jpg`, `hallway.svg`. The rest are earlier versions or sources |

Room and creature picks and names aren't stored here. Herdr keeps them in its own `shared.json` (`haunted.rooms`, `haunted.creatures`).

## Workflow

```zsh
bin/pull      # copy the live files from Herdr into this repo, then commit
bin/install   # restore: copy this repo's files into Herdr (asks first, never deletes)
```

After installing, run `herdr-app check` on each mod and `herdr-app do layout.switch --name haunted`.

## Tuning

- **Terminal see-through:** `terminal_opacity` in `layouts/haunted.json`
- **Gap darkness:** the `work-body` node's `background` in `layouts/haunted.json`
- **Icon sizes:** constants at the top of `mods/haunted-rooms/main.js` and `mods/haunted-ghosts/main.js`
- **Room backdrops:** edit `tools/room_backdrops.py` and run it. Herdr caches images by path, so bump `VERSION` there and `BACKDROP_VERSION` in `mods/haunted-rooms/main.js` together, then delete the old `-<n>.svg` files
- **Room creature speed and size:** `ROAM_PERIOD`, `DRIFT_PERIOD`, `GUEST` in `mods/haunted-rooms/main.js`
- **Hallway speed:** `ROAM_PERIOD`, `DRIFT_PERIOD`, `BOB_PERIOD`, `BOB_HEIGHT` in `mods/haunted-wanderers/main.js`
- **Wood darkness:** regenerate from `art/haunted/wood.jpg` with ImageMagick under a **new filename** (Herdr caches images by path), then point the `sidebar` background at it:
  `magick wood.jpg -modulate 42,100,100 -fill "#2a1206" -colorize 30% -quality 88 wood-dark-3.jpg`

## Watch out

- The cloned mods don't get Herdr's updates to the shipped `spaces` and `agents` mods. If a release improves those, re-clone them and re-apply the haunted edits.
- The creature and room lists are copied into all three mods, because mods can't import each other. Change them everywhere, in the same order.
- `haunted_house.png` and `wood.jpg` came from outside sources. Check their licenses before publishing this repo anywhere public.

The full build notes, decisions and gotchas are in the GHOST-1 note in Skyler's Obsidian vault.
