# HomeView design kit (frame/hv/)

Solarium is the design contract for the launcher, Weather, Calendar, Timer, Tonight, Meals, Shopping, Smart Home, Camera, Night and Setup. The shared limits below apply to every page.
Screens not yet migrated use the original HomeView kit below.

## Solarium

- Mark the page with `<html data-solarium>` and `<body class="solarium" data-wall="off">`.
  A Glass preference must not change this surface. Use `HV.solariumShell({active:…})`
  for the dock, not `HV.chrome()`. Fill the returned action slot with page-specific content.
- Sky (`minmax(0, 1fr)`, ~85%): a static parchment, peach, terracotta and slate gradient.
  Dock (`--dock-h: max(96px, 15vh)`, ~15%): warm black, with fine vertical separators and
  outline icons. Keep the 5.2vw outer margin. Use SF Rounded (`var(--sfr)`) for clocks
  and large numeric readouts, and SF Pro (`var(--sf)`) for text. Keep the time and
  temperature light and smaller labels regular.
- Home: the clock opens Today, forecast opens Weather, the arc opens Calendar and the sun
  opens Timer. The timeline is scoped to today’s timed appointments only: the left `-1h`
  tail shows a recent or in-progress event and the right side shows up to five appointments
  in the next six hours.
  Cluster closely spaced events into an overflow count without shifting their times.
  On Home only, place More at the end of the dock. It opens Setup, the secondary screens, and the confirmed Sleep Mode action.
  The Home dock’s left summary slot (beside Shopping) shows Family calendar events — preferring any active all-day event today, otherwise the next future day with Family events (with all-day events taking precedence over timed events on that day, showing the first title plus a `+N` chip when multiple all-day events share the day) — and opens Calendar directly to that day’s sheet.
- On Home the horizon keeps the symmetric Solarium.point() wave, with the sun at 22vw (today’s timed events only: -1h past/in-progress tail on the left, up to five appointments in the next six hours on the right) and the circular Tonight dinner orb at 92vw.
  The marker layer must have the full dimensions of the orbit, including during transitions.
- Detail pages pass a title and optional minute-change callback to the shell for the back
  link, clock, finished timers and weather alerts. Don’t add a second clock or status poll.
  Keep “Done” ahead of the timer label so truncation never hides the status. Check the
  longest names with an alert present, not just in isolation.
  Calendar shows events in sequence, not to scale, and switches to a list when appointments
  overlap or exceed three.
- Weather uses `HV.solariumHeader()` without the shortcut dock. Its 25vh footer holds the
  seven-day forecast and conditions. Keep the six-hour pages on native scroll snap, preserve
  the active page on refresh and use home wall hours. Use hourly rain probability even for
  Now, not the day's maximum. Select a date in place. The temperatures, hourly
  arc and conditions are readouts, not buttons. Tide details stay in the tide strip.
  Future dates open at 6 AM with their own NOAA curve, sunrise, sunset and peak wind/UV.
  Today returns to the live timeline, rolling tide window and current readings.
- Timer: the lit arc is the fraction remaining and the sun marks its endpoint. Reuse
  `HV.timers()` for deadline order and `HV.timerInfo(t)` for status and countdowns.
  A paused timer has `ends: null` and a frozen `remaining`; never compare null to a time.
  Interpolate the digits locally but confirm completion against the shared server snapshot.
- Kitchen pages share `kitchen.css`. Use a circular photo with a plate fallback, and show
  servings and duration only if supplied. In cooking mode the sun tracks the step number;
  reuse the plate and keep the frame awake until the user exits.
- Meals uses the header with recipe search and a shorter meal-only footer, without
  Quick access. Size the plates against the scroll area so two rows fit. Center up to
  four results and put a single recipe beside its name. Categories scroll independently;
  keep Surprise me outside the rail.
- Shopping: the sun marks the completed fraction, including items hidden in Completed.
  The list scrolls independently of the dock. Move rows only after a successful write.
- Smart Home: use the configured sections, never infer rooms from names. Bind delayed
  writes to the entity ID, not the selected section. The dial follows a thermostat’s
  reported range or the number of available toggle devices on. Scenes are explicit.
- Camera: fill the screen with one unfiltered native MJPEG image while visible. Float
  the back link, status and camera selectors over the feed without a dock. Require a decoded picture and
  matching per-viewer delivery status to show Live. Release the feed when hidden.
- Night has no dock. The single-stroke numerals and crescent sit on a fixed dark sky;
  shift the foreground every four minutes. Preserve the schedule exit and the return
  destination for previews. Only show a future sunrise from fresh home-local data.
- Setup, idle navigation and Standby share `HV.idleCfg`. Save through `HV.saveIdle`.
  The arc has three real shade stops (0/30/60%); never imply that it changes hardware
  brightness. The display name and idle settings are local, Household edits are shared.
- Motion is finite and limited to opacity and transforms; only a completed timer may pulse.
  Honor reduced motion. No continuous ambient repaint or re-creation of the SVG on a tick.

## The two frames

| | 10-inch | 15-inch |
|---|---|---|
| Size | 1280x800 | 1920x1080 |
| Browser | Android 6, WebView 106, 1 GB RAM, weak CPU | Android, ~1 GB RAM |
| Viewed from | 1-4 m, standing, often cooking | same |

Size everything in `vh`/`vw` (or `clamp()` with vh) so one page fits both. Check both sizes.

## Hard limits (the 10-inch's WebView)

- ES5 JavaScript: `var`, `function`. No arrow functions, template literals, `let`/`const`, `?.`, `??`, classes.
- No `backdrop-filter`, no `filter: blur()`, no 8-digit hex, `rgba()` only.
- Animate only `opacity` and `transform`. No layout animation, no infinite animations except a done-timer pulse.
- No text smaller than 15 px on the 10-inch (about 1.9vh). Touch targets at least 64 px (8vh).
- Keep the DOM small; no libraries, no frameworks. Poll JSON with `HVJson` (ETag/304) from `/frame/shared/cond.js`.
- All times in the home time zone (config.json `timezone`) through `HV.local()` / `HV.hm()`; never `new Date().getHours()`.

## Original kit: other screens

- **Type:** SF Pro (`var(--sf)`) for text, SF Rounded (`var(--sfr)`) for numbers, clocks and big display
  type. Weights 400/600/700 (300 only for one hero number per screen). Tight letter-spacing on large type
  (-0.03em). Tabular numbers (`.tnum`) wherever digits change.
- **Type scale (vh):** hero 18-40, title 6.5, headline 4.4, body 3.4, caption 2.6 (min 1.9).
- **Color:** light grouped background `--bg` with white `--card`s for daytime information screens;
  black/`--night-2` for clocks, timers, Standby and night; photos full-bleed. One accent per screen.
  System colors only (`--orange --red --yellow --green --blue --lav`). Calendar colors come from
  config.json (`HV.calColor(key)`).
- **Shape:** continuous big corners (`--r-lg` cards, `--r-xl` sheets, pills for buttons). No borders on
  cards; a hairline shadow at most. No gradients except photos, weather skies and the thermostat tile.
- **Glass:** faked: `rgba(255,255,255,.2)` fill + 1px `rgba(255,255,255,.28)` border over photos.
- **Icons:** simple inline SVG line icons, 2px stroke, round caps. Never emoji.
- **Words:** short, sentence case, American English.

## Layout and navigation

- No permanent top bar. Each non-Solarium screen gets `HV.chrome()`: a clock chip and a Standby chip top-right,
  running-timer pills at the bottom. Screens below the Home launcher add a **Back chip top-left**
  (`HV.back(label)`, goes to `/frame/hv/` unless given a URL).
- **Information density:** every screen answers its question at a glance from 3 m in the hero, then gives
  the details people actually use in a second row. An empty area larger than a quarter of the screen is a
  bug. If data is missing, say what is missing in one line; never show a blank card.
- Sheets (detail, pickers) slide up from the bottom, white, `--r-xl` top corners, with a Close pill.

## Building blocks (in hv.css)

`.hv-screen` (padded page), `.hv-title` / `.hv-sub`, `.hv-grid` (2-4 columns), `.hv-card`,
`.hv-card.dark`, `.hv-row` (list row: color bar, title, trailing value), `.hv-pill` / `.hv-pill.primary`,
`.hv-chip`, `.hv-stat` (big number + label), `.hv-sheet`, `.hv-empty`. Use them; add page CSS only for
what is unique to the page.

## Data you can use (GET, all through HVJson)

- `/frame/hv/config.js` — `window.HV_CONFIG` (`HV.cfg`): home name, time zone, place, units, calendars, timers
- `/api/frame` — weather (now, hourly `hours24`, 7-day `days`), `aqi`, `calendar_events`, `calendars`
- `/api/meals/plan`, `/api/meals/recipe?id=`, `/api/meals/search?q=`, `/api/meals/browse?category=`,
  `/api/meals/categories`, `/api/meals/random`, `/api/meals/shopping?days=` (see meals_api.py)
- `/api/frame/music` (Sonos), `/api/frame/spotify/*`, `/api/frame/photos`, `/api/hv/state` (timers), `/api/hv/wallpapers`

Writes: `/api/hv/timer`, `/api/hv/command`, `/api/meals/plan`, `/api/meals/shopping`, `/api/frame/music`,
`/api/frame/spotify/play|control`. Every POST needs a same-origin `Origin` header; on an error show
`HV.toast()` with the message and revert.

## Checking a page

Headless Chrome (or Playwright) against `http://<server>:8806/...` at 1280x800 and 1920x1080; look at
the PNGs. Then check: no JS errors, every .js parses as ES5 (acorn with `ecmaVersion: 5`), and every
number on screen matches the API it came from.

Keep one `?v=` revision per static script and stylesheet across **all** entry pages,
including Standby and the original kit. Bump every reference when changing the file.
HTML always refreshes on navigation; unmodified assets can revalidate with 304. Leave
the server-generated `config.js` unversioned. Run `test_server` and repeat the
[frame checks](../../docs/solarium-review.md#pending-on-the-physical-frames) before release.
