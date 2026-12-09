"""The heating page in the Home Assistant sidebar.

Like the Optima car page, this is a front-end panel that runs inside Home Assistant's own
page. It uses the normal Home Assistant login and is handed only the thermostats and
sensors chosen in the options, so it has no server, port or password of its own. On a
phone, open /thermo_static/app.html and use Share, Add to Home Screen to get it as an app.
A small script on Home Assistant's pages (app-launch.js) keeps that app on the Heating page
when it starts; it does nothing anywhere else.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import (
    COMPONENT,
    CONF_CLIMATES,
    CONF_OUTDOOR,
    CONF_PANEL_ENABLED,
    CONF_PRICE,
    DOMAIN,
    PANEL_ICON,
    PANEL_PATH,
    PANEL_TITLE,
    STATIC_URL,
)
from .util import is_entity_id

WWW = Path(__file__).parent / "www"
_STATIC_DONE = f"{DOMAIN}_static_path"
_LAUNCH_URL = f"{DOMAIN}_launch_url"


def panel_config(entry: ConfigEntry) -> dict[str, Any]:
    """What the panel may read and control: only well-formed ids of the right kind."""
    options = entry.options
    climates = [c for c in options.get(CONF_CLIMATES) or [] if is_entity_id(c, "climate")]
    config: dict[str, Any] = {"climates": list(dict.fromkeys(climates))}
    for key, option in (("outdoor", CONF_OUTDOOR), ("price", CONF_PRICE)):
        if is_entity_id(options.get(option), "sensor"):
            config[key] = options[option]
    return config


def _available(hass: HomeAssistant) -> bool:
    """Whether the front end can show a panel (it is absent on a bare Home Assistant)."""
    return getattr(hass, "http", None) is not None and "frontend" in hass.config.components


async def async_register_panel(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Add the sidebar panel, or take it away when it is turned off in the options."""
    async_remove_panel(hass)
    if not entry.options.get(CONF_PANEL_ENABLED, True) or not _available(hass):
        return
    config = panel_config(entry)
    if not config["climates"]:
        return
    from homeassistant.components import panel_custom

    if not hass.data.get(_STATIC_DONE):
        await hass.http.async_register_static_paths([StaticPathConfig(STATIC_URL, str(WWW), False)])
        hass.data[_STATIC_DONE] = True
    version = (await async_get_integration(hass, DOMAIN)).version
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name=COMPONENT,
        frontend_url_path=PANEL_PATH,
        module_url=f"{STATIC_URL}/thermo-panel.js?v={version}",
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        require_admin=False,
        config=config,
    )
    from homeassistant.components import frontend

    hass.data[_LAUNCH_URL] = f"{STATIC_URL}/app-launch.js?v={version}"
    frontend.add_extra_js_url(hass, hass.data[_LAUNCH_URL])


def async_remove_panel(hass: HomeAssistant) -> None:
    """Take the sidebar panel away (nothing happens if it is not there)."""
    if not _available(hass):
        return
    from homeassistant.components import frontend

    if PANEL_PATH in hass.data.get(frontend.DATA_PANELS, {}):
        frontend.async_remove_panel(hass, PANEL_PATH)
    if url := hass.data.pop(_LAUNCH_URL, None):
        frontend.remove_extra_js_url(hass, url)
