# Herdr Haunted Wanderers

A haunted-house reskin for the [Herdr](https://herdr.dev) desktop app. Spaces become rooms in the house, agents become named ghosts and monsters, and they wander their space's room while they work. The Laboratory, a mad scientist's bench, shows your `/todo` plan for the day.

The folders mirror Herdr's home (`~/.config/herdr-app/`), so each file goes back to the same path there.

## Install

These steps are written so that you, or an agent like Claude Code, can follow them as is.

**You need:** the Herdr desktop app (the mods are cloned from Herdr 0.1.15–0.1.16 and run on 0.1.18; open it once so `~/.config/herdr-app/` exists), zsh, `jq`, `rsync` and git. On a Mac, `brew install jq` covers the only one that's usually missing.

1. **Get access and clone.** The repo is private, so ask Skyler to add you on GitHub first.

   ```zsh
   git clone https://github.com/SkylerBurger/herdr-haunted-wanderers.git ~/src/herdr-haunted-wanderers
   cd ~/src/herdr-haunted-wanderers
   ```

2. **Pick your mods.** Read [The mods](#the-mods) and decide which ones to leave out. Installing everything is fine too.

3. **Install.** This copies the files into Herdr's home. It never deletes anything there, and it keeps any backgrounds you picked before. Leave off `--without` to install every mod:

   ```zsh
   bin/install --yes                          # everything
   bin/install --yes --without todo           # everything but the Laboratory
   ```

   Without `--yes` it asks before copying. If your Herdr home isn't `~/.config/herdr-app`, set `HERDR_APP_HOME`.

4. **Check and switch.** The installer prints the commands for the mods it installed. They look like this:

   ```zsh
   herdr-app check ~/.config/herdr-app/mods/haunted-rooms   # one line per installed mod
   herdr-app do layout.switch --name haunted
   ```

   Each check should say `check passed`. A `stranded script tasks` warning on `haunted-tabs` is expected and harmless. You can also switch layouts in Settings → Look.

5. **Laboratory only:** see [Using the Laboratory](#using-the-laboratory) to finish setting it up.

6. **Make it yours:** pick rooms, creatures and backgrounds as described in [Make it your own](#make-it-your-own).

To update later, `git pull` and run `bin/install` again with the same `--without` options. To undo, switch back to Herdr's `main` layout (`herdr-app do layout.switch --name main`). The haunted files can stay where they are; nothing uses them unless the `haunted` layout is showing.

## The mods

The theme, the layout and its art are always installed. They're what makes it look haunted. Every mod is optional. When you leave one out with `--without <mod>`, the installed layout uses Herdr's own mod in its place, so you get the stock version of that part of the window.

| Mod (`--without` name) | What you get | Without it, you get | Needs |
|---|---|---|---|
| `haunted-ghosts`: Ghosts & Ghouls | Agents in the sidebar as creatures (ghost, vampire, witch and others). Click one to name it and choose its kind | Herdr's `agents` list | — |
| `haunted-rooms`: The House | Spaces as rooms with their own backdrops, where your agents wander while they work. A room editor (name, room, color) and Decorate for your own backgrounds | Herdr's `spaces` list | `haunted-ghosts` |
| `haunted-tabs`: Haunted Tabs | Agent tabs show their creature, and the tab bar gets a **Today** button and a **Now** timer chip when the Laboratory is installed | Herdr's `tabs` bar | `haunted-ghosts` |
| `haunted-pane`: Pane header | Pane headers underlined in their room's color, with the focused pane tinted | Herdr's `pane` header | — |
| `todo`: The Laboratory | A board for the day plan from the `/todo` Claude Code skill, with done/skip, notes, timers and agents matched to items by Jira key | No Today panel | `haunted-rooms`, `haunted-ghosts`, and the `/todo` skill |

"Needs" means the mod loads the other one's images or shared state, so the installer won't leave out a mod that one you kept depends on. To keep only the creatures, for example:

```zsh
bin/install --yes --without haunted-rooms,haunted-tabs,haunted-pane,todo
```

**Skip the Laboratory unless you use `/todo`.** It only draws the plan that skill writes, so without the skill it has nothing to show. The skill is the `todo` plugin in the folioguard-plugins marketplace (`https://github.com/appfolio/folioguard-plugins`), which is internal to AppFolio. Its link allowlist and Jira-key matching are also set up for AppFolio's GitHub, Jira and Google tools.

### Using the Laboratory

1. Install the `todo` plugin in Claude Code and run `/todo setup`, then `/todo` once to brew today's plan.
2. Open the board with the **Today** button in the tab bar (needs `haunted-tabs`), or see [Opening it](#opening-it) for other ways.
3. For **Re-brew in background**, copy the skill's `unattended-strict-settings.json` (in the plugin's `skills/todo/` folder, under `~/.claude/plugins/`) to `~/.config/todo/` unchanged. See [Re-brew in background](#re-brew-in-background) for why.

## Make it your own

You change all of this by clicking in the window, and it stays on your machine: picks live in Herdr's `shared.json` and your images in Herdr's home, never in this repo. Reinstalling with `bin/install` keeps them. For changes that mean editing code (icon sizes, creature speed, the backdrops themselves), see [Tuning](#tuning).

| To change | Click | Needs |
|---|---|---|
| A space's room, its name and its color | The room's icon in The House | `haunted-rooms` |
| An agent's creature and name | The creature in the agents sidebar | `haunted-ghosts` |
| The main and side panel backgrounds | The picture button in The House header | `haunted-rooms` (or edit the layout by hand, below) |

### Rooms

Click a room's icon in The House to open its editor:

- **Name:** what the room is called on its row (blank goes back to its kind's name, like The Library). The space keeps its own name, on the line under it; rename that from Herdr's right-click menu. Names are kept in `haunted.rooms.names`, by space id.
- **Room:** which room the space is in, or **House decides** (the room the house gave it).
- **Color:** one of ten (Spectral purple, Ghost green, Candle amber, Blood red, Moonlight blue, Crypt teal, Pumpkin, Rose, Bone, Slime), or **Auto**, the color the house gives it. Picks are kept in `space.colors` as `#rrggbb`; Auto drops the pick, and the space gets one of the house's colors again.

The room's color tints its icon, the active room's glow ring, the active tab's outline (Haunted Tabs) and the headers of its panes (Pane header). Rooms that aren't active show their color on the icon only, so they don't pull focus.

Pane borders stay the layout's gold, with the theme's accent on the focused pane: Herdr gives every pane the same border look, so a per-room border would mean rewriting the layout on each space switch.

The ten rooms are The Library, The Attic, The Cellar, The Ballroom, The Kitchen, The Crypt, The Conservatory, The Study, The Laboratory and The Graveyard, each with its own backdrop. A new space goes to a room nobody is in yet; pick one by hand to put two spaces in the same room.

### Creatures

Click an agent's creature in the agents sidebar (Ghosts & Ghouls) to open **Name your ghoul**:

- **Name:** what the agent is called, up to 40 characters ("Gertrude the Witch"). Leave it blank to go back to the creature's kind.
- **Creature:** one of eight kinds (Ghost, Vampire, Mummy, Werewolf, Skeleton, Witch, Monster, Jack-o'-lantern), or **Let the house decide**. The house picks from the agent's terminal address, so an agent keeps the same creature until you change it.

**Save** (or Enter) keeps it; **Cancel** (or Esc) doesn't. The pick shows everywhere the agent does: the sidebar, its room in The House, its tab (Haunted Tabs) and the Laboratory's items. Picks are kept in `haunted.creatures`, by terminal address, so a new terminal starts with the house's pick again.

### Backgrounds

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

**Without The House**, there's no Decorate button. Set the images by hand in `~/.config/herdr-app/layouts/haunted.json` instead: the top-level `background.image` is the main panel and the `sidebar` node's `background.image` is the side panel, both as paths relative to Herdr's home (like `art/haunted/custom/main-panel/my-house.jpg`). `bin/install` keeps whatever you set there.

## What's here

| Path | What it is |
|---|---|
| `themes/haunted.json` | Theme: near-black purple, ghost-green accent, candle-amber cursor |
| `layouts/haunted.json` | The layout (cloned from Herdr's `main`): SVG manor and wood backgrounds by default, see-through terminals, gilded pane frames |
| `layouts/haunted.png` | Preview shown in Settings → Look, drawn by `tools/layout_preview.py` (`haunted.svg` is the old, unused one) |
| `mods/haunted-rooms/` | "The House": each space is a room with its own backdrop, and its agents (its worktrees' too) walk the floor as their creatures. Click a room icon to open the room editor (see [Rooms and their colors](#rooms)), a creature to go to its pane. The picture button in its header opens Decorate (see below). It also shares each space's branch (`haunted.branches`), which the Laboratory uses to match agents to plan items (cloned from `spaces`) |
| `mods/haunted-pane/` | "Pane header": each pane's header, underlined in its room's color, with the focused pane tinted and its name in that color (cloned from `pane`) |
| `tools/room_backdrops.py` | Draws the room backdrops into `mods/haunted-rooms/backdrops/`. Not copied into Herdr |
| `tools/layout_preview.py` | Draws `layouts/haunted.png` from the default backgrounds with headless Chrome. Not copied into Herdr |
| `mods/haunted-ghosts/` | "Ghosts & Ghouls": agents as creatures (cloned from `agents`). Click a creature to name it and choose its kind |
| `mods/haunted-tabs/` | "Haunted Tabs": the tab bar, with each agent tab showing its agent's creature (the same pick or hashed kind as Ghosts & Ghouls) in place of the program icon. Tabs without an agent keep their program's icon. A **Today** button beside Files and Changes opens the Laboratory board in the right-side panel (the layout's `today` block in `panel-body`), remembered per space like the others. While a Laboratory item is **Now**, a chip beside it shows the item, its time against the estimate and a pause button (cloned from `tabs`) |
| `mods/todo/` | "The Laboratory": a board for the `/todo` skill's day plan, with done/skip buttons, timestamped notes and a background refresh. See [The Laboratory](#the-laboratory-your-todo-board) below |
| `art/haunted/` | The default backgrounds: `manor.svg` (main panel) and `wood.svg` (side panel). `hallway.svg` is the old hallway strip, kept as the Ballroom backdrop's model |

Room and creature picks and names aren't stored here. Herdr keeps them in its own `shared.json` (`haunted.rooms`, `haunted.creatures`), along with the rooms the house gave out (`haunted.rooms.given`). A new space goes to a room nobody is in yet, at random; rooms only double up once every room is taken.

## The Laboratory: your `/todo` board

`mods/todo/` draws the day plan that the `/todo` skill (the `todo` plugin from the folioguard-plugins marketplace) writes to `~/.local/share/todo-planner/today.json` (or `$TODO_HOME`), and redraws whenever that folder changes. The folder has to be called `todo`: that's the mod the skill opens.

### Opening it

- **The Today panel:** the **Today** button in the tab bar, beside Files and Changes, opens the board in the right-side panel. It's the layout's `today` block in `panel-body`, and each space remembers whether it was open, like the other panels.
- **A Today space:** a space with one tab named "Today" running the board. Make the space, add the tab, then close the shell tab it started with (adding the board first, so the space never runs out of tabs):

  ```zsh
  herdr-app do space.new --name Today
  herdr-app do tab.new --name Today --space <space-id> --mod todo
  herdr-app do tab.close --id <first-tab-id> --confirmed true
  ```

  Then click its room icon in The House and pick The Laboratory.
- **From the skill:** when `/todo` finds Herdr and no tab named "Today", it opens one with `herdr-app do tab.new --name Today --mod todo`.

At 820px and up the board has two columns: the items, and a side bench. Drag the divider between them to widen either side (the bench keeps at least 240px and the items 360px); the bench's width is remembered across launches in the shared `todo.sideWidth`. Narrower (the panel is 368px), everything stacks in one column and the buttons sit under each item's text.

### What it shows

- **Banner:** the date, the plan's headline and when it was made, over the Laboratory's backdrop.
- **Racks:** Must (Volatile Compounds), Should (Simmering Experiments) and Could (Specimens on Ice). Each item is a flask with when it was added, its `why`, estimate, source, goal, competency, carried count and link. Open musts bubble. Done items are struck through and skipped ones become a skull, and both fold to a single line; click the row (or its chevron) to open the full card, and the card's down chevron folds it again. Opened cards are remembered only while the window is open.
- **Added:** the skill's items carry no time, so the board stamps each one the first time it sees it, in `added` in `dashboard-notes.json` (matched by link, else title, like notes). A new item gets the plan's brew time when the plan is a brew the board hasn't seen yet, else the time the board noticed it (a task added mid-day). A carried item keeps its first time. Items off the plan for 60 days are forgotten.
- **Side bench:** coil charge (focus hours against the estimates still open; red when you've planned more than you have), progress, meetings with the next one pulsing, the coaching tip, the skill's question, things to stop doing, PRs and the skill's notes.
- **Creatures:** each open item shows up to two of the agents working on it, in their sidebar colors and moves. Click one to go to its pane. See [Creatures on items](#creatures-on-items).
- **Now:** the item you're on moves to its own rack, On the Bench, at the top of the items column, and shows its time today against the estimate, and its total over every day you've spent on it. Items with time but not Now show a `spent` chip. See [Now](#now).
- **Links:** an item's link opens in your browser only when it's an `https://` URL on GitHub, `appfolio.atlassian.net`, Google Docs, Slack or Zoom. Anything else shows as plain text, because plan items summarize text other people wrote. Change the list in `HOSTS` in `main.js`.

### What you can do

- **Done**, **Skip** (asks for an optional reason) and **Undo** set `done`/`doneAt` or `skipped`/`skippedAt`/`skipReason` on the item in both `today.json` and `days/<date>.json`, the fields the skill reads back the next morning. Setting one clears the other.
- **Note** adds a note with the time it was written. The two newest show on the item, with older ones folded away, and **×** deletes one. Notes go in the board's own `dashboard-notes.json` beside the plan, not on the item: the skill rewrites `today.json` on every run and rebuilds carried items each morning, so a field on the item wouldn't last. A note is matched to its item by link (so it follows a PR or ticket from day to day), else by title. The skill doesn't read notes, so they don't change how it ranks anything.
- **Now**, **Pause**/**Resume** and **Not now** run an item's clock (below).
- **+** beside an item's creatures opens Summon, to put an agent on it or send one away (below).
- **Re-brew in background** refreshes the plan without opening anything (below).
- **Brew in a tab**, **Add a task or idea**, **Log a triumph**, **Weekly review**, **Goals** and **Self-eval** open Claude in a new tab running `/todo`, `/todo idea <text>`, `/todo log <text>`, `/todo review`, `/todo goals` or `/todo selfeval`. Idea and log ask for the text first.

### Creatures on items

An item's creatures are the agents working on it, found two ways:

- **By Jira key:** the board takes the Jira keys from the item's title, its link and the titles of PRs in the plan that point at it. An agent matches when its space's branch, or the space's name, starts with one of them (`HEX-1767` matches `HEX-1767_Update-banners`, not `HEX-17670_…`). The branches come from The House (`haunted.branches` in shared state), so keys match only while The House is in the layout.
- **By hand:** **+** opens Summon, a list of every live agent with the ones on the item checked. Click one to summon it, or click a checked one to send it away (an agent the keys matched stays away). Reviews of other people's PRs usually need this, since your agent's branch doesn't carry their ticket.

Hand picks go in `agents` in `dashboard-notes.json` (`{ [key]: { add, drop } }`, by terminal address), matched to the item by link, else title, like notes, so they last through a re-brew and a carried day.

### Now

**Now** on an open item makes it the one you're on and starts its clock. Only one item is Now: starting another banks the first one's time. **Done** or **Skip** stops it, and so does the item leaving today's plan.

- **The clock** counts only while it runs. Each meeting on the plan pauses it for 30 minutes from its start time (the plan has no end times; change `MEETING` in `mods/todo/main.js`). **Pause** stops it by hand, and **Not now** banks the time and clears Now.
- **The coil charge** counts the Now item at what's left of its estimate, so it drains while you work.
- **The tab bar chip** shows the item's first creature (or a flask), its title and `today / estimate`, amber at 80% of the estimate and red past it. Clicking it goes to that agent's pane, or opens the Today panel when it has none. Its button pauses or resumes.
- **Time is kept across days** in `spent` in `dashboard-notes.json` (`{ [key]: { total, days: { [date]: ms } } }`), so a carried item adds to yesterday's. The running stretch is saved when it's banked (pause, switch, stop, done). Now itself is Herdr shared state `todo.now`, so it survives a restart.
- **Overnight:** a clock left running is banked up to midnight, and the item stays Now, paused, for the new day. The board can't tell when you've walked away, so pause it when you stop.

### Re-brew in background

The button runs this in a hidden `hc` terminal named `todo-refresh`. It has no Herdr labels, so it never shows in the window:

```zsh
zsh -lic "claude -p --permission-mode dontAsk --settings ~/.config/todo/unattended-strict-settings.json '/todo'"
```

- **`zsh -lic`:** an interactive login shell, so the run gets the PATH and `GH_TOKEN` your shell sets up. Without it, `gh` can't sign in.
- **The strict settings:** nobody watches this run, and `/todo` reads text other people wrote in Slack, PRs and Jira. The skill says never to run it unattended without its default-deny `unattended-strict-settings.json`. That file allows only the plan's reads and writes to its own data files, and refuses everything else without asking. Copy it, unchanged, to `~/.config/todo/`. It isn't in this repo or `HAUNTED_PATHS`, because the skill says to keep it outside both its data folder and the plugin folder. Re-read it whenever you take a new skill version, since a settings file can also carry hooks.
- **While it runs:** a bar shows how long it's been going, with **Stop** (`hc kill`). Every copy of the board sees the same run (Herdr shared state `todo.refresh`), so a second one can't start. When it ends you get a notification. A failure leaves a bar with the exit code and the run's last lines until you dismiss it.
- **Your marks are kept:** when the skill re-runs the same day it rebuilds the day, and it only carries done/skip marks over from earlier days. So the board saves today's marks before the run and puts them back on the same items (by link, else title) when it succeeds. An item the new plan dropped stays dropped.
- **What a strict run skips:** anything that asks you a question, Cupola impact numbers, and any source whose tools aren't on the allow list. With this profile that's likely Jira (a hook routes Jira reads through another skill) and the competency matrix (Google Drive's `read_file_content`). Look in the plan's Lab notebook after a run for anything that was refused, and add read tools to your copy only if you mean to.

## Workflow

```zsh
bin/pull      # copy the live files from Herdr into this repo (backgrounds reset to the defaults), then commit
bin/install   # restore: copy this repo's files into Herdr (asks first, never deletes, keeps your backgrounds; --without <mod> leaves one out)
```

After installing, run the `herdr-app check` lines it prints and `herdr-app do layout.switch --name haunted`.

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

- The cloned mods don't get Herdr's updates to the shipped `spaces`, `agents`, `tabs` and `pane` mods. If a release improves those, re-clone them and re-apply the haunted edits.
- The Laboratory's banner uses The House's `laboratory` backdrop by its versioned path. Bump `BANNER` in `mods/todo/main.js` along with `BACKDROP_VERSION`.
- The space color names (`MARK`) are copied into `haunted-rooms`, `haunted-tabs` and `haunted-pane`, and the room palette (`PALETTE`) lives in `haunted-rooms`. Change `MARK` in all three.
- The creature list (and its hash) is copied into `haunted-ghosts`, `haunted-rooms`, `haunted-tabs` and `todo`, because mods can't import each other. Change it in all four, in the same order. The Now timer's math (`running()`) is copied into `todo` and `haunted-tabs` the same way.
- Herdr caches images by path. If you delete an image in Decorate and later add a different picture with the same name, the old one may show until Herdr restarts.
- Earlier commits contain raster backgrounds from outside sources (`haunted_house.png`, `wood.jpg` and its darkened copies). They're deleted now but still in the git history. Before making this repo public, rewrite the history (`git filter-repo`) or start a fresh repo from a clean commit.

The full build notes, decisions and gotchas are in the GHOST-1 note in Skyler's Obsidian vault.
