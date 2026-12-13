/**
 * Wallet and settings persistence (PRD W4). chrome.storage.local in the extension;
 * localStorage when the popup runs as a plain page (vite dev server, tests).
 * Only card product ids and preferences are stored: never card numbers or names (A1).
 */
import { CATEGORY_IDS, type CategoryId, type ValueSettings } from "./engine/types";

export interface SavedState {
  wallet: string[];
  defaultCard: string | null;
  values: ValueSettings;
  quiet: boolean;
  showBusiness: boolean;
  /** The last category and amount used, so the popup reopens where the user left it. */
  lastCategory: CategoryId;
  lastTotal: number;
  /** Categories the user picked per site (PRD D4), by registrable domain. Stays on this device. */
  overrides: Record<string, CategoryId>;
}

export const DEFAULT_STATE: SavedState = {
  wallet: [],
  defaultCard: null,
  values: { preset: "benchmark", custom: {} },
  quiet: true,
  showBusiness: false,
  lastCategory: "grocery",
  lastTotal: 100,
  overrides: {},
};

const KEY = "ccc:state:v1";
const hasChrome = () => typeof chrome !== "undefined" && !!chrome.storage?.local;

/** Merge whatever was saved over the defaults, dropping anything malformed. */
export function normalize(raw: unknown): SavedState {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<SavedState>;
  const wallet = Array.isArray(s.wallet) ? s.wallet.filter((x): x is string => typeof x === "string") : [];
  const custom: Record<string, number> = {};
  for (const [k, v] of Object.entries(s.values?.custom ?? {})) {
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 20) custom[k] = v;
  }
  const preset = s.values?.preset;
  const isCat = (x: unknown): x is CategoryId => typeof x === "string" && (CATEGORY_IDS as readonly string[]).includes(x);
  const overrides: Record<string, CategoryId> = {};
  for (const [k, v] of Object.entries(s.overrides ?? {})) if (isCat(v)) overrides[k] = v;
  return {
    ...DEFAULT_STATE,
    wallet,
    defaultCard: typeof s.defaultCard === "string" && wallet.includes(s.defaultCard) ? s.defaultCard : wallet[0] ?? null,
    values: { preset: preset === "simple" || preset === "maximizer" ? preset : "benchmark", custom },
    quiet: typeof s.quiet === "boolean" ? s.quiet : DEFAULT_STATE.quiet,
    showBusiness: s.showBusiness === true,
    lastCategory: isCat(s.lastCategory) ? s.lastCategory : DEFAULT_STATE.lastCategory,
    lastTotal: typeof s.lastTotal === "number" && s.lastTotal > 0 ? s.lastTotal : DEFAULT_STATE.lastTotal,
    overrides,
  };
}

export async function loadState(): Promise<SavedState> {
  if (hasChrome()) {
    const got = await chrome.storage.local.get(KEY);
    return normalize(got[KEY]);
  }
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return normalize(null);
  }
}

export async function saveState(state: SavedState): Promise<void> {
  if (hasChrome()) {
    await chrome.storage.local.set({ [KEY]: state });
    return;
  }
  localStorage.setItem(KEY, JSON.stringify(state));
}
