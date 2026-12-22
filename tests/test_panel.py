"""The sidebar page: what it is given, what it may call, and when it is shown."""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

from custom_components.thermo import panel
from custom_components.thermo.const import CONF_CLIMATES, CONF_OUTDOOR, CONF_PANEL_ENABLED, CONF_PRICE

WWW = Path(panel.__file__).parent / "www"
SCRIPT = (WWW / "thermo-panel.js").read_text(encoding="utf-8")


async def setup(hass, entry):
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()


async def test_panel_is_added_with_only_the_chosen_rooms(hass, house, entry, frontend):
    add, _ = frontend
    await setup(hass, entry)
    add.assert_awaited_once()
    kwargs = add.await_args.kwargs
    assert kwargs["frontend_url_path"] == "thermo"
    assert kwargs["webcomponent_name"] == "thermo-panel"
    assert kwargs["module_url"].startswith("/thermo_static/thermo-panel.js?v=")
    assert kwargs["require_admin"] is False
    assert kwargs["config"] == {"climates": ["climate.bedroom", "climate.downstairs"]}
    hass.http.async_register_static_paths.assert_awaited_once()


async def test_bad_ids_are_dropped(hass, house, entry, frontend):
    add, _ = frontend
    hass.config_entries.async_update_entry(entry, options={
        CONF_CLIMATES: ["climate.bedroom", "switch.boiler", "climate.bedroom", "climate.x;y"],
        CONF_OUTDOOR: "sensor.outdoor",
        CONF_PRICE: "climate.not_a_sensor",
    })
    await setup(hass, entry)
    assert add.await_args.kwargs["config"] == {"climates": ["climate.bedroom"], "outdoor": "sensor.outdoor"}


async def test_works_without_the_front_end(hass, house, entry):
    await setup(hass, entry)
    assert entry.state.name == "LOADED"


async def test_panel_can_be_turned_off_and_is_removed_on_unload(hass, house, entry, frontend):
    add, remove = frontend
    await setup(hass, entry)
    hass.data["frontend_panels"]["thermo"] = object()
    hass.config_entries.async_update_entry(entry, options={**entry.options, CONF_PANEL_ENABLED: False})
    await hass.async_block_till_done()
    remove.assert_called()
    assert add.await_count == 1
    assert await hass.config_entries.async_unload(entry.entry_id)


def test_script_only_calls_climate_services_on_its_own_rooms():
    services = set(re.findall(r'_call\("(\w+)", "(\w+)"', SCRIPT))
    assert services == {
        ("climate", "set_preset_mode"), ("climate", "set_hvac_mode"),
        ("climate", "set_temperature"),
    }
    assert 'domain !== "climate" || !ids.every((i) => this.climates.includes(i))' in SCRIPT
    assert "innerHTML" in SCRIPT and "esc(" in SCRIPT


def test_static_files_exist():
    for name in ("app.html", "app.webmanifest", "apple-touch-icon.png", "icon-512.png"):
        assert (WWW / name).is_file()
    manifest = json.loads((WWW / "app.webmanifest").read_text())
    assert manifest["start_url"] == "/thermo_static/app.html"


def test_translations_match_strings():
    base = Path(panel.__file__).parent
    strings = json.loads((base / "strings.json").read_text())
    keys = lambda d, p="": {p + k for k, v in d.items() if not isinstance(v, dict)} | {
        x for k, v in d.items() if isinstance(v, dict) for x in keys(v, p + k + ".")}
    for lang in ("en", "fi"):
        assert keys(json.loads((base / "translations" / f"{lang}.json").read_text())) == keys(strings)


def test_daily_average_low_and_high_are_labelled_in_both_languages():
    for key in ("today: \"", "avg: \"", "low: \"", "high: \""):
        assert SCRIPT.count(key) == 2, key
    assert "_dailyStats(id" in SCRIPT


def test_cards_use_the_thermostat_name_not_the_area():
    assert "this._hass.areas" not in SCRIPT
    assert "st.attributes.friendly_name" in SCRIPT


async def test_home_screen_launcher_is_loaded_with_the_panel_and_removed_with_it(hass, house, entry, frontend):
    add_js, remove_js = hass.data["thermo_test_js"]
    await setup(hass, entry)
    add_js.assert_called_once()
    url = add_js.call_args.args[1]
    assert url.startswith("/thermo_static/app-launch.js?v=")
    hass.data["frontend_panels"]["thermo"] = object()
    assert await hass.config_entries.async_unload(entry.entry_id)
    remove_js.assert_called_with(hass, url)


def test_launcher_only_acts_in_the_marked_home_screen_app():
    launcher = (WWW / "app-launch.js").read_text(encoding="utf-8")
    app = (WWW / "app.html").read_text(encoding="utf-8")
    assert 'localStorage.setItem("thermo-app", "1")' in app
    assert 'getItem("thermo-app") === "1"' in launcher
    assert "if (!standalone || !marked) return;" in launcher
    assert "auth_callback" in launcher


def test_the_shared_style_is_the_agreed_copy():
    """home.css comes from the koti repo: change it there first, then here with its checksum."""
    style = (Path(panel.__file__).parent / "www" / "home.css").read_bytes()
    assert hashlib.sha256(style).hexdigest() == "34938ac61c3ca35154151a8bdaf5f1ec7c86387cfbc06828973e93fff4cc8a4b"


def test_no_second_menu_bar_inside_koti():
    script = (Path(panel.__file__).parent / "www" / "thermo-panel.js").read_text(encoding="utf-8")
    assert ":host([embedded]) .bar { display: none; }" in script


def test_page_is_registered_as_soon_as_its_file_has_loaded():
    """Home Assistant does not wait for a top-level await: a page not yet registered then stays blank."""
    script = (Path(panel.__file__).parent / "www" / "thermo-panel.js").read_text(encoding="utf-8")
    assert not [line for line in script.splitlines() if re.match(r"(?:(?:const|let|var|export)\b.*=\s*)?await\b", line)]
    # the one background load, which tries again when the phone has no connection
    assert "(async () => {\n  for (let n = 0; !HOME_CSS; n++) {" in script
