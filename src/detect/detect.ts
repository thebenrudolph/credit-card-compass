/**
 * Category detection (PRD "MCC detection approach"). A website never states its MCC, so this
 * predicts the category, first confident answer wins:
 *   1. the user's saved choice for this site          -> high
 *   2. the curated merchant map (src/data/merchants.json) -> high or medium, per entry
 *   3. page signals: schema.org types and keywords     -> medium, or low with a suggestion
 *   4. fallback: All other                              -> low (the popup asks)
 * Pure functions: no chrome.* or DOM, so it is unit-tested.
 */
import merchantsJson from "../data/merchants.json";
import type { CategoryId } from "../engine/types";
import type { PageFacts } from "../reader/readPage";

export type Confidence = "high" | "medium" | "low";
export type DetectionSource = "saved" | "map" | "signals" | "fallback";

export interface Merchant {
  domain: string;
  name: string;
  category: CategoryId;
  mcc: string;
  confidence: "high" | "medium";
  note: string;
  notAccepted?: string[];
}

export interface Detection {
  category: CategoryId;
  confidence: Confidence;
  source: DetectionSource;
  /** Plain-language note for the user, such as why Walmart isn't grocery. */
  note: string;
  merchant: Merchant | null;
  /** Card networks this site doesn't take (from the merchant map). */
  notAccepted: string[];
}

export const MERCHANTS = (merchantsJson as { merchants: Merchant[] }).merchants;
const byDomain = new Map(MERCHANTS.map((m) => [m.domain, m]));

/** Most specific match first: "store.steampowered.com" before "steampowered.com". */
export function lookupMerchant(hostname: string, domain: string): Merchant | null {
  const labels = hostname.toLowerCase().replace(/^www\./, "").split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    const m = byDomain.get(labels.slice(i).join("."));
    if (m) return m;
  }
  return byDomain.get(domain) ?? null;
}

const SCHEMA: Record<string, CategoryId> = {
  GroceryStore: "grocery",
  Restaurant: "dining", FoodEstablishment: "dining", CafeOrCoffeeShop: "dining", FastFoodRestaurant: "dining",
  FoodService: "dining", Menu: "dining", BarOrPub: "dining",
  Hotel: "travel", LodgingBusiness: "travel", Resort: "travel", Motel: "travel", BedAndBreakfast: "travel",
  Hostel: "travel", LodgingReservation: "travel", Flight: "travel", FlightReservation: "travel", Airline: "travel",
  RentalCarReservation: "travel", TravelAgency: "travel",
  TrainReservation: "transit_rideshare", BusReservation: "transit_rideshare", TaxiReservation: "transit_rideshare",
  MovieTheater: "entertainment", ScreeningEvent: "entertainment", MusicEvent: "entertainment",
  SportsEvent: "entertainment", TheaterEvent: "entertainment", EventReservation: "entertainment",
  Pharmacy: "drugstore", Drugstore: "drugstore",
  HardwareStore: "home_improvement", HomeAndConstructionBusiness: "home_improvement",
  GasStation: "gas_ev", LiquorStore: "liquor", Winery: "liquor", Brewery: "liquor",
  OfficeEquipmentStore: "office_supplies", ConvenienceStore: "convenience",
};

/** English and French keywords. Matched as whole words in the title, description, site name, line items and domain. */
const KEYWORDS: Partial<Record<CategoryId, string[]>> = {
  grocery: ["grocery", "groceries", "grocer", "supermarket", "épicerie", "epicerie", "supermarché"],
  dining: ["restaurant", "takeout", "take-out", "food delivery", "pizza", "sushi", "burger", "burgers", "shawarma", "pho", "ramen", "livraison de repas", "resto"],
  travel: ["flight", "flights", "airline", "airlines", "hotel", "hotels", "resort", "vacation", "vacations", "car rental", "vol", "vols", "hôtel", "voyage", "voyages"],
  transit_rideshare: ["transit", "train tickets", "bus tickets", "rideshare", "ride share"],
  streaming_digital: ["streaming", "stream", "subscription plan", "watch online", "abonnement"],
  drugstore: ["pharmacy", "pharmacie", "drugstore", "drug store", "prescription", "prescriptions"],
  entertainment: ["tickets", "concert", "concerts", "theatre", "theater", "cinema", "movie", "movies", "billets", "spectacle", "spectacles"],
  home_improvement: ["hardware", "renovation", "renovations", "lumber", "quincaillerie", "rénovation"],
  liquor: ["wine", "wines", "spirits", "liquor", "vins", "spiritueux", "craft beer"],
  gas_ev: ["ev charging", "gas station", "fuel"],
  office_supplies: ["office supplies", "fournitures de bureau"],
  recurring_bills: ["wireless plan", "mobile plan", "internet plan", "phone plan", "forfait", "bill payment"],
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const KEYWORD_RES = Object.entries(KEYWORDS).map(([cat, words]) => [
  cat as CategoryId,
  new RegExp(`(^|[^\\p{L}])(${words.map(escapeRe).join("|")})(?=$|[^\\p{L}])`, "giu"),
] as const);

/** Score each category from page signals. Exported for tests. */
export function scoreSignals(facts: PageFacts, domain: string): Map<CategoryId, number> {
  const scores = new Map<CategoryId, number>();
  const add = (c: CategoryId, n: number) => scores.set(c, (scores.get(c) ?? 0) + n);
  for (const t of facts.jsonLdTypes) {
    const c = SCHEMA[t];
    if (c) add(c, 3);
  }
  const text = [facts.title, facts.description, facts.siteName, ...facts.lineItems, domain.replace(/[.-]/g, " ")]
    .join(" \n ").toLowerCase();
  for (const [cat, re] of KEYWORD_RES) {
    const hits = new Set([...text.matchAll(re)].map((m) => m[2]));
    if (hits.size) add(cat, Math.min(hits.size, 3));
  }
  return scores;
}

export function detect(input: {
  hostname: string;
  domain: string;
  /** Key for the user's saved choice: the domain, or platform/store for shared checkouts like Shop Pay. */
  siteKey: string;
  facts: PageFacts | null;
  overrides: Record<string, CategoryId>;
}): Detection {
  const merchant = lookupMerchant(input.hostname, input.domain);
  const notAccepted = merchant?.notAccepted ?? [];

  const saved = input.overrides[input.siteKey];
  if (saved) {
    return { category: saved, confidence: "high", source: "saved", note: "", merchant, notAccepted };
  }
  if (merchant) {
    return { category: merchant.category, confidence: merchant.confidence, source: "map", note: merchant.note, merchant, notAccepted };
  }
  if (input.facts) {
    const ranked = [...scoreSignals(input.facts, input.domain).entries()].sort((a, b) => b[1] - a[1]);
    const [first, second] = ranked;
    if (first) {
      const margin = first[1] - (second?.[1] ?? 0);
      const confidence: Confidence = first[1] >= 3 && margin >= 2 ? "medium" : "low";
      return { category: first[0], confidence, source: "signals", note: "", merchant: null, notAccepted };
    }
  }
  return { category: "other", confidence: "low", source: "fallback", note: "", merchant: null, notAccepted };
}
