/**
 * Credit Card Compass popup: six screens ported from the HTML prototype.
 * Phase 1: the user picks the category and amount by hand. Phase 2 fills them from the
 * checkout page, and Phase 3 adds detection confidence.
 */
import { useEffect, useMemo, useState } from "react";
import { recommend } from "../engine/engine";
import type { Card, CardEarn, CategoryId, Preset } from "../engine/types";
import { DEFAULT_STATE, loadState, saveState, type SavedState } from "../storage";
import { catalogue, CATEGORY_UI, dataDateLabel, FIXED_PROGRAMS, money, PICKABLE } from "./data";
import { Icon, Logo, Sprite } from "./icons";
import { rateLabel, reasonText } from "./reason";

type Screen = "welcome" | "wallet" | "recommend" | "confirm" | "settings" | "empty";

const cardById = new Map(catalogue.cards.map((c) => [c.id, c]));

function Art({ card, large }: { card: Card; large?: boolean }) {
  return (
    <img className={`art img${large ? " lg" : ""}`} src={card.art} alt="" width={large ? 76 : 46} height={large ? 48 : 29} />
  );
}

function CategoryDot({ id, className }: { id: CategoryId; className: string }) {
  const k = CATEGORY_UI[id];
  return <span className={`${className} tone-${k.tone}`}><Icon name={k.icon} /></span>;
}

export function App() {
  const [state, setState] = useState<SavedState | null>(null);
  const [screen, setScreen] = useState<Screen>("welcome");

  useEffect(() => {
    loadState().then((s) => {
      setState(s);
      setScreen(s.wallet.length ? "recommend" : "welcome");
    });
  }, []);

  const update = (patch: Partial<SavedState>) =>
    setState((prev) => {
      const next = { ...(prev ?? DEFAULT_STATE), ...patch };
      void saveState(next);
      return next;
    });

  if (!state) return <Sprite />;

  const go = (s: Screen) => setScreen(s === "recommend" && state.wallet.length === 0 ? "empty" : s);

  return (
    <>
      <Sprite />
      {screen === "welcome" && <Welcome go={go} />}
      {screen === "wallet" && <Wallet state={state} update={update} go={go} />}
      {screen === "recommend" && <Recommend state={state} update={update} go={go} />}
      {screen === "confirm" && <CategoryPick state={state} update={update} go={go} />}
      {screen === "settings" && <Settings state={state} update={update} go={go} />}
      {screen === "empty" && <Empty go={go} />}
    </>
  );
}

interface ScreenProps {
  state: SavedState;
  update: (patch: Partial<SavedState>) => void;
  go: (s: Screen) => void;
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
function Wallet({ state, update, go }: ScreenProps) {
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
        <button className="btn primary" disabled={state.wallet.length === 0} onClick={() => go("recommend")}>Continue</button>
      </footer>
    </section>
  );
}

/* ---------- 3. Recommendation ---------- */
function useRanking(state: SavedState, category: CategoryId) {
  return useMemo(
    () => recommend(state.wallet, { total: state.lastTotal, category }, catalogue, state.values, state.defaultCard),
    [state.wallet, state.lastTotal, category, state.values, state.defaultCard],
  );
}

function Recommend({ state, update, go }: ScreenProps) {
  const [used, setUsed] = useState(false);
  const [amount, setAmount] = useState(state.lastTotal.toFixed(2));
  const rec = useRanking(state, state.lastCategory);
  const { best, defaultEarn, uplift } = rec;
  const rest = rec.ranked.slice(1);
  const k = CATEGORY_UI[state.lastCategory];

  const commitAmount = (raw: string) => {
    const v = parseFloat(raw.replace(/[$,\s]/g, ""));
    if (Number.isFinite(v) && v > 0 && v < 1_000_000) update({ lastTotal: Math.round(v * 100) / 100 });
    else setAmount(state.lastTotal.toFixed(2));
  };

  return (
    <section className="screen on" id="recommend">
      <header className="bar brand">
        <Logo className="mark" />
        <h2>Compass</h2>
        <button className="icon-btn" onClick={() => go("wallet")} aria-label="Wallet"><Icon name="wallet" /></button>
        <button className="icon-btn" onClick={() => go("settings")} aria-label="Settings"><Icon name="gear" /></button>
      </header>
      <div className="body">
        <div className="merchant">
          <CategoryDot id={state.lastCategory} className="cat" />
          <button type="button" className="m pick-cat" onClick={() => go("confirm")}>
            <b>{k.name}</b><span>Change category</span>
          </button>
          <label className="amount" title="Purchase amount">
            <i>$</i>
            <input inputMode="decimal" aria-label="Purchase amount" value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onBlur={(e) => commitAmount(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") commitAmount((e.target as HTMLInputElement).value); }} />
          </label>
        </div>
        {best && <BestCard best={best} defaultEarn={defaultEarn} uplift={uplift} />}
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
        <p className="fine estimate">Estimate. Rewards data checked {dataDateLabel}. Final category is set by the store's bank.</p>
      </div>
      <footer className="actions split">
        <button className="btn ghost" onClick={() => go("confirm")}>Change category</button>
        <button className={`btn primary${used ? " done" : ""}`} onClick={() => setUsed(true)}>{used ? "Thanks, noted" : "I used this card"}</button>
      </footer>
    </section>
  );
}

function BestCard({ best, defaultEarn, uplift }: { best: CardEarn; defaultEarn: CardEarn | null; uplift: number }) {
  return (
    <article className="best">
      <div className="top"><Art card={best.card} large /><div><span className="k">Use this card</span><b>{best.card.short}</b></div></div>
      <div className="earn">
        <span className="big">{money(best.earn)}</span>
        <span className="rate">estimated back<b>{best.pct.toFixed(1)}% value</b></span>
      </div>
      <p className="why">{reasonText(best, catalogue)}</p>
      {defaultEarn && uplift > 0.005 && (
        <div className="uplift"><Icon name="check" />{money(uplift)} more than your {defaultEarn.card.short}</div>
      )}
    </article>
  );
}

/* ---------- 4. Category pick ---------- */
function CategoryPick({ state, update, go }: ScreenProps) {
  const rec = useRanking(state, state.lastCategory);
  const best = rec.best;
  return (
    <section className="screen on" id="confirm">
      <header className="bar">
        <button className="icon-btn" onClick={() => go("recommend")} aria-label="Back"><Icon name="back" /></button>
        <h2>What are you buying?</h2>
      </header>
      <div className="body">
        <div className="ask">
          <p className="q">Pick the closest category</p>
          <p className="why">Stores set the real category with their bank, so this is our best match. Online purchase bonuses are added automatically.</p>
        </div>
        <div className="cat-grid" role="radiogroup" aria-label="Category">
          {PICKABLE.map((id) => (
            <button type="button" role="radio" key={id} aria-checked={id === state.lastCategory} onClick={() => update({ lastCategory: id })}>
              <CategoryDot id={id} className="dot" />{CATEGORY_UI[id].name}
            </button>
          ))}
        </div>
        {best && (
          <div className="mini-result">
            <Art card={best.card} />
            <div className="meta"><b>Best: {best.card.short}</b><span>{CATEGORY_UI[state.lastCategory].name} on {money(state.lastTotal)}</span></div>
            <span className="v">{money(best.earn)}</span>
          </div>
        )}
      </div>
      <footer className="actions">
        <button className="btn primary" onClick={() => go("recommend")}>Show my best card</button>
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
          <div><b>Your data</b><span>Your wallet and settings are saved on this computer only.</span></div>
        </div>
      </div>
    </section>
  );
}

/* ---------- 6. Empty wallet ---------- */
function Empty({ go }: { go: (s: Screen) => void }) {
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
      </div>
      <footer className="actions">
        <button className="btn primary" onClick={() => go("wallet")}>Add my cards</button>
      </footer>
    </section>
  );
}
