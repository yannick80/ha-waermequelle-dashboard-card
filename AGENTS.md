# AGENTS.md – ha-waermequelle-dashboard-card

Dashboard card for a heat pump: heat output, power, COP, energy flow, where
the heat comes from, flow/hot water temperatures, today's energy. Built for
the entities of [ha-tuya-heat-pump](https://github.com/yannick80/ha-tuya-heat-pump);
distributed through HACS as a **Dashboard** (plugin) repository. Sister
project of the ha-house-* cards; same rules.

## Working agreement

- Work on a feature branch. Commit locally, never push. Push, tags on remotes
  and GitHub releases only on explicit request.
- Commit as the agent with the attribution trailers the session provides.
- Release = two commits: the change, then `vX.Y.Z -- <summary>` that bumps
  `VERSION` in `dist/waermequelle-dashboard-card.js` and moves the CHANGELOG
  entry from *Unreleased* to the new version. Annotated tag `vX.Y.Z` locally.
  The release workflow refuses a tag that does not match `VERSION`.
- Semver: feature = minor, fix = patch.
- TDD: every bug gets a regression test that fails on the old code (check it).
- Never claim "tested in Home Assistant" when only the node tests and a
  mocked browser ran.

## Project structure

```
dist/waermequelle-dashboard-card.js  both cards (dashboard + analysis; single file, no build step, no deps)
tests/card.test.mjs                  node tests of the dashboard card (vm + minimal DOM stub)
tests/analysis.test.mjs              node tests of the analysis card (fixed clock, stub callWS)
hacs.json                            HACS metadata (filename, min. HA version)
.github/workflows/                   validate.yml (HACS, syntax, tests), release.yml
docs/                                preview.html, preview-analysis.html + render-previews.sh -> README images
README.md, CHANGELOG.md, LICENSE
```

## Card rules

- Whole file in `(function () { … })();`, syntax ≤ ES2019 (no `?.`, `??`,
  logical assignment, `.at()`, `replaceAll`, `replaceChildren`, `#private`,
  regex lookbehind).
- Every `color-mix()` has a plain fallback declaration directly before it;
  no flex/grid `gap`, no `inset`.
- Registration guarded (`customElements.get`, `window.customCards` by type).
- Render errors are caught and shown in the card (`_safeUpdate`).
- DOM built with `createElement`/`createElementNS`; titles and all other
  server/user strings only via `textContent`. Never `children.splice` or other
  array methods on real DOM collections.
- Entities are found through `hass.entities` by `platform: tuya_heat_pump` and
  `translation_key` (map `ROLES`), on one device (config `device`, else the
  first one). A role's entity must have the expected domain. `entities:` in
  the config always wins. Never match entity IDs by pattern.
- "Hot water run" is an estimate (`DHW_MARGIN`): hot water mode, flow ≥ tank
  temperature − 2 K and > heating setpoint + 4 K. Keep README in sync.
- Heat is signed (`heatKw`): the device reports |flow − return| × water flow, so it
  is negative while flow < return outside the cooling modes. The card keeps its
  height during a defrost (empty split bar), else the dashboard jumps.
- Phone layout via `@container (max-width: 400px)` on `ha-card`
  (`container-type: inline-size`): compact flow SVG and short row texts. Both
  variants are always rendered; without container queries the wide one shows.
- History: `history/history_during_period` for the heating power from local
  midnight, at most every 5 minutes; errors only logged.
- All logic (`discover`, `model`, `flowLayout`, `chartPoints`, `chartPath`,
  `scalePct`) is DOM-free and exported through the test hook.
- The flow schematic is drawn only from `flowLayout()`: pipes end exactly at
  the symbol edges, labels must not overlap symbols, the unit or each other
  (checked with worst-case texts in the tests). Both widths show the air,
  electricity and heat kW values. Change geometry there, never in `_flow`.
- No silent empty card: without a heat pump the card shows a hint.
- Analysis card: statistics only via `recorder/statistics_during_period` (period hour,
  types change + mean), once per period and at most every 30 minutes; logic in the
  DOM-free `analyse`, `periodRange`, `fitLine`. Outdoor groups and heating curve use
  heating hours only (hours with hot water electricity are left out). Energies from
  100 kWh on without decimals so the tiles fit on a phone. Charts with text keep their
  aspect ratio (no `preserveAspectRatio="none"`).
- The dashboard card prefers the integration's `dhw_run` binary sensor over its own
  estimate; both use the same rule.
- Editor: load `ha-form` via `loadCardHelpers()` before use; device selector
  filtered to the integration; it drops empty values and the defaults
  `show_flow: true` / `show_chart: true`.
- Icon paths in `FLOW_ICONS` are copied from @mdi/js 7.4.47 (Apache 2.0).

## Tests

```sh
ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --test tests/*.mjs
```

Visual check: `docs/preview.html` with mocked `ha-card`/`ha-icon`, light and
dark, section, phone (380 px) and narrow (340 px) width, clock fixed to 9:40 (launch entry
`waermequelle-preview`, port 8779). Images: `sh docs/render-previews.sh`.
