# Changelog

## [Unreleased]

## [0.5.2] – 2026-12-12

- Today's chart no longer shows a peak at its end while a defrost is running.

## [0.5.1] – 2026-12-12

- Defrosts are shown as such: "Defrosting" instead of "Heating", the heat as negative and running back from the water to the unit, nothing from the air. Before, the card showed up to 17 kW of heating power although heat was taken from the heating water.
- Today's chart counts defrosts as 0 kW instead of showing them as heating peaks.

## [0.5.0] – 2026-12-07

- Energy flow: "flow/return" label under the heating temperatures, so "40° → 35°" reads as flow → return.
- New option `max_frequency` (Hz, also in the editor): the compressor box grows by a second line with the load in % of the maximum frequency.

## [0.4.0] – 2026-12-06

- "Today": the hot water runs in brackets after the compressor starts, e.g. "12 (3)" labelled "Starts (HW)" (needs integration 0.4.0; without its sensor only the starts).

## [0.3.0] – 2026-12-06

- "Today" shows the compressor starts as fourth value next to electricity, heat and COP (integration 0.2.0+; without the sensor the card keeps three values). Slightly smaller today values on phones so four fit.

## [0.2.1] – 2026-12-05

- Dashboard no longer jumps while scrolled: updates keep the card and its height instead of rebuilding it, and icons have their size before Home Assistant has loaded them (both cards).

## [0.2.0] – 2026-12-04

- New analysis card (`custom:waermequelle-analysis-card`): electricity, heat and COP for 7 days, 30 days, month, year or heating season; heating vs hot water; COP by outdoor temperature; heating curve with fitted line; compressor starts, cycle length, runtime and defrosts per day. Reads Home Assistant's long-term statistics.
- The dashboard card uses the integration's "hot water run" sensor when it exists (integration 0.2.0).

## [0.1.3] – 2026-12-04

- Energy flow: the electric power is written in the same size as the air heat and heat output values.

## [0.1.2] – 2026-12-04

- Energy flow on narrow cards (phone): the air heat, electric power and heat output values are shown again, next to the pipes.

## [0.1.1] – 2026-12-04

- Energy flow: the pipes to heating and hot water now run as an S-curve and end in the symbols instead of next to them; on narrow cards (phone) the kW texts no longer sit on the pipes (the tiles show those values) and the air pipe is longer. During a hot water run the heat output is written at the hot water pipe.

## [0.1.0] – 2026-12-04

- First version: heat output, power and COP tiles, energy flow (air + electricity → heating / hot water), where the heat comes from, flow and hot water bars with setpoints, today's energy and COP, heating power since midnight, mode and fault hints. Zero config with the Tuya Heat Pump (local) integration; `entities:` overrides for other heat pumps.
