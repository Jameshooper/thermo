"""Setting Thermo up: which rooms are suggested and what is kept."""
from __future__ import annotations

from homeassistant import config_entries
from homeassistant.data_entry_flow import FlowResultType

from custom_components.thermo.const import CONF_CLIMATES, CONF_OUTDOOR, CONF_PANEL_ENABLED, DOMAIN
from custom_components.thermo.util import suggested_climates


async def test_only_room_thermostats_are_suggested(hass, house):
    """Valves driven by a room thermostat, and entities with no temperature, are left out."""
    assert suggested_climates(hass) == ["climate.bedroom", "climate.downstairs"]


async def test_user_step_creates_the_entry(hass, house):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {CONF_CLIMATES: ["climate.bedroom"], CONF_OUTDOOR: "sensor.outdoor"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["options"] == {CONF_CLIMATES: ["climate.bedroom"], CONF_OUTDOOR: "sensor.outdoor"}


async def test_at_least_one_room_is_needed(hass, house):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {CONF_CLIMATES: []})
    assert result["errors"] == {CONF_CLIMATES: "no_rooms"}


async def test_only_one_entry(hass, house, entry):
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": config_entries.SOURCE_USER})
    assert result["type"] is FlowResultType.ABORT


async def test_options_change_the_rooms(hass, house, entry):
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    result = await hass.config_entries.options.async_init(entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], {CONF_CLIMATES: ["climate.bedroom"], CONF_PANEL_ENABLED: False}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert entry.options[CONF_CLIMATES] == ["climate.bedroom"]
