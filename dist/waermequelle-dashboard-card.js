/**
 * Wärmequelle Dashboard Card – a Home Assistant dashboard card for a heat pump:
 * heat output, power, COP, where the heat comes from, flow/hot water
 * temperatures and today's energy at a glance.
 * https://github.com/yannick80/ha-waermequelle-dashboard-card
 *
 * Plain custom element, no build step and no dependencies. The entities of the
 * "Tuya Heat Pump (local)" integration are found through the entity registry
 * (platform + translation_key), so the card needs no configuration. Every role
 * can be overridden with `entities:` for other heat pumps.
 *
 * Icon paths in FLOW_ICONS: Material Design Icons (Apache License 2.0).
 */

(function () {
"use strict";

const VERSION = "0.5.2";
const PLATFORM = "tuya_heat_pump";

// role -> translation_key of the integration's entity
const ROLES = {
  power_switch: "power",
  work_mode: "work_mode",
  performance_mode: "performance_mode",
  dhw_setpoint: "dhw_setpoint",
  heating_setpoint: "heating_setpoint",
  cooling_setpoint: "cooling_setpoint",
  fault: "fault",
  dhw_run: "dhw_run",
  flow_temperature: "flow_temperature",
  return_temperature: "return_temperature",
  outdoor_temperature: "outdoor_temperature",
  dhw_temperature: "dhw_temperature",
  heating_power: "heating_power",
  power_consumption: "power_consumption",
  cop: "cop",
  compressor_frequency: "compressor_frequency",
  compressor_current: "compressor_current",
  water_flow: "water_flow",
  electric_energy_today: "electric_energy_today",
  heat_energy_today: "heat_energy_today",
  cop_today: "cop_today",
  compressor_starts_today: "compressor_starts_today",
  dhw_runs_today: "dhw_runs_today",
  defrosting: "defrosting",
};
const ROLE_DOMAIN = {
  power_switch: "switch", work_mode: "select", performance_mode: "select",
  dhw_setpoint: "number", heating_setpoint: "number", cooling_setpoint: "number", fault: "binary_sensor",
  dhw_run: "binary_sensor", defrosting: "binary_sensor",
};

const RUNNING_W = 100; // above this electric power the compressor counts as running
const DHW_MARGIN = 4; // K the flow must be above the heating setpoint to count as hot water run
const TEMP_SCALE = [20, 60]; // °C range of the temperature bars
const CHART_MIN_KW = 6;
const DEFROST_CONFIRM_MS = 30000; // the integration reports a defrost once it lasted this long

const FLOW_ICONS = {
  air: "M4,10A1,1 0 0,1 3,9A1,1 0 0,1 4,8H12A2,2 0 0,0 14,6A2,2 0 0,0 12,4C11.45,4 10.95,4.22 10.59,4.59C10.2,5 9.56,5 9.17,4.59C8.78,4.2 8.78,3.56 9.17,3.17C9.9,2.45 10.9,2 12,2A4,4 0 0,1 16,6A4,4 0 0,1 12,10H4M19,12A1,1 0 0,0 20,11A1,1 0 0,0 19,10C18.72,10 18.47,10.11 18.29,10.29C17.9,10.68 17.27,10.68 16.88,10.29C16.5,9.9 16.5,9.27 16.88,8.88C17.42,8.34 18.17,8 19,8A3,3 0 0,1 22,11A3,3 0 0,1 19,14H5A1,1 0 0,1 4,13A1,1 0 0,1 5,12H19M18,18H4A1,1 0 0,1 3,17A1,1 0 0,1 4,16H18A3,3 0 0,1 21,19A3,3 0 0,1 18,22C17.17,22 16.42,21.66 15.88,21.12C15.5,20.73 15.5,20.1 15.88,19.71C16.27,19.32 16.9,19.32 17.29,19.71C17.47,19.89 17.72,20 18,20A1,1 0 0,0 19,19A1,1 0 0,0 18,18Z",
  pump: "M19 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3M12.75 7.08C13.57 7.2 14.32 7.5 14.95 8L12.75 10.19V7.08M11.25 7.08V10.19L9.05 8C9.68 7.5 10.43 7.2 11.25 7.08M8 9.05L10.19 11.25H7.08C7.2 10.43 7.5 9.68 8 9.05M7.08 12.75H10.19L8 14.95C7.5 14.32 7.2 13.57 7.08 12.75M11.25 16.92C10.43 16.8 9.68 16.5 9.05 16L11.25 13.81V16.92M12 13C11.45 13 11 12.55 11 12S11.45 11 12 11 13 11.45 13 12 12.55 13 12 13M12.75 16.92V13.81L14.95 16C14.32 16.5 13.57 16.8 12.75 16.92M16 14.95L13.81 12.75H16.92C16.8 13.57 16.5 14.32 16 14.95M13.81 11.25L16 9.05C16.5 9.69 16.8 10.44 16.92 11.25H13.81Z",
  radiator: "M7.95,3L6.53,5.19L7.95,7.4H7.94L5.95,10.5L4.22,9.6L5.64,7.39L4.22,5.19L6.22,2.09L7.95,3M13.95,2.89L12.53,5.1L13.95,7.3L13.94,7.31L11.95,10.4L10.22,9.5L11.64,7.3L10.22,5.1L12.22,2L13.95,2.89M20,2.89L18.56,5.1L20,7.3V7.31L18,10.4L16.25,9.5L17.67,7.3L16.25,5.1L18.25,2L20,2.89M2,22V14A2,2 0 0,1 4,12H20A2,2 0 0,1 22,14V22H20V20H4V22H2M6,14A1,1 0 0,0 5,15V17A1,1 0 0,0 6,18A1,1 0 0,0 7,17V15A1,1 0 0,0 6,14M10,14A1,1 0 0,0 9,15V17A1,1 0 0,0 10,18A1,1 0 0,0 11,17V15A1,1 0 0,0 10,14M14,14A1,1 0 0,0 13,15V17A1,1 0 0,0 14,18A1,1 0 0,0 15,17V15A1,1 0 0,0 14,14M18,14A1,1 0 0,0 17,15V17A1,1 0 0,0 18,18A1,1 0 0,0 19,17V15A1,1 0 0,0 18,14Z",
  boiler: "M8 2C6.89 2 6 2.89 6 4V16C6 17.11 6.89 18 8 18H9V20H6V22H9C10.11 22 11 21.11 11 20V18H13V20C13 21.11 13.89 22 15 22H18V20H15V18H16C17.11 18 18 17.11 18 16V4C18 2.89 17.11 2 16 2H8M12 4.97A2 2 0 0 1 14 6.97A2 2 0 0 1 12 8.97A2 2 0 0 1 10 6.97A2 2 0 0 1 12 4.97M10 14.5H14V16H10V14.5Z",
};

const STRINGS = {
  de: {
    title: "Wärmepumpe",
    heating_power: "Heizleistung",
    power: "Strom",
    cop: "COP",
    standby: "Standby",
    pump_off: "Pumpe aus",
    not_running: "läuft nicht",
    from_water: "aus dem Wasser",
    defrosting: "taut ab",
    from_env: "aus {v} kW Umwelt",
    outdoor: "Außen",
    environment: "Umwelt",
    heating: "Heizung",
    flow_return: "Vor-/Rücklauf",
    cooling: "Kühlung",
    dhw: "Warmwasser",
    off: "aus",
    heat_source: "Woher die Wärme kommt",
    defrost_source: "Abtauung: Wärme kommt aus dem Wasser",
    env_share: "Umwelt {p} %",
    elec_share: "Strom {p} %",
    supply: "Vorlauf",
    return_long: "Rücklauf {r} · Spreizung {s} K",
    return_short: "zurück {r}",
    target: "Soll {v}",
    today: "Heute",
    chart_label: "Heizleistung seit 0 Uhr",
    electricity: "Strom",
    heat: "Wärme",
    cop_day: "Arbeitszahl",
    starts_day: "Starts",
    starts_dhw_day: "Starts (WW)",
    hours: "Uhr",
    no_fault: "Keine Störung",
    fault: "Störung: {c}",
    status_heating: "Heizen · {f} Hz",
    status_cooling: "Kühlen · {f} Hz",
    status_dhw: "Warmwasser · {f} Hz",
    status_defrost: "Taut ab · {f} Hz",
    status_running: "Läuft · {f} Hz",
    status_idle: "Bereit · Kompressor aus",
    status_off: "Aus",
    status_fault: "Störung {c}",
    status_unavailable: "Nicht erreichbar",
    set_heating: "Heizen {v}",
    set_cooling: "Kühlen {v}",
    set_dhw: "Warmwasser {v}",
    not_found: "Keine Wärmepumpe gefunden. Richte die Integration „Tuya Heat Pump (local)“ ein oder gib die Entitäten unter entities: an.",
    modes: { wth: "Warmwasser", heat: "Heizen", cool: "Kühlen", wth_heat: "Warmwasser + Heizen", wth_cool: "Warmwasser + Kühlen" },
    perf: { smart: "Smart", strong: "Stark", mute: "Leise" },
    editor: {
      device: "Wärmepumpe (leer = automatisch)",
      title: "Titel",
      show_flow: "Energiefluss anzeigen",
      show_chart: "Tagesverlauf anzeigen",
      max_frequency: "Maximale Kompressorfrequenz (für %)",
    },
  },
  en: {
    title: "Heat pump",
    heating_power: "Heating power",
    power: "Power",
    cop: "COP",
    standby: "Standby",
    pump_off: "Pump off",
    not_running: "not running",
    from_water: "from the water",
    defrosting: "defrosting",
    from_env: "{v} kW from the air",
    outdoor: "Outside",
    environment: "Air",
    heating: "Heating",
    flow_return: "flow/return",
    cooling: "Cooling",
    dhw: "Hot water",
    off: "off",
    heat_source: "Where the heat comes from",
    defrost_source: "Defrost: heat comes from the water",
    env_share: "Air {p} %",
    elec_share: "Electricity {p} %",
    supply: "Flow",
    return_long: "Return {r} · spread {s} K",
    return_short: "return {r}",
    target: "target {v}",
    today: "Today",
    chart_label: "Heating power since midnight",
    electricity: "Electricity",
    heat: "Heat",
    cop_day: "COP",
    starts_day: "Starts",
    starts_dhw_day: "Starts (HW)",
    hours: "h",
    no_fault: "No fault",
    fault: "Fault: {c}",
    status_heating: "Heating · {f} Hz",
    status_cooling: "Cooling · {f} Hz",
    status_dhw: "Hot water · {f} Hz",
    status_defrost: "Defrosting · {f} Hz",
    status_running: "Running · {f} Hz",
    status_idle: "Ready · compressor off",
    status_off: "Off",
    status_fault: "Fault {c}",
    status_unavailable: "Not reachable",
    set_heating: "heating {v}",
    set_cooling: "cooling {v}",
    set_dhw: "hot water {v}",
    not_found: "No heat pump found. Set up the \"Tuya Heat Pump (local)\" integration or list the entities under entities:.",
    modes: { wth: "Hot water", heat: "Heating", cool: "Cooling", wth_heat: "Hot water + heating", wth_cool: "Hot water + cooling" },
    perf: { smart: "Smart", strong: "Powerful", mute: "Quiet" },
    editor: {
      device: "Heat pump (empty = automatic)",
      title: "Title",
      show_flow: "Show energy flow",
      show_chart: "Show today's chart",
      max_frequency: "Maximum compressor frequency (for %)",
    },
  },
};

function langOf(hass) {
  const l = (hass && ((hass.locale && hass.locale.language) || hass.language)) || "en";
  return String(l).toLowerCase();
}

function strings(hass) {
  return STRINGS[langOf(hass).split("-")[0]] || STRINGS.en;
}

function fmt(template, values) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (values[k] !== undefined ? values[k] : m));
}

function num(hass, id) {
  const st = id && hass.states && hass.states[id];
  if (!st) return NaN;
  const v = parseFloat(st.state);
  return isFinite(v) ? v : NaN;
}

function stateOf(hass, id) {
  const st = id && hass.states && hass.states[id];
  return st ? st.state : undefined;
}

// ------------------------------------------------------------ discovery

/** Map every role to an entity: config `entities:` first, then the integration's entities. */
function discover(hass, config, roleMap) {
  const map = roleMap || ROLES;
  const roles = {};
  const overrides = (config && config.entities) || {};
  const wanted = config && config.device;
  const registry = (hass && hass.entities) || {};
  let device = wanted;
  if (!device) {
    // first device of the integration (sorted for a stable choice)
    const ids = Object.keys(registry).sort();
    for (const id of ids) {
      const e = registry[id];
      if (e && e.platform === PLATFORM && e.device_id) {
        device = e.device_id;
        break;
      }
    }
  }
  const byKey = {};
  if (device) {
    for (const id of Object.keys(registry).sort()) {
      const e = registry[id];
      if (!e || e.device_id !== device || e.platform !== PLATFORM || !e.translation_key) continue;
      if (byKey[e.translation_key] === undefined) byKey[e.translation_key] = id;
    }
  }
  for (const role of Object.keys(map)) {
    const override = overrides[role];
    if (typeof override === "string" && override) roles[role] = override;
    else if (byKey[map[role]]) {
      const id = byKey[map[role]];
      const domain = ROLE_DOMAIN[role] || "sensor";
      if (id.indexOf(domain + ".") === 0) roles[role] = id;
    }
  }
  const dev = device && hass && hass.devices && hass.devices[device];
  return { device: device, deviceName: dev ? dev.name_by_user || dev.name : undefined, roles: roles };
}

// ------------------------------------------------------------ model

function model(hass, config) {
  const found = discover(hass, config);
  const r = found.roles;
  const v = {};
  for (const role of Object.keys(r)) {
    if (ROLE_DOMAIN[role] === undefined || ROLE_DOMAIN[role] === "number") v[role] = num(hass, r[role]);
  }
  const keyRoles = ["power_consumption", "heating_power", "flow_temperature"];
  const known = keyRoles.filter((k) => r[k]);
  const m = {
    found: known.length > 0,
    deviceName: found.deviceName,
    roles: r,
    values: v,
    unit: unitOf(hass, r.flow_temperature) || "°C",
    available: known.some((k) => isFinite(v[k])),
    on: stateOf(hass, r.power_switch) !== "off",
    workMode: stateOf(hass, r.work_mode),
    perfMode: stateOf(hass, r.performance_mode),
    faultCodes: [],
    fault: false,
  };
  if (r.fault) {
    const st = hass.states[r.fault];
    m.fault = !!st && st.state === "on";
    const codes = st && st.attributes && st.attributes.error_codes;
    m.faultCodes = Array.isArray(codes) ? codes.slice() : [];
  }
  const power = v.power_consumption;
  const freq = v.compressor_frequency;
  m.running = m.on && ((isFinite(freq) && freq > 0) || (!isFinite(freq) && isFinite(power) && power > RUNNING_W));
  const heat = isFinite(v.heating_power) ? v.heating_power : NaN;
  // The device reports |flow − return| × water flow. While the flow is colder than the
  // return (defrost; not when cooling) that heat is taken from the water: negative.
  const coolMode = m.workMode === "cool" || m.workMode === "wth_cool";
  m.defrosting = m.running && !coolMode && stateOf(hass, r.defrosting) === "on";
  m.heatBack = m.running && !coolMode && heat > 0 && v.flow_temperature < v.return_temperature;
  m.heatKw = m.heatBack ? -heat : m.defrosting ? 0 : heat;
  m.gains = m.running && !m.heatBack && !m.defrosting;
  m.environment = m.gains && isFinite(heat) && isFinite(power) ? Math.max(heat - power / 1000, 0) : NaN;
  m.envShare = m.gains && heat > 0 && isFinite(m.environment) ? Math.round((m.environment / heat) * 100) : NaN;

  // What is heated right now? The device does not say; a hot water run needs a
  // flow well above the heating setpoint and at least the tank temperature.
  const mode = m.workMode || "";
  const cooling = mode === "cool" || mode === "wth_cool";
  let dhwActive = false;
  if (m.running && mode.indexOf("wth") === 0) {
    if (mode === "wth") dhwActive = true;
    else if (isFinite(v.flow_temperature) && isFinite(v.dhw_temperature) && isFinite(v.heating_setpoint)) {
      dhwActive = v.flow_temperature >= v.dhw_temperature - 2 && v.flow_temperature > v.heating_setpoint + DHW_MARGIN;
    }
  }
  // integration 0.2.0+ estimates it with the same rule; its state wins
  if (r.dhw_run && hass.states[r.dhw_run]) dhwActive = m.running && hass.states[r.dhw_run].state === "on";
  m.dhwActive = dhwActive;
  m.cooling = m.running && cooling && !dhwActive;
  m.spaceActive = m.running && !dhwActive;

  if (!m.available) m.status = { kind: "warn", key: "status_unavailable" };
  else if (m.fault) m.status = { kind: "bad", key: "status_fault", args: { c: m.faultCodes.join(", ") } };
  else if (!m.on) m.status = { kind: "", key: "status_off" };
  else if (!m.running) m.status = { kind: "", key: "status_idle" };
  else {
    const key = m.defrosting ? "status_defrost" : dhwActive ? "status_dhw" : m.cooling ? "status_cooling" : mode ? "status_heating" : "status_running";
    m.status = { kind: m.cooling || m.defrosting ? "cold" : "heat", key: key, args: { f: isFinite(freq) ? Math.round(freq) : "–" } };
  }
  const elecDay = v.electric_energy_today;
  const heatDay = v.heat_energy_today;
  m.copToday = isFinite(v.cop_today) ? v.cop_today : elecDay >= 0.1 && isFinite(heatDay) ? heatDay / elecDay : NaN;
  return m;
}

function unitOf(hass, id) {
  const st = id && hass.states && hass.states[id];
  return st && st.attributes ? st.attributes.unit_of_measurement : undefined;
}

/** Position (0–100 %) of a temperature on the bar scale. */
function scalePct(value) {
  if (!isFinite(value)) return 0;
  return Math.max(0, Math.min(100, ((value - TEMP_SCALE[0]) / (TEMP_SCALE[1] - TEMP_SCALE[0])) * 100));
}

// ------------------------------------------------------------ flow layout

/**
 * Geometry of the energy flow schematic (viewBox units, height 136). Pipes end
 * exactly at the symbols they connect; the outgoing ones run as an S-curve and
 * enter heating and hot water horizontally at the symbol's centre. On the phone
 * the symbols are smaller and the kW texts move next to the pipe ends.
 */
/** Maximum compressor frequency from the config, or 0 when unset or invalid. */
function maxFrequency(config) {
  const f = parseFloat(config && config.max_frequency);
  return isFinite(f) && f > 0 ? f : 0;
}

function flowLayout(compact, tall) {
  const W = compact ? 306 : 468;
  const outdoor = compact ? { cx: 28, cy: 68, r: 20 } : { cx: 36, cy: 68, r: 26 };
  // tall: the unit grows downwards for a second line (load in % of max_frequency)
  const unit = compact ? { x: 96, y: 38, w: 52, h: tall ? 74 : 60 } : { x: 158, y: 38, w: 94, h: tall ? 74 : 60 };
  const ncx = compact ? 208 : 364;
  const heating = { cx: ncx, cy: 30, r: 22 };
  const dhw = { cx: ncx, cy: 106, r: 22 };
  const ucx = unit.x + unit.w / 2;
  const ur = unit.x + unit.w;
  const nl = ncx - heating.r;
  const mx = nl - 16;
  const tx = ncx + heating.r + (compact ? 4 : 6);
  const bend = 8;
  const out = (y1, cy) => {
    const up = cy < y1 ? -1 : 1;
    return `M ${ur} ${y1} H ${mx - bend} Q ${mx} ${y1} ${mx} ${y1 + up * bend} V ${cy - up * bend} Q ${mx} ${cy} ${mx + bend} ${cy} H ${nl}`;
  };
  const labels = {
    // phone: left of the electricity pipe, so it stays clear of the heating symbol
    elec: compact ? { x: ucx - 8, y: 18, anchor: "end", size: 11 } : { x: ucx + 10, y: 18, anchor: "start", size: 11 },
    outdoor_name: { x: outdoor.cx, y: 112, anchor: "middle", size: 12 },
    outdoor_temp: { x: outdoor.cx, y: 128, anchor: "middle", size: 13 },
    unit: { x: ucx, y: 88, anchor: "middle", size: 12 },
    heating_name: { x: tx, y: 26, anchor: "start", size: 12 },
    heating_temp: { x: tx, y: 42, anchor: "start", size: 13 },
    heating_sub: { x: tx, y: 55, anchor: "start", size: 9 },
    dhw_name: { x: tx, y: 102, anchor: "start", size: 12 },
    dhw_temp: { x: tx, y: 118, anchor: "start", size: 13 },
  };
  if (tall) labels.unit_load = { x: ucx, y: 103, anchor: "middle", size: 11 };
  labels.env = { x: (outdoor.cx + outdoor.r + unit.x) / 2, y: 58, anchor: "middle", size: 11 };
  if (compact) {
    // short pipes: the heat output sits above / below the run into the symbol
    labels.heat = { x: nl - 4, y: 22, anchor: "end", size: 11 };
    labels.heat_dhw = { x: nl - 4, y: 124, anchor: "end", size: 11 };
  } else {
    labels.heat = { x: ur + 6, y: 44, anchor: "start", size: 11 };
    labels.heat_dhw = { x: ur + 6, y: 100, anchor: "start", size: 11 };
  }
  return {
    W: W, H: 136, compact: compact, outdoor: outdoor, unit: unit, heating: heating, dhw: dhw, labels: labels,
    envPipe: { x0: outdoor.cx + outdoor.r, x1: unit.x, d: `M ${outdoor.cx + outdoor.r} ${outdoor.cy} H ${unit.x}` },
    elecPipe: { d: `M ${ucx} 8 V ${unit.y}` },
    heatingPipe: { x1: nl, y1: heating.cy, d: out(50, heating.cy) },
    dhwPipe: { x1: nl, y1: dhw.cy, d: out(86, dhw.cy) },
  };
}

// ------------------------------------------------------------ chart

/** History of the defrost sensor → [[start, end], …] in ms. */
function defrostTimes(history, now) {
  const times = [];
  let start;
  for (const item of history || []) {
    const t = (item.lu !== undefined ? item.lu : item.last_updated) * 1000;
    if (!isFinite(t)) continue;
    const on = (item.s !== undefined ? item.s : item.state) === "on";
    if (on && start === undefined) start = t - DEFROST_CONFIRM_MS;
    else if (!on && start !== undefined) {
      times.push([start, t]);
      start = undefined;
    }
  }
  if (start !== undefined) times.push([start, now]);
  return times;
}

/** The defrost running now, from the sensor's state: the history may be older than it. */
function runningDefrost(state, now) {
  const since = state && state.state === "on" ? new Date(state.last_changed).getTime() : NaN;
  return isFinite(since) ? [[since - DEFROST_CONFIRM_MS, now]] : [];
}

/**
 * Step points with 0 kW during the given times; the last value inside one holds
 * again after it, unless it lasts until now (that value would be a peak).
 */
function withoutDefrosts(points, times, now) {
  let pts = points;
  for (const d of times) {
    const before = pts.filter((p) => p[0] < d[0]);
    const upToEnd = pts.filter((p) => p[0] <= d[1]);
    if (!upToEnd.length) continue;
    const end = d[1] < now ? [[d[1], upToEnd[upToEnd.length - 1][1]]] : [];
    pts = before.concat([[d[0], 0]], end, pts.filter((p) => p[0] > d[1]));
  }
  return pts;
}

/** History (minimal response) → [[ms, kW], …] from midnight to now; defrosts count as 0 kW. */
function chartPoints(history, dayStart, now, current, defrosts) {
  let pts = [];
  let before;
  for (const item of history || []) {
    const t = (item.lu !== undefined ? item.lu : item.last_updated) * 1000;
    const val = parseFloat(item.s !== undefined ? item.s : item.state);
    if (!isFinite(t)) continue;
    const value = isFinite(val) ? val : 0;
    if (t <= dayStart) before = value;
    else pts.push([t, value]);
  }
  if (before !== undefined || pts.length) pts.unshift([dayStart, before !== undefined ? before : 0]);
  pts = withoutDefrosts(pts, (defrosts || []).filter((d) => d[1] > dayStart).map((d) => [Math.max(d[0], dayStart), d[1]]), now);
  if (isFinite(current)) pts.push([now, current]);
  else if (pts.length) pts.push([now, pts[pts.length - 1][1]]);
  return pts;
}

/** Step line (value holds until the next one) as SVG path data in a w × h box. */
function chartPath(points, dayStart, w, h) {
  if (!points.length) return { line: "", area: "", max: CHART_MIN_KW };
  let max = CHART_MIN_KW;
  for (const p of points) if (p[1] > max) max = p[1];
  const day = 24 * 3600 * 1000;
  const x = (t) => Math.max(0, Math.min(w, ((t - dayStart) / day) * w));
  const y = (val) => h - 2 - (Math.max(0, val) / max) * (h - 8);
  let line = "";
  points.forEach((p, i) => {
    if (i === 0) line += `M${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`;
    else line += ` H${x(p[0]).toFixed(1)} V${y(p[1]).toFixed(1)}`;
  });
  const area = `${line} V${h - 2} H${x(points[0][0]).toFixed(1)} Z`;
  return { line: line, area: area, max: max };
}

// ------------------------------------------------------------ DOM helpers

const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function icon(name, cls) {
  const i = el("ha-icon", cls);
  i.setAttribute("icon", name);
  return i;
}

// Every update rebuilds the card's content. Keep the old height until the new content
// has settled: new ha-icons are empty until their icon is loaded, and without the hold
// the card shrinks for a moment and the dashboard below it jumps while scrolled.
function holdHeight(card) {
  const h = card.getBoundingClientRect ? card.getBoundingClientRect().height : 0;
  if (!h) return;
  card.style.minHeight = `${h}px`;
  clearTimeout(card._hpRelease);
  card._hpRelease = setTimeout(() => {
    card.style.minHeight = "";
  }, 1000);
}

// The style and the ha-card stay; only the content inside is replaced.
function cardShell(host, css, vars) {
  const root = host.shadowRoot;
  let card = host._card;
  if (!card || card.parentNode !== root) {
    root.innerHTML = "";
    const style = el("style");
    style.textContent = css;
    root.appendChild(style);
    card = el("ha-card");
    for (const k of Object.keys(vars)) card.style.setProperty(k, vars[k]);
    root.appendChild(card);
    host._card = card;
  } else {
    holdHeight(card);
  }
  card.textContent = "";
  return card;
}

function svg(tag, attrs, text) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const k of Object.keys(attrs || {})) e.setAttribute(k, String(attrs[k]));
  if (text !== undefined) e.textContent = text;
  return e;
}

const STYLE = `
  :host { display: block; }
  ha-card { padding: 14px 16px 12px; overflow: hidden; container-type: inline-size; box-sizing: border-box; }
  ha-icon { display: inline-flex; flex: none; width: var(--mdc-icon-size, 24px); height: var(--mdc-icon-size, 24px); }
  .warning { color: var(--error-color, #db4437); }
  .hint-empty { color: var(--secondary-text-color); font-size: 14px; line-height: 1.5; }
  .head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
  .title { display: flex; align-items: center; font-size: 16px; font-weight: 500; color: var(--primary-text-color); min-width: 0; }
  .title ha-icon { --mdc-icon-size: 20px; color: var(--secondary-text-color); margin-right: 8px; }
  .title span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .badge { font-size: 12px; padding: 3px 10px; border-radius: 10px; white-space: nowrap; margin-left: 8px; cursor: pointer;
    background: rgba(127,127,127,0.15); color: var(--secondary-text-color); }
  .badge.heat { background: rgba(244,81,30,0.15); background: color-mix(in srgb, var(--hp-heat) 15%, transparent); color: var(--hp-heat); }
  .badge.cold { background: rgba(30,136,229,0.15); background: color-mix(in srgb, var(--hp-cold) 15%, transparent); color: var(--hp-cold); }
  .badge.warn { background: rgba(255,152,0,0.18); background: color-mix(in srgb, var(--hp-warn) 18%, transparent); color: var(--hp-warn); }
  .badge.bad { background: rgba(244,67,54,0.15); background: color-mix(in srgb, var(--hp-bad) 15%, transparent); color: var(--hp-bad); }
  .tiles { display: flex; margin: 0 -5px 10px; }
  .tile { flex: 1 1 0; min-width: 0; margin: 0 5px; padding: 9px 11px; border-radius: 10px; cursor: pointer;
    background: rgba(127,127,127,0.08); background: color-mix(in srgb, var(--primary-text-color) 5%, transparent); }
  .tile-label { display: flex; align-items: center; font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; }
  .tile-label ha-icon { --mdc-icon-size: 15px; margin-right: 4px; flex: none; }
  .tile-value { font-size: 19px; font-weight: 500; color: var(--primary-text-color); margin-top: 2px; white-space: nowrap; }
  .tile-unit { font-size: 13px; font-weight: 400; color: var(--secondary-text-color); }
  .tile-sub { font-size: 11px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
  .idle .tile-value { color: var(--secondary-text-color); }
  .flow { display: block; width: 100%; height: auto; margin: 2px 0 8px; overflow: visible; }
  .flow text { font-family: inherit; }
  .flow.compact { display: none; }
  .pipe { fill: none; stroke-width: 3; stroke-linecap: round; }
  .pipe.dots { stroke-dasharray: 1 7; }
  .running .pipe.dots { animation: hp-flow 1.2s linear infinite; }
  .running .pipe.dots.back { animation-direction: reverse; }
  .running .pipe.dots.still { animation: none; }
  @keyframes hp-flow { to { stroke-dashoffset: -8; } }
  @media (prefers-reduced-motion: reduce) { .running .pipe.dots, .running .pipe.dots.back { animation: none; } }
  .label { display: flex; justify-content: space-between; font-size: 12px; color: var(--secondary-text-color); margin: 4px 0 5px; }
  .split { display: flex; height: 10px; border-radius: 5px; overflow: hidden; background: rgba(127,127,127,0.2); }
  .split-env { background: var(--hp-env); }
  .split-elec { background: var(--hp-elec); }
  .legend { display: flex; justify-content: space-between; font-size: 12px; color: var(--secondary-text-color); margin: 4px 0 10px; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 4px; margin-right: 5px; }
  .row { display: flex; align-items: center; padding: 5px 0; cursor: pointer; }
  .row-name { flex: 0 0 38%; min-width: 0; padding-right: 10px; overflow: hidden; }
  .row-title { font-size: 14px; color: var(--primary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .row-meta { font-size: 11px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .row-meta.short { display: none; }
  .bar { position: relative; flex: 1 1 auto; height: 8px; border-radius: 4px; background: rgba(127,127,127,0.2); }
  .fill { height: 8px; border-radius: 4px; }
  .fill.heat { background: var(--hp-heat); }
  .fill.cold { background: var(--hp-cold); }
  .mark { position: absolute; top: -3px; width: 2px; height: 14px; margin-left: -1px; border-radius: 1px; background: var(--primary-text-color); }
  .val { flex: 0 0 74px; text-align: right; font-size: 13px; color: var(--primary-text-color); white-space: nowrap; }
  .today { border-top: 1px solid var(--divider-color, rgba(127,127,127,0.25)); margin-top: 8px; padding-top: 8px; }
  .today-grid { display: flex; margin: 2px 0 6px; }
  .today-cell { flex: 1 1 0; min-width: 0; padding-right: 6px; cursor: pointer; }
  .today-cell.count { flex: 0 0 auto; padding-right: 0; }
  .today-value { font-size: 17px; font-weight: 500; color: var(--primary-text-color); white-space: nowrap; }
  .today-label { font-size: 11px; color: var(--secondary-text-color); }
  .chart { display: block; width: 100%; height: 52px; cursor: pointer; }
  .ticks { display: flex; justify-content: space-between; font-size: 10px; color: var(--secondary-text-color); margin-top: 2px; }
  .hints { border-top: 1px solid var(--divider-color, rgba(127,127,127,0.25)); margin-top: 8px; padding-top: 8px; }
  .hint { display: flex; align-items: flex-start; font-size: 13px; line-height: 1.45; color: var(--secondary-text-color); padding: 2px 0; cursor: pointer; }
  .hint ha-icon { --mdc-icon-size: 16px; margin-right: 8px; flex: none; margin-top: 1px; }
  .hint.ok ha-icon { color: var(--hp-good); }
  .hint.bad { color: var(--hp-bad); }
  @container (max-width: 400px) {
    .today-value { font-size: 15px; }
    .flow.wide { display: none; }
    .flow.compact { display: block; }
    .row-meta.long { display: none; }
    .row-meta.short { display: block; }
  }
`;

// ------------------------------------------------------------ card

class WaermequelleDashboardCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("waermequelle-dashboard-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._signature = "";
    this._history = undefined;
    this._defrosts = undefined;
    this._historyFetched = 0;
  }

  setConfig(config) {
    if (config === null || config === undefined) config = {};
    if (typeof config !== "object" || Array.isArray(config)) throw new Error("Invalid configuration");
    if (config.entities !== undefined && (typeof config.entities !== "object" || Array.isArray(config.entities))) {
      throw new Error("'entities' must be a mapping of role: entity_id");
    }
    if (config.device !== undefined && typeof config.device !== "string") throw new Error("'device' must be a device id");
    if (config.max_frequency !== undefined && !maxFrequency(config)) {
      throw new Error("'max_frequency' must be the compressor's maximum frequency in Hz");
    }
    this._config = Object.assign({}, config);
    this._signature = "";
    this._history = undefined;
    this._defrosts = undefined;
    this._historyFetched = 0;
    if (this._hass) this._safeUpdate();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._config) this._safeUpdate();
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  getLayoutOptions() {
    return { grid_columns: 4, grid_rows: "auto" };
  }

  connectedCallback() {
    this._timer = setInterval(() => {
      if (this._hass && this._config) this._maybeFetchHistory(true);
    }, 5 * 60000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  _safeUpdate() {
    try {
      this._update();
    } catch (e) {
      console.error("waermequelle-dashboard-card: render failed", e);
      this._showMessage(`waermequelle-dashboard-card: ${(e && e.message) || e}`, "warning");
    }
  }

  _update() {
    const m = model(this._hass, this._config);
    this._model = m;
    const r = m.roles;
    const watched = Object.keys(r).map((k) => {
      const st = this._hass.states && this._hass.states[r[k]];
      return st ? [st.state, k === "fault" ? st.attributes && st.attributes.error_codes : 0] : null;
    });
    const sig = JSON.stringify([langOf(this._hass), this._config, watched, this._history ? this._history.length : -1, this._defrosts ? this._defrosts.length : -1, this._historyFetched]);
    if (sig !== this._signature) {
      this._signature = sig;
      this._render(m);
    }
    this._maybeFetchHistory(false);
  }

  _num(value, digits) {
    if (!isFinite(value)) return "–";
    try {
      return new Intl.NumberFormat(langOf(this._hass), {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value);
    } catch (e) {
      return value.toFixed(digits);
    }
  }

  _temp(value, m) {
    return isFinite(value) ? `${this._num(value, 0)} ${m.unit}` : "–";
  }

  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: entityId }, bubbles: true, composed: true }));
  }

  _shell() {
    return cardShell(this, STYLE, {
      "--hp-good": "var(--success-color, #43a047)",
      "--hp-warn": "var(--warning-color, #ffa600)",
      "--hp-bad": "var(--error-color, #db4437)",
      "--hp-heat": "var(--deep-orange-color, #f4511e)",
      "--hp-cold": "var(--blue-color, #1e88e5)",
      "--hp-env": "var(--success-color, #43a047)",
      "--hp-elec": "var(--warning-color, #ffa600)",
    });
  }

  _showMessage(text, cls) {
    this._signature = "";
    const card = this._shell();
    card.appendChild(el("div", cls, text));
  }

  _render(m) {
    const t = strings(this._hass);
    const card = this._shell();
    const r = m.roles;
    const v = m.values;

    const head = card.appendChild(el("div", "head"));
    const title = head.appendChild(el("div", "title"));
    title.appendChild(icon("mdi:heat-pump"));
    title.appendChild(el("span", "", this._config.title || t.title));
    if (!m.found) {
      card.appendChild(el("div", "hint-empty", t.not_found));
      return;
    }
    const badge = head.appendChild(el("span", `badge ${m.status.kind}`, fmt(t[m.status.key], m.status.args || {})));
    badge.addEventListener("click", () => this._moreInfo(r.power_switch || r.fault));

    // tiles
    const tiles = card.appendChild(el("div", m.running ? "tiles" : "tiles idle"));
    tiles.appendChild(this._tile("mdi:fire", t.heating_power,
      m.running ? this._num(m.heatKw, 1) : "0", "kW",
      m.running && !m.gains ? t.from_water : m.running && isFinite(v.water_flow) ? `${this._num(v.water_flow, 2)} m³/h` : m.running ? "" : t.pump_off,
      r.heating_power));
    const amps = isFinite(v.compressor_current) ? `${this._num(v.compressor_current, 0)} A · ` : "";
    tiles.appendChild(this._tile("mdi:lightning-bolt", t.power,
      this._num(v.power_consumption, 0), "W",
      m.running ? `${amps}${this._num(v.compressor_frequency, 0)} Hz` : t.standby,
      r.power_consumption));
    tiles.appendChild(this._tile("mdi:gauge", t.cop,
      m.running && isFinite(v.cop) ? this._num(v.cop, 1) : "–", "",
      m.running && isFinite(m.environment) ? fmt(t.from_env, { v: this._num(m.environment, 1) })
        : m.defrosting ? t.defrosting : m.running ? "" : t.not_running,
      r.cop));

    // energy flow
    if (this._config.show_flow !== false) {
      card.appendChild(this._flow(m, t, false));
      card.appendChild(this._flow(m, t, true));
    }

    // where the heat comes from
    if (m.running && isFinite(m.envShare)) {
      const label = card.appendChild(el("div", "label"));
      label.appendChild(el("span", "", t.heat_source));
      label.appendChild(el("span", "", `${this._num(v.heating_power, 1)} kW`));
      const split = card.appendChild(el("div", "split"));
      split.appendChild(el("div", "split-env")).style.setProperty("width", `${m.envShare}%`);
      split.appendChild(el("div", "split-elec")).style.setProperty("width", `${100 - m.envShare}%`);
      const legend = card.appendChild(el("div", "legend"));
      const a = legend.appendChild(el("span"));
      a.appendChild(el("i", "dot")).style.setProperty("background", "var(--hp-env)");
      a.appendChild(el("span", "", fmt(t.env_share, { p: m.envShare })));
      const b = legend.appendChild(el("span"));
      b.appendChild(el("i", "dot")).style.setProperty("background", "var(--hp-elec)");
      b.appendChild(el("span", "", fmt(t.elec_share, { p: 100 - m.envShare })));
    } else if (m.running && !m.gains) {
      // same height as the split, so the dashboard does not jump at every defrost
      const label = card.appendChild(el("div", "label"));
      label.appendChild(el("span", "", m.defrosting ? t.defrost_source : t.heat_source));
      card.appendChild(el("div", "split"));
      card.appendChild(el("div", "legend")).appendChild(el("span", "", "\u00a0"));
    }

    // temperatures
    if (r.flow_temperature) {
      const spread = v.flow_temperature - v.return_temperature;
      const setpoint = m.workMode === "cool" || m.workMode === "wth_cool" ? v.cooling_setpoint : v.heating_setpoint;
      card.appendChild(this._row(t.supply,
        isFinite(v.return_temperature) ? fmt(t.return_long, { r: this._temp(v.return_temperature, m), s: this._num(spread, 0) }) : "",
        isFinite(v.return_temperature) ? fmt(t.return_short, { r: this._temp(v.return_temperature, m) }) : "",
        v.flow_temperature, setpoint, m.cooling ? "cold" : "heat", m, r.flow_temperature));
    }
    if (r.dhw_temperature) {
      const target = isFinite(v.dhw_setpoint) ? fmt(t.target, { v: this._temp(v.dhw_setpoint, m) }) : "";
      card.appendChild(this._row(t.dhw, target, target, v.dhw_temperature, v.dhw_setpoint, "cold", m, r.dhw_temperature));
    }

    // today
    if (r.electric_energy_today || r.heat_energy_today) {
      const today = card.appendChild(el("div", "today"));
      const label = today.appendChild(el("div", "label"));
      label.appendChild(el("span", "", t.today));
      if (this._config.show_chart !== false && r.heating_power) label.appendChild(el("span", "", t.chart_label));
      const grid = today.appendChild(el("div", "today-grid"));
      grid.appendChild(this._todayCell(`${this._num(v.electric_energy_today, 1)} kWh`, t.electricity, r.electric_energy_today));
      grid.appendChild(this._todayCell(`${this._num(v.heat_energy_today, 1)} kWh`, t.heat, r.heat_energy_today));
      grid.appendChild(this._todayCell(this._num(m.copToday, 2), t.cop_day, r.cop_today));
      // compressor starts: integration 0.2.0+; in brackets the hot water runs: integration 0.4.0+
      if (r.compressor_starts_today) {
        const dhwRuns = r.dhw_runs_today && isFinite(v.dhw_runs_today) ? ` (${this._num(v.dhw_runs_today, 0)})` : "";
        grid.appendChild(this._todayCell(this._num(v.compressor_starts_today, 0) + dhwRuns,
          dhwRuns ? t.starts_dhw_day : t.starts_day, r.compressor_starts_today, "count"));
      }
      if (this._config.show_chart !== false && r.heating_power) today.appendChild(this._chart(m, t));
    }

    // hints (only added when there is something to say)
    const hints = el("div", "hints");
    if (m.workMode) {
      const parts = [t.modes[m.workMode] || m.workMode];
      if (m.perfMode) parts.push(t.perf[m.perfMode] || m.perfMode);
      const mode = m.workMode;
      if (mode === "wth") parts.push(fmt(t.set_dhw, { v: this._temp(v.dhw_setpoint, m) }));
      else if (mode === "cool" || mode === "wth_cool") parts.push(fmt(t.set_cooling, { v: this._temp(v.cooling_setpoint, m) }));
      else parts.push(fmt(t.set_heating, { v: this._temp(v.heating_setpoint, m) }));
      this._hint(hints, "mdi:thermostat", parts.join(" · "), "", r.work_mode);
    }
    if (r.fault) {
      if (m.fault) this._hint(hints, "mdi:alert-circle-outline", fmt(t.fault, { c: m.faultCodes.join(", ") || "?" }), "bad", r.fault);
      else this._hint(hints, "mdi:check-circle-outline", t.no_fault, "ok", r.fault);
    }
    if (hints.children.length) card.appendChild(hints);
  }

  _tile(iconName, label, value, unit, sub, entity) {
    const tile = el("div", "tile");
    const l = tile.appendChild(el("div", "tile-label"));
    l.appendChild(icon(iconName));
    l.appendChild(el("span", "", label));
    const val = tile.appendChild(el("div", "tile-value", value));
    if (unit && value !== "–") {
      val.appendChild(el("span", "", " "));
      val.appendChild(el("span", "tile-unit", unit));
    }
    tile.appendChild(el("div", "tile-sub", sub));
    tile.addEventListener("click", () => this._moreInfo(entity));
    return tile;
  }

  _row(title, metaLong, metaShort, value, mark, color, m, entity) {
    const row = el("div", "row");
    const name = row.appendChild(el("div", "row-name"));
    name.appendChild(el("div", "row-title", title));
    name.appendChild(el("div", "row-meta long", metaLong));
    name.appendChild(el("div", "row-meta short", metaShort));
    const bar = row.appendChild(el("div", "bar"));
    bar.appendChild(el("div", `fill ${color}`)).style.setProperty("width", `${scalePct(value)}%`);
    if (isFinite(mark)) bar.appendChild(el("div", "mark")).style.setProperty("left", `${scalePct(mark)}%`);
    row.appendChild(el("div", "val", this._temp(value, m)));
    row.addEventListener("click", () => this._moreInfo(entity));
    return row;
  }

  _todayCell(value, label, entity, cls) {
    const cell = el("div", cls ? `today-cell ${cls}` : "today-cell");
    cell.appendChild(el("div", "today-value", value));
    cell.appendChild(el("div", "today-label", label));
    cell.addEventListener("click", () => this._moreInfo(entity));
    return cell;
  }

  _hint(box, iconName, text, cls, entity) {
    const row = box.appendChild(el("div", `hint ${cls}`));
    row.appendChild(icon(iconName));
    row.appendChild(el("span", "", text));
    row.addEventListener("click", () => this._moreInfo(entity));
  }

  /** Energy flow: air + electricity → heat pump → heating / hot water. */
  _flow(m, t, compact) {
    const v = m.values;
    const maxHz = maxFrequency(this._config);
    const L = flowLayout(compact, !!maxHz);
    const on = m.running;
    const root = svg("svg", { class: `flow ${compact ? "compact" : "wide"}${on ? " running" : ""}`, viewBox: `0 0 ${L.W} ${L.H}` });
    const muted = "var(--secondary-text-color)";
    const strong = "var(--primary-text-color)";
    const soft = "rgba(127,127,127,0.12)";
    const idle = "rgba(127,127,127,0.5)";
    const circuit = m.cooling ? "var(--hp-cold)" : "var(--hp-heat)";

    const pipe = (d, color, dots) =>
      root.appendChild(svg("path", { class: dots ? `pipe ${dots}` : "pipe", d: d, stroke: color, opacity: on ? 1 : 0.35 }));
    const text = (key, s, color, weight) => {
      const l = L.labels[key];
      if (!l || s === "") return;
      root.appendChild(svg("text", { x: l.x, y: l.y, "text-anchor": l.anchor, "font-size": l.size, "font-weight": weight || 400, fill: color || muted }, s));
    };
    const glyph = (cx, cy, size, path, color) => {
      const g = root.appendChild(svg("svg", { x: cx - size / 2, y: cy - size / 2, width: size, height: size, viewBox: "0 0 24 24" }));
      g.appendChild(svg("path", { d: path, fill: color }));
    };
    const node = (n, path, color, size) => {
      root.appendChild(svg("circle", { cx: n.cx, cy: n.cy, r: n.r, fill: soft }));
      glyph(n.cx, n.cy, size, path, color);
    };

    // defrost: nothing comes from the air, the heat runs from the water back to the unit
    const resting = on && !m.gains;
    const water = (d, active, color) => {
      if (active && m.heatBack) pipe(d, "var(--hp-cold)", "dots back");
      else pipe(d, active && !resting ? color : idle);
    };
    pipe(L.envPipe.d, resting ? idle : "var(--hp-env)", resting ? "dots still" : "dots");
    pipe(L.elecPipe.d, "var(--hp-elec)", "dots");
    water(L.heatingPipe.d, m.spaceActive, circuit);
    water(L.dhwPipe.d, m.dhwActive, "var(--hp-heat)");

    node(L.outdoor, FLOW_ICONS.air, muted, L.outdoor.r);
    root.appendChild(svg("rect", { x: L.unit.x, y: L.unit.y, width: L.unit.w, height: L.unit.h, rx: 12, fill: soft }));
    glyph(L.unit.x + L.unit.w / 2, 60, 26, FLOW_ICONS.pump, resting ? "var(--hp-cold)" : on ? circuit : muted);
    node(L.heating, FLOW_ICONS.radiator, m.spaceActive && !resting ? circuit : muted, 22);
    node(L.dhw, FLOW_ICONS.boiler, m.dhwActive && !resting ? "var(--hp-heat)" : muted, 22);

    text("outdoor_name", t.outdoor);
    text("outdoor_temp", this._temp(v.outdoor_temperature, m), strong, 500);
    if (on && isFinite(m.environment)) {
      text("env", `${L.compact ? "" : t.environment + " "}${this._num(m.environment, 1)} kW`, "var(--hp-env)");
    }
    text("elec", on ? `${this._num(v.power_consumption / 1000, 2)} kW` : `${this._num(v.power_consumption, 0)} W`, on ? "var(--hp-elec)" : muted);
    text("unit", on && isFinite(v.compressor_frequency) ? `${this._num(v.compressor_frequency, 0)} Hz` : on ? "" : t.off);
    if (maxHz && on && isFinite(v.compressor_frequency)) {
      text("unit_load", `${this._num((v.compressor_frequency / maxHz) * 100, 0)} %`, muted);
    }
    if (on && isFinite(m.heatKw) && (m.gains || m.heatBack)) {
      text(m.dhwActive ? "heat_dhw" : "heat", `${this._num(m.heatKw, 1)} kW`,
        m.heatBack ? "var(--hp-cold)" : m.dhwActive ? "var(--hp-heat)" : circuit);
    }
    text("heating_name", m.cooling ? t.cooling : t.heating);
    text("heating_temp", isFinite(v.return_temperature)
      ? `${this._num(v.flow_temperature, 0)}° → ${this._num(v.return_temperature, 0)}°`
      : this._temp(v.flow_temperature, m), strong, 500);
    if (isFinite(v.return_temperature)) text("heating_sub", t.flow_return);
    text("dhw_name", t.dhw);
    text("dhw_temp", this._temp(v.dhw_temperature, m), strong, 500);
    return root;
  }

  _chart(m, t) {
    const wrap = el("div");
    const now = Date.now();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const current = isFinite(m.heatKw) ? Math.max(m.heatKw, 0) : NaN;
    const defrosts = defrostTimes(this._defrosts, now).concat(runningDefrost(this._hass.states[m.roles.defrosting], now));
    const pts = chartPoints(this._history, start.getTime(), now, current, defrosts);
    const p = chartPath(pts, start.getTime(), 468, 52);
    const chart = wrap.appendChild(svg("svg", { class: "chart", viewBox: "0 0 468 52", preserveAspectRatio: "none" }));
    chart.appendChild(svg("line", { x1: 0, y1: 50, x2: 468, y2: 50, stroke: "var(--divider-color, rgba(127,127,127,0.25))", "vector-effect": "non-scaling-stroke" }));
    if (p.line) {
      chart.appendChild(svg("path", { d: p.area, fill: "var(--hp-heat)", "fill-opacity": 0.18, stroke: "none" }));
      chart.appendChild(svg("path", { d: p.line, fill: "none", stroke: "var(--hp-heat)", "stroke-width": 1.6, "vector-effect": "non-scaling-stroke" }));
    }
    chart.addEventListener("click", () => this._moreInfo(m.roles.heating_power));
    const ticks = wrap.appendChild(el("div", "ticks"));
    ["0", "6", "12", "18", `24 ${t.hours}`].forEach((s) => ticks.appendChild(el("span", "", s)));
    return wrap;
  }

  // ---------------------------------------------------------------- history

  async _maybeFetchHistory(force) {
    if (this._config.show_chart === false || this._fetching) return;
    const m = this._model;
    if (!this._hass || typeof this._hass.callWS !== "function" || !m || !m.roles.heating_power) return;
    const now = Date.now();
    if (!force && now - this._historyFetched < 5 * 60000) return;
    const id = m.roles.heating_power;
    const defrostId = m.roles.defrosting;
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    this._fetching = true;
    this._historyFetched = now;
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        entity_ids: defrostId ? [id, defrostId] : [id],
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      });
      this._history = (res && res[id]) || [];
      this._defrosts = (res && defrostId && res[defrostId]) || [];
      this._safeUpdate();
    } catch (e) {
      console.warn("waermequelle-dashboard-card: history unavailable", e);
    } finally {
      this._fetching = false;
    }
  }
}

// -------------------------------------------------------------------- editor

class WaermequelleDashboardCardEditor extends HTMLElement {
  constructor() {
    super();
    this._config = {};
  }

  setConfig(config) {
    this._config = Object.assign({}, config);
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  connectedCallback() {
    this._ensureForm();
  }

  async _ensureForm() {
    if (customElements.get("ha-form")) return;
    // ha-form is loaded lazily by HA; loading the editor of a built-in card pulls it in.
    try {
      const helpers = await window.loadCardHelpers();
      const card = await helpers.createCardElement({ type: "button", entity: "sun.sun" });
      if (card && card.constructor && card.constructor.getConfigElement) {
        await card.constructor.getConfigElement();
      }
    } catch (e) {
      /* ignore – the form will appear once ha-form is defined */
    }
    await customElements.whenDefined("ha-form");
    this._render();
  }

  _schema() {
    return [
      { name: "device", selector: { device: { integration: PLATFORM } } },
      { name: "title", selector: { text: {} } },
      { name: "max_frequency", selector: { number: { min: 1, max: 400, step: 1, mode: "box", unit_of_measurement: "Hz" } } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "show_flow", selector: { boolean: {} } },
          { name: "show_chart", selector: { boolean: {} } },
        ],
      },
    ];
  }

  _render() {
    if (!this._hass || !customElements.get("ha-form")) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => strings(this._hass).editor[s.name] || s.name;
      this._form.addEventListener("value-changed", (ev) => this._onFormValue(ev.detail.value));
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = Object.assign({ show_flow: true, show_chart: true }, this._config);
  }

  _onFormValue(value) {
    const config = Object.assign({}, this._config, value);
    for (const k of Object.keys(config)) {
      const v = config[k];
      if (v === "" || v === undefined || v === null) delete config[k];
    }
    if (config.show_flow === true) delete config.show_flow;
    if (config.show_chart === true) delete config.show_chart;
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: config }, bubbles: true, composed: true }));
  }
}

// ==================================================================== analysis card

// role -> translation_key; statistics of these entities are analysed
const ANALYSIS_ROLES = {
  electric_energy: "electric_energy",
  heat_energy: "heat_energy",
  electric_energy_dhw: "electric_energy_dhw",
  heat_energy_dhw: "heat_energy_dhw",
  compressor_starts: "compressor_starts",
  compressor_runtime: "compressor_runtime",
  defrosts: "defrosts",
  outdoor_temperature: "outdoor_temperature",
  flow_temperature: "flow_temperature",
};
const PERIODS = ["7d", "30d", "month", "year", "season"];
const BIN_K = 3; // width of the outdoor temperature groups
const MIN_HOUR_KWH = 0.05; // hours with less heat do not count for groups and curve

const ANALYSIS_STRINGS = {
  de: {
    title: "Wärmepumpe · Auswertung",
    periods: { "7d": "7 Tage", "30d": "30 Tage", month: "Monat", year: "Jahr", season: "Heizperiode" },
    electricity: "Strom", heat: "Wärme", cop: "Arbeitszahl",
    heating: "Heizung", dhw: "Warmwasser", share: "{p} % des Stroms",
    by_outdoor: "Arbeitszahl nach Außentemperatur",
    curve: "Heizkurve (Stundenmittel)",
    curve_fit: "≈ {f} °C Vorlauf bei 0 °C außen · {s} K mehr je K kälter",
    curve_few: "Noch zu wenige Stunden für eine Heizkurve",
    cycling: "Takten",
    starts_day: "Starts pro Tag", cycle: "Ø Zykluslänge", runtime_day: "Laufzeit pro Tag", defrosts_day: "Abtauungen pro Tag",
    starts_per_day: "Starts pro Tag",
    loading: "Lade Statistik …",
    no_data: "Für diesen Zeitraum gibt es noch keine Statistik. Home Assistant schreibt sie stündlich.",
    not_found: "Keine Wärmepumpe gefunden. Richte die Integration „Tuya Heat Pump (local)“ ein.",
    error: "Statistik nicht verfügbar: {e}",
    since_note: "Warmwasser, Starts und Abtauungen erst ab Integration 0.2.0.",
    editor: { device: "Wärmepumpe (leer = automatisch)", title: "Titel", period: "Zeitraum beim Öffnen" },
  },
  en: {
    title: "Heat pump · analysis",
    periods: { "7d": "7 days", "30d": "30 days", month: "Month", year: "Year", season: "Heating season" },
    electricity: "Electricity", heat: "Heat", cop: "COP",
    heating: "Heating", dhw: "Hot water", share: "{p} % of the electricity",
    by_outdoor: "COP by outdoor temperature",
    curve: "Heating curve (hourly means)",
    curve_fit: "≈ {f} °C flow at 0 °C outside · {s} K more per K colder",
    curve_few: "Not enough hours yet for a heating curve",
    cycling: "Cycling",
    starts_day: "Starts per day", cycle: "Ø cycle length", runtime_day: "Runtime per day", defrosts_day: "Defrosts per day",
    starts_per_day: "Starts per day",
    loading: "Loading statistics …",
    no_data: "No statistics for this period yet. Home Assistant writes them every hour.",
    not_found: "No heat pump found. Set up the \"Tuya Heat Pump (local)\" integration.",
    error: "Statistics not available: {e}",
    since_note: "Hot water, starts and defrosts only from integration 0.2.0 on.",
    editor: { device: "Heat pump (empty = automatic)", title: "Title", period: "Period when opened" },
  },
};

function astrings(hass) {
  return ANALYSIS_STRINGS[langOf(hass).split("-")[0]] || ANALYSIS_STRINGS.en;
}

/** Start and end (Date) of a period, in local time. */
function periodRange(key, now) {
  const end = new Date(now.getTime());
  const start = new Date(now.getTime());
  start.setHours(0, 0, 0, 0);
  if (key === "7d") start.setDate(start.getDate() - 6);
  else if (key === "30d") start.setDate(start.getDate() - 29);
  else if (key === "month") start.setDate(1);
  else if (key === "year") start.setMonth(0, 1);
  else if (key === "season") {
    // heating season from 1 September
    const year = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    start.setFullYear(year, 8, 1);
  }
  return { start: start, end: end };
}

function ratio(heat, elec) {
  return elec >= 0.1 && isFinite(heat) ? heat / elec : NaN;
}

function rowTime(row) {
  const s = row.start;
  return typeof s === "number" ? (s < 1e12 ? s * 1000 : s) : new Date(s).getTime();
}

function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Least squares line y = a + b·x; undefined with too few or too close points. */
function fitLine(points) {
  if (points.length < 6) return undefined;
  let sx = 0, sy = 0, sxx = 0, sxy = 0, lo = Infinity, hi = -Infinity;
  for (const p of points) {
    sx += p[0]; sy += p[1]; sxx += p[0] * p[0]; sxy += p[0] * p[1];
    if (p[0] < lo) lo = p[0];
    if (p[0] > hi) hi = p[0];
  }
  const n = points.length;
  const den = n * sxx - sx * sx;
  if (hi - lo < 3 || !den) return undefined;
  const b = (n * sxy - sx * sy) / den;
  return { a: (sy - b * sx) / n, b: b, lo: lo, hi: hi };
}

/**
 * Statistics (recorder/statistics_during_period, period hour, types change+mean)
 * → totals, hot water split, outdoor temperature groups, heating curve, days.
 * Groups and curve use heating hours only (no hot water in that hour).
 */
function analyse(stats, roles, days) {
  const hours = {};
  const hour = (t) => hours[t] || (hours[t] = {});
  const total = {};
  for (const role of Object.keys(ANALYSIS_ROLES)) {
    const id = roles[role];
    const rows = (id && stats && stats[id]) || [];
    total[role] = 0;
    for (const row of rows) {
      const t = rowTime(row);
      if (!isFinite(t)) continue;
      const mean = role === "outdoor_temperature" || role === "flow_temperature";
      const v = mean ? row.mean : row.change;
      if (!isFinite(v) || v === null) continue;
      hour(t)[role] = v;
      if (!mean) total[role] += Math.max(v, 0);
    }
  }
  const has = (role) => Object.keys(hours).some((t) => hours[t][role] !== undefined);
  const elecDhw = total.electric_energy_dhw;
  const heatDhw = total.heat_energy_dhw;
  const a = {
    hasData: has("electric_energy") || has("heat_energy"),
    elec: total.electric_energy,
    heat: total.heat_energy,
    cop: ratio(total.heat_energy, total.electric_energy),
    split: has("electric_energy_dhw"),
    heatingElec: Math.max(total.electric_energy - elecDhw, 0),
    heatingHeat: Math.max(total.heat_energy - heatDhw, 0),
    dhwElec: elecDhw,
    dhwHeat: heatDhw,
    starts: total.compressor_starts,
    runtimeH: total.compressor_runtime,
    defrosts: total.defrosts,
    hasCycles: has("compressor_starts"),
    days: Math.max(days || 1, 1),
  };
  a.heatingCop = ratio(a.heatingHeat, a.heatingElec);
  a.dhwCop = ratio(a.dhwHeat, a.dhwElec);
  a.dhwShare = a.elec > 0 ? Math.round((a.dhwElec / a.elec) * 100) : NaN;
  a.cycleMin = a.starts > 0 ? (a.runtimeH * 60) / a.starts : NaN;

  // outdoor temperature groups and heating curve (hours that produced heat)
  const bins = {};
  const curve = [];
  const perDay = {};
  for (const t of Object.keys(hours).sort()) {
    const h = hours[t];
    const d = dayKey(Number(t));
    const day = perDay[d] || (perDay[d] = { starts: 0, elec: 0, heat: 0 });
    day.starts += Math.max(h.compressor_starts || 0, 0);
    day.elec += Math.max(h.electric_energy || 0, 0);
    day.heat += Math.max(h.heat_energy || 0, 0);
    if (!(h.heat_energy >= MIN_HOUR_KWH) || !isFinite(h.outdoor_temperature)) continue;
    if (h.electric_energy_dhw > 0) continue; // hot water hours: other temperatures, other COP
    const b = Math.floor(h.outdoor_temperature / BIN_K) * BIN_K;
    const bin = bins[b] || (bins[b] = { from: b, to: b + BIN_K, elec: 0, heat: 0, hours: 0 });
    bin.elec += Math.max(h.electric_energy || 0, 0);
    bin.heat += h.heat_energy;
    bin.hours += 1;
    if (isFinite(h.flow_temperature)) curve.push([h.outdoor_temperature, h.flow_temperature]);
  }
  a.bins = Object.keys(bins).map(Number).sort((x, y) => x - y).map((k) => {
    const bin = bins[k];
    bin.cop = ratio(bin.heat, bin.elec);
    return bin;
  });
  a.curve = curve;
  a.fit = fitLine(curve);
  a.daily = Object.keys(perDay).sort().map((d) => ({ day: d, starts: perDay[d].starts, cop: ratio(perDay[d].heat, perDay[d].elec) }));
  return a;
}

const ANALYSIS_STYLE = `
  .periods { display: flex; flex-wrap: wrap; margin: -2px -3px 10px; }
  .chip { font-size: 12px; padding: 4px 10px; margin: 2px 3px; border-radius: 12px; cursor: pointer; white-space: nowrap;
    color: var(--secondary-text-color); background: rgba(127,127,127,0.12); }
  .chip.on { color: var(--primary-text-color); background: rgba(244,81,30,0.18); background: color-mix(in srgb, var(--hp-heat) 18%, transparent); }
  .section { border-top: 1px solid var(--divider-color, rgba(127,127,127,0.25)); margin-top: 10px; padding-top: 8px; }
  .split-row { display: flex; align-items: baseline; padding: 4px 0; }
  .split-name { flex: 0 0 38%; font-size: 14px; color: var(--primary-text-color); }
  .split-meta { flex: 1 1 auto; font-size: 12px; color: var(--secondary-text-color); }
  .split-cop { flex: 0 0 auto; font-size: 15px; font-weight: 500; color: var(--primary-text-color); }
  .note { font-size: 11px; color: var(--secondary-text-color); margin-top: 6px; }
  .bins { display: block; width: 100%; height: auto; }
  .scatter { display: block; width: 100%; height: auto; }
  .daily { display: block; width: 100%; height: 56px; }
  .fit { font-size: 12px; color: var(--secondary-text-color); margin-top: 4px; }
  .stats { display: flex; flex-wrap: wrap; margin: 2px 0 6px; }
  .stat { flex: 1 1 50%; min-width: 0; padding: 3px 0; }
  .stat-value { font-size: 16px; font-weight: 500; color: var(--primary-text-color); }
  .stat-label { font-size: 11px; color: var(--secondary-text-color); }
`;

class WaermequelleAnalysisCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("waermequelle-analysis-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._cache = {};
    this._signature = "";
  }

  setConfig(config) {
    if (config === null || config === undefined) config = {};
    if (typeof config !== "object" || Array.isArray(config)) throw new Error("Invalid configuration");
    if (config.period !== undefined && PERIODS.indexOf(config.period) < 0) {
      throw new Error(`'period' must be one of ${PERIODS.join(", ")}`);
    }
    this._config = Object.assign({}, config);
    this._period = config.period || "month";
    this._cache = {};
    this._signature = "";
    if (this._hass) this._safeUpdate();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._config) this._safeUpdate();
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  connectedCallback() {
    this._timer = setInterval(() => {
      if (this._hass && this._config) this._fetch(true);
    }, 30 * 60000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  _safeUpdate() {
    try {
      this._update();
    } catch (e) {
      console.error("waermequelle-analysis-card: render failed", e);
      this._signature = "";
      const card = this._shell();
      card.appendChild(el("div", "warning", `waermequelle-analysis-card: ${(e && e.message) || e}`));
    }
  }

  _update() {
    this._roles = discover(this._hass, this._config, ANALYSIS_ROLES).roles;
    const entry = this._cache[this._period];
    const sig = JSON.stringify([langOf(this._hass), this._config, this._period, entry ? entry.at : 0, entry && entry.error, this._roles]);
    if (sig !== this._signature) {
      this._signature = sig;
      this._render(entry);
    }
    this._fetch(false);
  }

  _num(value, digits) {
    if (!isFinite(value)) return "–";
    try {
      return new Intl.NumberFormat(langOf(this._hass), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
    } catch (e) {
      return value.toFixed(digits);
    }
  }

  _shell() {
    return cardShell(this, STYLE + ANALYSIS_STYLE, {
      "--hp-heat": "var(--deep-orange-color, #f4511e)",
      "--hp-cold": "var(--blue-color, #1e88e5)",
      "--hp-env": "var(--success-color, #43a047)",
      "--hp-elec": "var(--warning-color, #ffa600)",
    });
  }

  async _fetch(force) {
    if (this._fetching || !this._hass || typeof this._hass.callWS !== "function" || !this._roles) return;
    const ids = Object.keys(ANALYSIS_ROLES).map((r) => this._roles[r]).filter(Boolean);
    if (!ids.length) return;
    const period = this._period;
    const entry = this._cache[period];
    if (!force && entry && Date.now() - entry.at < 30 * 60000) return;
    const range = periodRange(period, new Date(Date.now()));
    this._fetching = true;
    try {
      const data = await this._hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: range.start.toISOString(),
        end_time: range.end.toISOString(),
        statistic_ids: ids,
        period: "hour",
        types: ["change", "mean"],
      });
      const days = Math.ceil((range.end - range.start) / 86400000);
      this._cache[period] = { at: Date.now(), analysis: analyse(data || {}, this._roles, days) };
    } catch (e) {
      console.warn("waermequelle-analysis-card: statistics unavailable", e);
      this._cache[period] = { at: Date.now(), error: (e && e.message) || String(e) };
    } finally {
      this._fetching = false;
    }
    this._safeUpdate();
  }

  _render(entry) {
    const t = astrings(this._hass);
    const card = this._shell();
    const head = card.appendChild(el("div", "head"));
    const title = head.appendChild(el("div", "title"));
    title.appendChild(icon("mdi:chart-box-outline"));
    title.appendChild(el("span", "", this._config.title || t.title));
    if (!this._roles.electric_energy && !this._roles.heat_energy) {
      card.appendChild(el("div", "hint-empty", t.not_found));
      return;
    }
    const chips = card.appendChild(el("div", "periods"));
    for (const p of PERIODS) {
      const chip = chips.appendChild(el("span", p === this._period ? "chip on" : "chip", t.periods[p]));
      chip.addEventListener("click", () => {
        this._period = p;
        this._safeUpdate();
      });
    }
    if (!entry) {
      card.appendChild(el("div", "hint-empty", t.loading));
      return;
    }
    if (entry.error) {
      card.appendChild(el("div", "hint-empty", fmt(t.error, { e: entry.error })));
      return;
    }
    const a = entry.analysis;
    if (!a.hasData) {
      card.appendChild(el("div", "hint-empty", t.no_data));
      return;
    }
    const tiles = card.appendChild(el("div", "tiles"));
    tiles.appendChild(this._tile("mdi:lightning-bolt", t.electricity, this._kwh(a.elec), "kWh"));
    tiles.appendChild(this._tile("mdi:fire", t.heat, this._kwh(a.heat), "kWh"));
    tiles.appendChild(this._tile("mdi:gauge", t.cop, this._num(a.cop, 2)));

    if (a.split) {
      const box = card.appendChild(el("div", "section"));
      box.appendChild(this._splitRow(t.heating, `${this._kwh(a.heatingElec)} → ${this._kwh(a.heatingHeat)} kWh`, a.heatingCop));
      box.appendChild(this._splitRow(t.dhw, `${this._kwh(a.dhwElec)} → ${this._kwh(a.dhwHeat)} kWh · ${fmt(t.share, { p: this._num(a.dhwShare, 0) })}`, a.dhwCop));
    }

    if (a.bins.length) {
      const box = card.appendChild(el("div", "section"));
      box.appendChild(el("div", "label", t.by_outdoor));
      box.appendChild(this._binsChart(a.bins));
    }

    const box = card.appendChild(el("div", "section"));
    box.appendChild(el("div", "label", t.curve));
    if (a.curve.length) box.appendChild(this._scatter(a.curve, a.fit));
    box.appendChild(el("div", "fit", a.fit ? fmt(t.curve_fit, { f: this._num(a.fit.a, 0), s: this._num(-a.fit.b, 1) }) : t.curve_few));

    if (a.hasCycles) {
      const cyc = card.appendChild(el("div", "section"));
      cyc.appendChild(el("div", "label", t.cycling));
      const stats = cyc.appendChild(el("div", "stats"));
      stats.appendChild(this._stat(this._num(a.starts / a.days, 1), t.starts_day));
      stats.appendChild(this._stat(isFinite(a.cycleMin) ? `${this._num(a.cycleMin, 0)} min` : "–", t.cycle));
      stats.appendChild(this._stat(`${this._num(a.runtimeH / a.days, 1)} h`, t.runtime_day));
      stats.appendChild(this._stat(this._num(a.defrosts / a.days, 1), t.defrosts_day));
      if (a.daily.length > 1) cyc.appendChild(this._dailyChart(a.daily));
    }
    if (!a.split || !a.hasCycles) card.appendChild(el("div", "note", t.since_note));
  }

  _kwh(value) {
    return this._num(value, Math.abs(value) >= 100 ? 0 : 1);
  }

  _tile(iconName, label, value, unit) {
    const tile = el("div", "tile");
    const l = tile.appendChild(el("div", "tile-label"));
    l.appendChild(icon(iconName));
    l.appendChild(el("span", "", label));
    const v = tile.appendChild(el("div", "tile-value", value));
    if (unit) {
      v.appendChild(el("span", "", " "));
      v.appendChild(el("span", "tile-unit", unit));
    }
    return tile;
  }

  _splitRow(name, meta, cop) {
    const row = el("div", "split-row");
    row.appendChild(el("div", "split-name", name));
    row.appendChild(el("div", "split-meta", meta));
    row.appendChild(el("div", "split-cop", this._num(cop, 2)));
    return row;
  }

  _stat(value, label) {
    const s = el("div", "stat");
    s.appendChild(el("div", "stat-value", value));
    s.appendChild(el("div", "stat-label", label));
    return s;
  }

  _binsChart(bins) {
    const W = 468, H = 120, top = 16, bottom = 18;
    const root = svg("svg", { class: "bins", viewBox: `0 0 ${W} ${H}` });
    let max = 5;
    for (const b of bins) if (b.cop > max) max = b.cop;
    const slot = W / bins.length;
    const bw = Math.min(40, slot * 0.7);
    bins.forEach((b, i) => {
      const x = i * slot + (slot - bw) / 2;
      const h = isFinite(b.cop) ? ((H - top - bottom) * b.cop) / max : 0;
      root.appendChild(svg("rect", { x: x, y: H - bottom - h, width: bw, height: h, rx: 3, fill: "var(--hp-env)" }));
      root.appendChild(svg("text", { x: x + bw / 2, y: H - bottom - h - 4, "text-anchor": "middle", "font-size": 11, fill: "var(--primary-text-color)" }, this._num(b.cop, 1)));
      root.appendChild(svg("text", { x: x + bw / 2, y: H - 4, "text-anchor": "middle", "font-size": 10, fill: "var(--secondary-text-color)" }, `${b.from}…${b.to}°`));
    });
    return root;
  }

  _scatter(points, fit) {
    const W = 468, H = 150, pad = 26;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of points) {
      x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
    }
    x0 = Math.floor(x0 - 1); x1 = Math.ceil(x1 + 1); y0 = Math.floor(y0 - 2); y1 = Math.ceil(y1 + 2);
    const X = (v) => pad + ((v - x0) / (x1 - x0)) * (W - pad - 6);
    const Y = (v) => H - pad + 6 - ((v - y0) / (y1 - y0)) * (H - pad - 6);
    const root = svg("svg", { class: "scatter", viewBox: `0 0 ${W} ${H}` });
    root.appendChild(svg("line", { x1: pad, y1: H - pad + 6, x2: W, y2: H - pad + 6, stroke: "var(--divider-color, rgba(127,127,127,0.25))", "vector-effect": "non-scaling-stroke" }));
    for (const p of points) {
      root.appendChild(svg("circle", { cx: X(p[0]).toFixed(1), cy: Y(p[1]).toFixed(1), r: 2.2, fill: "var(--hp-heat)", "fill-opacity": 0.55 }));
    }
    if (fit) {
      root.appendChild(svg("line", { x1: X(fit.lo), y1: Y(fit.a + fit.b * fit.lo), x2: X(fit.hi), y2: Y(fit.a + fit.b * fit.hi),
        stroke: "var(--primary-text-color)", "stroke-width": 1.5, "vector-effect": "non-scaling-stroke" }));
    }
    root.appendChild(svg("text", { x: pad, y: H - 4, "font-size": 10, fill: "var(--secondary-text-color)" }, `${x0} °C`));
    root.appendChild(svg("text", { x: W - 2, y: H - 4, "text-anchor": "end", "font-size": 10, fill: "var(--secondary-text-color)" }, `${x1} °C`));
    root.appendChild(svg("text", { x: 2, y: 12, "font-size": 10, fill: "var(--secondary-text-color)" }, `${y1} °C`));
    root.appendChild(svg("text", { x: 2, y: H - pad + 4, "font-size": 10, fill: "var(--secondary-text-color)" }, `${y0} °C`));
    return root;
  }

  _dailyChart(daily) {
    const W = 468, H = 56;
    const root = svg("svg", { class: "daily", viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none" });
    let max = 1;
    for (const d of daily) if (d.starts > max) max = d.starts;
    const slot = W / daily.length;
    daily.forEach((d, i) => {
      const h = ((H - 2) * d.starts) / max;
      root.appendChild(svg("rect", { x: i * slot + slot * 0.15, y: H - h, width: slot * 0.7, height: h, rx: 2, fill: "var(--hp-elec)" }));
    });
    const wrap = el("div");
    wrap.appendChild(root);
    const ticks = wrap.appendChild(el("div", "ticks"));
    ticks.appendChild(el("span", "", daily[0].day.slice(5)));
    ticks.appendChild(el("span", "", daily[daily.length - 1].day.slice(5)));
    return wrap;
  }
}

class WaermequelleAnalysisCardEditor extends WaermequelleDashboardCardEditor {
  _schema() {
    const t = astrings(this._hass);
    return [
      { name: "device", selector: { device: { integration: PLATFORM } } },
      { name: "title", selector: { text: {} } },
      { name: "period", selector: { select: { mode: "dropdown", options: PERIODS.map((p) => ({ value: p, label: t.periods[p] })) } } },
    ];
  }

  _render() {
    if (!this._hass || !customElements.get("ha-form")) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => astrings(this._hass).editor[s.name] || s.name;
      this._form.addEventListener("value-changed", (ev) => this._onFormValue(ev.detail.value));
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = Object.assign({ period: "month" }, this._config);
  }

  _onFormValue(value) {
    const config = Object.assign({}, this._config, value);
    for (const k of Object.keys(config)) {
      const v = config[k];
      if (v === "" || v === undefined || v === null) delete config[k];
    }
    if (config.period === "month") delete config.period;
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: config }, bubbles: true, composed: true }));
  }
}

if (!customElements.get("waermequelle-dashboard-card")) {
  customElements.define("waermequelle-dashboard-card", WaermequelleDashboardCard);
}
if (!customElements.get("waermequelle-dashboard-card-editor")) {
  customElements.define("waermequelle-dashboard-card-editor", WaermequelleDashboardCardEditor);
}

if (!customElements.get("waermequelle-analysis-card")) {
  customElements.define("waermequelle-analysis-card", WaermequelleAnalysisCard);
}
if (!customElements.get("waermequelle-analysis-card-editor")) {
  customElements.define("waermequelle-analysis-card-editor", WaermequelleAnalysisCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "waermequelle-dashboard-card")) {
  window.customCards.push({
    type: "waermequelle-dashboard-card",
    name: "Wärmequelle Dashboard Card",
    description: "Heat pump at a glance: heat output, power, COP, energy flow, temperatures and today's energy",
    preview: true,
    documentationURL: "https://github.com/yannick80/ha-waermequelle-dashboard-card",
  });
}
if (!window.customCards.some((c) => c.type === "waermequelle-analysis-card")) {
  window.customCards.push({
    type: "waermequelle-analysis-card",
    name: "Wärmequelle Analysis Card",
    description: "Heat pump long-term analysis: COP per period, heating vs hot water, COP by outdoor temperature, heating curve, cycling",
    preview: false,
    documentationURL: "https://github.com/yannick80/ha-waermequelle-dashboard-card",
  });
}

console.info(`%c waermequelle-dashboard-card %c ${VERSION} `, "color:#fff;background:#555;font-weight:700", "color:#555;background:#eee");

// Test hook: only active when evaluated with a CommonJS-style `module` (node tests)
if (typeof module !== "undefined" && module && module.exports) {
  module.exports = {
    WaermequelleAnalysisCard: WaermequelleAnalysisCard,
    analyse: analyse,
    fitLine: fitLine,
    periodRange: periodRange,
    WaermequelleDashboardCard: WaermequelleDashboardCard,
    WaermequelleDashboardCardEditor: WaermequelleDashboardCardEditor,
    chartPath: chartPath,
    chartPoints: chartPoints,
    defrostTimes: defrostTimes,
    runningDefrost: runningDefrost,
    discover: discover,
    flowLayout: flowLayout,
    model: model,
    scalePct: scalePct,
  };
}
})();
