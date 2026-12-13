/** Schema checks on the bundled catalogue, so a bad data build fails CI instead of users. */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import catalogueJson from "../data/catalogue.json";
import { CATEGORY_IDS, type Catalogue } from "./types";

const cat = catalogueJson as unknown as Catalogue;

describe("catalogue", () => {
  it("has a version and data date", () => {
    expect(cat.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(cat.dataDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it("uses exactly the engine's 16 categories", () => {
    expect(cat.categories.map((c) => c.id)).toEqual([...CATEGORY_IDS]);
  });
  it("always includes both Wealthsimple cards", () => {
    const ids = cat.cards.map((c) => c.id);
    expect(ids).toContain("wealthsimple-visa-infinite-card");
    expect(ids).toContain("wealthsimple-visa-infinite-privilege-card");
  });
  it("has unique card ids", () => {
    expect(new Set(cat.cards.map((c) => c.id)).size).toBe(cat.cards.length);
  });
  for (const c of cat.cards) {
    it(`${c.id} is complete`, () => {
      for (const k of CATEGORY_IDS) {
        expect(typeof c.multipliers[k], k).toBe("number");
        expect(c.multipliers[k], k).toBeGreaterThanOrEqual(0);
      }
      expect(cat.programs[c.program], "program").toBeDefined();
      expect(c.fxFeePct).toBeGreaterThanOrEqual(0);
      expect(existsSync(resolve(import.meta.dirname, "../../public", c.art)), c.art).toBe(true);
      for (const cap of c.caps) {
        expect(cap.amount).toBeGreaterThan(0);
        for (const k of cap.categories) expect(CATEGORY_IDS).toContain(k);
      }
      for (const b of c.merchantBonuses) {
        for (const d of b.domains) expect(d).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
      }
    });
  }
  it("every program has all three presets", () => {
    for (const p of Object.values(cat.programs)) {
      for (const k of ["simple", "benchmark", "maximizer"] as const) {
        expect(p.cpp[k], `${p.id} ${k}`).toBeGreaterThan(0);
      }
    }
  });
});
