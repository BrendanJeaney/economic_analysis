"use strict";
/* Ranking and country scores, for the national picture and for each topic. Loaded before app.js, whose helpers it uses.
   A score is built in steps: each figure becomes its distance from the average country, better is up, extremes are limited,
   near-duplicates inside an outcome count once, and the result is stretched so that the best country is 100 and the lowest 0. */
const RK_NEED = .75, RK_TWIN = .7, RK_YEARS = [2020, 2015, 2010, 2005, 2000, 1995, 1990], RK_KEY = "outcome-shares";
const RK_NOPAST = new Set(["a_net", "a_ydh", "a_rhp"]);   // not adjusted for inflation, or measured against 2015: earlier figures say nothing about rank
let rkShares = {}; try { rkShares = JSON.parse(localStorage.getItem(RK_KEY)) || {}; } catch { rkShares = {}; }
const rkOpen = new Set(), rkKey = () => S.view === "afford" || S.view === "labor" ? TOPIC[S.view].name : "National";
const rkShare = (key, name) => { const v = rkShares[key]?.[name]; return [0, .5, 1, 2].includes(v) ? v : 1; };
const rkCount = a => a.filter(v => v != null).length, rkR = v => v == null ? "–" : String(Math.round(v)).replace("-", "−"), rkSigned = v => { const n = Math.round(v); return n > 0 ? "+" + n : n < 0 ? "−" + -n : "0"; };
const rkPlaces = a => { const l = a.filter(v => v != null); return a.map(v => v == null ? null : 1 + l.filter(x => x > v + 1e-3).length); };
const rkStat = a => { const l = a.filter(v => v != null), m = mean(l) ?? 0; return [m, Math.sqrt(mean(l.map(v => (v - m) ** 2)) ?? 0) || 1]; };
const rkSpan = a => { const l = a.filter(v => v != null); return l.length ? [Math.min(...l), Math.max(...l) - Math.min(...l) || 1] : [0, 1]; };
const rkOn = (v, [lo, w]) => v == null ? null : 100 * (v - lo) / w;

// One measure as distances from the average country, with up always better
function rkZ(m) { const v = m.latest.map((x, i) => typeof x === "number" && m.year[i] >= D.fresh ? x : null), l = v.filter(x => x != null), [a0, s0] = rkStat(v), log = Math.min(...l) > 0 && mean(l.map(x => ((x - a0) / s0) ** 3)) > 1.5, f = x => log ? Math.log(x) : x, [a, s] = rkStat(v.map(x => x == null ? null : f(x))), z = x => (f(x) - a) / s;
  return { m, now: v.map(x => x == null ? null : m.dir * clip(z(x))), then: (i, x) => { if (v[i] == null || log && x <= 0) return null; const n = z(v[i]), o = z(x); return m.dir * (Math.abs(n) > 2.5 && o * Math.sign(n) > 2.5 ? clip(o) : o); } }; }
function rkSpear(a, b) { const ok = a.map((_, i) => i).filter(i => a[i] != null && b[i] != null); if (ok.length < 10) return 0; const r = v => { const l = ok.map(i => v[i]); return l.map(x => l.filter(y => y < x).length + (l.filter(y => y === x).length - 1) / 2); }, x = r(a), y = r(b), [mx, sx] = rkStat(x), [my, sy] = rkStat(y); return mean(x.map((v, i) => (v - mx) * (y[i] - my))) / sx / sy; }
const rkPast = (m, c, y) => { if (RK_NOPAST.has(m.id)) return null; const end = m.year[C.indexOf(c)]; return obs(m, c).filter(o => o[0] < end && Math.abs(o[0] - y) <= 2).reduce((b, o) => !b || Math.abs(o[0] - y) < Math.abs(b[0] - y) ? o : b, null); };

// Everything the pages need for one set of outcomes. Kept until the choices of good and bad, or the shares, change.
let rkMemo = {}, rkSig = "";
function rkData(key) {
  const sig = JSON.stringify([MINE, rkShares]); if (sig !== rkSig) { rkMemo = {}; rkSig = sig; } if (rkMemo[key]) return rkMemo[key];
  const outs = T.rank[key].map(o => { const zsAll = o.ids.map(i => M[i]).filter(m => m?.dir && m.latest).map(rkZ), n = zsAll.length; if (!n) return null;
    // join the most alike groups first, as long as every pair inside the joined group is alike
    let sets = zsAll.map(z => [z]); const pair = new Map(), alike = (a, b) => { const k = a.m.id + "|" + b.m.id; if (!pair.has(k)) pair.set(k, rkSpear(a.now, b.now)); return pair.get(k); };
    while (!o.backup) { let best = null; for (const a of sets) for (const b of sets) if (sets.indexOf(a) < sets.indexOf(b)) { const r = Math.min(...a.flatMap(x => b.map(y => alike(x, y)))); if (r >= RK_TWIN && (!best || r > best[0])) best = [r, a, b]; } if (!best) break; sets = [...sets.filter(x => x !== best[1] && x !== best[2]), [...best[1], ...best[2]]]; }
    if (o.backup) sets = [zsAll];
    const one = (s, f, i) => o.backup ? s.map(z => f(z, i)).find(v => v != null) ?? null : mean(s.map(z => f(z, i)).filter(x => x != null));
    const spread = sets.map(s => rkStat(C.map((_, i) => one(s, (z, k) => z.now[k], i))));      // every group, and then every outcome, gets the same spread, so each really counts the same
    const avg = (f, mid) => C.map((_, i) => { const v = sets.map((s, k) => { const x = one(s, f, i); return x == null ? null : (x - (mid ? spread[k][0] : 0)) / spread[k][1]; }).filter(x => x != null); return v.length >= sets.length / 2 ? mean(v) : null; });
    const raw0 = avg((z, i) => z.now[i], true), [m0, s0] = rkStat(raw0), raw = raw0.map(v => v == null ? null : (v - m0) / s0), span = rkSpan(raw), pts = raw.map(v => rkOn(v, span)), memo = {};
    // change since year y in the same units, from measures that have figures for both dates
    const moved = y => memo[y] ??= avg((z, i) => { if (o.backup && z !== zsAll.find(q => q.now[i] != null)) return null; const p = z.now[i] == null ? null : rkPast(z.m, C[i], y), t = p && z.then(i, p[1]); return t == null ? null : z.now[i] - t; }).map(v => v == null ? null : v / s0);
    return { ...o, ms: zsAll.map(z => z.m), zs: zsAll, raw, pts, share: rkShare(key, o.name), moved, then: y => { const d = moved(y); return pts.map((v, i) => v == null || d[i] == null ? null : v - 100 * d[i] / span[1]); } }; }).filter(Boolean);
  const W = outs.reduce((a, o) => a + o.share, 0), blend = f => C.map((_, i) => { let s = 0, w = 0; for (const o of outs) { const v = f(o)[i]; if (v != null) { s += v * o.share; w += o.share; } } return W && w / W >= RK_NEED - 1e-9 ? s / w : null; });
  const raw = blend(o => o.raw), span = rkSpan(raw), pts = raw.map(v => rkOn(v, span)), memo = {}, movedT = y => memo[y] ??= blend(o => o.moved(y));
  const total = { name: "Total", total: true, about: "All the outcomes averaged together.", ms: [], pts, then: y => pts.map((v, i) => { const d = movedT(y)[i]; return v == null || d == null ? null : v - 100 * d / span[1]; }) };
  const years = RK_YEARS.filter(y => rkCount(total.then(y)) >= 10);
  return rkMemo[key] = { key, outs, total, years }; }

/* ---------- colours: green for the better half, red for the worse, the number always printed ---------- */
const rkLean = (v, [m, s]) => Math.max(-1, Math.min(1, (v - m) / (1.7 * s)));
const rkFill = t => `background:color-mix(in oklab,var(${t < 0 ? "--worse" : "--better"}) ${Math.round(Math.abs(t) * 100)}%,var(--middle));color:${Math.abs(t) > .93 ? "#fff" : "var(--ink)"}`;
// `st` = [middle, spread] for what a column shows: places, points, or a change in either
function rkCol(o, y, chg, byRank) { const past = y ? o.then(y) : null, both = past && o.pts.map((v, i) => past[i] == null ? null : v), now = o.pts; let a;
  if (!y) a = byRank ? rkPlaces(now) : now; else if (!chg) a = byRank ? rkPlaces(past) : past;
  else if (byRank) { const p = rkPlaces(past), q = rkPlaces(both); a = p.map((v, i) => v == null ? null : v - q[i]); } else a = past.map((v, i) => v == null ? null : Math.round(now[i]) - Math.round(v));
  const n = rkCount(a), t = rkStat(now); return { a, st: chg ? [0, byRank ? 6 : t[1] * .9] : byRank ? [(n + 1) / 2, -n / 3.4 || -1] : t, better: chg || !byRank ? 1 : -1 }; }

const rkSwitch = (key, opts, label) => h("div", { class: "seg", role: "group", "aria-label": label }, opts.map(([v, t]) => h("button", { "aria-pressed": String(S[key] === v), onclick: () => set({ [key]: v }) }, t)));
// A line with one dot per country. The chosen country is larger, coloured and on top. Dots can be picked to switch country.
function rkStrip(a, c, at, onpick) { const st = rkStat(a), pl = rkPlaces(a), n = rkCount(a), i = C.indexOf(c), dot = (j, me) => h("i", { class: me ? "me" : null, style: `left:${at(a[j], st).toFixed(1)}%${me ? ";" + rkFill(rkLean(a[j], st)) : ""}`, tip: `${C[j]}\nRank ${pl[j]} of ${n}, score ${rkR(a[j])}`, onclick: me || !onpick ? null : e => { e.preventDefault(); e.stopPropagation(); onpick(C[j]); } });
  return h("span", { class: "strip", style: `--avg:${at(st[0], st).toFixed(1)}%` }, C.map((_, j) => a[j] == null || j === i ? null : dot(j)), a[i] == null ? null : dot(i, true)); }
const rkAround = (v, [m, s]) => 50 + Math.max(-49, Math.min(49, (v - m) / s * 14));

/* ---------- the figures behind one outcome for one country ---------- */
const rkList = () => S.view === "afford" || S.view === "labor" ? id => ({ at: "list", m: id }) : id => ({ view: "measures", m: id });
function rkFigures(o, c, y = 2010) { const i = C.indexOf(c), rows = o.zs.map(z => { const pl = rkPlaces(z.now); return { m: z.m, p: pl[i], n: rkCount(z.now), then: rkPast(z.m, c, y) }; }), ok = rows.filter(r => r.p != null).sort((a, b) => a.p / a.n - b.p / b.n), yr = (t, q) => [t, q ? h("small", { class: "yr" }, String(q)) : null];
  return [!o.backup && ok.length > 1 && ok[0].p / ok[0].n !== ok.at(-1).p / ok.at(-1).n ? h("p", { class: "small" }, `Helps most: ${lc(ok[0].m.label)} (rank ${ok[0].p}). Hurts most: ${lc(ok.at(-1).m.label)} (rank ${ok.at(-1).p}).`) : null,
    o.backup ? h("p", { class: "small" }, o.zs[0].now[i] == null ? "There is no survey figure here, so the score uses the backup index." : "The score uses the survey figure, not the backup index.") : null,
    table(["", c, `Around ${y}`, "Middle country", "Rank now"], rows.map(({ m, p, n, then }) => [go(m.label, rkList()(m.id)), yr(fmt(m, val(m, c)), m.year[i]), then ? yr(fmt(m, then[1]), then[0]) : "–", fmt(m, med(m.latest.filter(v => v != null))), p == null ? "–" : `${p} of ${n}`]))]; }

/* ---------- pop-up for one cell of the table ---------- */
let rkPop = null; const rkClose = () => { rkPop?.remove(); rkPop = null; };
function rkShow(cell, o, c, y, chg) { rkClose(); const i = C.indexOf(c), past = y && !chg, a = past ? o.then(y) : o.pts, sp = rkSpan(a), pl = rkPlaces(a), l = a.filter(v => v != null), who = v => C[a.indexOf(v)], topic = S.view === "afford" || S.view === "labor", D0 = rkData(rkKey());
  const was = y ? o.then(y) : null, both = was && o.pts.map((v, j) => was[j] == null ? null : v), best = s => D0.outs.map(q => ({ q, p: rkPlaces(q.pts)[i], n: rkCount(q.pts) })).filter(x => x.p != null).sort((p, q) => s * (p.p / p.n - q.p / q.n)).slice(0, 3).map(x => `${lc(x.q.name)} (${x.p})`);
  rkPop = h("div", { class: "pop", popover: "auto", role: "dialog", "aria-label": `${c}: ${o.name}` }, h("button", { class: "x", "aria-label": "Close", onclick: rkClose }, "×"), h("h3", {}, `${c}: ${lc(o.name)}`),
    h("p", {}, a[i] == null ? "Not enough data for a score." : `Rank ${pl[i]} of ${l.length}${past ? ` around ${y}` : ""}, with a score of ${rkR(a[i])}.`, was?.[i] != null ? ` Among countries with figures for both dates, it went from ${rkPlaces(was)[i]} around ${y} to ${rkPlaces(both)[i]} now.` : ""),
    l.length ? [h("p", { class: "small" }, "Each dot is a country and the line is the average."), rkStrip(a, c, v => rkOn(v, sp)), h("p", { class: "small spread" }, h("span", {}, `Lowest: ${who(Math.min(...l))}`), h("span", {}, `Best: ${who(Math.max(...l))}`))] : null,
    o.total ? (a[i] == null ? null : [h("p", { class: "small" }, `Ranks best on ${joinAnd(best(1))}.`), h("p", { class: "small" }, `Ranks worst on ${joinAnd(best(-1))}.`)]) : [h("p", { class: "small" }, o.about), rkFigures(o, c, y || 2010)],
    h("p", {}, go(`See every outcome for ${the(c)}`, topic ? { at: "one", c } : { view: "scores", c })));
  rkPop.addEventListener("toggle", e => { if (e.newState === "closed" && e.target === rkPop) rkClose(); }); document.body.append(rkPop); rkPop.showPopover?.();
  const r = cell.getBoundingClientRect(), w = rkPop.offsetWidth, k = rkPop.offsetHeight; rkPop.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + "px"; rkPop.style.top = Math.max(8, r.bottom + 6 + k <= innerHeight - 8 ? r.bottom + 6 : r.top - k - 6 >= 8 ? r.top - k - 6 : innerHeight - k - 8) + "px"; }

/* ---------- Ranking ---------- */
function rkWhat(X) { const opts = [["0", "Doesn't count"], ["0.5", "Half"], ["1", "Normal"], ["2", "Double"]], custom = X.outs.some(o => o.share !== 1);
  const put = (n, v) => { rkShares[X.key] = { ...rkShares[X.key], [n]: v }; if (v === 1) delete rkShares[X.key][n]; try { localStorage.setItem(RK_KEY, JSON.stringify(rkShares)); } catch { /* storage blocked: lasts until the page closes */ } rkOpen.add("what"); render(); };
  const best = o => C[o.pts.indexOf(Math.max(...o.pts.filter(v => v != null)))];
  return h("div", { class: "card" }, h("details", { open: rkOpen.has("what"), ontoggle: e => e.target.open ? rkOpen.add("what") : rkOpen.delete("what") }, h("summary", {}, `What the ${X.outs.length} outcomes cover, and how much each counts`),
    table(["Outcome", "What it covers", "Best country", "Counts"], X.outs.map(o => [go(o.name, { oc: o.name, so: "", sd: "" }), h("span", {}, o.about), rkCount(o.pts) ? best(o) : "–", h("select", { "aria-label": `How much ${lc(o.name)} counts`, onchange: e => put(o.name, +e.target.value) }, opts.map(([v, t]) => h("option", { value: v, selected: +v === o.share }, t)))]), 9),
    custom ? h("p", {}, h("button", { onclick: () => { delete rkShares[X.key]; try { localStorage.setItem(RK_KEY, JSON.stringify(rkShares)); } catch { /* as above */ } render(); } }, "Count all equally")) : null,
    h("p", { class: "small" }, "Each figure becomes its distance from the average country, and no figure counts for more than 2.5 standard deviations. Within an outcome, measures that rank countries almost the same way count once. The best country then gets 100 and the lowest 0. Missing outcomes are skipped, and a total needs three quarters of them. Ranks are only among these wealthy countries, so last here can still be good by world standards."))); }
function vRanking() {
  const X = rkData(rkKey()), topic = X.key !== "National", o1 = X.outs.find(o => o.name === S.oc), byRank = S.sh !== "score", y = X.years.includes(+S.yr) ? +S.yr : 0, chg = !!y && S.md === "chg", me = o1 || X.total, mine = lit();
  const head = rkCol(me, y, chg, byRank), cols = o1 ? o1.zs.map((z, k) => { const past = y ? C.map(c => rkPast(z.m, c, y)) : null, raw = z.m.latest.map((v, i) => z.now[i] == null ? null : v); return { k: "m" + k, name: z.m.label, a: past ? past.map(p => p && p[1]) : raw, better: z.m.dir, text: i => past ? (past[i] ? [fmt(z.m, past[i][1]), h("small", { class: "yr" }, String(past[i][0]))] : "–") : raw[i] == null ? "–" : fmt(z.m, raw[i]) }; }) : X.outs.map((o, k) => ({ k: "o" + k, name: o.name, o, ...rkCol(o, y, chg, byRank) }));
  const all = [{ k: "n", name: "Country", a: C.map((_, i) => -i), better: 1 }, { k: "t", name: o1 ? (byRank ? "Rank" : "Score") : "Total", o: me, ...head }, ...cols], by = all.find(x => x.k === S.so) || all[1], flip = S.sd === "1" ? -1 : 1, text = v => v == null ? "–" : chg ? rkSigned(v) : rkR(v);
  const order = C.map((_, i) => i).sort((p, q) => (by.a[p] == null || by.a[q] == null ? (by.a[p] == null) - (by.a[q] == null) : (by.a[q] - by.a[p]) * by.better * flip));
  const th = x => { const on = x === by, up = x.k === "n" ? flip > 0 : (x.better < 0) === (flip > 0); return h("th", { scope: "col", class: x.k === "n" ? "name" : x.k === "t" ? "tot" : o1 ? "wide1" : "up", "aria-sort": on ? (up ? "ascending" : "descending") : null }, h("button", { title: "Sort by this", onclick: () => set({ so: x.k === "t" ? "" : x.k, sd: on && S.sd !== "1" ? "1" : "" }) }, h("span", {}, x.name)), h("span", { class: "ar", "aria-hidden": "true" }, on ? (up ? "▲" : "▼") : "")); };
  const cell = (x, i) => x.st ? h("td", { class: "cell" + (x.k === "t" ? " tot" : ""), style: x.a[i] == null ? null : rkFill(rkLean(x.a[i], x.st)), onclick: e => rkShow(e.currentTarget, x.o, C[i], y, chg) }, text(x.a[i])) : h("td", { class: "fig" }, x.text(i));
  const to = c => topic ? { at: "one", c } : { view: "scores", c }, top = order.filter(i => head.a[i] != null && C[i] !== undefined).sort((p, q) => (head.a[q] - head.a[p]) * head.better)[0], pi = C.indexOf(mine), n = rkCount(head.a), none = C.filter((_, i) => head.a[i] == null);
  const lead = !n ? "None of these outcomes has data." : chg ? `${C[top]} has moved up most since ${y}.` : `${C[top]} ${y ? "came" : "comes"} first${o1 ? "" : " overall"}${y ? ` around ${y}` : ""}. ` + (!mine || C[top] === mine ? "" : head.a[pi] == null ? `There is not enough data to rank ${the(mine)}.` : `${cap(the(mine))} ${y ? "was" : "is"} ${rkPlaces(y ? me.then(y) : me.pts)[pi]} of ${n}.`);
  return [h("h2", {}, o1 ? `Ranking: ${lc(o1.name)}` : topic ? `How do countries rank on ${X.key === LAB ? "work" : "affordability"}?` : "How well do people live?"), h("p", { class: "sub" }, lead, " ", o1 ? o1.about : `Green is better and red is worse. Select a number to see what is behind it.`),
    X.key === LAB ? h("p", { class: "small" }, "This ranks how work turns out, not the laws themselves. Rules and benefits have no better or worse side here; ", go("compare policies with outcomes", { at: "effects" }), " to see how they line up.") : null,
    h("div", { class: "controls" }, rkSwitch("sh", [["", "Rank"], ["score", "Score"]], "Show as"), pick("Outcome", "oc", [["", "All outcomes"], ...X.outs.map(o => [o.name, o.name])], { also: { so: "", sd: "" } }), pickLit("Highlight"), X.years.length ? pick("Year", "yr", [["", "Now"], ...X.years.map(v => [String(v), `Around ${v}`])], { value: y ? String(y) : "" }) : null, y ? rkSwitch("md", [["", `${byRank ? "Ranks" : "Scores"} then`], ["chg", "Change since then"]], "Then or change") : null),
    y ? h("p", { class: "small" }, chg ? `${byRank ? "Places" : "Points"} gained or lost from around ${y} to now. Plus is always better.` : byRank ? `1 is best.` : `On today's scale, where 0 is today's lowest and 100 today's best, so older scores can fall outside it.`, ` Only countries with figures for both dates are compared.${chg && byRank ? " A country can improve and still slip if others improved more." : ""}${o1 && chg ? " The measures show the earlier figures." : ""}`) : null,
    X.outs.some(o => o.share !== 1) && !o1 ? h("p", { class: "small" }, "The total uses your own choice of what counts. You can change it below the table.") : null,
    h("div", { class: "rkbox", tabindex: 0, role: "region", "aria-label": "Ranking table" }, h("table", { class: "rk" + (o1 ? " one" : "") }, h("thead", {}, h("tr", {}, all.map(th))), h("tbody", {}, order.map(i => h("tr", { class: C[i] === mine ? "on" : null }, h("th", { scope: "row", class: "name" }, h("button", { onclick: () => { set(to(C[i])); scrollTo(0, 0); } }, C[i])), all.slice(1).map(x => cell(x, i))))))),
    none.length && !y ? h("p", { class: "small" }, `Not ranked${o1 ? "" : " overall"} because too much data is missing: ${none.join(", ")}.`) : null, o1?.note ? h("p", { class: "small" }, o1.note) : null, o1 ? h("p", {}, go("Back to all outcomes", { oc: "", so: "", sd: "" })) : rkWhat(X)]; }

/* ---------- one country, every outcome on its own line ---------- */
function rkRows(X, c) { const byRank = S.sh !== "score", i = C.indexOf(c), row = o => { const pl = rkPlaces(o.pts), n = rkCount(o.pts), id = X.key + o.name;
    return h("details", { class: "row" + (o.total ? " tot" : ""), open: rkOpen.has(id), ontoggle: e => e.target.open ? rkOpen.add(id) : rkOpen.delete(id) }, h("summary", {}, h("b", {}, o.total ? "Total" : o.name), rkStrip(o.pts, c, rkAround, x => set({ c: x })), h("em", {}, pl[i] == null ? "no data" : byRank ? `${pl[i]} of ${n}` : rkR(o.pts[i]))),
      h("div", { class: "in" }, h("p", { class: "small" }, o.about), o.total ? null : rkFigures(o, c), o.note ? h("p", { class: "small" }, o.note) : null, o.total ? null : h("p", { class: "small" }, go("Rank all countries on this", S.view === "scores" ? { view: "ranking", oc: o.name } : { at: "rank", oc: o.name })))); };
  return [h("div", { class: "ends" }, h("span", {}), h("div", {}, h("span", {}, "← Worse"), h("span", {}, "Average"), h("span", {}, "Better →")), h("span", {}, byRank ? "Rank" : "Score")), row(X.total), X.outs.map(row),
    h("p", { class: "small", style: "margin-top:12px" }, "Each dot is a country, spaced by its actual score. Point at a dot to see which one it is, or select it to switch. Open a line to see the figures.")]; }
function rkSummary(X, c) { const i = C.indexOf(c), have = X.outs.filter(o => o.pts[i] != null), up = have.filter(o => o.pts[i] > rkStat(o.pts)[0]).length, p = rkPlaces(X.total.pts)[i];
  return { title: `${cap(the(c))} is better than average on ${up} of ${have.length} outcomes`, sub: (p == null ? "There is not enough data for a total. " : `It ranks ${p} of ${rkCount(X.total.pts)} overall. `) + (have.length < X.outs.length ? `${X.outs.length - have.length} outcome${X.outs.length - have.length > 1 ? "s have" : " has"} no data.` : "") }; }
function vScores() { const X = rkData("National"), c = S.c, s = rkSummary(X, c);
  return [h("h2", {}, s.title), h("p", { class: "sub" }, s.sub), h("div", { class: "controls" }, pick("Country", "c", countryOpts), rkSwitch("sh", [["", "Rank"], ["score", "Score"]], "Show as"), h("button", { onclick: () => set({ view: "country" }) }, "See the full profile")), h("div", { class: "card" }, rkRows(X, c))]; }
function rkTopicCard(c) { const X = rkData(rkKey()), s = rkSummary(X, c); if (!X.outs.some(o => o.pts[C.indexOf(c)] != null)) return null;
  return h("div", { class: "card" }, h("h3", {}, s.title), h("p", { class: "small" }, s.sub), rkSwitch("sh", [["", "Rank"], ["score", "Score"]], "Show as"), rkRows(X, c)); }
