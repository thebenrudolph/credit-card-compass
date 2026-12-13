/**
 * The page reader. Injected into the active tab with chrome.scripting.executeScript({ func })
 * only after the user clicks the toolbar icon or presses the shortcut (activeTab).
 *
 * IMPORTANT: executeScript serializes this one function, so it must be self-contained:
 * no imports, no outer variables, only nested helpers. It reads, never writes, and returns
 * only the fields in PageFacts. No card data, form values or personal details are read.
 */

export interface PageFacts {
  hostname: string;
  path: string;
  title: string;
  description: string;
  siteName: string;
  lang: string;
  /** schema.org @type values found in JSON-LD (Phase 3 uses them for detection). */
  jsonLdTypes: string[];
  /** ISO code when the page states one, else null. */
  currency: string | null;
  /** How the currency was found. "guess" = a bare $ on a .ca site or a CA$ marker. */
  currencySource: "explicit" | "schema" | "guess" | null;
  total: number | null;
  /** "total" = what will be charged; "subtotal" = before tax and shipping (cart pages often show only this). */
  totalKind: "total" | "subtotal" | null;
  totalLabel: string | null;
  lineItems: string[];
  looksLikeCheckout: boolean;
}

export function readPage(): PageFacts {
  const MAX_TEXT = 140;
  const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
  const meta = (sel: string) => document.querySelector<HTMLMetaElement>(sel)?.content?.trim() ?? "";

  const hidden = (el: Element): boolean => {
    if (el.closest("[hidden],[aria-hidden='true'],template,script,style,noscript")) return true;
    const anyEl = el as HTMLElement & { checkVisibility?: () => boolean };
    if (typeof anyEl.checkVisibility === "function" && document.documentElement.getClientRects().length > 0) {
      return !anyEl.checkVisibility();
    }
    for (let n: HTMLElement | null = el as HTMLElement; n; n = n.parentElement) {
      const s = n.getAttribute?.("style") ?? "";
      if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(s)) return true;
    }
    return false;
  };

  // ---- money parsing ----
  const CODE: Record<string, string> = {
    "CA$": "CAD", "C$": "CAD", "CAD": "CAD", "CDN$": "CAD", "$CA": "CAD", "$ CA": "CAD",
    "US$": "USD", "USD": "USD", "$US": "USD", "$ US": "USD",
    "€": "EUR", "EUR": "EUR", "£": "GBP", "GBP": "GBP",
  };
  const MONEY = /(CDN\$|CA\$|C\$|US\$|CAD|USD|EUR|GBP|€|£|\$)?\s?(-?\d{1,3}(?:[,.   ]\d{3})*(?:[.,]\d{1,2})?|-?\d+(?:[.,]\d{1,2})?)\s?(\$\s?CA|\$\s?US|\$|€|£|CAD|USD|EUR|GBP)?/g;

  const toNumber = (raw: string): number | null => {
    let s = raw.replace(/[   ]/g, "");
    const lastComma = s.lastIndexOf(","), lastDot = s.lastIndexOf(".");
    if (lastComma > -1 && lastDot > -1) {
      s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    } else if (lastComma > -1) {
      s = /,\d{1,2}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
    } else if (lastDot > -1 && !/\.\d{1,2}$/.test(s)) {
      s = s.replace(/\./g, "");
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };

  /** Money amounts in a string. Only numbers next to a currency marker count. */
  const amounts = (str: string) => {
    const out: { value: number; code: string | null; bare: boolean }[] = [];
    for (const m of str.matchAll(MONEY)) {
      const sym = (m[1] ?? m[3] ?? "").replace(/\s/g, " ");
      if (!sym) continue;
      const value = toNumber(m[2]);
      if (value === null || value < 0) continue;
      const code = CODE[sym] ?? CODE[sym.replace(" ", "")] ?? null;
      out.push({ value, code, bare: sym === "$" });
    }
    return out;
  };

  // ---- JSON-LD ----
  const jsonLdTypes = new Set<string>();
  let schemaTotal: number | null = null;
  let schemaCurrency: string | null = null;
  const walk = (node: unknown, depth: number) => {
    if (!node || typeof node !== "object" || depth > 6) return;
    if (Array.isArray(node)) { node.forEach((n) => walk(n, depth + 1)); return; }
    const o = node as Record<string, unknown>;
    const t = o["@type"];
    for (const x of Array.isArray(t) ? t : [t]) if (typeof x === "string") jsonLdTypes.add(x);
    const due = o.totalPaymentDue as Record<string, unknown> | undefined;
    if (due && typeof due === "object") {
      const v = Number(due.price ?? due.value);
      if (Number.isFinite(v)) schemaTotal = v;
      if (typeof due.priceCurrency === "string") schemaCurrency = due.priceCurrency.toUpperCase();
    }
    if (!schemaCurrency && typeof o.priceCurrency === "string") schemaCurrency = o.priceCurrency.toUpperCase();
    for (const v of Object.values(o)) if (v && typeof v === "object") walk(v, depth + 1);
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try { walk(JSON.parse(s.textContent ?? ""), 0); } catch { /* ignore bad JSON-LD */ }
  });
  if (!schemaCurrency) {
    const c = meta('meta[itemprop="priceCurrency"]') || meta('meta[property="product:price:currency"]') || meta('meta[property="og:price:currency"]');
    if (c) schemaCurrency = c.toUpperCase();
  }

  // ---- total ----
  const SKIP = /sub-?total|sous-total|total (savings|discount|items?|qty|quantity|weight|points)|économies|before tax|avant taxes/i;
  const STRONG = /grand total|order total|total due|amount due|total to pay|estimated total|total \((cad|usd)\)|montant total|total à payer|total de la commande|total estimé|payment total|total payable/i;
  const WEAK = /^\s*(total|totale?)\b/i;
  type Cand = { value: number; code: string | null; bare: boolean; score: number; order: number; label: string };
  const cands: Cand[] = [];
  let order = 0;
  const labelEls = document.querySelectorAll("body *");
  labelEls.forEach((el) => {
    order++;
    if (el.children.length > 4) return;
    const own = text(el);
    if (!own || own.length > MAX_TEXT) return;
    const strong = STRONG.test(own);
    const weak = !strong && WEAK.test(own);
    if ((!strong && !weak) || SKIP.test(own)) return;
    if (hidden(el)) return;
    // The amount is in the label element itself, or in its row (parent) when short.
    let found = amounts(own);
    let scope: Element | null = el;
    let scopeText = own;
    for (let i = 0; i < 2 && !found.length && scope?.parentElement; i++) {
      scope = scope.parentElement;
      const t = text(scope);
      if (t.length > MAX_TEXT * 2 || SKIP.test(t.replace(own, ""))) break;
      found = amounts(t);
      scopeText = t;
    }
    // The first amount after the label is the total ("Total $15.82 (includes $1.82 HST)").
    const a = found[0];
    if (!a) return;
    // A bare "$" next to a stated code ("Total CAD $148.03") takes that code.
    // Labels often run into the code with no space ("TotalCAD $63.85" on Shop Pay).
    const stated = a.code ? null : scopeText.match(/(?:^|[^A-Z])(CAD|USD|EUR|GBP)\b/)?.[1] ?? null;
    cands.push({ ...a, code: a.code ?? stated, bare: a.bare && !stated, score: strong ? 3 : 2, order, label: own.slice(0, 60) });
  });
  // Prefer strong labels, then the larger amount (a total beats a line under it), then later in the page.
  cands.sort((x, y) => y.score - x.score || y.value - x.value || y.order - x.order);
  let best: Cand | null = cands[0] ?? null;
  // Many nested elements carry the same label; keep the one that is not a container of others.
  let total: number | null = best ? best.value : null;
  let totalLabel: string | null = best ? best.label : null;
  let totalKind: PageFacts["totalKind"] = best ? "total" : null;
  if (schemaTotal !== null && (!best || best.score < 3)) {
    total = schemaTotal;
    totalLabel = "schema.org totalPaymentDue";
    totalKind = "total";
    best = null;
  }
  // Cart pages often show only a subtotal (Shopify, Amazon.ca). Better than a blind $100.
  if (total === null) {
    const subs: Cand[] = [];
    document.querySelectorAll("body *").forEach((el) => {
      if (el.children.length > 4) return;
      const own = text(el);
      if (!own || own.length > MAX_TEXT || !/^\s*(sub-?total|sous-total)/i.test(own) || hidden(el)) return;
      let found = amounts(own);
      let scope: Element | null = el;
      for (let i = 0; i < 2 && !found.length && scope?.parentElement; i++) {
        scope = scope.parentElement;
        const t = text(scope);
        if (t.length > MAX_TEXT * 2) break;
        found = amounts(t);
      }
      if (found[0]) subs.push({ ...found[0], score: 1, order: subs.length, label: own.slice(0, 60) });
    });
    const sub = subs.sort((x, y) => y.value - x.value)[0];
    if (sub) {
      best = sub;
      total = sub.value;
      totalLabel = sub.label;
      totalKind = "subtotal";
    }
  }

  // ---- currency ----
  const host = location.hostname.toLowerCase();
  let currency: string | null = null;
  let currencySource: PageFacts["currencySource"] = null;
  if (best?.code) { currency = best.code; currencySource = "explicit"; }
  else if (schemaCurrency) { currency = schemaCurrency; currencySource = "schema"; }
  else if (best?.bare && (/\.ca$/.test(host) || /-ca$/i.test(document.documentElement.lang))) { currency = "CAD"; currencySource = "guess"; }

  // ---- line items (names only, for category detection) ----
  const items: string[] = [];
  document.querySelectorAll(
    "[class*='product-name' i],[class*='item-name' i],[class*='product-title' i],[class*='line-item__title' i],[class*='product__description__name' i],[data-testid*='item-name' i]",
  ).forEach((el) => {
    const t = text(el);
    if (t && t.length <= 80 && items.length < 20 && !items.includes(t) && !hidden(el)) items.push(t);
  });

  const path = location.pathname;
  const buttonText = [...document.querySelectorAll("button,input[type=submit],a[role=button]")]
    .slice(0, 300).map((b) => (b as HTMLInputElement).value || text(b)).join(" | ");
  const looksLikeCheckout =
    /cart|checkout|basket|bag|panier|commande|caisse|order|payment/i.test(path) ||
    /place (your )?order|pay now|complete (purchase|order)|passer la commande|payer maintenant/i.test(buttonText);

  return {
    hostname: host,
    path,
    title: document.title.slice(0, 200),
    description: (meta('meta[name="description"]') || meta('meta[property="og:description"]')).slice(0, 300),
    siteName: meta('meta[property="og:site_name"]').slice(0, 80),
    lang: document.documentElement.lang || "",
    jsonLdTypes: [...jsonLdTypes].slice(0, 30),
    currency,
    currencySource,
    total: total !== null && total > 0 && total < 1_000_000 ? Math.round(total * 100) / 100 : null,
    totalKind: total !== null && total > 0 && total < 1_000_000 ? totalKind : null,
    totalLabel,
    lineItems: items,
    looksLikeCheckout,
  };
}
