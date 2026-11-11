// A hallway strip where each agent wanders as its creature. Click one to go to its pane.
// The creature and room picks must match haunted-ghosts and haunted-rooms; mods can't
// import each other, so the hashes are repeated here.

import { View, div, svg } from "gpui-kit";
import { agents, run, shared, theme } from "herdr";

const SIZE = 32;
const MARGIN = 12;

// Round-trip times in ms: [shortest, longest]. Each creature picks its own within the range.
const ROAM_PERIOD = [90000, 150000];
const DRIFT_PERIOD = [60000, 90000];
const BOB_PERIOD = [4000, 5500];
const BOB_HEIGHT = 2;

const between = ([lo, hi], f) => lo + (hi - lo) * f;

const CREATURES = { ghost: "Ghost", vampire: "Vampire", mummy: "Mummy", werewolf: "Werewolf", skeleton: "Skeleton", witch: "Witch", monster: "Monster", pumpkin: "Jack-o'-lantern" };
const KEYS = Object.keys(CREATURES);
const ROOMS = [
  ["library", "The Library"], ["attic", "The Attic"], ["cellar", "The Cellar"], ["ballroom", "The Ballroom"],
  ["kitchen", "The Kitchen"], ["crypt", "The Crypt"], ["conservatory", "The Conservatory"], ["study", "The Study"],
];
// Rooms picked by hand in haunted-rooms win over the hash.
const roomName = (space) => (ROOMS.find(([key]) => key === shared("haunted.rooms")?.[space]) ?? ROOMS[hash(space) % ROOMS.length])[1];
const MOODS = { working: "haunting", blocked: "rattling chains: needs you!", done: "laid to rest", idle: "slumbering" };

function hash(s) {
  let h = 0;
  for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

// A number in [0, 1) per seed and salt. Uses murmur3's finalizer so near-identical
// addresses (t2, t3) land far apart.
function frac(h, salt) {
  let x = (h ^ Math.imul(salt, 0x9e3779b9)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export default class Wanderers extends View {
  init() {
    this.width = 0;
  }

  // Each creature owns a lane, so resting ones never overlap; working ones roam the whole hall.
  creature(t, a, lane, lanes) {
    const h = hash(a.address);
    // Kinds and names picked in haunted-ghosts win over the hash.
    const pick = shared("haunted.creatures")?.[a.address] ?? {};
    const key = CREATURES[pick.kind] ? pick.kind : KEYS[h % KEYS.length];
    const title = pick.name ? `${pick.name} the ${CREATURES[key]}` : CREATURES[key];
    const room = roomName(a.space);
    const span = Math.max(0, this.width - SIZE - MARGIN * 2);
    const laneWidth = (this.width - MARGIN * 2) / lanes;
    const laneStart = MARGIN + lane * laneWidth;
    const laneSpan = Math.max(0, laneWidth - SIZE);
    const home = laneStart + laneSpan * frac(h, 1);
    const roams = a.status === "working" || a.status === "idle";
    const working = a.status === "working";
    const reach = working ? span * (0.5 + 0.5 * frac(h, 2)) : laneSpan * 0.6;
    const start = working ? MARGIN + (span - reach) * frac(h, 5) : laneStart + (laneSpan - reach) * frac(h, 5);
    // Loops can't start partway through, so half the creatures walk the other way first.
    const [from, to] = frac(h, 6) < 0.5 ? [start, start + reach] : [start + reach, start];
    const period = between(working ? ROAM_PERIOD : DRIFT_PERIOD, frac(h, 3));
    const top = 4 + 10 * frac(h, 7);
    const sway = SIZE / 10;

    const body = div()
      .relative()
      .when(a.status === "working", (el) => el.loop("top", { from: BOB_HEIGHT, to: -BOB_HEIGHT, period: between(BOB_PERIOD, frac(h, 4)) }))
      .when(a.status === "blocked", (el) => el.loop("left", { from: -sway / 2, to: sway / 2, period: 220 }))
      .child(svg(`mods/haunted-ghosts/creatures/${key}.svg`).size(SIZE).text_color(t[a.status] ?? t.dim));

    return div()
      .id(`wander-${a.address}`)
      .absolute()
      .top(top)
      .left(roams ? from : home)
      .cursor_pointer()
      .tooltip(`${title} in ${room} (${a.space_name}) · ${MOODS[a.status] ?? a.status}`)
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .when(roams, (el) => el.loop("left", { from, to, period }))
      .when(a.status === "blocked", (el) => el.loop("opacity", { from: 0.35, to: 1, period: 700 }))
      .when(a.status === "done", (el) => el.loop("opacity", { from: 0.65, to: 1, period: 2400 }))
      .when(a.status === "idle", (el) => el.opacity(0.5))
      .child(body);
  }

  render() {
    const t = theme();
    // Sorted so each agent keeps its lane while others' statuses change.
    const list = [...agents()].sort((x, y) => (x.address < y.address ? -1 : x.address > y.address ? 1 : 0));
    return div()
      .id("root")
      .relative()
      .size_full()
      .overflow_hidden()
      .on_size_change((size, cx) => {
        this.width = size.width;
        cx.notify();
      })
      .when(list.length === 0, (el) => el.flex().items_center().justify_center()
        .child(div().text_size(12).text_color(t.dim).child("The hallway is empty... too quiet.")))
      .when(this.width > 0, (el) => el.children(list.map((a, i) => this.creature(t, a, i, list.length))));
  }
}
