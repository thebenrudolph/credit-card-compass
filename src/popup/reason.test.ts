import { describe, expect, it } from "vitest";
import { earnFor } from "../engine/engine";
import { catalogue as cat } from "./data";
import { reasonText } from "./reason";

const v = { preset: "benchmark" as const, custom: {} };
const card = (id: string) => cat.cards.find((c) => c.id === id)!;

describe("reason line", () => {
  it("points card under a cap", () => {
    const e = earnFor(card("american-express-cobalt-card"), { total: 120, category: "grocery" }, cat, v);
    expect(reasonText(e, cat)).toBe(
      "5x American Express Membership Rewards at 1.7¢ on grocery. Assumes you're under the $2,500 monthly cap.");
  });
  it("cash back card with no cap", () => {
    const e = earnFor(card("wealthsimple-visa-infinite-card"), { total: 50, category: "dining" }, cat, v);
    expect(reasonText(e, cat)).toBe("2% cash back on dining & delivery.");
  });
  it("merchant bonus", () => {
    const e = earnFor(card("pc-world-elite-mastercard"), { total: 50, category: "grocery", domain: "pcexpress.ca" }, cat, v);
    expect(reasonText(e, cat)).toMatch(/^30x PC Optimum.* at Loblaw banner grocery stores\.$/);
  });
  it("cap split and FX fee", () => {
    const e = earnFor(card("american-express-cobalt-card"), { total: 3000, category: "dining", currency: "USD" }, cat, v);
    expect(reasonText(e, cat)).toContain("Only the first $2,500 earns the bonus (monthly cap); the rest earns 1x.");
    expect(reasonText(e, cat)).toContain("Includes the 2.5% foreign transaction fee.");
  });
  it("says when a card has no FX fee", () => {
    const e = earnFor(card("wealthsimple-visa-infinite-card"), { total: 100, category: "other", currency: "USD" }, cat, v);
    expect(reasonText(e, cat)).toBe("2% cash back on all other. No foreign transaction fee.");
  });
});
