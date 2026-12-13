/**
 * Reads the active tab when the popup opens. activeTab grants access to that one tab only
 * because the user just clicked the icon or pressed the shortcut; nothing runs otherwise.
 */
import { getDomain } from "tldts";
import { readPage, type PageFacts } from "../reader/readPage";

export interface PageContext {
  /** Registrable domain (eTLD+1), e.g. "pcexpress.ca". */
  domain: string;
  /** Full hostname, e.g. "store.steampowered.com". */
  hostname: string;
  /** Key for per-site memory: the domain, or "shop.app/<store>" on shared checkouts. */
  key: string;
  /** Site name for display: og:site_name, else the domain. */
  name: string;
  /** Null when Chrome doesn't let extensions read the page (Web Store, chrome:// pages, PDFs). */
  facts: PageFacts | null;
}

/** Checkouts hosted by a platform for many stores. The store's name is in the page title. */
const SHARED_CHECKOUTS = new Set(["shop.app", "shopify.com"]);

export function contextFromUrl(url: string | undefined, facts: PageFacts | null): PageContext | null {
  if (!url || !/^https?:/i.test(url)) return null;
  const hostname = new URL(url).hostname;
  const domain = getDomain(hostname) ?? hostname;
  let name = facts?.siteName || domain;
  let key = domain;
  if (SHARED_CHECKOUTS.has(domain)) {
    const store = facts?.title.match(/^(?:checkout|paiement|caisse)\s*[-–|]\s*(.+)$/i)?.[1]?.trim();
    if (store) {
      name = store;
      key = `${domain}/${store.toLowerCase()}`;
    }
  }
  return { domain, hostname, key, name, facts };
}

export async function readActiveTab(): Promise<PageContext | null> {
  if (typeof chrome === "undefined" || !chrome.tabs?.query) return null;
  // ?tabId=N lets the end-to-end test open the popup as a page and point it at another tab.
  const forced = Number(new URLSearchParams(location.search).get("tabId"));
  const [tab] = forced ? [await chrome.tabs.get(forced)] : await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/i.test(tab.url)) return null;
  let facts: PageFacts | null = null;
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
    facts = (res?.result as PageFacts | undefined) ?? null;
  } catch {
    facts = null; // restricted page: still show the domain, ask for the amount
  }
  return contextFromUrl(tab.url, facts);
}
