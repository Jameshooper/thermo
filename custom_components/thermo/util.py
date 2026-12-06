"""Small helpers shared by the config flow and the panel."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant


def is_entity_id(value: Any, domain: str) -> bool:
    """Whether value looks like an entity id in the given domain."""
    if not isinstance(value, str) or value.count(".") != 1:
        return False
    found, object_id = value.split(".")
    return found == domain and bool(object_id) and object_id.replace("_", "").isalnum()


def wrapped_climates(hass: HomeAssistant) -> set[str]:
    """Radiator valves that a room thermostat such as Better Thermostat already drives.

    Better Thermostat lists the valves it drives in its calibrator_health attribute. Those
    valves should not be offered as rooms of their own: setting them directly fights the
    room thermostat that wraps them.
    """
    wrapped: set[str] = set()
    for state in hass.states.async_all("climate"):
        health = state.attributes.get("calibrator_health")
        if isinstance(health, dict):
            wrapped.update(key for key in health if is_entity_id(key, "climate"))
    return wrapped


def suggested_climates(hass: HomeAssistant) -> list[str]:
    """The thermostats to suggest as rooms.

    Every climate entity that reports a room temperature and is not wrapped by another.
    Entities with no temperature reading, such as an IR remote's climate entity, are left
    out; they can still be chosen by hand.
    """
    wrapped = wrapped_climates(hass)
    return sorted(
        state.entity_id
        for state in hass.states.async_all("climate")
        if state.entity_id not in wrapped
        and isinstance(state.attributes.get("current_temperature"), (int, float))
    )
