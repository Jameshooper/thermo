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
    saving: "Saving…",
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
    saving: "Tallennetaan…",
  },
};

const HISTORY_EVERY_MS = 15 * 60 * 1000;
const SEND_AFTER_MS = 900;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (v) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
const fmt = (v, digits = 1) => (v === null ? "–" : v.toFixed(digits).replace(/\.0$/, ""));

const STYLE = `
:host {
  --bg: #f5f2ec; --card: #ffffff; --ink: #1f1d1a; --muted: #77716a; --line: #e7e1d8;
  --heat: #e0623a; --heat-soft: #fbe5dc;
  --ok: #4c9a6a; --chip: #f0ebe3; --warn: #b7791f;
  display: block; min-height: 100vh; background: var(--bg); color: var(--ink);
  font: 15px/1.4 -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}
:host(.dark) {
  --bg: #121110; --card: #1d1b19; --ink: #f1ede7; --muted: #9b948b; --line: #2d2a26;
  --heat-soft: #3a2219; --chip: #2a2723;
}
* { box-sizing: border-box; }
.wrap { max-width: 980px; margin: 0 auto; padding: max(16px, env(safe-area-inset-top)) 16px
  calc(32px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 16px; }
header { display: flex; align-items: flex-start; gap: 12px; }
.menu { flex: none; width: 40px; height: 40px; border-radius: 12px; border: 0; background: var(--chip);
  color: var(--ink); font-size: 18px; cursor: pointer; display: none; }
:host(.narrow) .menu { display: grid; place-items: center; }
h1 { font: 700 30px/1.1 ui-serif, "New York", Georgia, serif; margin: 0; letter-spacing: -0.01em; }
.sub { color: var(--muted); margin-top: 4px; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.stat { background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 12px 14px; }
.stat .k { font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: .06em; }
.stat .v { font-size: 24px; font-weight: 600; font-variant-numeric: tabular-nums; margin-top: 2px; }
.stat .v small { font-size: 14px; color: var(--muted); font-weight: 500; }
.section { font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: .08em;
  margin: 4px 4px -6px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: 999px;
  padding: 9px 16px; font: inherit; font-weight: 500; cursor: pointer; min-height: 40px; }
.chip.small { padding: 6px 12px; min-height: 34px; font-size: 14px; background: var(--chip); border-color: transparent; }
.chip.on { background: var(--ink); color: var(--bg); border-color: var(--ink); }
.chip:disabled { opacity: .45; cursor: default; }
.rooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px; }
.room { background: var(--card); border: 1px solid var(--line); border-radius: 22px; padding: 16px;
  display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.room.heating { border-color: color-mix(in srgb, var(--heat) 45%, var(--line));
  background: linear-gradient(180deg, var(--heat-soft), var(--card) 70%); }
.room.off { opacity: .8; }
.top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.name { font-weight: 600; font-size: 17px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.badge { font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px; background: var(--chip);
  color: var(--muted); white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }
.badge::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.badge.heating { color: var(--heat); background: var(--heat-soft); }
.badge.idle { color: var(--ok); }
.now { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.temp { font-size: 52px; font-weight: 300; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -0.03em; }
.temp sup { font-size: 22px; font-weight: 400; vertical-align: top; margin-left: 2px; }
.hum { color: var(--muted); font-size: 13px; margin-top: 6px; }
.day { display: grid; grid-template-columns: auto repeat(3, minmax(0, 1fr)); gap: 8px; align-items: end;
  border-top: 1px solid var(--line); padding-top: 10px; }
.day .lbl { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; padding-bottom: 2px; }
.day .k { font-size: 11px; color: var(--muted); }
.day .v { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
.stepper { display: flex; align-items: center; gap: 6px; background: var(--chip); border-radius: 999px; padding: 4px; }
.stepper button { width: 44px; height: 44px; border-radius: 50%; border: 0; background: var(--card); color: var(--ink);
  font-size: 24px; line-height: 1; cursor: pointer; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.stepper button:disabled { opacity: .4; cursor: default; }
.set { min-width: 64px; text-align: center; }
.set .k { font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; }
.set .v { font-size: 20px; font-weight: 600; font-variant-numeric: tabular-nums; }
.set .v.pending { color: var(--heat); }
.warn { color: var(--warn); font-size: 13px; font-weight: 500; }
.spark { width: 100%; height: 44px; display: block; }
.spark .t { fill: none; stroke: var(--ink); stroke-width: 1.6; opacity: .75; }
.spark .s { fill: none; stroke: var(--heat); stroke-width: 1.2; stroke-dasharray: 3 3; opacity: .8; }
.spark-k { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); margin-top: -6px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.power { border: 1px solid var(--line); background: transparent; color: var(--muted); border-radius: 999px;
  padding: 6px 12px; font: inherit; font-size: 13px; cursor: pointer; min-height: 34px; }
.empty { background: var(--card); border: 1px dashed var(--line); border-radius: 18px; padding: 24px; color: var(--muted); }
.toast { position: fixed; left: 50%; bottom: calc(20px + env(safe-area-inset-bottom)); transform: translateX(-50%);
  background: var(--ink); color: var(--bg); padding: 10px 16px; border-radius: 14px; font-size: 14px; max-width: 90vw; }
@media (prefers-reduced-motion: no-preference) { .chip, .stepper button, .power { transition: background .15s, transform .1s; }
  .chip:active, .stepper button:active { transform: scale(.96); } }
`;

class ThermoPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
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
  set hass(h) { this._hass = h; this._render(); this._maybeLoadHistory(); }
  set narrow(n) { this._narrow = !!n; this.classList.toggle("narrow", this._narrow); }

  connectedCallback() {
    this._tick = setInterval(() => this._maybeLoadHistory(), 60 * 1000);
  }
  disconnectedCallback() { clearInterval(this._tick); }

  get t() {
    const lang = (this._hass && this._hass.language) || "en";
    return TEXT[lang.split("-")[0]] || TEXT.en;
  }
  get climates() { return Array.isArray(this._cfg.climates) ? this._cfg.climates : []; }

  _state(id) { return this._hass && this._hass.states[id]; }

  _roomName(id, st) {
    const ent = this._hass.entities && this._hass.entities[id];
    const area = ent && ent.area_id && this._hass.areas && this._hass.areas[ent.area_id];
    const own = st && st.attributes.friendly_name ? String(st.attributes.friendly_name).trim() : id;
    // Prefer the area name when it is the only room thermostat in that area.
    if (area) {
      const same = this.climates.filter((c) => {
        const e = this._hass.entities[c];
        return e && e.area_id === ent.area_id;
      });
      if (same.length === 1) return area.name;
    }
    return own;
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
    if (!this._hass) return;
    this.classList.toggle("dark", !!(this._hass.themes && this._hass.themes.darkMode));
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

    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
      <div class="wrap">
        <header>
          <button class="menu" data-act="menu" aria-label="Menu">☰</button>
          <div>
            <h1>${esc(t.title)}</h1>
            <div class="sub">${live.length ? esc(heatingCount ? t.heatingRooms(heatingCount, live.length) : t.allIdle) : ""}</div>
          </div>
        </header>
        <div class="stats">
          <div class="stat"><div class="k">${esc(t.house)}</div><div class="v">${fmt(avg)}<small>°C</small></div></div>
          ${outdoor ? `<div class="stat"><div class="k">${esc(t.outside)}</div><div class="v">${esc(outdoor.value)}<small>${esc(outdoor.unit)}</small></div></div>` : ""}
          ${price ? `<div class="stat"><div class="k">${esc(t.price)}</div><div class="v">${esc(price.value)}<small> ${esc(price.unit)}</small></div></div>` : ""}
        </div>
        ${common.length > 1 ? `
          <div class="section">${esc(t.houseMode)}</div>
          <div class="chips">${common.map((p) => {
            const all = withPresets.every((r) => r.a.preset_mode === p);
            return `<button class="chip ${all ? "on" : ""}" data-act="house" data-preset="${esc(p)}">${esc(t.preset[p] || p)}</button>`;
          }).join("")}</div>` : ""}
        ${rooms.length ? `<div class="rooms">${rooms.map((r) => this._roomHtml(r)).join("")}</div>`
          : `<div class="empty">${esc(t.noRooms)}</div>`}
      </div>
      ${this._toast ? `<div class="toast">${esc(this._toast)}</div>` : ""}`;
  }

  _sensor(id) {
    const st = id && this._state(id);
    if (!st || st.state === "unavailable" || st.state === "unknown") return null;
    const v = num(st.state);
    const unit = st.attributes.unit_of_measurement || "";
    return { value: v === null ? st.state : fmt(v, unit.includes("°") ? 1 : 2), unit };
  }

  _roomHtml(r) {
    const t = this.t;
    if (!r.ok) {
      return `<div class="room off"><div class="top"><div class="name">${esc(r.name)}</div>
        <span class="badge">${esc(t.unavailable)}</span></div></div>`;
    }
    const isOff = r.st.state === "off";
    const cls = isOff ? "off" : r.action === "heating" ? "heating" : "";
    const badge = isOff ? ["", t.off] : r.action === "heating" ? ["heating", t.heating] : ["idle", t.idle];
    const canSet = !isOff && r.target !== null;
    const presetChips = r.presets.length ? `<div class="chips">${r.presets.map((p) => {
      const temp = num(r.presetTemps[p]);
      const label = (t.preset[p] || p) + (temp !== null && p !== "none" ? ` ${fmt(temp)}°` : "");
      return `<button class="chip small ${r.a.preset_mode === p ? "on" : ""}" ${isOff ? "disabled" : ""}
        data-act="preset" data-id="${esc(r.id)}" data-preset="${esc(p)}">${esc(label)}</button>`;
    }).join("")}</div>` : "";
    const heatMode = r.modes.includes("heat") ? "heat" : r.modes.find((m) => m !== "off");
    return `<div class="room ${cls}">
      <div class="top"><div class="name">${esc(r.name)}</div><span class="badge ${badge[0]}">${esc(badge[1])}</span></div>
      <div class="now">
        <div>
          <div class="temp">${r.current === null ? "–" : `${fmt(r.current)}<sup>°</sup>`}</div>
          ${r.humidity !== null ? `<div class="hum">${fmt(r.humidity, 0)} % ${esc(t.humidity)}</div>` : ""}
        </div>
        ${canSet ? `<div class="stepper">
          <button data-act="down" data-id="${esc(r.id)}" ${r.target <= r.min ? "disabled" : ""} aria-label="−">−</button>
          <div class="set"><div class="k">${esc(r.pending ? t.saving : t.target)}</div>
            <div class="v ${r.pending ? "pending" : ""}">${fmt(r.target)}°</div></div>
          <button data-act="up" data-id="${esc(r.id)}" ${r.target >= r.max ? "disabled" : ""} aria-label="+">+</button>
        </div>` : ""}
      </div>
      ${r.day ? `<div class="day"><div class="lbl">${esc(t.today)}</div>
        <div><div class="k">${esc(t.avg)}</div><div class="v">${fmt(r.day.avg)}°</div></div>
        <div><div class="k">${esc(t.low)}</div><div class="v">${fmt(r.day.low)}°</div></div>
        <div><div class="k">${esc(t.high)}</div><div class="v">${fmt(r.day.high)}°</div></div></div>` : ""}
      ${r.windowOpen ? `<div class="warn">${esc(t.windowOpen)}</div>` : ""}
      ${this._sparkHtml(r.id)}
      <div class="row">${presetChips || "<span></span>"}
        ${r.modes.includes("off") && heatMode ? `<button class="power" data-act="mode" data-id="${esc(r.id)}"
          data-mode="${isOff ? esc(heatMode) : "off"}">${esc(isOff ? t.turnOn : t.turnOff)}</button>` : ""}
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

  _sparkHtml(id) {
    const pts = this._history[id];
    if (!pts || pts.length < 2) return "";
    const W = 300, H = 44, now = Date.now(), from = now - 24 * 3600 * 1000;
    const vals = pts.flatMap((p) => [p[1], p[2]]).filter((v) => v !== null);
    if (!vals.length) return "";
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (hi - lo < 1) { const mid = (hi + lo) / 2; lo = mid - 0.5; hi = mid + 0.5; }
    const x = (time) => ((Math.max(time, from) - from) / (now - from)) * W;
    const y = (v) => H - 3 - ((v - lo) / (hi - lo)) * (H - 6);
    const path = (k) => {
      let d = "", last = null;
      for (const p of pts) {
        if (p[k] === null) continue;
        // Step line: hold the last value until the next change.
        d += last === null ? `M${x(p[0]).toFixed(1)},${y(p[k]).toFixed(1)}`
          : `H${x(p[0]).toFixed(1)}V${y(p[k]).toFixed(1)}`;
        last = p[k];
      }
      return last === null ? "" : d + `H${W}`;
    };
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <path class="s" d="${path(2)}"/><path class="t" d="${path(1)}"/></svg>
      <div class="spark-k"><span>${esc(this.t.last24)}</span><span>${fmt(lo)}° – ${fmt(hi)}°</span></div>`;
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
