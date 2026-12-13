"""Build the Credit Card Compass card rewards dataset (JSON, CSV, XLSX)."""
import csv, json, re, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

OUT = sys.argv[1]
CHECKED = "2026-12-12"
MILES = "https://milesopedia.com/en/points-miles-value-canada"
CCG = "https://creditcardgenius.ca/reward-points-calculator/"

# ---------------------------------------------------------------- programs
# default_cpp  = Milesopedia benchmark (PRD default, "Travel maximizer")
# simple_cpp   = fixed-value floor (statement credit / cash / fixed travel) (PRD "Simple" preset)
# pot_cpp      = Prince of Travel value as quoted in the PRD (May 1, 2026); None = not listed
PROGRAMS = {
 "cash":         ("Cash back", 1.0, 1.0, None, "Cash", "1 unit = 1% of spend.", "high"),
 "bonusdollars": ("Desjardins BONUSDOLLARS", 1.0, 1.0, None, MILES, "1 BONUSDOLLAR = $1; Milesopedia lists Desjardins earn as %.", "high"),
 "amex_mr":      ("American Express Membership Rewards", 1.7, 1.0, 2.2, MILES, "Simple = 1,000 pts for $10 statement credit. PRD open question: Cobalt (MR Select) may deserve a lower value; Milesopedia uses 1.7 for all MR cards.", "high"),
 "aeroplan":     ("Air Canada Aeroplan", 2.0, 1.0, 2.0, MILES, "No cash-out; Simple = Air Canada gift cards (~1.0, per Credit Card Genius calculator).", "high"),
 "avion":        ("RBC Avion Rewards (Elite)", 1.7, 1.0, 2.0, MILES, "Simple = travel via RBC Rewards at 1.0; statement credit is 0.58.", "high"),
 "avion_premium":("RBC Avion Rewards (Premium, ION cards)", 1.0, 0.58, None, CCG + "rbc-avion-rewards-premium", "Milesopedia applies 1.7 to all Avion points, but ION cards earn Premium points that cannot use the air travel chart or airline transfers, so 1.0 (travel) is used. Review.", "medium"),
 "scene":        ("Scene+", 1.0, 1.0, 1.0, MILES, "", "high"),
 "aventura":     ("CIBC Aventura", 1.0, 0.6, 1.0, MILES, "Simple value approximate (statement credit/gift cards).", "medium"),
 "td":           ("TD Rewards", 0.5, 0.25, 0.5, MILES, "0.5 = travel via Expedia for TD; statement credit ~0.25.", "high"),
 "bmo":          ("BMO Rewards", 0.67, 0.67, 0.67, MILES, "Travel/investments 0.67.", "high"),
 "blue_rewards": ("BMO Blue Rewards", 0.67, 0.67, None, MILES, "", "medium"),
 "nbc":          ("National Bank a la carte Rewards", 0.9, 0.4, None, MILES, "Simple = statement credit 0.4 (CCG calculator).", "high"),
 "mbna":         ("MBNA Rewards", 1.0, 0.83, None, MILES, "Simple = cash/statement credit: 0.83 on World Elite, 0.5 on Platinum Plus (card override).", "high"),
 "pc_optimum":   ("PC Optimum", 0.1, 0.1, None, MILES, "10,000 pts = $10 at Loblaw/Shoppers.", "high"),
 "triangle":     ("Canadian Tire Triangle (CT Money)", 1.0, 1.0, None, MILES, "CT$1 = $1, spendable only at Canadian Tire family stores.", "high"),
 "westjet":      ("WestJet Rewards", 1.0, 1.0, 1.0, MILES, "", "high"),
 "marriott":     ("Marriott Bonvoy", 1.0, 1.0, 0.8, MILES, "No cash-out; Simple = default.", "high"),
 "hilton":       ("Hilton Honors", 0.5, 0.5, None, MILES, "No cash-out; Simple = default.", "high"),
 "viporter":     ("Porter VIPorter", 1.5, 1.0, None, MILES, "Simple value approximate.", "medium"),
 "avios":        ("British Airways Club (Avios)", 2.0, 1.0, None, MILES, "Simple value approximate.", "medium"),
 "flying_blue":  ("Air France KLM Flying Blue", 1.9, 1.0, None, MILES, "Simple value approximate.", "medium"),
 "asia_miles":   ("Cathay Pacific Asia Miles", 1.5, 1.0, None, MILES, "Simple value approximate.", "medium"),
 "united":       ("United MileagePlus", 1.5, 1.0, None, "assumed", "Not in Milesopedia's table; 1.5 assumed. Review.", "low"),
 "adapta":       ("CIBC Adapta", 0.667, 0.667, None, "https://milesopedia.com/en/credit-card/cibc-adapta-mastercard/", "Value implied by Milesopedia's card page.", "medium"),
 "more_rewards": ("More Rewards (Save-On-Foods)", 0.2, 0.2, None, "https://milesopedia.com/en/credit-card/more-rewards-rbc-visa-card/", "Value implied by Milesopedia's card page.", "medium"),
 "moi":          ("Metro Moi Rewards", 0.8, 0.8, None, "https://milesopedia.com/en/credit-card/moi-rbc-visa-credit-card/", "Value implied by Milesopedia's card page.", "medium"),
 "vancity":      ("Vancity Rewards", 1.0, 1.0, None, "https://milesopedia.com/en/credit-card/vancity-enviro-visa-infinite/", "Value implied by Milesopedia's card page.", "medium"),
 "atb":          ("ATB Rewards", 1.0, 1.0, None, "https://milesopedia.com/en/credit-card/atb-world-elite-mastercard/", "Value implied by Milesopedia's card page.", "low"),
}
CARD_SIMPLE_OVERRIDE = {"mbna-rewards-platinum-plus-mastercard": 0.5}

# ---------------------------------------------------------------- categories
CATS = [  # id, label, source codes, MCC group, note
 ("grocery", "Grocery", ["gro"], "5411, 5422, 5441, 5451, 5462, 5499", "Supercentres (Walmart 5310) and warehouse clubs (Costco 5300) usually do NOT code as grocery."),
 ("dining", "Dining and food delivery", ["din"], "5812, 5813, 5814", "Delivery apps usually code 5812/5814; some issuers exclude them."),
 ("gas_ev", "Gas and EV charging", ["gas"], "5541, 5542, 5552, 5983", "Warehouse-club gas (Costco) often codes 5542 but some cards exclude it."),
 ("transit_rideshare", "Transit and rideshare", ["trn"], "4111, 4112, 4121, 4131, 4789", "4121 = taxis and rideshare (Uber, Lyft)."),
 ("travel", "Travel (flights, hotels, car rental)", ["tvl"], "3000-3350, 4511 (airlines); 3351-3500, 7512, 7513 (car rental); 3501-3999, 7011 (hotels); 4411, 4722, 7033", "Airline/hotel co-brand bonuses are merchant-specific (see merchant_bonuses)."),
 ("streaming_digital", "Streaming and digital subscriptions", ["str"], "4899, 5815, 5816, 5817, 5818", "4899 also covers cable TV."),
 ("drugstore", "Drugstore and pharmacy", ["drg", "hlt"], "5912", "Shoppers Drug Mart and Rexall code 5912; PC cards' pharmacy bonus is Shoppers only."),
 ("entertainment", "Entertainment", ["ent"], "7832, 7841, 7911, 7922, 7929, 7932, 7933, 7941, 7991, 7996, 7999", ""),
 ("recurring_bills", "Recurring bills (pre-authorized, utilities, telecom)", ["rec", "tel"], "4812, 4814, 4899, 4900 (plus any merchant billed as a recurring payment)", "Recurring is a billing flag, not an MCC. Where a card only bonuses telecom/internet it is noted in caps_notes."),
 ("home_improvement", "Home improvement", ["hom"], "5200, 5211, 5231, 5251, 5261", "No card in this set has a generic home-improvement bonus; merchant bonuses only."),
 ("office_supplies", "Office supplies (mostly business cards)", ["off"], "5111, 5943, 5044", ""),
 ("online_shopping", "Online purchases", ["onl"], "card-not-present flag (no single MCC)", "Neo and NBC define this by transaction channel, not MCC."),
 ("convenience", "Convenience stores", ["cnv"], "5499, 5411 (varies)", ""),
 ("liquor", "Liquor stores", ["liq"], "5921", ""),
 ("warehouse_clubs", "Warehouse clubs", ["whc"], "5300", ""),
 ("other", "All other purchases", ["all"], "everything else", "Base rate."),
]
CODE2CAT = {c: cid for cid, _, codes, _, _ in CATS for c in codes}

ISSUER_CHECKED = set("""
american-express-cobalt-card american-express-gold-rewards-card the-platinum-card green-card-american-express
simplycash-from-american-express simplycash-preferred-from-american-express american-express-aeroplan-card
american-express-aeroplan-reserve-card hilton-honors-american-express-card marriott-bonvoy-american-express-card
american-express-business-platinum-card american-express-business-gold-rewards-card
marriott-bonvoy-business-american-express-card american-express-aeroplan-business-reserve-card
avion-visa-infinite-rbc rbc-avion-visa-infinite-privilege-card rbc-avion-visa-platinum westjet-rbc-world-elite-mastercard-card
westjet-rbc-mastercard-card rbc-ion-visa-card rbc-ion-plus-visa-card moi-rbc-visa-credit-card more-rewards-rbc-visa-card
more-rewards-rbc-visa-infinite-card rbc-cash-back-mastercard-card rbc-cash-back-preferred-world-elite-mastercard-card
td-aeroplan-visa-infinite-card td-first-class-travel-visa-infinite-card td-cash-back-visa-infinite-card
cibc-aventura-visa-infinite-card cibc-aeroplan-visa-infinite-card cibc-aventura-visa-infinite-privilege-card
cibc-aeroplan-visa-infinite-privilege-card cibc-aventura-gold-visa-card cibc-aventura-visa-card cibc-aero-platinum-visa-card
cibc-adapta-mastercard cibc-dividend-visa-infinite-card cibc-dividend-platinum-visa-card cibc-dividend-visa-card cibc-costco-mastercard
scene-visa-card scotiabank-passport-visa-infinite-card scotiabank-gold-american-express-card scotiabank-american-express-card
scotiabank-platinum-american-express nbc-world-elite-mastercard wealthsimple-visa-infinite-card wealthsimple-visa-infinite-privilege-card
td-platinum-travel-visa-card td-rewards-visa-card td-cash-back-visa-card td-aeroplan-visa-platinum-card td-aeroplan-visa-infinite-privilege-card
scotia-momentum-visa-infinite-card scotia-momentum-visa-card scotia-momentum-no-fee-visa-card scotia-momentum-mastercard scotiabank-passport-visa-infinite-privilege-card
nbc-platinum-mastercard nbc-world-mastercard nbc-allure-mastercard nbc-echo-cashback-mastercard
cibc-visa-aventura-en cibc-aero-platinum-visa-card-for-students cibc-dividend-visa-card-for-students cibc-aventura-visa-card-for-business
cibc-aerogold-visa-card-for-business cibc-costco-mastercard-for-business
bmo-ascend-world-elite-mastercard bmo-cashback-world-elite-mastercard bmo-cashback-mastercard bmo-cashback-mastercard-for-students
bmo-eclipse-visa-infinite-card bmo-eclipse-rise-visa-card bmo-eclipse-visa-infinite-privilege-card bmo-viporter-world-elite-mastercard bmo-viporter-mastercard
bmo-blue-rewards-mastercard bmo-blue-rewards-world-elite-mastercard bmo-blue-rewards-business-mastercard bmo-blue-rewards-world-elite-business-mastercard
bmo-cashback-world-elite-business-mastercard bmo-cashback-business-mastercard bmo-rewards-business-mastercard bmo-ascend-business-mastercard
rbc-avion-visa-infinite-business-card westjet-rbc-world-elite-mastercard-business rbc-visa-avion-business rbc-business-cash-back-mastercard-card
td-business-travel-visa-card td-aeroplan-visa-business-card td-business-cash-back-visa-card
scotia-momentum-for-business-visa-card scotia-momentum-for-business-no-fee-visa-card scotiabank-passport-visa-infinite-business-card
neo-world-mastercard-shop neo-world-mastercard-gas neo-world-mastercard-everywhere neo-world-elite-mastercard-shop neo-world-elite-mastercard-gas
neo-world-elite-mastercard-everywhere neo-secured-world-mastercard-shop neo-secured-world-mastercard-gas neo-secured-world-mastercard-everywhere
neo-secured-world-elite-mastercard-shop neo-secured-world-elite-mastercard-gas neo-secured-world-elite-mastercard-everywhere
desjardins-bonus-visa-card desjardins-cash-back-visa-card desjardins-cash-back-mastercard desjardins-odyssey-gold-visa-card
desjardins-cash-back-world-elite-mastercard desjardins-odyssey-world-elite-mastercard-card desjardins-odyssey-visa-infinite-privilege-card
pc-world-elite-mastercard pc-insiders-world-elite-mastercard tangerine-money-back-credit-card tangerine-world-mastercard
tangerine-rewards-world-elite-mastercard rogers-red-world-legend-mastercard simplii-financial-cash-back-visa-card home-trust-preferred-visa
""".split())

FX = {"scotiabank-passport-visa-infinite-privilege-card":0,"capital-one-quicksilver-world-elite-mastercard":0,"scotiabank-platinum-american-express":0,
 "scotiabank-passport-visa-infinite-card":0,"rogers-red-world-legend-mastercard":0,"united-mileageplus-neo-world-elite-mastercard":3,
 "capital-one-quicksilver-world-mastercard":0,"home-trust-preferred-visa":0,"wealthsimple-visa-infinite-card":0,"brim-world-elite-mastercard":1.5,
 "atb-world-elite-mastercard":2.9,"atb-gold-cash-rewards-mastercard":2.9,"scotiabank-gold-american-express-card":0,
 "scotiabank-passport-visa-infinite-business-card":0,"prepaid-mastercard-koho-extra":0,"brim-mastercard":1.5,
 "bmo-eclipse-visa-infinite-privilege-card":0,"wealthsimple-visa-infinite-privilege-card":0,"prepaid-mastercard-koho-essential":1.5,
 "prepaid-mastercard-koho-everything":0}
FX_UNKNOWN = {"bmo-ascend-business-mastercard","vancity-enviro-visa-classic","bmo-cashback-world-elite-business-mastercard",
 "vancity-enviro-visa-infinite-privilege","eq-bank-card","marriott-bonvoy-bright-american-express-card","scotiagold-passport-visa-card","vancity-enviro-visa-gold"}

CARD_NOTES = {
 "cibc-costco-mastercard-for-business": "Issuer page: 3% Costco gas and restaurants, 2% Costcobusinesscentre.ca, 1% everything else including other gas.",
 "cibc-aerogold-visa-card-for-business": "Issuer page: fee $180, rising to $200 on Jan 12, 2027. No gas bonus.",
 "cibc-aventura-visa-card-for-business": "Issuer page: fee $139; 2x via CIBC Rewards Centre; 1.5x gas/EV, travel, transportation.",
 "bmo-blue-rewards-mastercard": "bmo.com: top rate applies at Blue Rewards Travel (powered by Expedia) and Blue Rewards partners (Pharmasave, Global Pet Foods and others).",
 "bmo-blue-rewards-world-elite-mastercard": "bmo.com: top rate applies at Blue Rewards Travel (powered by Expedia) and Blue Rewards partners (Pharmasave, Global Pet Foods and others).",
 "bmo-blue-rewards-business-mastercard": "bmo.com: top rate applies at Blue Rewards Travel (powered by Expedia) and Blue Rewards partners.",
 "bmo-blue-rewards-world-elite-business-mastercard": "bmo.com: top rate applies at Blue Rewards Travel (powered by Expedia) and Blue Rewards partners.",
 "scotia-momentum-visa-infinite-card": "Issuer page: 4% groceries and recurring bills including subscriptions; 2% gas/EV, transit/rideshare, food delivery.",
 "nbc-world-mastercard": "Issuer page: earn rate tiered by annual spend (1.25 pts/$ on the first $20k, rising to 2).",
 "nbc-allure-mastercard": "Issuer page shows 1 pt per $2, plus an ambiguous 'up to 1%' on gas, grocery and online. Verify.",
 "westjet-rbc-world-elite-mastercard-business": "Issuer page: up to 6 WestJet points per $1 on WestJet flights (varies), 3 on WestJet Vacations and telecom/shipping/electronics.",
 "td-business-travel-visa-card": "Issuer page: 6 pts/$ on foreign currency purchases too (FX fee still applies).",
 "rbc-avion-visa-infinite-business-card": "Issuer page: 1.25 pts/$ on up to $75,000 a year.",
 "scotiagold-passport-visa-card": "Issuer page returned 404 on Dec 12, 2026; card may be discontinued. Verify.",
 "desjardins-bonus-visa-card": "2% categories apply to the first $3,600 of purchases a year.",
 "desjardins-cash-back-visa-card": "2% categories apply to the first $3,600 of purchases a year.",
 "desjardins-cash-back-mastercard": "2% categories apply to the first $3,600 of purchases a year.",
 "desjardins-odyssey-visa-infinite-privilege-card": "3% grocery rate applies to the first $25,000 a year.",
 "simplii-financial-cash-back-visa-card": "Issuer page: 4% restaurants/bars/coffee on first $5,000/yr; 1.5% gas, grocery, drugstore, pre-authorized on first $15,000/yr.",
 "rogers-red-world-legend-mastercard": "Issuer page: 5% on Rogers purchases; 2% elsewhere with an eligible Rogers service (1.5% without).",
 "rogers-world-elite-mastercard": "Issuer page: 5% on eligible Rogers purchases.",
 "rogers-mastercard": "Issuer page: 5% on eligible Rogers purchases.",
 "home-trust-preferred-visa": "Issuer page: 1% cash back, no annual or FX fee.",
 "pc-mastercard": "PC bonuses apply only at Loblaw banners, Shoppers and Esso/Mobil; fuel bonus is 30 pts per litre (~20 pts/$ at $1.50/L).",
 "pc-world-mastercard": "PC bonuses apply only at Loblaw banners, Shoppers and Esso/Mobil; fuel bonus is per litre (~20 pts/$ at $1.50/L).",
 "pc-world-elite-mastercard": "PC bonuses apply only at Loblaw banners, Shoppers and Esso/Mobil; fuel bonus is per litre (~20 pts/$ at $1.50/L).",
 "pc-insiders-world-elite-mastercard": "PC bonuses apply only at Loblaw banners, Shoppers and Esso/Mobil; fuel bonus is per litre (~20 pts/$ at $1.50/L).",
 "cibc-adapta-mastercard": "1.5x applies to your top 3 spending categories each month (dynamic); the engine cannot know them in advance, so category rates show the 1x base.",
 "scotiabank-gold-american-express-card": "6x merchant group is Sobeys-family stores (Sobeys, Safeway, IGA, FreshCo, Foodland, Thrifty Foods) per our reading; Milesopedia calls it 'partner brand'. Verify.",
 "scotiabank-passport-visa-infinite-card": "3x merchant group is Sobeys-family stores per our reading; Milesopedia calls it 'partner brand'. Verify.",
 "td-first-class-travel-visa-infinite-card": "8x on Expedia for TD confirmed on td.com.",
 "wealthsimple-visa-infinite-card": "Issuer page: 2% on everything, 0% FX fee, annual fee waived for eligible Wealthsimple clients.",
 "wealthsimple-visa-infinite-privilege-card": "Issuer page: 2% on everything, 0% FX fee, 6 lounge passes; fee shown is Milesopedia's ($240), waived for eligible clients. Verify fee.",
 "cibc-costco-mastercard": "Issuer page: 3% restaurants and Costco gas, 2% other gas/EV and Costco.ca, 1% elsewhere including Costco warehouses.",
 "triangle-world-elite-mastercard": "Grocery excludes Costco and Walmart per Triangle terms (not re-verified).",
 "american-express-aeroplan-reserve-card": "Issuer notice: annual fee rises to $799 on Jan 12, 2027.",
 "american-express-aeroplan-card": "Issuer notice: annual fee rises to $150 on Jan 12, 2027.",
 "american-express-aeroplan-business-reserve-card": "Issuer notice: annual fee rises to $799 on Jan 12, 2027.",
 "marriott-bonvoy-american-express-card": "Issuer notice: annual fee rises to $150 on Feb 9, 2027.",
 "cibc-aeroplan-visa-infinite-card": "Issuer notice: annual fee rises to $159 on Jan 12, 2027.",
 "cibc-aeroplan-visa-infinite-privilege-card": "Issuer notice: annual fee rises to $699 on Jan 12, 2027.",
 "more-rewards-rbc-visa-card": "rbc.com: 5 pts at 700+ grocery, pharmacy and partner locations (not all grocery stores).",
 "more-rewards-rbc-visa-infinite-card": "rbc.com: 8 pts at 700+ partner locations (not all grocery stores).",
 "rbc-ion-visa-card": "Earns Avion Premium points; see program note on value.",
 "rbc-ion-plus-visa-card": "Earns Avion Premium points; see program note on value.",
 "mastercard-rewards-amazon-qc": "Milesopedia shows 1% flat; Amazon/Whole Foods boosts not captured. Verify on mbna.ca.",
}

ART = json.load(open("card_art.json"))
ISSUER_URL = {"American Express":"https://www.americanexpress.com/en-ca/credit-cards/","RBC":"https://www.rbcroyalbank.com/credit-cards/",
 "TD":"https://www.td.com/ca/en/personal-banking/products/credit-cards","CIBC":"https://www.cibc.com/en/personal-banking/credit-cards.html",
 "Scotiabank":"https://www.scotiabank.com/ca/en/personal/credit-cards.html","National Bank":"https://www.nbc.ca/personal/mastercard-credit-cards.html",
 "Wealthsimple":"https://www.wealthsimple.com/en-ca/credit-card"}

def parse_earn(e):
    rules, merch, caps = {}, [], []
    for tok in e.split(";"):
        tok = tok.strip()
        m = re.match(r"^(@?)([^:]+):([\d.]+)(?:\[(.+)\])?$", tok)
        if not m: raise ValueError(tok)
        at, key, rate, cap = m.groups(); rate = float(rate)
        if at:
            merch.append({"merchant": key, "multiplier": rate, "cap": cap}); continue
        if key == "top3": caps.append("1.5x in top 3 monthly categories (dynamic)"); continue
        cat = CODE2CAT[key]
        if cap: caps.append(f"{cat}: {cap}")
        if key == "tel" and "rec" not in e: caps.append("recurring_bills bonus is telecom/internet only")
        if key == "tel" and cat in rules: continue  # rec wins
        rules[cat] = max(rules.get(cat, 0), rate)
    return rules, merch, caps

cards = []
for line in open("cards_raw.txt"):
    if line.startswith("#") or not line.strip(): continue
    slug, name, issuer, network, prog, fee, fyf, biz, earn = line.rstrip("\n").split("|")
    rules, merch, caps = parse_earn(earn)
    p = PROGRAMS[prog]; dcpp, scpp = p[1], CARD_SIMPLE_OVERRIDE.get(slug, p[2])
    base = rules["other"]
    mult = {cid: rules.get(cid, base) for cid, *_ in CATS if cid != "other"}
    mult["other"] = base
    eff = {k: round(v * dcpp, 3) for k, v in mult.items()}
    eff_s = {k: round(v * scpp, 3) for k, v in mult.items()}
    fx = FX.get(slug, None if slug in FX_UNKNOWN else 2.5)
    verified = slug in ISSUER_CHECKED
    conf = "high" if verified else ("medium" if p[6] != "low" else "low")
    if slug in CARD_NOTES and "Verify" in CARD_NOTES[slug]: conf = "medium" if conf == "high" else conf
    cards.append({
        "id": slug, "name": name, "issuer": issuer, "network": network, "is_business": biz == "1",
        "annual_fee": float(fee), "first_year_fee": float(fyf) if fyf else float(fee),
        "rewards_program": prog, "rewards_program_name": p[0],
        "earn_unit": "% cash back" if prog in ("cash", "bonusdollars") else "points per $1",
        "multipliers": mult, "merchant_bonuses": [dict(b, effective_pct=round(b["multiplier"] * dcpp, 3)) for b in merch],
        "caps_notes": "; ".join(caps), "fx_fee_pct": fx,
        "foreign_currency_net_pct": None if fx is None else round(base * dcpp - fx, 3),
        "cpp_default": dcpp, "cpp_simple": scpp,
        "effective_pct_default": eff, "effective_pct_simple": eff_s,
        "best_category": max(((k, v) for k, v in eff.items()), key=lambda kv: kv[1])[0],
        "source_url": f"https://milesopedia.com/en/credit-card/{slug}/",
        "issuer_url": ISSUER_URL.get(issuer) if verified else None,
        "card_art_file": "card-art/" + ART[slug]["file"], "card_art_source_url": ART[slug]["src"],
        "verification": "Milesopedia + issuer page" if verified else "Milesopedia only",
        "confidence": conf, "notes": CARD_NOTES.get(slug, ""), "date_checked": CHECKED,
    })

cards.sort(key=lambda c: (-max(c["effective_pct_default"].values()), c["name"]))
programs = [{"id": k, "name": v[0], "cpp_default_milesopedia": v[1], "cpp_simple": v[2], "cpp_prince_of_travel": v[3],
             "source": v[4], "notes": v[5], "confidence": v[6], "date_checked": CHECKED} for k, v in PROGRAMS.items()]
categories = [{"id": c[0], "label": c[1], "mcc_codes": c[3], "notes": c[4]} for c in CATS]

meta = {"dataset": "Credit Card Compass: Canadian credit card rewards", "version": "0.2.0", "date_checked": CHECKED,
        "card_count": len(cards), "formula": "effective % = multiplier (points per $1) x cents per point; cash back passes through",
        "sources": ["Milesopedia card pages and valuation table (https://milesopedia.com/en/compare/credit-cards/)",
                    f"Issuer pages for {sum(c['verification'] != 'Milesopedia only' for c in cards)} cards (Amex, RBC, TD, CIBC, Scotiabank, National Bank, BMO, Wealthsimple, Neo, Desjardins, PC Financial, Tangerine, Rogers, Simplii, Home Trust)",
                    "Credit Card Genius calculator pages for some 'Simple' floor values (read manually; no card data taken)"],
        "caveats": ["Caps are recorded as text in caps_notes; the effective rates assume the cap is not reached.",
                    "Merchant-specific bonuses (Air Canada, Costco gas, Loblaw, Sobeys...) are in merchant_bonuses, not in the category rates.",
                    "Welcome bonuses, insurance and statement credits are excluded.",
                    "Card art: 320x202 WebP in card-art/ (extension-ui/src/card-art). Image source column gives the original image URL (issuer site or Milesopedia's copy of the issuer art); vertical cards are turned sideways."]}
json.dump({"meta": meta, "programs": programs, "categories": categories, "cards": cards},
          open(f"{OUT}/cards.json", "w"), indent=1, ensure_ascii=False)

catids = [c[0] for c in CATS]
cols = ["id", "name", "issuer", "network", "is_business", "annual_fee", "first_year_fee", "rewards_program_name", "earn_unit",
        "cpp_default", "cpp_simple"] + [f"x_{c}" for c in catids] + [f"pct_{c}" for c in catids] + [f"simple_pct_{c}" for c in catids] + \
       ["fx_fee_pct", "foreign_currency_net_pct", "merchant_bonuses", "caps_notes", "best_category", "verification", "confidence",
        "notes", "source_url", "issuer_url", "card_art_file", "card_art_source_url", "date_checked"]
rows = []
for c in cards:
    r = {k: c.get(k) for k in cols if k in c}
    for k in catids:
        r[f"x_{k}"] = c["multipliers"][k]; r[f"pct_{k}"] = c["effective_pct_default"][k]; r[f"simple_pct_{k}"] = c["effective_pct_simple"][k]
    r["merchant_bonuses"] = "; ".join(f"{b['merchant']} {b['multiplier']}x ({b['effective_pct']}%)" + (f" [{b['cap']}]" if b["cap"] else "") for b in c["merchant_bonuses"])
    rows.append(r)
with open(f"{OUT}/cards.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); w.writerows(rows)

# ---------------------------------------------------------------- xlsx
wb = Workbook(); hdr = Font(bold=True, color="FFFFFF"); fill = PatternFill("solid", fgColor="040774")
def sheet(ws, headers, data, widths=None):
    ws.append(headers)
    for cell in ws[1]: cell.font = hdr; cell.fill = fill; cell.alignment = Alignment(wrap_text=True, vertical="top")
    for d in data: ws.append(d)
    ws.freeze_panes = "C2" if len(headers) > 8 else "A2"; ws.auto_filter.ref = ws.dimensions
    for i, h in enumerate(headers, 1):
        ws.column_dimensions[get_column_letter(i)].width = (widths or {}).get(h, max(10, min(40, len(str(h)) + 2)))

main = ["Card", "Issuer", "Network", "Business", "Annual fee ($)", "Program", "Cents/pt (default)"] + \
       [f"{lbl} %" for _, lbl, *_ in CATS] + ["FX fee %", "Foreign currency net %", "Merchant bonuses", "Caps", "Verification", "Confidence", "Notes", "Source", "Card art file", "Card art image source"]
ws = wb.active; ws.title = "Effective % (default)"
sheet(ws, main, [[c["name"], c["issuer"], c["network"], "Yes" if c["is_business"] else "", c["annual_fee"], c["rewards_program_name"], c["cpp_default"]] +
                 [c["effective_pct_default"][k] for k in catids] + [c["fx_fee_pct"], c["foreign_currency_net_pct"], rows[i]["merchant_bonuses"], c["caps_notes"],
                  c["verification"], c["confidence"], c["notes"], c["source_url"], c["card_art_file"], c["card_art_source_url"]] for i, c in enumerate(cards)],
      {"Card": 44, "Issuer": 16, "Program": 30, "Merchant bonuses": 50, "Caps": 50, "Notes": 60, "Source": 50, "Card art file": 40, "Card art image source": 70})
ws2 = wb.create_sheet("Effective % (simple)")
sheet(ws2, ["Card", "Issuer", "Program", "Cents/pt (simple)"] + [f"{lbl} %" for _, lbl, *_ in CATS],
      [[c["name"], c["issuer"], c["rewards_program_name"], c["cpp_simple"]] + [c["effective_pct_simple"][k] for k in catids] for c in cards], {"Card": 44, "Program": 30})
ws3 = wb.create_sheet("Multipliers (raw)")
sheet(ws3, ["Card", "Program", "Earn unit"] + [lbl for _, lbl, *_ in CATS],
      [[c["name"], c["rewards_program_name"], c["earn_unit"]] + [c["multipliers"][k] for k in catids] for c in cards], {"Card": 44, "Program": 30})
ws4 = wb.create_sheet("Point valuations")
sheet(ws4, ["Program id", "Program", "Default (Milesopedia) cents/pt", "Simple cents/pt", "Prince of Travel cents/pt", "Source", "Notes", "Confidence", "Checked"],
      [[p["id"], p["name"], p["cpp_default_milesopedia"], p["cpp_simple"], p["cpp_prince_of_travel"], p["source"], p["notes"], p["confidence"], p["date_checked"]] for p in programs],
      {"Program": 36, "Source": 50, "Notes": 70})
ws5 = wb.create_sheet("Categories to MCC")
sheet(ws5, ["Category id", "Label", "MCC codes", "Notes"], [[c["id"], c["label"], c["mcc_codes"], c["notes"]] for c in categories], {"Label": 40, "MCC codes": 60, "Notes": 80})
ws6 = wb.create_sheet("About")
for r in [["Dataset", meta["dataset"]], ["Checked", CHECKED], ["Cards", len(cards)], ["Formula", meta["formula"]]] + \
         [["Source", s] for s in meta["sources"]] + [["Caveat", s] for s in meta["caveats"]]: ws6.append(r)
ws6.column_dimensions["A"].width = 12; ws6.column_dimensions["B"].width = 120
wb.save(f"{OUT}/cards.xlsx")
print(len(cards), "cards;", sum(c["verification"] != "Milesopedia only" for c in cards), "issuer-checked")
