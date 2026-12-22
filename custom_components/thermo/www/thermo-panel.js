/* Thermo - the house heating page.
 *
 * Runs inside Home Assistant's own page, so it uses the normal Home Assistant login and
 * only reads and controls the thermostats and sensors listed in the panel config (see
 * panel.py). Nothing here talks to anything but Home Assistant. */

const TEXT = {
  en: {
    title: "Heating", house: "House", outside: "Outside", price: "Price",
    heatingRooms: (n, t) => `${n} of ${t} heating`, allIdle: "All rooms at temperature",
    houseMode: "Whole house", heating: "Heating", idle: "At temperature",
    off: "Off", unavailable: "Not available",
    target: "Set to", humidity: "humidity", windowOpen: "Window open, heating paused",
    turnOn: "Turn on", turnOff: "Turn off", last24: "Last 24 h", today: "Today", avg: "Average", low: "Low", high: "High", failed: "Could not do that: ",
    noRooms: "No rooms chosen. Open Settings › Devices & services › Thermo › Configure.",
    preset: { none: "Manual", eco: "Eco", home: "Home", boost: "Boost", away: "Away",
      comfort: "Comfort", sleep: "Sleep", activity: "Activity" },
    saving: "Saving…", rooms: "Rooms", now: "Now",
  },
  fi: {
    title: "Lämmitys", house: "Talo", outside: "Ulkona", price: "Hinta",
    heatingRooms: (n, t) => `${n}/${t} lämmittää`, allIdle: "Kaikki huoneet lämpimiä",
    houseMode: "Koko talo", heating: "Lämmittää", idle: "Lämpötilassa",
    off: "Pois", unavailable: "Ei saatavilla",
    target: "Tavoite", humidity: "kosteus", windowOpen: "Ikkuna auki, lämmitys tauolla",
    turnOn: "Päälle", turnOff: "Pois päältä", last24: "24 h", today: "Tänään", avg: "Keskiarvo", low: "Alin", high: "Ylin", failed: "Ei onnistunut: ",
    noRooms: "Huoneita ei ole valittu. Avaa Asetukset › Laitteet ja palvelut › Thermo › Määritä.",
    preset: { none: "Käsin", eco: "Eko", home: "Koti", boost: "Tehostus", away: "Poissa",
      comfort: "Mukava", sleep: "Uni", activity: "Aktiivinen" },
    saving: "Tallennetaan…", rooms: "Huoneet", now: "Nyt",
  },
};

const HISTORY_EVERY_MS = 15 * 60 * 1000;
const SEND_AFTER_MS = 900;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
const fmt = (v, digits = 1) => (v === null ? "–" : v.toFixed(digits).replace(/\.0$/, ""));

/* The look shared with Koti and the other home apps, loaded with this file's own ?v= suffix so a new version
 * reaches phones. Never wait for them at the top of this file: Home Assistant opens the page as soon
 * as the file has loaded, and a page that is not registered by then stays blank. */
const local = (file, n) => new URL(`./${file}${new URL(import.meta.url).search || "?v="}${n ? `&try=${n}` : ""}`, import.meta.url);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const waiting = new Set();
let HOME_CSS = "";
const wait = (page, text = "Loading…") => {
  const note = document.createElement("p");
  note.setAttribute("role", "status");
  note.style.cssText = "margin:0;padding:40vh 24px 0;text-align:center;font:16px -apple-system,system-ui,sans-serif;color:var(--secondary-text-color,#777)";
  note.textContent = text;
  page.shadowRoot.replaceChildren(note);
};
(async () => {
  for (let n = 0; !HOME_CSS; n++) {
    try {
      const css = await Promise.race([
        fetch(local("home.css", n)),
        pause(10000).then(() => { throw new Error("timeout"); }),
      ]);
      if (!css.ok) throw new Error(`home.css: ${css.status}`);
      HOME_CSS = await css.text();
    } catch (_) {  // a phone waking up often has no connection for a moment
      if (n > 1) waiting.forEach((page) => wait(page, "No connection to Home Assistant. Trying again…"));
      await pause(Math.min(500 * 2 ** n, 8000));
    }
  }
  waiting.forEach((page) => { page.shadowRoot.replaceChildren(); if (page._hass) page.hass = page._hass; });
  waiting.clear();
})();

const STYLE = `
:host { --card: var(--k-glass); --solid: var(--k-card); --ink: var(--k-ink); --muted: var(--k-muted); --faint: var(--k-line);
  --fill: var(--k-fill); --thumb: color-mix(in srgb, var(--k-card) 75%, transparent); --heat: var(--k-heat); --heat2: var(--k-price);
  --ok: var(--k-green); --warn: var(--k-warn); --blue: var(--k-blue); --shadow: none; }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; }
.bar { position: sticky; top: 0; z-index: 5; height: calc(52px + env(safe-area-inset-top));
  padding: env(safe-area-inset-top) 16px 0; display: flex; align-items: center;
  -webkit-backdrop-filter: saturate(180%) blur(20px); backdrop-filter: saturate(180%) blur(20px);
  border-bottom: .5px solid transparent; }
.bar .mini { flex: 1; text-align: center; font-weight: 600; opacity: 0; transition: opacity .2s; }
:host(.scrolled) .bar { border-bottom-color: var(--faint); }
:host(.scrolled) .bar .mini { opacity: 1; }
.menu { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 0; background: transparent;
  color: var(--blue); cursor: pointer; display: none; place-items: center; padding: 0; }
.menu svg { width: 22px; height: 22px; }
:host([narrow]) .menu { display: grid; }
.wrap { max-width: 1100px; margin: 0 auto; padding: 0 20px calc(40px + env(safe-area-inset-bottom));
  display: flex; flex-direction: column; gap: 22px; }
.hero .sub { color: var(--muted); font-size: 15px; margin-top: 2px; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
.stat { background: var(--card); border-radius: var(--k-radius); padding: 14px 16px; box-shadow: var(--shadow);
  -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); display: flex; flex-direction: column; gap: 6px; }
.stat .k { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--muted); }
.stat .k svg { width: 16px; height: 16px; }
.stat .v { font-size: 30px; font-weight: 600; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; line-height: 1; }
.stat .v small { font-size: 17px; color: var(--muted); font-weight: 500; margin-left: 1px; vertical-align: top; position: relative; top: 2px; }
.ic-house { color: var(--heat); } .ic-out { color: var(--blue); } .ic-price { color: var(--ok); }
.section { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; margin: 6px 2px -10px; }
.seg { display: flex; background: var(--fill); border-radius: 10px; padding: 2px; gap: 2px; overflow-x: auto;
  scrollbar-width: none; }
.seg::-webkit-scrollbar { display: none; }
.seg button { flex: 1 0 auto; border: 0; background: transparent; border-radius: 8px; padding: 7px 14px;
  font-size: 14px; font-weight: 500; cursor: pointer; white-space: nowrap; min-height: 44px; line-height: 1.1; }
.seg button small { display: block; font-size: 12px; color: var(--muted); font-weight: 500; font-variant-numeric: tabular-nums; }
.seg button.on { background: var(--thumb); font-weight: 600;
  box-shadow: 0 3px 8px rgba(0,0,0,.12), 0 3px 1px rgba(0,0,0,.04); }
.seg button:disabled { opacity: .4; cursor: default; }
.seg.big { max-width: 560px; }
.seg.big button { padding: 9px 16px; font-size: 15px; }
.rooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
.room { position: relative; background: var(--card); border-radius: var(--k-radius); padding: 18px; box-shadow: var(--shadow);
  -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px);
  display: flex; flex-direction: column; gap: 14px; min-width: 0; overflow: hidden; }
.room.heating::before { content: ""; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(120% 70% at 50% 0%, color-mix(in srgb, var(--heat) 16%, transparent), transparent 70%); }
.room > * { position: relative; }
.room.off .dial, .room.off .temp { opacity: .45; }
.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.name { font-weight: 600; font-size: 19px; letter-spacing: -0.02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.status { font-size: 14px; color: var(--muted); margin-top: 2px; display: flex; align-items: center; gap: 6px; }
.status .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
.status.heating { color: var(--heat); } .status.heating .dot { background: var(--heat);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--heat) 22%, transparent); }
.status.idle .dot { background: var(--ok); }
.power { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 0; cursor: pointer; padding: 0;
  display: grid; place-items: center; background: var(--fill); color: var(--muted); }
.power.on { background: var(--heat); color: #fff; }
.power svg { width: 18px; height: 18px; }
.control { display: grid; grid-template-columns: 52px 1fr 52px; align-items: center; gap: 4px; }
.round { width: 52px; height: 52px; border-radius: 50%; border: 0; background: var(--fill); cursor: pointer;
  display: grid; place-items: center; padding: 0; color: var(--ink); }
.round svg { width: 22px; height: 22px; }
.round:disabled { opacity: .3; cursor: default; }
.dialbox { position: relative; width: 100%; max-width: 210px; aspect-ratio: 1; margin: 0 auto; }
.dial { width: 100%; height: 100%; display: block; }
.dial .track { stroke: var(--fill); }
.dial .knob { fill: var(--solid); stroke: var(--ink); stroke-width: 0; filter: drop-shadow(0 1px 3px rgba(0,0,0,.35)); }
.center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.center .lab { font-size: 13px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
.temp { font-size: 56px; font-weight: 300; letter-spacing: -0.05em; line-height: 1; font-variant-numeric: tabular-nums;
  margin: 4px 0 2px; }
.temp sup { font-size: 24px; font-weight: 400; vertical-align: top; position: relative; top: 6px; margin-left: 1px; }
.center .set { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
.center .set.pending { color: var(--heat); }
.center .hum { font-size: 12px; color: var(--muted); margin-top: 3px; }
.day { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); background: var(--fill); border-radius: 14px; }
.day > div { padding: 9px 12px; text-align: center; }
.day > div + div { box-shadow: inset .5px 0 0 var(--faint); }
.day .k { font-size: 12px; color: var(--muted); font-weight: 500; }
.day .v { font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
.daylbl { font-size: 13px; font-weight: 600; color: var(--muted); margin-bottom: -8px; }
.warn { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; color: var(--warn);
  background: color-mix(in srgb, var(--warn) 14%, transparent); border-radius: 12px; padding: 8px 12px; }
.warn svg { width: 16px; height: 16px; flex: none; }
.chart { display: flex; flex-direction: column; gap: 4px; }
.spark { width: 100%; height: 56px; display: block; overflow: visible; }
.spark .t { fill: none; stroke: var(--heat); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.spark .s { fill: none; stroke: var(--muted); stroke-width: 1.2; stroke-dasharray: 2 4; stroke-linecap: round; }
.spark-k { display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
.empty { background: var(--card); border-radius: 20px; padding: 28px; color: var(--muted); text-align: center; box-shadow: var(--shadow); }
.toast { position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom) + var(--k-nav, 0px)); transform: translateX(-50%);
  background: var(--card); -webkit-backdrop-filter: blur(30px) saturate(180%); backdrop-filter: blur(30px) saturate(180%);
  color: var(--ink); padding: 12px 18px; border-radius: 999px; font-size: 15px; font-weight: 500; max-width: 90vw;
  box-shadow: 0 10px 40px rgba(0,0,0,.2); }
@media (max-width: 420px) { .wrap { padding-left: 16px; padding-right: 16px; } .rooms { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: no-preference) {
  .seg button, .round, .power { transition: background .2s, box-shadow .2s, transform .15s cubic-bezier(.2,.8,.2,1); }
  .round:active, .power:active, .seg button:active { transform: scale(.92); }
  .dial path, .dial circle { transition: d .35s cubic-bezier(.2,.8,.2,1), cx .35s, cy .35s; }
}

.bar, .wrap { position: relative; z-index: 1; }
.bar { position: sticky; background: color-mix(in srgb, var(--k-bg) 40%, transparent); }
/* Koti draws its own bar above this page */
:host([embedded]) .bar { display: none; }
:host([embedded]) .wrap { padding-top: 16px; }
.stat, .room, .empty, .toast {
  background: linear-gradient(160deg, var(--k-glass-hi), transparent 60%), var(--k-glass);
  -webkit-backdrop-filter: blur(24px) saturate(180%); backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid var(--k-edge);
  box-shadow: var(--k-glass-shadow), inset 0 1.5px 1px var(--k-spec), inset 0 -1px 2px rgba(255,255,255,.08); }
.seg { -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); box-shadow: inset 0 1px 1px var(--k-spec); }
.seg button.on { box-shadow: 0 2px 8px rgba(0,0,0,.16), inset 0 1px 1px var(--k-spec); }
.day { box-shadow: inset 0 1px 1px var(--k-spec); }
@media (prefers-reduced-transparency: reduce) {
  .stat, .room, .empty, .toast { background: var(--solid); -webkit-backdrop-filter: none; backdrop-filter: none; }
}
`;

// Small line icons in the style of SF Symbols.
const ICON = {
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  house: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.2 2.8 11a1 1 0 0 0 1.3 1.5L5 11.8V19a2 2 0 0 0 2 2h3.5v-5.5h3V21H17a2 2 0 0 0 2-2v-7.2l.9.7A1 1 0 0 0 21.2 11Z"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 19a5 5 0 0 1-.6-10A6 6 0 0 1 18 8.6 4.5 4.5 0 0 1 17.5 19Z"/></svg>',
  price: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 2 4.6 13.2a.8.8 0 0 0 .6 1.3H11l-1.5 7.5 8.9-11.2a.8.8 0 0 0-.6-1.3H12Z"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 12h12"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>',
  power: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 3v8M7.5 6.2a7 7 0 1 0 9 0"/></svg>',
  window: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18M4 12h16"/></svg>',
};

// A 270° arc, open at the bottom, like the Home app's thermostat.
const ARC_START = 135, ARC_SWEEP = 270;
const polar = (c, r, deg) => {
  const a = (deg * Math.PI) / 180;
  return [c + r * Math.cos(a), c + r * Math.sin(a)];
};
const arc = (c, r, from, to) => {
  if (to - from < 0.5) to = from + 0.5;
  const [x0, y0] = polar(c, r, from), [x1, y1] = polar(c, r, to);
  return `M${x0.toFixed(2)},${y0.toFixed(2)}A${r},${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
};

class ThermoPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    if (!HOME_CSS) { waiting.add(this); wait(this); }
    this._cfg = {};
    this._pending = {};      // entity_id -> target typed in but not yet sent
    this._timers = {};
    this._history = {};      // entity_id -> [[time, current, target], ...]
    this._historyAt = 0;
    this._sig = "";
    this._toast = "";
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
  }

  set panel(p) { this._cfg = (p && p.config) || {}; this._sig = ""; this._render(); }
  set hass(h) {
    this._hass = h;
    if (!HOME_CSS) return;  // set again when the look has loaded
    this._render();
    this._maybeLoadHistory();
  }
  set narrow(n) { this._narrow = !!n; this.toggleAttribute("narrow", this._narrow); }

  connectedCallback() {
    this._tick = setInterval(() => this._maybeLoadHistory(), 60 * 1000);
    this._scroll = () => this._onScroll();
    window.addEventListener("scroll", this._scroll, { capture: true, passive: true });
  }
  disconnectedCallback() {
    clearInterval(this._tick);
    window.removeEventListener("scroll", this._scroll, { capture: true });
  }

  _onScroll() {
    const hero = this.shadowRoot.querySelector(".hero h1");
    const bar = this.shadowRoot.querySelector(".bar");
    if (!hero || !bar) return;
    this.classList.toggle("scrolled", hero.getBoundingClientRect().bottom < bar.getBoundingClientRect().bottom);
  }

  get t() {
    const lang = (this._hass && this._hass.language) || "en";
    return TEXT[lang.split("-")[0]] || TEXT.en;
  }
  get climates() { return Array.isArray(this._cfg.climates) ? this._cfg.climates : []; }

  _state(id) { return this._hass && this._hass.states[id]; }

  // The card shows the thermostat's own name, as set in Home Assistant.
  _roomName(id, st) {
    const name = st && st.attributes.friendly_name ? String(st.attributes.friendly_name).trim() : "";
    return name || id;
  }

  _room(id) {
    const st = this._state(id);
    const a = (st && st.attributes) || {};
    const ok = st && st.state !== "unavailable" && st.state !== "unknown";
    const action = a.hvac_action || (st && st.state === "off" ? "off" : null);
    const modes = Array.isArray(a.hvac_modes) ? a.hvac_modes : [];
    const presets = Array.isArray(a.preset_modes) ? a.preset_modes : [];
    let presetTemps = {};
    try {
      const raw = a.preset_heat_temperatures;
      presetTemps = typeof raw === "string" ? JSON.parse(raw) : (raw || {});
    } catch (_) { presetTemps = {}; }
    return {
      id, st, ok, a, action, modes, presets, presetTemps,
      name: st ? this._roomName(id, st) : id,
      current: num(a.current_temperature),
      target: this._pending[id] ?? num(a.temperature),
      pending: id in this._pending,
      humidity: num(a.current_humidity),
      // Taps move at least half a degree, even where the thermostat takes tenths.
      step: Math.max(num(a.target_temp_step) || 0.5, 0.5),
      min: num(a.min_temp) ?? 5, max: num(a.max_temp) ?? 35,
      windowOpen: a.window_open === true,
      day: this._dailyStats(id),
    };
  }

  _render() {
    if (!this._hass || !HOME_CSS) return;
    this.toggleAttribute("dark", !!(this._hass.themes && this._hass.themes.darkMode));
    const ids = this.climates;
    const watched = [...ids, this._cfg.outdoor, this._cfg.price].filter(Boolean);
    const sig = JSON.stringify([
      watched.map((id) => { const s = this._state(id); return s ? [s.state, s.attributes] : null; }),
      this._pending, this._historyAt, this._toast, this._hass.language,
    ]);
    if (sig === this._sig) return;
    this._sig = sig;

    const t = this.t;
    const rooms = ids.map((id) => this._room(id));
    const live = rooms.filter((r) => r.ok);
    const temps = live.map((r) => r.current).filter((v) => v !== null);
    const avg = temps.length ? temps.reduce((s, v) => s + v, 0) / temps.length : null;
    const heatingCount = live.filter((r) => r.action === "heating").length;
    const outdoor = this._sensor(this._cfg.outdoor);
    const price = this._sensor(this._cfg.price);

    // House presets: the ones every room with presets can do.
    const withPresets = live.filter((r) => r.presets.length);
    let common = withPresets.length ? withPresets[0].presets.slice() : [];
    for (const r of withPresets) common = common.filter((p) => r.presets.includes(p));
    const order = ["eco", "home", "comfort", "boost", "away", "sleep", "none"];
    const rank = (x) => (order.includes(x) ? order.indexOf(x) : order.length);
    common.sort((x, y) => rank(x) - rank(y));

    const sub = live.length ? (heatingCount ? t.heatingRooms(heatingCount, live.length) : t.allIdle) : "";
    this.shadowRoot.innerHTML = `<style>${HOME_CSS}${STYLE}</style>
      <div class="bar">
        <button class="menu" data-act="menu" aria-label="Menu">${ICON.menu}</button>
        <div class="mini">${esc(t.title)}</div>
        <span style="width:44px"></span>
      </div>
      <div class="wrap">
        <div class="hero">
          <h1 class="k-title">${esc(t.title)}</h1>
          <div class="sub">${esc(sub)}</div>
        </div>
        <div class="stats">
          <div class="stat"><div class="k"><span class="ic-house">${ICON.house}</span>${esc(t.house)}</div>
            <div class="v">${fmt(avg)}<small>°</small></div></div>
          ${outdoor ? `<div class="stat"><div class="k"><span class="ic-out">${ICON.out}</span>${esc(t.outside)}</div>
            <div class="v">${esc(outdoor.value)}<small>${esc(outdoor.unit.replace("C", "").trim() || outdoor.unit)}</small></div></div>` : ""}
          ${price ? `<div class="stat"><div class="k"><span class="ic-price">${ICON.price}</span>${esc(t.price)}</div>
            <div class="v">${esc(price.value)}<small> ${esc(price.unit)}</small></div></div>` : ""}
        </div>
        ${common.length > 1 ? `
          <div class="section">${esc(t.houseMode)}</div>
          <div class="seg big">${common.map((p) => {
            const all = withPresets.every((r) => r.a.preset_mode === p);
            return `<button class="${all ? "on" : ""}" data-act="house" data-preset="${esc(p)}">${esc(t.preset[p] || p)}</button>`;
          }).join("")}</div>` : ""}
        ${rooms.length ? `<div class="section">${esc(t.rooms)}</div>
          <div class="rooms">${rooms.map((r, i) => this._roomHtml(r, i)).join("")}</div>`
          : `<div class="empty">${esc(t.noRooms)}</div>`}
      </div>
      ${this._toast ? `<div class="toast" role="status">${esc(this._toast)}</div>` : ""}`;
    this._onScroll();
  }

  _sensor(id) {
    const st = id && this._state(id);
    if (!st || st.state === "unavailable" || st.state === "unknown") return null;
    const v = num(st.state);
    const unit = st.attributes.unit_of_measurement || "";
    return { value: v === null ? st.state : fmt(v, unit.includes("°") ? 1 : 2), unit };
  }

  _roomHtml(r, i) {
    const t = this.t;
    if (!r.ok) {
      return `<div class="room off"><div class="top"><div><div class="name">${esc(r.name)}</div>
        <div class="status"><span class="dot"></span>${esc(t.unavailable)}</div></div></div></div>`;
    }
    const isOff = r.st.state === "off";
    const heating = !isOff && r.action === "heating";
    const cls = isOff ? "off" : heating ? "heating" : "";
    const status = isOff ? ["", t.off] : heating ? ["heating", t.heating] : ["idle", t.idle];
    const canSet = !isOff && r.target !== null;
    const heatMode = r.modes.includes("heat") ? "heat" : r.modes.find((m) => m !== "off");
    const power = r.modes.includes("off") && heatMode
      ? `<button class="power ${isOff ? "" : "on"}" data-act="mode" data-id="${esc(r.id)}"
          data-mode="${isOff ? esc(heatMode) : "off"}" aria-label="${esc(isOff ? t.turnOn : t.turnOff)}"
          title="${esc(isOff ? t.turnOn : t.turnOff)}">${ICON.power}</button>` : "";
    const presets = r.presets.length ? `<div class="seg">${r.presets.map((p) => {
      const temp = num(r.presetTemps[p]);
      return `<button class="${r.a.preset_mode === p ? "on" : ""}" ${isOff ? "disabled" : ""}
        data-act="preset" data-id="${esc(r.id)}" data-preset="${esc(p)}">${esc(t.preset[p] || p)}${
        temp !== null && p !== "none" ? `<small>${fmt(temp)}°</small>` : ""}</button>`;
    }).join("")}</div>` : "";
    return `<div class="room ${cls}">
      <div class="top">
        <div style="min-width:0"><div class="name">${esc(r.name)}</div>
          <div class="status ${status[0]}"><span class="dot"></span>${esc(status[1])}</div></div>
        ${power}
      </div>
      <div class="control">
        ${canSet ? `<button class="round" data-act="down" data-id="${esc(r.id)}" ${r.target <= r.min ? "disabled" : ""}
          aria-label="${esc(r.name)}: −${r.step}°">${ICON.minus}</button>` : "<span></span>"}
        ${this._dialHtml(r, i, heating, canSet)}
        ${canSet ? `<button class="round" data-act="up" data-id="${esc(r.id)}" ${r.target >= r.max ? "disabled" : ""}
          aria-label="${esc(r.name)}: +${r.step}°">${ICON.plus}</button>` : "<span></span>"}
      </div>
      ${r.windowOpen ? `<div class="warn">${ICON.window}${esc(t.windowOpen)}</div>` : ""}
      ${presets}
      ${r.day ? `<div class="daylbl">${esc(t.today)}</div><div class="day">
        <div><div class="k">${esc(t.avg)}</div><div class="v">${fmt(r.day.avg)}°</div></div>
        <div><div class="k">${esc(t.low)}</div><div class="v">${fmt(r.day.low)}°</div></div>
        <div><div class="k">${esc(t.high)}</div><div class="v">${fmt(r.day.high)}°</div></div></div>` : ""}
      ${this._sparkHtml(r.id, i)}
    </div>`;
  }

  // The thermostat dial: the arc fills up to the target, the dot marks the room temperature.
  _dialHtml(r, i, heating, canSet) {
    const t = this.t;
    const lo = Math.max(r.min, 10), hi = Math.min(r.max, 30);
    const pos = (v) => ARC_START + ARC_SWEEP * Math.min(1, Math.max(0, (v - lo) / (hi - lo || 1)));
    const C = 100, R = 84;
    const fill = canSet ? arc(C, R, ARC_START, pos(r.target)) : "";
    const knob = r.current !== null ? polar(C, R, pos(r.current)) : null;
    const g = `g${i}`;
    return `<div class="dialbox">
      <svg class="dial" viewBox="0 0 200 200" aria-hidden="true">
        <defs><linearGradient id="${g}" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stop-color="${heating ? "var(--heat)" : "var(--ok)"}"/>
          <stop offset="1" stop-color="${heating ? "var(--heat2)" : "var(--ok)"}"/></linearGradient></defs>
        <path class="track" d="${arc(C, R, ARC_START, ARC_START + ARC_SWEEP)}" fill="none" stroke-width="14" stroke-linecap="round"/>
        ${fill ? `<path d="${fill}" fill="none" stroke="url(#${g})" stroke-width="14" stroke-linecap="round"
          opacity="${heating ? 1 : 0.55}"/>` : ""}
        ${knob ? `<circle class="knob" cx="${knob[0].toFixed(2)}" cy="${knob[1].toFixed(2)}" r="6.5"/>` : ""}
      </svg>
      <div class="center">
        <div class="lab">${esc(t.now)}</div>
        <div class="temp">${r.current === null ? "–" : `${fmt(r.current)}<sup>°</sup>`}</div>
        ${canSet ? `<div class="set ${r.pending ? "pending" : ""}">${esc(r.pending ? t.saving : "")}${
          r.pending ? " " : "→ "}${fmt(r.target)}°</div>` : ""}
        ${r.humidity !== null ? `<div class="hum">${fmt(r.humidity, 0)} % ${esc(t.humidity)}</div>` : ""}
      </div>
    </div>`;
  }

  // Today's room temperature since local midnight, from the loaded history: the
  // time-weighted average (a reading counts for as long as it stood), the lowest and the
  // highest reading. The reading in force at midnight counts from midnight.
  _dailyStats(id, now = Date.now()) {
    const pts = this._history[id];
    if (!pts || !pts.length) return null;
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    const start = midnight.getTime();
    let sum = 0, span = 0, low = Infinity, high = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const value = pts[i][1];
      const from = Math.max(pts[i][0], start);
      const to = Math.min(i + 1 < pts.length ? pts[i + 1][0] : now, now);
      if (value === null || to <= from) continue;
      sum += value * (to - from);
      span += to - from;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    return span > 0 ? { avg: sum / span, low, high } : null;
  }

  _sparkHtml(id, i) {
    const pts = this._history[id];
    if (!pts || pts.length < 2) return "";
    const W = 300, H = 56, now = Date.now(), from = now - 24 * 3600 * 1000;
    const vals = pts.flatMap((p) => [p[1], p[2]]).filter((v) => v !== null);
    if (!vals.length) return "";
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1) { const mid = (hi + lo) / 2; lo = mid - 0.5; hi = mid + 0.5; }
    const x = (time) => ((Math.max(time, from) - from) / (now - from)) * W;
    const y = (v) => H - 4 - ((v - lo) / (hi - lo)) * (H - 8);
    // Room temperature: a smooth curve through the readings.
    const room = pts.filter((p) => p[1] !== null).map((p) => [x(p[0]), y(p[1])]);
    if (room.length) room.push([W, room[room.length - 1][1]]);
    let line = "";
    room.forEach(([px, py], k) => {
      if (!k) { line = `M${px.toFixed(1)},${py.toFixed(1)}`; return; }
      const [qx, qy] = room[k - 1], mx = ((qx + px) / 2).toFixed(1);
      line += `C${mx},${qy.toFixed(1)} ${mx},${py.toFixed(1)} ${px.toFixed(1)},${py.toFixed(1)}`;
    });
    const area = room.length ? `${line}L${W},${H}L${room[0][0].toFixed(1)},${H}Z` : "";
    // Target: a step line, since it changes in jumps.
    let target = "", last = null;
    for (const p of pts) {
      if (p[2] === null) continue;
      target += last === null ? `M${x(p[0]).toFixed(1)},${y(p[2]).toFixed(1)}`
        : `H${x(p[0]).toFixed(1)}V${y(p[2]).toFixed(1)}`;
      last = p[2];
    }
    if (last !== null) target += `H${W}`;
    const g = `a${i}`;
    return `<div class="chart"><svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="var(--heat)" stop-opacity=".28"/>
        <stop offset="1" stop-color="var(--heat)" stop-opacity="0"/></linearGradient></defs>
      ${area ? `<path d="${area}" fill="url(#${g})"/>` : ""}
      <path class="s" d="${target}" vector-effect="non-scaling-stroke"/>
      <path class="t" d="${line}" vector-effect="non-scaling-stroke"/></svg>
      <div class="spark-k"><span>${esc(this.t.last24)}</span><span>${fmt(lo)}° – ${fmt(hi)}°</span></div></div>`;
  }

  async _maybeLoadHistory() {
    if (!this._hass || this._loading || !this.climates.length) return;
    if (Date.now() - this._historyAt < HISTORY_EVERY_MS) return;
    this._loading = true;
    try {
      const start = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const ids = this.climates.join(",");
      const data = await this._hass.callApi("GET",
        `history/period/${encodeURIComponent(start)}?filter_entity_id=${encodeURIComponent(ids)}`);
      const out = {};
      for (const series of data || []) {
        if (!series.length) continue;
        out[series[0].entity_id] = series.map((s) => [
          Date.parse(s.last_updated || s.last_changed),
          num(s.attributes && s.attributes.current_temperature),
          s.state === "off" ? null : num(s.attributes && s.attributes.temperature),
        ]);
      }
      this._history = out;
    } catch (_) {
      // History is a nice-to-have; the controls work without it.
    } finally {
      this._historyAt = Date.now();
      this._loading = false;
      this._render();
    }
  }

  _onClick(e) {
    const b = e.target.closest("button[data-act]");
    if (!b || b.disabled) return;
    const { act, id } = b.dataset;
    if (act === "menu") {
      this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
    } else if (act === "up" || act === "down") {
      this._nudge(id, act === "up" ? 1 : -1);
    } else if (act === "preset") {
      this._call("climate", "set_preset_mode", { entity_id: id, preset_mode: b.dataset.preset });
    } else if (act === "house") {
      const targets = this.climates.filter((c) => {
        const st = this._state(c);
        return st && st.state !== "off" && (st.attributes.preset_modes || []).includes(b.dataset.preset);
      });
      if (targets.length) this._call("climate", "set_preset_mode", { entity_id: targets, preset_mode: b.dataset.preset });
    } else if (act === "mode") {
      this._call("climate", "set_hvac_mode", { entity_id: id, hvac_mode: b.dataset.mode });
    }
  }

  _nudge(id, dir) {
    if (!this.climates.includes(id)) return;
    const r = this._room(id);
    if (r.target === null) return;
    const next = Math.min(r.max, Math.max(r.min, Math.round((r.target + dir * r.step) / r.step) * r.step));
    this._pending = { ...this._pending, [id]: Number(next.toFixed(2)) };
    this._render();
    clearTimeout(this._timers[id]);
    // Wait until the taps stop, then send one change.
    this._timers[id] = setTimeout(async () => {
      const value = this._pending[id];
      await this._call("climate", "set_temperature", { entity_id: id, temperature: value });
      const { [id]: _, ...rest } = this._pending;
      this._pending = rest;
      this._render();
    }, SEND_AFTER_MS);
  }

  async _call(domain, service, data) {
    const ids = [].concat(data.entity_id);
    if (domain !== "climate" || !ids.every((i) => this.climates.includes(i))) return;
    try {
      await this._hass.callService(domain, service, data);
    } catch (err) {
      this._toast = this.t.failed + ((err && err.message) || err);
      this._render();
      setTimeout(() => { this._toast = ""; this._render(); }, 5000);
    }
  }
}

if (!customElements.get("thermo-panel")) customElements.define("thermo-panel", ThermoPanel);
