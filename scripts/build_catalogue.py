"""Build the slim catalogue the extension ships, from the full dataset.

Usage: python3 scripts/build_catalogue.py [data/source/cards.json] [src/data/catalogue.json]

What it does on top of copying fields:
- caps_notes text -> structured caps ({categories, amount, period, after, shared})
- merchant_bonuses -> adds the web domains each bonus applies to (MERCHANT_DOMAINS below)
- keeps multipliers and point values, not precomputed effective rates, so the
  engine can re-rank when the user changes presets or custom values.
Fails loudly if a cap can't be parsed or a merchant bonus has no domain entry.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data/source/cards.json"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "src/data/catalogue.json"

# Web domains (eTLD+1) where each merchant bonus can be earned online.
# An empty list means the bonus is in-store only or through an issuer travel portal,
# so the extension never applies it at an ordinary checkout.
# ASSUMPTION: hand-built Dec 13, 2026 from each brand's public site. Verify before beta.
LOBLAW_GROCERY = [
    "loblaws.ca", "pcexpress.ca", "realcanadiansuperstore.ca", "atlanticsuperstore.ca",
    "nofrills.ca", "zehrs.ca", "fortinos.ca", "valumart.ca", "wholesaleclub.ca",
    "yourindependentgrocer.ca", "independentcitymarket.ca", "provigo.ca", "maxi.ca",
]

# Store bonuses the dataset (v0.2.0) is missing, checked Dec 13, 2026. Applied on top of
# cards.json until the dataset itself is fixed.
EXTRA_BONUSES = {
    # Milesopedia "Is it worth getting a Walmart Mastercard?" (updated Nov 18, 2026):
    # both cards earn 3% at Walmart.ca and in Walmart stores, 1% elsewhere.
    "walmart-rewards-world-mastercard": [
        {"merchant": "Walmart", "domains": ["walmart.ca"], "multiplier": 3.0, "capNote": None}],
    "walmart-rewards-mastercard": [
        {"merchant": "Walmart", "domains": ["walmart.ca"], "multiplier": 3.0, "capNote": None}],
    # MBNA Amazon.ca Rewards Mastercard (NerdWallet review, Sep 2025; Milesopedia card page):
    # 2.5% at Amazon.ca and Whole Foods with Prime, 1.5% without. Uses the Prime rate.
    "mastercard-rewards-amazon-qc": [
        {"merchant": "Amazon.ca and Whole Foods (with Prime)", "domains": ["amazon.ca", "wholefoodsmarket.com"],
         "multiplier": 2.5, "capNote": "2.5% needs Amazon Prime; 1.5% without"}],
}

MERCHANT_DOMAINS = {
    "Air Canada": ["aircanada.com"],
    "Blue Rewards Travel (Expedia) and partners (Pharmasave, Global Pet Foods, others)": [],
    "CIBC Rewards Centre travel": [],
    "CIBC by Expedia": [],
    # Triangle's 4% list (triangle.canadiantire.ca, Dec 2026): Canadian Tire, Sport Chek, Mark's /
    # L'Equipeur, Party City, Atmosphere, Pro Hockey Life, participating Sports Experts.
    "Canadian Tire / Sport Chek / Mark's": [
        "canadiantire.ca", "sportchek.ca", "marks.com", "partycity.ca", "atmosphere.ca",
        "prohockeylife.com", "sportsexperts.ca",
    ],
    "Cathay Pacific": ["cathaypacific.com"],
    "Costco gas stations": [],
    "Costco.ca": ["costco.ca"],
    "Costcobusinesscentre.ca": ["costcobusinesscentre.ca"],
    "Esso / Mobil fuel (30 pts per litre)": [],
    "Expedia for TD": [],
    "Hilton hotels": ["hilton.com"],
    "Hyatt": ["hyatt.com"],
    # Every Loblaw grocery banner's site, plus Joe Fresh, which PC Financial lists with them.
    "Loblaw banner grocery stores": LOBLAW_GROCERY + ["joefresh.com"],
    "Marriott Bonvoy hotels": ["marriott.com"],
    "More Rewards partner stores (Save-On-Foods, Pharmasave and others)": ["saveonfoods.com"],
    "Porter Airlines": ["flyporter.com"],
    "Rogers purchases": ["rogers.com"],
    "Scene+ Travel hotels and car rentals": [],
    "Shoppers Drug Mart / Pharmaprix": ["shoppersdrugmart.ca", "pharmaprix.ca"],
    "Sobeys-family grocery stores": [
        "sobeys.com", "safeway.ca", "iga.net", "foodland.ca", "freshco.com",
        "thriftyfoods.com", "voila.ca",
    ],
    "United Airlines": ["united.com"],
    "WestJet": ["westjet.com"],
    "WestJet Vacations": ["westjet.com"],
}

CAP_RE = re.compile(
    r"^(?P<cat>[a-z_]+): cap \$(?P<amt>[\d,]+)/(?P<period>month|statement|yr)"
    r"(?: (?P<scope>combined|total))?, then (?P<after>[\d.]+)%?$"
)
PERIOD = {"month": "month", "statement": "statement", "yr": "year"}


def parse_caps(text, card_id, categories):
    """Return (caps, notes). Categories that share one amount and period are one cap."""
    caps, notes, seen = {}, [], set()
    for part in filter(None, (p.strip() for p in (text or "").split(";"))):
        m = CAP_RE.match(part)
        if not m:
            notes.append(part)
            continue
        cat = m["cat"]
        if cat not in categories:
            raise SystemExit(f"{card_id}: unknown category in cap: {part}")
        if cat in seen:
            continue  # the dataset repeats some entries
        seen.add(cat)
        amount = float(m["amt"].replace(",", ""))
        shared = m["scope"] is not None
        key = (amount, m["period"], float(m["after"]), shared) if shared else (cat,)
        cap = caps.setdefault(key, {
            "categories": [], "amount": amount, "period": PERIOD[m["period"]],
            "after": float(m["after"]), "shared": shared,
        })
        cap["categories"].append(cat)
    return list(caps.values()), notes


def short_name(name):
    s = re.sub(r"\s*(Credit )?Card$", "", name).strip()
    return s


def main():
    d = json.loads(SRC.read_text())
    categories = [c["id"] for c in d["categories"]]
    programs = {}
    for p in d["programs"]:
        programs[p["id"]] = {
            "id": p["id"], "name": p["name"],
            "cpp": {
                "benchmark": p["cpp_default_milesopedia"],
                "simple": p["cpp_simple"],
                "maximizer": p["cpp_prince_of_travel"] or p["cpp_default_milesopedia"],
            },
        }
    cards = []
    missing = set()
    for c in d["cards"]:
        caps, cap_notes = parse_caps(c["caps_notes"], c["id"], categories)
        bonuses = []
        for b in c["merchant_bonuses"]:
            if b["merchant"] not in MERCHANT_DOMAINS:
                missing.add(b["merchant"])
                continue
            bonuses.append({
                "merchant": b["merchant"], "domains": MERCHANT_DOMAINS[b["merchant"]],
                "multiplier": b["multiplier"], "capNote": b["cap"],
            })
        known = {b["merchant"] for b in bonuses}
        bonuses += [b for b in EXTRA_BONUSES.get(c["id"], []) if b["merchant"] not in known]
        prog = programs[c["rewards_program"]]
        override = {}
        if c["cpp_default"] != prog["cpp"]["benchmark"]:
            override["benchmark"] = c["cpp_default"]
        if c["cpp_simple"] != prog["cpp"]["simple"]:
            override["simple"] = c["cpp_simple"]
        card = {
            "id": c["id"], "name": c["name"], "short": short_name(c["name"]),
            "issuer": c["issuer"], "network": c["network"], "isBusiness": c["is_business"],
            "annualFee": c["annual_fee"], "program": c["rewards_program"],
            "cashback": c["earn_unit"] == "% cash back",
            "multipliers": {k: c["multipliers"][k] for k in categories},
            "merchantBonuses": bonuses, "caps": caps, "capNotes": cap_notes,
            # ASSUMPTION: unknown FX fee -> the usual 2.5%, flagged so the UI can say so.
            "fxFeePct": 2.5 if c["fx_fee_pct"] is None else c["fx_fee_pct"],
            "fxFeeKnown": c["fx_fee_pct"] is not None, "art": c["card_art_file"],
            "notes": c["notes"], "confidence": c["confidence"],
        }
        if override:
            card["cppOverride"] = override
        cards.append(card)
    if missing:
        raise SystemExit("No MERCHANT_DOMAINS entry for: " + "; ".join(sorted(missing)))
    out = {
        "version": d["meta"]["version"], "dataDate": d["meta"]["date_checked"],
        "categories": [{"id": c["id"], "label": c["label"]} for c in d["categories"]],
        "programs": programs, "cards": cards,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(cards)} cards, {len(programs)} programs -> {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
