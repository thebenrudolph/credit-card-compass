/**
 * Credit Card Compass popup: six screens ported from the HTML prototype.
 * On open, the popup reads the active tab (domain, cart total, currency) and predicts the
 * category: the user's saved pick, then the curated merchant map, then page signals. It asks
 * only when it isn't sure. Without a readable page, the user picks category and amount by hand.
 */
import { useEffect, useMemo, useState } from "react";
import { detect, type Confidence } from "../detect/detect";
import { bestByCategory, recommend, worthSwitching } from "../engine/engine";
import type { Card, CardEarn, CategoryId, Preset } from "../engine/types";
import { DEFAULT_STATE, loadState, saveState, type SavedState } from "../storage";
import { catalogue, CATEGORY_UI, dataDateLabel, FIXED_PROGRAMS, money, PICKABLE } from "./data";
import { Icon, Logo, Sprite } from "./icons";
import { readActiveTab, type PageContext } from "./page";
import { rateLabel, reasonText } from "./reason";

type Screen = "welcome" | "wallet" | "preview" | "recommend" | "confirm" | "settings" | "empty";

const cardById = new Map(catalogue.cards.map((c) => [c.id, c]));
const CURRENCIES = ["CAD", "USD", "EUR", "GBP"];

function Art({ card, large }: { card: Card; large?: boolean }) {
  return (
    <img className={`art img${large ? " lg" : ""}`} src={card.art} alt="" width={large ? 76 : 46} height={large ? 48 : 29} />
  );
}

function CategoryDot({ id, className }: { id: CategoryId; className: string }) {
  const k = CATEGORY_UI[id];
  return <span className={`${className} tone-${k.tone}`}><Icon name={k.icon} /></span>;
}

/** What is being bought: from the page when there is one, else typed by the user. */
interface Purchase {
  page: PageContext | null;
  category: CategoryId;
  total: number;
  currency: string;
  /** True when the total came from the page. */
  totalRead: boolean;
  /** True when this site's category was saved earlier or just now. */
  saved: boolean;
  confidence: Confidence;
  /** Where the category came from: saved, map, signals, fallback, or "user" once they pick. */
  source: string;
  /** Plain-language note from the merchant map, e.g. why Walmart isn't grocery. */
  note: string;
  /** Card networks the store doesn't take. */
  notAccepted: string[];
  /** "subtotal" when only a pre-tax subtotal was on the page. */
  totalKind: "total" | "subtotal" | null;
}

interface Session {
  category: CategoryId;
  total: number;
  totalRead: boolean;
  currency: string;
  saved: boolean;
  /** True once the user has seen the category check for this page, or detection was sure. */
  asked: boolean;
  confidence: Confidence;
  source: string;
  note: string;
  notAccepted: string[];
  totalKind: "total" | "subtotal" | null;
}

const BLANK: Session = {
  category: "other", total: 100, totalRead: false, currency: "CAD", saved: false, asked: false,
  confidence: "low", source: "fallback", note: "", notAccepted: [], totalKind: null,
};

export function App() {
  const [state, setState] = useState<SavedState | null>(null);
  const [page, setPage] = useState<PageContext | null>(null);
  const [session, setSession] = useState<Session>(BLANK);
  const [screen, setScreen] = useState<Screen>("welcome");

  useEffect(() => {
    Promise.all([loadState(), readActiveTab().catch(() => null)]).then(([s, p]) => {
      setState(s);
      if (p) {
        const d = detect({ hostname: p.hostname, domain: p.domain, siteKey: p.key, facts: p.facts, overrides: s.overrides });
        // The merchant map's name ("Walmart") reads better than a bare domain.
        setPage(d.merchant ? { ...p, name: d.merchant.name } : p);
        const total = p.facts?.total ?? null;
        const sure = d.confidence !== "low";
        setSession({
          category: d.category,
          total: total ?? 100,
          totalRead: total !== null,
          currency: p.facts?.currency ?? "CAD",
          saved: d.source === "saved",
          asked: sure,
          confidence: d.confidence,
          source: d.source,
          note: d.note,
          notAccepted: d.notAccepted,
          totalKind: total !== null ? p.facts?.totalKind ?? "total" : null,
        });
        setScreen(!s.wallet.length ? "empty" : sure ? "recommend" : "confirm");
      } else {
        setPage(null);
        setSession((x) => ({ ...x, category: s.lastCategory, total: s.lastTotal }));
        setScreen(s.wallet.length ? "recommend" : "welcome");
      }
    });
  }, []);

  const update = (patch: Partial<SavedState>) =>
    setState((prev) => {
      const next = { ...(prev ?? DEFAULT_STATE), ...patch };
      void saveState(next);
      return next;
    });

  if (!state) return <Sprite />;

  const purchase: Purchase = { page, ...session };
  const setPurchase = (patch: Partial<Session>) => {
    setSession((x) => ({ ...x, ...patch }));
    // Without a page, remember the typed category and amount for next time.
    if (!page) {
      const p: Partial<SavedState> = {};
      if (patch.category) p.lastCategory = patch.category;
      if (patch.total) p.lastTotal = patch.total;
      if (Object.keys(p).length) update(p);
    }
  };
  const rememberCategory = () => {
    if (!page) return;
    update({ overrides: { ...state.overrides, [page.key]: session.category } });
    setSession((x) => ({ ...x, saved: true, source: "saved", confidence: "high" }));
  };

  const go = (s: Screen) => {
    if (s === "recommend" && state.wallet.length === 0) s = "empty";
    else if (s === "recommend" && page && !session.asked && screen !== "confirm") s = "confirm";
    setScreen(s);
  };
  const props = { state, update, go, purchase, setPurchase };

  return (
    <>
      <Sprite />
      {screen === "welcome" && <Welcome go={go} />}
      {screen === "wallet" && <Wallet {...props} />}
      {screen === "preview" && <Preview {...props} />}
      {screen === "recommend" && <Recommend {...props} />}
      {screen === "confirm" && <CategoryPick {...props} rememberCategory={rememberCategory} />}
      {screen === "settings" && <Settings {...props} />}
      {screen === "empty" && <Empty go={go} purchase={purchase} />}
    </>
  );
}

interface ScreenProps {
  state: SavedState;
  update: (patch: Partial<SavedState>) => void;
  go: (s: Screen) => void;
  purchase: Purchase;
  setPurchase: (patch: Partial<Session>) => void;
}

/* ---------- 1. Welcome ---------- */
function Welcome({ go }: { go: (s: Screen) => void }) {
  return (
    <section className="screen on" id="welcome">
      <div className="hero">
        <Logo className="hero-logo" />
        <h1 className="display">Credit Card<br /><span>Compass</span></h1>
        <p>Know which card to use before you pay.</p>
      </div>
      <div className="body">
        <h2 className="title-sm">Built for guidance, not payments</h2>
        <ul className="promises">
          <li><Icon name="lock" className="ic" /><div><b>No card numbers, ever</b><span>You pick card products from a list. We never ask for numbers, logins or your name.</span></div></li>
          <li><Icon name="device" className="ic" /><div><b>Stays on this computer</b><span>Your wallet and cart totals never leave your device.</span></div></li>
          <li><Icon name="shield" className="ic" /><div><b>Reads a page only when you ask</b><span>Click the icon at checkout and we look at that tab only.</span></div></li>
        </ul>
      </div>
      <footer className="actions">
        <button className="btn primary" onClick={() => go("wallet")}>Add my cards</button>
      </footer>
    </section>
  );
}

/* ---------- 2. Wallet ---------- */
function Wallet({ state, update, go, purchase }: ScreenProps) {
  const [issuer, setIssuer] = useState("All");
  const [query, setQuery] = useState("");
  const pool = useMemo(
    () => catalogue.cards
      .filter((c) => state.showBusiness || !c.isBusiness || state.wallet.includes(c.id))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [state.showBusiness, state.wallet],
  );
  const issuers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of pool) counts.set(c.issuer, (counts.get(c.issuer) ?? 0) + 1);
    return ["All", ...[...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([i]) => i)];
  }, [pool]);
  const q = query.trim().toLowerCase();
  const list = pool.filter(
    (c) => (issuer === "All" || c.issuer === issuer) && (!q || `${c.name} ${c.issuer}`.toLowerCase().includes(q)),
  );

  const toggle = (id: string) => {
    const wallet = state.wallet.includes(id) ? state.wallet.filter((x) => x !== id) : [...state.wallet, id];
    const defaultCard = state.defaultCard && wallet.includes(state.defaultCard) ? state.defaultCard : wallet[0] ?? null;
    update({ wallet, defaultCard });
  };

  return (
    <section className="screen on" id="wallet">
      <header className="bar">
        <button className="icon-btn" onClick={() => go(state.wallet.length ? "recommend" : "welcome")} aria-label="Back"><Icon name="back" /></button>
        <h2>Your cards</h2>
        <span className="count">{state.wallet.length} selected</span>
      </header>
      <div className="body">
        <label className="search">
          <Icon name="search" className="ic" />
          <input type="search" placeholder={`Search ${pool.length} Canadian cards`} aria-label="Search cards"
            value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="chips" role="group" aria-label="Filter by issuer">
          {issuers.map((i) => (
            <button type="button" key={i} aria-pressed={i === issuer} onClick={() => setIssuer(i)}>{i}</button>
          ))}
        </div>
        <label className="check">
          <input type="checkbox" checked={state.showBusiness} onChange={(e) => update({ showBusiness: e.target.checked })} />
          Show business cards
        </label>
        <ul className="card-list">
          {list.length === 0 && <li className="fine">No cards match “{query}”.</li>}
          {list.map((c) => {
            const sel = state.wallet.includes(c.id);
            const program = c.cashback ? "Cash back" : catalogue.programs[c.program]?.name;
            return (
              <li key={c.id} className={`pick${sel ? " sel" : ""}`} role="checkbox" aria-checked={sel} tabIndex={0}
                onClick={() => toggle(c.id)}
                onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(c.id); } }}>
                <Art card={c} />
                <div className="meta"><b>{c.name}</b><span>{c.issuer} · {program}</span></div>
                <button type="button" className="star" aria-pressed={state.defaultCard === c.id} aria-label="Make default card" title="Default card"
                  onClick={(e) => { e.stopPropagation(); update({ defaultCard: c.id }); }}>
                  <Icon name="star" />
                </button>
                <span className="tick"><Icon name="check" /></span>
              </li>
            );
          })}
        </ul>
      </div>
      <footer className="actions">
        <button className="btn primary" disabled={state.wallet.length === 0} onClick={() => go(purchase.page ? "recommend" : "preview")}>Continue</button>
      </footer>
    </section>
  );
}

/* ---------- 3. Recommendation ---------- */
function useRanking(state: SavedState, p: Purchase, category: CategoryId = p.category) {
  return useMemo(
    () => recommend(
      state.wallet,
      { total: p.total, category, domain: p.page?.domain, currency: p.currency, notAccepted: p.notAccepted },
      catalogue, state.values, state.defaultCard,
    ),
    [state.wallet, p.total, category, p.page, p.currency, p.notAccepted, state.values, state.defaultCard],
  );
}

function PurchaseRow({ purchase, setPurchase, go }: Pick<ScreenProps, "purchase" | "setPurchase" | "go">) {
  const [amount, setAmount] = useState(purchase.total.toFixed(2));
  const k = CATEGORY_UI[purchase.category];
  const commit = (raw: string) => {
    const v = parseFloat(raw.replace(/[$,\s]/g, ""));
    if (Number.isFinite(v) && v > 0 && v < 1_000_000) setPurchase({ total: Math.round(v * 100) / 100, totalRead: false });
    else setAmount(purchase.total.toFixed(2));
  };
  const page = purchase.page;
  return (
    <>
      <div className="merchant">
        <CategoryDot id={purchase.category} className="cat" />
        <button type="button" className="m pick-cat" onClick={() => go("confirm")}>
          <b>{page ? page.name : k.name}{" "}
            {page && <ConfidenceBadge purchase={purchase} />}
          </b>
          <span>{page ? `${k.name} · Change` : "Change category"}</span>
        </button>
        <label className="amount" title="Purchase amount">
          <select aria-label="Currency" value={CURRENCIES.includes(purchase.currency) ? purchase.currency : "other"}
            onChange={(e) => setPurchase({ currency: e.target.value === "other" ? "XXX" : e.target.value })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="other">Other</option>
          </select>
          <input inputMode="decimal" aria-label="Purchase amount" value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") commit((e.target as HTMLInputElement).value); }} />
        </label>
      </div>
      {page && purchase.note && purchase.source === "map" && <p className="fine note">{purchase.note}</p>}
      {purchase.totalRead && purchase.totalKind === "subtotal" && (
        <p className="fine note">Using the subtotal: tax and shipping aren't included yet.</p>
      )}
      {page && !purchase.totalRead && (
        <p className="fine note">{page.facts ? "Couldn't find the cart total on this page." : "This page can't be read."} Check the amount.</p>
      )}
      {purchase.currency !== "CAD" && (
        <p className="fine note">Foreign currency: each card's FX fee is taken off.</p>
      )}
    </>
  );
}

function ConfidenceBadge({ purchase }: { purchase: Purchase }) {
  const [cls, label] =
    purchase.saved ? ["high", "Saved"]
    : purchase.source === "user" ? ["medium", "Your pick"]
    : purchase.confidence === "high" ? ["high", "Matched"]
    : purchase.confidence === "medium" ? ["medium", "Likely"]
    : ["low", "Guess"];
  return <span className={`conf ${cls}`}>{label}</span>;
}

function Recommend({ state, go, purchase, setPurchase }: ScreenProps) {
  const [used, setUsed] = useState(false);
  const rec = useRanking(state, purchase);
  const { best, defaultEarn, uplift } = rec;
  // Quiet mode (PRD R6): when switching gains under $1 and under 1 point, keep the default card.
  const stay = state.quiet && !!best && !!defaultEarn && best !== defaultEarn && !worthSwitching(rec, purchase.total);
  const hero = stay ? defaultEarn : best;
  const rest = rec.ranked.filter((x) => x !== hero);

  return (
    <section className="screen on" id="recommend">
      <header className="bar brand">
        <Logo className="mark" />
        <h2>Compass</h2>
        <button className="icon-btn" onClick={() => go("wallet")} aria-label="Wallet"><Icon name="wallet" /></button>
        <button className="icon-btn" onClick={() => go("settings")} aria-label="Settings"><Icon name="gear" /></button>
      </header>
      <div className="body">
        <PurchaseRow purchase={purchase} setPurchase={setPurchase} go={go} />
        {hero && <BestCard best={hero} defaultEarn={defaultEarn} uplift={stay ? 0 : uplift} quietOver={stay ? best : null} />}
        {rest.length > 0 && <h3 className="label">Your other cards</h3>}
        <ol className="ranked">
          {rest.map((x) => (
            <li key={x.card.id}>
              <Art card={x.card} />
              <div className="meta">
                <b>{x.card.short}{x.card.id === state.defaultCard && <span className="tag">Default</span>}</b>
                <span>{rateLabel(x, catalogue)}</span>
              </div>
              <div className="v">{money(x.earn)}<small>{x.pct.toFixed(1)}%</small></div>
            </li>
          ))}
        </ol>
        {rec.notAccepted.length > 0 && (
          <>
            <h3 className="label">Not accepted here</h3>
            <ol className="ranked off">
              {rec.notAccepted.map((x) => (
                <li key={x.card.id}>
                  <Art card={x.card} />
                  <div className="meta"><b>{x.card.short}</b><span>{purchase.page?.name ?? "This store"} doesn't take {x.card.network}</span></div>
                </li>
              ))}
            </ol>
          </>
        )}
        <p className="fine estimate">Estimate. Rewards data checked {dataDateLabel}. Final category is set by the store's bank.</p>
        <ReportProblem state={state} purchase={purchase} ranked={rec.ranked} />
      </div>
      <footer className="actions split">
        <button className="btn ghost" onClick={() => go("confirm")}>Wrong category?</button>
        <button className={`btn primary${used ? " done" : ""}`} onClick={() => setUsed(true)}>{used ? "Thanks, noted" : "I used this card"}</button>
      </footer>
    </section>
  );
}

function BestCard({ best, defaultEarn, uplift, quietOver }: {
  best: CardEarn; defaultEarn: CardEarn | null; uplift: number;
  /** Quiet mode: the slightly better card the user can skip. */
  quietOver?: CardEarn | null;
}) {
  return (
    <article className="best">
      <div className="top"><Art card={best.card} large /><div><span className="k">{quietOver ? "Your default is fine" : "Use this card"}</span><b>{best.card.short}</b></div></div>
      <div className="earn">
        <span className="big">{money(best.earn)}</span>
        <span className="rate">estimated back<b>{best.pct.toFixed(1)}% value</b></span>
      </div>
      <p className="why">{reasonText(best, catalogue)}</p>
      {defaultEarn && uplift > 0.005 && (
        <div className="uplift"><Icon name="check" />{money(uplift)} more than your {defaultEarn.card.short}</div>
      )}
      {quietOver && (
        <div className="uplift quiet">{quietOver.card.short} earns only {money(quietOver.earn - best.earn)} more here. Not worth switching.</div>
      )}
    </article>
  );
}

/** Alpha feedback: copies what the popup saw and ranked, so a tester can paste it into a message. */
function ReportProblem({ state, purchase, ranked }: { state: SavedState; purchase: Purchase; ranked: CardEarn[] }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const details = {
      version: typeof chrome !== "undefined" && chrome.runtime?.getManifest ? chrome.runtime.getManifest().version : "dev",
      data: catalogue.dataDate,
      site: purchase.page?.hostname ?? null,
      category: purchase.category,
      source: purchase.source,
      confidence: purchase.confidence,
      total: purchase.total,
      totalRead: purchase.totalRead,
      totalKind: purchase.totalKind,
      currency: purchase.currency,
      preset: state.values.preset,
      ranking: ranked.map((x) => `${x.card.id} ${money(x.earn)} (${x.reason.source} ${x.reason.multiplier}x @ ${x.reason.cpp}c)`),
    };
    // Site hostname only: never the page path, cart contents or anything typed on the page.
    await navigator.clipboard.writeText("Credit Card Compass report\n" + JSON.stringify(details, null, 2));
    setCopied(true);
  };
  return (
    <p className="fine report">
      <button type="button" className="linkish" onClick={copy}>{copied ? "Copied. Paste it in your message to Ben." : "Wrong card? Copy details to report it"}</button>
    </p>
  );
}

/* ---------- Onboarding preview: best card for each category ---------- */
function Preview({ state, go }: ScreenProps) {
  const rows = useMemo(() => bestByCategory(state.wallet, catalogue, state.values, PICKABLE), [state.wallet, state.values]);
  return (
    <section className="screen on" id="preview">
      <header className="bar">
        <button className="icon-btn" onClick={() => go("wallet")} aria-label="Back"><Icon name="back" /></button>
        <h2>Your wallet at a glance</h2>
      </header>
      <div className="body">
        <p className="lede">The card that earns the most in each category, per $100 spent. At checkout, click the Compass icon or press Alt+Shift+C.</p>
        <ol className="ranked glance">
          {rows.map(({ category, best }) => best && (
            <li key={category}>
              <CategoryDot id={category} className="dot" />
              <div className="meta"><b>{CATEGORY_UI[category].name}</b><span>{best.card.short}</span></div>
              <div className="v">{money(best.earn)}<small>{best.pct.toFixed(1)}%</small></div>
            </li>
          ))}
        </ol>
      </div>
      <footer className="actions">
        <button className="btn primary" onClick={() => go("recommend")}>Done</button>
      </footer>
    </section>
  );
}

/* ---------- 4. Category check ---------- */
function CategoryPick({ state, go, purchase, setPurchase, rememberCategory }: ScreenProps & { rememberCategory: () => void }) {
  const [remember, setRemember] = useState(true);
  const best = useRanking(state, purchase).best;
  const page = purchase.page;
  const done = () => {
    setPurchase({ asked: true });
    if (page && remember) rememberCategory();
    go("recommend");
  };
  return (
    <section className="screen on" id="confirm">
      <header className="bar">
        <button className="icon-btn" onClick={done} aria-label="Back"><Icon name="back" /></button>
        <h2>{page ? page.domain : "What are you buying?"}</h2>
        {page && !purchase.saved && purchase.confidence === "low" && <span className="conf low">New site</span>}
      </header>
      <div className="body">
        <div className="ask">
          <p className="q">{page ? <>What are you buying on <b>{page.name}</b>?</> : "Pick the closest category"}</p>
          <p className="why">
            {page && purchase.confidence === "low" && purchase.source === "signals" && <>Looks like <b>{CATEGORY_UI[purchase.category].name}</b>, but we're not sure. </>}
            {page
              ? "Pick the closest category. Stores set the real one with their bank, so this is our best match."
              : "Stores set the real category with their bank, so this is our best match."}
            {" "}Online purchase bonuses are added automatically.
          </p>
        </div>
        <div className="cat-grid" role="radiogroup" aria-label="Category">
          {PICKABLE.map((id) => (
            <button type="button" role="radio" key={id} aria-checked={id === purchase.category}
              onClick={() => setPurchase({ category: id, saved: false, source: "user" })}>
              <CategoryDot id={id} className="dot" />{CATEGORY_UI[id].name}
            </button>
          ))}
        </div>
        {best && (
          <div className="mini-result">
            <Art card={best.card} />
            <div className="meta"><b>Best: {best.card.short}</b><span>{CATEGORY_UI[purchase.category].name} on {money(purchase.total)}</span></div>
            <span className="v">{money(best.earn)}</span>
          </div>
        )}
        {page && (
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember for {page.domain}
          </label>
        )}
      </div>
      <footer className="actions">
        <button className="btn primary" onClick={done}>Show my best card</button>
      </footer>
    </section>
  );
}

/* ---------- 5. Settings ---------- */
const PRESET_NOTES: Record<Preset, string> = {
  simple: "Fixed-value redemptions like statement credits. Lowest, safest numbers.",
  benchmark: "Milesopedia benchmark (Nov 3, 2026). Recommended default.",
  maximizer: "Prince of Travel values (Q2 2026), for people who book award travel. Programs it doesn't list use the benchmark.",
};

function Settings({ state, update, go }: ScreenProps) {
  const mine = new Set(state.wallet.map((id) => cardById.get(id)).filter((c): c is Card => !!c && !c.cashback).map((c) => c.program));
  const ids = Object.keys(catalogue.programs).filter((p) => !FIXED_PROGRAMS.has(p));
  ids.sort((a, b) => Number(mine.has(b)) - Number(mine.has(a)) || catalogue.programs[a].name.localeCompare(catalogue.programs[b].name));
  const setPreset = (preset: Preset) => update({ values: { preset, custom: {} } });
  const setCustom = (program: string, raw: string) => {
    const v = parseFloat(raw);
    const custom = { ...state.values.custom };
    if (Number.isFinite(v) && v >= 0 && v < 20) custom[program] = v; else delete custom[program];
    update({ values: { ...state.values, custom } });
  };

  return (
    <section className="screen on" id="settings">
      <header className="bar">
        <button className="icon-btn" onClick={() => go("recommend")} aria-label="Back"><Icon name="back" /></button>
        <h2>Settings</h2>
      </header>
      <div className="body">
        <h3 className="label">Point values</h3>
        <div className="seg" role="radiogroup" aria-label="Valuation preset">
          {(["simple", "benchmark", "maximizer"] as const).map((p) => (
            <button role="radio" key={p} aria-checked={state.values.preset === p} onClick={() => setPreset(p)}>
              {p === "simple" ? "Simple" : p === "benchmark" ? "Benchmark" : "Travel max"}
            </button>
          ))}
        </div>
        <p className="fine">{PRESET_NOTES[state.values.preset]}</p>
        <ul className="values">
          {ids.map((p) => {
            const prog = catalogue.programs[p];
            const custom = p in state.values.custom;
            const value = custom ? state.values.custom[p] : prog.cpp[state.values.preset];
            return (
              <li key={`${p}-${state.values.preset}-${custom}`} className={custom ? "custom" : ""}>
                <div className="meta"><b>{prog.name}</b><span>{mine.has(p) ? "In your wallet" : "Not in your wallet"}</span></div>
                <label className="cpp">
                  <input inputMode="decimal" defaultValue={String(value)} aria-label={`${prog.name} cents per point`}
                    onBlur={(e) => setCustom(p, e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                  <i>¢</i>
                </label>
              </li>
            );
          })}
        </ul>

        <h3 className="label">Recommendations</h3>
        <div className="row">
          <div><b>Default card</b><span>The card you'd use anyway</span></div>
          <select aria-label="Default card" value={state.defaultCard ?? ""} onChange={(e) => update({ defaultCard: e.target.value })}>
            {state.wallet.map((id) => cardById.get(id)).filter((c): c is Card => !!c).map((c) => (
              <option key={c.id} value={c.id}>{c.short}</option>
            ))}
          </select>
        </div>
        <div className="row">
          <div><b>Quiet mode</b><span>Only nudge when switching earns $1 or 1% more</span></div>
          <label className="switch"><input type="checkbox" checked={state.quiet} aria-label="Quiet mode" onChange={(e) => update({ quiet: e.target.checked })} /><i /></label>
        </div>
        <div className="row">
          <div><b>Shortcut</b><span>Open Compass on any page</span></div>
          <kbd>Alt+Shift+C</kbd>
        </div>

        <h3 className="label">Data and privacy</h3>
        <div className="row">
          <div><b>Rewards data</b><span>Version {catalogue.version}, last checked {dataDateLabel}</span></div>
        </div>
        <div className="row">
          <div><b>Site categories</b><span>{Object.keys(state.overrides).length} sites remembered on this computer</span></div>
          {Object.keys(state.overrides).length > 0 && (
            <button type="button" className="btn ghost small" onClick={() => update({ overrides: {} })}>Clear</button>
          )}
        </div>
        <div className="row">
          <div><b>Your data</b><span>Your wallet and settings are saved on this computer only.</span></div>
        </div>
      </div>
    </section>
  );
}

/* ---------- 6. Empty wallet ---------- */
function Empty({ go, purchase }: { go: (s: Screen) => void; purchase: Purchase }) {
  return (
    <section className="screen on" id="empty">
      <header className="bar brand">
        <Logo className="mark" />
        <h2>Compass</h2>
        <button className="icon-btn" onClick={() => go("settings")} aria-label="Settings"><Icon name="gear" /></button>
      </header>
      <div className="body center">
        <div className="ghost-cards"><i /><i /><i /></div>
        <h2 className="title-sm">Add your first card</h2>
        <p className="muted">Pick the cards you hold and Compass will tell you which one earns the most here. It takes about two minutes.</p>
        {purchase.page && (
          <div className="merchant compact">
            <CategoryDot id={purchase.category} className="cat" />
            <div className="m"><b>{purchase.page.name}</b><span>{purchase.page.domain}</span></div>
            {purchase.totalRead && <div className="amt">{money(purchase.total)}<small>cart total</small></div>}
          </div>
        )}
      </div>
      <footer className="actions">
        <button className="btn primary" onClick={() => go("wallet")}>Add my cards</button>
      </footer>
    </section>
  );
}
