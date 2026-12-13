/**
 * End-to-end check of the built extension in real Chrome (run `npm run e2e`, after `npm run build`).
 * Serves the reader fixtures locally, maps real shop hostnames to that server, loads dist/ as an
 * unpacked extension and opens the popup against each shop tab.
 * Test-only changes: the copy of dist/ gets <all_urls> host access, because activeTab is only
 * granted by a real click on the toolbar icon. The shipped manifest is unchanged.
 */
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const fixtures = join(root, "src/reader/fixtures");
const dist = mkdtempSync(join(tmpdir(), "ccc-dist-"));
cpSync(join(root, "dist"), dist, { recursive: true });
const manifest = JSON.parse(readFileSync(join(dist, "manifest.json"), "utf8"));
writeFileSync(join(dist, "manifest.json"), JSON.stringify({ ...manifest, host_permissions: ["<all_urls>"] }));

const server = createServer((req, res) => {
  const file = join(fixtures, new URL(req.url, "http://x").pathname.replace(/[^\w.-]/g, ""));
  if (!existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const hosts = ["www.pcexpress.ca", "www.walmart.ca", "www.costco.ca", "www.lcbo.com", "www.tentree.ca", "www.mlb.com", "www.example-store.com"];

const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "ccc-profile-")), {
  // Needs Chrome for Testing or Chromium: branded Chrome ignores --load-extension.
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  headless: true,
  args: ["--headless=new", "--no-sandbox", "--no-proxy-server", `--disable-extensions-except=${dist}`, `--load-extension=${dist}`,
    "--host-resolver-rules=" + hosts.map((h) => `MAP ${h} 127.0.0.1:${port}`).join(", ")],
  viewport: { width: 360, height: 580 },
});
const errors = [];
let failed = 0;
const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
const id = new URL(sw.url()).host;

async function popup(path = "") {
  const pop = await ctx.newPage();
  pop.on("pageerror", (e) => errors.push(String(e)));
  pop.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await pop.goto(`chrome-extension://${id}/popup.html${path}`);
  await pop.waitForSelector(".screen.on");
  return pop;
}
async function onShop(url) {
  const shop = await ctx.newPage();
  await shop.goto(url);
  const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id, url);
  return popup(`?tabId=${tabId}`);
}
// SHOTS=/some/dir saves a screenshot at each step, for PRs and the store listing.
const shot = async (p, name) => process.env.SHOTS && p.screenshot({ path: join(process.env.SHOTS, `${name}.png`) });
const screen = (p) => p.getAttribute(".screen.on", "id");
const text = async (p, sel) => ((await p.textContent(sel)) ?? "").replace(/\s+/g, " ").trim();
async function test(name, fn) {
  try { await fn(); console.log("  ok", name); } catch (e) { failed++; console.log("  FAIL", name, "\n   ", e.message); }
}

const W = (port) => `http://${port}`;
console.log("e2e: extension", manifest.version, "fixtures on port", port);

await test("first run: welcome, add three cards, preview, recommend", async () => {
  const p = await popup();
  assert.equal(await screen(p), "welcome");
  await p.click("text=Add my cards");
  for (const q of ["Cobalt", "PC World Elite", "Wealthsimple Visa Infinite+"]) {
    await p.fill("input[type=search]", q);
    await p.locator("li.pick").first().click();
  }
  await p.click("text=Continue");
  assert.equal(await screen(p), "preview");
  await shot(p, "preview");
  assert.match(await text(p, "#preview"), /Grocery.*American Express Cobalt/);
  await p.click("text=Done");
  assert.equal(await screen(p), "recommend");
  const stored = (await sw.evaluate(() => chrome.storage.local.get(null)))["ccc:state:v1"];
  assert.equal(stored.wallet.length, 3);
});

// Pin the wallet so the rest doesn't depend on search results.
await sw.evaluate(() => chrome.storage.local.set({ "ccc:state:v1": {
  wallet: ["american-express-cobalt-card", "pc-world-elite-mastercard", "wealthsimple-visa-infinite-card"],
  defaultCard: "wealthsimple-visa-infinite-card", quiet: true } }));

await test("PC Express: Loblaw store, no Amex, PC World Elite wins", async () => {
  const p = await onShop(`${W("www.pcexpress.ca")}/grocery-delivery.html`);
  assert.equal(await screen(p), "recommend");
  assert.match(await text(p, ".merchant .m"), /PC Express.*Matched.*Grocery/);
  assert.equal(await p.inputValue(".amount input"), "16.56");
  assert.match(await text(p, ".best .top"), /PC World Elite/);
  assert.match(await text(p, ".ranked.off"), /Cobalt.*doesn't take Amex/);
  await shot(p, "pcexpress");
});

await test("Walmart: all other, explains why", async () => {
  const p = await onShop(`${W("www.walmart.ca")}/walmart-cart.html`);
  assert.match(await text(p, ".merchant .m"), /Walmart.*All other/);
  assert.match(await text(p, "#recommend"), /discount store/);
  assert.equal(await p.inputValue(".amount input"), "14.93");
});

await test("Costco: Amex set aside", async () => {
  const p = await onShop(`${W("www.costco.ca")}/grocery-delivery.html`);
  assert.match(await text(p, ".merchant .m"), /Warehouse clubs/);
  assert.match(await text(p, ".ranked.off"), /Cobalt.*doesn't take Amex/);
  assert.doesNotMatch(await text(p, ".best .top"), /Cobalt/);
  await p.evaluate(() => document.querySelector(".body").scrollTo(0, 9999));
  await shot(p, "costco");
});

await test("unknown store: asks, then remembers; subtotal note", async () => {
  let p = await onShop(`${W("www.tentree.ca")}/shopify-cart-subtotal.html`);
  assert.equal(await screen(p), "confirm");
  await p.click("button[role=radio]:has-text('All other')");
  await p.click("text=Show my best card");
  assert.match(await text(p, "#recommend"), /Using the subtotal/);
  p = await onShop(`${W("www.tentree.ca")}/shopify-cart-subtotal.html`);
  assert.equal(await screen(p), "recommend");
  assert.match(await text(p, ".merchant .m"), /Saved/);
});

await test("US store: USD, FX fee taken off, no-FX card wins", async () => {
  const p = await onShop(`${W("www.example-store.com")}/us-store.html`);
  if ((await screen(p)) === "confirm") await p.click("text=Show my best card");
  assert.equal(await p.inputValue(".amount select"), "USD");
  assert.match(await text(p, ".best .top"), /Wealthsimple/);
});

await test("quiet mode: tiny gain keeps the default card", async () => {
  await sw.evaluate(() => chrome.storage.local.set({ "ccc:state:v1": {
    wallet: ["avion-visa-infinite-rbc", "wealthsimple-visa-infinite-card"], defaultCard: "wealthsimple-visa-infinite-card",
    quiet: true, lastCategory: "travel", lastTotal: 40 } }));
  const p = await popup();
  await shot(p, "quiet");
  assert.match(await text(p, ".best"), /Your default is fine.*Wealthsimple.*Not worth switching/);
});

await test("no console errors", async () => assert.deepEqual(errors, []));

await ctx.close();
server.close();
console.log(failed ? `e2e: ${failed} failed` : "e2e: all passed");
process.exit(failed ? 1 : 0);
