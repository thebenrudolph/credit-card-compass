# Credit Card Compass

Chrome extension (Manifest V3) that tells a Canadian shopper which card in their wallet earns the most on a purchase, in dollars. Guidance only: it never asks for card numbers and never touches payments.

**Status: Phase 3 (detects the category).** When you open the popup on a web page, it reads that tab's domain, cart total and currency, then predicts the category: your saved pick for the site first, then a hand-curated map of 130 Canadian shopping sites (`src/data/merchants.json`), then page signals (schema.org types and English/French keywords). It only asks when it isn't sure, and shows a badge (Saved, Matched, Likely, Guess). Stores that don't take a network (Costco and Amex) set those cards aside. When a cart page shows only a subtotal, the popup uses it and says so. See the [build plan](https://claude.ai/artifact/YWRgKSaHZRaZ7s6feEoR4D) for all phases.

## Try it
```sh
npm install
npm run build          # type-checks, then builds dist/
```
Then open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick the `dist` folder. First install opens the welcome screen in a tab. After that, click the toolbar icon or press Alt+Shift+C.

`npm run dev` serves the popup at http://localhost:5173/popup.html as a normal page; it saves to localStorage instead of chrome.storage.

## Layout
| Path | What it is |
| --- | --- |
| `src/engine/` | Earn engine (pure TypeScript) and its tests. `engine.test.ts` holds hand-checked golden cases. |
| `src/popup/` | React popup: six screens, styles, icon sprite, reason text. |
| `src/storage.ts` | Wallet and settings in `chrome.storage.local` (localStorage outside the extension). |
| `src/reader/readPage.ts` | Page reader, injected into the active tab only on click (activeTab). Self-contained so `executeScript` can serialize it. Fixtures in `src/reader/fixtures/`. |
| `src/popup/page.ts` | Reads the active tab and works out the registrable domain (tldts). |
| `src/background.ts` | MV3 service worker. Opens the welcome tab on install. |
| `src/data/catalogue.json` | Generated. The slim catalogue the extension ships. Don't edit by hand. |
| `data/source/` | The full card dataset (v0.2.0) and the scripts that built it. |
| `scripts/build_catalogue.py` | Builds `catalogue.json` from `data/source/cards.json`. |
| `public/` | Copied into `dist/` as is: `manifest.json` and card art. |

## Data
Rewards data comes from Milesopedia card pages, fact-checked against issuer pages (dataset v0.2.0, checked Dec 12, 2026). To change a card, edit the dataset, then run `npm run build:data`. CI fails if `catalogue.json` is out of date.

`build_catalogue.py` also:
- turns cap text ("cap $2,500/month combined, then 1") into structured caps;
- adds the web domains each merchant bonus applies to (`MERCHANT_DOMAINS`; hand-built, to verify before beta);
- assumes a 2.5% FX fee for the 8 cards with no FX data, and flags them (`fxFeeKnown: false`).

## How a recommendation is worked out
For each card in the wallet: pick the best of the category rate, the card's online-purchase rate and any merchant bonus for the domain; value points at the chosen preset (Milesopedia benchmark by default) or the user's custom value; split the total at a cap if this cart alone passes it; subtract the FX fee when the page isn't in CAD. Rank by dollars, ties to the default card. Annual fees and welcome bonuses are ignored.

## Scripts
`npm test` (Vitest) · `npm run typecheck` · `npm run build` · `npm run package` (zip for the Web Store) · `npm run build:data`

## Privacy
Only card product ids and preferences are stored, on this device. Permissions: `activeTab`, `scripting`, `storage`. No access to any site until you click the icon or press the shortcut, and then only that tab. The reader takes the domain, title, description, site name, schema.org types, cart total, currency and up to 20 product names; never form fields or card details. Nothing leaves the device.
