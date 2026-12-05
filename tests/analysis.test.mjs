// Analysis card tests: `node --test tests/*.mjs` – no npm dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../dist/waermequelle-dashboard-card.js", import.meta.url), "utf8");

class FakeEl {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase(); this.className = ""; this._text = ""; this.attributes = {};
    this.children = []; this.listeners = {};
    const props = {};
    this.style = { setProperty: (k, v) => (props[k] = v), _props: props };
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  set innerHTML(v) { this.children = []; this._text = ""; }
  setAttribute(k, v) { this.attributes[k] = String(v); if (k === "class") this.className = String(v); }
  getAttribute(k) { return this.attributes[k]; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  click() { (this.listeners.click || []).forEach((fn) => fn({})); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  matches(sel) {
    if (sel.startsWith(".")) return sel.slice(1).split(".").every((c) => this.className.split(" ").includes(c));
    return this.tagName === sel.toUpperCase();
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => n.children.forEach((c) => { if (c.matches(sel)) out.push(c); walk(c); });
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function loadCard(now) {
  const registry = new Map();
  class HTMLElement {
    constructor() { this.dispatched = []; this.children = []; }
    attachShadow() { this.shadowRoot = new FakeEl("#shadow"); return this.shadowRoot; }
    dispatchEvent(ev) { this.dispatched.push(ev); return true; }
    appendChild(c) { this.children.push(c); return c; }
  }
  const FixedDate = class extends Date {
    constructor(...a) { if (a.length) super(...a); else super(now); }
    static now() { return now; }
  };
  const ctx = {
    console: { info() {}, error(...a) { ctx.__errors.push(a); }, warn() {} }, __errors: [],
    HTMLElement,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    customElements: { get: (t) => registry.get(t), define: (t, c) => registry.set(t, c), whenDefined: () => new Promise(() => {}) },
    document: { createElement: (t) => { const C = registry.get(t); return C ? new C() : new FakeEl(t); }, createElementNS: (ns, t) => new FakeEl(t) },
    setInterval: () => 1, clearInterval: () => {},
    Intl, Date: FixedDate, Math, JSON, Number, String, Object, Array, Promise, Error, RegExp, Set, parseFloat, isFinite,
    module: { exports: {} },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  return ctx;
}

const NOW = new Date(2026, 11, 4, 18, 30).getTime();
const KEYS = ["electric_energy", "heat_energy", "electric_energy_dhw", "heat_energy_dhw", "compressor_starts",
  "compressor_runtime", "defrosts", "outdoor_temperature", "flow_temperature"];
const id = (k) => `sensor.wp_${k}`;

function mkHass(callWS, { keys = KEYS, lang = "de" } = {}) {
  const hass = { locale: { language: lang }, language: lang, devices: { hp1: { name: "WP" } }, entities: {}, states: {}, callWS };
  for (const k of keys) hass.entities[id(k)] = { entity_id: id(k), device_id: "hp1", platform: "tuya_heat_pump", translation_key: k };
  return hass;
}

/** 48 hours: outdoor −3…9 °C, COP 3 + 0.1·T, flow 40 − 0.5·T; hot water every 12th hour; 1 start per hour. */
function stats(start = new Date(2026, 11, 3, 0, 0).getTime(), hours = 48) {
  const out = Object.fromEntries(KEYS.map((k) => [id(k), []]));
  for (let i = 0; i < hours; i++) {
    const t = start + i * 3600e3;
    const outdoor = -3 + (i % 13);
    const heat = 4;
    const elec = heat / (3 + 0.1 * outdoor);
    const dhw = i % 12 === 0;
    const row = (k, v) => out[id(k)].push(k.endsWith("temperature") ? { start: t, mean: v } : { start: t, change: v });
    row("electric_energy", elec); row("heat_energy", heat);
    row("electric_energy_dhw", dhw ? elec : 0); row("heat_energy_dhw", dhw ? heat : 0);
    row("compressor_starts", 1); row("compressor_runtime", 0.5); row("defrosts", i % 24 === 0 ? 1 : 0);
    row("outdoor_temperature", outdoor); row("flow_temperature", 40 - 0.5 * outdoor);
  }
  return out;
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const J = (v) => JSON.parse(JSON.stringify(v));

test("period ranges in local time", () => {
  const { periodRange } = loadCard(NOW).module.exports;
  const now = new Date(NOW);
  const r = (k) => { const x = periodRange(k, now); return [x.start.getFullYear(), x.start.getMonth(), x.start.getDate(), x.start.getHours()]; };
  assert.deepEqual(J(r("7d")), [2026, 10, 28, 0]);
  assert.deepEqual(J(r("30d")), [2026, 10, 5, 0]);
  assert.deepEqual(J(r("month")), [2026, 11, 1, 0]);
  assert.deepEqual(J(r("year")), [2026, 0, 1, 0]);
  assert.deepEqual(J(r("season")), [2026, 8, 1, 0]);
  const spring = periodRange("season", new Date(2027, 2, 10));
  assert.deepEqual([spring.start.getFullYear(), spring.start.getMonth()], [2026, 8], "March belongs to the season that started in September");
});

test("least squares fit, refuses too few or too close points", () => {
  const { fitLine } = loadCard(NOW).module.exports;
  const pts = [-3, 0, 3, 6, 9, 12].map((x) => [x, 40 - 0.5 * x]);
  const f = fitLine(pts);
  assert.ok(Math.abs(f.a - 40) < 1e-9 && Math.abs(f.b + 0.5) < 1e-9);
  assert.equal(fitLine(pts.slice(0, 5)), undefined);
  assert.equal(fitLine([1, 1.5, 2, 1, 1.5, 2].map((x) => [x, x])), undefined);
});

test("analysis: totals, hot water split, outdoor groups, curve, cycling", () => {
  const { analyse } = loadCard(NOW).module.exports;
  const roles = Object.fromEntries(KEYS.map((k) => [k, id(k)]));
  const a = analyse(stats(), roles, 2);
  assert.equal(a.hasData, true);
  assert.equal(a.heat, 192);
  assert.ok(Math.abs(a.cop - a.heat / a.elec) < 1e-12);
  assert.equal(a.split, true);
  assert.equal(a.dhwHeat, 16, "hours 0, 12, 24, 36");
  assert.ok(a.dhwShare > 0 && a.dhwShare < 20);
  assert.ok(Math.abs(a.heatingHeat - 176) < 1e-9);
  // groups of 3 K, COP rises with the outdoor temperature
  assert.deepEqual(J(a.bins.map((b) => b.from)), [-3, 0, 3, 6, 9]);
  for (let i = 1; i < a.bins.length; i++) assert.ok(a.bins[i].cop > a.bins[i - 1].cop);
  // heating curve recovered from the hourly means
  assert.ok(Math.abs(a.fit.a - 40) < 1e-9 && Math.abs(a.fit.b + 0.5) < 1e-9);
  assert.equal(a.starts, 48);
  assert.equal(a.cycleMin, 30);
  assert.equal(a.defrosts, 2);
  assert.equal(a.daily.length, 2);
  assert.equal(a.daily[0].starts, 24);
});

test("hot water hours stay out of the heating curve and the outdoor groups", () => {
  const { analyse } = loadCard(NOW).module.exports;
  const roles = Object.fromEntries(KEYS.map((k) => [k, id(k)]));
  const s = stats();
  // hot water hours run with a 50 °C flow and a poor COP
  s[id("flow_temperature")].forEach((row, i) => { if (i % 12 === 0) row.mean = 50; });
  s[id("electric_energy")].forEach((row, i) => { if (i % 12 === 0) { row.change = 2; s[id("electric_energy_dhw")][i].change = 2; } });
  const a = analyse(s, roles, 2);
  assert.ok(Math.abs(a.fit.a - 40) < 1e-9 && Math.abs(a.fit.b + 0.5) < 1e-9, "curve from heating hours only");
  assert.equal(a.curve.length, 44);
  for (let i = 1; i < a.bins.length; i++) assert.ok(a.bins[i].cop > a.bins[i - 1].cop, "groups without hot water");
});

test("large energies without decimals so the tiles fit on a phone", async () => {
  const big = stats();
  for (const row of big[id("heat_energy")]) row.change *= 300;
  const v = await render(async () => big);
  const tiles = v.root.querySelectorAll(".tile-value").map((e) => e.textContent);
  assert.match(tiles[1], /^57\.600 kWh$/);
});

test("analysis without the 0.2.0 sensors and without data", () => {
  const { analyse } = loadCard(NOW).module.exports;
  const roles = { electric_energy: id("electric_energy"), heat_energy: id("heat_energy"), outdoor_temperature: id("outdoor_temperature") };
  const s = stats();
  const a = analyse(s, roles, 2);
  assert.equal(a.split, false);
  assert.equal(a.hasCycles, false);
  assert.equal(a.fit, undefined, "no flow temperature, no curve");
  assert.equal(analyse({}, roles, 2).hasData, false);
});

async function render(callWS, config = {}, opts = {}) {
  const ctx = loadCard(NOW);
  const Card = ctx.customElements.get("waermequelle-analysis-card");
  const card = new Card();
  card.setConfig(config);
  card.hass = mkHass(callWS, opts);
  await flush();
  return { ctx, card, root: card.shadowRoot, text: () => card.shadowRoot.textContent };
}

test("renders totals, split, charts and cycling after fetching the statistics", async () => {
  const calls = [];
  const v = await render(async (msg) => { calls.push(msg); return stats(); });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].type, "recorder/statistics_during_period");
  assert.equal(calls[0].period, "hour");
  assert.deepEqual(J(calls[0].types), ["change", "mean"]);
  assert.equal(calls[0].statistic_ids.length, KEYS.length);
  assert.equal(new Date(calls[0].start_time).getDate(), 1, "month by default");
  const tiles = v.root.querySelectorAll(".tile-value").map((e) => e.textContent);
  assert.equal(tiles[1], "192 kWh");
  const rows = v.root.querySelectorAll(".split-name").map((e) => e.textContent);
  assert.deepEqual(J(rows), ["Heizung", "Warmwasser"]);
  assert.ok(v.root.querySelector(".bins"));
  assert.ok(v.root.querySelector(".scatter"));
  assert.match(v.root.querySelector(".fit").textContent, /≈ 40 °C Vorlauf bei 0 °C außen · 0,5 K mehr je K kälter/);
  const stats_ = v.root.querySelectorAll(".stat-value").map((e) => e.textContent);
  assert.equal(stats_[1], "30 min");
  assert.ok(v.root.querySelector(".daily"));
  assert.equal(v.root.querySelector(".note"), null);
});

test("period chips switch and fetch the new period once", async () => {
  const calls = [];
  const v = await render(async (msg) => { calls.push(msg); return stats(); });
  const chips = v.root.querySelectorAll(".chip");
  assert.deepEqual(J(chips.map((c) => c.textContent)), ["7 Tage", "30 Tage", "Monat", "Jahr", "Heizperiode"]);
  chips[3].click();
  await flush();
  assert.equal(calls.length, 2);
  assert.equal(new Date(calls[1].start_time).getMonth(), 0, "year");
  assert.match(v.root.querySelector(".chip.on").textContent, /Jahr/);
  v.root.querySelectorAll(".chip")[2].click(); // back to the month: cached
  await flush();
  assert.equal(calls.length, 2);
});

test("empty statistics, errors and a missing heat pump are shown as text", async () => {
  let v = await render(async () => ({}));
  assert.match(v.root.querySelector(".hint-empty").textContent, /noch keine Statistik/);
  v = await render(async () => { throw new Error("recorder off"); });
  assert.match(v.root.querySelector(".hint-empty").textContent, /recorder off/);
  v = await render(async () => ({}), {}, { keys: [] });
  assert.match(v.root.querySelector(".hint-empty").textContent, /Keine Wärmepumpe/);
});

test("older integration: note about the missing hot water and cycle data", async () => {
  const v = await render(async () => stats(), {}, { keys: ["electric_energy", "heat_energy", "outdoor_temperature", "flow_temperature"] });
  assert.match(v.root.querySelector(".note").textContent, /0\.2\.0/);
  assert.equal(v.root.querySelectorAll(".split-row").length, 0);
});

test("English and config validation", async () => {
  const v = await render(async () => stats(), { period: "7d" }, { lang: "en" });
  assert.match(v.root.querySelector(".chip.on").textContent, /7 days/);
  assert.match(v.root.querySelector(".fit").textContent, /flow at 0 °C outside/);
  const Card = v.ctx.customElements.get("waermequelle-analysis-card");
  assert.throws(() => new Card().setConfig({ period: "decade" }), /period/);
});

test("editor drops the default period", () => {
  const ctx = loadCard(NOW);
  const Editor = ctx.customElements.get("waermequelle-analysis-card-editor");
  const ed = new Editor();
  ed.setConfig({});
  ed._onFormValue({ period: "month", title: "" });
  assert.deepEqual(J(ed.dispatched[0].detail.config), {});
  ed._onFormValue({ period: "season" });
  assert.deepEqual(J(ed.dispatched[1].detail.config), { period: "season" });
});

test("both cards are registered once", () => {
  const ctx = loadCard(NOW);
  vm.runInContext(SOURCE, ctx);
  assert.equal(ctx.window.customCards.filter((c) => c.type === "waermequelle-analysis-card").length, 1);
  assert.ok(ctx.customElements.get("waermequelle-analysis-card-editor"));
});
