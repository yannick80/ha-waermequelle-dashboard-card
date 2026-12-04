# Wärmequelle Dashboard Card

A Home Assistant dashboard card for a heat pump: heat output, power, COP, where the heat comes from, flow and hot water temperatures and today's energy at a glance. Works without configuration with the [Tuya Heat Pump (local)](https://github.com/yannick80/ha-tuya-heat-pump) integration.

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
entities:                # other heat pumps: role → entity
  heating_power: sensor.my_heat_output
```

Roles: `power_switch, work_mode, performance_mode, dhw_setpoint, heating_setpoint, cooling_setpoint, fault, flow_temperature, return_temperature, outdoor_temperature, dhw_temperature, heating_power, power_consumption, cop, compressor_frequency, compressor_current, water_flow, electric_energy_today, heat_energy_today, cop_today`.

Whether hot water is being heated is estimated: in a hot water mode, a flow at least the tank temperature and more than 4 K above the heating setpoint counts as a hot water run.

## Development

```sh
ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --test tests/*.mjs
sh docs/render-previews.sh
```
