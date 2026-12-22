"""Shared fixtures: a house with Better Thermostat rooms, their valves and an IR remote."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.thermo.const import CONF_CLIMATES, DOMAIN


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    yield


@pytest.fixture
def house(hass):
    """Two room thermostats that drive three valves, plus an IR remote with no temperature reading."""
    hass.states.async_set("climate.valve_bedroom", "heat", {"temperature": 5, "current_temperature": 20.8})
    hass.states.async_set("climate.valve_living", "heat", {"temperature": 16})
    hass.states.async_set("climate.valve_kitchen", "heat", {"temperature": 15.5})
    hass.states.async_set(
        "climate.bedroom", "heat",
        {"temperature": 19, "current_temperature": 21.5, "preset_mode": "eco", "preset_modes": ["none", "eco", "home", "boost"],
         "calibrator_health": {"climate.valve_bedroom": "healthy"}},
    )
    hass.states.async_set(
        "climate.downstairs", "heat",
        {"temperature": 22, "current_temperature": 22.8, "preset_mode": "home", "preset_modes": ["none", "eco", "home", "boost"],
         "calibrator_health": {"climate.valve_living": "healthy", "climate.valve_kitchen": "healthy"}},
    )
    hass.states.async_set(
        "climate.ir_remote", "off",
        {"hvac_modes": ["off", "heat_cool", "cool", "heat", "fan_only", "dry"], "temperature": 24,
         "current_temperature": None},
    )
    hass.states.async_set("sensor.outdoor", "2.8", {"device_class": "temperature", "unit_of_measurement": "°C"})


@pytest.fixture
def entry(hass):
    e = MockConfigEntry(
        domain=DOMAIN, title="House heating", data={},
        options={CONF_CLIMATES: ["climate.bedroom", "climate.downstairs"]},
    )
    e.add_to_hass(hass)
    return e


@pytest.fixture
def frontend(hass):
    """Pretend the front end is loaded, and record what the panel asks of it."""
    hass.http = MagicMock()
    hass.http.async_register_static_paths = AsyncMock()
    hass.config.components.add("frontend")
    with (
        patch("homeassistant.components.panel_custom.async_register_panel", new=AsyncMock()) as add,
        patch("homeassistant.components.frontend.async_remove_panel") as remove,
        patch("homeassistant.components.frontend.add_extra_js_url") as add_js,
        patch("homeassistant.components.frontend.remove_extra_js_url") as remove_js,
    ):
        hass.data["thermo_test_js"] = (add_js, remove_js)
        hass.data.setdefault("frontend_panels", {})
        yield add, remove
