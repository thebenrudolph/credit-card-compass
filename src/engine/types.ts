/** Shapes of the bundled catalogue (built by scripts/build_catalogue.py) and engine I/O. */

export const CATEGORY_IDS = [
  "grocery", "dining", "gas_ev", "transit_rideshare", "travel", "streaming_digital",
  "drugstore", "entertainment", "recurring_bills", "home_improvement", "office_supplies",
  "online_shopping", "convenience", "liquor", "warehouse_clubs", "other",
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export type Preset = "simple" | "benchmark" | "maximizer";

export interface Program {
  id: string;
  name: string;
  /** Cents per point for each preset. Cash back programs are 1. */
  cpp: Record<Preset, number>;
}

export interface Cap {
  categories: CategoryId[];
  /** Spend in dollars that earns the bonus rate before the cap. */
  amount: number;
  period: "month" | "statement" | "year";
  /** Earn rate after the cap, in the card's own unit (points per $1, or % cash back). */
  after: number;
  /** True when the categories share one cap. */
  shared: boolean;
}

export interface MerchantBonus {
  merchant: string;
  /** eTLD+1 domains where the bonus applies online. Empty = in-store or portal only. */
  domains: string[];
  multiplier: number;
  capNote: string | null;
}

export interface Card {
  id: string;
  name: string;
  short: string;
  issuer: string;
  network: string;
  isBusiness: boolean;
  annualFee: number;
  program: string;
  /** True when multipliers are % cash back rather than points per $1. */
  cashback: boolean;
  multipliers: Record<CategoryId, number>;
  merchantBonuses: MerchantBonus[];
  caps: Cap[];
  capNotes: string[];
  fxFeePct: number;
  /** False when the dataset had no FX fee and 2.5% was assumed. */
  fxFeeKnown: boolean;
  /** Path under the extension root, e.g. "card-art/amex-cobalt.webp". */
  art: string;
  notes: string;
  confidence: string;
  /** Card-specific point value that differs from its program's. */
  cppOverride?: Partial<Record<Preset, number>>;
}

export interface Catalogue {
  version: string;
  dataDate: string;
  categories: { id: CategoryId; label: string }[];
  programs: Record<string, Program>;
  cards: Card[];
}

export interface ValueSettings {
  preset: Preset;
  /** User's own cents-per-point, by program id. Wins over the preset. */
  custom: Record<string, number>;
}

export interface Purchase {
  /** Cart total in the page's currency, as a positive number. */
  total: number;
  category: CategoryId;
  /** Registrable domain of the checkout page (eTLD+1), when known. */
  domain?: string;
  /** ISO currency of the page. Anything but CAD adds the card's FX fee. */
  currency?: string;
  /** Card networks the store doesn't take (e.g. ["Amex"] at Costco). Those cards are set aside. */
  notAccepted?: string[];
}

export type RateSource = "category" | "merchant" | "online";

export interface Reason {
  source: RateSource;
  category: CategoryId;
  /** Earn rate used, in the card's own unit. */
  multiplier: number;
  /** Cents per point used (1 for cash back). */
  cpp: number;
  program: string;
  /** Merchant name when a merchant bonus applied. */
  bonusMerchant?: string;
  /** The cap that applies to this rate, if any. The estimate assumes it's not used up yet. */
  cap?: Cap;
  /** True when this cart alone is bigger than the cap, so part earns the lower rate. */
  capSplit: boolean;
  /** FX fee subtracted, in percent of the total (0 when the page is in CAD). */
  fxFeePct: number;
  /** True when the purchase is not in CAD. */
  foreign: boolean;
}

export interface CardEarn {
  card: Card;
  /** Estimated dollar value earned on this purchase, after any FX fee. */
  earn: number;
  /** earn as a percent of the total. */
  pct: number;
  reason: Reason;
}

export interface Recommendation {
  ranked: CardEarn[];
  best: CardEarn | null;
  defaultEarn: CardEarn | null;
  /** best.earn minus the default card's earn; 0 when best is the default or none is set. */
  uplift: number;
  /** Wallet cards on a network this store doesn't take, ranked the same way but never picked. */
  notAccepted: CardEarn[];
}
