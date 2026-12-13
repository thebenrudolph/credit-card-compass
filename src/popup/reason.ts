/** Turns the engine's reason object into the one-line "why" and the rate label. */
import type { CardEarn, Catalogue } from "../engine/types";
import { CATEGORY_UI } from "./data";

const num = (n: number) => (Number.isInteger(n) ? String(n) : String(+n.toFixed(2)));
const dollars = (n: number) => "$" + n.toLocaleString("en-CA", { maximumFractionDigits: 0 });
const PERIOD = { month: "monthly", statement: "per-statement", year: "yearly" } as const;

/** "5x Amex Membership Rewards at 1.7¢" or "2% cash back". */
export function rateLabel(e: CardEarn, cat: Catalogue): string {
  const r = e.reason;
  if (e.card.cashback) return `${num(r.multiplier)}% cash back`;
  const program = cat.programs[r.program]?.name ?? "points";
  return `${num(r.multiplier)}x ${program} at ${num(r.cpp)}¢`;
}

export function reasonText(e: CardEarn, cat: Catalogue): string {
  const r = e.reason;
  const where =
    r.source === "merchant" ? `at ${r.bonusMerchant}`
    : r.source === "online" ? "on online purchases"
    : `on ${CATEGORY_UI[r.category].name.toLowerCase()}`;
  const parts = [`${rateLabel(e, cat)} ${where}.`];
  if (r.cap && r.capSplit) {
    parts.push(`Only the first ${dollars(r.cap.amount)} earns the bonus (${PERIOD[r.cap.period]} cap); the rest earns ${num(r.cap.after)}${e.card.cashback ? "%" : "x"}.`);
  } else if (r.cap) {
    parts.push(`Assumes you're under the ${dollars(r.cap.amount)} ${PERIOD[r.cap.period]} cap.`);
  }
  if (r.fxFeePct > 0) {
    parts.push(`Includes the ${num(r.fxFeePct)}% foreign transaction fee${e.card.fxFeeKnown ? "" : " (assumed)"}.`);
  } else if (r.foreign) {
    parts.push("No foreign transaction fee.");
  }
  return parts.join(" ");
}
