import { describe, expect, it } from "vitest";
import { CATEGORY_IDS } from "../engine/types";
import type { PageFacts } from "../reader/readPage";
import { detect, lookupMerchant, MERCHANTS, scoreSignals } from "./detect";

const facts = (p: Partial<PageFacts>): PageFacts => ({
  hostname: "", path: "/", title: "", description: "", siteName: "", lang: "en", jsonLdTypes: [],
  currency: null, currencySource: null, total: null, totalKind: null, totalLabel: null, lineItems: [], looksLikeCheckout: true, ...p,
});
const run = (hostname: string, domain: string, f: Partial<PageFacts> | null = null, overrides = {}) =>
  detect({ hostname, domain, siteKey: domain, facts: f ? facts(f) : null, overrides });

describe("merchant map", () => {
  it("has unique, valid entries", () => {
    expect(new Set(MERCHANTS.map((m) => m.domain)).size).toBe(MERCHANTS.length);
    for (const m of MERCHANTS) {
      expect(CATEGORY_IDS, m.domain).toContain(m.category);
      expect(m.domain, m.domain).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
      expect(m.mcc, m.domain).toMatch(/^\d{4}$/);
      expect(["high", "medium"], m.domain).toContain(m.confidence);
    }
  });
  it("covers at least 100 Canadian shopping sites", () => {
    expect(MERCHANTS.length).toBeGreaterThanOrEqual(100);
  });
  it("matches the most specific host first", () => {
    expect(lookupMerchant("store.steampowered.com", "steampowered.com")?.name).toBe("Steam");
    expect(lookupMerchant("www.walmart.ca", "walmart.ca")?.category).toBe("other");
    expect(lookupMerchant("shop.example.ca", "example.ca")).toBeNull();
  });
});

describe("detect", () => {
  it("a saved choice wins over the map", () => {
    const d = run("www.walmart.ca", "walmart.ca", null, { "walmart.ca": "grocery" });
    expect(d).toMatchObject({ category: "grocery", confidence: "high", source: "saved" });
  });
  it("Walmart is not grocery, and says why", () => {
    const d = run("www.walmart.ca", "walmart.ca", { title: "Grocery delivery | Walmart.ca" });
    expect(d).toMatchObject({ category: "other", confidence: "high", source: "map" });
    expect(d.note).toMatch(/discount store/);
  });
  it("Costco is a warehouse club and doesn't take Amex", () => {
    const d = run("www.costco.ca", "costco.ca");
    expect(d.category).toBe("warehouse_clubs");
    expect(d.notAccepted).toEqual(["Amex"]);
  });
  it("map confidence can be medium (Amazon)", () => {
    expect(run("www.amazon.ca", "amazon.ca").confidence).toBe("medium");
  });
  it("schema.org Restaurant on an unknown site gives dining, medium", () => {
    const d = run("order.joespizza.ca", "joespizza.ca", { jsonLdTypes: ["Restaurant"], title: "Joe's Pizza - Order online" });
    expect(d).toMatchObject({ category: "dining", confidence: "medium", source: "signals" });
  });
  it("French grocery keywords", () => {
    const d = run("www.epiceriedupark.ca", "epiceriedupark.ca", { title: "Épicerie du Parc – Panier", description: "Votre épicerie en ligne, supermarché de quartier" });
    expect(d.category).toBe("grocery");
  });
  it("hotel booking pages read as travel", () => {
    const d = run("www.hotellutetia.com", "hotellutetia.com", { jsonLdTypes: ["Hotel"], siteName: "Hotel Lutetia", title: "Confirm your booking" });
    expect(d).toMatchObject({ category: "travel", confidence: "medium" });
  });
  it("a single weak keyword only suggests, with low confidence", () => {
    const d = run("www.someshop.ca", "someshop.ca", { lineItems: ["Red wine glasses, set of 4"] });
    expect(d).toMatchObject({ category: "liquor", confidence: "low", source: "signals" });
  });
  it("no signals falls back to All other, low", () => {
    expect(run("www.someshop.ca", "someshop.ca", { title: "Checkout" })).toMatchObject({ category: "other", confidence: "low", source: "fallback" });
  });
  it("Shop Pay checkouts are keyed by store, so one saved store doesn't apply to all", () => {
    const d = detect({ hostname: "shop.app", domain: "shop.app", siteKey: "shop.app/tentree canada", facts: null,
      overrides: { "shop.app/frank and oak": "other" } });
    expect(d.source).toBe("fallback");
  });
  it("an unreadable page with an unknown domain falls back", () => {
    expect(run("www.someshop.ca", "someshop.ca").source).toBe("fallback");
  });
  it("words inside other words don't count", () => {
    const s = scoreSignals(facts({ title: "Volunteer tickets-free event" }), "x.ca");
    expect(s.get("travel")).toBeUndefined(); // "vol" inside "Volunteer"
  });
});
