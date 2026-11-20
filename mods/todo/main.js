// The Laboratory: today's /todo plan as a mad scientist's bench. Reads the todo skill's
// today.json (and redraws when it changes), marks items done or skipped in today.json and
// days/<date>.json, and starts Claude on the skill's subcommands. The skill opens this mod in a
// tab named "Today" (`herdr-app do tab.new --name Today --mod todo`), so the folder must be `todo`.
// The same copy draws its own text dialogs (skip reason, log, idea) when props().ask is set.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, h_resizable, resizable_panel, InputState, Input } from "gpui-base";
import { run, theme, props, exec, home, checking, readTextFile, writeTextFile, watchFolder, openOverlay, closeOverlay, notify, shared, setShared } from "herdr";

// The Laboratory's room backdrop from The House (960×108, its floor at 87). Bump with
// BACKDROP_VERSION in mods/haunted-rooms/main.js.
const BANNER = "mods/haunted-rooms/backdrops/laboratory-3.svg";
const BANNER_HEIGHT = 108;
const BANNER_WIDTH = 960;
const WIDE = 820; // below this many px, the side bench stacks under the items
const SIDE = 300; // the side bench's width until you drag the divider
const SIDE_MIN = 240;
const BENCH_MIN = 360;
// The dragged width, kept across launches (the split itself keeps it while the window is open).
const SIDE_WIDTH = "todo.sideWidth";
const icon = (name) => `mods/todo/${name}.svg`;
const chrome = (name) => `mods/workspace-chrome/${name}.svg`;

// Links open only on https and these hosts (the plan's links are summaries of other people's text).
const HOSTS = ["github.com", "appfolio.atlassian.net", "docs.google.com", "slack.com", "zoom.us"];
const trusted = (url) => {
  const m = /^https:\/\/([^/?#:]+)(?:[/?#]|$)/i.exec(String(url ?? ""));
  if (!m) return false;
  const host = m[1].toLowerCase();
  return HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
};
const linkLabel = (url) => {
  const pr = /github\.com\/[^/]+\/([^/]+)\/pull\/(\d+)/.exec(url);
  if (pr) return `${pr[1]} #${pr[2]}`;
  const jira = /atlassian\.net\/browse\/([A-Z][A-Z0-9]+-\d+)/.exec(url);
  if (jira) return jira[1];
  return /^https:\/\/([^/?#:]+)/i.exec(url)?.[1] ?? url;
};

const TIERS = [
  { key: "must", name: "Must", lab: "Volatile Compounds", hint: "Handle today, before something blows.", color: (t) => t.ansi9 },
  { key: "should", name: "Should", lab: "Simmering Experiments", hint: "Keep these on the burner.", color: (t) => t.ansi11 },
  { key: "could", name: "Could", lab: "Specimens on Ice", hint: "If lightning strikes twice.", color: (t) => t.ansi14 },
];
const PR_STATES = { active: "on the bench", waiting: "waiting", parked: "parked", "close?": "close?" };

const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Local time with its offset, the way the skill writes generatedAt.
function stamp(d = new Date()) {
  const off = -d.getTimezoneOffset();
  return `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${off >= 0 ? "+" : "-"}${pad(off / 60)}:${pad(off % 60)}`;
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function longDate(key) {
  const [y, m, d] = String(key).split("-").map(Number);
  if (!y || !m || !d) return String(key ?? "");
  return `${DAYS[new Date(y, m - 1, d).getDay()]}, ${MONTHS[m - 1]} ${d}`;
}
function clock(iso) {
  const m = /T(\d\d):(\d\d)/.exec(String(iso ?? ""));
  return m ? twelve(`${m[1]}:${m[2]}`) : "";
}
function twelve(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  if (Number.isNaN(h)) return String(hhmm ?? "");
  return `${((h + 11) % 12) + 1}:${pad(m || 0)}${h < 12 ? "am" : "pm"}`;
}
const minutesOf = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return Number.isNaN(h) ? null : h * 60 + (m || 0);
};
// "45m", "1h", "1h30m", "1.5h" → minutes.
function estMinutes(est) {
  const s = String(est ?? "");
  const h = /(\d+(?:\.\d+)?)\s*h/i.exec(s);
  const m = /(\d+)\s*m/i.exec(s);
  return (h ? parseFloat(h[1]) * 60 : 0) + (m ? parseInt(m[1], 10) : 0);
}
const hours = (min) => `${Math.round((min / 60) * 100) / 100}h`;
const settled = (it) => it.done || it.skipped;

// Changes one item in today.json and days/<date>.json. Each file is read fresh and written only if
// it hasn't changed since (writeTextFile's expected text); a lost race is retried once.
async function patchItem(dir, date, id, change) {
  for (const path of [`${dir}/today.json`, `${dir}/days/${date}.json`]) {
    for (let attempt = 0; ; attempt++) {
      const text = await readTextFile(path);
      if (text == null) break; // an older plan may have no day file
      const plan = JSON.parse(text);
      if (plan.date !== date) break; // today.json moved on to another day
      const item = (plan.items ?? []).find((i) => i.id === id);
      if (!item) break;
      change(item);
      try {
        await writeTextFile(path, JSON.stringify(plan, null, 2) + "\n", text);
        break;
      } catch (e) {
        if (attempt >= 1) throw e;
      }
    }
  }
}
const markDone = (item) => {
  item.done = true;
  item.doneAt = stamp();
  item.skipped = false;
  delete item.skippedAt;
  delete item.skipReason;
};
const markSkipped = (reason) => (item) => {
  item.done = false;
  delete item.doneAt;
  item.skipped = true;
  item.skippedAt = stamp();
  if (reason) item.skipReason = reason;
  else delete item.skipReason;
};
const markOpen = (item) => {
  item.done = false;
  delete item.doneAt;
  item.skipped = false;
  delete item.skippedAt;
  delete item.skipReason;
};

// Your own notes on items, kept beside the plan in a file of the board's own: the skill rewrites
// today.json on every run and rebuilds carried items each morning, so a field on an item wouldn't
// last. { version, items: { [key]: [{ at, text }] }, added: { [key]: at }, addedPlan }, oldest
// note first. An item's key is its link (a PR or ticket stays the same when it's carried), else its title.
const NOTES = "dashboard-notes.json";
const noteKey = (it) => (it.link ? `link:${it.link}` : `title:${String(it.title ?? "").trim().toLowerCase()}`);

async function patchNotes(dir, key, change) {
  await patchStore(dir, (store) => {
    const list = change([...(store.items[key] ?? [])]);
    if (list.length) store.items[key] = list;
    else delete store.items[key];
    return true;
  });
}

// Reads the board's file, lets change() edit it (returning false when it changed nothing), and
// writes it back, trying again once if something else wrote it in between.
async function patchStore(dir, change) {
  const path = `${dir}/${NOTES}`;
  for (let attempt = 0; ; attempt++) {
    const text = await readTextFile(path);
    const store = text ? JSON.parse(text) : { version: 1, items: {} };
    store.items ??= {};
    if (!change(store)) return;
    try {
      await writeTextFile(path, JSON.stringify(store, null, 2) + "\n", text);
      return;
    } catch (e) {
      if (attempt >= 1) throw e;
    }
  }
}

// When each item first landed on the plan, kept in the board's file since the skill's items carry
// no time of their own. An item the board hasn't seen gets the plan's brew time when the plan is a
// brew the board hasn't seen yet (the board may have been closed while it ran), else the time the
// board noticed it (a task added mid-day). The first time this runs, every item gets the time now.
// Items off the plan for ADDED_KEEP days are forgotten, so the file doesn't grow forever.
const ADDED_KEEP = 60 * 24 * 60 * 60 * 1000;
async function stampAdded(dir, plan) {
  const items = plan?.items ?? [];
  if (!items.length) return;
  await patchStore(dir, (store) => {
    const first = !store.added;
    store.added ??= {};
    const now = new Date();
    const brew = plan.generatedAt;
    const at = !first && brew && brew !== store.addedPlan ? brew : stamp(now);
    const keys = new Set(items.map(noteKey));
    let changed = false;
    for (const key of keys) if (!store.added[key]) { store.added[key] = at; changed = true; }
    for (const [key, when] of Object.entries(store.added)) {
      if (!keys.has(key) && now - new Date(when) > ADDED_KEEP) { delete store.added[key]; changed = true; }
    }
    if (brew && store.addedPlan !== brew) { store.addedPlan = brew; changed = true; }
    return changed;
  });
}

// "Nov 20, 2:40pm": when an item was added, always with its date.
function dated(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${twelve(`${d.getHours()}:${pad(d.getMinutes())}`)}`;
}

// The skill rebuilds the whole day when it runs again, and keeps done/skip marks only from
// earlier days. So a background refresh keeps today's marks itself: taken before the run, put back
// on the same items (by link, else title) afterwards, in both files. Items the new plan dropped stay dropped.
const MARKS = ["done", "doneAt", "skipped", "skippedAt", "skipReason"];
const marksOf = (plan) => (plan?.items ?? []).filter(settled)
  .map((it) => ({ key: noteKey(it), fields: Object.fromEntries(MARKS.filter((f) => f in it).map((f) => [f, it[f]])) }));

async function reapplyMarks(dir, date, marks) {
  if (!marks?.length) return 0;
  let restored = 0;
  for (const path of [`${dir}/today.json`, `${dir}/days/${date}.json`]) {
    for (let attempt = 0; ; attempt++) {
      const text = await readTextFile(path);
      if (text == null) break;
      const plan = JSON.parse(text);
      if (plan.date !== date) break;
      let changed = 0;
      for (const m of marks) {
        const item = (plan.items ?? []).find((i) => noteKey(i) === m.key);
        if (!item || settled(item)) continue;
        Object.assign(item, m.fields);
        changed++;
      }
      if (!changed) break;
      try {
        await writeTextFile(path, JSON.stringify(plan, null, 2) + "\n", text);
        restored = Math.max(restored, changed);
        break;
      } catch (e) {
        if (attempt >= 1) throw e;
      }
    }
  }
  return restored;
}

// When a note was written: the time today, "yesterday 3:05pm", or "Nov 17, 3:05pm".
function when(iso, now) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = twelve(`${d.getHours()}:${pad(d.getMinutes())}`);
  if (dateKey(d) === dateKey(now)) return time;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dateKey(d) === dateKey(yesterday)) return `yesterday ${time}`;
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${time}`;
}

// Claude in a new tab with one of the skill's commands.
const brew = (name, task) => run("tab.new", { name, argv: ["claude"], task });

// A background refresh: /todo with nobody watching, so it runs under the skill's strict settings
// (default-deny: only the plan's reads and its own data files). The skill says to keep that file
// outside its data folder and the plugin folder; this is the copy its README suggests.
const STRICT = () => `${home()}/.config/todo/unattended-strict-settings.json`;
// The run's hidden terminal (no herdr labels, so it stays off screen), shared by every copy of the
// board: { terminal, startedAt } while it runs. The last result: { at, ok, code, tail }.
const REFRESH = "todo.refresh";
const LAST = "todo.refresh.last";
const POLL = 5000;
const elapsed = (from, now) => {
  const min = Math.max(0, Math.floor((now - from) / 60000));
  return min < 1 ? "just started" : `${min}m`;
};

const COMMANDS = [
  { id: "refresh", label: "Re-brew in background", icon: icon("bolt"), refresh: true },
  { id: "plan", label: "Brew in a tab", icon: chrome("terminal"), act: () => brew("todo", "/todo") },
  { id: "idea", label: "Add a task or idea", icon: chrome("plus"), ask: "idea" },
  { id: "log", label: "Log a triumph", icon: chrome("square-pen"), ask: "log" },
  { id: "review", label: "Weekly review", icon: chrome("clock"), act: () => brew("todo review", "/todo review") },
  { id: "goals", label: "Goals", icon: chrome("layers"), act: () => brew("todo goals", "/todo goals") },
  { id: "selfeval", label: "Self-eval", icon: chrome("file-text"), act: () => brew("todo selfeval", "/todo selfeval") },
];

const ASKS = {
  skip: { title: "Discard this experiment?", label: "Why skip it? (optional: the tip and weekly review use it)", placeholder: "Blocked on…, not worth it today…", confirm: "Skip it", blankOk: true },
  idea: { title: "A new task or idea", label: "Something that just came up, or a pet-project idea", placeholder: "Pair with Matt on the LLI finder…", confirm: "Add it" },
  note: { title: "Note on this experiment", label: "Where it stands (saved with the time, and kept if the item carries over)", placeholder: "Requested code-owner review; waiting on it", confirm: "Add note" },
  log: { title: "Log a triumph", label: "What you got done or were thanked for", placeholder: "Shipped HEX-1758 to production…", confirm: "Log it" },
};

export default class Laboratory extends View {
  init(_props, cx) {
    this.now = new Date();
    if (props()?.ask) return this.initAsk(cx);
    this.dir = props()?.dir ?? `${home()}/.local/share/todo-planner`;
    this.plan = null;
    this.missing = false;
    this.broken = null;
    this.notes = {};
    this.added = {};
    this.busy = new Set();
    this.opened = new Set(); // done or skipped items you've opened back up (this window only)
    this.size = null;
    // The clock moves the next meeting and notices a new day.
    cx.timer.every(60000, (cx) => { this.now = new Date(); cx.notify(); });
    // Any copy watches a background refresh, even one another copy (or an earlier launch) started.
    if (!checking()) cx.timer.every(POLL, (cx) => this.pollRefresh(cx));
    cx.spawn(async (cx) => {
      if (!checking() && !props()?.dir) {
        const r = await exec("printenv", ["TODO_HOME"]).catch(() => null);
        const env = r?.stdout?.trim();
        if (env) this.dir = env.replace(/^~(?=\/|$)/, home());
      }
      await this.load();
      cx.notify();
      if (checking()) return;
      for (;;) {
        await watchFolder(this.dir).catch(() => null);
        await this.load();
        cx.notify();
      }
    });
  }

  async load() {
    try {
      const text = await readTextFile(`${this.dir}/today.json`);
      this.missing = text == null;
      this.plan = text == null ? null : JSON.parse(text);
      this.broken = null;
    } catch (e) {
      this.broken = String(e?.message ?? e); // keep the last good plan on screen
    }
    // Before the notes are read, so a new item's added time shows on this load.
    if (!checking() && this.plan && !this.broken) await stampAdded(this.dir, this.plan).catch(() => null);
    try {
      const notes = await readTextFile(`${this.dir}/${NOTES}`);
      const store = notes ? JSON.parse(notes) : {};
      this.notes = store.items ?? {};
      this.added = store.added ?? {};
    } catch {
      // a half-written or hand-broken file: keep the notes already shown
    }
  }

  // Writes a change to an item, then reloads (the watcher would too, a moment later).
  mark(id, change, cx) {
    if (!this.plan || this.busy.has(id)) return;
    this.busy.add(id);
    this.opened.delete(id); // a newly done or skipped item folds away
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await patchItem(this.dir, this.plan.date, id, change);
      } catch (e) {
        notify({ title: "The Laboratory couldn't save that", body: String(e?.message ?? e), level: "error" });
      }
      this.busy.delete(id);
      await this.load();
      cx.notify();
    });
  }

  // Starts /todo in a hidden terminal. A login, interactive zsh so it gets the PATH and the
  // GH_TOKEN your shell sets up; the name keeps a second click from starting a second run.
  startRefresh(cx) {
    if (shared(REFRESH)) return;
    cx.spawn(async (cx) => {
      const settingsFile = STRICT();
      if ((await readTextFile(settingsFile).catch(() => null)) == null) {
        notify({ title: "No strict settings for a background brew", body: `Copy the todo skill's unattended-strict-settings.json to ${settingsFile} first.`, level: "error" });
        return;
      }
      const line = `claude -p --permission-mode dontAsk --settings '${settingsFile}' '/todo'`;
      try {
        const r = await exec("hc", ["run", "--bg", "--json", "--name", "todo-refresh", "--no-parent", "--outlive-parent", "--cwd", this.dir, "--", "zsh", "-lic", line]);
        const made = r.code === 0 ? JSON.parse(r.stdout) : null;
        if (!made?.address) throw new Error((r.stderr || r.stdout || `hc exited with ${r.code}`).trim());
        setShared(REFRESH, { terminal: made.address, startedAt: Date.now(), date: this.plan?.date ?? null, marks: marksOf(this.plan) });
        setShared(LAST, null);
      } catch (e) {
        notify({ title: "Couldn't start the background brew", body: String(e?.message ?? e), level: "error" });
      }
      cx.notify();
    });
  }

  stopRefresh() {
    const job = shared(REFRESH);
    if (job?.terminal) exec("hc", ["kill", job.terminal]).catch(() => null);
  }

  // Checks on the hidden run; when it ends, keeps its exit code and last lines and removes it.
  pollRefresh(cx) {
    const job = shared(REFRESH);
    if (!job?.terminal || this.polling) return;
    this.polling = true;
    cx.spawn(async (cx) => {
      try {
        const got = await exec("hc", ["get", job.terminal, "--json"]).catch(() => null);
        const info = got?.code === 0 ? JSON.parse(got.stdout) : null;
        if (info && info.state !== "finished") return cx.notify(); // still brewing: move the timer
        // Whichever copy gets here first reports it; nothing is awaited between the check and the clear.
        if (shared(REFRESH)?.terminal !== job.terminal) return;
        setShared(REFRESH, null);
        const read = await exec("hc", ["read", job.terminal, "--lines", "8"]).catch(() => null);
        await exec("hc", ["rm", job.terminal]).catch(() => null);
        const ok = info?.exit_code === 0;
        const tail = (read?.stdout ?? "").trim().split("\n").slice(-4).join("\n");
        let restored = 0;
        if (ok && job.date) restored = await reapplyMarks(this.dir, job.date, job.marks).catch(() => 0);
        setShared(LAST, { at: Date.now(), ok, code: info?.exit_code ?? null, tail });
        notify(ok
          ? { title: "A fresh plan is brewed", body: `The Laboratory has today's plan from your sources.${restored ? ` Kept ${restored} of your done/skip mark${restored === 1 ? "" : "s"}.` : ""}`, level: "success" }
          : { title: "The background brew failed", body: tail || (info ? `It exited with ${info.exit_code}.` : "Its terminal is gone."), level: "error" });
        await this.load();
        cx.notify();
      } finally {
        this.polling = false;
      }
    });
  }

  removeNote(it, note, cx) {
    cx.spawn(async (cx) => {
      try {
        await patchNotes(this.dir, noteKey(it), (list) => list.filter((n) => !(n.at === note.at && n.text === note.text)));
      } catch (e) {
        notify({ title: "The Laboratory couldn't save that", body: String(e?.message ?? e), level: "error" });
      }
      await this.load();
      cx.notify();
    });
  }

  askFor(ask, extra = {}) {
    openOverlay({ mod: "todo", kind: "dialog", width: 440, height: 250, props: { ask, dir: this.dir, date: this.plan?.date, ...extra } });
  }

  render(cx) {
    const t = theme();
    if (props()?.ask) return this.renderAsk(t);
    const wide = (this.size?.width ?? 1200) >= WIDE;
    this.wide = wide; // the tab bar's Today panel is narrow: the banner and items tighten up there
    const plan = this.plan;
    const items = plan?.items ?? [];
    const stale = plan && plan.date !== dateKey(this.now);

    const bench = v_flex().gap(18).children(plan ? TIERS.map((tier) => this.tier(t, tier, items.filter((i) => i.tier === tier.key))) : [this.empty(t)]);
    const side = plan ? this.side(t, plan, items) : null;

    return v_flex()
      .id("root")
      .on_size_change((size, cx) => { this.size = size; cx.notify(); })
      .size_full()
      .min_h(0)
      .bg(t.canvas)
      .text_color(t.foreground)
      .text_size(13)
      .child(this.banner(t, plan))
      .child(this.toolbar(t))
      .when(Boolean(shared(REFRESH)), (el) => el.child(this.brewing(t)))
      .when(!shared(REFRESH) && shared(LAST) && !shared(LAST).ok, (el) => el.child(this.warning(t, "skull",
        `The last background brew failed${shared(LAST).code != null ? ` (exit ${shared(LAST).code})` : ""}: ${shared(LAST).tail || "no output"}. Try "Brew in a tab" to watch it run.`,
        { id: "warn-brew", label: "Dismiss", act: () => setShared(LAST, null) })))
      .when(Boolean(stale), (el) => el.child(this.warning(t, "bolt", `This plan is from ${longDate(plan.date)}. Brew a fresh one for today.`, { id: "warn-stale", label: "Brew today's plan", act: () => brew("todo", "/todo") })))
      .when(Boolean(this.broken), (el) => el.child(this.warning(t, "skull", `today.json didn't parse (${this.broken}). Showing the last good plan.`)))
      .child(
        wide
          ? (side ? this.split(t, bench, side) : v_flex().id("bench").flex_1().min_h(0).overflow_y_scrollbar().px(20).py(16).child(bench))
          : v_flex().id("bench").flex_1().min_h(0).overflow_y_scrollbar().px(16).py(14).gap(18)
              .when(Boolean(side), (el) => el.child(this.gauges(t, plan, items)))
              .child(bench)
              .when(Boolean(side), (el) => el.child(this.side(t, plan, items, false))),
      );
  }

  // The items and the side bench, with a divider you can drag to give either one more room.
  split(t, bench, side) {
    const saved = Number(shared(SIDE_WIDTH));
    const width = Number.isFinite(saved) && saved >= SIDE_MIN ? saved : SIDE;
    return div().flex_1().min_h(0).w_full().child(
      h_resizable("todo-split").size_full()
        .on_resize((sizes) => { if (sizes[1] > 0) setShared(SIDE_WIDTH, Math.round(sizes[1])); })
        .child(resizable_panel().size_range(BENCH_MIN)
          .child(v_flex().id("bench").size_full().overflow_y_scrollbar().px(20).py(16).child(bench)))
        .child(resizable_panel().size(width).size_range(SIDE_MIN)
          .child(v_flex().id("side").size_full().overflow_y_scrollbar().bg(t.surface).px(16).py(16).child(side))),
    );
  }

  // The lab's backdrop strip, with the day and the headline over it. It grows when the headline
  // wraps (the narrow panel), so the text isn't laid over it absolutely.
  banner(t, plan) {
    const wide = this.wide;
    return div()
      .relative()
      .flex_none()
      .w_full()
      .min_h(BANNER_HEIGHT)
      .overflow_hidden()
      .bg("#0f1212")
      .border_b(1)
      .border_color(t.border)
      // The strip repeats along a wide pane; the veil keeps the text readable over it.
      .children([0, 1, 2].map((n) => image(BANNER).absolute().left(n * BANNER_WIDTH).top(0).w(BANNER_WIDTH).h(BANNER_HEIGHT)))
      .child(div().absolute().left(0).top(0).size_full().bg("#0b0810aa"))
      .child(
        v_flex().relative().w_full().min_h(BANNER_HEIGHT).px(wide ? 20 : 14).py(14).gap(6).justify_center()
          .child(h_flex().gap(6).items_center()
            .child(svg(icon("bolt")).size(13).text_color(t.ansi12).loop("opacity", { from: 0.25, to: 1, period: 1400 }))
            .child(div().text_size(11).font_semibold().text_color(t.accent).child("THE LABORATORY"))
            .child(div().text_size(11).text_color(t.muted).child(plan ? `· ${wide ? "Experiment log for " : ""}${longDate(plan.date)}` : "· No experiment running")))
          .child(div().max_w(760).text_size(wide ? 18 : 15).font_semibold().line_height(wide ? "24px" : "20px").text_color(t.foreground).child(plan?.headline ?? "The bench is cold. Brew a plan to throw the switch."))
          .when(Boolean(plan?.generatedAt), (el) => el.child(div().text_size(11).text_color(t.dim).child(`Brewed at ${clock(plan.generatedAt)}`))),
      );
  }

  toolbar(t) {
    return h_flex().flex_none().flex_wrap().gap(6).px(this.wide ? 20 : 14).py(10).bg(t.chrome).border_b(1).border_color(t.border).children(
      COMMANDS.map((c) => h_flex().id(`cmd-${c.id}`).h(26).px(10).gap(6).items_center().rounded(13)
        .border_1().border_color(c.id === "plan" ? t.accent : t.input).bg(t.raised)
        .text_size(12).text_color(c.id === "plan" ? t.accent : t.muted).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => (c.refresh ? this.startRefresh(cx) : c.ask ? this.askFor(c.ask) : c.act()))
        .child(svg(c.icon).size(13))
        .child(c.label)));
  }

  // While a background refresh runs: the coils crackle, and it can be stopped.
  brewing(t) {
    const job = shared(REFRESH);
    return h_flex().flex_none().gap(10).items_center().px(this.wide ? 20 : 14).py(8).bg(t.raised).border_b(1).border_color(t.border)
      .child(svg(icon("bolt")).size(14).text_color(t.working).loop("opacity", { from: 0.2, to: 1, period: 500 }))
      .child(div().flex_1().min_w(0).text_size(12).text_color(t.working)
        .child(`Re-brewing in the background (${elapsed(job.startedAt, Date.now())}). Checking your sources; the board updates when it's done.`))
      .child(this.button(t, "brew-stop", "Stop", false, () => this.stopRefresh()));
  }

  warning(t, glyph, text, action) {
    return h_flex().flex_none().gap(10).items_center().px(20).py(8).bg(t.raised).border_b(1).border_color(t.border)
      .child(svg(icon(glyph)).size(14).text_color(t.done))
      .child(div().flex_1().min_w(0).text_size(12).text_color(t.done).child(text))
      .when(Boolean(action), (el) => el.child(this.button(t, action.id, action.label, true, action.act)));
  }

  empty(t) {
    return v_flex().items_center().gap(10).py(48)
      .child(svg(icon("flask")).size(48).text_color(t.dim))
      .child(div().text_size(15).font_semibold().child(this.missing ? "No plan on the bench yet" : "Warming up the coils…"))
      .child(div().text_size(12).text_color(t.muted).child(this.missing ? `Nothing at ${this.dir}/today.json. Run /todo, or press Brew today's plan.` : "Reading today.json"));
  }

  tier(t, tier, list) {
    const color = tier.color(t);
    const left = list.filter((i) => !settled(i)).length;
    return v_flex().gap(8)
      .child(h_flex().gap(8).items_end().pb(2).border_b(1).border_color(t.border)
        .child(div().text_size(12).font_semibold().text_color(color).child(tier.name.toUpperCase()))
        .child(div().text_size(14).font_semibold().child(tier.lab))
        .child(div().flex_1().min_w(0).text_size(11.5).text_color(t.dim).truncate().child(tier.hint))
        .child(div().text_size(11.5).text_color(t.muted).child(list.length ? `${left} of ${list.length} left` : "")))
      .when(list.length === 0, (el) => el.child(div().py(4).text_size(12).text_color(t.dim).child("Nothing in this rack today.")))
      .children(list.map((it) => this.item(t, tier, it)));
  }

  // A flask for each item: it bubbles while a must is open, sits still when it's dealt with.
  flask(t, tier, it) {
    const color = it.skipped ? t.dim : tier.color(t);
    const bubbling = tier.key === "must" && !settled(it);
    // Bubbles over the flask's neck, each winking at its own pace.
    const bubble = (x, y, size, period) => div().absolute().left(x).top(y).size(size).rounded(size).bg(color)
      .loop("opacity", { from: 0, to: 0.9, period });
    return div().relative().size(30).flex_none()
      .child(svg(icon(it.skipped ? "skull" : "flask")).absolute().left(3).top(6).size(24).text_color(color))
      .when(bubbling, (el) => el.child(bubble(16, 3, 3, 1300)).child(bubble(12, 0, 2, 1900)).child(bubble(19, -2, 2, 2500)));
  }

  // A done or skipped item folded to one line; the row (or its chevron) opens the full card.
  folded(t, tier, it) {
    const color = it.skipped ? t.dim : tier.color(t);
    const status = it.done ? `Stabilized${it.doneAt ? ` at ${clock(it.doneAt)}` : ""}` : "Discarded";
    const toggle = (_e, cx) => { cx.stop_propagation(); this.opened.add(it.id); cx.notify(); };
    return h_flex()
      .id(`item-${it.id}`)
      .gap(8)
      .items_center()
      .px(10)
      .py(5)
      .rounded(8)
      .border_1()
      .border_color(t.border)
      .bg(t.surface)
      .opacity(0.62)
      .cursor_pointer()
      .hover((s) => s.opacity(0.85))
      .on_click(toggle)
      .child(svg(icon(it.skipped ? "skull" : "flask")).size(14).flex_none().text_color(color))
      .child(div().flex_none().text_size(11).font_semibold().text_color(tier.color(t)).child(it.id))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).when(Boolean(it.done), (el) => el.line_through()).child(it.title ?? ""))
      .child(div().flex_none().text_size(11).text_color(it.done ? t.accent : t.dim).child(status))
      .child(div().id(`open-${it.id}`).flex_none().p(2).rounded(5).text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground))
        .tooltip("Show the whole experiment")
        .on_click(toggle)
        .child(svg(chrome("chevron-right")).size(12)));
  }

  item(t, tier, it) {
    if (settled(it) && !this.opened.has(it.id)) return this.folded(t, tier, it);
    const busy = this.busy.has(it.id);
    const chip = (text, color = t.muted) => div().px(7).h(20).flex().items_center().rounded(10).bg(t.raised).border_1().border_color(t.border).text_size(11).text_color(color).child(text);
    const added = this.added[noteKey(it)];
    const meta = [
      added ? chip(`added ${dated(added)}`, t.dim) : null,
      it.est ? chip(`⏱ ${it.est}`) : null,
      it.source ? chip(it.source) : null,
      it.goal ? chip(it.goal, t.accent) : null,
      it.competency ? chip(it.competency) : null,
      it.carried ? chip(`carried ×${it.carried}`, t.done) : null,
      it.link ? this.link(t, it) : null,
    ].filter(Boolean);
    let status = null;
    if (it.done) status = `Stabilized${it.doneAt ? ` at ${clock(it.doneAt)}` : ""}`;
    else if (it.skipped) status = `Discarded${it.skipReason ? `: ${it.skipReason}` : ""}`;
    // Done/Skip/Undo: a column on the card's right when wide, a row under the text when narrow.
    const notes = this.notes[noteKey(it)] ?? [];
    const noteRow = (n, i) => h_flex().id(`note-${it.id}-${i}`).gap(6).items_start()
      .child(svg(chrome("square-pen")).size(11).mt(3).flex_none().text_color(t.ansi13))
      .child(div().flex_1().min_w(0).text_size(12).line_height("17px").text_color(t.foreground).child(n.text))
      .child(div().flex_none().text_size(11).line_height("17px").text_color(t.dim).child(when(n.at, this.now)))
      .child(div().id(`note-x-${it.id}-${i}`).flex_none().text_size(12).line_height("17px").text_color(t.dim).cursor_pointer()
        .hover((s) => s.text_color(t.blocked)).tooltip("Delete this note")
        .on_click((_e, cx) => { cx.stop_propagation(); this.removeNote(it, n, cx); })
        .child("×"));
    // Newest first; the rest fold away behind a count.
    const shown = [...notes].reverse();
    const open = this.unfolded?.has(it.id);
    const notesBox = notes.length === 0 ? null : v_flex().mt(4).gap(4).px(8).py(6).rounded(7).bg(t.background).border_1().border_color(t.border)
      .children((open ? shown : shown.slice(0, 2)).map(noteRow))
      .when(shown.length > 2, (el) => el.child(div().id(`notes-more-${it.id}`).text_size(11).text_color(t.dim).cursor_pointer()
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => { cx.stop_propagation(); this.unfolded ??= new Set(); open ? this.unfolded.delete(it.id) : this.unfolded.add(it.id); cx.notify(); })
        .child(open ? "Show fewer" : `${shown.length - 2} older note${shown.length - 2 === 1 ? "" : "s"}`)));
    const noteButton = this.button(t, `note-${it.id}`, "Note", false, () => this.askFor("note", { id: it.id, title: it.title, key: noteKey(it) }), chrome("square-pen"));
    const actions = (box) => box
      .when(busy, (el) => el.child(svg(chrome("spinner")).size(14).text_color(t.working).spin(900)))
      .when(!busy && !settled(it), (el) => el
        .child(this.button(t, `done-${it.id}`, "Done", true, (cx) => this.mark(it.id, markDone, cx), chrome("check")))
        .child(this.button(t, `skip-${it.id}`, "Skip", false, () => this.askFor("skip", { id: it.id, title: it.title }))))
      .when(!busy && settled(it), (el) => el.child(this.button(t, `undo-${it.id}`, "Undo", false, (cx) => this.mark(it.id, markOpen, cx))))
      .when(!busy, (el) => el.child(noteButton));

    return h_flex()
      .id(`item-${it.id}`)
      .gap(this.wide ? 12 : 8)
      .items_start()
      .p(this.wide ? 12 : 10)
      .rounded(10)
      .border_1()
      .border_color(settled(it) ? t.border : tier.key === "must" ? `${tier.color(t)}66` : t.border)
      .bg(settled(it) ? t.surface : t.raised)
      .when(settled(it), (el) => el.opacity(0.62))
      .child(this.flask(t, tier, it))
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(h_flex().gap(8).items_center()
          .child(div().text_size(11).font_semibold().text_color(tier.color(t)).child(it.id))
          .child(div().flex_1().min_w(0).text_size(14).font_semibold().when(Boolean(it.done), (el) => el.line_through()).child(it.title ?? ""))
          .when(settled(it), (el) => el.child(div().id(`fold-${it.id}`).flex_none().p(2).rounded(5).text_color(t.dim).cursor_pointer()
            .hover((s) => s.bg(t.hover).text_color(t.foreground))
            .tooltip("Fold it back up")
            .on_click((_e, cx) => { cx.stop_propagation(); this.opened.delete(it.id); cx.notify(); })
            .child(svg(chrome("chevron-down")).size(12)))))
        .when(Boolean(it.why), (el) => el.child(div().text_size(12.5).line_height("18px").text_color(t.muted).child(it.why)))
        .when(meta.length > 0, (el) => el.child(h_flex().pt(4).gap(6).flex_wrap().children(meta)))
        .when(Boolean(notesBox), (el) => el.child(notesBox))
        .when(Boolean(status), (el) => el.child(div().pt(2).text_size(11.5).text_color(it.done ? t.accent : t.dim).child(status)))
        .when(!this.wide, (el) => el.child(actions(h_flex().pt(6).gap(6)))))
      .when(this.wide, (el) => el.child(actions(v_flex().gap(6).flex_none().items_end())));
  }

  // Trusted links open in the browser; anything else stays plain text.
  link(t, it) {
    const url = String(it.link);
    if (!trusted(url)) return div().max_w(240).truncate().text_size(11).text_color(t.dim).child(url);
    return h_flex().id(`link-${it.id}`).px(7).h(20).gap(4).items_center().rounded(10).border_1().border_color(t.input)
      .text_size(11).text_color(t.ansi12).cursor_pointer().hover((s) => s.bg(t.hover))
      .tooltip(url)
      .on_click((_e, cx) => { cx.stop_propagation(); exec("open", [url]).catch(() => null); })
      .child(linkLabel(url))
      .child("↗");
  }

  button(t, id, label, primary, act, glyph) {
    return h_flex().id(id).h(26).px(10).gap(5).items_center().rounded(7).border_1()
      .border_color(primary ? t.solid : t.input).bg(primary ? t.solid : t.raised)
      .text_color(primary ? t.solid_foreground : t.muted).text_size(12).font_medium().cursor_pointer()
      .hover((s) => s.opacity(0.85))
      .on_click((_e, cx) => { cx.stop_propagation(); act(cx); })
      .when(Boolean(glyph), (el) => el.child(svg(glyph).size(12)))
      .child(label);
  }

  // The power gauges: how much of the day's focus the open items need, and how many are dealt with.
  gauges(t, plan, items) {
    const focus = Math.round((Number(plan.focusHours) || 0) * 60);
    const left = items.filter((i) => !settled(i)).reduce((sum, i) => sum + estMinutes(i.est), 0);
    const done = items.filter((i) => i.done).length;
    const skipped = items.filter((i) => i.skipped).length;
    const over = focus > 0 && left > focus;
    const load = focus > 0 ? Math.min(left / focus, 1) : 0;
    const meter = (fill, color) => div().w_full().h(10).rounded(5).bg(t.background).border_1().border_color(t.border).overflow_hidden()
      .child(div().h_full().w(`${Math.round(fill * 100)}%`).rounded(5).bg(color));
    return v_flex().gap(12)
      .child(v_flex().gap(6)
        .child(h_flex().justify_between()
          .child(div().text_size(11.5).text_color(t.muted).child("Coil charge"))
          .child(div().text_size(11.5).text_color(over ? t.blocked : t.foreground).child(`${hours(left)} of ${hours(focus)} focus`)))
        .child(meter(load, over ? t.blocked : t.working))
        .when(over, (el) => el.child(div().text_size(11).text_color(t.blocked).child(`Overcharged by ${hours(left - focus)}: something has to wait for tomorrow.`))))
      .child(v_flex().gap(6)
        .child(h_flex().justify_between()
          .child(div().text_size(11.5).text_color(t.muted).child("Stabilized"))
          .child(div().text_size(11.5).child(`${done} of ${items.length}${skipped ? ` · ${skipped} discarded` : ""}`)))
        .child(meter(items.length ? (done + skipped) / items.length : 0, t.accent)));
  }

  side(t, plan, items, withGauges = true) {
    const section = (title, glyph, body) => v_flex().gap(8)
      .child(h_flex().gap(6).items_center()
        .child(svg(glyph).size(13).text_color(t.dim))
        .child(div().text_size(11.5).font_semibold().text_color(t.muted).child(title)))
      .child(body);
    const note = (text, color = t.foreground) => div().text_size(12.5).line_height("18px").text_color(color).child(text);
    const parts = [];
    if (withGauges) parts.push(this.gauges(t, plan, items));
    const meetings = plan.meetings ?? [];
    if (meetings.length) parts.push(section("Lab rounds", chrome("clock"), this.meetings(t, meetings, plan.date)));
    if (plan.tip) parts.push(section("Notes from the Doctor", icon("flask"), note(plan.tip)));
    if (plan.question) parts.push(section("Igor asks…", chrome("search"), note(plan.question, t.ansi13)));
    if (plan.stopDoing?.length) parts.push(section("Banished experiments", icon("skull"), v_flex().gap(8).children(plan.stopDoing.map((s) => v_flex().gap(2)
      .child(div().text_size(12.5).font_semibold().line_through().child(s.title ?? ""))
      .when(Boolean(s.why), (el) => el.child(div().text_size(12).text_color(t.muted).child(s.why)))))));
    if (plan.prs?.length) parts.push(section("Specimen jars", icon("jar"), v_flex().gap(8).children(plan.prs.map((p) => this.pr(t, p)))));
    if (plan.notes?.length) parts.push(section("Lab notebook", chrome("file-text"), v_flex().gap(6).children(plan.notes.map((n) => h_flex().gap(6).items_start()
      .child(div().text_size(12).text_color(t.dim).child("•"))
      .child(div().flex_1().min_w(0).text_size(12).line_height("17px").text_color(t.muted).child(n))))));
    return v_flex().gap(20).children(parts);
  }

  meetings(t, list, date) {
    const today = date === dateKey(this.now);
    const nowMin = this.now.getHours() * 60 + this.now.getMinutes();
    const next = today ? list.findIndex((m) => (minutesOf(m.time) ?? -1) >= nowMin) : -1;
    return v_flex().gap(4).children(list.map((m, i) => {
      const past = today && (next === -1 || i < next);
      return h_flex().gap(8).items_center().px(8).py(5).rounded(6)
        .when(i === next, (el) => el.bg(t.raised).border_1().border_color(t.border))
        .child(div().size(6).rounded(3).bg(i === next ? t.accent : past ? t.dim : t.muted)
          .when(i === next, (el) => el.loop("opacity", { from: 0.3, to: 1, period: 1500 })))
        .child(div().w(54).flex_none().text_size(12).text_color(past ? t.dim : t.muted).child(twelve(m.time)))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(past ? t.dim : t.foreground).child(m.title ?? ""))
        .when(Boolean(m.prep), (el) => el.child(div().text_size(10.5).text_color(t.done).child("prep")));
    }));
  }

  pr(t, p) {
    const color = p.state === "active" ? t.accent : p.state === "close?" ? t.blocked : t.muted;
    const title = `${p.repo ?? ""} #${p.number ?? ""}`;
    return v_flex().gap(3).p(8).rounded(8).bg(t.raised).border_1().border_color(t.border)
      .child(h_flex().gap(6).items_center()
        .child(trusted(p.link)
          ? div().id(`pr-${p.number}`).text_size(12).font_semibold().text_color(t.ansi12).cursor_pointer().hover((s) => s.text_color(t.foreground))
              .tooltip(p.link).on_click(() => { exec("open", [p.link]).catch(() => null); }).child(`${title} ↗`)
          : div().text_size(12).font_semibold().child(title))
        .when(Boolean(p.draft), (el) => el.child(div().text_size(10.5).text_color(t.dim).child("draft")))
        .child(div().flex_1())
        .child(div().text_size(10.5).text_color(color).child(PR_STATES[p.state] ?? p.state ?? ""))
        .when(Boolean(p.item), (el) => el.child(div().text_size(10.5).text_color(t.dim).child(p.item))))
      .child(div().text_size(12).text_color(t.foreground).child(p.title ?? ""))
      .when(Boolean(p.note), (el) => el.child(div().text_size(11.5).text_color(t.muted).child(p.note)));
  }

  // The text dialog: a skip reason, an accomplishment, or a new task or idea.
  initAsk(cx) {
    const ask = ASKS[props().ask];
    this.input = InputState.new({ placeholder: ask.placeholder });
    this.input.on("submit", (_e, cx) => this.submit(cx));
    this.inputFocused = true;
    this.input.on("focus", (_e, cx) => { this.inputFocused = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.inputFocused = false; cx.notify(); });
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    this.handle = cx.focus_handle();
    this.saving = false;
  }

  submit(cx) {
    const p = props();
    const ask = ASKS[p.ask];
    const text = this.input.value().trim().replace(/\s+/g, " ").slice(0, 300);
    if (!text && !ask.blankOk) return;
    if (p.ask === "note") {
      if (this.saving) return;
      this.saving = true;
      cx.notify();
      cx.spawn(async () => {
        try {
          await patchNotes(p.dir, p.key, (list) => [...list, { at: stamp(), text }]);
        } catch (e) {
          notify({ title: "The Laboratory couldn't save that", body: String(e?.message ?? e), level: "error" });
        }
        closeOverlay(p.overlay);
      });
      return;
    }
    if (p.ask === "skip") {
      if (this.saving) return;
      this.saving = true;
      cx.notify();
      cx.spawn(async () => {
        try {
          await patchItem(p.dir, p.date, p.id, markSkipped(text));
        } catch (e) {
          notify({ title: "The Laboratory couldn't save that", body: String(e?.message ?? e), level: "error" });
        }
        closeOverlay(p.overlay);
      });
      return;
    }
    closeOverlay(p.overlay);
    brew(p.ask === "log" ? "todo log" : "todo idea", `/todo ${p.ask} ${text}`);
  }

  renderAsk(t) {
    const p = props();
    const ask = ASKS[p.ask];
    return v_flex()
      .id("ask")
      .track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(p.overlay); cx.stop_propagation(); } })
      .w_full()
      .min_h(0)
      .p(18)
      .bg(t.popover)
      .text_color(t.foreground)
      .child(h_flex().items_center()
        .child(svg(icon(p.ask === "skip" ? "skull" : p.ask === "note" ? "jar" : "flask")).size(20).mr(8).text_color(t.accent))
        .child(div().flex_1().text_size(15).font_semibold().child(ask.title))
        .child(div().text_size(11).text_color(t.dim).child("Esc")))
      .when(Boolean(p.title), (el) => el.child(div().pt(4).text_size(12).text_color(t.muted).truncate().child(`${p.id} · ${p.title}`)))
      .child(div().pt(14).pb(7).text_size(11.5).text_color(t.dim).child(ask.label))
      .child(Input.new(this.input).h(36).px(10).rounded(9).border_1().border_color(this.inputFocused ? t.accent : t.input).bg(t.background).text_size(12.8).text_color(t.foreground))
      .when(p.ask === "log" || p.ask === "idea", (el) => el.child(div().pt(8).text_size(11).text_color(t.dim).child(`Opens Claude in a new tab with /todo ${p.ask}.`)))
      .child(h_flex().pt(16).gap(8).items_center()
        .child(div().flex_1())
        .child(this.button(t, "ask-cancel", "Cancel", false, () => closeOverlay(p.overlay)))
        .child(this.saving
          ? svg(chrome("spinner")).size(14).text_color(t.working).spin(900)
          : this.button(t, "ask-ok", ask.confirm, true, (cx) => this.submit(cx))));
  }
}
