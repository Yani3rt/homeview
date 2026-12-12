# Solarium integration review

**Browser checks complete. Physical frame sign-off pending.** The [README](../README.md) shows the running interface with sample data, not mockup backgrounds.

## What changed from the reference

- The 16:10 layout gives the horizon more vertical space than the 16:9 reference. The dock has larger labels and touch areas. More opens secondary screens from the Home dock, just left of Setup.
- The sun stays at the center of Home. Nearby events share a count; Calendar switches to a scrolling list for overlapping appointments. A completed timer and a weather warning can both be opened.
- Tonight shows only supplied durations and servings. The cooking indicator follows steps, not estimated cooking times. Smart Home uses configured sections and devices. Camera requires a decoded frame and delivery confirmation before showing Live.
- Night is a separate clock. Standby still rotates scheduled faces. The Setup arc dims the Standby image, not the backlight. Secondary screens such as Today and Music keep their existing layouts.

## Browser checks

Headless Chromium at 1280×800 and 1920×1080, with a temporary home configuration, sample calendar and forecast, simulated Home Assistant, local video and test meals. The browser used Tokyo time and the home used New York time. No household services were controlled.

- Visited Home, Weather, Calendar, Timer, Tonight, Meals, Shopping, Smart Home, Camera, Night and Setup. Checked return paths, dock hit areas, alert and timer actions, a dense agenda, search focus, secondary menu routes, a remote open command, reduced motion and unavailable APIs. The local camera returned to zero viewers after leaving.
- Loaded the previous Home, Calendar and Standby pages, replaced their files with backdated builds without clearing Chromium’s cache, then navigated again. The HTML refreshed, all three requested the same shared revisions, and unchanged assets returned 304.
- At 1280×800, advanced the browser clock through one minute of inactivity and **30 simulated minutes in Standby** with 15-second face intervals and a server clock 48 seconds ahead. Counted 601 state requests and 31 frame requests including initial loads. At 15-second samples, at most two slides were attached; the peak was 281 DOM elements in each five-minute window. The timer matched the simulated deadline, showed Done on wake and polling resumed at the normal cadence. This does not measure WebView memory, frame rate or real network latency.

Run the offline suite from the repository root:

```sh
FAKE_REMINDCTL="$PWD/scripts/fake_remindctl.py" .venv/bin/python -m unittest discover -p 'test_*.py'
```

## Pending on the physical frames

- [ ] Upgrade without clearing the cache. Check fonts, contrast, touch targets and motion at viewing distance on both displays. Check the soft keyboard during search.
- [ ] On the 10-inch Android 6 / WebView 106 frame, leave Camera for Standby, verify the viewer disconnects, and monitor memory and poll frequency for 30 real minutes. Wake and compare a running timer with the server.
- [ ] Check the scheduled Night transition, wake and return behavior. With permission, verify the household camera reconnects after a network interruption and controls reflect real device state.
