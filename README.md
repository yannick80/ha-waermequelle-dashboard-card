# Wärmequelle Dashboard Card

A Home Assistant dashboard card for a heat pump: heat output, power, COP, where the heat comes from, flow and hot water temperatures and today's energy and compressor starts at a glance. Works without configuration with the [Tuya Heat Pump (local)](https://github.com/yannick80/ha-tuya-heat-pump) integration.

![Preview](docs/preview.png)

> Status: **in development, not released.** Tested with node tests and a mocked browser preview, not yet in Home Assistant.

## Installation

HACS → ⋮ → Custom repositories → `https://github.com/yannick80/ha-waermequelle-dashboard-card`, type **Dashboard**. Then add the card *Wärmequelle Dashboard Card*.

## Configuration

```yaml
type: custom:waermequelle-dashboard-card
# all optional:
device: <device id>      # several heat pumps: which one
title: Wärmepumpe
show_flow: true
show_chart: true
max_frequency: 90        # compressor's maximum in Hz: adds the load in % below the Hz
entities:                # other heat pumps: role → entity
  heating_power: sensor.my_heat_output
```

Roles: `power_switch, work_mode, performance_mode, dhw_setpoint, heating_setpoint, cooling_setpoint, fault, flow_temperature, return_temperature, outdoor_temperature, dhw_temperature, heating_power, power_consumption, cop, compressor_frequency, compressor_current, water_flow, electric_energy_today, heat_energy_today, cop_today, compressor_starts_today, dhw_runs_today, dhw_run, defrosting`.

In the energy flow the heating shows flow → return temperature. With `max_frequency` (the maximum compressor frequency from the manufacturer) the compressor box grows by a line with the current frequency as a share of that maximum, e.g. 79 Hz of 90 Hz → 88 %. That is the compressor speed, not the heat output.

During a **defrost** (the integration's `binary_sensor` "Defrosting", from 0.2.0 on) the heat pump takes heat from the heating water. The card then shows "Defrosting", the heat as negative and running back to the unit, and nothing from the air; today's chart counts that time as 0 kW.

Whether hot water is being heated is estimated (with the integration from 0.2.0 on its `binary_sensor` "hot water run" is used, same rule): in a hot water mode, a flow at least the tank temperature and more than 4 K above the heating setpoint counts as a hot water run.

## Analysis card

A second card in the same file for the long term: `type: custom:waermequelle-analysis-card`.

![Analysis card: totals, heating vs hot water, COP by outdoor temperature, heating curve, cycling](docs/analysis.png)

- **Periods:** 7 days, 30 days, month, year, heating season (from 1 September) – tap to switch.
- **Electricity, heat and COP** of the period, and **heating vs hot water** with a COP each and the hot water share of the electricity.
- **COP by outdoor temperature** in 3 K groups – how the heat pump copes with the winter, comparable with the data sheet.
- **Heating curve:** flow over outdoor temperature (hourly means of heating hours) with a fitted line, e.g. "≈ 40 °C flow at 0 °C outside · 0.5 K more per K colder". A flatter or lower curve saves energy (rule of thumb: 2–3 % per K less flow).
- **Cycling:** starts and runtime per day, average cycle length, defrosts per day, starts per day as bars.

Data come from Home Assistant's long-term statistics (hourly, kept for good), so the card works for any period since the integration was set up. Hot water split, starts and defrosts need the integration from 0.2.0 on; before that the card shows a note.

```yaml
type: custom:waermequelle-analysis-card
period: season   # optional: 7d, 30d, month (default), year, season
```

## Development

```sh
ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --test tests/*.mjs
sh docs/render-previews.sh
```
