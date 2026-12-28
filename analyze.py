"""Turn data/raw into docs/data.js: tidy values, correlations, clusters and similarity inputs.

    python analyze.py
"""
import json, re, warnings
from functools import lru_cache
import numpy as np, pandas as pd
from pathlib import Path
from scipy import special, stats
from scipy.cluster.hierarchy import fcluster, linkage
from sklearn.decomposition import PCA
from sklearn.impute import KNNImputer
from sklearn.metrics import adjusted_rand_score, silhouette_score
from catalog import COUNTRIES, FAMILIES, NOTES, UNAVAILABLE, measures
from fetch import RAW, fname

FRESH = 2010          # latest value must be at least this recent to enter any statistic
MIN_COUNTRIES = 25    # fewer countries than this: shown, but not correlated
CLUSTER_COVER = 0.80  # a measure needs this share of countries to be used for clustering
SEED = 7
SKIP = {"entity", "code", "year", "owid_region"}

@lru_cache(None)
def load(chart):
    d = pd.read_csv(RAW / (fname(chart) + ".csv"), low_memory=False)
    meta = json.loads((RAW / (fname(chart) + ".json")).read_text(encoding="utf8"))
    return d, meta

def series(m):
    """-> (long frame entity/year/value, column metadata, chart metadata)"""
    charts = m["chart"].split(" / ")
    d, meta = load(charts[0]); d = d.copy()
    cols = [c for c in d.columns if c not in SKIP]
    if m["col"] == "*":                       # categorical: name of the largest column
        num = d[cols].apply(pd.to_numeric, errors="coerce")
        ok = num.notna().any(axis=1)
        names = {c: re.sub(r"_?(stacked_)?generation__twh.*|.*__cause_", "", c).replace("__", ", ").replace("_", " ") for c in cols}
        d = d[ok].assign(value=num[ok].idxmax(axis=1).map(names))
        col = cols[0]
    elif m["col"] == "+":
        num = d[cols].apply(pd.to_numeric, errors="coerce")
        d["value"] = num.sum(axis=1, min_count=1); col = cols[0]
    else:
        hits = [c for c in cols if re.search(m["col"], c)] if m["col"] else cols
        if not hits:
            raise SystemExit(f"{m['id']}: no column matches {m['col']!r} in {cols}")
        col = hits[0]
        d = d.rename(columns={col: "value"})
    d = d[["entity", "year", "value"]].dropna()
    if len(charts) == 2:                      # derived share, in percent
        o, _ = load(charts[1])
        oc = [c for c in o.columns if c not in SKIP][0]
        d = d.merge(o[["entity", "year", oc]], on=["entity", "year"])
        d["value"] = 100 * d.value / d[oc]
    d["year"] = pd.to_numeric(d.year, errors="coerce")
    d = d.dropna(subset=["year"])
    d["year"] = d.year.astype(int)
    return d.drop_duplicates(["entity", "year"], keep="last"), meta["columns"].get(col, {}), meta["chart"]

def sig(x, n=4):
    return None if x is None or not np.isfinite(x) else float(f"{x:.{n}g}")

def scale(col):
    """z-score after a log if the measure is positive and strongly skewed; clipped so one outlier cannot dominate."""
    v = col.dropna()
    if (v > 0).all() and stats.skew(v) > 1.5:
        col = np.log(col)
    return ((col - col.mean()) / col.std(ddof=0)).clip(-2.5, 2.5)

def rank_corr(a, b):
    """Spearman correlation, p-value and n for two float arrays with gaps."""
    ok = ~(np.isnan(a) | np.isnan(b))
    n = int(ok.sum())
    if n < 20 or len(np.unique(a[ok])) < 5 or len(np.unique(b[ok])) < 5:
        return np.nan, np.nan, n
    r = np.corrcoef(stats.rankdata(a[ok]), stats.rankdata(b[ok]))[0, 1]
    t = r * np.sqrt((n - 2) / max(1e-12, 1 - r * r))
    return r, 2 * special.stdtr(n - 2, -abs(t)), n

def partial(rab, rag, rbg):
    den = np.sqrt((1 - rag ** 2) * (1 - rbg ** 2))
    return (rab - rag * rbg) / den if den > 0.1 else np.nan

def bh(p):
    """Benjamini-Hochberg q-values"""
    p = np.asarray(p); o = np.argsort(p); n = len(p)
    q = np.minimum.accumulate((p[o] * n / np.arange(1, n + 1))[::-1])[::-1]
    out = np.empty(n); out[o] = np.minimum(q, 1)
    return out

def within_panels(frames, ids):
    """5-year averages since 1995 with each country's own mean and each period's mean removed."""
    out = {}
    for i in ids:
        d = frames[i]; d = d[(d.year >= 1995) & d.entity.isin(COUNTRIES)]
        w = d.assign(p=(d.year // 5) * 5).pivot_table(index="entity", columns="p", values="value", aggfunc="mean")
        w = w.reindex(index=COUNTRIES, columns=range(1995, 2030, 5)).astype(float)
        v = w.stack()
        if len(v) and (v > 0).all() and stats.skew(v) > 1.5:
            w = np.log(w)
        out[i] = w.to_numpy()
    return out

def within_corr(a, b):
    ok = ~(np.isnan(a) | np.isnan(b))
    ok &= (ok.sum(axis=1) >= 3)[:, None]
    if ok.sum() < 75 or ok.any(axis=1).sum() < 20:
        return np.nan
    rows, cols = np.maximum(ok.sum(1), 1)[:, None], np.maximum(ok.sum(0), 1)
    def dm(x):
        x = np.where(ok, x, 0.0)
        for _ in range(8):
            x = np.where(ok, x - x.sum(1)[:, None] / rows, 0.0)
            x = np.where(ok, x - x.sum(0) / cols, 0.0)
        return x[ok]
    x, y = dm(a), dm(b)
    if x.std() < 1e-9 or y.std() < 1e-9:
        return np.nan
    return float(np.corrcoef(stats.rankdata(x), stats.rankdata(y))[0, 1])

def cluster_block(Z, weights, ids):
    """Ward clusters (k=3..6), a 2-D PCA map and a stability check for one set of measures."""
    X = Z[ids]
    keep = X.index[X.notna().mean(axis=1) >= 0.6]
    X = X.loc[keep]
    filled = KNNImputer(n_neighbors=5, weights="distance").fit_transform(X)
    W = filled * np.sqrt(np.array([weights[i] for i in ids]))
    pca = PCA(2, random_state=SEED).fit(W)
    xy = pca.transform(W)
    link = linkage(W, "ward")
    rng = np.random.default_rng(SEED)
    ks = {}
    for k in range(3, 7):
        lab = fcluster(link, k, "maxclust")
        order = pd.Series(lab).value_counts().index.tolist()
        lab = np.array([order.index(x) for x in lab])
        # stability: recluster on random 70% subsets of measures and see how alike the groups stay
        ari, pick = [], max(2, int(len(ids) * .7))
        for _ in range(60):
            s = rng.choice(len(ids), pick, replace=False)
            ari.append(adjusted_rand_score(lab, fcluster(linkage(W[:, s], "ward"), k, "maxclust")))
        traits = []
        for c in range(len(order)):
            inside = pd.DataFrame(filled, index=keep, columns=ids)[lab == c].mean()
            top = inside.reindex(inside.abs().sort_values(ascending=False).index)[:8]
            traits.append([[i, round(float(v), 2)] for i, v in top.items()])
        ks[k] = dict(labels=lab.tolist(), sil=round(float(silhouette_score(W, lab)), 3),
                     stability=round(float(np.mean(ari)), 2), traits=traits)
    load_ = [[[ids[j], round(float(pca.components_[a][j]), 3)] for j in np.argsort(-np.abs(pca.components_[a]))[:8]] for a in (0, 1)]
    return dict(countries=list(keep), xy=np.round(xy, 3).tolist(), var=[round(float(v), 3) for v in pca.explained_variance_ratio_],
                loadings=load_, k=ks, best=max(ks, key=lambda k: ks[k]["sil"]), measures=ids)

def main():
    warnings.filterwarnings("ignore", category=RuntimeWarning)
    ms, frames, latest = measures(), {}, {}
    for m in ms:
        d, cm, chart = series(m)
        frames[m["id"]] = d
        here = d[d.entity.isin(COUNTRIES)]
        last = here.sort_values("year").groupby("entity").tail(1).set_index("entity")
        m["unit"] = "%" if " / " in m["chart"] else (cm.get("shortUnit") or cm.get("unit") or "")
        m["unitLong"] = "% of all deaths" if " / " in m["chart"] else (cm.get("unit") or "")
        m["desc"] = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", cm.get("descriptionShort") or "")
        m["source"] = chart.get("citation") or cm.get("citationShort") or ""
        m["url"] = "https://ourworldindata.org/grapher/" + m["chart"].split(" / ")[0]
        m["note"] = NOTES.get(m["id"], "")
        m["n"] = len(last)
        if "world" in m["flags"]:
            w = d[d.entity == "World"].sort_values("year")
            m["world"] = [w.year.tolist(), [sig(float(v)) for v in w.value]]
            m["status"] = "global series only"; continue
        m["latest"] = [None if c not in last.index else (last.value[c] if "cat" in m["flags"] else sig(float(last.value[c]))) for c in COUNTRIES]
        m["year"] = [None if c not in last.index else int(last.year[c]) for c in COUNTRIES]
        if "cat" in m["flags"]:
            m["status"] = "category"; continue
        fresh = last[last.year >= FRESH].value.astype(float).reindex(COUNTRIES)
        latest[m["id"]] = fresh
        nf = int(fresh.notna().sum())
        top = fresh.dropna().round(6).value_counts()
        if "total" in m["flags"]: m["status"] = "size-driven total"
        elif "weak" in m["flags"]: m["status"] = "not comparable"
        elif nf < MIN_COUNTRIES: m["status"] = "outdated" if len(last) >= MIN_COUNTRIES else "too few countries"
        elif top.iloc[0] > nf * .5: m["status"] = "no variation"
        else: m["status"] = "ok"
        t = here[here.year >= (1990 if last.year.median() >= 2005 else 1900)] if len(here) else here
        p = t.assign(value=t.value.astype(float)).pivot(index="entity", columns="year", values="value").reindex(COUNTRIES)
        m["years"] = [int(y) for y in p.columns]
        m["series"] = [[sig(v) for v in row] if np.isfinite(row).any() else None for row in p.to_numpy(float)]
    ok = [m["id"] for m in ms if m["status"] == "ok"]
    L = pd.DataFrame({i: latest[i] for i in ok})
    Z = L.apply(scale)
    byid = {m["id"]: m for m in ms}
    for i in ok:
        byid[i]["z"] = [sig(v, 3) for v in Z[i]]

    # correlations
    n = len(ok); R = {k: np.full((n, n), np.nan) for k in ("rho", "partial", "within", "q", "n")}
    P = within_panels(frames, ok); pairs = []; V = {i: L[i].to_numpy(float) for i in ok}; g = V["gdp_pc"]
    for a in range(n):
        for b in range(a):
            r, p, cnt = rank_corr(V[ok[a]], V[ok[b]])
            if np.isnan(r): continue
            pr = np.nan
            if "gdp_pc" not in (ok[a], ok[b]):
                t = np.array([V[ok[a]], V[ok[b]], g]); t = t[:, ~np.isnan(t).any(axis=0)]
                if t.shape[1] >= 20:
                    c = np.corrcoef(stats.rankdata(t, axis=1)); pr = partial(c[0, 1], c[0, 2], c[1, 2])
            w = within_corr(P[ok[a]], P[ok[b]])
            for k, v in (("rho", r), ("partial", pr), ("within", w), ("n", cnt)): R[k][a, b] = v
            pairs.append((a, b, p))
    for (a, b, _), q in zip(pairs, bh([p for *_, p in pairs])): R["q"][a, b] = q
    tri = lambda M, d: [[None if np.isnan(v) else (int(v) if d == 0 else round(float(v), d)) for v in M[a, :a]] for a in range(n)]
    fam = sorted({tuple(sorted((x, y))) for f in FAMILIES for x in f.split() for y in f.split() if x < y})
    unknown = {x for f in FAMILIES for x in f.split()} - set(byid)
    assert not unknown, unknown

    # clustering: every domain gets equal total weight, so 30 health measures do not outvote 10 work measures
    use = [i for i in ok if L[i].notna().mean() >= CLUSTER_COVER and "dup" not in byid[i]["flags"]]
    doms = list(dict.fromkeys(m["domain"] for m in ms))
    cnt = pd.Series([byid[i]["domain"] for i in use]).value_counts()
    blocks = {"All areas": cluster_block(Z, {i: 1 / cnt[byid[i]["domain"]] for i in use}, use)}
    for d in doms:
        ids = [i for i in use if byid[i]["domain"] == d]
        if len(ids) >= 4: blocks[d] = cluster_block(Z, dict.fromkeys(ids, 1), ids)

    out = dict(built=pd.Timestamp.now().strftime("%Y-%m-%d"), countries=COUNTRIES, domains=doms, measures=ms, corrIds=ok,
               corr=dict(rho=tri(R["rho"], 2), partial=tri(R["partial"], 2), within=tri(R["within"], 2), q=tri(R["q"], 4), n=tri(R["n"], 0)),
               families=fam, clusters=blocks, unavailable=UNAVAILABLE, fresh=FRESH)
    js = "window.DATA=" + json.dumps(out, separators=(",", ":"), ensure_ascii=False, allow_nan=False, default=lambda v: v.item()) + ";"
    (Path(__file__).parent / "docs" / "data.js").write_text(js, encoding="utf8")
    st = pd.Series([m["status"] for m in ms]).value_counts()
    print(st.to_string()); print(f"{len(pairs)} pairs, {sum(q < .05 for q in R['q'][~np.isnan(R['q'])])} with q<0.05; data.js {len(js)/1e6:.1f} MB")
    for k, b in blocks.items(): print(k, len(b["measures"]), "measures, best k", b["best"], {x: (v["sil"], v["stability"]) for x, v in b["k"].items()}, "left out:", [c for c in COUNTRIES if c not in b["countries"]])

if __name__ == "__main__":
    main()
