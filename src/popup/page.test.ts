import { describe, expect, it } from "vitest";
import { contextFromUrl } from "./page";

describe("page context", () => {
  it("uses the registrable domain", () => {
    expect(contextFromUrl("https://shop.loblaws.ca/cart", null)?.domain).toBe("loblaws.ca");
    expect(contextFromUrl("https://www.amazon.co.uk/basket", null)?.domain).toBe("amazon.co.uk");
    expect(contextFromUrl("https://www.pcexpress.ca/cart", null)?.domain).toBe("pcexpress.ca");
  });
  it("names the store on a Shop Pay checkout and keys memory by store", () => {
    const facts = { title: "Checkout - Tentree Canada", siteName: "" } as never;
    const c = contextFromUrl("https://shop.app/checkout/1/cn/x/en-ca/shoppay", facts);
    expect(c).toMatchObject({ domain: "shop.app", name: "Tentree Canada", key: "shop.app/tentree canada" });
  });
  it("ignores non-web pages", () => {
    expect(contextFromUrl("chrome://newtab/", null)).toBeNull();
    expect(contextFromUrl(undefined, null)).toBeNull();
  });
});
