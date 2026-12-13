// Renders the toolbar and store icons from the Compass logo with headless Chrome.
// Run: node scripts/make_icons.mjs (needs Google Chrome at CHROME or /usr/bin/google-chrome).
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const FOREST = "#014b3e", GREEN = "#02d866";
// 16 px drops the signal arcs: they turn to mush at that size.
const svg = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48">
  <rect width="48" height="48" rx="11" fill="${FOREST}"/>
  <g transform="translate(${size <= 16 ? "2.5 0" : "0 0"})">
  <path d="M32.6 13.4A15 15 0 1 0 32.6 34.6" fill="none" stroke="#fff" stroke-width="${size <= 16 ? 8 : 7}"/>
  <path d="M27.5 16.5 24.6 26.6 16.5 31.5 19.4 21.4Z" fill="${GREEN}"/>
  ${size <= 16 ? "" : `<path d="M34.8 20.8A5 5 0 0 1 34.8 27.2M37.1 18.9A8 8 0 0 1 37.1 29.1M39.4 16.9A11 11 0 0 1 39.4 31.1" fill="none" stroke="${GREEN}" stroke-width="1.8" stroke-linecap="round"/>`}
  </g></svg>`;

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
