/**
 * Golden cases: hand-checked answers on the real catalogue (dataset v0.2.0, Dec 12, 2026).
 * Each expected number is worked out in the comment beside it. If the dataset changes a
 * rate on purpose, update the comment and the number together.
 */
import { describe, expect, it } from "vitest";
import catalogueJson from "../data/catalogue.json";
import { bestByCategory, domainMatches, earnFor, recommend, worthSwitching } from "./engine";
import type { Catalogue, Purchase, ValueSettings } from "./types";

const cat = catalogueJson as unknown as Catalogue;
const bench: ValueSettings = { preset: "benchmark", custom: {} };
const COBALT = "american-express-cobalt-card";
const PC = "pc-world-elite-mastercard";
const WS = "wealthsimple-visa-infinite-card";
const WSP = "wealthsimple-visa-infinite-privilege-card";
const SCOTIA_GOLD = "scotiabank-gold-american-express-card";
const NEO_SHOP = "neo-world-elite-mastercard-shop";
const MBNA_PP = "mbna-rewards-platinum-plus-mastercard";
const CIBC_AERO = "cibc-aeroplan-visa-infinite-card";
const AVION = "avion-visa-infinite-rbc";
const BEN = [COBALT, PC, WS]; // sample wallet from the Compass Pass designs; WS is the default

const card = (id: string) => {
  const c = cat.cards.find((x) => x.id === id);
  if (!c) throw new Error(`missing ${id}`);
  return c;
};
const earn = (id: string, p: Purchase, v: ValueSettings = bench) => earnFor(card(id), p, cat, v).earn;
const order = (ids: string[], p: Purchase, def?: string, v: ValueSettings = bench) =>
  recommend(ids, p, cat, v, def).ranked.map((r) => r.card.id);

describe("single card earn", () => {
  it("Cobalt on $120 grocery = 5 x 1.7c = 8.5% = $10.20", () => {
    expect(earn(COBALT, { total: 120, category: "grocery" })).toBeCloseTo(10.2, 6);
  });
  it("Wealthsimple Visa Infinite on $120 grocery = 2% = $2.40", () => {
    expect(earn(WS, { total: 120, category: "grocery" })).toBeCloseTo(2.4, 6);
  });
  it("Cobalt on $48.60 dining = 8.5% = $4.131", () => {
    expect(earn(COBALT, { total: 48.6, category: "dining" })).toBeCloseTo(4.131, 6);
  });
  it("PC World Elite off-banner grocery = 10 pts x 0.1c = 1% = $1.20 on $120", () => {
    expect(earn(PC, { total: 120, category: "grocery" })).toBeCloseTo(1.2, 6);
  });
  it("RBC Avion travel $1,000 = 1.25 x 1.7c = 2.125% = $21.25", () => {
    expect(earn(AVION, { total: 1000, category: "travel" })).toBeCloseTo(21.25, 6);
  });
  it("zero total earns zero with pct 0", () => {
    const r = earnFor(card(COBALT), { total: 0, category: "grocery" }, cat, bench);
    expect(r.earn).toBe(0);
    expect(r.pct).toBe(0);
  });
});

describe("point valuation presets", () => {
  it("Simple values Membership Rewards at 1.0c: Cobalt $120 grocery = $6.00", () => {
    expect(earn(COBALT, { total: 120, category: "grocery" }, { preset: "simple", custom: {} })).toBeCloseTo(6, 6);
  });
  it("Travel maximizer values MR at 2.2c: $120 grocery = $13.20", () => {
    expect(earn(COBALT, { total: 120, category: "grocery" }, { preset: "maximizer", custom: {} })).toBeCloseTo(13.2, 6);
  });
  it("custom value wins over the preset: MR at 2.0c = $12.00", () => {
    expect(earn(COBALT, { total: 120, category: "grocery" }, { preset: "maximizer", custom: { amex_mr: 2 } })).toBeCloseTo(12, 6);
  });
  it("custom values never change cash back cards", () => {
    expect(earn(WS, { total: 100, category: "other" }, { preset: "simple", custom: { cash: 5 } })).toBeCloseTo(2, 6);
  });
  it("card-level override: MBNA Platinum Plus Simple = 2 x 0.5c = $1.00 on $100 grocery", () => {
    expect(earn(MBNA_PP, { total: 100, category: "grocery" }, { preset: "simple", custom: {} })).toBeCloseTo(1, 6);
    expect(earn(MBNA_PP, { total: 100, category: "grocery" })).toBeCloseTo(2, 6);
  });
  it("Avion under Travel maximizer = 1.25 x 2.0c = $25.00 on $1,000 travel", () => {
    expect(earn(AVION, { total: 1000, category: "travel" }, { preset: "maximizer", custom: {} })).toBeCloseTo(25, 6);
  });
});

describe("caps", () => {
  it("under the cap: Cobalt $2,500 grocery = $212.50, cap noted, no split", () => {
    const r = earnFor(card(COBALT), { total: 2500, category: "grocery" }, cat, bench);
    expect(r.earn).toBeCloseTo(212.5, 6);
    expect(r.reason.cap?.amount).toBe(2500);
    expect(r.reason.capSplit).toBe(false);
  });
  it("over the cap: Cobalt $3,000 grocery = (2,500 x 5 + 500 x 1) x 1.7c = $221.00", () => {
    const r = earnFor(card(COBALT), { total: 3000, category: "grocery" }, cat, bench);
    expect(r.earn).toBeCloseTo(221, 6);
    expect(r.reason.capSplit).toBe(true);
  });
  it("no cap on uncapped categories", () => {
    expect(earnFor(card(COBALT), { total: 100, category: "other" }, cat, bench).reason.cap).toBeUndefined();
  });
});

describe("merchant bonuses and online bonus", () => {
  it("PC World Elite on pcexpress.ca = 30 pts x 0.1c = 3% = $3.60 on $120", () => {
    const r = earnFor(card(PC), { total: 120, category: "grocery", domain: "pcexpress.ca" }, cat, bench);
    expect(r.earn).toBeCloseTo(3.6, 6);
    expect(r.reason.source).toBe("merchant");
    expect(r.reason.bonusMerchant).toMatch(/Loblaw/);
  });
  it("PC World Elite at Shoppers = 45 x 0.1c = 4.5% = $2.25 on $50", () => {
    expect(earn(PC, { total: 50, category: "drugstore", domain: "shoppersdrugmart.ca" })).toBeCloseTo(2.25, 6);
  });
  it("Scotia Gold on www.safeway.ca = 6 x 1c = $6.00 on $100, else 5x = $5.00", () => {
    expect(earn(SCOTIA_GOLD, { total: 100, category: "grocery", domain: "www.safeway.ca" })).toBeCloseTo(6, 6);
    expect(earn(SCOTIA_GOLD, { total: 100, category: "grocery", domain: "walmart.ca" })).toBeCloseTo(5, 6);
  });
  it("CIBC Aeroplan on aircanada.com = 1.5 x 2.0c = 3% = $15.00 on $500", () => {
    expect(earn(CIBC_AERO, { total: 500, category: "travel", domain: "aircanada.com" })).toBeCloseTo(15, 6);
  });
  it("in-store-only bonuses (no domains) never apply online", () => {
    const r = earnFor(card(PC), { total: 80, category: "gas_ev", domain: "esso.ca" }, cat, bench);
    expect(r.reason.source).toBe("category");
    expect(r.earn).toBeCloseTo(0.8, 6);
  });
  it("Neo World Elite Shop earns its 3% online rate on any checkout = $3.00 on $100", () => {
    const r = earnFor(card(NEO_SHOP), { total: 100, category: "other" }, cat, bench);
    expect(r.earn).toBeCloseTo(3, 6);
    expect(r.reason.source).toBe("online");
  });
  it("a higher category rate beats the online rate: Neo Shop dining 5% = $5.00", () => {
    expect(earn(NEO_SHOP, { total: 100, category: "dining" })).toBeCloseTo(5, 6);
  });
});

describe("foreign currency", () => {
  it("Cobalt on US$100 dining = 8.5% - 2.5% FX = $6.00", () => {
    expect(earn(COBALT, { total: 100, category: "dining", currency: "USD" })).toBeCloseTo(6, 6);
  });
  it("Wealthsimple has no FX fee: US$100 dining = $2.00", () => {
    expect(earn(WS, { total: 100, category: "dining", currency: "USD" })).toBeCloseTo(2, 6);
  });
  it("FX can make a card lose money: PC World Elite US$100 = 1% - 2.5% = -$1.50", () => {
    expect(earn(PC, { total: 100, category: "other", currency: "usd" })).toBeCloseTo(-1.5, 6);
  });
  it("CAD adds no fee", () => {
    expect(earn(COBALT, { total: 100, category: "dining", currency: "CAD" })).toBeCloseTo(8.5, 6);
  });
});

describe("ranking a wallet", () => {
  it("Ben's wallet, $120 grocery: Cobalt, then Wealthsimple, then PC; $7.80 more than default", () => {
    const rec = recommend(BEN, { total: 120, category: "grocery" }, cat, bench, WS);
    expect(rec.ranked.map((r) => r.card.id)).toEqual([COBALT, WS, PC]);
    expect(rec.uplift).toBeCloseTo(7.8, 6);
  });
  it("Ben's wallet on pcexpress.ca: PC moves above Wealthsimple", () => {
    expect(order(BEN, { total: 120, category: "grocery", domain: "pcexpress.ca" }, WS)).toEqual([COBALT, PC, WS]);
  });
  it("Ben's wallet at Shoppers: PC wins ($2.25 vs $1.00 vs $0.85)", () => {
    expect(order(BEN, { total: 50, category: "drugstore", domain: "shoppersdrugmart.ca" }, WS)).toEqual([PC, WS, COBALT]);
  });
  it("Ben's wallet, $200 all other: default Wealthsimple wins, uplift 0", () => {
    const rec = recommend(BEN, { total: 200, category: "other" }, cat, bench, WS);
    expect(rec.best?.card.id).toBe(WS);
    expect(rec.uplift).toBe(0);
  });
  it("Ben's wallet, US$100 dining: Cobalt still wins ($6.00 vs $2.00)", () => {
    expect(order(BEN, { total: 100, category: "dining", currency: "USD" }, WS)[0]).toBe(COBALT);
  });
  it("a tie goes to the default card", () => {
    expect(order([WS, WSP], { total: 100, category: "other" }, WSP)[0]).toBe(WSP);
    expect(order([WSP, WS], { total: 100, category: "other" }, WS)[0]).toBe(WS);
  });
  it("empty wallet returns no best card and does not throw", () => {
    const rec = recommend([], { total: 100, category: "grocery" }, cat, bench, null);
    expect(rec.best).toBeNull();
    expect(rec.ranked).toEqual([]);
    expect(rec.uplift).toBe(0);
  });
  it("unknown ids are skipped and duplicates counted once", () => {
    expect(order([WS, "no-such-card", WS], { total: 10, category: "other" })).toEqual([WS]);
  });
});

describe("quiet mode", () => {
  it("nudges on a big uplift", () => {
    const rec = recommend(BEN, { total: 120, category: "grocery" }, cat, bench, WS);
    expect(worthSwitching(rec, 120)).toBe(true);
  });
  it("nudges on a small cart when the % gain is at least 1 point ($0.65 on $10)", () => {
    const rec = recommend(BEN, { total: 10, category: "grocery" }, cat, bench, WS);
    expect(rec.uplift).toBeCloseTo(0.65, 6);
    expect(worthSwitching(rec, 10)).toBe(true);
  });
  it("stays quiet on a tiny gain: Avion vs Wealthsimple on $40 travel ($0.05)", () => {
    const rec = recommend([AVION, WS], { total: 40, category: "travel" }, cat, bench, WS);
    expect(rec.best?.card.id).toBe(AVION);
    expect(worthSwitching(rec, 40)).toBe(false);
  });
  it("stays quiet when the default is already best", () => {
    const rec = recommend(BEN, { total: 200, category: "other" }, cat, bench, WS);
    expect(worthSwitching(rec, 200)).toBe(false);
  });
});

describe("helpers", () => {
  it("domainMatches handles www and subdomains but not lookalikes", () => {
    expect(domainMatches("www.pcexpress.ca", "pcexpress.ca")).toBe(true);
    expect(domainMatches("shop.pcexpress.ca", "pcexpress.ca")).toBe(true);
    expect(domainMatches("notpcexpress.ca", "pcexpress.ca")).toBe(false);
    expect(domainMatches(undefined, "pcexpress.ca")).toBe(false);
  });
  it("bestByCategory gives the onboarding preview", () => {
    const rows = bestByCategory(BEN, cat, bench, ["grocery", "dining", "other"]);
    expect(rows.map((r) => r.best?.card.id)).toEqual([COBALT, COBALT, WS]);
  });
});

describe("network acceptance", () => {
  it("sets Amex aside where the store doesn't take it (Costco)", () => {
    const r = recommend(BEN, { total: 200, category: "warehouse_clubs", notAccepted: ["Amex"] }, cat, bench, WS);
    expect(r.ranked.map((x) => x.card.id)).not.toContain(COBALT);
    expect(r.notAccepted.map((x) => x.card.id)).toEqual([COBALT]);
    expect(r.best?.card.network).not.toBe("Amex");
  });

  it("matches networks case-insensitively and keeps everyone when nothing is blocked", () => {
    expect(recommend(BEN, { total: 50, category: "grocery", notAccepted: ["amex"] }, cat, bench, WS).notAccepted).toHaveLength(1);
    const r = recommend(BEN, { total: 50, category: "grocery" }, cat, bench, WS);
    expect(r.notAccepted).toHaveLength(0);
    expect(r.ranked).toHaveLength(3);
  });

  it("has no best card when every wallet card is blocked", () => {
    const r = recommend([COBALT, SCOTIA_GOLD], { total: 50, category: "other", notAccepted: ["Amex"] }, cat, bench);
    expect(r.best).toBeNull();
    expect(r.notAccepted).toHaveLength(2);
  });
});

describe("store cards at their own stores (alpha report, Dec 13)", () => {
  const BENS = [COBALT, PC, WSP, "td-cash-back-visa-card"];
  it("No Frills: Amex isn't taken, so PC World Elite's 30x (3%) wins over 2%", async () => {
    const { detect } = await import("../detect/detect");
    const d = detect({ hostname: "www.nofrills.ca", domain: "nofrills.ca", siteKey: "nofrills.ca", facts: null, overrides: { "nofrills.ca": "grocery" } });
    expect(d.notAccepted).toEqual(["Amex"]);
    const r = recommend(BENS, { total: 21.19, category: "grocery", domain: "nofrills.ca", notAccepted: d.notAccepted }, cat, bench, WSP);
    expect(r.best?.card.id).toBe(PC);
    expect(r.best?.earn).toBeCloseTo(0.64, 2);
    expect(r.notAccepted.map((x) => x.card.id)).toEqual([COBALT]);
  });

  it("PC bonus covers every Loblaw grocery banner", () => {
    for (const domain of ["loblaws.ca", "nofrills.ca", "realcanadiansuperstore.ca", "atlanticsuperstore.ca", "zehrs.ca",
      "fortinos.ca", "valumart.ca", "wholesaleclub.ca", "yourindependentgrocer.ca", "independentcitymarket.ca", "provigo.ca", "maxi.ca", "pcexpress.ca"]) {
      expect(earnFor(card(PC), { total: 100, category: "grocery", domain }, cat, bench).reason.source, domain).toBe("merchant");
    }
  });

  it("Walmart Mastercard earns 3% at walmart.ca", () => {
    expect(earn("walmart-rewards-mastercard", { total: 100, category: "other", domain: "walmart.ca" })).toBeCloseTo(3, 6);
  });

  it("Amazon.ca Rewards Mastercard earns 2.5% at amazon.ca", () => {
    expect(earn("mastercard-rewards-amazon-qc", { total: 100, category: "other", domain: "amazon.ca" })).toBeCloseTo(2.5, 6);
  });

  it("Triangle earns 4% at Party City and Atmosphere", () => {
    for (const domain of ["partycity.ca", "atmosphere.ca"]) {
      expect(earn("triangle-mastercard", { total: 100, category: "other", domain })).toBeCloseTo(4, 6);
    }
  });
});
