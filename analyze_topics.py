"""Turn data/raw/extra into docs/topics-data.js: topic measures, country types, splits, household budgets and policy history.

    python analyze_topics.py      (run after analyze.py, whose results it reuses)
"""
import json, warnings
from functools import lru_cache
from pathlib import Path
import numpy as np, openpyxl, pandas as pd
import topics as T
from analyze import FRESH, cluster_block, load, scale, sig
from catalog import COUNTRIES
from sources import EXTRA, OWID

DOCS = Path(__file__).parent / "docs"
NAMES = {"Slovak Republic": "Slovakia", "Korea": "South Korea", "Czech Republic": "Czechia"}
COVER = .75     # a measure needs this share of countries before it can shape the country types

@lru_cache(None)
def raw(name): return pd.read_csv(EXTRA / f"{name}.csv", low_memory=False)
def ox(name, **k):
    d = raw(name)
    for c, v in k.items(): d = d[d[c].astype(str) == v]
    d = d.rename(columns={"REF_AREA": "entity", "TIME_PERIOD": "year", "OBS_VALUE": "value"})[["entity", "year", "value"]]
    if d.duplicated(["entity", "year"]).any(): raise SystemExit(f"{name} {k}: more than one value per country and year")
    return d.astype({"year": int, "value": float})
def ow(slug):
    d = load(next(c for c in OWID if c.startswith(slug)))[0]
    col = [c for c in d.columns if c not in ("entity", "code", "year", "owid_region")][0]
    return d.rename(columns={col: "value"})[["entity", "year", "value"]].dropna()
@lru_cache(None)
def sheet(book, name): return list(openpyxl.load_workbook(EXTRA / f"{book}.xlsx", read_only=True, data_only=True)[name].iter_rows(values_only=True))
def country(x):
    x = str(x or "").strip().rstrip("0123456789,* "); x = NAMES.get(x, x)
    return x if x in COUNTRIES else None
isnum = lambda x: isinstance(x, (int, float)) and not isinstance(x, bool) and np.isfinite(x)

def tenure_years(name, tenure):
    """HC1.2 sheets: a row with the country, then one row per tenure. -> entity/year/value in percent"""
    rows, out, c = sheet("housing_costs", name), [], None
    years = next(r for r in rows if r and sum(str(x)[:2] == "20" for x in r) > 8)
    for r in rows:
        if r[0] and not str(r[0]).startswith(("Own", "Rent")): c = country(r[0])     # other countries must reset c too
        elif c and str(r[0]).startswith(tenure): out += [(c, int(str(y)[:4]), 100 * v) for y, v in zip(years[1:], r[1:]) if isnum(v) and str(y)[:2] == "20"]
    return pd.DataFrame(out, columns=["entity", "year", "value"])
def tenure_quintiles(tenure):
    """HC1.2.A2: five income groups per year. -> {country: (year, [five percentages])}, latest year since 2015 that has the bottom and middle groups"""
    rows, out, c = sheet("housing_costs", "HC12_A2"), {}, None
    head = next(r for r in rows if r and sum(str(x)[:2] == "20" for x in r) > 8)
    starts = [(i, int(str(x)[:4])) for i, x in enumerate(head) if str(x)[:2] == "20"]
    for r in rows:
        if r[0] and not str(r[0]).startswith(("Own", "Rent")): c = country(r[0])     # other countries must reset c too
        elif c and str(r[0]).startswith(tenure):
            full = [(y, [100 * v if isnum(v) else np.nan for v in r[i:i + 5]]) for i, y in starts if y >= 2015 and len(r) >= i + 5 and isnum(r[i]) and isnum(r[i + 2])]
            if full: out[c] = max(full, key=lambda x: x[0])
    return out
def leave(name, cols):
    out = {}
    for r in sheet("leave", name)[11:]:
        c = country(r[0])
        if c and c not in out and all(isnum(r[i]) for i in cols): out[c] = [float(r[i]) for i in cols]
    return out
def leave_history(col):
    out = [(country(r[0]), int(r[1]), float(r[col])) for r in sheet("leave_history", "Time-Series")[8:] if r[0] and country(r[0]) and isnum(r[col])]
    return pd.DataFrame(out, columns=["entity", "year", "value"]).drop_duplicates(["entity", "year"])
def subsidised():
    out = []
    for r in sheet("tenure", "HM1.3.1")[4:]:
        if len(r) > 17 and country(r[13]) and isnum(r[17]) and r[17] > 0: out.append((country(r[13]), 2022, 100 * r[17]))
    return pd.DataFrame(out, columns=["entity", "year", "value"])
def growth(d, n, compound=False):
    """Percent change over n years; from yearly rates when compound is set."""
    w = d[d.entity.isin(COUNTRIES)].pivot(index="year", columns="entity", values="value").sort_index()
    w = w.reindex(range(int(w.index.min()), int(w.index.max()) + 1))
    g = 100 * ((1 + w / 100).rolling(n, min_periods=n).apply(np.prod, raw=True) - 1) if compound else 100 * (w / w.shift(n) - 1)
    return g.stack().rename("value").reset_index()[["entity", "year", "value"]]

def common(d):
    """Cut a series at the last year every country has, so that all are compared over the same years."""
    last = d[d.entity.isin(COUNTRIES) & (d.year >= FRESH)].groupby("entity").year.max()
    return d[d.year <= last.min()]
def recent(d, since=2023):
    """Drop countries whose series stopped early: a change since 2015 that ends in 2016 says nothing."""
    last = d.groupby("entity").year.max()
    return d[d.entity.isin(last[last >= since].index)]

def price_level(item):
    """Drops years where a price level more than halves or doubles at once: the OECD's 2024 figures for Croatia are off by the old kuna-euro rate."""
    d = ox("ppp", ANALYTICAL_CATEGORIES=item).sort_values(["entity", "year"])
    step = d.value / d.groupby("entity").value.shift()
    return d[~((step < .5) | (step > 2))]
def newest(a, b, item):
    """The same series from two classifications: for each country, take the one that runs later (the newer one on a tie)."""
    old, new = ox(a, EXPENDITURE=item), ox(b, EXPENDITURE=item)
    lo, ln = old.groupby("entity").year.max(), new.groupby("entity").year.max()
    use = {c for c in ln.index if ln[c] >= lo.get(c, 0)}
    return pd.concat([new[new.entity.isin(use)], old[~old.entity.isin(use)]])
def share(*items):
    """Percent of household spending. All items of a country come from one classification, so nothing is counted twice."""
    out = {}
    for name in ("spend", "spend18"):
        w = pd.concat([ox(name, EXPENDITURE=i).assign(i=i) for i in ("_T", *items)]).pivot(index=["entity", "year"], columns="i", values="value").dropna()
        for c, g in (100 * w[list(items)].sum(axis=1) / w["_T"]).rename("value").reset_index().groupby("entity"):
            if c not in out or g.year.max() >= out[c].year.max(): out[c] = g
    return pd.concat(out.values())[["entity", "year", "value"]]

@lru_cache(None)
def median_share():
    """Median full-time wage as a share of the average one, by country and year. The OECD publishes average wages only, but
    gives the minimum wage relative to both, and dividing one by the other yields this. Countries without a minimum wage
    use Eurostat's pay survey. Each country sticks to one source; gaps are filled in, and ends held for up to five years."""
    a, b = (ox("minave", AGGREGATION_OPERATION=k).query("value > 0").set_index(["entity", "year"]).value for k in ("MEAN", "MEDIAN"))
    o = (a / b).dropna().rename("value").reset_index()
    s = raw("ses"); s = pd.DataFrame(dict(entity=s.REF_AREA, year=s.TIME_PERIOD, value=s.MED_E_EUR / s.MEAN_E_EUR))
    d = pd.concat([o, s[~s.entity.isin(o.entity)]])
    w = d.pivot(index="year", columns="entity", values="value").reindex(range(1985, 2031))
    w = w.interpolate(limit_area="inside").ffill(limit=5).bfill(limit=5)
    assert w.stack().between(.5, 1).all()
    return w
def at_median(d67, d100=None):
    """A figure for someone on the median wage. With one frame: average pay -> median pay. With two: the tax and benefit models
    are run at 67% and 100% of the average wage, and the median worker sits between those, so draw a line between them."""
    r = median_share().stack().rename("r").rename_axis(["year", "entity"]).reset_index()
    if d100 is None: return d67.merge(r, on=["entity", "year"]).assign(value=lambda x: x.value * x.r)[["entity", "year", "value"]]
    d = d67.merge(d100, on=["entity", "year"], suffixes=("", "_hi")).merge(r, on=["entity", "year"])
    return d.assign(value=d.value + (d.value_hi - d.value) * (d.r - .67) / .33)[["entity", "year", "value"]]
def single(measure, unit): return at_median(*[ox("tw", MEASURE=measure, UNIT_MEASURE=unit, HOUSEHOLD_TYPE="S_C0", INCOME_PRINCIPAL=a) for a in ("AW67", "AW100")])
def jobless(month): return at_median(*[ox("nrr", INCOME_PREV=a, UNEMP_DURATION=month) for a in ("AW67", "AW100")])

def direct_health():
    """Out-of-pocket health spending per person as a share of median take-home pay, both in the same year's dollars."""
    d = ow("out-of-pocket-expenditure-per-capita").merge(single("NIAT", "USD_PPP"), on=["entity", "year"], suffixes=("", "_net"))
    return d.assign(value=100 * d.value / d.value_net)[["entity", "year", "value"]]
def health_costs():
    """The same plus the premiums in topics.PREMIUMS. Those cover one year, so these countries keep only their latest figure."""
    d = direct_health(); net = single("NIAT", "XDC").sort_values("year").groupby("entity").value.last()
    for c, p in T.PREMIUMS.items():
        last = d[d.entity == c].year.max()
        d = d[(d.entity != c) | (d.year == last)]
        d.loc[d.entity == c, "value"] += 100 * p["single"] / net[c]
    return d

def frames():
    minus100 = lambda d: d.assign(value=d.value - 100)
    care = ox("ncc", HOUSEHOLD_TYPE="C_C2", INCOME_CURR="AW100", INCOME_PART="AW67")
    tw = lambda **k: ox("tw", **k)
    mothers, fathers = leave("Table PF2.1.A", (8, 9, 10)), leave("Table PF2.1.B", (8, 9, 10))
    one = lambda d: pd.DataFrame([(c, 2024, v[2]) for c, v in d.items()], columns=["entity", "year", "value"])
    pay = at_median(ox("wage"))
    f = dict(
        a_net=single("NIAT", "USD_PPP"), a_rent=tenure_years("HC12_A1", "Rent"),
        a_ydh=recent(minus100(ox("house", MEASURE="HPI_YDH"))), a_care=care, a_food=ow("share-of-consumer"), a_oop=ow("share-of-out-of-pocket"), a_health=health_costs(), a_util=share("CP044", "CP045"), a_trans=share("CP07"),
        a_infl=growth(common(ow("inflation")), 5, True), a_wage=growth(pay, 10), a_frag=ox("wealth"), a_pov=ox("idd", AGE="_T"),
        a_rhp=minus100(ox("house", MEASURE="RHP")), a_price=price_level("E011"),
        a_tax=tw(MEASURE="NPATR", HOUSEHOLD_TYPE="C_C2", INCOME_PRINCIPAL="AW100", INCOME_SPOUSE="AW67"), a_social=subsidised(), a_minc=ox("ia", HOUSEHOLD_TYPE="S_C0"),
        l_epl=ox("epl", MEASURE="EPL_OV", VERSION="VERSION4"), l_temp=ox("epl", MEASURE="EPL_T", VERSION="VERSION4"), l_cbc=ox("cbc"), l_tud=ox("tud"),
        l_nrr2=jobless("M2"), l_nrr13=jobless("M13"), l_mat=one(mothers), l_pat=one(fathers), l_min=ox("minave", AGGREGATION_OPERATION="MEDIAN").query("value > 0"), l_wage=pay,
        l_gwg=ox("gwg", AGGREGATION_OPERATION="MEDIAN"), l_low=ox("deci", AGGREGATION_OPERATION="D5_1"))
    extra = pd.read_csv(Path(__file__).parent / "data" / "extra_outcomes.csv")
    f.update({i: g[["entity", "year", "value"]] for i, g in extra.groupby("id")})
    if f["l_min"].value.max() < 2: f["l_min"] = f["l_min"].assign(value=f["l_min"].value * 100)
    for k in ("a_pov", "a_frag"):
        if f[k].value.max() <= 1: f[k] = f[k].assign(value=f[k].value * 100)
    h = dict(h_epl=ox("epl", MEASURE="EPL_OV", VERSION="VERSION1"), h_temp=ox("epl", MEASURE="EPL_T", VERSION="VERSION1"), h_min=f["l_min"],
             h_mat=leave_history(12), h_pat=leave_history(19), h_nrr13=f["l_nrr13"], h_care=care)
    return f, h, mothers, fathers

def latest(d, since=FRESH):
    d = d[d.entity.isin(COUNTRIES) & (d.year >= since)].sort_values("year").groupby("entity").tail(1).set_index("entity")
    return d.value.astype(float).reindex(COUNTRIES), d.year.reindex(COUNTRIES)
def wide(d, start):
    p = d[d.entity.isin(COUNTRIES) & (d.year >= start)].pivot(index="entity", columns="year", values="value").reindex(COUNTRIES)
    return [int(y) for y in p.columns], [[sig(v) for v in r] if np.isfinite(r).any() else None for r in p.to_numpy(float)]
nums = lambda s: [sig(float(v)) for v in s]

def best_k(b):
    """Clearest split that leaves no type with fewer than three countries (falls back to the clearest split)."""
    ok = {k: v for k, v in b["k"].items() if min(np.bincount(v["labels"])) >= 3}
    return max(ok or b["k"], key=lambda k: (ok or b["k"])[k]["sil"])

def price_levels(house):
    """Price level per item (OECD = 100) and the same against local pay (median country = 100)."""
    lev = {c: latest(price_level(c))[0] for c, *_ in T.PRICES if c}
    pay = latest(single("NIAT", "USD_PPP").query("year <= 2024"))[0] * lev["E011"] / 100     # take-home pay at market exchange rates
    rel = {c: v / pay for c, v in lev.items()}
    items = [dict(label=l, level=nums(lev[c]) if c else None, pay=nums(100 * rel[c] / rel[c].median()) if c else None, cpi=k) for c, l, k in T.PRICES]
    cpi = {}
    for *_, k in T.PRICES:
        if k: cpi[k] = wide(newest("cpi", "cpi18", k), 2000)
    years = sorted({y for v in cpi.values() for y in v[0]})
    line = lambda v: [None if r is None else [dict(zip(v[0], r)).get(y) for y in years] for r in v[1]]
    return dict(items=items, years=years, cpi={k: line(v) for k, v in cpi.items()})

def quintile_history(tenure, fifth):
    rows, out, c = sheet("housing_costs", "HC12_A2"), [], None
    head = next(r for r in rows if r and sum(str(x)[:2] == "20" for x in r) > 8)
    starts = [(i, int(str(x)[:4])) for i, x in enumerate(head) if str(x)[:2] == "20"]
    for r in rows:
        if r[0] and not str(r[0]).startswith(("Own", "Rent")): c = country(r[0])
        elif c and str(r[0]).startswith(tenure): out += [(c, y, 100 * r[i + fifth]) for i, y in starts if len(r) > i + fifth and isnum(r[i + fifth])]
    return pd.DataFrame(out, columns=["entity", "year", "value"])

def trend_lines(f, infl, rate):
    """Everything the Over time page can draw: one entry per subject, one line set per kind of household or group."""
    fam = [("Single, median wage", "S_C0", "median", "_Z"), ("Single, lower wage", "S_C0", "AW67", "_Z"), ("Single, high wage", "S_C0", "AW167", "_Z"), ("Couple with two children, both working", "C_C2", "AW100", "AW67"), ("Couple with two children, one working", "C_C2", "AW100", "NOEARN_UNEMP"), ("Single parent of two, lower wage", "S_C2", "AW67", "_Z")]
    tw = lambda name, unit, k: single(name, unit) if k[2] == "median" else ox("tw", MEASURE=name, UNIT_MEASURE=unit, HOUSEHOLD_TYPE=k[1], INCOME_PRINCIPAL=k[2], INCOME_SPOUSE=k[3])
    p = infl.pivot(index="year", columns="entity", values="value")
    def real(d):        # pay in national currency -> that country's 2024 prices -> dollars at equal purchasing power
        up = {}
        for c in d.entity.unique():
            r = p[c].reindex(range(1995, 2025)) if c in p else pd.Series(dtype=float)
            up.update({(c, y): float(np.prod(1 + r.loc[y + 1:2024] / 100)) for y in range(2000, 2025) if len(r) and r.loc[y + 1:2024].notna().all()})
        v = [x * up.get((c, y), np.nan) * rate.get(c, np.nan) for c, y, x in zip(d.entity, d.year, d.value)]
        return d.assign(value=v).dropna()
    care = lambda h, a, s: ox("ncc", HOUSEHOLD_TYPE=h, INCOME_CURR=a, INCOME_PART=s)
    pct100 = lambda d: d.assign(value=d.value * (100 if d.value.max() <= 1 else 1))
    pov = lambda a: pct100(ox("idd", AGE=a))
    raw_ = [
        ("pay", "Take-home pay", "+", "$", "Yearly pay after tax and with cash benefits, in 2024 prices and adjusted for local prices.", [(k[0], real(tw("NIAT", "XDC", k))) for k in fam]),
        ("tax", "Tax on pay", "0", "%", "Income tax and social contributions minus cash benefits, as a share of pay. Below zero, benefits are larger than tax.", [(k[0], tw("NPATR", "PT_WG_EARN_G", k)) for k in fam]),
        ("home", "Housing costs", "-", "%", "Rent or mortgage payments as a share of income. Germany changed its survey in 2015, so its earlier figures do not match later ones exactly.", [("Renters", tenure_years("HC12_A1", "Rent")), ("Owners with a mortgage", tenure_years("HC12_A1", "Owner")), ("Renters, poorest fifth", quintile_history("Rent", 0)), ("Renters, middle fifth", quintile_history("Rent", 2)), ("Renters, richest fifth", quintile_history("Rent", 4))]),
        ("care", "Childcare costs", "-", "%", "Full-time care for two children aged 2 and 3, after subsidies, as a share of disposable income.", [("Couple, average + lower wage", care("C_C2", "AW100", "AW67")), ("Couple, two lower wages", care("C_C2", "AW67", "AW67")), ("Couple, two average wages", care("C_C2", "AW100", "AW100")), ("Single parent, lower wage", care("S_C2", "AW67", "_Z"))]),
        ("bills", "Share of spending", "-", "%", "How much of all household spending goes on each of these.", [("Food at home", f["a_food"]), ("Energy and water at home", f["a_util"]), ("Transport", f["a_trans"])]),
        ("health", "Health costs paid directly", "-", "%", "What the average person pays directly for care, as a share of take-home pay on a median wage. Insurance premiums are left out because there is no yearly record, so the United States and Switzerland cost more than shown.", [("Everyone", direct_health())]),
        ("house", "Home prices", "-", "index", "2015 is 100, so this shows change and not which country is dearest.", [("After inflation", ox("house", MEASURE="RHP")), ("Compared with incomes", ox("house", MEASURE="HPI_YDH"))]),
        ("wages", "Pay before tax", "+", "$", "Yearly full-time pay after inflation, adjusted for local prices. Half of workers earn less than the median.", [("Median wage", f["l_wage"]), ("Average wage", ox("wage"))]),
        ("infl", "Inflation", "-", "%", "Yearly rise in consumer prices.", [("Everyone", infl)]),
        ("poor", "Relative poverty", "-", "%", "People living on less than half the national median income.", [("Everyone", pov("_T")), ("Children under 18", pov("Y_LT18")), ("Ages 18 to 25", pov("Y18T25")), ("Over 65", pov("Y_GT65"))])]
    return pack(raw_)

def labor_trends(f, hist, old):
    """Subjects for the labor Over time page. Policies have no better direction (0)."""
    def base(i):
        m = old[i]
        return pd.DataFrame([(c, y, v) for c, s in zip(COUNTRIES, m["series"]) if s for y, v in zip(m["years"], s) if v is not None], columns=["entity", "year", "value"])
    gap = lambda a: ox("gwg", AGGREGATION_OPERATION=a)
    nrr = lambda a, d: ox("nrr", INCOME_PREV=a, UNEMP_DURATION=d)
    return pack([
        ("pay", "Pay before tax", "+", "$", "Yearly full-time pay after inflation, adjusted for local prices. Half of workers earn less than the median.", [("Median wage", f["l_wage"]), ("Average wage", ox("wage"))]),
        ("minw", "Minimum wage", "0", "%", "As a share of the median full-time wage. Countries without a national minimum wage are not shown.", [("Everyone", f["l_min"])]),
        ("ineq", "Gaps between earners", "-", "times", "How many times more one group earns than another.", [("Middle vs. bottom tenth", ox("deci", AGGREGATION_OPERATION="D5_1")), ("Top tenth vs. middle", ox("deci", AGGREGATION_OPERATION="D9_5"))]),
        ("gender", "Gender pay gap", "-", "%", "How much less women earn than men among full-time employees, at the same point of each pay scale.", [("Middle earners", gap("MEDIAN")), ("Low earners", gap("D1")), ("High earners", gap("D9"))]),
        ("hours", "Hours worked in a year", "-", "hours", "Average per worker, including part-timers.", [("Everyone", base("hours"))]),
        ("jobs", "People in work", "+", "%", "Share of people aged 15 and over with a job.", [("Everyone", base("employment")), ("Women", base("female_emp"))]),
        ("unemp", "Unemployment", "-", "%", "Share of the workforce looking for a job.", [("Everyone", base("unemployment"))]),
        ("leave", "Paid parental leave", "0", "weeks", "Longest paid leave the law allows, at any pay rate. Long leaves often pay little.", [("Open to mothers", hist["h_mat"]), ("Reserved for fathers", hist["h_pat"])]),
        ("benefit", "Income kept when unemployed", "0", "%", "Share of previous take-home income kept by a single person, including minimum-income and housing benefits.", [("Median wage, month 2", jobless("M2")), ("Median wage, after a year", jobless("M13")), ("Lower wage, month 2", nrr("AW67", "M2")), ("Lower wage, after a year", nrr("AW67", "M13"))]),
        ("rules", "Job protection", "0", "score", "Strictness of the law, from 0 (loosest) to 6 (strictest). Uses the version of the index with the longest history.", [("Permanent staff", hist["h_epl"]), ("Temporary contracts", hist["h_temp"])]),
        ("union", "Unions", "0", "%", "Share of employees.", [("Covered by a union agreement", f["l_cbc"]), ("Union members", f["l_tud"])]),
    ])

def pack(raw_):
    """[(id, label, direction, unit, description, [(who, frame)])] -> what the page reads"""
    out = []
    for i, label, d, unit, desc, who in raw_:
        w = []
        for name, fr in who:
            yrs, ser = wide(fr, 2000); w.append(dict(label=name, years=yrs, series=ser))
        out.append(dict(id=i, label=label, dir={"+": 1, "-": -1, "0": 0}[d], unit=unit, desc=desc, who=w))
    return out

def main():
    warnings.filterwarnings("ignore")
    f, hist, mothers, fathers = frames()
    base = json.loads((DOCS / "data.js").read_text(encoding="utf8")[len("window.DATA="):].rstrip(";\n"))
    old = {x["id"]: x for x in base["measures"]}
    out, Z = [], {i: x["z"] for i, x in old.items() if x.get("z")}
    for m in T.MEASURES:
        v, y = latest(f[m["id"]]); z = scale(v); yrs, ser = wide(f[m["id"]], 1990)
        Z[m["id"]] = [sig(x, 3) for x in z]
        out.append({**m, "status": "ok", "n": int(v.notna().sum()), "latest": nums(v), "year": [None if np.isnan(x) else int(x) for x in y], "z": Z[m["id"]], "years": yrs, "series": ser if len(yrs) > 1 else None})
    Z = pd.DataFrame({k: pd.Series(v, index=COUNTRIES, dtype=float) for k, v in Z.items()})
    known = set(Z.columns)
    for group in (T.OUTCOMES, T.POLICIES, T.OVERALL): assert not {i for v in group.values() for i in v} - known, group
    miss = {i for k, v in T.LEARN.items() for i in [k, *v.split()]} - known
    assert not miss, miss
    assert not set(T.HISTORY_OUTCOMES) - known

    blocks = {}
    for t in (T.A, T.L):
        ids = [m["id"] for m in T.MEASURES if m["core"] and m["domain"] == t]
        low = [i for i in ids if Z[i].notna().mean() < COVER]; assert not low, low
        blocks[t] = cluster_block(Z, dict.fromkeys(ids, 1), ids)
    ids = [i for v in T.OVERALL.values() for i in v]
    blocks["Overall"] = cluster_block(Z, {i: 1 / len(v) for v in T.OVERALL.values() for i in v}, ids)
    for b in blocks.values(): b["clearest"] = int(best_k(b)); b["best"] = b["clearest"]
    for t, k in T.TYPES.items(): blocks[t]["best"] = k

    # splits: {country: values}, one value per part
    def split(parts):
        cols = [latest(d) for d in parts]
        return {c: [sig(float(v[c])) for v, _ in cols] for c in COUNTRIES if any(np.isfinite(v[c]) for v, _ in cols)}
    care = lambda h, a, p: ox("ncc", HOUSEHOLD_TYPE=h, INCOME_CURR=a, INCOME_PART=p)
    q = {k: tenure_quintiles(t) for k, t in (("rent", "Rent"), ("own", "Owner"))}
    pov = lambda a: ox("idd", AGE=a).assign(value=lambda d: d.value * (100 if d.value.max() <= 1 else 1))
    dec = load(next(c for c in OWID if c.startswith("incomes-across")))[0]
    dcol = [c for c in dec.columns if c not in ("entity", "code", "year", "owid_region", "decile")]
    if "decile" in dec: dec = dec.pivot_table(index=["entity", "year"], columns="decile", values=dcol[0]).reset_index(); dcol = [c for c in dec.columns if c not in ("entity", "year")]
    dcol = sorted(dcol, key=lambda c: int("".join(ch for ch in str(c).split("decile")[-1] if ch.isdigit())[:2] or 0))
    dec = dec[dec.entity.isin(COUNTRIES) & (dec.year >= FRESH)].dropna(subset=dcol).sort_values("year").groupby("entity").tail(1).set_index("entity")
    assert len(dcol) == 10, dcol
    tax = lambda h, a, p="_Z": ox("tw", MEASURE="NPATR", HOUSEHOLD_TYPE=h, INCOME_PRINCIPAL=a, INCOME_SPOUSE=p)
    nrr = lambda a, d: ox("nrr", INCOME_PREV=a, UNEMP_DURATION=d)
    splits = dict(
        deciles={c: [sig(float(v)) for v in dec.loc[c, dcol]] + [int(dec.year[c])] for c in COUNTRIES if c in dec.index},
        care=split([care("C_C2", "AW67", "AW67"), care("C_C2", "AW100", "AW67"), care("C_C2", "AW100", "AW100"), care("S_C2", "AW67", "_Z")]),
        rent={c: [sig(x) for x in v[1]] for c, v in q["rent"].items()}, own={c: [sig(x) for x in v[1]] for c, v in q["own"].items()},
        poverty=split([pov(a) for a in ("Y_LT18", "Y18T25", "Y_GT65", "_T")]),
        tax=split([tax("S_C0", "AW67"), single("NPATR", "PT_WG_EARN_G"), tax("S_C0", "AW167"), tax("C_C2", "AW100", "AW67"), tax("S_C2", "AW67")]),
        jobless=split([jobless(d) for d in ("M2", "M7", "M13", "M25")]), joblessLow=split([nrr("AW67", d) for d in ("M2", "M7", "M13", "M25")]),
        paygap=split([ox("gwg", AGGREGATION_OPERATION=a) for a in ("D1", "MEDIAN", "D9")]), wages=split([ox("deci", AGGREGATION_OPERATION=a) for a in ("D5_1", "D9_5")]),
        leave={c: [sig(x) for x in mothers[c] + fathers[c]] for c in COUNTRIES if c in mothers and c in fathers})

    # household budget parts. Money is yearly US dollars at equal purchasing power.
    fam = dict(single=("S_C0", "median", "_Z"), couple=("C_C2", "AW100", "AW67"), parent=("S_C2", "AW67", "_Z"))
    money = lambda k, name: nums(latest(single(name, "USD_PPP") if k == "single" else ox("tw", MEASURE=name, UNIT_MEASURE="USD_PPP", HOUSEHOLD_TYPE=fam[k][0], INCOME_PRINCIPAL=fam[k][1], INCOME_SPOUSE=fam[k][2]))[0])
    house = dict(families={k: dict(gross=money(k, "GEBT"), net=money(k, "NIAT"), care=None if k == "single" else nums(latest(care(*fam[k]))[0])) for k in fam},
                 diet=nums(latest(ow("cost-healthy-diet"))[0]), oop=nums(latest(ow("out-of-pocket-expenditure-per-capita"))[0]))

    # dollars of any year -> 2025 dollars, using US price rises
    us = ow("inflation").query("entity == 'United States'").set_index("year").value; end = int(us.index.max())
    to_now = lambda y: float(np.prod(1 + us.reindex(range(int(y) + 1, end + 1)) / 100))
    house["diet"] = [None if v is None else sig(v * to_now(2021)) for v in house["diet"]]      # published in 2021 prices
    ov, oy = latest(ow("out-of-pocket-expenditure-per-capita")); house["oop"] = [None if np.isnan(v) else sig(v * to_now(y)) for v, y in zip(ov, oy)]
    local = lambda unit, y=2025: latest(ox("tw", MEASURE="GEBT", UNIT_MEASURE=unit, HOUSEHOLD_TYPE="S_C0", INCOME_PRINCIPAL="AW100").query(f"year == {y}"))[0]
    rate = local("USD_PPP") / local("XDC")
    house["premium"] = {k: [sig(T.PREMIUMS[c][k] * rate[c]) if c in T.PREMIUMS else 0 for c in COUNTRIES] for k in fam}
    house["premiumNotes"] = [dict(c=c, text=p["text"], url=p["url"]) for c, p in T.PREMIUMS.items()]
    house["rent"] = nums(latest(f["a_rent"])[0]); house["own"] = nums(latest(tenure_years("HC12_A1", "Owner"))[0])
    house["grossBased"] = ["Chile", "South Korea", "United States"]       # housing share is of income before tax (note 2 of HC1.2)

    house["util"], house["trans"] = nums(latest(f["a_util"])[0]), nums(latest(f["a_trans"])[0])
    prices = price_levels(house)
    trends = {T.A: trend_lines(f, ow("inflation"), local("USD_PPP", 2024) / local("XDC", 2024)), T.L: labor_trends(f, hist, old)}

    history = {}
    for k, meta in T.HISTORY.items():
        yrs, ser = wide(hist[k], 1985)
        history[k] = {**meta, "years": yrs, "series": ser}
    roles = {i: "policy" if i in T.POLICY_IDS else "outcome" if x.get("dir") else "context" for i, x in old.items()}
    assert not set(T.POLICY_IDS) - set(old), set(T.POLICY_IDS) - set(old)
    assert not {i for v in T.RANK.values() for x in v for i in x["ids"]} - known
    ready = [m for m in out if m["domain"] in T.READY or m["id"].startswith("x_")]; only = lambda d: {k: v for k, v in d.items() if k in T.READY}
    data = dict(ready=T.READY, measures=ready, clusters=only(blocks), outcomes=only(T.OUTCOMES), policies=only(T.POLICIES), roles=roles, splits=splits, household=house, prices=prices, trends=trends)
    data.update(rank=T.RANK, history=history, historyOutcomes=T.HISTORY_OUTCOMES, reforms=T.REFORMS)
    js = "window.TOPICS=" + json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False, default=lambda v: v.item()) + ";"
    (DOCS / "topics-data.js").write_text(js, encoding="utf8")
    for m in out: print(f"{m['id']:9}{m['n']:3} years {min(y for y in m['year'] if y)}-{max(y for y in m['year'] if y)}  US {m['latest'][-1]}  DE {m['latest'][COUNTRIES.index('Germany')]}")
    for k, b in blocks.items():
        lab = b["k"][b["best"]]["labels"]; print(f"\n{k}: {len(b['countries'])} countries, best {b['best']}", {x: (v['sil'], v['stability']) for x, v in b['k'].items()}, "left out", [c for c in COUNTRIES if c not in b["countries"]])
        for g in range(b["best"]): print("  ", g, [c for c, l in zip(b["countries"], lab) if l == g], b["k"][b["best"]]["traits"][g][:4])
    print("splits", {k: len(v) for k, v in splits.items()}, "household", {k: sum(x is not None for x in v["net"]) for k, v in house["families"].items()}); print(f"topics-data.js {len(js) / 1e6:.2f} MB")

if __name__ == "__main__":
    main()
