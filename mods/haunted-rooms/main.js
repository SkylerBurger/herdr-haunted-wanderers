// Workspace spaces: stable colored avatars, worktrees under their checkout,
// grouped by machine when more than one is known. After a space's name, the repo
// its first terminal is in now, only where unusual: branch, ahead/behind. Agent state lives in the agents list, not here. Click to
// switch, right-click for its menu, drag to reorder.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { agents, spaces, machines, panes, run, openOverlay, closeOverlay, props, exec, hc, theme, shared, setShared, watchFolder, window, layout, appHome, readTextFile, writeTextFile } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// Where a space is now: its first terminal's live folder, else where it was made.
// `ps`: panes(), read once by the caller (each read copies every pane).
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
const ROOM_ICON = 22;
const RAIL_ICON = 22;
// A room row is a little stage: its backdrop, the name and git line top left, and
// the space's agents walking on the floor. The backdrops are drawn by
// tools/room_backdrops.py at this size, floor starting at FLOOR.
const ROOM_HEIGHT = 108;
const FLOOR = 87;
const BACKDROP_WIDTH = 960;
// Herdr caches images by path: bump this with VERSION in tools/room_backdrops.py.
const BACKDROP_VERSION = 3;
const backdrop = (key) => `mods/haunted-rooms/backdrops/${key}-${BACKDROP_VERSION}.svg`;
const GUEST = 30; // a creature's size in its room
const GUEST_MARGIN = 8;
// Round-trip times in ms, [shortest, longest]: the rooms are small.
const ROAM_PERIOD = [20000, 35000];
const DRIFT_PERIOD = [30000, 45000];
const BOB_PERIOD = [4000, 5500];
const BOB_HEIGHT = 2;
const rowHeight = ({ tree }) => (tree ? 28 : ROOM_HEIGHT);
const RAIL_CELL = RAIL_ICON + 14;
const railCell = (el) => h_flex().flex_none().justify_center().child(el);
const where = (s, ps) => JSON.stringify([s.machine ?? null, place(s, ps)]);
const base = (path) => path.replace(/\/+$/, "").split("/").pop();

// Each space's branch, shared so the Laboratory (mods/todo) can match agents to plan items by
// the Jira key a branch starts with: { [spaceId]: branch }. Written only when it changes.
const BRANCHES = "haunted.branches";
function publishBranches(git) {
  const ps = panes();
  const next = {};
  for (const s of spaces()) {
    const branch = git[where(s, ps)]?.branch;
    if (branch && branch !== "(detached)") next[s.id] = branch;
  }
  if (JSON.stringify(next) !== JSON.stringify(shared(BRANCHES) ?? {})) setShared(BRANCHES, next);
}
// Changes made outside Herdr (an editor's save, a commit in another app): looked
// for this often, in repos the list shows, while the window is in front.
const FALLBACK = 60000;

// What a stored color name looks like on an avatar (the same in every mod
// that draws space avatars): one strong color per hue, light and dark alike.
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

// Room colors you can pick in the room editor, stored in `space.colors` as #rrggbb (a space
// without a pick gets one of MARK's names, as before). One color tints the room's icon, the active
// room's glow, the active tab's border (haunted-tabs) and its panes' headers (haunted-pane).
const PALETTE = [
  ["#a66cc9", "Spectral purple"], ["#8fe388", "Ghost green"], ["#ffb347", "Candle amber"], ["#ff5470", "Blood red"],
  ["#93b5ff", "Moonlight blue"], ["#5fc4b4", "Crypt teal"], ["#e3814f", "Pumpkin"], ["#d9649a", "Rose"],
  ["#e8dcc0", "Bone"], ["#a6f08f", "Slime"],
];
// A space's color as a hex (the glow rings add alpha to it).
function roomColor(id, t) {
  const c = (shared("space.colors") ?? {})[id] ?? "ansi6";
  return c.startsWith("#") ? c : (MARK[c] ?? t[c] ?? "#a66cc9");
}

// Room names given by hand, shared: { [spaceId]: name }. Without one, a room goes by its kind's name.
const NAMES = "haunted.rooms.names";

const ROOMS = [
  ["library", "The Library"], ["attic", "The Attic"], ["cellar", "The Cellar"], ["ballroom", "The Ballroom"],
  ["kitchen", "The Kitchen"], ["crypt", "The Crypt"], ["conservatory", "The Conservatory"], ["study", "The Study"],
  ["laboratory", "The Laboratory"], ["graveyard", "The Graveyard"],
];
// The rooms there were when a space's room came from hashing its id: spaces from then keep that room.
const FIRST_ROOMS = 8;

// The same kinds, picks and hash as haunted-ghosts (mods can't
// import each other): change them everywhere, in the same order.
const CREATURES = { ghost: "Ghost", vampire: "Vampire", mummy: "Mummy", werewolf: "Werewolf", skeleton: "Skeleton", witch: "Witch", monster: "Monster", pumpkin: "Jack-o'-lantern" };
const KEYS = Object.keys(CREATURES);
const MOODS = { working: "haunting", blocked: "rattling chains: needs you!", done: "laid to rest", idle: "slumbering" };

function hash(s) {
  let h = 0;
  for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

// A number in [0, 1) per seed and salt (murmur3's finalizer: near-identical addresses land far apart).
function frac(h, salt) {
  let x = (h ^ Math.imul(salt, 0x9e3779b9)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const between = ([lo, hi], f) => lo + (hi - lo) * f;

// Rooms picked by hand, shared: { [spaceId]: roomKey }.
const PICKS = "haunted.rooms";
const roomIcon = (key) => `mods/haunted-rooms/rooms/${key}.svg`;

// Rooms the house gave out, shared: { [spaceId]: roomKey }. Kept by space id (not its name, so
// renaming keeps its room), and kept after a hand pick so "Let the house decide" goes back to it.
const GIVEN = "haunted.rooms.given";
const roomNamed = (key) => ROOMS.find(([k]) => k === key);

// A hand-picked room wins, then the one the house gave it. A space the house hasn't got to yet
// (it does within a moment, in assignRooms) borrows its hashed room until then.
export function roomOf(id) {
  const picked = roomNamed(shared(PICKS)?.[id]);
  const [key, kind] = picked ?? roomNamed(shared(GIVEN)?.[id]) ?? ROOMS[hash(id) % FIRST_ROOMS];
  const named = shared(NAMES)?.[id] || null;
  return { key, icon: roomIcon(key), label: named ?? kind, kind, named, picked: Boolean(picked) };
}

// Gives each space without a room one of the rooms fewest spaces are in now, at random: no room
// doubles up until every room is taken. The first time it runs, the spaces already there keep the
// rooms their ids hashed to, so nobody moves house.
function assignRooms(sp) {
  const before = shared(GIVEN);
  const given = { ...(before ?? {}) };
  const homeless = sp.filter((s) => !roomNamed(given[s.id]));
  if (before && !homeless.length) return;
  if (!before) {
    for (const s of homeless) given[s.id] = ROOMS[hash(s.id) % FIRST_ROOMS][0];
  } else {
    const picks = shared(PICKS) ?? {};
    const count = Object.fromEntries(ROOMS.map(([key]) => [key, 0]));
    for (const s of sp) {
      const key = roomNamed(picks[s.id])?.[0] ?? roomNamed(given[s.id])?.[0];
      if (key) count[key]++;
    }
    for (const s of homeless) {
      const fewest = Math.min(...Object.values(count));
      const open = ROOMS.map(([key]) => key).filter((key) => count[key] === fewest);
      const key = open[Math.floor(Math.random() * open.length)];
      given[s.id] = key;
      if (!roomNamed(picks[s.id])) count[key]++;
    }
  }
  setShared(GIVEN, given);
}

// Sets an entry of a shared { [spaceId]: value } map, or removes it for a falsy value.
function setFor(name, id, value) {
  const map = { ...(shared(name) ?? {}) };
  if (value) map[id] = value;
  else delete map[id];
  if (JSON.stringify(map) !== JSON.stringify(shared(name) ?? {})) setShared(name, map);
}

// Saves the room editor: its kind (null lets the house decide), name (blank: the kind's name) and
// color (null: Auto, the color the house gives it).
function saveRoom(id, { key, name, color }) {
  setFor(PICKS, id, key);
  setFor(NAMES, id, name);
  // Auto drops the pick; the list gives the space one of MARK's colors again on its next draw.
  setFor("space.colors", id, color);
}

// The main and side panel backgrounds, picked like wallpaper in Decorate. The layout ships SVG
// defaults (bin/pull keeps the repo's copy on them). Each panel's own images are whatever image
// files are in its folder under art/haunted/custom/ (git ignores it): dropped on Decorate, or
// put there with Finder. Dropped images keep their names, plus "-2" and so on if one is taken.
// Herdr caches images by path, so a deleted name reused for another picture can show the old
// one until Herdr restarts.
const CUSTOM_ART = "art/haunted/custom";
const ART = {
  main: { label: "Main Panel", where: "behind everything", fallback: "art/haunted/manor.svg", folder: `${CUSTOM_ART}/main-panel`, node: (tree) => tree, tile: [128, 80] },
  side: { label: "Side Panel", where: "behind the sidebar", fallback: "art/haunted/wood.svg", folder: `${CUSTOM_ART}/side-panel`, node: (tree) => find(tree, "sidebar"), tile: [40, 100] },
};
const IMAGE_TYPES = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg"]);
const extOf = (path) => /\.([^./]+)$/.exec(path)?.[1].toLowerCase();
const artOf = (key, tree) => ART[key].node(tree)?.background?.image ?? null;
const inFolder = (key, path) => path.startsWith(`${ART[key].folder}/`);

// Points one background at `image` in the shown layout's file; Herdr reloads it on save.
// Edits the file rather than running layout.set, which reorders every key and rounds numbers.
async function setArt(key, image) {
  const path = `${appHome()}/layouts/${shared("layout")}.json`;
  const text = await readTextFile(path);
  if (text == null) throw new Error(`No layout file at ${path}`);
  const tree = JSON.parse(text);
  const node = ART[key].node(tree);
  if (!node) throw new Error("This layout has no sidebar");
  const bg = node.background && typeof node.background === "object" ? node.background : {};
  node.background = { ...bg, image, fit: bg.fit ?? "cover" };
  await writeTextFile(path, JSON.stringify(tree, null, 2), text);
  return image;
}

// The images in a panel's folder, by name, as paths from the app home.
async function imagesOf(key) {
  const listed = await exec("ls", [`${appHome()}/${ART[key].folder}`]);
  if (listed.code !== 0) return [];
  return listed.stdout.split("\n")
    .filter((name) => IMAGE_TYPES.has(extOf(name)))
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true }))
    .map((name) => `${ART[key].folder}/${name}`);
}

// Copies `source` (an absolute path) into a panel's folder under its own name; returns its path.
async function copyIn(key, source) {
  if (!IMAGE_TYPES.has(extOf(source))) throw new Error(`${base(source)} isn't a PNG, JPEG, GIF, WebP or SVG`);
  const dir = `${appHome()}/${ART[key].folder}`;
  const made = await exec("mkdir", ["-p", dir]);
  if (made.code !== 0) throw new Error(made.stderr.trim() || `Couldn't make ${dir}`);
  const name = base(source);
  const dot = name.lastIndexOf(".");
  let free = name;
  for (let n = 2; (await exec("test", ["-e", `${dir}/${free}`])).code === 0; n++) free = `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
  const copied = await exec("cp", [source, `${dir}/${free}`]);
  if (copied.code !== 0) throw new Error(copied.stderr.trim() || `Couldn't copy ${name}`);
  return `${ART[key].folder}/${free}`;
}

// Copies `source` into a panel's folder and shows it.
async function addImage(key, source) {
  return setArt(key, await copyIn(key, source));
}

// Shows `image` instead of `shown`. When `shown` isn't the default or in the panel's folder (the
// layout was pointed at it by hand, or before Decorate existed), it's copied in first to stay pickable.
async function pickImage(key, image, shown) {
  if (shown !== ART[key].fallback && !inFolder(key, shown)) {
    const source = shown.startsWith("/") ? shown : `${appHome()}/${shown}`;
    // A file that's already gone has nothing to keep.
    if ((await exec("test", ["-f", source])).code === 0) await copyIn(key, source);
  }
  return setArt(key, image);
}

// Opens the custom images folder in the system's file manager, making the panels' folders first.
async function openCustomFolder() {
  for (const art of Object.values(ART)) await exec("mkdir", ["-p", `${appHome()}/${art.folder}`]);
  const opener = { macos: "open", windows: "explorer" }[window().platform] ?? "xdg-open";
  await exec(opener, [`${appHome()}/${CUSTOM_ART}`]);
}

// Deletes an image from a panel's folder; if it's the one shown, the default takes its place first.
async function deleteImage(key, image, shown) {
  if (!inFolder(key, image)) throw new Error("Only images in the panel's folder can be deleted");
  const now = image === shown ? await setArt(key, ART[key].fallback) : shown;
  const removed = await exec("rm", ["-f", `${appHome()}/${image}`]);
  if (removed.code !== 0) throw new Error(removed.stderr.trim() || `Couldn't delete ${base(image)}`);
  return now;
}

// A space speaks up only when something in it needs you.
export function glyph(status) {
  return status === "blocked" || status === "done" ? "●" : "·";
}

export function tone(t, status) {
  return t[status] ?? t.unknown;
}

export default class Spaces extends View {
  init(_props, cx) {
    if (props()?.roomEditor) return this.initEditor(cx);
    if (props()?.decorate) {
      this.decorating = null; // the background being changed now
      this.copies = { main: [], side: [] }; // key -> the images in its folder (imagesOf)
      this.shownArt = {}; // key -> the image just set, until the reloaded layout shows it
      this.decorateError = null; // { key, message }
      this.loadCopies(cx);
      // Images put in the folders with Finder show up while the window is open.
      cx.timer.every(2000, (cx) => this.loadCopies(cx));
      return;
    }
    this.git = {}; // where() -> { name, branch, ahead, behind, repo, linked }, null: not a repo
    this.checked = {}; // where() -> when it was last looked at
    this.unsure = new Set(); // where()s git couldn't answer for (a machine away)
    this.pending = new Set(); // where()s to look at next
    this.busy = {}; // pane -> an agent working or a program in front of its shell
    this.ready = {}; // machine -> its layout was readable at the last look
    this.at = {}; // space -> its where() at the last look
    this.watching = new Set(); // local repos' git folders
    // Spaces made while this runs wait (at most a moment) for their git, so a
    // worktree appears under its repo instead of jumping there.
    this.shown = new Set(spaces().map((s) => s.id));
    this.born = {};
    this.pressed = null;
    this.over = null;
    this.roomWidth = 260; // every room row is as wide as the list; measured on draw
    this.machines = [];
    this.reconnecting = JSON.parse(localStorage.getItem("machines.reconnecting") ?? "{}");
    for (const state of Object.values(this.reconnecting)) state.busy = false;
    this.folded = new Set(JSON.parse(localStorage.getItem("machines.folded") ?? "[]"));
    this.refreshMachines(cx);
    cx.timer.every(15000, cx => this.refreshMachines(cx));
    // Refresh only when the refs could have changed (see `due`).
    cx.timer.every(250, (cx) => this.checkNew(cx));
  }

  checkNew(cx) {
    const now = Date.now();
    const sp = spaces();
    assignRooms(sp);
    for (const s of sp) if (!this.shown.has(s.id)) this.born[s.id] ??= now;
    const due = this.due(now, sp, panes());
    if (due.size) this.refreshGit(due, cx);
    if (sp.some((s) => !this.shown.has(s.id)) || this.orderingDue(now)) cx.notify();
  }

  // Places whose git could have changed: new ones (a new space, a cd), where a
  // command or an agent's turn just ended (a checkout, a commit, edits), those on
  // a machine that is back, and repos in view whose fallback is due.
  due(now, sp, ps) {
    // Moved there: what it knew of that place may be old.
    const at = {};
    for (const s of sp) at[s.id] = where(s, ps);
    const keys = new Set(Object.values(at).filter((k) => JSON.parse(k)[1]));
    const due = new Set([...keys].filter((k) => !(k in this.git)));
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) due.add(k);
    this.at = at;
    const spaceOf = {};
    for (const s of sp) for (const t of s.tabs ?? []) spaceOf[t.id] = s;
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) this.sameRepo(at[spaceOf[p.tab].id], keys).forEach((k) => due.add(k));
    }
    this.busy = busy;
    for (const m of machines()) {
      const ready = m.layout === "ready";
      if (ready && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) due.add(k);
      this.ready[m.name] = ready;
    }
    if (window().active) {
      for (const k of keys) {
        const asks = this.git[k] || this.unsure.has(k);
        if (asks && !this.folded.has(JSON.parse(k)[0]) && now - (this.checked[k] ?? 0) > FALLBACK) due.add(k);
      }
    }
    return due;
  }

  // `key` and the other places in its repo (a commit there moves their ahead/behind).
  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  refreshMachines(cx) {
    cx.spawn(async cx => {
      try { const r = await hc(["machine", "ls", "--json"]); if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary); } catch {}
      cx.notify();
    });
  }

  rebuilt(machine) {
    return machine?.state === "unreachable" && /^a different core answers there \("[^"]+"\)$/.test(machine.why ?? "");
  }

  reconnect(machine, cx) {
    const name = machine.name;
    if (this.reconnecting[name]?.busy) return;
    const state = this.reconnecting[name] ??= { machine, removed: false };
    state.busy = true;
    state.error = null;
    localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
    cx.notify();
    cx.spawn(async cx => {
      try {
        const ask = async args => {
          const r = await hc([...args, "--json"]);
          if (r.code !== 0) {
            let error;
            try { error = JSON.parse(r.stdout || r.stderr).error?.message; } catch {}
            throw new Error(error || r.stderr || r.stdout || "Couldn't connect.");
          }
        };
        if (!state.removed) {
          await ask(["machine", "rm", name]);
          state.removed = true;
          localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
        }
        const args = ["machine", "add"];
        if (machine.via) args.push("--via", machine.target);
        else args.push(machine.target);
        args.push("--name", name);
        if (machine.session) args.push("--session", machine.session);
        if (machine.temporary) args.push("--temp");
        await ask(args);
        this.folded.delete(name);
        localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
        delete this.reconnecting[name];
      } catch (e) {
        state.error = String(e.message ?? e);
        state.busy = false;
      }
      localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
      this.refreshMachines(cx);
      cx.notify();
    });
  }

  // One look at a time, each place once however often it was asked for meanwhile.
  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        await Promise.all(keys.map((key) => this.check(key, cx)));
      }
      const used = new Set(Object.values(this.git).filter(Boolean).map((g) => JSON.parse(g.repo)).filter(([on]) => !on).map(([, repo]) => repo));
      for (const repo of this.watching) if (!used.has(repo)) this.watching.delete(repo);
      publishBranches(this.git);
      this.refreshing = false;
      cx.notify();
    });
  }

  // One place's git: branch, ahead/behind, its repo.
  async check(key, cx) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    this.unsure.delete(key);
    try {
      // Ref-only reads avoid scanning the worktree or waking its index watch.
      // Two reads: a folder name may itself contain a newline.
      const [r, common] = await Promise.all([
        exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd, on }),
        exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }),
      ]);
      if (r.code !== 0 || common.code !== 0) {
        // Only git's own "no" is remembered as no repo; anything else is asked again.
        if (!/not a git repository/i.test(r.code !== 0 ? r.stderr : common.stderr)) this.unsure.add(key);
        this.git[key] = null;
        return;
      }
      // The repo's own .git folder names it; a worktree's top differs from it.
      const top = r.stdout.replace(/\n$/, ""), repo = common.stdout.replace(/\n$/, "");
      const [branch, counts] = await Promise.all([
        exec("git", ["symbolic-ref", "-q", "HEAD"], { cwd, on }),
        exec("git", ["rev-list", "--left-right", "--count", "HEAD...@{upstream}"], { cwd, on }),
      ]);
      const name = repo.endsWith("/.git") ? base(repo.slice(0, -5)) : base(repo).replace(/\.git$/, "");
      const [ahead, behind] = counts.code === 0 ? counts.stdout.trim().split(/\s+/).map(Number) : [0, 0];
      const info = { name, branch: branch.code === 0 ? branch.stdout.trim().replace(/^refs\/heads\//, "") : "(detached)", ahead, behind, repo: JSON.stringify([on, repo]), linked: repo !== `${top}/.git` };
      this.git[key] = info;
      if (!on) this.watch(repo, cx);
    } catch {
      // Couldn't ask (the machine is away): keep what it showed, look again later.
      this.git[key] ??= null;
      this.unsure.add(key);
    }
  }

  watch(repo, cx) {
    if (this.watching.has(repo)) return;
    this.watching.add(repo);
    cx.spawn(async (cx) => {
      try {
        while (this.watching.has(repo)) {
          await watchFolder(repo);
          const mine = JSON.stringify([null, repo]);
          if (this.watching.has(repo)) this.refreshGit(Object.keys(this.git).filter((k) => this.git[k]?.repo === mine), cx);
        }
      } catch { this.watching.delete(repo); }
    });
  }

  menu(w) {
    // A popup is as tall as its items; height is only the most.
    openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: w.id } } });
  }

  orderingDue(now) {
    return this.ordering && now - this.ordering.at >= 1000
      && this.ordering.machines.every(name => machines().some(m => m.name === name && m.layout === "ready"));
  }

  // Spaces in order, each worktree space moved under its main checkout's.
  ordered() {
    const sp = spaces(), ps = panes();
    const ready = (w) => this.shown.has(w.id) || where(w, ps) in this.git || Date.now() - (this.born[w.id] ??= Date.now()) > 1500;
    for (const w of sp) if (!this.shown.has(w.id) && ready(w)) this.shown.add(w.id);
    const list = sp.map((w, i) => ({ w, i, g: this.git[where(w, ps)] ?? null }));
    const mains = new Set(list.filter((r) => r.g && !r.g.linked).map((r) => r.g.repo));
    const nested = (r) => r.g?.linked && mains.has(r.g.repo);
    const out = [];
    const placed = new Set(); // repos whose worktrees are listed (under the first of its spaces)
    for (const r of list) {
      if (nested(r)) continue;
      out.push({ ...r, tree: null, host: r.w.id });
      if (!r.g || r.g.linked || placed.has(r.g.repo)) continue;
      placed.add(r.g.repo);
      const kids = list.filter((k) => nested(k) && k.g.repo === r.g.repo);
      kids.forEach((k, n) => out.push({ ...k, tree: n === kids.length - 1 ? "└─" : "├─", host: r.w.id }));
    }
    // Simulate the batch so later indexes include earlier moves. An attempted
    // write can lose a sync conflict: allow the echo to settle before retrying.
    const order = sp.map(w => w.id);
    const target = out.map(r => r.w.id);
    const key = JSON.stringify([order, target, machines()]);
    if (order.every((id, i) => id === target[i])) {
      this.ordering = null;
    } else if (this.ordering?.key !== key || this.orderingDue(Date.now())) {
      const moved = new Set();
      this.ordering = { key, at: Date.now(), machines: [] };
      for (let i = 0; i < out.length; i++) {
        const from = order.indexOf(out[i].w.id);
        if (from === i) continue;
        run("space.move", { id: out[i].w.id, index: i + 1 });
        moved.add(out[i].w.machine ?? null);
        order.splice(i, 0, order.splice(from, 1)[0]);
      }
      this.ordering.machines = [...moved];
    }
    return out.filter(r => this.shown.has(r.w.id));
  }

  // The rows, under a header per machine once one isn't this computer.
  grouped(t, collapsed) {
    const rows = this.ordered();
    // Each room's agents, its worktrees' included, in a steady order so each keeps its lane.
    const hostOf = Object.fromEntries(rows.map((r) => [r.w.id, r.host]));
    const guests = {};
    for (const a of [...agents()].sort((x, y) => (x.address < y.address ? -1 : x.address > y.address ? 1 : 0))) {
      const host = hostOf[a.space];
      if (host) (guests[host] ??= []).push(a);
    }
    const draw = (r) => (collapsed ? this.compact(r, t) : this.row({ ...r, guests: guests[r.w.id] ?? [] }, t));
    const remote = [...new Set([...rows.map(r => r.w.machine).filter(Boolean), ...this.machines.map(m => m.name), ...Object.keys(this.reconnecting)])].sort();
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || spaces().some(s => (s.machine ?? null) === m && !this.shown.has(s.id));
    };
    const loadingRow = m => h_flex().id(`machine-loading-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).items_center().when(collapsed, el => el.justify_center()).text_size(12).text_color(t.dim).child(collapsed ? "…" : "Loading…");
    if (!remote.length) return loading(null) && !rows.length ? [loadingRow(null)] : rows.map(draw);
    const machineNames = [null, ...remote];
    return machineNames.flatMap((m) => {
      const mine = rows.filter((r) => (r.w.machine ?? null) === m);
      const repair = this.reconnecting[m];
      const machine = this.machines.find(k => k.name === m) ?? repair?.machine;
      const connected = !m || machine?.state === "connected";
      const rebuilt = this.rebuilt(machine) || !!repair;
      const login = machine?.state === "needs_login" ? `hc machine login ${m}` : null;
      const folded = this.folded.has(m);
      const icon = svg(`mods/workspace-chrome/${m ? "server" : "monitor"}.svg`).size(13).flex_none();
      const badge = div().absolute().right(-3).bottom(-2).size(6).rounded(3).border_1().border_color(t.chrome).bg(connected ? t.ansi2 : t.dim);
      const head = h_flex().id(`machine-${m ?? "local"}`).h(26).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().text_size(11).text_color(t.dim)
        .when(collapsed, el => el.mt(4).w(RAIL_CELL).justify_center().rounded(6).tooltip(login ? `${m} needs a login: run ${login}. Click for Copy.` : m ? `${m} · ${connected ? "connected" : (machine?.state ?? "asleep").replace(/_/g, " ")}` : "This computer"))
        .cursor_pointer().hover(s => s.bg(t.hover))
        .on_click((_e, cx) => {
          if (collapsed && login) { run("app.settings", { section: "machines" }); return; }
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .when(!collapsed, el => el.child(icon))
        .when(collapsed, el => el.child(div().relative().flex_none().child(icon).when(Boolean(m), el => el.child(badge))))
        .when(!collapsed, el => el.child(div().flex_1().truncate().child(m ?? "This computer"))
          .when(!connected && !rebuilt && !login, el => el.child(div().flex_none().child((machine?.state ?? "asleep").replace(/_/g, " "))))
          .when(rebuilt, el => el.child(h_flex().flex_none().gap(3).items_center()
            .child(div().max_w(140).truncate().child(repair?.error || "rebuilt ·"))
            .child(div().id(`machine-connect-${m}`).text_color(repair?.error ? t.blocked : t.muted)
              .hover(s => s.text_color(t.foreground))
              .tooltip(repair?.error || "This machine was rebuilt or replaced. Click to connect to the new one.")
              .on_click((_e, cx) => { cx.stop_propagation(); this.reconnect(machine, cx); })
              .child(repair?.busy ? "Connecting…" : "Connect"))))
          .when(connected, el => el.child(div().id(`machine-add-${m ?? "local"}`).flex_none().px(4).rounded(4).hover(s => s.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); run("space.new", { machine: m ?? "" }); }).child("+")))
          .child(div().size(6).rounded(3).flex_none().bg(connected ? t.ansi2 : t.dim))
          .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none()));
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().rounded(7)
        .text_size(12).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => run("space.new", { machine: m ?? "" }))
        .when(collapsed, el => el.w(RAIL_CELL).rounded(6).justify_center().tooltip(`New space on ${m ?? "this computer"}`)
          .child(h_flex().size(18).rounded(5).border_1().border_color(t.dim).items_center().justify_center()
            .child(svg("mods/workspace-chrome/plus.svg").size(10))))
        .when(!collapsed, el => el.child(svg("mods/workspace-chrome/plus.svg").size(12)).child("New space there"));
      if (!collapsed && rebuilt) return [head];
      const cell = collapsed ? railCell : (el) => el;
      const guidance = !collapsed && login ? [v_flex().px(8).pb(6).gap(3).flex_none()
        .child(div().text_size(11).text_color(t.blocked).child("needs a login: run"))
        .child(h_flex().gap(5).items_center()
          .child(div().flex_1().min_w(0).truncate().tooltip(login).text_size(11).text_color(t.muted).child(login))
          .child(div().id(`machine-login-copy-${m}`).flex_none().px(5).py(2).rounded(4)
            .text_size(11).text_color(t.foreground).bg(t.raised).cursor_pointer().hover(s => s.bg(t.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(login); this.copiedLogin = login; cx.notify(); })
            .child(this.copiedLogin === login ? "Copied" : "Copy")))] : [];
      return [cell(head), ...guidance, ...(folded ? [] : mine.length ? mine.map(draw) : [loading(m) ? loadingRow(m) : cell(empty)])];
    });
  }

  // Only what's unusual, after the name: "herdr \u00b7 spike \u21912 \u21931". The repo or
  // branch goes when the name already says it (a worktree is named after its branch),
  // and master/main go: nearly every space is on one.
  // inline: follows the space name on a room's second line, so it starts left with a separator.
  gitTail(g, tree, name, t, inline = false) {
    const raw = g.branch ?? "detached";
    const same = (a) => a.toLowerCase() === name.toLowerCase();
    const branch = same(raw) || raw === "master" || raw === "main" ? "" : raw;
    const repo = tree || same(g.name) ? "" : g.name;
    const where = [repo, branch].filter(Boolean).join(" \u00b7 ");
    return h_flex()
      .flex_1()
      .min_w(0)
      .gap(5)
      .when(inline, (el) => el.justify_start())
      .when(!inline, (el) => el.justify_end())
      .items_center()
      .text_size(11.5)
      .text_color(t.dim)
      .when(Boolean(where), (el) => el.child(div().min_w(0).truncate().child(inline ? `\u00b7 ${where}` : where)))
      .when(g.ahead > 0, (el) => el.child(div().flex_none().text_color(t.ansi2).child(`\u2191${g.ahead}`)))
      .when(g.behind > 0, (el) => el.child(div().flex_none().text_color(t.ansi1).child(`\u2193${g.behind}`)));
  }

  row({ w, i, g, tree, guests }, t) {
    const on = w.active;
    const fromIndex = this.pressed === null ? -1 : spaces().findIndex(s => s.id === this.pressed);
    const fill = roomColor(w.id, t);
    const room = roomOf(w.id);
    const frame = v_flex()
      .relative()
      .id(`space-${w.id}`)
      .h(rowHeight({ tree }))
      .flex_none()
      .rounded(8)
      .when(this.pressed === w.id && this.over !== w.id, (el) => el.opacity(0.5))
      .on_mouse_down("left", () => {
        this.pressed = w.id;
        this.over = w.id;
      })
      .on_mouse_move((_e, cx) => {
        const source = spaces().find(s => s.id === this.pressed);
        const over = source && (source.machine ?? null) === (w.machine ?? null) ? w.id : null;
        if (this.pressed !== null && this.over !== over) {
          this.over = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressed;
        const over = this.over;
        this.pressed = null;
        this.over = null;
        if (from !== null && over === w.id && from !== w.id) {
          const index = spaces().findIndex(s => s.id === w.id);
          if (index !== -1) run("space.move", { id: from, index: index + 1 });
        } else if (from === w.id) run("space.select", { id: w.id });
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w));
    const dropLine = (el) => el.when(this.pressed !== null && this.over === w.id && this.pressed !== w.id, (el) => el.child(
      div().absolute().left(0).right(0).h(2).bg(t.accent)
        .when(fromIndex < i, line => line.bottom(0))
        .when(fromIndex > i, line => line.top(0)),
    ));

    // Worktrees stay one line under their room.
    if (tree) {
      return dropLine(frame
        .px(8)
        .justify_center()
        .when(on, (el) => el.bg(t.selected))
        .when(!on, (el) => el.hover((s) => s.bg(t.hover)))
        .child(h_flex().gap(9).items_center()
          .pl(22).child(svg("mods/workspace-chrome/branch.svg").size(13).text_color(t.dim))
          .child(div().flex_shrink(0).max_w(150).truncate().text_color(t.foreground).child(w.name))
          .child(g ? this.gitTail(g, tree, w.name, t) : div().flex_1())));
    }

    // A room: its backdrop, the room's name and the space's details top left, its agents on the floor.
    const box = dropLine(frame
      .overflow_hidden()
      .border_1()
      .border_color(on ? fill : t.border)
      .when(!on, (el) => el.hover((s) => s.border_color(t.muted)))
      .on_size_change((size, cx) => {
        if (Math.abs(size.width - this.roomWidth) > 0.5) {
          this.roomWidth = size.width;
          cx.notify();
        }
      })
      .child(image(backdrop(room.key)).absolute().left(0).top(0).w(BACKDROP_WIDTH).h(ROOM_HEIGHT))
      .child(h_flex().relative().px(9).pt(7).gap(8).items_start()
        .child(h_flex().id(`room-${w.id}`).size(ROOM_ICON + 4).flex_none().items_center().justify_center().rounded(5)
          .cursor_pointer().hover(s => s.bg(t.hover)).tooltip(`${room.label} · click to change the room`)
          // Stops the row's own press, so picking a room doesn't also start a drag or switch spaces.
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => {
            cx.stop_propagation();
            openOverlay({ mod: "haunted-rooms", kind: "dialog", width: 400, height: 520, props: { roomEditor: true, space: w.id, where: [w.name, g?.branch].filter(Boolean).join(" · ") } });
          })
          .child(svg(room.icon).size(ROOM_ICON).text_color(fill)))
        .child(v_flex().flex_1().min_w(0)
          .child(div().truncate().text_size(15).font_semibold().text_color(t.foreground).child(room.label))
          .child(h_flex().min_w(0).gap(5).items_center().text_size(12).text_color(t.muted)
            .child(div().flex_shrink(0).max_w(130).truncate().child(w.name))
            .when(Boolean(g), el => el.child(this.gitTail(g, tree, w.name, t, true))))))
      .children(guests.map((a, n) => this.guest(t, a, n, guests.length))));
    // gpui has no colored box shadow, so the active room gets a solid ring in its color (a 2px outline
    // with the room's own border) and two fading rings outside it for the glow.
    // Every room keeps them (transparent when off) so selecting one doesn't shift the list.
    const ring = (radius, color, child) => div().flex_none().rounded(radius).border_1().border_color(on ? color : "#00000000").child(child);
    return ring(11, `${fill}33`, ring(10, `${fill}80`, ring(9, fill, box)));
  }

  // One agent as its creature, walking its room's floor. Each owns a lane so resting
  // ones don't overlap; working ones roam the whole room. Click one to go to its pane.
  guest(t, a, lane, lanes) {
    const h = hash(a.address);
    // Kinds and names picked in haunted-ghosts win over the hash.
    const pick = shared("haunted.creatures")?.[a.address] ?? {};
    const key = CREATURES[pick.kind] ? pick.kind : KEYS[h % KEYS.length];
    const title = pick.name ? `${pick.name} the ${CREATURES[key]}` : CREATURES[key];
    const width = this.roomWidth - 2; // inside the border
    const span = Math.max(0, width - GUEST - GUEST_MARGIN * 2);
    const laneWidth = (width - GUEST_MARGIN * 2) / lanes;
    const laneStart = GUEST_MARGIN + lane * laneWidth;
    const laneSpan = Math.max(0, laneWidth - GUEST);
    const home = laneStart + laneSpan * frac(h, 1);
    const working = a.status === "working";
    const roams = working || a.status === "idle";
    const reach = working ? span * (0.4 + 0.4 * frac(h, 2)) : laneSpan * 0.5;
    const start = working ? GUEST_MARGIN + (span - reach) * frac(h, 5) : laneStart + (laneSpan - reach) * frac(h, 5);
    // Loops can't start partway through, so half of them walk the other way first.
    const [from, to] = frac(h, 6) < 0.5 ? [start, start + reach] : [start + reach, start];
    const period = between(working ? ROAM_PERIOD : DRIFT_PERIOD, frac(h, 3));
    const sway = GUEST / 10;

    const body = div()
      .relative()
      .when(working, (el) => el.loop("top", { from: BOB_HEIGHT, to: -BOB_HEIGHT, period: between(BOB_PERIOD, frac(h, 4)) }))
      .when(a.status === "blocked", (el) => el.loop("left", { from: -sway / 2, to: sway / 2, period: 220 }))
      .child(svg(`mods/haunted-ghosts/creatures/${key}.svg`).size(GUEST).text_color(t[a.status] ?? t.dim));

    return div()
      .id(`guest-${a.address}`)
      .absolute()
      .top(FLOOR - GUEST + 2) // feet just over the floor's edge
      .left(roams ? from : home)
      .cursor_pointer()
      .tooltip(`${title} · ${a.tab_name || `tab ${a.tab_index + 1}`} · ${MOODS[a.status] ?? a.status}`)
      // Stops the row's own press, so a click on a creature doesn't drag or switch spaces.
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        run("pane.focus", { pane: a.pane });
      })
      .when(roams, (el) => el.loop("left", { from, to, period }))
      .when(a.status === "blocked", (el) => el.loop("opacity", { from: 0.35, to: 1, period: 700 }))
      .when(a.status === "done", (el) => el.loop("opacity", { from: 0.65, to: 1, period: 2400 }))
      .child(body);
  }

  compact({ w, i }, t) {
    return railCell(h_flex()
      .id(`space-${w.id}`)
      .relative()
      .w(RAIL_CELL)
      .h(RAIL_ICON + 10)
      .rounded(6)
      .justify_center()
      .items_center()
      .when(w.active, (el) => el.bg(t.selected))
      .when(!w.active, (el) => el.hover((s) => s.bg(t.hover)))
      .on_click(() => run("space.select", { id: w.id }))
      .tooltip(`${w.name} · ${roomOf(w.id).label}`)
      .child(svg(roomOf(w.id).icon).size(RAIL_ICON).text_color(w.active ? t.foreground : t.muted))
      .child(div().absolute().right(5).text_color(tone(t, w.status)).child(glyph(w.status))));
  }

  // The room editor dialog: the room's kind, its name and its color. Enter saves, Esc cancels.
  initEditor(cx) {
    const { space } = props();
    const room = roomOf(space);
    const c = (shared("space.colors") ?? {})[space];
    this.kind = room.picked ? room.key : null;
    this.color = c?.startsWith("#") ? c : null;
    this.input = InputState.new({ value: room.named ?? "", placeholder: room.kind });
    this.input.on("submit", () => this.saveEditor());
    this.inputFocused = true;
    this.input.on("focus", (_e, cx) => { this.inputFocused = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.inputFocused = false; cx.notify(); });
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    this.handle = cx.focus_handle();
  }

  saveEditor() {
    const p = props();
    saveRoom(p.space, { key: this.kind, name: this.input.value().trim().replace(/\s+/g, " ").slice(0, 40), color: this.color });
    closeOverlay(p.overlay);
  }

  editor(t) {
    const p = props();
    const room = roomOf(p.space);
    // What it will look like: the kind and color picked here, else what the house gives it.
    const given = roomNamed(shared(GIVEN)?.[p.space]) ?? ROOMS[hash(p.space) % FIRST_ROOMS];
    const shownKey = this.kind ?? given[0];
    const auto = (() => { const c = (shared("space.colors") ?? {})[p.space]; return c && !c.startsWith("#") ? MARK[c] ?? t[c] : null; })();
    const shownColor = this.color ?? auto ?? t.accent;
    const label = (text) => div().pt(14).pb(7).text_size(11.5).text_color(t.dim).child(text);
    const tile = (id, key, text, on, icon) => v_flex()
      .id(id).w(66).h(58).gap(4).items_center().justify_center().rounded(8)
      .border_1().border_color(on ? shownColor : t.border).bg(on ? t.selected : t.raised)
      .cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.kind = key; cx.notify(); })
      .child(icon ? svg(icon).size(22).text_color(on ? shownColor : t.muted) : div().text_size(16).text_color(on ? shownColor : t.muted).child("?"))
      .child(div().max_w(60).text_size(10).text_color(on ? t.foreground : t.muted).truncate().child(text));
    const swatch = (id, hex, text, on) => div()
      .id(id).size(30).flex_none().flex().items_center().justify_center().rounded(15)
      .border(2).border_color(on ? t.foreground : "#00000000")
      .cursor_pointer().tooltip(text)
      .on_click((_e, cx) => { this.color = hex; cx.notify(); })
      .child(hex
        ? div().size(22).rounded(11).bg(hex)
        : div().size(22).rounded(11).border_1().border_color(t.input).bg(auto ?? t.raised).flex().items_center().justify_center()
            .text_size(9).font_bold().text_color(t.background).child("A"));
    const button = (id, text, primary, action) => h_flex().id(id).h(32).px(14).items_center().rounded(8)
      .border_1().border_color(primary ? t.solid : t.input).bg(primary ? t.solid : t.raised)
      .text_color(primary ? t.solid_foreground : t.foreground).text_size(12.5).font_medium().cursor_pointer()
      .hover((s) => s.opacity(0.88)).on_click(action).child(text);
    return v_flex()
      .id("room-editor")
      .track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(p.overlay); cx.stop_propagation(); } })
      .w_full()
      .min_h(0)
      .p(18)
      .bg(t.popover)
      .text_color(t.foreground)
      .child(h_flex().items_center()
        .child(svg(roomIcon(shownKey)).size(22).mr(8).text_color(shownColor))
        .child(div().flex_1().text_size(15).font_semibold().child("Furnish the room"))
        .child(div().id("re-esc").px(4).rounded(4).text_size(11).text_color(t.dim).cursor_pointer()
          .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Close without saving")
          .on_click(() => closeOverlay(p.overlay)).child("Esc")))
      .child(div().pt(4).text_size(11.5).text_color(t.dim).truncate().child(p.where || room.label))
      .child(label("Name (blank: the room's own name)"))
      .child(Input.new(this.input).h(36).px(10).rounded(9).border_1().border_color(this.inputFocused ? shownColor : t.input).bg(t.background).text_size(12.8).text_color(t.foreground))
      .child(label("Room"))
      .child(h_flex().flex_wrap().gap(6)
        .children(ROOMS.map(([key, text]) => tile(`kind-${key}`, key, text.replace(/^The /, ""), this.kind === key, roomIcon(key))))
        .child(tile("kind-auto", null, "House decides", this.kind === null, null)))
      .child(label("Color"))
      .child(h_flex().flex_wrap().gap(3)
        .child(swatch("color-auto", null, "Auto: the color the house gives it", this.color === null))
        .children(PALETTE.map(([hex, text]) => swatch(`color-${hex.slice(1)}`, hex, text, this.color === hex))))
      .child(h_flex().pt(18).gap(8).items_center()
        .child(div().flex_1())
        .child(button("re-cancel", "Cancel", false, () => closeOverlay(p.overlay)))
        .child(button("re-save", "Save", true, () => this.saveEditor())));
  }

  loadCopies(cx) {
    cx.spawn(async (cx) => {
      let changed = false;
      for (const key of Object.keys(ART)) {
        let found = [];
        try { found = await imagesOf(key); } catch {}
        if (found.join("\n") !== this.copies[key].join("\n")) {
          this.copies[key] = found;
          changed = true;
        }
      }
      if (changed) cx.notify();
    });
  }

  // Runs one Decorate change at a time, keeping what it shows after or why it failed,
  // then looks at the added images again.
  decorateWith(key, job, cx) {
    if (this.decorating) return;
    this.decorating = key;
    this.decorateError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        this.shownArt[key] = await job();
      } catch (e) {
        this.decorateError = { key, message: String(e?.message ?? e) };
      }
      try { this.copies[key] = await imagesOf(key); } catch {}
      this.decorating = null;
      cx.notify();
    });
  }

  // The Decorate window: per background, a row of images to pick from (the default first,
  // then the ones added, each deletable), and a drop target for adding more. A window, not
  // a popup, so it stays open while an image is dragged over from Finder.
  decorate(t) {
    const { overlay } = props();
    const tree = layout();
    // Controls stop the press, or it would drag the window instead.
    const stop = (_e, cx) => cx.stop_propagation();
    const section = (key) => {
      const art = ART[key];
      const live = artOf(key, tree);
      if (live === this.shownArt[key]) delete this.shownArt[key];
      const shown = this.shownArt[key] ?? live ?? art.fallback;
      const busy = this.decorating === key;
      const error = this.decorateError?.key === key ? this.decorateError.message : null;
      const [w, h] = art.tile;
      // An image the layout points at from outside the panel's folder still shows, undeletable, until it's copied in (pickImage).
      const images = [art.fallback, ...this.copies[key]];
      if (!images.includes(shown)) images.push(shown);
      const tile = (path) => {
        const on = path === shown;
        const added = this.copies[key].includes(path);
        return div()
          .id(`art-${path}`)
          .relative()
          .w(w)
          .h(h)
          .flex_none()
          .rounded(5)
          .overflow_hidden()
          .border_2()
          .border_color(on ? t.accent : t.border)
          .cursor_pointer()
          .when(!on, (el) => el.hover((s) => s.border_color(t.muted)))
          .tooltip(path === art.fallback ? "The default" : added ? base(path) : `${base(path)}: copied into this panel's folder when you pick another`)
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => !on && this.decorateWith(key, () => pickImage(key, path, shown), cx))
          .child(image(path).size_full())
          .when(added, (el) => el.child(div()
            .id(`art-delete-${path}`)
            .absolute()
            .top(3)
            .right(3)
            .size(16)
            .rounded(8)
            .flex()
            .items_center()
            .justify_center()
            .bg(t.popover)
            .cursor_pointer()
            .hover((s) => s.bg(t.hover))
            .tooltip("Delete this image")
            .on_mouse_down("left", stop)
            .on_click((_e, cx) => {
              cx.stop_propagation();
              this.decorateWith(key, () => deleteImage(key, path, shown), cx);
            })
            .child(svg("mods/workspace-chrome/x.svg").size(10).text_color(t.foreground))));
      };
      return v_flex()
        .id(`decorate-${key}`)
        .gap(8)
        .p(10)
        .rounded(8)
        .border_1()
        .border_color(t.border)
        .on_drop(({ paths }, cx) => paths.length && this.decorateWith(key, () => addImage(key, paths[0]), cx))
        .child(h_flex().gap(8).items_baseline()
          .child(div().text_size(14).font_semibold().child(art.label))
          .child(div().text_size(11.5).text_color(t.dim).child(art.where)))
        .child(h_flex().flex_wrap().gap(8)
          .children(images.map(tile))
          .child(div().w(w).h(h).flex_none().rounded(5).border_2().border_dashed().border_color(t.border)
            .flex().items_center().justify_center().tooltip("Drop an image anywhere here to add it")
            .child(svg("mods/workspace-chrome/plus.svg").size(16).text_color(t.dim))))
        .child(div().text_size(12).text_color(error ? t.blocked : t.muted)
          .child(busy ? "Hanging it…" : error ?? "Click one to use it, or drop an image here to add it"));
    };
    return v_flex()
      .w_full()
      .p(12)
      .gap(10)
      .bg(t.popover)
      .text_size(12.8)
      .text_color(t.foreground)
      .child(h_flex().items_center().justify_between()
        .child(div().text_size(11.5).text_color(t.dim).child("Decorate the house"))
        .child(div().id("decorate-close").size(22).flex().items_center().justify_center().rounded(6)
          .cursor_pointer().hover((s) => s.bg(t.hover))
          .on_mouse_down("left", stop)
          .on_click(() => closeOverlay(overlay))
          .child(svg("mods/workspace-chrome/x.svg").size(14).text_color(t.muted))))
      .child(section("main"))
      .child(section("side"))
      .child(h_flex()
        .child(h_flex().id("decorate-folder").gap(6).px(4).py(2).rounded(5).items_center()
          .text_size(12).text_color(t.muted).cursor_pointer()
          .hover((s) => s.text_color(t.foreground).bg(t.hover))
          .tooltip(`${appHome()}/${CUSTOM_ART}`)
          .on_mouse_down("left", stop)
          .on_click((_e, cx) => cx.spawn(async () => { try { await openCustomFolder(); } catch {} }))
          .child(svg("mods/workspace-chrome/folder.svg").size(13))
          .child("Open the images folder")));
  }

  render() {
    const t = theme();
    if (props()?.roomEditor) return this.editor(t);
    if (props()?.decorate) return this.decorate(t);
    const collapsed = narrow();
    const palette = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
    const sp = spaces();
    const ids = new Set(sp.map(p => p.id));
    const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
    let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
    for (const p of sp) {
      if (kept[p.id] || p.name === "~") continue;
      const uses = c => Object.values(kept).filter(v => v === c).length;
      kept[p.id] = palette.reduce((best, c) => uses(c) < uses(best) ? c : best);
      changed = true;
    }
    if (changed) setShared("space.colors", kept);
    return v_flex().size_full().min_h(0).bg(t.chrome).text_size(13)
      .child(h_flex().h(31).pl(16).pr(10).items_center().justify_between().text_size(11.5).text_color(t.dim)
        .when(collapsed, el => el.pl(0).pr(0).justify_center())
        .when(!collapsed, el => el.child("The House"))
        .child(h_flex().gap(2)
          .when(!collapsed, el => el.child(div().id("decorate").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip("Decorate: your own panel backgrounds")
            .on_click(() => openOverlay({ mod: "haunted-rooms", kind: "window", key: "haunted-decorate", width: 440, props: { decorate: true } }))
            .child(svg("mods/haunted-rooms/decorate.svg").size(14))))
          .child(div().id("space-new").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => run("space.new")).child(svg("mods/workspace-chrome/plus.svg").size(14)))))
      .child(v_flex().flex_1().min_h(0).px(collapsed ? 0 : 8).pb(14).overflow_y_scrollbar().mode("always")
        .on_mouse_up("left", (_e, cx) => { this.pressed = null; cx.notify(); })
        .children(this.grouped(t, collapsed)));
  }
}
