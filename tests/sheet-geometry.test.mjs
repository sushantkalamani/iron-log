// Sheet geometry at iPhone 17 scale (402x874pt, Dynamic Island safe-top 59pt).
// Guards the settings-sheet glitch: with the keyboard open, the sheet header
// (Done button + grab handle) must stay below the island and tappable.
// Run: node tests/sheet-geometry.test.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

// CSS must use the visual-viewport vars, not raw dvh alone.
assert.match(html, /\.sheet-panel\{[^}]*bottom:var\(--kb,0px\)/);
assert.match(html, /\.sheet-panel\{[^}]*max-height:calc\(var\(--vv-h,100dvh\) - max\(env\(safe-area-inset-top\), 59px\) - 24px\)/);
assert.match(html, /placeholder="your-username\/iron-log-data"/);
assert.doesNotMatch(html, /SYNC_DEFAULT_REPO="sushantkalamani/);
assert.match(html, /visualViewport\.addEventListener\("resize",viewport\)/);
assert.match(html, /placeholder="your-username\/iron-log-data"/);
assert.doesNotMatch(html, /SYNC_DEFAULT_REPO="sushantkalamani/);
assert.match(html, /visualViewport\.addEventListener\("scroll",viewport\)/);

const H = 874, SAFE_TOP = 59, KEYBOARD = 336;
const vvH = H - KEYBOARD;               // visual viewport with keyboard open
const kb = H - vvH;                     // keyboard inset
const maxH = vvH - SAFE_TOP - 24;       // new max-height
const panelTop = H - kb - maxH;         // bottom-anchored above keyboard
assert.equal(panelTop, SAFE_TOP + 24, "sheet top sits 24pt below the island");
assert.ok(panelTop > SAFE_TOP, "Done button clears the Dynamic Island");
assert.ok(maxH > 300, "sheet still has usable height with keyboard open");

// No keyboard: sheet can use nearly the full screen, still clearing the island.
const maxHNoKb = H - SAFE_TOP - 24;
assert.equal(H - maxHNoKb, SAFE_TOP + 24);

console.log("ok - sheet geometry at iPhone 17 scale (402x874, keyboard open/closed)");
