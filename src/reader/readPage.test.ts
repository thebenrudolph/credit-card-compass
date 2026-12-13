/**
 * Page reader on saved checkout layouts. These fixtures are hand-written copies of common
 * checkout patterns (Shopify, WooCommerce, Amazon.ca, a Quebec French store, food delivery,
 * a US store, a euro hotel, JSON-LD), not captures of the live sites.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { readPage, type PageFacts } from "./readPage";

function read(file: string, url: string): PageFacts {
  const html = readFileSync(resolve(import.meta.dirname, "fixtures", file), "utf8");
  const dom = new JSDOM(html, { url });
  const g = globalThis as Record<string, unknown>;
  const saved = { document: g.document, location: g.location };
  g.document = dom.window.document;
  g.location = dom.window.location;
  try {
    return readPage();
  } finally {
    g.document = saved.document;
    g.location = saved.location;
  }
}

const cases: [string, string, number | null, string | null][] = [
  // file, url, expected total, expected currency
  ["shopify-checkout.html", "https://peacecollective.ca/checkouts/abc", 148.03, "CAD"],
  ["woocommerce-cart.html", "https://mapletea.ca/cart/", 15.82, "CAD"],
  ["amazon-ca-checkout.html", "https://www.amazon.ca/gp/buy/spc/handlers/display.html", 76.25, "CAD"],
  ["quebec-fr.html", "https://www.simons.ca/fr/panier", 1356.71, "CAD"],
  ["us-store.html", "https://www.example-store.com/cart", 214.99, "USD"],
  ["euro-hotel.html", "https://www.hotellutetia.com/booking/confirm", 552, "EUR"],
  ["jsonld-order.html", "https://www.indigo.ca/en-ca/checkout", 38.4, "CAD"],
  ["hidden-total.html", "https://shop.example.ca/checkout", 64.1, "CAD"],
  ["grocery-delivery.html", "https://www.pcexpress.ca/cart", 16.56, "CAD"],
  ["food-delivery.html", "https://www.ubereats.com/checkout", 48.6, "CAD"],
  ["no-total.html", "https://www.mlb.com/bluejays/tickets", null, null],
  // Modelled on pages read live in Chrome on Dec 13, 2026 (Shop Pay checkout, Walmart.ca and LCBO carts).
  ["shop-pay-checkout.html", "https://shop.app/checkout/1/cn/abc/en-ca/shoppay", 63.85, "CAD"],
  ["walmart-cart.html", "https://www.walmart.ca/en/cart", 14.93, "CAD"],
  ["lcbo-cart.html", "https://www.lcbo.com/en/checkout/cart/", 18.95, null],
];

describe("cart total and currency", () => {
  for (const [file, url, total, currency] of cases) {
    it(`${file}: ${total ?? "no total"} ${currency ?? ""}`, () => {
      const f = read(file, url);
      expect(f.total).toBe(total);
      expect(f.currency).toBe(currency);
    });
  }
  it("cart pages with only a subtotal fall back to it, flagged as a subtotal", () => {
    const a = read("amazon-ca-cart.html", "https://www.amazon.ca/gp/cart/view.html");
    expect([a.total, a.totalKind]).toEqual([67.48, "subtotal"]);
    const s = read("shopify-cart-subtotal.html", "https://www.tentree.ca/cart");
    expect([s.total, s.totalKind, s.currency]).toEqual([45, "subtotal", "CAD"]);
  });
  it("a real total is flagged as a total", () => {
    expect(read("walmart-cart.html", "https://www.walmart.ca/en/cart").totalKind).toBe("total");
  });
});

describe("other page facts", () => {
  it("reads site name, line items and checkout signals", () => {
    const f = read("grocery-delivery.html", "https://www.pcexpress.ca/cart");
    expect(f.hostname).toBe("www.pcexpress.ca");
    expect(f.siteName).toBe("PC Express");
    expect(f.lineItems).toEqual(["Bananas, Bunch", "2% Milk 4 L", "Large Eggs, 12"]);
    expect(f.looksLikeCheckout).toBe(true);
  });
  it("collects JSON-LD types", () => {
    expect(read("jsonld-order.html", "https://www.indigo.ca/en-ca/checkout").jsonLdTypes).toEqual(
      expect.arrayContaining(["Order", "PriceSpecification", "Organization"]));
  });
  it("a product page is not a checkout", () => {
    expect(read("no-total.html", "https://www.mlb.com/bluejays/tickets").looksLikeCheckout).toBe(false);
  });
  it("is self-contained, so executeScript can serialize it", () => {
    const src = readPage.toString();
    expect(src).not.toMatch(/\bimport\b|\brequire\(/);
  });
});
