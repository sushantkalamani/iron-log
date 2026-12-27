# Iron Log

A minimalist, mobile-first workout tracker that runs entirely in your browser. Log sets, track progress, and review history — no accounts, no servers required.

**Live app:** https://sushantkalamani.github.io/iron-log/

## Features

### Logging
- **Templates for common splits** — Legs, Back + Biceps, Chest + Triceps, Shoulders + Arms, Upper Strength, Cardio / Mobility, Full Body, Rest Day. Pick a day and its exercises load in.
- **"Last time" hints** — every exercise shows your previous sets and note, and the inputs use them as placeholders.
- **Fast set entry** — Add Set, Repeat Last, live set/rep/volume totals, and Undo when you delete a set or exercise.
- **Edit past sessions** from History; saving replaces the original.
- **Decimal-friendly inputs** — `7,5` and `7.5` both work, whatever your keyboard locale.

### History, Days and Stats
- **History** — sessions grouped by month, with expandable cards colour-coded by workout type.
- **Days (Training Split)** — rename days, change colours, reorder and edit default exercises and targets (sets × reps). Changes apply to future logs only.
- **Summary** — weekly sessions, consistency heatmap and streak, training volume, per-exercise progression chart (top weight or estimated 1RM, drag to scrub), personal records, sessions by type and a monthly breakdown.

### Data
- **Local-first storage** — everything lives in `localStorage` on your device.
- **Optional GitHub sync** — bring your own private data repo (e.g. `your-username/iron-log-data`) and a fine-grained GitHub token limited to it; every save syncs automatically, and routine edits committed to `data/plans.json` pull in on open.
- **Backup / restore to file** (JSON) and **export to spreadsheet** (CSV).

### Native-feeling on iPhone and Android
- **Installable PWA** with a proper app icon and web manifest (Add to Home Screen on iOS, Install app on Android).
- **Full-screen app shell** — tab bar and header stay anchored on iPhone home-screen apps (no mid-screen bars or dead taps after launch, rotation or the keyboard closing), with notch and home-indicator safe areas respected.
- **No accidental zoom** — every text field is at least 16px, so iOS doesn't zoom in when you tap one.
- **44px+ touch targets**, Apple-style bottom sheets, reduced-motion, reduced-transparency and increased-contrast support.
- **Rolls over to today** when you reopen the app the next day without having entered anything.
- Tested from 320px (iPhone SE) to 430px (Pro Max / large Android) wide, plus landscape.

## Usage

Open the site in a browser. On iPhone, tap Share → **Add to Home Screen**; on Android, use **Install app** from the browser menu.

> **Updating the Home Screen icon:** iOS only fetches the icon when the app is added. To pick up a new icon, back up first (cloud or file), delete the Home Screen app, re-add it from Safari, then restore.

### Data

- **Local:** stored under `ironlog:sessions:v1` and `ironlog:plans:v1` in `localStorage`.
- **GitHub sync (optional):** create a private repo for your data (e.g. `your-username/iron-log-data`) and a fine-grained GitHub token limited to that repo (Contents read/write only). Then open **Data & Backup** (sliders icon, top right, or the link at the bottom of Summary), paste the token, and enter your data repo as `owner/repo` (optionally `owner/repo@branch` for testing). The token stays on your device; nothing is shared with anyone else's repo. First sync uploads this device's history and verifies it by re-reading; later syncs union-merge sessions by id (never replace), with tombstones for deletions. Data layout in the private repo: `data/sessions-YYYY.json`, `data/plans.json`, `data/meta.json`.
- **Editing the routine externally:** commit `data/plans.json` with `revision` bumped, `updatedAt` set, `updatedBy` noted, plan `id`s preserved, and `updatedAt` stamped on changed plans. The app pulls it on open/foreground; if the device has unsynced routine edits, per-plan timestamps merge instead of clobbering.

## Project files

| File | Purpose |
|---|---|
| `index.html` | The whole app: HTML, CSS and JS |
| `manifest.webmanifest` | PWA manifest (name, colours, icons) |
| `apple-touch-icon.png` | 180×180 iOS Home Screen icon |
| `icon-192.png`, `icon-512.png` | Android / PWA icons (512 is also the maskable icon) |
| `icon.svg` | Icon master — edit this and re-export the PNGs |

## Tests

```bash
node tests/sync-core.test.mjs
node tests/sync-integration.test.mjs
node tests/sheet-geometry.test.mjs
```

## Running locally

No build step. Serve the folder with any static server:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` directly from disk works, but browsers may block storage there; use a server.

## Tech

- Vanilla HTML + CSS + JS, no framework, no dependencies.
- System fonts (SF Pro on Apple devices, Roboto on Android).
- Optional GitHub Contents API for private-repo sync.

## License

MIT
