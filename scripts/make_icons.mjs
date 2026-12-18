// Renders the toolbar and store icons from the Compass logo with headless Chrome.
// Run: node scripts/make_icons.mjs (needs Google Chrome at CHROME or /usr/bin/google-chrome).
//
// The logo is the flat mark Ben supplied on 2026-12-18: a forest-green "C", a green compass
// needle and four green signal arcs on a transparent background (no tile). The paths below
// were fitted to that image so every size renders crisp from vectors instead of resampling.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const FOREST = "#014b3e", GREEN = "#02d866";
const C = "M101.09 21.39A56.2 56.2 0 1 0 101.09 89.81L87.04 77.52A35.2 35.2 0 1 1 87.04 33.68Z";
const NEEDLE = "M76 41L53.5 49L46 70.5L67.5 62Z";
const ARCS = "M86.48 45.97A20.4 20.4 0 0 1 86.48 65.23M93.35 41.25A28.7 28.7 0 0 1 93.35 69.95M99.96 36.71A36.7 36.7 0 0 1 99.96 74.49M106.65 32.11A44.8 44.8 0 0 1 106.65 79.09";
// At 16 px four thin arcs blur together, so draw three bolder ones over the same span.
const ARCS_16 = "M88.79 45.88A22.5 22.5 0 0 1 88.79 65.32M98.02 39.55A33.6 33.6 0 0 1 98.02 71.65M107.12 33.30A44.6 44.6 0 0 1 107.12 77.90";

const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-1 -3 118 118">
  <path d="${C}" fill="${FOREST}"/>
  <path d="${NEEDLE}" fill="${GREEN}"/>
  <path d="${size <= 16 ? ARCS_16 : ARCS}" fill="none" stroke="${GREEN}" stroke-width="${size <= 16 ? 7 : 4.5}" stroke-linecap="round"/>
</svg>`;

const out = new URL("../public/icons/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const size of [16, 32, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(size)}</body></html>`);
  await page.locator("svg").screenshot({ path: `${out}icon-${size}.png`, omitBackground: true });
  await page.close();
}
await browser.close();
console.log("icons written to", out);
