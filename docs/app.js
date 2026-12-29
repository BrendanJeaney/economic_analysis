"use strict";
const D = window.DATA, T = window.TOPICS, C = D.countries, ALL = [...D.measures, ...T.measures], M = Object.fromEntries(ALL.map(m => [m.id, m]));
const IDX = Object.fromEntries(D.corrIds.map((id, i) => [id, i])), FAM = new Set(D.families.map(f => f.join("|")));
const OK = D.corrIds.map(i => M[i]), EDIT = [...OK, ...T.measures], AREAS = [...D.domains, ...T.ready], COL = [1, 2, 3, 4, 5, 6].map(i => `var(--s${i})`);
const main = document.getElementById("main"), tip = document.getElementById("tip");
const VIEWS = { ranking: "Ranking", scores: "Country scores", groups: "Groups", country: "Country profile", trend: "Trends", compare: "Compare", relate: "Relationships", trade: "Trade-offs", measures: "Measures" };
const TOP = { national: "National picture", afford: "Affordability", labor: "Labor laws & benefits" };
const DEF = { nh: "", vs: "", v3: "", sh: "", yr: "", md: "", so: "", sd: "", oc: "", by: "", eq: "", pol: "h_pat", out: "female_emp", ry: "", ty: "2010", rel: "", as: "", item: "0", tr: "pay", who: "0", at: "types", ak: "", stat: "", fam: "couple", ten: "rent", sort: "", view: "ranking", since: "2010", kind: "", gt: "map", g1: "0", g2: "1", area: "All areas", k: "", c: "United States", a: "United States", b: "Germany", d: "", dom: "All areas", x: "hours", y: "life_sat", lever: "hours", side: "high", m: "life_exp", da: "Work", db: "Community & wellbeing", strict: "1" };
let S = { ...DEF };

/* ---------- what counts as good or bad ---------- */
// Defaults come from catalog.py. Your changes are kept in this browser and used by every view.
const KEY = "good-bad-choices"; let MINE = {};
try { MINE = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { MINE = {}; }
for (const m of ALL) m.dir0 = m.dir;
function applyMine() { for (const m of ALL) m.dir = [1, 0, -1].includes(MINE[m.id]) ? MINE[m.id] : m.dir0; }
function choose(id, dir) { if (dir === M[id].dir0) delete MINE[id]; else MINE[id] = dir; saveMine(); }
function saveMine() { try { localStorage.setItem(KEY, JSON.stringify(MINE)); } catch { /* storage blocked: choices last until the page closes */ } applyMine(); render(); }
const changed = () => EDIT.filter(m => m.dir !== m.dir0).length;
applyMine();

/* ---------- helpers ---------- */
// All text goes in through textContent, never innerHTML.
function h(tag, props = {}, ...kids) {
  const svg = /^(svg|g|path|line|circle|rect|text|polyline)$/.test(tag);
  const e = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "tip") hover(e, v); else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
}
function hover(e, text) {
  const show = (x, y) => { tip.textContent = text; tip.hidden = false; const r = tip.getBoundingClientRect();
    tip.style.left = Math.max(6, Math.min(x + 14, innerWidth - r.width - 8)) + "px"; tip.style.top = (y + r.height + 24 > innerHeight ? y - r.height - 12 : y + 16) + "px"; };
  e.addEventListener("pointermove", ev => show(ev.clientX, ev.clientY)); e.addEventListener("pointerleave", () => tip.hidden = true);
  e.addEventListener("focus", () => { const r = e.getBoundingClientRect(); show(r.right, r.top); }); e.addEventListener("blur", () => tip.hidden = true);
  if (e.namespaceURI.endsWith("svg")) { e.setAttribute("tabindex", "0"); e.setAttribute("role", "img"); e.setAttribute("aria-label", text); }
}
const num = v => v == null ? "–" : Math.abs(v) >= 1e9 ? +(v / 1e9).toPrecision(3) + "B" : Math.abs(v) >= 1e6 ? +(v / 1e6).toPrecision(3) + "M" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en-US") : String(+v.toPrecision(3));
const shortUnit = m => m.unit && m.unit.length <= 9 ? m.unit : "";
const fmt = (m, v) => { if (v == null) return "no data"; if (typeof v === "string") return v[0].toUpperCase() + v.slice(1); const u = shortUnit(m); return u === "%" ? num(v) + "%" : u[0] === "$" ? "$" + num(v) + u.slice(1) : num(v) + (u ? " " + unitWord(v, u) : ""); };
const unitWord = (v, u) => u === "weeks" && num(v) === "1" ? "week" : u;
const val = (m, c) => m.latest ? m.latest[C.indexOf(c)] : null;
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const med = a => { a = [...a].sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : null; };
const sgn = v => (v > 0 ? "+" : "−") + Math.abs(v).toFixed(2);
const lc = s => /^[A-Z][a-z]/.test(s) && !/ [A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
function corr(a, b) { let i = IDX[a], j = IDX[b]; if (i == null || j == null || i === j) return null; if (i < j) [i, j] = [j, i];
  const g = k => D.corr[k][i][j]; return g("rho") == null ? null : { rho: g("rho"), partial: g("partial"), within: g("within"), q: g("q"), n: g("n"), fam: FAM.has([a, b].sort().join("|")) }; }
// Three separate hurdles a correlation can clear.
function checks(r, a, b) {
  const same = v => v != null && Math.sign(v) === Math.sign(r.rho), gdp = a === "gdp_pc" || b === "gdp_pc";
  return [r.q < .05, gdp ? null : same(r.partial) && Math.abs(r.partial) >= .3, r.within == null ? null : same(r.within) && Math.abs(r.within) >= .2]; }
const CHK = ["Unlikely to be chance", "Holds at equal GDP per person", "Moves together over time inside countries"];
const dots = ch => h("span", { class: "checks", tip: CHK.map((t, i) => (ch[i] == null ? "– " : ch[i] ? "● " : "○ ") + t + (ch[i] == null ? " (not testable)" : ch[i] ? "" : ": no")).join("\n"), tabindex: 0 }, ch.map(x => x == null ? "–" : x ? "●" : "○").join(""));
const passed = ch => ch.filter(Boolean).length;
// 0 = worst of the peers, 100 = best (or highest, for measures with no better direction)
function pct(m, c) { const v = val(m, c); if (v == null || typeof v !== "number") return null; const o = m.latest.filter(x => x != null), s = m.dir || 1;
  return 100 * (o.filter(x => s * x < s * v).length + (o.filter(x => x === v).length - 1) / 2) / (o.length - 1); }
function rank(m, c) { const v = val(m, c), o = m.latest.filter(x => x != null), s = m.dir || 1; return [1 + o.filter(x => s * x > s * v).length, o.length]; }
function dist(a, b, dom) { const i = C.indexOf(a), j = C.indexOf(b), per = {};
  for (const m of OK) if (!m.flags.includes("dup") && (!dom || m.domain === dom) && m.z[i] != null && m.z[j] != null) (per[m.domain] ??= []).push((m.z[i] - m.z[j]) ** 2);
  const v = Object.values(per).filter(x => x.length >= 3).map(mean); return v.length ? Math.sqrt(mean(v)) : null; }
function nearest(c, dom) { return C.filter(x => x !== c).map(x => [x, dist(c, x, dom)]).filter(x => x[1] != null).sort((p, q) => p[1] - q[1]); }
function set(o) { S = { ...S, ...o }; const p = new URLSearchParams(); for (const k in S) if (S[k] !== DEF[k]) p.set(k, S[k]); location.hash = p.toString(); }
const go = (text, o) => h("button", { class: "link", onclick: () => { set(o); scrollTo(0, 0); } }, text);
function pick(label, key, opts, extra = {}) { // opts: [value,text] or {group:[...]}
  const mk = ([v, t]) => h("option", { value: v, selected: v === (extra.value ?? S[key]) }, t);
  return h("label", {}, label, h("select", { id: "sel-" + key, onchange: e => { set(extra.to ? extra.to(e.target.value) : { [key]: e.target.value, ...extra.also }); document.getElementById("sel-" + key)?.focus(); } }, Array.isArray(opts) ? opts.map(mk) : Object.entries(opts).map(([g, o]) => h("optgroup", { label: g }, o.map(mk))))); }
const countryOpts = C.map(c => [c, c]), noneOr = [["", "None"], ...countryOpts];
// Pages about every country: one can be highlighted (c, or nobody when nh is on) and others added (vs, v3). Only the Compare tab needs two countries (a, b).
const lit = () => S.nh && !(TOPIC[S.view] && S.at === "who") ? "" : S.c, chosen = () => [...new Set([lit(), S.vs].filter(Boolean))], light = c => ({ c, nh: "" });
const pickLit = label => pick(label, "c", noneOr, { value: lit(), to: v => v ? light(v) : { nh: "1" } }), pickVs = () => pick("Compare with (optional)", "vs", noneOr);
const mOpts = list => { const o = {}; for (const m of list) (o[m.domain] ??= []).push([m.id, m.label]); return o; };
const table = (head, rows, numFrom = 1) => h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, head.map((x, i) => h("th", { class: i >= numFrom ? "n" : null, scope: "col" }, x)))), h("tbody", {}, rows.map(r => h("tr", {}, r.map((x, i) => h("td", { class: i >= numFrom ? "n" : null }, x)))))));
function ticks(lo, hi, n = 5) { const s = (hi - lo) / n || 1, p = 10 ** Math.floor(Math.log10(s)), st = [1, 2, 5, 10].find(x => x * p >= s) * p, o = []; for (let t = Math.ceil(lo / st) * st; t <= hi + st * 1e-6; t += st) o.push(Math.abs(t) < st * 1e-6 ? 0 : t); return o; }
const SH = [(x, y, r) => `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`, (x, y, r) => `M${x - r},${y - r}h${2 * r}v${2 * r}h${-2 * r}z`, (x, y, r) => `M${x},${y - r * 1.25}L${x + r * 1.2},${y + r}H${x - r * 1.2}z`,
  (x, y, r) => `M${x},${y - r * 1.35}L${x + r * 1.35},${y}L${x},${y + r * 1.35}L${x - r * 1.35},${y}z`, (x, y, r) => `M${x},${y + r * 1.25}L${x + r * 1.2},${y - r}H${x - r * 1.2}z`, (x, y, r) => { const a = r * 1.3, b = r * .45; return `M${x - b},${y - a}h${2 * b}v${a - b}h${a - b}v${2 * b}h${b - a}v${a - b}h${-2 * b}v${b - a}h${b - a}v${-2 * b}h${a - b}z`; }];
const mark = i => h("svg", { viewBox: "0 0 14 14", "aria-hidden": "true" }, h("path", { d: SH[i](7, 7, 4.5), fill: COL[i] }));
// Greedy label placement: tries positions around each point and drops a label only if none is free.
function placeLabels(pts, W, H) { const boxes = pts.map(p => [p.x - 6, p.y - 6, p.x + 6, p.y + 6]), out = [];
  for (const p of [...pts].sort((a, b) => (b.pri || 0) - (a.pri || 0))) { const w = p.t.length * 6.5;
    for (const [dx, dy, an] of [[9, 4, 0], [-9, 4, 1], [0, -10, .5], [0, 19, .5], [9, -8, 0], [-9, -8, 1], [9, 16, 0], [-9, 16, 1]]) { const x = p.x + dx - w * an, b = [x, p.y + dy - 10, x + w, p.y + dy + 2];
      if (b[0] < 0 || b[2] > W || b[1] < 0 || b[3] > H || boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
      boxes.push(b); out.push(h("text", { x: p.x + dx, y: p.y + dy, "text-anchor": ["start", "middle", "end"][an * 2], class: p.on ? "on" : null }, p.t)); break; } }
  return out; }

/* ---------- Groups ---------- */
const traitText = ([id, z]) => [z > 0 ? "higher " : "lower ", go(lc(M[id].label), { view: "measures", m: id })];
function vGroups() {
  if (S.gt === "profile") return vGroupProfile(); if (S.gt === "compare") return vGroupCompare(); if (S.gt === "all") return vGroupAll();
  const B = D.clusters[S.area] || D.clusters["All areas"], k = S.k || String(B.best), K = B.k[k], n = +k, W = 720, H = 520, P = 26;
  const xs = B.xy.map(p => p[0]), ys = B.xy.map(p => p[1]), sc = (v, a, lo, hi) => lo + (v - Math.min(...a)) / (Math.max(...a) - Math.min(...a)) * (hi - lo);
  const pts = B.countries.map((c, i) => ({ c, t: c, x: sc(xs[i], xs, P, W - P - 40), y: sc(ys[i], ys, H - P, P), g: K.labels[i] }));
  const st = K.stability >= .7 ? "These groups are fairly stable" : K.stability >= .5 ? "These groups are moderately stable" : "These groups are shaky: treat them as a rough sketch";
  const end = (a, s) => B.loadings[a].filter(l => Math.sign(l[1]) === s).slice(0, 2).map(l => lc(M[l[0]].label)).join(", ");
  const axis = (a, plus, minus) => [end(a, 1) && `${plus}: higher ${end(a, 1)}.`, end(a, -1) && `${minus}: higher ${end(a, -1)}.`].filter(Boolean).join(" ");
  const out = C.filter(c => !B.countries.includes(c));
  return [groupTabs(), h("h2", {}, "Which countries resemble each other?"), h("p", { class: "sub" }, `Countries close together have similar results across ${B.measures.length} measures. Groups are found from the numbers alone; geography is not an input.`),
    h("div", { class: "controls" }, groupPicks()),
    h("div", { class: "grid wide" }, h("div", { class: "card" }, h("div", {}, [...Array(n).keys()].map(g => h("span", { class: "key" }, mark(g), "Group " + "ABCDEF"[g]))),
      h("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "Similarity map of countries" }, pts.map(p => h("g", { class: "hit", onclick: () => set({ view: "country", c: p.c }), tip: `${p.c}\nGroup ${"ABCDEF"[p.g]}\nMost similar: ${nearest(p.c, S.area === "All areas" ? null : S.area).slice(0, 3).map(x => x[0]).join(", ")}` },
        h("circle", { cx: p.x, cy: p.y, r: 13, fill: "transparent" }), h("path", { d: SH[p.g](p.x, p.y, 5.5), fill: COL[p.g], stroke: "var(--surface)", "stroke-width": 1.5 }))), placeLabels(pts, W, H)),
      h("p", { class: "small" }, axis(0, "Right", "Left")), h("p", { class: "small" }, axis(1, "Top", "Bottom")),
      h("p", { class: "small" }, `This flat map keeps ${Math.round(100 * (B.var[0] + B.var[1]))}% of the variation, so some neighbours are less alike than they look. Group membership uses all of it.`)),
    h("div", { class: "card" }, h("h3", {}, "What defines each group"), h("p", { class: "small" }, `${st} (agreement ${K.stability} of 1 when a random 30% of measures is dropped). Boundaries are gradual, not sharp (separation ${K.sil} of 1).`),
      [...Array(n).keys()].map(g => h("div", { style: "margin:16px 0" }, h("div", { class: "key" }, mark(g), h("strong", {}, go("Group " + "ABCDEF"[g], { gt: "profile", g1: String(g) }))),
        h("div", {}, B.countries.filter((_, i) => K.labels[i] === g).flatMap((c, i) => [i ? ", " : "", go(c, { view: "country", c })])),
        h("div", { class: "small" }, "Compared with the rest: ", K.traits[g].slice(0, 5).flatMap((t, i) => [i ? ", " : "", ...traitText(t)])))),
      out.length ? h("p", { class: "small" }, `Left out for missing data: ${out.join(", ")}.`) : null))]; }

/* ---------- Group profile and comparison ---------- */
const GT = { map: "Map", profile: "Group profile", compare: "Compare groups", all: "All groups" }, GL = g => "Group " + "ABCDEF"[g];
const GNOTE = "Groups were formed from many of these same measures, so differences between them are expected. This describes the groups; it is not a test of whether they differ.";
const groupTabs = () => h("div", { class: "tabs", role: "group", "aria-label": "Group views" }, Object.entries(GT).map(([k, t]) => h("button", { "aria-pressed": String(k === S.gt), onclick: () => set({ gt: k }) }, t)));
function groupPicks() { const B = D.clusters[S.area], k = S.k || String(B.best);
  return [pick("Group countries by", "area", Object.keys(D.clusters).map(a => [a, a]), { also: { k: "", g1: "0", g2: "1" } }), pick("Number of groups", "k", [3, 4, 5, 6].map(x => [String(x), x + (x === B.best ? " (best separated)" : "")]), { value: k, also: { g1: "0", g2: "1" } })]; }
function groupSets() { const B = D.clusters[S.area], K = B.k[S.k || String(B.best)], n = Math.max(...K.labels) + 1; return [...Array(n).keys()].map(g => B.countries.filter((_, i) => K.labels[i] === g)); }
const gOpts = sets => sets.map((x, g) => [String(g), `${GL(g)}: ${x.slice(0, 2).join(", ")}${x.length > 2 ? ` +${x.length - 2}` : ""}`]);
const vals = (m, cs) => cs.map(c => val(m, c)).filter(v => v != null), zs = (m, cs) => cs.map(c => m.z[C.indexOf(c)]).filter(v => v != null);
const usable = (m, cs) => zs(m, cs).length >= Math.max(1, cs.length / 2);   // at least half the group must have data
const gAvg = (m, cs) => mean(zs(m, cs)), gMed = (m, cs) => fmt(m, med(vals(m, cs)));
const gRange = (m, cs) => { const v = vals(m, cs); return v.length < 2 ? "–" : `${num(Math.min(...v))} to ${num(Math.max(...v))}`; };
const GM = () => OK.filter(m => !m.flags.includes("dup"));
const gScore = (cs, d) => mean(cs.map(c => domScore(c, d)).filter(v => v != null));
function gDist(a, b, dom) { const per = {}; for (const m of GM()) if ((!dom || m.domain === dom) && usable(m, a) && usable(m, b)) (per[m.domain] ??= []).push((gAvg(m, a) - gAvg(m, b)) ** 2);
  const v = Object.values(per).filter(x => x.length >= 3).map(mean); return v.length ? Math.sqrt(mean(v)) : null; }
const memberLinks = cs => cs.flatMap((c, i) => [i ? ", " : "", go(c, { view: "country", c })]);
const apart = (m, a, b) => { const x = vals(m, a), y = vals(m, b); return Math.min(...x) > Math.max(...y) || Math.min(...y) > Math.max(...x); };
// Vertical nudges so marks with nearly equal values stay visible instead of covering each other
function dodge(xs) { const put = []; return xs.map(x => { const o = [0, -10, 10, -5, 5].find(d => put.every(p => Math.hypot(p[0] - x, p[1] - d) >= 10)) ?? 0; put.push([x, o]); return o; }); }
// Position by area: one row per area, small marks for members, large mark for the group average
function areaChart(groups, dot = .4, nums = true) { const W = 720, L = 210, w = 440, X = v => L + v / 100 * w, ds = D.domains.map(d => [d, groups.map(x => gScore(x.cs, d))]).filter(x => x[1].every(v => v != null));
  return h("div", { class: "scroll" }, h("svg", { viewBox: `0 0 ${W} ${ds.length * 38 + 24}`, style: "min-width:480px", role: "group", "aria-label": "Standing by area" }, h("text", { x: X(0), y: 12 }, "Last"), h("text", { x: X(50), y: 12, "text-anchor": "middle" }, "Middle"), h("text", { x: X(100), y: 12, "text-anchor": "end" }, "First"),
    h("line", { x1: X(50), x2: X(50), y1: 20, y2: ds.length * 38 + 20, stroke: "var(--axis)" }), ds.map(([d, sc], j) => { const y = j * 38 + 40, off = dodge(sc.map(X)); return h("g", { tip: d + "\n" + groups.map((x, i) => `${Math.round(sc[i])}  ${GL(x.g)}`).join("\n") }, h("rect", { x: 0, y: y - 18, width: W, height: 36, fill: "transparent" }), h("text", { x: L - 14, y: y + 4, "text-anchor": "end", class: "on" }, d), h("line", { x1: X(0), x2: X(100), y1: y, y2: y, stroke: "var(--grid)" }),
      dot && groups.map(x => x.cs.map(c => domScore(c, d)).filter(v => v != null).map(v => h("circle", { cx: X(v), cy: y, r: 3, fill: COL[x.g], opacity: dot }))), groups.map((x, i) => h("path", { d: SH[x.g](X(sc[i]), y + off[i], 6.5), fill: COL[x.g], stroke: "var(--surface)", "stroke-width": 2 })), nums && h("text", { x: W, y: y + 4, "text-anchor": "end", class: "on" }, sc.map(v => Math.round(v)).join("  ·  "))); }))); }
function vGroupProfile() {
  const sets = groupSets(), g = Math.min(+S.g1 || 0, sets.length - 1), cs = sets[g], rest = sets.flat().filter(c => !cs.includes(c));
  const ms = GM().filter(m => usable(m, cs) && usable(m, rest)).map(m => ({ m, d: gAvg(m, cs) - gAvg(m, rest) })), dirM = ms.filter(x => x.m.dir).map(x => ({ ...x, s: x.d * x.m.dir })).sort((a, b) => b.s - a.s);
  const rows = l => l.length ? table(["Measure", "Group", "Range inside", "Others"], l.map(({ m }) => [go(m.label, { view: "measures", m: m.id }), gMed(m, cs), gRange(m, cs), gMed(m, rest)])) : h("p", {}, "No clear differences from the other countries.");
  const near = sets.map((x, i) => [i, i === g ? null : gDist(cs, x)]).filter(x => x[1] != null).sort((a, b) => a[1] - b[1]);
  // how close each member is to its own group, and to the nearest other group
  const fit = cs.map(c => { const to = x => mean(x.filter(y => y !== c).map(y => dist(c, y)).filter(v => v != null)), o = sets.map((x, i) => [i, i === g ? null : to(x)]).filter(x => x[1] != null).sort((a, b) => a[1] - b[1])[0]; return { c, own: to(cs), o }; }).sort((a, b) => a.own - b.own);
  const alike = ms.filter(({ m }) => zs(m, cs).length === cs.length).map(({ m }) => { const z = zs(m, cs); return { m, r: Math.sqrt(mean(z.map(v => (v - mean(z)) ** 2))) }; }).sort((a, b) => a.r - b.r);
  return [groupTabs(), h("h2", {}, h("span", { class: "key" }, mark(g), GL(g))), h("p", {}, memberLinks(cs)),
    h("div", { class: "controls" }, groupPicks(), pick("Group", "g1", gOpts(sets), { value: String(g) }), h("button", { onclick: () => set({ gt: "compare", g1: String(g), g2: String(near[0][0]) }) }, `Compare with ${GL(near[0][0])}, the most similar`)),
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, "Standing by area"), h("p", { class: "small" }, "Large mark: group average. Small dots: its members. Based on measures where one direction is clearly better, ranked among all 39 countries."), areaChart([{ g, cs }])),
      h("div", { class: "card" }, h("h3", {}, "How well each member fits"), cs.length > 2 ? [h("p", { class: "small" }, "Most typical member first, across all areas. Lower distance means more alike."), table(["Country", "Distance to own group", "Nearest other group"], fit.map(x => [go(x.c, { view: "country", c: x.c }), x.own.toFixed(2), `${GL(x.o[0])}, ${x.o[1].toFixed(2)}${x.o[1] < x.own ? " (closer)" : ""}`])), fit.some(x => x.o[1] < x.own) ? h("p", { class: "small" }, "“Closer” marks borderline members: on average they are nearer to another group's countries than to their own.") : null] : h("p", {}, "Too few members to say who is typical."))),
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, "Strengths"), rows(dirM.filter(x => x.s >= .3).slice(0, 10))), h("div", { class: "card" }, h("h3", {}, "Weak spots"), rows(dirM.filter(x => x.s <= -.3).reverse().slice(0, 10)))),
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, "What makes it unusual"), h("p", { class: "small" }, "Largest differences on measures with no better or worse direction."), rows(ms.filter(x => !x.m.dir && Math.abs(x.d) >= .3).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 8))),
      cs.length > 1 ? h("div", { class: "card" }, h("h3", {}, "What its members share"), h("p", { class: "small" }, "Where members are closest to each other, whether or not the group stands out."), rows(alike.slice(0, 8))) : null),
    h("p", { class: "small" }, "Group and Others are medians. " + GNOTE)]; }
function vGroupCompare() {
  const sets = groupSets(), g1 = Math.min(+S.g1 || 0, sets.length - 1); let g2 = Math.min(+S.g2 || 0, sets.length - 1); if (g1 === g2) g2 = g1 ? 0 : 1;
  const a = sets[g1], b = sets[g2], G = [{ g: g1, cs: a }, { g: g2, cs: b }], ms = GM().filter(m => (S.dom === "All areas" || m.domain === S.dom) && usable(m, a) && usable(m, b)), gap = m => gAvg(m, a) - gAvg(m, b);
  const s = [...ms].sort((x, y) => Math.abs(gap(y)) - Math.abs(gap(x))), diff = s.slice(0, 14), same = s.slice(14).reverse().slice(0, 8), lead = ms.filter(m => m.dir && Math.abs(gap(m)) >= .5), w1 = lead.filter(m => gap(m) * m.dir > 0).length, sep = ms.filter(m => apart(m, a, b)).length;
  const legend = () => h("div", {}, G.map(x => h("span", { class: "key" }, mark(x.g), GL(x.g))), h("span", { class: "small" }, "Large mark: group average. Small dots: members. ↑ higher is better, ↓ lower is better."));
  const strip = list => { const W = 1100, L = 330, w = 470, X = z => L + (z + 2.5) / 5 * w; return h("div", { class: "scroll" }, h("svg", { viewBox: `0 0 ${W} ${list.length * 38 + 26}`, style: "min-width:760px", role: "group", "aria-label": "Positions of the two groups on each measure" }, h("text", { x: X(-2.5), y: 12 }, "Low"), h("text", { x: X(0), y: 12, "text-anchor": "middle" }, "Average of all countries"), h("text", { x: X(2.5), y: 12, "text-anchor": "end" }, "High"),
    list.map((m, j) => { const y = j * 38 + 40; return h("g", { class: "hit", onclick: () => { set({ view: "measures", m: m.id }); scrollTo(0, 0); }, tip: m.label + "\n" + G.map(x => `${gMed(m, x.cs)}  ${GL(x.g)} median (${gRange(m, x.cs)})`).join("\n") }, h("rect", { x: 0, y: y - 18, width: W, height: 36, fill: "transparent" }), h("text", { x: L - 14, y: y + 4, "text-anchor": "end", class: "on" }, m.label + (m.dir ? (m.dir > 0 ? " ↑" : " ↓") : "")), h("line", { x1: L, x2: L + w, y1: y, y2: y, stroke: "var(--grid)" }),
      G.map((x, i) => zs(m, x.cs).map(z => h("circle", { cx: X(z), cy: y + (i ? 5 : -5), r: 3, fill: COL[x.g], opacity: .2 }))), G.map((x, i) => h("path", { d: SH[x.g](X(gAvg(m, x.cs)), y + (i ? 5 : -5), 6.5), fill: COL[x.g], stroke: "var(--surface)", "stroke-width": 2 })), h("text", { x: L + w + 16, y: y + 4, class: "on" }, G.map(x => gMed(m, x.cs)).join("  ·  ") + (apart(m, a, b) ? "   no overlap" : ""))); }))); };
  const pairs = a.flatMap(x => b.map(y => [x, y, dist(x, y)])).filter(p => p[2] != null).sort((p, q) => p[2] - q[2]);
  return [groupTabs(), h("h2", {}, `${GL(g1)} vs. ${GL(g2)}`), h("p", { class: "sub" }, `${GL(g1)} is clearly ahead on ${w1} measures and ${GL(g2)} on ${lead.length - w1}, counting only those with a better direction. ${sep ? `On ${sep} of ${ms.length} measures there is no overlap between their members.` : `Their members overlap on all ${ms.length} measures, so these are tendencies and not hard divides.`}`),
    h("div", { class: "controls" }, groupPicks(), pick("First", "g1", gOpts(sets), { value: String(g1), also: { g2: String(g2) } }), pick("Second", "g2", gOpts(sets), { value: String(g2), also: { g1: String(g1) } }), pick("Show measures from", "dom", ["All areas", ...D.domains].map(d => [d, d]))),
    h("div", { class: "card" }, G.map(x => h("div", { style: "margin-bottom:6px" }, h("span", { class: "key" }, mark(x.g), h("strong", {}, go(GL(x.g), { gt: "profile", g1: String(x.g) }))), memberLinks(x.cs)))),
    h("div", { class: "card" }, h("h3", {}, "Where they differ most"), legend(), strip(diff)), same.length ? h("div", { class: "card" }, h("h3", {}, "Where they are most alike"), legend(), strip(same)) : null,
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, "Standing by area"), h("p", { class: "small" }, `Average position among all 39 countries. Numbers: ${GL(g1)} · ${GL(g2)}.`), areaChart(G, .2)),
      h("div", { class: "card" }, h("h3", {}, "Countries that bridge the two"), h("p", { class: "small" }, "The most alike pairs across the divide, over all areas."), table([GL(g1), GL(g2), ""], pairs.slice(0, 6).map(([x, y]) => [x, y, go("Compare", { view: "compare", a: x, b: y, d: "" })]), 9))),
    h("div", { class: "card" }, h("details", {}, h("summary", {}, "Show every measure as a table"), table(["Measure", `${GL(g1)} median`, "Range", `${GL(g2)} median`, "Range"], ms.map(m => [m.label, gMed(m, a), gRange(m, a), gMed(m, b), gRange(m, b)])))),
    h("p", { class: "small" }, "The numbers beside each row are group medians. " + GNOTE)]; }

function vGroupAll() {
  const sets = groupSets(), G = sets.map((cs, g) => ({ g, cs })), ms = GM().filter(m => (S.dom === "All areas" || m.domain === S.dom) && G.filter(x => usable(m, x.cs)).length > 1);
  const z = (m, x) => usable(m, x.cs) ? gAvg(m, x.cs) : null, avg = (m, x) => usable(m, x.cs) ? mean(vals(m, x.cs)) : null, spread = m => { const v = G.map(x => z(m, x)).filter(q => q != null); return Math.max(...v) - Math.min(...v); };
  const sorted = [...ms].sort((a, b) => spread(b) - spread(a)), all = S.dom === "All areas", judged = sorted.filter(m => m.dir).slice(0, all ? 20 : 99), neutral = sorted.filter(m => !m.dir).slice(0, all ? 10 : 99), arrow = m => m.dir ? (m.dir > 0 ? " ↑" : " ↓") : "";
  const legend = () => h("div", {}, G.map(x => h("span", { class: "key" }, mark(x.g), GL(x.g))));
  const W = 1100, L = 330, w = 740, X = v => L + (v + 2.5) / 5 * w;
  const chart = (list, left, right) => h("div", { class: "scroll" }, h("svg", { viewBox: `0 0 ${W} ${list.length * 34 + 26}`, style: "min-width:700px", role: "group", "aria-label": "Average of every group on each measure" }, h("text", { x: X(-2.5), y: 12 }, left), h("text", { x: X(0), y: 12, "text-anchor": "middle" }, "Average of all countries"), h("text", { x: X(2.5), y: 12, "text-anchor": "end" }, right),
    list.map((m, j) => { const y = j * 34 + 38, have = G.filter(x => z(m, x) != null), off = dodge(have.map(x => X(z(m, x) * (m.dir || 1)))); return h("g", { class: "hit", onclick: () => { set({ view: "measures", m: m.id }); scrollTo(0, 0); }, tip: m.label + (m.dir < 0 ? " (lower is better)" : m.dir > 0 ? " (higher is better)" : "") + "\n" + have.map(x => `${fmt(m, avg(m, x))}  ${GL(x.g)}`).join("\n") }, h("rect", { x: 0, y: y - 16, width: W, height: 32, fill: "transparent" }), h("text", { x: L - 14, y: y + 4, "text-anchor": "end", class: "on" }, m.label + arrow(m)), h("line", { x1: L, x2: L + w, y1: y, y2: y, stroke: "var(--grid)" }),
      have.map((x, i) => h("path", { d: SH[x.g](X(z(m, x) * (m.dir || 1)), y + off[i], 6), fill: COL[x.g], stroke: "var(--surface)", "stroke-width": 2 }))); })));
  // bold marks the best average in each row, where one direction is better
  const row = (label, dir, v, show) => { const have = v.filter(q => q != null), best = dir && have.length ? (dir > 0 ? Math.max(...have) : Math.min(...have)) : null; return [label, ...v.map(q => q == null ? "–" : q === best ? h("strong", {}, show(q)) : show(q))]; };
  const heads = G.map(x => GL(x.g)), areas = D.domains.map(d => [d, G.map(x => gScore(x.cs, d))]).filter(x => x[1].some(v => v != null));
  return [groupTabs(), h("h2", {}, "How the group averages compare"), h("p", { class: "sub" }, "Each mark is the average of a group's countries, and every country counts equally."),
    h("div", { class: "controls" }, groupPicks(), pick("Show measures from", "dom", ["All areas", ...D.domains].map(d => [d, d]))),
    h("div", { class: "card" }, G.map(x => h("div", { style: "margin-bottom:6px" }, h("span", { class: "key" }, mark(x.g), h("strong", {}, go(GL(x.g), { gt: "profile", g1: String(x.g) }))), memberLinks(x.cs)))),
    h("div", { class: "card" }, h("h3", {}, "Standing by area"), h("p", { class: "small" }, "Average position among all 39 countries: 0 is last, 100 is first. Bold is the highest group."), h("div", {}, G.map(x => h("span", { class: "key" }, mark(x.g), GL(x.g)))),
      h("div", { class: "grid" }, areaChart(G, 0, false), table(["Area", ...heads], areas.map(([d, v]) => row(d, 1, v, q => String(Math.round(q))))))),
    judged.length ? h("div", { class: "card" }, h("h3", {}, all ? "Where the groups differ most" : S.dom), h("p", { class: "small" }, "Further right is always better. Measures marked ↓, where lower is better, are flipped to fit." + (all ? " These are the 20 with the widest gap between groups; pick an area above to see all of its measures." : " Widest gap first.")), legend(), chart(judged, "← Worse", "Better →")) : null,
    neutral.length ? h("div", { class: "card" }, h("h3", {}, "No better or worse direction"), h("p", { class: "small" }, "These show how the groups differ, not who is doing better. Right simply means a higher value." + (all ? " The 10 widest gaps are shown." : "")), legend(), chart(neutral, "Low", "High")) : null,
    h("div", { class: "card" }, h("h3", {}, "Average values"), h("p", { class: "small" }, "Bold is the best average where one direction is better. A dash means fewer than half the group has data."),
      (S.dom === "All areas" ? D.domains : [S.dom]).map(d => [d, ms.filter(m => m.domain === d)]).filter(x => x[1].length).map(([d, l]) => h("details", { open: S.dom !== "All areas" }, h("summary", {}, `${d} (${l.length})`), table(["Measure", ...heads], l.map(m => row(go(m.label + arrow(m), { view: "measures", m: m.id }), m.dir, G.map(x => avg(m, x)), q => fmt(m, q))))))),
    h("p", { class: "small" }, "These are averages, so one extreme country can pull a small group a long way. The other group tabs show medians, so their figures can differ. " + GNOTE)]; }

/* ---------- Country ---------- */
function domScore(c, d) { const p = OK.filter(m => m.domain === d && m.dir && !m.flags.includes("dup")).map(m => pct(m, c)).filter(x => x != null); return p.length >= 3 ? mean(p) : null; }
function listed(c, ms) { return table(["Measure", "Value", "Rank", "Peer median"], ms.map(m => { const [r, n] = rank(m, c), o = m.latest.filter(x => x != null).sort((a, b) => a - b); return [go(m.label, { view: "measures", m: m.id, nh: "" }), fmt(m, val(m, c)), `${r} of ${n}`, fmt(m, o[o.length >> 1])]; })); }
function vCountry() {
  const c = S.c, dirM = OK.filter(m => m.dir && !m.flags.includes("dup") && val(m, c) != null).map(m => [m, pct(m, c)]).sort((a, b) => b[1] - a[1]);
  const i = C.indexOf(c), odd = OK.filter(m => !m.dir && !m.flags.includes("dup") && m.z[i] != null).sort((a, b) => Math.abs(b.z[i]) - Math.abs(a.z[i])).slice(0, 8), near = nearest(c), W = 520, L = 210;
  const ds = D.domains.map(d => [d, domScore(c, d)]).filter(x => x[1] != null), cats = D.measures.filter(m => m.status === "category" && m.id !== "montreal" && val(m, c));
  return [h("h2", {}, c), h("p", { class: "sub" }, `Ranked against ${C.length - 1} other high-income countries, not the whole world: a low rank here can still be good globally.`),
    h("div", { class: "controls" }, pick("Country", "c", countryOpts), h("button", { onclick: () => set({ view: "compare", a: c, b: near[0][0], d: "" }) }, `Compare with ${near[0][0]}`), h("button", { onclick: () => set({ view: "trend" }) }, "See trends")),
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, "Standing by area"), h("p", { class: "small" }, "Average position among peers on measures where one direction is clearly better. 0 is last, 100 is first, 50 is the middle."),
      h("svg", { viewBox: `0 0 ${W} ${ds.length * 34 + 8}`, role: "group", "aria-label": "Standing by area" }, h("line", { x1: L + 135, x2: L + 135, y1: 0, y2: ds.length * 34, stroke: "var(--ink2)", "stroke-width": 1.5, "stroke-dasharray": "6 4" }), ds.map(([d, v], j) => h("g", { tip: `${d}\n${Math.round(v)} of 100` }, h("rect", { x: 0, y: j * 34, width: W, height: 32, fill: "transparent" }),
        h("text", { x: L - 10, y: j * 34 + 20, "text-anchor": "end", class: "on" }, d), h("path", { d: `M${L},${j * 34 + 8}h${Math.max(0, v * 2.7 - 4)}q4,0 4,4v8q0,4 -4,4h${-Math.max(0, v * 2.7 - 4)}z`, fill: "var(--s1)" }), h("text", { x: L + 300, y: j * 34 + 20, "text-anchor": "end", class: "on" }, String(Math.round(v))))))),
      h("div", { class: "card" }, h("h3", {}, "Most similar countries"), h("p", { class: "small" }, "By area, so you can see in what way they are alike."), table(["Area", "Closest", "Furthest"], [["All areas", near], ...D.domains.map(d => [d, nearest(c, d)])].filter(x => x[1].length).map(([d, n]) => [d, h("span", {}, n.slice(0, 3).flatMap((x, j) => [j ? ", " : "", go(x[0], { view: "compare", a: c, b: x[0], d: "", dom: d })])), n.at(-1)[0]]), 9))),
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, "Strengths"), listed(c, dirM.slice(0, 10).map(x => x[0]))), h("div", { class: "card" }, h("h3", {}, "Weak spots"), listed(c, dirM.slice(-10).reverse().map(x => x[0])))),
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, "What makes it unusual"), h("p", { class: "small" }, "Measures with no better or worse direction, furthest from the peer average. Rank 1 is the highest."), listed(c, odd)),
      h("div", { class: "card" }, h("h3", {}, "At a glance"), table(["", ""], cats.map(m => [m.label, `${fmt(m, val(m, c))} (${m.year[i]})`]), 9)))]; }

/* ---------- Trends ---------- */
const SCL = {}, SMALL = .2;   // changes under 0.2 of the usual gap between countries count as "little change"
// Puts any year's value on the same scale the rest of the app uses: logged when strongly skewed, in standard deviations
function scl(m) { return SCL[m.id] ??= (() => { const v = m.latest.filter((x, i) => x != null && m.year[i] >= D.fresh), sd = a => Math.sqrt(mean(a.map(x => (x - mean(a)) ** 2))), s0 = sd(v), a = mean(v), log = Math.min(...v) > 0 && mean(v.map(x => ((x - a) / s0) ** 3)) > 1.5, lo = Math.min(...v) / 2;
  const f = log ? x => Math.log(Math.max(x, lo)) : x => x, s1 = sd(v.map(f)); return x => f(x) / s1; })(); }
const OBS = {};
function obs(m, c) { return OBS[m.id + c] ??= (m.series?.[C.indexOf(c)] || []).map((v, i) => [m.years[i], v]).filter(p => p[1] != null); }
const nearestObs = (o, y, tol) => { const p = o.reduce((b, q) => !b || Math.abs(q[0] - y) <= Math.abs(b[0] - y) ? q : b, null); return p && Math.abs(p[0] - y) <= tol ? p : null; };
const clip = v => Math.max(-2.5, Math.min(2.5, v));
// Change from the start year to the latest figure; null when the data does not cover enough of the period
function change(m, c, y0) { const o = obs(m, c), s = nearestObs(o, y0, 3), e = o.at(-1); if (!s || e[0] < 2015 || e[0] - s[0] < Math.max(4, (2024 - y0) / 2)) return null;
  const f = scl(m); return { m, s, e, o: o.filter(p => p[0] >= s[0]), d: clip(f(e[1]) - f(s[1])) }; }
function peerChange(m, c, s, e) { const f = scl(m), v = C.filter(x => x !== c).map(x => { const o = obs(m, x), a = nearestObs(o, s, 2), b = nearestObs(o, e, 2); return a && b && b[0] > a[0] ? clip(f(b[1]) - f(a[1])) : null; }).filter(x => x != null); return v.length >= 10 ? med(v) : null; }
// Average change since the start for one country, year by year, with up always meaning better
function path(c, ms, y0, yrs) { const per = {};
  for (const m of ms) { const x = change(m, c, y0); if (!x) continue; const f = scl(m), b = f(x.s[1]);
    (per[m.domain] ??= []).push(yrs.map(y => { const i = x.o.findIndex(p => p[0] >= y), q = x.o[i], p = x.o[i - 1]; const v = i < 0 ? x.e[1] : i === 0 || q[0] === y ? q[1] : p[1] + (q[1] - p[1]) * (y - p[0]) / (q[0] - p[0]); return m.dir * clip(f(v) - b); })); }
  const n = Object.values(per).flat().length, d = Object.values(per).filter(l => l.length >= 2 || Object.keys(per).length === 1); if (n < 3 || !d.length) return null; const p = yrs.map((_, i) => mean(d.map(l => mean(l.map(v => v[i]))))); return p.map(v => v - p[0]); }
function spark(x, color) { const W = 90, H = 26, v = x.o.map(p => p[1]), lo = Math.min(...v), hi = Math.max(...v), X = y => 4 + (y - x.s[0]) / (x.e[0] - x.s[0]) * (W - 8), Y = q => hi === lo ? H / 2 : H - 4 - (q - lo) / (hi - lo) * (H - 8);
  return h("svg", { viewBox: `0 0 ${W} ${H}`, class: "spark", "aria-hidden": "true" }, h("polyline", { points: x.o.map(p => `${X(p[0])},${Y(p[1])}`).join(" "), fill: "none", stroke: "var(--ink2)", "stroke-width": 1.5, "stroke-linejoin": "round" }), h("circle", { cx: X(x.e[0]), cy: Y(x.e[1]), r: 3.5, fill: color })); }
function vTrend() {
  const c = S.c, y0 = +S.since, kind = S.kind, inKind = m => !kind || (kind === "good" ? m.dir > 0 : m.dir < 0), pool = GM().filter(m => S.dom === "All areas" || m.domain === S.dom);
  const all = pool.map(m => change(m, c, y0)).filter(Boolean).map(x => { const p = peerChange(x.m, c, x.s[0], x.e[0]), k = x.m.dir || 1; return { ...x, good: x.d * x.m.dir, vs: p == null ? null : (x.d - p) * k }; });
  const J = all.filter(x => x.m.dir && inKind(x.m)), up = J.filter(x => x.good >= SMALL).sort((a, b) => b.good - a.good), down = J.filter(x => x.good <= -SMALL).sort((a, b) => a.good - b.good), flat = J.filter(x => Math.abs(x.good) < SMALL), neutral = all.filter(x => !x.m.dir).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  const missing = pool.filter(m => m.dir && inKind(m)).length - J.length, arrow = m => m.dir > 0 ? " ↑" : m.dir < 0 ? " ↓" : "";
  const versus = (x, n) => x.vs == null ? "–" : Math.abs(x.vs) < SMALL ? "Similar" : n ? (x.vs > 0 ? "More upward" : "More downward") : x.vs > 0 ? "Better" : "Worse";
  const rows = (l, color, n) => table(["Measure", "Path", "Then → now", "Change vs. peers"], l.map(x => [go(x.m.label + arrow(x.m), { view: "measures", m: x.m.id, nh: "" }), spark(x, color), h("span", {}, `${fmt(x.m, x.s[1])} → ${fmt(x.m, x.e[1])}`, h("div", { class: "small" }, `${x.s[0]}–${x.e[0]}`)), versus(x, n)]), 2);
  const list = (title, l, color, empty, n) => h("div", { class: "card" }, h("h3", {}, `${title} (${l.length})`), l.length ? rows(l.slice(0, 12), color, n) : h("p", {}, empty), l.length > 12 ? h("details", {}, h("summary", {}, `Show ${l.length - 12} more`), rows(l.slice(12), color, n)) : null);
  // overall line, this country against the others
  const JM = J.map(x => x.m), yrs = []; for (let y = y0; y <= 2024; y++) yrs.push(y);
  const lines = C.map(x => [x, path(x, JM, y0, yrs)]).filter(x => x[1]), mine = lines.find(x => x[0] === c)?.[1], others = lines.filter(x => x[0] !== c).map(x => x[1]);
  let chart = h("p", {}, "Not enough history for an overall line. Try a wider area or a later start year.");
  if (mine && others.length) { const avg = yrs.map((_, i) => mean(others.map(o => o[i]))), W = 620, H = 330, L = 46, R = 112, flatv = [...others.flat(), ...mine, 0], lo = Math.min(...flatv), hi = Math.max(...flatv), X = y => L + (y - y0) / (2024 - y0) * (W - L - R), Y = v => 22 + (hi - v) / (hi - lo || 1) * (H - 60), pts = v => v.map((q, i) => `${X(yrs[i])},${Y(q)}`).join(" ");
    let ya = Y(mine.at(-1)), yb = Y(avg.at(-1)); if (Math.abs(ya - yb) < 16) { const mid = (ya + yb) / 2, s = ya <= yb ? 1 : -1; ya = mid - 8 * s; yb = mid + 8 * s; }
    const place = 1 + others.filter(o => o.at(-1) > mine.at(-1)).length;
    chart = [h("p", { class: "small" }, `Average change across ${JM.length} measures, with up always meaning better. ${c} ranks ${place} of ${lines.length} for improvement since ${y0}. Countries that started low have more room to improve.`),
      h("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${c}: overall change since ${y0} is ${sgn(mine.at(-1))}, other countries average ${sgn(avg.at(-1))}. Rank ${place} of ${lines.length}.` }, h("text", { x: L, y: 12 }, "↑ Better"), h("text", { x: L, y: H - 24 }, "↓ Worse"), h("line", { x1: L, x2: W - R, y1: Y(0), y2: Y(0), stroke: "var(--axis)" }), h("text", { x: L - 6, y: Y(0) + 4, "text-anchor": "end" }, String(y0)),
        ticks(y0, 2024, 5).filter(t => t % 1 === 0).map(t => h("text", { x: X(t), y: H - 6, "text-anchor": "middle" }, String(t))), others.map(o => h("polyline", { points: pts(o), fill: "none", stroke: "var(--mute)", opacity: .3 })), h("polyline", { points: pts(avg), fill: "none", stroke: "var(--ink2)", "stroke-width": 2 }), h("polyline", { points: pts(mine), fill: "none", stroke: "var(--s1)", "stroke-width": 2.5, "stroke-linejoin": "round" }), h("circle", { cx: X(2024), cy: Y(mine.at(-1)), r: 4, fill: "var(--s1)" }),
        h("text", { x: W - R + 10, y: ya + 4, class: "on" }, c), h("text", { x: W - R + 10, y: yb + 4 }, "Peer average")), h("p", { class: "small" }, "Faint lines are the other countries. When a measure stops before 2024, its last figure is carried forward.")]; }
  // better to the right, worse to the left
  const areas = D.domains.map(d => [d, down.filter(x => x.m.domain === d).length, up.filter(x => x.m.domain === d).length, flat.filter(x => x.m.domain === d).length]).filter(x => x[1] + x[2] + x[3]), mx = Math.max(1, ...areas.flatMap(x => [x[1], x[2]])), mid = 330, u = 130 / mx;
  const bars = h("svg", { viewBox: `0 0 490 ${areas.length * 34 + 26}`, role: "group", "aria-label": "Measures getting better and worse in each area" }, h("text", { x: mid - 8, y: 12, "text-anchor": "end" }, "← Worse"), h("text", { x: mid + 8, y: 12 }, "Better →"), areas.map(([d, w, b, f], i) => { const y = i * 34 + 24; return h("g", { tip: `${d}\n${b} getting better\n${w} getting worse\n${f} little change` }, h("rect", { x: 0, y, width: 490, height: 32, fill: "transparent" }), h("text", { x: 176, y: y + 20, "text-anchor": "end", class: "on" }, d),
    w ? h("rect", { x: mid - 1 - w * u, y: y + 8, width: w * u, height: 16, rx: 3, fill: "var(--neg)" }) : null, b ? h("rect", { x: mid + 1, y: y + 8, width: b * u, height: 16, rx: 3, fill: "var(--s1)" }) : null, h("text", { x: mid - 7 - w * u, y: y + 20, "text-anchor": "end", class: "on" }, String(w)), h("text", { x: mid + 7 + b * u, y: y + 20, class: "on" }, String(b))); }), h("line", { x1: mid, x2: mid, y1: 20, y2: areas.length * 34 + 24, stroke: "var(--axis)" }));
  return [h("h2", {}, `${c}: ${up.length} getting better, ${down.length} getting worse`), h("p", { class: "sub" }, `Change since about ${y0} on ${kind ? `${kind} measures` : "good and bad measures"}. Another ${flat.length} barely moved.`),
    h("div", { class: "controls" }, pick("Country", "c", countryOpts), pick("Since", "since", ["1995", "2000", "2010", "2015"].map(y => [y, y])), pick("Area", "dom", ["All areas", ...D.domains].map(d => [d, d])), pick("Type of measure", "kind", [["", "Good and bad"], ["good", "Good only (more is better)"], ["bad", "Bad only (more is worse)"]]), h("button", { onclick: openEditor }, changed() ? `Good, bad or neutral (${changed()} changed)` : "Change good, bad or neutral")),
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, "Overall direction"), chart), h("div", { class: "card" }, h("h3", {}, "By area"), h("p", { class: "small" }, "Number of measures moving each way."), areas.length ? bars : h("p", {}, "No measures to show."))),
    h("p", { class: "small" }, "↑ good: more is better. ↓ bad: more is worse, so a fall is an improvement. Biggest changes first. “Change vs. peers” compares how far things moved, not who is ahead."),
    h("div", { class: "grid" }, list("Getting better", up, "var(--s1)", "Nothing has clearly improved."), list("Getting worse", down, "var(--neg)", "Nothing has clearly got worse.")),
    h("div", { class: "grid" }, h("div", { class: "card" }, h("h3", {}, `Little change (${flat.length})`), flat.length ? h("details", {}, h("summary", {}, "Show measures"), rows(flat, "var(--ink2)")) : null), kind ? null : list("Neutral: just rising or falling", neutral, "var(--ink2)", "No neutral measures here.", true)),
    h("p", { class: "small" }, `This compares two points in time, so one unusual year can sway a result; check the path. Several health figures end in 2021, during the pandemic, which makes them look worse. “Little change” means less than a fifth of the typical spread between countries.${missing ? ` ${missing} measures are left out because they lack enough history for ${c}.` : ""}`)]; }

/* ---------- good / bad editor ---------- */
function openEditor() {
  const list = h("div", { class: "edit" }), count = h("span", { class: "small", role: "status" }), find = h("input", { type: "search", placeholder: "Find a measure", "aria-label": "Find a measure" });
  const tally = () => count.textContent = changed() ? `${changed()} changed from the defaults` : "Using the defaults";
  const fill = () => { const q = find.value.trim().toLowerCase(); list.replaceChildren(...AREAS.map(d => [d, EDIT.filter(m => m.domain === d && m.label.toLowerCase().includes(q))]).filter(x => x[1].length).map(([d, l]) => h("section", {}, h("h3", {}, d), l.map(m => { const tag = h("span", { class: "small" }), mark = () => tag.textContent = (m.dir !== m.dir0 ? " changed" : "") + (m.flags.includes("dup") ? " (overlaps another measure, so not counted in Trends)" : ""); mark();
      return h("fieldset", {}, h("legend", {}, m.label, tag), [[1, "Good"], [0, "Neutral"], [-1, "Bad"]].map(([v, t]) => h("label", {}, h("input", { type: "radio", name: "gb-" + m.id, checked: m.dir === v, onchange: () => { choose(m.id, v); mark(); tally(); } }), h("span", {}, t)))); })))); if (!list.children.length) list.append(h("p", {}, "No measure matches.")); };
  const box = h("dialog", { "aria-labelledby": "gb-title", onclose: () => box.remove() }, h("h2", { id: "gb-title" }, "What counts as good or bad?"), h("p", { class: "small" }, "Good: more is better. Bad: more is worse. Neutral: neither. Your choices apply to every page and are saved in this browser only."),
    h("div", { class: "controls" }, find, h("button", { onclick: () => { MINE = {}; saveMine(); fill(); tally(); } }, "Reset to defaults"), h("button", { onclick: () => box.close() }, "Done"), count), list);
  find.addEventListener("input", fill); fill(); tally(); document.body.append(box); box.showModal(); }

/* ---------- Compare ---------- */
function vCompare() {
  const cs = [...new Set([S.a, S.b, S.d].filter(Boolean))], ix = cs.map(c => C.indexOf(c)), ms = OK.filter(m => (S.dom === "All areas" || m.domain === S.dom) && !m.flags.includes("dup") && ix.every(i => m.z[i] != null));
  const gap = m => { const z = ix.map(i => m.z[i]); return Math.max(...z) - Math.min(...z); }, s = [...ms].sort((a, b) => gap(b) - gap(a)), n = S.dom === "All areas" ? 14 : 12, diff = s.slice(0, n), same = s.slice(n).reverse().slice(0, 8);
  const strip = list => { const W = 1100, L = 330, R = 300, w = W - L - R, X = z => L + (z + 2.5) / 5 * w; return h("div", { class: "scroll" }, h("svg", { viewBox: `0 0 ${W} ${list.length * 34 + 26}`, style: "min-width:760px", role: "group", "aria-label": "Positions of the chosen countries on each measure" },
    h("text", { x: X(-2.5), y: 12 }, "Low"), h("text", { x: X(0), y: 12, "text-anchor": "middle" }, "Peer average"), h("text", { x: X(2.5), y: 12, "text-anchor": "end" }, "High"),
    list.map((m, j) => { const y = j * 34 + 38; return h("g", { tip: m.label + "\n" + cs.map(c => `${fmt(m, val(m, c))}  ${c}`).join("\n") }, h("rect", { x: 0, y: y - 16, width: W, height: 32, fill: "transparent" }), h("text", { x: L - 14, y: y + 4, "text-anchor": "end", class: "on" }, m.label + (m.dir ? (m.dir > 0 ? " ↑" : " ↓") : "")), h("line", { x1: L, x2: L + w, y1: y, y2: y, stroke: "var(--grid)" }),
      m.z.map(z => z == null ? null : h("circle", { cx: X(z), cy: y, r: 2.5, fill: "var(--mute)", opacity: .6 })), cs.map((c, q) => h("path", { d: SH[q](X(m.z[ix[q]]), y, 6), fill: COL[q], stroke: "var(--surface)", "stroke-width": 2 })), h("text", { x: L + w + 16, y: y + 4, class: "on" }, cs.map(c => fmt(m, val(m, c))).join("  ·  "))); }))); };
  const wins = (a, b) => { let w = [0, 0]; for (const m of ms) if (m.dir) { const d = m.dir * (val(m, a) - val(m, b)); if (Math.abs(m.z[C.indexOf(a)] - m.z[C.indexOf(b)]) >= .5) w[d > 0 ? 0 : 1]++; } return w; }, w = cs.length > 1 ? wins(cs[0], cs[1]) : null;
  const legend = h("div", {}, cs.map((c, i) => h("span", { class: "key" }, mark(i), c)), h("span", { class: "small" }, "Small grey dots are the other countries. ↑ higher is better, ↓ lower is better."));
  return [h("h2", {}, cs.join(" vs. ")), w ? h("p", { class: "sub" }, `Of the measures with a clear better direction, ${cs[0]} is clearly ahead on ${w[0]} and ${cs[1]} on ${w[1]}. The rest are close.`) : h("p", { class: "sub" }, "Choose two different countries."),
    h("div", { class: "controls" }, pick("First", "a", countryOpts), pick("Second", "b", countryOpts), pick("Third (optional)", "d", [["", "None"], ...countryOpts]), pick("Area", "dom", ["All areas", ...D.domains].map(d => [d, d]))),
    cs.length > 1 ? [h("div", { class: "card" }, h("h3", {}, "Where they differ most"), legend, strip(diff)), same.length ? h("div", { class: "card" }, h("h3", {}, "Where they are most alike"), legend.cloneNode(true), strip(same)) : null,
      h("div", { class: "card" }, h("h3", {}, "Similarity by area"), h("p", { class: "small" }, `Where ${cs[1]} ranks among the countries most like ${cs[0]}. 1 is its closest match.`), table(["Area", "Position"], D.domains.map(d => { const o = nearest(cs[0], d), p = o.findIndex(x => x[0] === cs[1]); return [d, p < 0 ? "no data" : `${p + 1} of ${o.length}`]; }))),
      h("div", { class: "card" }, h("details", {}, h("summary", {}, "Show every measure as a table"), table(["Measure", ...cs], ms.map(m => [m.label, ...cs.map(c => fmt(m, val(m, c)))]))))] : null]; }

/* ---------- Relationships ---------- */
function links(id, strict) { return OK.filter(m => m.id !== id).map(m => ({ m, r: corr(id, m.id) })).filter(x => x.r && !(strict && (x.r.fam || x.m.flags.includes("dup")))).map(x => ({ ...x, ch: checks(x.r, id, x.m.id) })).sort((a, b) => Math.abs(b.r.rho) - Math.abs(a.r.rho)); }
const strength = r => Math.abs(r) >= .7 ? "Strong" : Math.abs(r) >= .5 ? "Moderate" : Math.abs(r) >= .3 ? "Weak" : "Little or no";
function vRelate() {
  const a = M[S.x], b = M[S.y], r = corr(S.x, S.y), W = 720, H = 480, L = 62, B = 46, T = 12, R = 16;
  const P = C.map((c, i) => ({ c, t: c, vx: a.latest[i], vy: b.latest[i] })).filter(p => p.vx != null && p.vy != null && Math.min(a.year[C.indexOf(p.c)], b.year[C.indexOf(p.c)]) >= D.fresh);
  const ext = k => { const v = P.map(p => p[k]), lo = Math.min(...v), hi = Math.max(...v), g = (hi - lo) * .05 || 1; return [lo - g, hi + g]; }, [x0, x1] = ext("vx"), [y0, y1] = ext("vy");
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => H - B - (v - y0) / (y1 - y0) * (H - B - T);
  for (const p of P) { p.x = X(p.vx); p.y = Y(p.vy); p.pri = Math.hypot((p.x - W / 2) / W, (p.y - H / 2) / H); }
  const mx = mean(P.map(p => p.vx)), my = mean(P.map(p => p.vy)), sl = P.reduce((s, p) => s + (p.vx - mx) * (p.vy - my), 0) / P.reduce((s, p) => s + (p.vx - mx) ** 2, 0);
  const lx = Math.min(...P.map(p => p.vx)), hx = Math.max(...P.map(p => p.vx)), ch = r && checks(r, S.x, S.y), clamp = v => Math.max(T, Math.min(H - B, Y(v)));
  const A = OK.filter(m => m.domain === S.da), Bm = OK.filter(m => m.domain === S.db), cs = 26, hl = 250, ht = 190;
  const shade = v => v == null ? "transparent" : `color-mix(in oklab, ${v > 0 ? "var(--s1)" : "var(--neg)"} ${Math.round(Math.min(1, Math.abs(v) / .85) * 100)}%, var(--mid))`;
  const top = links(S.x, S.strict).slice(0, 14);
  return [h("h2", {}, r ? `${strength(r.rho)} link: ${lc(a.label)} and ${lc(b.label)}` : "Choose two different measures"), h("p", { class: "sub" }, "A link shows that two things go together across countries. It does not show that one causes the other."),
    h("div", { class: "controls" }, pick("Across", "x", mOpts(OK)), pick("Up", "y", mOpts(OK)), h("button", { onclick: () => set({ x: S.y, y: S.x }) }, "Swap")),
    h("div", { class: "grid wide" }, h("div", { class: "card" }, h("svg", { viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": `${a.label} against ${b.label}` },
      ticks(y0, y1).map(t => [h("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: "var(--grid)" }), h("text", { x: L - 8, y: Y(t) + 4, "text-anchor": "end" }, num(t))]), ticks(x0, x1, 6).map(t => h("text", { x: X(t), y: H - B + 18, "text-anchor": "middle" }, num(t))), h("line", { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: "var(--axis)" }),
      h("line", { x1: X(lx), x2: X(hx), y1: clamp(my + sl * (lx - mx)), y2: clamp(my + sl * (hx - mx)), stroke: "var(--ink2)", "stroke-width": 1.5, "stroke-dasharray": "6 4" }),
      P.map(p => h("g", { class: "hit", onclick: () => set({ view: "country", c: p.c }), tip: `${p.c}\n${fmt(a, p.vx)}  ${a.label} (${a.year[C.indexOf(p.c)]})\n${fmt(b, p.vy)}  ${b.label} (${b.year[C.indexOf(p.c)]})` }, h("circle", { cx: p.x, cy: p.y, r: 13, fill: "transparent" }), h("circle", { cx: p.x, cy: p.y, r: 5, fill: "var(--s1)", stroke: "var(--surface)", "stroke-width": 2 }))), placeLabels(P, W, H - B),
      h("text", { x: (L + W) / 2, y: H - 6, "text-anchor": "middle", class: "on" }, `${a.label}${a.unitLong ? ` (${a.unitLong})` : ""} →`)), h("p", { class: "small" }, `Up: ${b.label}${b.unitLong ? ` (${b.unitLong})` : ""}. Dashed line: straight-line trend.`),
      h("details", {}, h("summary", {}, "Show as table"), table(["Country", a.label, b.label], P.map(p => [p.c, fmt(a, p.vx), fmt(b, p.vy)])))),
    r ? h("div", { class: "card" }, h("h3", {}, "Does the link hold up?"), h("div", { class: "verdicts" },
      h("div", {}, h("strong", {}, `${sgn(r.rho)} across ${r.n} countries`), h("div", { class: "small" }, "Rank correlation: 0 is no link, 1 or −1 is a perfect one.")),
      h("div", {}, h("strong", {}, `${ch[0] ? "● Unlikely" : "○ Could easily"} to be chance`), h("div", { class: "small" }, `Adjusted for testing thousands of pairs (q ${r.q < .001 ? "< 0.001" : "= " + r.q.toFixed(3)}).`)),
      h("div", {}, h("strong", {}, ch[1] == null ? "– Wealth check does not apply" : `${ch[1] ? "● Holds" : "○ Fades"} at equal GDP per person`), h("div", { class: "small" }, r.partial == null ? "" : `${sgn(r.partial)} after removing the part explained by GDP per capita.`)),
      h("div", {}, h("strong", {}, ch[2] == null ? "– Not enough history to test over time" : `${ch[2] ? "● Also seen" : "○ Not seen"} within countries over time`), h("div", { class: "small" }, r.within == null ? "" : `${sgn(r.within)}: when one changed in a country since 1995, did the other? This is the hardest test, though still not proof of cause.`))),
      r.fam ? h("p", { class: "small" }, "These two are partly built from the same data, so a link is expected.") : null, [a, b].filter(m => m.note).map(m => h("p", { class: "small" }, `${m.label}: ${m.note}`))) : null),
    h("div", { class: "card" }, h("h3", {}, `Strongest links with ${lc(a.label)}`), h("div", { class: "controls" }, pick("Overlapping measures", "strict", [["1", "Hide"], ["", "Show"]])),
      table(["Measure", "Area", "Link", "Checks passed"], top.map(x => [go(x.m.label, { y: x.m.id }), x.m.domain, sgn(x.r.rho), dots(x.ch)]), 2), h("p", { class: "small" }, "Checks, in order: unlikely to be chance, holds at equal GDP, moves together over time.")),
    h("div", { class: "card" }, h("h3", {}, "Scan two areas at once"), h("div", { class: "controls" }, pick("Rows", "da", D.domains.map(d => [d, d])), pick("Columns", "db", D.domains.map(d => [d, d]))),
      h("p", { class: "small" }, "Blue: they rise together. Red: one rises as the other falls. Grey: no link. Select a cell to open it above."),
      h("div", { class: "scroll" }, h("svg", { viewBox: `0 0 ${hl + Bm.length * cs + 130} ${ht + A.length * cs}`, style: `width:${hl + Bm.length * cs + 130}px;max-width:none`, role: "group", "aria-label": "Correlation grid" },
        Bm.map((m, j) => h("text", { transform: `translate(${hl + j * cs + 16},${ht - 8}) rotate(-50)` }, m.label.length > 32 ? m.label.slice(0, 31) + "…" : m.label)),
        A.map((m, i) => [h("text", { x: hl - 8, y: ht + i * cs + 17, "text-anchor": "end", class: "on" }, m.label.length > 38 ? m.label.slice(0, 37) + "…" : m.label), Bm.map((q, j) => { const c = corr(m.id, q.id); return c ? h("rect", { class: "hit", x: hl + j * cs + 1, y: ht + i * cs + 1, width: cs - 2, height: cs - 2, rx: 3, fill: shade(c.rho), tip: `${sgn(c.rho)}\n${m.label}\n${q.label}`, onclick: () => { set({ x: m.id, y: q.id }); scrollTo(0, 0); } }) : null; })]))))]; }

/* ---------- Trade-offs ---------- */
function vTrade() {
  const L = M[S.lever], hi = S.side === "high", s = hi ? 1 : -1, all = links(S.lever, true).filter(x => x.m.dir && x.r.q < .05).map(x => ({ ...x, good: x.r.rho * x.m.dir * s > 0, p: passed(x.ch) })).sort((a, b) => b.p - a.p || Math.abs(b.r.rho) - Math.abs(a.r.rho));
  const v = C.map((c, i) => [c, L.latest[i], L.year[i]]).filter(x => x[1] != null && x[2] >= D.fresh).sort((a, b) => s * (b[1] - a[1])), t = Math.round(v.length / 3), G = v.slice(0, t).map(x => x[0]), O = v.slice(-t).map(x => x[0]);
  const avg = (m, g) => fmt(m, med(g.map(c => val(m, c)).filter(x => x != null))), word = hi ? "High" : "Low", other = hi ? "Low" : "High";
  const block = (title, good) => { const r = all.filter(x => x.good === good); return h("div", { class: "card" }, h("h3", {}, h("span", { class: good ? "good" : "bad" }, good ? "+ " : "− "), title), h("p", { class: "small" }, r.length ? `${r.length} measure${r.length > 1 ? "s" : ""}` + (r.length > 12 ? ", strongest evidence first (12 shown)" : "") : ""), r.length ? table(["Measure", `${word} third`, `${other} third`, "Checks"], r.slice(0, 12).map(x => [go(x.m.label, { view: "relate", x: S.lever, y: x.m.id }), avg(x.m, G), avg(x.m, O), dots(x.ch)])) : h("p", {}, "Nothing passes the chance test.")); };
  return [h("h2", {}, `What comes with ${hi ? "high" : "low"} ${lc(L.label)}?`), h("p", { class: "sub" }, "The good and bad outcomes that go with a national trait. These are patterns, not proven effects: a third factor, or the reverse direction, can produce the same picture. Three filled dots is the strongest evidence here."),
    h("div", { class: "controls" }, pick("Trait", "lever", mOpts(OK)), pick("Level", "side", [["high", "High"], ["low", "Low"]])),
    h("div", { class: "card" }, h("div", {}, h("strong", {}, `${word} third: `), G.map((c, i) => [i ? ", " : "", go(c, { view: "country", c })])), h("div", { class: "small" }, `Median ${avg(L, G)}, against ${avg(L, O)} for the ${other.toLowerCase()} third: ${O.join(", ")}.`), L.note ? h("p", { class: "small" }, L.note) : null),
    h("div", { class: "grid" }, block("Tends to come with better", true), block("Tends to come with worse", false)), h("p", { class: "small" }, "Dots, in order: unlikely to be chance, holds at equal GDP per person, moves together over time inside countries. A dash means it cannot be tested. Values are the median of each third.")]; }

/* ---------- Measures ---------- */
// o: {list, view, title, more}. view = where links to a country lead. Topics pass their own list; the default is the national one.
function vMeasures({ list = [...D.measures, ...T.measures.filter(m => D.domains.includes(m.domain))], country = c => ({ view: "country", c }), self = {}, extra = Object.entries(D.unavailable) } = {}) {
  const m = list.includes(M[S.m]) ? M[S.m] : list.find(x => x.id === DEF.m) || list[0], cs = [...new Set([lit(), S.vs, S.v3].filter(Boolean))], STAT = { ok: "Used everywhere", "size-driven total": "Shown only: depends on population size", category: "Shown only: a category", "no variation": "Shown only: nearly identical everywhere", "global series only": "Shown only: not published by country", outdated: `Shown only: data ends before ${D.fresh}`, "too few countries": "Shown only: too few countries", "not comparable": "Shown only: definitions differ by country" };
  const parts = [];
  if (m.latest) { const rows = C.map((c, i) => [c, m.latest[i], m.year[i]]).filter(r => r[1] != null);
    if (!rows.length) parts.push(h("div", { class: "card" }, h("p", {}, "OWID has no data on this measure for the countries covered here.")));
    else if (m.status === "category") parts.push(h("div", { class: "card" }, table(["Country", "Value", "Year"], rows.map(r => [r[0], m.id === "montreal" ? "Member" : fmt(m, r[1]), r[2]]), 2)));
    else { rows.sort((a, b) => (m.dir < 0 ? 1 : -1) * (a[1] - b[1])); const W = 540, L = 130, w = 300, mx = Math.max(0, ...rows.map(r => r[1])), mn = Math.min(0, ...rows.map(r => r[1])), X = v => L + (v - mn) / (mx - mn || 1) * w;
      parts.push(h("div", { class: "card" }, h("h3", {}, m.dir ? "Best to worst" : "High to low"), h("svg", { viewBox: `0 0 ${W} ${rows.length * 22}`, role: "group", "aria-label": m.label + " by country" }, rows.map(([c, v, y], i) => { const q = cs.indexOf(c); return h("g", { class: "hit", onclick: () => set(country(c)), tip: `${c}\n${fmt(m, v)} (${y})` }, h("rect", { x: 0, y: i * 22, width: W, height: 22, fill: "transparent" }), h("text", { x: L - 8, y: i * 22 + 15, "text-anchor": "end", class: "on" }, c),
        h("rect", { x: Math.min(X(0), X(v)), y: i * 22 + 4, width: Math.max(1, Math.abs(X(v) - X(0))), height: 14, rx: 3, fill: q >= 0 ? COL[q] : "var(--mute)" }), h("text", { x: Math.max(X(0), X(v)) + 6, y: i * 22 + 15 }, `${fmt(m, v)}${y < 2020 ? ` (${y})` : ""}`)); })))); } }
  const ser = m.world ? [["World", m.world[0], m.world[1], 0]] : m.series ? cs.map((c, q) => [c, m.years, m.series[C.indexOf(c)], q]).filter(x => x[2]) : [];
  if (ser.length || m.series?.some(Boolean)) { const W = 560, H = 380, L = 56, R = 104, all = (m.world ? [m.world[1]] : m.series.filter(Boolean)).flat().filter(v => v != null), ys = m.world ? m.world[0] : m.years;
    let lo = Math.min(...all), hi = Math.max(...all); if (hi === lo) hi = lo + 1; const y0 = ys[0], y1 = Math.max(ys.at(-1), y0 + 1), X = y => L + (y - y0) / (y1 - y0) * (W - L - R), Y = v => 10 + (hi - v) / (hi - lo) * (H - 44);
    const line = (vals, p) => { const pt = vals.map((v, i) => v == null ? null : `${X(ys[i])},${Y(v)}`).filter(Boolean); return pt.length > 1 ? h("polyline", { points: pt.join(" "), fill: "none", "stroke-linejoin": "round", ...p }) : null; };
    const ends = ser.map(([n, y, v, q]) => { const i = v.findLastIndex(x => x != null); return { n, q, x: X(y[i]), y: Y(v[i]), ly: Y(v[i]) }; }).sort((a, b) => a.y - b.y); ends.forEach((e, i) => { if (i) e.ly = Math.max(e.ly, ends[i - 1].ly + 15); });
    const hair = h("line", { y1: 10, y2: H - 34, stroke: "var(--axis)", visibility: "hidden" }), svg = h("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": m.label + " over time" }, ticks(lo, hi).map(t => [h("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: "var(--grid)" }), h("text", { x: L - 8, y: Y(t) + 4, "text-anchor": "end" }, num(t))]), ticks(y0, y1, 5).filter(t => t % 1 === 0).map(t => h("text", { x: X(t), y: H - 14, "text-anchor": "middle" }, String(t))),
      m.world ? null : m.series.map(v => v && line(v, { stroke: "var(--mute)", "stroke-width": 1, opacity: .35 })), hair, ser.map(([, , v, q]) => line(v, { stroke: COL[q], "stroke-width": 2 })), ends.map(e => [h("circle", { cx: e.x, cy: e.y, r: 4, fill: COL[e.q], stroke: "var(--surface)", "stroke-width": 2 }), h("line", { x1: e.x + 6, y1: e.y, x2: W - R + 10, y2: e.ly, stroke: "var(--axis)" }), h("text", { x: W - R + 13, y: e.ly + 4, class: "on" }, e.n)]));
    if (ser.length) svg.addEventListener("pointermove", ev => { const b = svg.getBoundingClientRect(), yr = y0 + ((ev.clientX - b.left) * W / b.width - L) / (W - L - R) * (y1 - y0), i = ys.reduce((p, y, j) => Math.abs(y - yr) < Math.abs(ys[p] - yr) ? j : p, 0); hair.setAttribute("x1", X(ys[i])); hair.setAttribute("x2", X(ys[i])); hair.setAttribute("visibility", "visible");
      tip.textContent = ys[i] + "\n" + ser.map(x => `${fmt(m, x[2][i])}  ${x[0]}`).join("\n"); tip.hidden = false; tip.style.left = Math.min(ev.clientX + 14, innerWidth - 220) + "px"; tip.style.top = ev.clientY + 16 + "px"; }); svg.addEventListener("pointerleave", () => { tip.hidden = true; hair.setAttribute("visibility", "hidden"); });
    parts.push(h("div", { class: "card" }, h("h3", {}, "Over time"), h("div", {}, ser.map(x => h("span", { class: "key" }, mark(x[3]), x[0]))), svg, m.world ? null : h("p", { class: "small" }, cs.length ? "Faint lines are the other countries." : "Each faint line is a country. Highlight one above to see its name and figures."))); }
  return [h("h2", {}, m.label), h("p", { class: "sub" }, m.desc || m.unitLong), m.note ? h("p", {}, m.note) : null, h("p", { class: "small" }, [m.unitLong && `Unit: ${m.unitLong}. `, `Source: ${m.source}. `, h("a", { href: m.url, target: "_blank", rel: "noopener", style: "color:inherit" }, m.url.includes("ourworldindata") ? "Open on Our World in Data" : "Open the source")]),
    h("div", { class: "controls" }, pick("Measure", "m", mOpts(list), { value: m.id }), pickLit("Highlight"), pick("And (optional)", "vs", noneOr), pick("And (optional)", "v3", noneOr)), h("div", { class: "grid" }, parts),
    h("div", { class: "card" }, h("details", {}, h("summary", {}, "All measures, coverage and how each is used"), table(["Measure", "Area", "Kind", "Better when", "Countries", "Typical year", "Use"], [...list.map(x => { const y = (x.year || []).filter(Boolean).sort(); return [go(x.label, { ...self, m: x.id }), x.domain, cap(x.role || T.roles[x.id] || "context"), x.dir > 0 ? "higher" : x.dir < 0 ? "lower" : "no clear direction", String(x.n), y.length ? String(y[y.length >> 1]) : "–", STAT[x.status]]; }), ...extra.map(([a, b]) => [a, "–", "–", "–", "0", "–", "Not available: " + b])], 9)))]; }

/* ---------- routing ---------- */
const V = { ranking: vRanking, scores: vScores, groups: vGroups, country: vCountry, trend: vTrend, compare: vCompare, relate: vRelate, trade: vTrade, measures: vMeasures, afford: vAfford, labor: vLabor };
function render() {
  S = { ...DEF, ...Object.fromEntries(new URLSearchParams(location.hash.slice(1))) }; tip.hidden = true; rkClose();
  if (!V[S.view]) S.view = "ranking"; if (S.sh !== "score") S.sh = ""; if (S.md !== "chg") S.md = ""; for (const k of ["c", "a", "b"]) if (!C.includes(S[k])) S[k] = DEF[k]; for (const k of ["d", "vs", "v3"]) if (S[k] && !C.includes(S[k])) S[k] = ""; if (S.nh !== "1") S.nh = "";
  for (const k of ["x", "y", "lever"]) if (IDX[S[k]] == null) S[k] = DEF[k]; if (!M[S.m]) S.m = DEF.m; if (!D.clusters[S.area]) S.area = DEF.area; if (!GT[S.gt]) S.gt = "map"; if (!["1995", "2000", "2010", "2015"].includes(S.since)) S.since = DEF.since; if (!["", "good", "bad"].includes(S.kind)) S.kind = ""; if (S.dom !== "All areas" && !D.domains.includes(S.dom)) S.dom = DEF.dom; if (S.k && !/^[3-6]$/.test(S.k)) S.k = "";
  if (!TOPIC[S.view]?.tabs[S.at]) S.at = "types"; if (S.pol !== "none" && !T.history[S.pol]) S.pol = DEF.pol; if (!T.historyOutcomes.includes(S.out)) S.out = DEF.out; if (S.eq !== "1") S.eq = ""; if (!FAMILY[S.fam]) S.fam = "couple"; if (S.ten !== "own") S.ten = "rent"; if (S.sort !== "pct") S.sort = ""; if (!["2000", "2010", "2015", "2020"].includes(S.ty)) S.ty = "2010"; if (S.rel !== "pay") S.rel = ""; if (S.as !== "chg") S.as = ""; if (S.stat !== "mean") S.stat = ""; if (!/^[3-6]$/.test(S.ak)) S.ak = "";
  const link = (k, t, on) => { const p = new URLSearchParams(); for (const q in S) if (q !== "view" && S[q] !== DEF[q] && !(k !== S.view && (TOPIC[k] || TOPIC[S.view]) && ["at", "ak", "tr", "who", "m", "oc", "so", "sd"].includes(q))) p.set(q, S[q]); p.set("view", k); return h("a", { href: "#" + p, "aria-current": on ? "page" : null }, t); }, nat = !!VIEWS[S.view], sub = document.getElementById("subnav");
  document.getElementById("nav").replaceChildren(...Object.entries(TOP).map(([k, t]) => link(k === "national" ? (nat ? S.view : "ranking") : k, t, k === "national" ? nat : k === S.view)));
  sub.hidden = !nat; sub.replaceChildren(...(nat ? Object.entries(VIEWS).map(([k, t]) => link(k, t, k === S.view)) : []));
  main.replaceChildren(...V[S.view]().flat(9).filter(Boolean)); }
document.getElementById("foot").textContent = `Data: Our World in Data, the OECD and their original sources, last updated ${D.built}. ${C.length} high-income countries. Each figure is the latest available, so years differ between measures. `;
document.getElementById("foot").append(h("button", { class: "link", onclick: openEditor }, "Change what counts as good or bad"));
addEventListener("hashchange", render); render();
