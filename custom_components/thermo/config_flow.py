"""Config and options flow: choose the rooms and the extra readings for the panel."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import selector

from .const import CONF_CLIMATES, CONF_OUTDOOR, CONF_PANEL_ENABLED, CONF_PRICE, DOMAIN
from .util import suggested_climates


def _schema(hass: HomeAssistant, values: dict[str, Any], with_panel_toggle: bool) -> vol.Schema:
    climates = values.get(CONF_CLIMATES) or suggested_climates(hass)
    fields: dict[Any, Any] = {
        vol.Required(CONF_CLIMATES, default=climates): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="climate", multiple=True)
        ),
        vol.Optional(
            CONF_OUTDOOR, description={"suggested_value": values.get(CONF_OUTDOOR)}
        ): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="sensor", device_class="temperature")
        ),
        vol.Optional(
            CONF_PRICE, description={"suggested_value": values.get(CONF_PRICE)}
        ): selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor")),
    }
    if with_panel_toggle:
        fields[vol.Required(CONF_PANEL_ENABLED, default=values.get(CONF_PANEL_ENABLED, True))] = (
            selector.BooleanSelector()
        )
    return vol.Schema(fields)


def _check(user_input: dict[str, Any]) -> dict[str, str]:
    if not user_input.get(CONF_CLIMATES):
        return {CONF_CLIMATES: "no_rooms"}
    return {}


class ThermoConfigFlow(ConfigFlow, domain=DOMAIN):
    """Set Thermo up once for the house."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _check(user_input)
            if not errors:
                return self.async_create_entry(title="House heating", data={}, options=user_input)
        return self.async_show_form(
            step_id="user",
            data_schema=_schema(self.hass, user_input or {}, with_panel_toggle=False),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return ThermoOptionsFlow()


class ThermoOptionsFlow(OptionsFlow):
    """Change the rooms, the readings, or hide the panel."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _check(user_input)
            if not errors:
                return self.async_create_entry(data=user_input)
        values = user_input or dict(self.config_entry.options)
        return self.async_show_form(
            step_id="init",
            data_schema=_schema(self.hass, values, with_panel_toggle=True),
            errors=errors,
        )
