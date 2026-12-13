import { describe, expect, it } from "vitest";
import { DEFAULT_STATE, normalize } from "./storage";

describe("normalize saved state", () => {
  it("returns defaults for nothing saved", () => {
    expect(normalize(undefined)).toEqual(DEFAULT_STATE);
  });
  it("keeps a valid wallet and default card", () => {
    const s = normalize({ wallet: ["a", "b"], defaultCard: "b" });
    expect(s.wallet).toEqual(["a", "b"]);
    expect(s.defaultCard).toBe("b");
  });
  it("falls back to the first card when the default is not in the wallet", () => {
    expect(normalize({ wallet: ["a"], defaultCard: "zzz" }).defaultCard).toBe("a");
  });
  it("drops bad custom point values and unknown presets", () => {
    const s = normalize({ values: { preset: "nope", custom: { amex_mr: 2, x: -1, y: "3", z: 99 } } });
    expect(s.values).toEqual({ preset: "benchmark", custom: { amex_mr: 2 } });
  });
  it("keeps valid per-site categories and drops unknown ones", () => {
    expect(normalize({ overrides: { "walmart.ca": "grocery", "x.com": "nope" } }).overrides).toEqual({ "walmart.ca": "grocery" });
  });
  it("drops an unknown last category", () => {
    expect(normalize({ lastCategory: "gas" }).lastCategory).toBe("grocery");
  });
});
