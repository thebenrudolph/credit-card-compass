/**
 * Earn engine: ranks the cards in a wallet by estimated dollars earned on one purchase.
 * Pure functions only (no chrome.* or DOM), so every rule is unit-tested.
 *
 * effective % = multiplier (points per $1) x cents per point; cash back passes through.
 * earn = total x effective % / 100, split at a cap when this cart alone exceeds it,
 * minus the card's FX fee when the page is not in CAD.
 */
import type {
  Card, CardEarn, CategoryId, Catalogue, Purchase, Reason, Recommendation, ValueSettings,
} from "./types";

const EPS = 1e-9;

/** True when `domain` is `target` or a subdomain of it. */
export function domainMatches(domain: string | undefined, target: string): boolean {
  if (!domain) return false;
  const d = domain.toLowerCase().replace(/^www\./, "");
  return d === target || d.endsWith("." + target);
}

/** Cents per point for a card: user's custom value, else card override, else program preset. */
export function centsPerPoint(card: Card, cat: Catalogue, values: ValueSettings): number {
  if (card.cashback) return 1;
  const custom = values.custom[card.program];
  if (custom !== undefined && Number.isFinite(custom) && custom >= 0) return custom;
  const override = card.cppOverride?.[values.preset];
  if (override !== undefined) return override;
  const program = cat.programs[card.program];
  if (!program) throw new Error(`Unknown program ${card.program} on ${card.id}`);
  return program.cpp[values.preset];
}

/** The rate a card earns on this purchase and where it comes from. */
export function pickRate(card: Card, purchase: Purchase) {
  const category = purchase.category;
  let multiplier = card.multipliers[category] ?? card.multipliers.other ?? 0;
  let source: Reason["source"] = "category";
  let rateCategory: CategoryId = category;
  let bonusMerchant: string | undefined;

  // Every checkout the extension sees is online, so an online-purchase bonus applies too.
  const online = card.multipliers.online_shopping ?? 0;
  if (online > multiplier + EPS) {
    multiplier = online;
    source = "online";
    rateCategory = "online_shopping";
  }
  for (const b of card.merchantBonuses) {
    if (b.multiplier > multiplier + EPS && b.domains.some((t) => domainMatches(purchase.domain, t))) {
      multiplier = b.multiplier;
      source = "merchant";
      bonusMerchant = b.merchant;
    }
  }
  const cap = source === "merchant"
    ? undefined
    : card.caps.find((c) => c.categories.includes(rateCategory));
  return { multiplier, source, bonusMerchant, cap };
}

export function earnFor(card: Card, purchase: Purchase, cat: Catalogue, values: ValueSettings): CardEarn {
  const total = Math.max(0, purchase.total);
  const cpp = centsPerPoint(card, cat, values);
  const { multiplier, source, bonusMerchant, cap } = pickRate(card, purchase);

  let earn: number;
  let capSplit = false;
  if (cap && total > cap.amount && cap.after < multiplier) {
    capSplit = true;
    earn = (cap.amount * multiplier + (total - cap.amount) * cap.after) * cpp / 100;
  } else {
    earn = total * multiplier * cpp / 100;
  }

  const foreign = !!purchase.currency && purchase.currency.toUpperCase() !== "CAD";
  const fxFeePct = foreign ? card.fxFeePct : 0;
  earn -= total * fxFeePct / 100;

  const reason: Reason = {
    source, category: purchase.category, multiplier, cpp, program: card.program,
    bonusMerchant, cap, capSplit, fxFeePct, foreign,
  };
  return { card, earn, pct: total > 0 ? (earn / total) * 100 : 0, reason };
}

/** Rank the wallet for one purchase. Unknown card ids are skipped. */
export function recommend(
  walletIds: string[],
  purchase: Purchase,
  cat: Catalogue,
  values: ValueSettings,
  defaultCardId?: string | null,
): Recommendation {
  const byId = new Map(cat.cards.map((c) => [c.id, c]));
  const cards = [...new Set(walletIds)].map((id) => byId.get(id)).filter((c): c is Card => !!c);
  const ranked = cards
    .map((c) => earnFor(c, purchase, cat, values))
    .sort((a, b) => {
      if (Math.abs(b.earn - a.earn) > EPS) return b.earn - a.earn;
      const ad = a.card.id === defaultCardId ? 0 : 1;
      const bd = b.card.id === defaultCardId ? 0 : 1;
      if (ad !== bd) return ad - bd;
      if (a.card.fxFeePct !== b.card.fxFeePct) return a.card.fxFeePct - b.card.fxFeePct;
      return a.card.name.localeCompare(b.card.name);
    });
  const blocked = new Set((purchase.notAccepted ?? []).map((n) => n.toLowerCase()));
  const isBlocked = (r: CardEarn) => blocked.has(r.card.network.toLowerCase());
  const usable = ranked.filter((r) => !isBlocked(r));
  const best = usable[0] ?? null;
  const defaultEarn = usable.find((r) => r.card.id === defaultCardId) ?? null;
  const uplift = best && defaultEarn && best !== defaultEarn ? best.earn - defaultEarn.earn : 0;
  return { ranked: usable, best, defaultEarn, uplift, notAccepted: ranked.filter(isBlocked) };
}

/** Quiet mode (PRD R6): nudge only when switching earns at least $1 or 1 point of % more. */
export function worthSwitching(rec: Recommendation, total: number, minDollars = 1, minPct = 1): boolean {
  if (!rec.best || !rec.defaultEarn || rec.uplift <= EPS) return false;
  return rec.uplift >= minDollars - EPS || (total > 0 && (rec.uplift / total) * 100 >= minPct - EPS);
}

/** Best card per category for the wallet, used by the onboarding preview ("For groceries, use..."). */
export function bestByCategory(
  walletIds: string[], cat: Catalogue, values: ValueSettings, categories: CategoryId[], total = 100,
) {
  return categories.map((category) => ({
    category,
    best: recommend(walletIds, { total, category }, cat, values).best,
  }));
}
