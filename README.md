# Thermo: house heating

A Home Assistant integration that adds a **Heating** page to the sidebar. One page shows
every room's temperature and lets you set it. It is built the same way as the Optima car
app (Eberspächer integration): a front-end panel inside Home Assistant, plus a home-screen
web app for the phone.

![icon](custom_components/thermo/brand/icon.png)

## What the page does

- **House summary**: average indoor temperature, outdoor temperature and electricity price
  (both optional), and how many rooms are heating right now.
- **Whole house**: one tap sets every room to Eco, Home, Boost or Manual. It shows the
  presets that all the rooms support.
- **Each room**: current temperature and humidity, today's average, low and high since midnight, Heating / At temperature / Off, a
  − / + control for the target (0.5° per tap, sent once you stop tapping), preset chips
  showing each preset's temperature (Eco 19°, Home 22°…), a window-open warning, a
  24-hour chart of room temperature against the target, and on / off.
- Designed in the style of Apple's Home app: frosted-glass header, a round thermostat dial
  per room (the arc fills to the target, the dot marks the room temperature), iOS-style
  segmented controls for presets, and soft rounded cards.
- Light and dark mode follow your Home Assistant theme. Finnish and English follow your
  Home Assistant language.

## Security

The page runs inside Home Assistant's own page with your normal login. It has no server,
port or password of its own. It is handed only the thermostats and sensors you choose, and
it can call only `climate.*` services on those thermostats.

## Install

1. In HACS, open *Custom repositories* and add `https://github.com/Jameshooper/thermo` as an
   *Integration*. Install **Thermo house heating** and restart
   Home Assistant.
   *Without HACS:* copy `custom_components/thermo` into `/config/custom_components/` and
   restart.
2. Go to *Settings › Devices & services › Add integration › Thermo house heating*.
3. Choose the rooms. The form suggests every thermostat that reports a room temperature,
   **except** radiator valves that a room thermostat (Better Thermostat) already drives.
   Setting those valves directly fights the room thermostat.
4. Optionally choose `sensor.netatmo_outdoor_temperature` for outside and a Nord Pool price
   sensor for price.

**Heating** appears in the sidebar. To change the rooms later, or hide the page, use
*Configure* on the integration.

## On the phone (home-screen app)

Open `https://<your-home-assistant>/thermo_static/app.html` in Safari, tap **Share › Add to
Home Screen**. The **Heating** icon then opens straight to the page.

## Look

The page shares its look with Koti and the other home apps through `www/home.css`, and follows
Home Assistant's light or dark mode. Inside Koti it leaves out its own menu bar. Change
`home.css` in the koti repo first, then copy it here and update the checksum in the tests.

## Development

```
pip install -r requirements_test.txt
pytest
```

CI runs pytest, hassfest and the HACS check on every push.
