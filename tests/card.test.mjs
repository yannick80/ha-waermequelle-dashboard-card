// Card tests: `node --test tests/*.mjs` – no npm dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../dist/waermequelle-dashboard-card.js", import.meta.url), "utf8");

// ------------------------------------------------------------ minimal DOM stub

class FakeEl {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.className = "";
    this._text = "";
    this.attributes = {};
    this.children = [];
    this.listeners = {};
    const props = {};
    this.style = { setProperty: (k, v) => (props[k] = v), getPropertyValue: (k) => props[k] || "", _props: props };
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

function makeContext(extra = {}) {
  const registry = new Map();
  class HTMLElement {
    constructor() { this.dispatched = []; this.children = []; }
    attachShadow() { this.shadowRoot = new FakeEl("#shadow"); return this.shadowRoot; }
    dispatchEvent(ev) { this.dispatched.push(ev); return true; }
    appendChild(c) { this.children.push(c); return c; }
  }
  const ctx = {
    console: { info() {}, error(...a) { ctx.__errors.push(a); }, warn() {} },
    __errors: [],
    HTMLElement,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    customElements: {
      get: (t) => registry.get(t),
      define: (t, c) => { if (registry.has(t)) throw new Error(`already defined: ${t}`); registry.set(t, c); },
      whenDefined: () => new Promise(() => {}),
    },
    document: {
      createElement: (t) => { const C = registry.get(t); return C ? new C() : new FakeEl(t); },
      createElementNS: (ns, t) => new FakeEl(t),
    },
    setInterval: () => 1,
    clearInterval: () => {},
    Intl, Date, Math, JSON, Number, String, Object, Array, Promise, Error, RegExp, Set, parseFloat, isFinite,
    ...extra,
  };
  ctx.window = ctx;
  return vm.createContext(ctx);
}

function loadCard() {
  const ctx = makeContext({ module: { exports: {} } });
  vm.runInContext(SOURCE, ctx, { filename: "waermequelle-dashboard-card.js" });
  return ctx;
}

// ------------------------------------------------------------ mock hass

const ENTITIES = {
  power_switch: ["switch.warmepumpe", "power"],
  work_mode: ["select.warmepumpe_betriebsart", "work_mode"],
  performance_mode: ["select.warmepumpe_leistungsmodus", "performance_mode"],
  dhw_setpoint: ["number.warmepumpe_sollwert_warmwasser", "dhw_setpoint"],
  heating_setpoint: ["number.warmepumpe_sollwert_heizen", "heating_setpoint"],
  cooling_setpoint: ["number.warmepumpe_sollwert_kuhlen", "cooling_setpoint"],
  fault: ["binary_sensor.warmepumpe_storung", "fault"],
  flow_temperature: ["sensor.warmepumpe_vorlauftemperatur", "flow_temperature", "°C"],
  return_temperature: ["sensor.warmepumpe_rucklauftemperatur", "return_temperature", "°C"],
  outdoor_temperature: ["sensor.warmepumpe_aussentemperatur", "outdoor_temperature", "°C"],
  dhw_temperature: ["sensor.warmepumpe_warmwasserspeicher", "dhw_temperature", "°C"],
  heating_power: ["sensor.warmepumpe_heizleistung", "heating_power", "kW"],
  power_consumption: ["sensor.warmepumpe_stromverbrauch", "power_consumption", "W"],
  cop: ["sensor.warmepumpe_cop", "cop"],
  compressor_frequency: ["sensor.warmepumpe_kompressorfrequenz", "compressor_frequency", "Hz"],
  compressor_current: ["sensor.warmepumpe_kompressor_strom", "compressor_current", "A"],
  water_flow: ["sensor.warmepumpe_wasserdurchfluss", "water_flow", "m³/h"],
  electric_energy_today: ["sensor.warmepumpe_strom_heute", "electric_energy_today", "kWh"],
  heat_energy_today: ["sensor.warmepumpe_warme_heute", "heat_energy_today", "kWh"],
  cop_today: ["sensor.warmepumpe_arbeitszahl_heute", "cop_today"],
  compressor_starts_today: ["sensor.warmepumpe_kompressorstarts_heute", "compressor_starts_today"],
  dhw_runs_today: ["sensor.warmepumpe_warmwasserlaufe_heute", "dhw_runs_today"],
  defrosting: ["binary_sensor.warmepumpe_abtauung", "defrosting"],
};

const HEATING = {
  power_switch: "on", work_mode: "wth_heat", performance_mode: "smart",
  dhw_setpoint: 50, heating_setpoint: 36, cooling_setpoint: 12, fault: "off",
  flow_temperature: 38, return_temperature: 36, outdoor_temperature: 6, dhw_temperature: 48,
  heating_power: 5.0, power_consumption: 1441, cop: 3.4, compressor_frequency: 29, compressor_current: 7,
  water_flow: 1.71, electric_energy_today: 4.2, heat_energy_today: 14.6, cop_today: 3.48, compressor_starts_today: 7, dhw_runs_today: 2,
};
const STANDBY = { ...HEATING, heating_power: 0, power_consumption: 18, cop: 0, compressor_frequency: 0,
  compressor_current: 0, water_flow: 0, flow_temperature: 31, return_temperature: 31 };

function mkHass(values, opts = {}) {
  const hass = {
    locale: { language: opts.lang || "de" }, language: opts.lang || "de",
    config: { unit_system: { temperature: "°C" } },
    areas: {}, devices: { hp1: { id: "hp1", name: "Wärmepumpe" } }, entities: {}, states: {},
  };
  for (const [role, [id, key, unit]] of Object.entries(ENTITIES)) {
    if (!(role in values)) continue;
    hass.entities[id] = { entity_id: id, device_id: "hp1", platform: "tuya_heat_pump", translation_key: key };
    const attributes = unit ? { unit_of_measurement: unit } : {};
    if (role === "fault") attributes.error_codes = opts.codes || [];
    hass.states[id] = { entity_id: id, state: String(values[role]), attributes };
  }
  if (opts.callWS) hass.callWS = opts.callWS;
  return hass;
}

function render(ctx, config, hass) {
  const Card = ctx.customElements.get("waermequelle-dashboard-card");
  const card = new Card();
  card.setConfig(config);
  card.hass = hass;
  return view(card);
}

function view(card) {
  const r = card.shadowRoot;
  const all = (s) => r.querySelectorAll(s);
  const one = (s) => r.querySelector(s);
  const txt = (s) => all(s).map((e) => e.textContent);
  return {
    card, root: r, text: r.textContent,
    badge: one(".badge") && one(".badge").textContent,
    badgeClass: one(".badge") && one(".badge").className,
    tiles: txt(".tile-value"),
    tileSubs: txt(".tile-sub"),
    tilesIdle: !!one(".idle"),
    legend: txt(".legend"),
    split: all(".split-env").map((e) => e.style._props.width),
    rows: txt(".val"),
    rowTitles: txt(".row-title"),
    metaLong: txt(".row-meta.long"),
    marks: all(".mark").map((e) => e.style._props.left),
    today: txt(".today-value"),
    hints: txt(".hint"),
    flows: all("svg").filter((e) => /\bflow\b/.test(e.className)),
    chart: one(".chart"),
    warning: one(".warning") && one(".warning").textContent,
    empty: one(".hint-empty") && one(".hint-empty").textContent,
  };
}

// ------------------------------------------------------------ old WebViews

test("card evaluates as a classic script in one shared context, twice", () => {
  const ctx = makeContext();
  vm.runInContext(SOURCE, ctx);
  vm.runInContext(SOURCE, ctx);
  assert.ok(ctx.customElements.get("waermequelle-dashboard-card"));
  assert.ok(ctx.customElements.get("waermequelle-dashboard-card-editor"));
  assert.equal(ctx.window.customCards.filter((c) => c.type === "waermequelle-dashboard-card").length, 1);
});

test("source uses no syntax newer than ES2019", () => {
  const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const forbidden = [
    [/\?\.(?!\d)/, "optional chaining ?."],
    [/\?\?/, "nullish coalescing ??"],
    [/(\|\||&&)=/, "logical assignment"],
    [/\.at\(/, ".at()"],
    [/\.replaceAll\(/, "replaceAll"],
    [/\.replaceChildren\(/, "replaceChildren"],
    [/this\.#\w|^\s*(static\s+)?#\w+\s*[=(;]/m, "#private class members"],
    [/\(\?<[=!]/, "regex lookbehind"],
  ];
  for (const [re, name] of forbidden) assert.doesNotMatch(code, re, `forbidden syntax: ${name}`);
});

test("whole file is wrapped in its own function scope", () => {
  const code = SOURCE.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, "").trim();
  assert.match(code, /^\(function \(\) \{/);
  assert.match(code, /\}\)\(\);$/);
});

test("every color-mix() has a plain fallback right before it, no gap/inset", () => {
  const lines = SOURCE.split(";").map((s) => s.trim());
  lines.forEach((l, i) => {
    if (!/background:\s*color-mix/.test(l)) return;
    assert.match(lines[i - 1], /background:\s*rgba?\(/, `missing fallback before: ${l}`);
  });
  assert.doesNotMatch(SOURCE, /[\s{;]gap\s*:/);
  assert.doesNotMatch(SOURCE, /[\s{;]inset\s*:/);
});

// ------------------------------------------------------------ discovery

test("finds the integration's entities by platform and translation_key", () => {
  const { discover } = loadCard().module.exports;
  const hass = mkHass({ ...HEATING, defrosting: "off" });
  const { roles, device, deviceName } = discover(hass, {});
  assert.equal(device, "hp1");
  assert.equal(deviceName, "Wärmepumpe");
  for (const [role, [id]] of Object.entries(ENTITIES)) assert.equal(roles[role], id, role);
});

test("ignores other platforms, wrong domains and other devices; config wins", () => {
  const { discover } = loadCard().module.exports;
  const hass = mkHass(HEATING);
  hass.entities["sensor.other_flow"] = { entity_id: "sensor.other_flow", device_id: "x", platform: "other", translation_key: "flow_temperature" };
  hass.entities["sensor.fake_switch"] = { entity_id: "sensor.fake_switch", device_id: "hp1", platform: "tuya_heat_pump", translation_key: "power" };
  delete hass.entities["switch.warmepumpe"];
  let r = discover(hass, {}).roles;
  assert.equal(r.flow_temperature, "sensor.warmepumpe_vorlauftemperatur");
  assert.equal(r.power_switch, undefined, "a sensor must not become the switch");

  r = discover(hass, { entities: { flow_temperature: "sensor.my_flow" } }).roles;
  assert.equal(r.flow_temperature, "sensor.my_flow");

  r = discover(hass, { device: "nope" }).roles;
  assert.equal(r.flow_temperature, undefined);
});

test("several heat pumps: the configured device is used", () => {
  const { discover } = loadCard().module.exports;
  const hass = mkHass(HEATING);
  hass.entities["sensor.b_flow"] = { entity_id: "sensor.b_flow", device_id: "hp2", platform: "tuya_heat_pump", translation_key: "flow_temperature" };
  assert.equal(discover(hass, { device: "hp2" }).roles.flow_temperature, "sensor.b_flow");
});

// ------------------------------------------------------------ model

test("heating: running, share of air heat, status", () => {
  const { model } = loadCard().module.exports;
  const m = model(mkHass(HEATING), {});
  assert.equal(m.running, true);
  assert.equal(m.dhwActive, false);
  assert.equal(m.spaceActive, true);
  assert.ok(Math.abs(m.environment - 3.559) < 1e-9);
  assert.equal(m.envShare, 71);
  assert.deepEqual({ ...m.status, args: { ...m.status.args } }, { kind: "heat", key: "status_heating", args: { f: 29 } });
});

test("hot water run is recognised from the flow temperature", () => {
  const { model } = loadCard().module.exports;
  const m = model(mkHass({ ...HEATING, flow_temperature: 52, return_temperature: 47 }), {});
  assert.equal(m.dhwActive, true);
  assert.equal(m.spaceActive, false);
  assert.equal(m.status.key, "status_dhw");
  // only hot water mode: always hot water
  assert.equal(model(mkHass({ ...HEATING, work_mode: "wth" }), {}).dhwActive, true);
  // heating only: never hot water, even with a high flow
  assert.equal(model(mkHass({ ...HEATING, work_mode: "heat", flow_temperature: 55 }), {}).dhwActive, false);
});

test("the integration's hot water sensor wins over the card's own estimate", () => {
  const { model } = loadCard().module.exports;
  const hass = mkHass({ ...HEATING, flow_temperature: 52 });
  hass.entities["binary_sensor.warmepumpe_warmwasserbereitung"] = { entity_id: "binary_sensor.warmepumpe_warmwasserbereitung",
    device_id: "hp1", platform: "tuya_heat_pump", translation_key: "dhw_run" };
  hass.states["binary_sensor.warmepumpe_warmwasserbereitung"] = { state: "off", attributes: {} };
  assert.equal(model(hass, {}).dhwActive, false, "estimate would say hot water");
  hass.states["binary_sensor.warmepumpe_warmwasserbereitung"].state = "on";
  hass.states["sensor.warmepumpe_vorlauftemperatur"].state = "38";
  assert.equal(model(hass, {}).dhwActive, true);
});

test("standby, off, fault, unavailable, cooling", () => {
  const { model } = loadCard().module.exports;
  let m = model(mkHass(STANDBY), {});
  assert.equal(m.running, false);
  assert.ok(Number.isNaN(m.envShare));
  assert.equal(m.status.key, "status_idle");

  m = model(mkHass({ ...HEATING, power_switch: "off" }), {});
  assert.equal(m.running, false);
  assert.equal(m.status.key, "status_off");

  m = model(mkHass({ ...HEATING, fault: "on" }, { codes: ["Er03", "Er80"] }), {});
  assert.equal(m.status.kind, "bad");
  assert.equal(m.status.args.c, "Er03, Er80");

  const offline = Object.fromEntries(Object.keys(HEATING).map((k) => [k, "unavailable"]));
  m = model(mkHass(offline), {});
  assert.equal(m.available, false);
  assert.equal(m.status.key, "status_unavailable");

  m = model(mkHass({ ...HEATING, work_mode: "cool", flow_temperature: 14 }), {});
  assert.equal(m.cooling, true);
  assert.equal(m.status.kind, "cold");
});

test("without a frequency sensor the power decides whether it runs", () => {
  const { model } = loadCard().module.exports;
  const values = { ...HEATING };
  delete values.compressor_frequency;
  assert.equal(model(mkHass(values), {}).running, true);
  assert.equal(model(mkHass({ ...values, power_consumption: 40 }), {}).running, false);
});

test("COP today from the integration, else heat ÷ electricity from 0.1 kWh on", () => {
  const { model } = loadCard().module.exports;
  assert.equal(model(mkHass(HEATING), {}).copToday, 3.48);
  const values = { ...HEATING };
  delete values.cop_today;
  assert.ok(Math.abs(model(mkHass(values), {}).copToday - 14.6 / 4.2) < 1e-9);
  assert.ok(Number.isNaN(model(mkHass({ ...values, electric_energy_today: 0.05 }), {}).copToday));
});

test("temperature bar scale is clamped", () => {
  const { scalePct } = loadCard().module.exports;
  assert.equal(scalePct(40), 50);
  assert.equal(scalePct(-5), 0);
  assert.equal(scalePct(90), 100);
  assert.equal(scalePct(NaN), 0);
});

// ------------------------------------------------------------ chart

test("chart points: value before midnight carried over, current value appended", () => {
  const { chartPoints } = loadCard().module.exports;
  const day = Date.UTC(2026, 11, 4) ;
  const s = (h) => (day + h * 3600e3) / 1000;
  const pts = chartPoints([{ s: "4.6", lu: s(-1) }, { s: "0", lu: s(2) }, { s: "unavailable", lu: s(3) }, { s: "5.1", lu: s(4) }],
    day, day + 5 * 3600e3, 5.0);
  assert.equal(JSON.stringify(pts.map((p) => [(p[0] - day) / 3600e3, p[1]])), JSON.stringify([[0, 4.6], [2, 0], [3, 0], [4, 5.1], [5, 5]]));
  assert.equal(chartPoints([], day, day + 1000, NaN).length, 0);
});

test("chart path is a step line scaled to at least 6 kW", () => {
  const { chartPath } = loadCard().module.exports;
  const day = 0;
  const p = chartPath([[0, 3], [12 * 3600e3, 0], [18 * 3600e3, 9]], day, 240, 52);
  assert.equal(p.max, 9);
  assert.match(p.line, /^M0\.0 /);
  assert.match(p.line, / H120\.0 V50\.0 H180\.0 V/);
  assert.match(p.area, / Z$/);
  assert.equal(chartPath([[0, 2]], day, 240, 52).max, 6);
  assert.equal(chartPath([], day, 240, 52).line, "");
});

// ------------------------------------------------------------ rendering

test("renders the heating state like the draft", () => {
  const v = render(loadCard(), {}, mkHass(HEATING));
  assert.equal(v.badge, "Heizen · 29 Hz");
  assert.match(v.badgeClass, /\bheat\b/);
  assert.deepEqual(v.tiles, ["5,0 kW", "1.441 W", "3,4"]);
  assert.deepEqual(v.tileSubs, ["1,71 m³/h", "7 A · 29 Hz", "aus 3,6 kW Umwelt"]);
  assert.deepEqual(v.split, ["71%"]);
  assert.deepEqual(v.legend, ["Umwelt 71 %Strom 29 %"]);
  assert.deepEqual(v.rowTitles, ["Vorlauf", "Warmwasser"]);
  assert.deepEqual(v.rows, ["38 °C", "48 °C"]);
  assert.deepEqual(v.metaLong, ["Rücklauf 36 °C · Spreizung 2 K", "Soll 50 °C"]);
  assert.deepEqual(v.marks, ["40%", "75%"]);
  assert.deepEqual(v.today, ["4,2 kWh", "14,6 kWh", "3,48", "7 (2)"]);
  assert.deepEqual(v.hints, ["Warmwasser + Heizen · Smart · Heizen 36 °C", "Keine Störung"]);
  assert.equal(v.flows.length, 2);
  assert.ok(v.flows.every((f) => /\brunning\b/.test(f.className)));
  assert.match(v.flows[0].textContent, /Umwelt 3,6 kW/);
  assert.match(v.flows[0].textContent, /38° → 36°/);
  assert.match(v.flows[0].textContent, /Vor-\/Rücklauf/);
  assert.doesNotMatch(v.flows[0].textContent, /%/, "no load without max_frequency");
  assert.ok(v.chart);
});

const flowTexts = (f) => f.children.filter((c) => c.tagName === "TEXT").map((c) => c.textContent);
const unitRect = (f) => f.children.filter((c) => c.tagName === "RECT")[0];

// measured 2026-12-08 07:13: the device reports |flow − return| × water flow as heat
const DEFROST = { ...HEATING, defrosting: "on", flow_temperature: 27, return_temperature: 36, heating_power: 17.6,
  power_consumption: 3195, compressor_frequency: 66, cop: "unknown" };
const pipes = (f) => f.children.filter((c) => c.tagName === "PATH").map((c) => [c.className, c.attributes.stroke]);

test("defrost: heat is taken from the water, nothing comes from the air", () => {
  const v = render(loadCard(), {}, mkHass(DEFROST));
  assert.equal(v.badge, "Taut ab · 66 Hz");
  assert.match(v.badgeClass, /\bcold\b/);
  assert.deepEqual(v.tiles, ["-17,6 kW", "3.195 W", "–"]);
  assert.deepEqual(v.tileSubs, ["aus dem Wasser", "7 A · 66 Hz", "taut ab"]);
  assert.deepEqual(v.split, [], "no shares of air and electricity");
  // label, bar and legend stay (empty): otherwise the dashboard jumps at every defrost
  const blocks = (x) => x.root.querySelector("ha-card").children.map((c) => c.className.split(" ")[0]);
  assert.deepEqual(blocks(v), blocks(render(loadCard(), {}, mkHass(HEATING))));
  assert.match(v.text, /Abtauung: Wärme kommt aus dem Wasser/);
  for (const f of v.flows) {
    assert.ok(flowTexts(f).includes("-17,6 kW"));
    assert.doesNotMatch(f.textContent, /Umwelt/);
    const [env, , heating, dhw] = pipes(f);
    assert.equal(env[1], "rgba(127,127,127,0.5)", "air pipe idle");
    assert.match(heating[0], /\bback\b/, "flows back to the heat pump");
    assert.doesNotMatch(dhw[0], /\bback\b/);
  }
});

test("defrost during a hot water run takes the heat from the tank circuit", () => {
  const hass = mkHass({ ...DEFROST, flow_temperature: 40, return_temperature: 46 });
  hass.entities["binary_sensor.dhw"] = { entity_id: "binary_sensor.dhw", device_id: "hp1", platform: "tuya_heat_pump", translation_key: "dhw_run" };
  hass.states["binary_sensor.dhw"] = { entity_id: "binary_sensor.dhw", state: "on", attributes: {} };
  const v = render(loadCard(), {}, hass);
  assert.equal(v.badge, "Taut ab · 66 Hz");
  const [, , heating, dhw] = pipes(v.flows[0]);
  assert.match(dhw[0], /\bback\b/);
  assert.doesNotMatch(heating[0], /\bback\b/);
});

test("end of a defrost: flow warm again, sensor still on: no heat yet", () => {
  const v = render(loadCard(), {}, mkHass({ ...DEFROST, flow_temperature: 36, return_temperature: 34, heating_power: 3.7 }));
  assert.equal(v.tiles[0], "0,0 kW");
  assert.ok(v.flows.every((f) => pipes(f).every((p) => !/\bback\b/.test(p[0]))));
});

test("flow colder than return without a defrost: no gain from the air; cooling is not a defrost", () => {
  const v = render(loadCard(), {}, mkHass({ ...DEFROST, defrosting: "off" }));
  assert.equal(v.badge, "Heizen · 66 Hz");
  assert.equal(v.tiles[0], "-17,6 kW");
  assert.deepEqual(v.split, []);
  const cool = render(loadCard(), {}, mkHass({ ...HEATING, work_mode: "cool", flow_temperature: 12, return_temperature: 17, defrosting: "off" }));
  assert.equal(cool.tiles[0], "5,0 kW");
  assert.ok(cool.flows.every((f) => pipes(f).every((p) => !/\bback\b/.test(p[0]))));
});

test("the day chart counts a defrost as 0 kW", () => {
  const { chartPoints, defrostTimes } = loadCard().module.exports;
  const day = 1_000_000_000_000;
  const s = (sec) => (day + sec * 1000) / 1000;
  const heat = [{ s: "5", lu: s(0) }, { s: "12", lu: s(1000) }, { s: "17", lu: s(1060) }, { s: "6", lu: s(1200) }, { s: "7", lu: s(1500) }];
  const times = defrostTimes([{ s: "off", lu: s(0) }, { s: "on", lu: s(1030) }, { s: "off", lu: s(1230) }], day + 2000 * 1000);
  // the sensor confirms a defrost after 30 s
  assert.deepEqual(JSON.parse(JSON.stringify(times)), [[day + 1000 * 1000, day + 1230 * 1000]]);
  const pts = chartPoints(heat, day, day + 2000 * 1000, 7, times);
  assert.deepEqual(JSON.parse(JSON.stringify(pts.map((p) => [(p[0] - day) / 1000, p[1]]))),
    [[0, 5], [1000, 0], [1230, 6], [1500, 7], [2000, 7]]);
  // still defrosting
  const open = defrostTimes([{ s: "on", lu: s(1030) }], day + 1100 * 1000);
  assert.equal(chartPoints(heat.slice(0, 3), day, day + 1100 * 1000, 0, open).slice(-1)[0][1], 0);
  assert.equal(defrostTimes(undefined, day).length, 0);
});

test("no peak in the day chart while a defrost is still running", () => {
  const { chartPoints, defrostTimes } = loadCard().module.exports;
  const day = 1_000_000_000_000;
  const s = (sec) => (day + sec * 1000) / 1000;
  const now = day + 1100 * 1000;
  const heat = [{ s: "5", lu: s(0) }, { s: "12", lu: s(1000) }, { s: "16.8", lu: s(1060) }];
  const pts = chartPoints(heat, day, now, 0, defrostTimes([{ s: "on", lu: s(1030) }], now));
  assert.equal(Math.max(...pts.map((p) => p[1])), 5, JSON.stringify(pts));
  // ended since the last fetch: 0 kW until now, then the current value
  const later = now + 120 * 1000;
  const after = chartPoints(heat, day, later, 6, defrostTimes([{ s: "on", lu: s(1030) }], later));
  assert.equal(Math.max(...after.map((p) => p[1])), 6, JSON.stringify(after));
});

test("history fetched just before the defrost was confirmed: the running defrost still counts as 0 kW", () => {
  const { runningDefrost } = loadCard().module.exports;
  const now = Date.parse("2026-12-12T09:00:00Z");
  const state = { state: "on", last_changed: "2026-12-12T08:59:00Z" };
  assert.deepEqual(JSON.parse(JSON.stringify(runningDefrost(state, now))), [[now - 90000, now]]);
  assert.equal(runningDefrost({ ...state, state: "off" }, now).length, 0);
  assert.equal(runningDefrost({ state: "on" }, now).length, 0);
  assert.equal(runningDefrost(undefined, now).length, 0);
});

test("the defrost history is fetched with the heating power", async () => {
  const calls = [];
  render(loadCard(), {}, mkHass({ ...HEATING, defrosting: "off" }, { callWS: async (msg) => { calls.push(msg); return {}; } }));
  assert.deepEqual([...calls[0].entity_ids], ["sensor.warmepumpe_heizleistung", "binary_sensor.warmepumpe_abtauung"]);
});

test("max_frequency: the unit shows the load in a second line below the Hz", () => {
  const v = render(loadCard(), { max_frequency: 90 }, mkHass({ ...HEATING, compressor_frequency: 79 }));
  for (const f of v.flows) {
    const texts = flowTexts(f);
    const hz = texts.indexOf("79 Hz");
    assert.ok(hz >= 0, "Hz stays");
    assert.equal(texts[hz + 1], "88 %");
  }
  const plain = render(loadCard(), {}, mkHass({ ...HEATING, compressor_frequency: 79 }));
  assert.ok(Number(unitRect(v.flows[0]).attributes.height) > Number(unitRect(plain.flows[0]).attributes.height));
  // off: the taller unit stays, without a load
  const off = render(loadCard(), { max_frequency: 90 }, mkHass(STANDBY));
  assert.ok(flowTexts(off.flows[0]).every((s) => !/%/.test(s)));
  assert.equal(unitRect(off.flows[0]).attributes.height, unitRect(v.flows[0]).attributes.height);
});

test("max_frequency must be a positive number", () => {
  const ctx = loadCard();
  const Card = ctx.customElements.get("waermequelle-dashboard-card");
  for (const bad of ["fast", 0, -5]) assert.throws(() => new Card().setConfig({ max_frequency: bad }), /max_frequency/);
  new Card().setConfig({ max_frequency: "95" });
});

test("English label under the heating temperatures", () => {
  const v = render(loadCard(), {}, mkHass(HEATING, { lang: "en" }));
  assert.match(v.flows[0].textContent, /flow\/return/);
});

test("renders standby without split bar and with muted tiles", () => {
  const v = render(loadCard(), {}, mkHass(STANDBY));
  assert.equal(v.badge, "Bereit · Kompressor aus");
  assert.ok(v.tilesIdle);
  assert.deepEqual(v.tiles, ["0 kW", "18 W", "–"]);
  assert.deepEqual(v.tileSubs, ["Pumpe aus", "Standby", "läuft nicht"]);
  assert.deepEqual(v.split, []);
  assert.ok(v.flows.every((f) => !/\brunning\b/.test(f.className)));
  assert.match(v.flows[0].textContent, /aus/);
});

test("fault: red badge and the error codes as hint", () => {
  const v = render(loadCard(), {}, mkHass({ ...HEATING, fault: "on" }, { codes: ["Er03"] }));
  assert.equal(v.badge, "Störung Er03");
  assert.match(v.badgeClass, /\bbad\b/);
  assert.ok(v.hints.includes("Störung: Er03"));
});

test("English, and the hot water state", () => {
  const v = render(loadCard(), {}, mkHass({ ...HEATING, flow_temperature: 52 }, { lang: "en-GB" }));
  assert.equal(v.badge, "Hot water · 29 Hz");
  assert.deepEqual(v.tiles, ["5.0 kW", "1,441 W", "3.4"]);
  assert.ok(v.hints[0].startsWith("Hot water + heating · Smart · heating 36 °C"));
});

test("no heat pump: a hint instead of an empty card", () => {
  const v = render(loadCard(), {}, mkHass({}));
  assert.match(v.empty, /Keine Wärmepumpe gefunden/);
  assert.equal(v.badge, null);
});

test("title from the config, flow and chart can be switched off", () => {
  let called = 0;
  const hass = mkHass(HEATING, { callWS: async () => { called++; return {}; } });
  const v = render(loadCard(), { title: "Keller", show_flow: false, show_chart: false }, hass);
  assert.equal(v.root.querySelector(".title").textContent, "Keller");
  assert.equal(v.flows.length, 0);
  assert.equal(v.chart, null);
  assert.equal(called, 0);
});

test("taps open more-info of the right entity", () => {
  const v = render(loadCard(), {}, mkHass(HEATING));
  const fired = () => v.card.dispatched.map((e) => e.type + ":" + e.detail.entityId);
  v.root.querySelectorAll(".tile")[1].click();
  v.root.querySelector(".row").click();
  v.root.querySelector(".badge").click();
  assert.deepEqual(fired(), [
    "hass-more-info:sensor.warmepumpe_stromverbrauch",
    "hass-more-info:sensor.warmepumpe_vorlauftemperatur",
    "hass-more-info:switch.warmepumpe",
  ]);
});

test("history of the heating power is fetched once from midnight and drawn", async () => {
  const calls = [];
  const hass = mkHass(HEATING, {
    callWS: async (msg) => {
      calls.push(msg);
      return { "sensor.warmepumpe_heizleistung": [{ s: "4.8", lu: Date.now() / 1000 - 3600 }] };
    },
  });
  const ctx = loadCard();
  const v = render(ctx, {}, hass);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].type, "history/history_during_period");
  assert.deepEqual([...calls[0].entity_ids], ["sensor.warmepumpe_heizleistung"]);
  assert.equal(new Date(calls[0].start_time).getHours(), 0);
  v.card.hass = hass; // a second update within 5 minutes does not fetch again
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(calls.length, 1);
  const paths = view(v.card).chart.querySelectorAll("path");
  assert.equal(paths.length, 2);
  assert.match(paths[1].getAttribute("d"), /^M0\.0 /);
});

test("history errors are tolerated", async () => {
  const hass = mkHass(HEATING, { callWS: async () => { throw new Error("no recorder"); } });
  const v = render(loadCard(), {}, hass);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(view(v.card).badge, "Heizen · 29 Hz");
});

test("render errors are shown in the card", () => {
  const ctx = loadCard();
  const hass = mkHass(HEATING);
  Object.defineProperty(hass, "states", { get() { throw new Error("boom"); } });
  const v = render(ctx, {}, hass);
  assert.match(v.warning, /boom/);
  assert.equal(ctx.__errors.length, 1);
});

test("setConfig rejects broken configs", () => {
  const Card = loadCard().customElements.get("waermequelle-dashboard-card");
  const card = new Card();
  assert.throws(() => card.setConfig("x"), /Invalid configuration/);
  assert.throws(() => card.setConfig({ entities: ["sensor.a"] }), /entities/);
  assert.throws(() => card.setConfig({ device: 3 }), /device/);
  card.setConfig(null);
});

// ------------------------------------------------------------ editor

test("editor offers the integration's devices and drops defaults", () => {
  const ctx = loadCard();
  const Editor = ctx.customElements.get("waermequelle-dashboard-card-editor");
  const ed = new Editor();
  ed.setConfig({ title: "WP" });
  const schema = ed._schema();
  assert.deepEqual(JSON.parse(JSON.stringify(schema[0])), { name: "device", selector: { device: { integration: "tuya_heat_pump" } } });
  ed._onFormValue({ title: "", device: "hp1", show_flow: true, show_chart: false });
  const ev = ed.dispatched[0];
  assert.equal(ev.type, "config-changed");
  assert.deepEqual(JSON.parse(JSON.stringify(ev.detail.config)), { device: "hp1", show_chart: false });
  assert.ok(schema.some((s) => s.name === "max_frequency" && s.selector.number), "max frequency in the editor");
  ed._onFormValue({ max_frequency: 95 });
  assert.equal(ed.dispatched[1].detail.config.max_frequency, 95);
});

// ------------------------------------------------------------ flow geometry

// rough text box: 0.58 em per character, cap height 0.75 em above the baseline
function textBox(l, s) {
  const w = s.length * (l.size || 12) * 0.58;
  const x0 = l.anchor === "start" ? l.x : l.anchor === "end" ? l.x - w : l.x - w / 2;
  return { x0, x1: x0 + w, y0: l.y - (l.size || 12) * 0.75, y1: l.y + 2 };
}
const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const circleBox = (cx, cy, r) => ({ x0: cx - r, x1: cx + r, y0: cy - r, y1: cy + r });

// longest texts that appear in the schematic
const SAMPLES = { env: "Umwelt 12,5 kW", elec: "12,50 kW", heat: "-17,6 kW", heat_dhw: "-17,6 kW",
  outdoor_name: "Außen", outdoor_temp: "-15 °C", unit: "120 Hz", heating_name: "Heizung",
  heating_temp: "55° → 50°", heating_sub: "Vor-/Rücklauf", dhw_name: "Warmwasser", dhw_temp: "65 °C",
  unit_load: "100 %" };

for (const [compact, tall] of [[false, false], [true, false], [false, true], [true, true]]) {
  test(`flow layout (${compact ? "phone" : "section"}${tall ? ", with load" : ""}): pipes end at the symbols, texts do not collide`, () => {
    const { flowLayout } = loadCard().module.exports;
    const L = flowLayout(compact, tall);
    assert.equal(!!L.labels.unit_load, tall, "load line only with a maximum frequency");
    if (tall) {
      const short = flowLayout(compact, false);
      assert.ok(L.unit.h > short.unit.h, "the unit grows downwards");
      assert.equal(L.unit.y, short.unit.y);
      assert.ok(L.labels.unit_load.y > L.labels.unit.y && L.labels.unit_load.y < L.unit.y + L.unit.h, "load below Hz, inside the unit");
    }
    // pipes start/end exactly at the edges of what they connect
    assert.equal(L.envPipe.x0, L.outdoor.cx + L.outdoor.r);
    assert.equal(L.envPipe.x1, L.unit.x);
    assert.equal(L.heatingPipe.x1, L.heating.cx - L.heating.r);
    assert.equal(L.heatingPipe.y1, L.heating.cy);
    assert.equal(L.dhwPipe.x1, L.dhw.cx - L.dhw.r);
    assert.equal(L.dhwPipe.y1, L.dhw.cy);
    assert.ok(L.heatingPipe.x1 - (L.unit.x + L.unit.w) >= 30, "outgoing pipes need room");
    // every label inside the box and clear of the symbols, the unit and each other
    const boxes = [];
    for (const [key, l] of Object.entries(L.labels)) {
      const sample = compact && key === "env" ? "12,5 kW" : SAMPLES[key];
      assert.ok(sample, `sample text for ${key}`);
      const b = textBox(l, sample);
      assert.ok(b.x0 >= 0 && b.x1 <= L.W, `${key} inside the width (${b.x0.toFixed(0)}–${b.x1.toFixed(0)} of ${L.W})`);
      const solids = [["unit", { x0: L.unit.x, x1: L.unit.x + L.unit.w, y0: L.unit.y, y1: L.unit.y + L.unit.h }],
        ["heating", circleBox(L.heating.cx, L.heating.cy, L.heating.r)], ["dhw", circleBox(L.dhw.cx, L.dhw.cy, L.dhw.r)],
        ["outdoor", circleBox(L.outdoor.cx, L.outdoor.cy, L.outdoor.r)]];
      for (const [name, s] of solids) {
        if ((key === "unit" || key === "unit_load") && name === "unit") continue; // frequency and load sit inside the unit
        assert.ok(!overlaps(b, s), `${key} overlaps ${name}`);
      }
      for (const [other, ob] of boxes) assert.ok(!overlaps(b, ob), `${key} overlaps ${other}`);
      boxes.push([key, b]);
    }
    // the kW values belong into the schematic in both widths
    for (const key of ["env", "elec", "heat", "heat_dhw"]) assert.ok(L.labels[key], `${key} label`);
    // ... and look alike
    const sizes = new Set(["env", "elec", "heat", "heat_dhw"].map((k) => L.labels[k].size));
    assert.equal(sizes.size, 1, `kW labels in one font size, got ${[...sizes].join(", ")}`);
  });
}

test("updates keep the ha-card and hold its height until the new content has settled", () => {
  const timers = [];
  const ctx = makeContext({ module: { exports: {} }, setTimeout: (fn) => timers.push(fn), clearTimeout: () => {} });
  vm.runInContext(SOURCE, ctx, { filename: "waermequelle-dashboard-card.js" });
  const v = render(ctx, {}, mkHass(HEATING));
  const card = v.root.querySelector("ha-card");
  card.getBoundingClientRect = () => ({ height: 512.5 });
  v.card.hass = mkHass({ ...HEATING, power_consumption: 1987 });
  assert.equal(v.root.querySelector("ha-card"), card, "same ha-card, not a new one");
  assert.equal(v.root.querySelectorAll("style").length, 1);
  assert.match(card.textContent, /1[.,]?987/, "new value rendered");
  assert.equal(card.style.minHeight, "512.5px", "old height held while new icons load");
  timers.forEach((fn) => fn());
  assert.equal(card.style.minHeight, "", "released afterwards");
});

test("icons take their size before Home Assistant has loaded them; both cards share the shell", () => {
  assert.match(SOURCE, /ha-icon \{[^}]*width: var\(--mdc-icon-size, 24px\); height: var\(--mdc-icon-size, 24px\)/);
  assert.equal((SOURCE.match(/return cardShell\(this, /g) || []).length, 2);
  assert.ok(!/root\.innerHTML = ""[\s\S]*root\.innerHTML = ""/.test(SOURCE), "only the shell clears the shadow root");
});

test("compressor starts today as fourth value, only when the integration has the sensor", () => {
  const v = render(loadCard(), {}, mkHass(HEATING));
  const labels = v.root.querySelectorAll(".today-label").map((e) => e.textContent);
  assert.deepEqual(labels, ["Strom", "Wärme", "Arbeitszahl", "Starts (WW)"]);
  const cells = v.root.querySelectorAll(".today-cell");
  cells[3].click();
  assert.equal(v.card.dispatched[v.card.dispatched.length - 1].detail.entityId, "sensor.warmepumpe_kompressorstarts_heute");
  const noRuns = { ...HEATING };
  delete noRuns.dhw_runs_today;
  const older = render(loadCard(), {}, mkHass(noRuns));
  assert.deepEqual(older.today, ["4,2 kWh", "14,6 kWh", "3,48", "7"], "integration before 0.4.0: starts without brackets");
  assert.equal(older.root.querySelectorAll(".today-label")[3].textContent, "Starts");
  const values = { ...HEATING };
  delete values.compressor_starts_today;
  assert.deepEqual(render(loadCard(), {}, mkHass(values)).today, ["4,2 kWh", "14,6 kWh", "3,48"], "older integration: three values");
});
