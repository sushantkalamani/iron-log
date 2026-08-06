# Iron Log

A minimalist, mobile-first workout tracker that runs entirely in your browser. Log sets, track progress, and review history — no accounts, no servers required.

**Live app:** https://sushantkalamani.github.io/iron-log/

## Features

- **Single-file PWA** — the whole app is one `index.html`. Installable on iOS/Android, works offline.
- **Templates for common splits** — Legs, Back + Biceps, Chest + Triceps, Shoulders + Arms, Upper Strength, Cardio, Full Body, Rest Day. Fully editable.
- **Fast set entry** — pick a day type, weights and reps auto-populate from the template, tap to add sets.
- **History view** — grouped by date, expandable cards with color-coded workout types.
- **Progress view** — per-exercise trends: top set, estimated 1RM, and volume over time.
- **Local-first storage** — all data lives in `localStorage`. Nothing leaves your device by default.
- **Optional cloud sync** — bring your own JSONBin.io key + bin ID to sync across devices.
- **Import/export JSON** — full backup and restore.

## Usage

Just open the site in a browser. On mobile, use "Add to Home Screen" to install as a PWA.

### Data

- **Local:** stored under `ironlog:sessions:v1` and `ironlog:plans:v1` in `localStorage`.
- **Cloud (optional):** enter a [JSONBin.io](https://jsonbin.io) master key and bin ID in the Settings tab. Sync is triggered on every save.

### Templates

Edit day plans (name, color, default exercises, target sets × reps) in the Plans tab. Changes apply to future logs; past sessions are unaffected.

## Running locally

No build step. Serve the file with any static server:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Or just double-click `index.html`.

## Tech

- Vanilla HTML + CSS + JS, no framework.
- Google Fonts (Oswald + Inter).
- Optional JSONBin.io for cloud sync.

## License

MIT
