/** The bundled catalogue plus display details the popup needs per category. */
import catalogueJson from "../data/catalogue.json";
import type { Catalogue, CategoryId } from "../engine/types";

export const catalogue = catalogueJson as unknown as Catalogue;

type Tone = "grocery" | "dining" | "gas" | "travel" | "other";
export const CATEGORY_UI: Record<CategoryId, { name: string; icon: string; tone: Tone }> = {
  grocery: { name: "Grocery", icon: "cart", tone: "grocery" },
  dining: { name: "Dining & delivery", icon: "fork", tone: "dining" },
  gas_ev: { name: "Gas & EV", icon: "fuel", tone: "gas" },
  transit_rideshare: { name: "Transit & rideshare", icon: "train", tone: "travel" },
  travel: { name: "Travel", icon: "plane", tone: "travel" },
  streaming_digital: { name: "Streaming", icon: "play", tone: "dining" },
  drugstore: { name: "Drugstore", icon: "pill", tone: "grocery" },
  entertainment: { name: "Entertainment", icon: "ticket", tone: "gas" },
  recurring_bills: { name: "Recurring bills", icon: "receipt", tone: "other" },
  home_improvement: { name: "Home improvement", icon: "hammer", tone: "gas" },
  office_supplies: { name: "Office supplies", icon: "edit", tone: "other" },
  online_shopping: { name: "Online shopping", icon: "globe", tone: "travel" },
  convenience: { name: "Convenience", icon: "store", tone: "gas" },
  liquor: { name: "Liquor", icon: "glass", tone: "dining" },
  warehouse_clubs: { name: "Warehouse clubs", icon: "box", tone: "grocery" },
  other: { name: "All other", icon: "bag", tone: "other" },
};

/** Categories a user can pick. Online shopping is applied automatically, since every checkout is online. */
export const PICKABLE: CategoryId[] = catalogue.categories
  .map((c) => c.id)
  .filter((id) => id !== "online_shopping");

/** Programs whose value is fixed at 1¢ (cash back), so they aren't editable in settings. */
export const FIXED_PROGRAMS = new Set(["cash", "bonusdollars"]);

export const dataDateLabel = new Date(catalogue.dataDate + "T12:00:00").toLocaleDateString("en-CA", {
  month: "short", day: "numeric", year: "numeric",
});

export const money = (n: number) => (n < 0 ? "-$" : "$") + Math.abs(n).toFixed(2);
