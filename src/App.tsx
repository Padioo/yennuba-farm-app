import { useState, useEffect, useMemo, useRef, createContext, useContext } from "react";
import * as L from "lucide-react";

/* =====================================================================
   Yennuba Farms: potato farm manager (v2)
   Manager view: log work, harvests, deliveries, costs. Everything is editable.
   Shareholder view: same numbers, read only.
   ===================================================================== */

const KEY = "yennuba-potato-app-v2";

/* ---------- utilities ---------- */
const Ic = ({ n, s = 20, ...p }) => {
  const C = L[n] || L.Circle;
  return <C size={s} strokeWidth={2} aria-hidden="true" {...p} />;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const today = () => iso(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diff = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);
const fmtDate = (s) => parse(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const fmtLong = (s) => parse(s).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const relDay = (s) => {
  const n = diff(today(), s);
  if (n === 0) return "Today";
  if (n === 1) return "Yesterday";
  if (n > 1 && n < 7) return `${n} days ago`;
  return fmtDate(s);
};
const num2 = (n) => (Math.round(n * 100) / 100).toLocaleString("en-US");
const tn = (n) => `${(Math.round(n * 10) / 10).toLocaleString("en-US")} t`;
const sumBy = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
const kfmt = (n) => (Math.abs(n) >= 1000 ? `${Math.round(n / 100) / 10}k` : `${Math.round(n)}`);
const HA_PER_ACRE = 0.404686;

/* ---------- crop model ---------- */
const STAGES = [
  { k: "emerge", name: "Emergence", to: 0.14, c: "#9C7E5C", tip: "Sprouts are pushing through the soil. Keep the soil moist but not wet, and watch for cutworm and late frost." },
  { k: "leaf", name: "Leaf growth", to: 0.32, c: "#7DB45E", tip: "Weed early and build up the ridges. Start your blight spray rhythm." },
  { k: "set", name: "Tuber set", to: 0.45, c: "#3E9A62", tip: "Tubers are forming. Water evenly, because swings in moisture cause cracking and scab." },
  { k: "bulk", name: "Bulking", to: 0.78, c: "#E0AF3A", tip: "This is where yield is made. Keep irrigating steadily and keep up the blight sprays." },
  { k: "mature", name: "Maturing", to: 1, c: "#C27F3B", tip: "Stop nitrogen and plan haulm kill so the skins can set before harvest." },
];
function cycle(f, t) {
  if (f.harvested) return { state: "harvested", label: "Harvested", color: "#8E958B", pct: 1, dap: f.planted ? diff(t, f.planted) : 0 };
  if (!f.planted || f.planted > t) return { state: "planned", label: "Planned", color: "#8E958B", pct: 0, dap: 0, startsIn: f.planted ? diff(f.planted, t) : null };
  const dap = diff(t, f.planted);
  const pct = dap / f.cycle;
  const harvestOn = addDays(f.planted, f.cycle);
  if (pct >= 1) return { state: "ready", label: "Ready to harvest", color: "#8B5E34", pct, dap, over: dap - f.cycle, harvestOn, left: 0, idx: 4 };
  const idx = STAGES.findIndex((x) => pct < x.to);
  return { state: "growing", label: STAGES[idx].name, color: STAGES[idx].c, pct, dap, idx, harvestOn, left: f.cycle - dap };
}

/* ---------- customisable defaults ---------- */
const DEFAULT_CATS = [
  { id: "seed", name: "Seed and planting", budget: 25000 },
  { id: "fert", name: "Fertiliser", budget: 12000 },
  { id: "prot", name: "Crop protection", budget: 9000 },
  { id: "lab", name: "Labour", budget: 10000 },
  { id: "irr", name: "Irrigation", budget: 4000 },
  { id: "mach", name: "Machinery and fuel", budget: 4500 },
  { id: "trans", name: "Transport", budget: 3500 },
  { id: "other", name: "Other", budget: 2000 },
];
const DEFAULT_TYPES = [
  { id: "t_land", name: "Land prep", ic: "Tractor", cat: "mach", role: "", ph: "What was done, e.g. ploughed and ridged" },
  { id: "t_plant", name: "Planting", ic: "Sprout", cat: "seed", role: "", ph: "Seed lot, seed size and spacing" },
  { id: "t_fert", name: "Fertiliser", ic: "Leaf", cat: "fert", role: "", ph: "Product and rate, e.g. NPK 600 kg per hectare" },
  { id: "t_blight", name: "Blight spray", ic: "SprayCan", cat: "prot", role: "spray", ph: "Product, rate and weather" },
  { id: "t_spray", name: "Other spray", ic: "Bug", cat: "prot", role: "", ph: "Weeds or insects. Product and rate" },
  { id: "t_irr", name: "Irrigation", ic: "Droplets", cat: "irr", role: "", ph: "Hours or mm applied" },
  { id: "t_hill", name: "Hilling", ic: "Shovel", cat: "lab", role: "hill", ph: "Ridge height and crew" },
  { id: "t_weed", name: "Weeding", ic: "Scissors", cat: "lab", role: "", ph: "Hand or chemical, and crew size" },
  { id: "t_haulm", name: "Haulm kill", ic: "Flame", cat: "lab", role: "haulm", ph: "Method used and planned harvest date" },
  { id: "t_harv", name: "Harvest work", ic: "Package", cat: "lab", role: "", ph: "Crew, area dug and grading notes" },
  { id: "t_scout", name: "Scouting", ic: "Eye", cat: "other", role: "", ph: "What did you see in the field?" },
  { id: "t_exp", name: "Expense", ic: "Banknote", cat: "other", role: "", ph: "What was bought or paid for" },
];
const DEFAULT_GRADES = [
  { k: "large", name: "Large", sub: "55 mm and above" },
  { k: "medium", name: "Medium", sub: "40 to 55 mm" },
  { k: "small", name: "Small", sub: "under 40 mm" },
  { k: "reject", name: "Rejects", sub: "green, damaged or diseased" },
];
const GCOL = { large: "#1E5B45", medium: "#E0AF3A", small: "#C27F3B", reject: "#B4AEA3" };
const GKEYS = ["large", "medium", "small", "reject"];
const SKEYS = ["large", "medium", "small"];
const CAT_PAL = ["#1E5B45", "#E0AF3A", "#3E7CA6", "#C27F3B", "#7DB45E", "#8B5E34", "#7A6FB0", "#C2574A", "#2F9E9E", "#A39E92"];
const ICONS = ["Tractor", "Sprout", "Leaf", "SprayCan", "Bug", "Droplets", "Shovel", "Scissors", "Flame", "Package", "Eye", "Banknote", "Wrench", "Truck", "Users", "Sun", "CloudRain", "Hammer", "Tag", "Star"];
const ROLES = [["", "Nothing special"], ["spray", "Blight spray (drives spray reminders)"], ["hill", "Hilling (drives hilling reminder)"], ["haulm", "Haulm kill (drives harvest planning)"]];
const CURRENCIES = [["$", "US dollar ($)"], ["₦", "Nigerian naira (₦)"], ["GH₵ ", "Ghana cedi (GH₵)"], ["KSh ", "Kenyan shilling (KSh)"], ["R ", "South African rand (R)"], ["€", "Euro (€)"], ["£", "British pound (£)"]];
const VARIETIES = ["Markies", "Panamera", "Santana", "Spunta", "Désirée", "Bellarosa", "Nicola", "Russet Burbank", "Granola"];
const BASE_META = { farm: "Yennuba Farms", cur: "$", unit: "acre", terms: 14, sprayDays: 10, yieldTarget: 12, fallbackPrice: 300, demo: false };

const baseConfig = () => ({ cats: DEFAULT_CATS.map((c) => ({ ...c })), types: DEFAULT_TYPES.map((t) => ({ ...t })), grades: DEFAULT_GRADES.map((g) => ({ ...g })) });
const emptyState = (st) => ({ ...st, meta: { ...st.meta, demo: false }, fields: [], acts: [], harvests: [], deliveries: [], capital: [] });

function seed() {
  const t = today();
  const ago = (n) => addDays(t, -n);
  const cfg = baseConfig();
  const fields = [
    { id: "f1", name: "North 1", area: 10, variety: "Markies", cycle: 100, planted: ago(62), lot: "NL-2291", harvested: false },
    { id: "f2", name: "North 2", area: 7.5, variety: "Markies", cycle: 100, planted: ago(55), lot: "NL-2291", harvested: false },
    { id: "f3", name: "River Block", area: 12.5, variety: "Santana", cycle: 110, planted: ago(38), lot: "NL-2304", harvested: false },
    { id: "f4", name: "East Strip", area: 6, variety: "Panamera", cycle: 95, planted: ago(12), lot: "NL-2318", harvested: false },
    { id: "f5", name: "Old Plot", area: 5, variety: "Spunta", cycle: 90, planted: ago(108), lot: "NL-2102", harvested: true },
  ];
  const acts = [];
  const add = (f, dap, type, cost, workers, note) => {
    const date = addDays(f.planted, dap);
    if (date > t) return;
    acts.push({ id: uid(), date, fieldId: f.id, type, cat: cfg.types.find((x) => x.id === type).cat, cost: Math.round(cost), workers, note, photo: null });
  };
  const sprays = { f1: [21, 31, 41, 51, 61], f2: [21, 31, 41, 47], f3: [21], f4: [], f5: [21, 31, 41, 51, 61, 71] };
  fields.forEach((f) => {
    add(f, -7, "t_land", 45 * f.area, 2, "Ploughed and ridged");
    add(f, 0, "t_plant", 580 * f.area, 8, `Seed lot ${f.lot}`);
    add(f, 3, "t_fert", 259 * f.area, 3, "NPK basal");
    add(f, 20, "t_weed", 34 * f.area, 6, "First weeding by hand");
    add(f, 27, "t_hill", 28 * f.area, 5, "Ridges rebuilt");
    add(f, 30, "t_fert", 73 * f.area, 3, "Top dress, nitrogen");
    sprays[f.id].forEach((d) => add(f, d, "t_blight", 24 * f.area, 2, "Mancozeb, alternated with a systemic product"));
    for (let d = 10; d <= 85; d += 9) add(f, d, "t_irr", 15 * f.area, 1, "Pivot, about 18 mm");
  });
  const old = fields[4];
  add(old, 80, "t_haulm", 18 * old.area, 3, "Chemical desiccant");
  add(old, 94, "t_harv", 38 * old.area, 14, "Dug and graded over two days");
  const extra = (date, fieldId, type, cat, cost, note) => acts.push({ id: uid(), date, fieldId, type, cat, cost, workers: 0, note, photo: null });
  extra(ago(6), "f3", "t_scout", "other", 0, "Early blight spots on lower leaves. Sprayed rows look clean.");
  extra(ago(3), "f4", "t_scout", "other", 0, "Even emergence, about 95 percent stand.");
  extra(ago(2), "f1", "t_scout", "other", 0, "Test dig: tubers around 45 mm under the ridge. Looking good.");
  extra(ago(14), null, "t_exp", "trans", 600, "Haulage to Buyer A depot");
  extra(ago(10), null, "t_exp", "trans", 480, "Haulage to Buyer B");
  extra(ago(33), null, "t_exp", "mach", 520, "Fuel for pumps and tractor");
  extra(ago(30), null, "t_exp", "other", 350, "Pump repair");
  return {
    meta: { ...BASE_META, demo: true }, ...cfg, fields, acts,
    harvests: [{ id: "h1", date: ago(14), fieldId: "f5", grades: { large: 38, medium: 17, small: 5, reject: 4 }, note: "Good size profile. Some green tubers on the headland." }],
    deliveries: [
      { id: "d1", date: ago(12), buyer: "Buyer A", fieldId: "f5", lines: [{ g: "large", t: 20, price: 320 }, { g: "medium", t: 6, price: 280 }], rejected: 0, terms: 14, paid: ago(2), note: "" },
      { id: "d2", date: ago(10), buyer: "Buyer B", fieldId: "f5", lines: [{ g: "large", t: 15, price: 320 }, { g: "medium", t: 11, price: 280 }, { g: "small", t: 5, price: 180 }], rejected: 0.6, terms: 7, paid: null, note: "0.6 t rejected at the gate for greening" },
      { id: "d3", date: ago(6), buyer: "Buyer A", fieldId: "f5", lines: [{ g: "large", t: 1, price: 320 }], rejected: 0, terms: 14, paid: null, note: "" },
    ],
    capital: [
      { id: "c1", date: ago(125), amount: 60000, note: "Founding shareholders" },
      { id: "c2", date: ago(70), amount: 25000, note: "Second contribution" },
    ],
  };
}

/* ---------- derived numbers ---------- */
const dVal = (x) => sumBy(x.lines, (l) => (+l.t || 0) * (+l.price || 0));
const dTons = (x) => sumBy(x.lines, (l) => +l.t || 0);
const dDue = (x) => addDays(x.date, +x.terms || 0);
const typeOfIn = (s, id) => s.types.find((x) => x.id === id) || { id, name: "Other work", ic: "ClipboardList", cat: "", role: "", ph: "" };
const roleOf = (s, a) => typeOfIn(s, a.type).role;

function derive(s) {
  const t = today();
  const cost = sumBy(s.acts, (a) => +a.cost);
  const capital = sumBy(s.capital, (c) => +c.amount);
  const paid = sumBy(s.deliveries.filter((x) => x.paid), dVal);
  const unpaid = s.deliveries.filter((x) => !x.paid);
  const owed = sumBy(unpaid, dVal);
  const overdueList = unpaid.filter((x) => dDue(x) < t);
  const revenue = sumBy(s.deliveries, dVal);
  const deliveredT = sumBy(s.deliveries, dTons);
  const rejectedGate = sumBy(s.deliveries, (x) => +x.rejected);
  const byCat = {};
  s.cats.forEach((c) => { byCat[c.id] = 0; });
  let uncat = 0;
  const costByField = {};
  s.acts.forEach((a) => {
    if (a.cat in byCat) byCat[a.cat] += +a.cost || 0; else uncat += +a.cost || 0;
    if (a.fieldId) costByField[a.fieldId] = (costByField[a.fieldId] || 0) + (+a.cost || 0);
  });
  const gross = sumBy(s.harvests, (h) => sumBy(GKEYS, (k) => +h.grades[k]));
  const marketable = sumBy(s.harvests, (h) => sumBy(SKEYS, (k) => +h.grades[k]));
  const hvFields = [...new Set(s.harvests.map((h) => h.fieldId))].map((id) => s.fields.find((f) => f.id === id)).filter(Boolean);
  return {
    cost, capital, paid, owed, overdueList, revenue, deliveredT, rejectedGate, byCat, uncat, costByField,
    cash: capital + paid - cost, gross, marketable, hvArea: sumBy(hvFields, (f) => f.area), hvCost: sumBy(hvFields, (f) => costByField[f.id]),
    inStore: marketable - deliveredT - rejectedGate,
    avgPrice: deliveredT > 0 ? revenue / deliveredT : 0,
    totalBudget: sumBy(s.cats, (c) => +c.budget),
  };
}

function attention(s, d, t, fmt) {
  const out = [];
  const gap = +s.meta.sprayDays || 10;
  const byRole = (r) => s.types.find((x) => x.role === r);
  s.fields.forEach((f) => {
    const c = cycle(f, t);
    const mine = s.acts.filter((a) => a.fieldId === f.id);
    const last = (role) => mine.filter((a) => roleOf(s, a) === role).map((a) => a.date).sort().pop();
    if (c.state === "ready") {
      out.push({ lv: 1, ic: "Package", title: `${f.name} is ready to harvest`, text: c.over > 0 ? `${c.over} days past the expected maturity date.` : "Reached the expected maturity date today.", act: { label: "Record harvest", kind: "harvest", id: f.id } });
    }
    if (c.state === "growing") {
      const sp = byRole("spray"), hi = byRole("hill"), hk = byRole("haulm");
      if (sp && c.dap >= 18 && !(hk && last("haulm"))) {
        const lastSpray = last("spray");
        const ref = lastSpray || addDays(f.planted, 18);
        const over = diff(t, ref) - gap;
        const since = lastSpray ? `${diff(t, lastSpray)} days since the last spray. Your rhythm is every ${gap} days.` : "No spray has been logged yet.";
        const act = { label: "Log spray", kind: "activity", type: sp.id, id: f.id };
        if (over > 0) out.push({ lv: 0, ic: "SprayCan", title: `${f.name}: spray overdue`, text: since, act });
        else if (over >= -2) out.push({ lv: 1, ic: "SprayCan", title: `${f.name}: spray ${over === 0 ? "due today" : `due in ${-over} days`}`, text: since, act });
      }
      if (hi && c.dap >= 20 && c.dap <= 45 && !last("hill")) {
        out.push({ lv: 2, ic: "Shovel", title: `${f.name}: no hilling logged`, text: "Hilling protects tubers from light and helps drainage. Log it once done.", act: { label: "Log hilling", kind: "activity", type: hi.id, id: f.id } });
      }
      if (hk && c.pct >= 0.85 && !last("haulm")) {
        out.push({ lv: 2, ic: "CalendarDays", title: `${f.name}: plan haulm kill`, text: `Expected harvest around ${fmtDate(c.harvestOn)}, in ${c.left} days.`, act: { label: "Log haulm kill", kind: "activity", type: hk.id, id: f.id } });
      }
    }
  });
  d.overdueList.forEach((x) => out.push({ lv: 0, ic: "Banknote", title: `${x.buyer} has not paid`, text: `${fmt(dVal(x))} was due ${diff(t, dDue(x))} days ago.`, act: { label: "See deliveries", kind: "deliveries" } }));
  s.deliveries.filter((x) => !x.paid && dDue(x) >= t && diff(dDue(x), t) <= 3).forEach((x) => out.push({ lv: 2, ic: "Banknote", title: `Payment from ${x.buyer} due ${diff(dDue(x), t) === 0 ? "today" : `in ${diff(dDue(x), t)} days`}`, text: `${fmt(dVal(x))} invoiced on ${fmtDate(x.date)}.`, act: { label: "See deliveries", kind: "deliveries" } }));
  s.cats.forEach((c) => {
    const b = +c.budget || 0;
    if (b > 0 && d.byCat[c.id] > b) out.push({ lv: 1, ic: "TrendingUp", title: `${c.name} is over budget`, text: `${fmt(d.byCat[c.id] - b)} above the ${fmt(b)} planned.`, act: { label: "See budget", kind: "money" } });
  });
  return out.sort((a, b) => a.lv - b.lv);
}

/* ---------- context ---------- */
const Ctx = createContext(null);
const useApp = () => useContext(Ctx);

function compress(file, max = 720, q = 0.6) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * r);
      c.height = Math.round(img.height * r);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL("image/jpeg", q));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("image")); };
    img.src = url;
  });
}

/* =====================================================================
   APP
   ===================================================================== */
export default function App() {
  const [s, setS] = useState(null);
  const [tab, setTab] = useState("today");
  const [sub, setSub] = useState("harvests");
  const [fieldId, setFieldId] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [ro, setRo] = useState(false);
  const [toast, setToast] = useState(null);
  const [saveErr, setSaveErr] = useState(false);
  const [loadFail, setLoadFail] = useState(false);
  const canSave = useRef(true);
  const prev = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const saved = window.localStorage.getItem(KEY);
        setS(saved ? JSON.parse(saved) : seed());
      } catch (e) {
        if (e && e.code === "read_failed") { canSave.current = false; setLoadFail(true); }
        setS(seed());
      }
    })();
  }, []);

  useEffect(() => {
    if (!s || !canSave.current) return;
    const id = setTimeout(async () => {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(s));
        setSaveErr(false);
      } catch (e) { setSaveErr(true); }
    }, 500);
    return () => clearTimeout(id);
  }, [s]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(id);
  }, [toast]);

  const d = useMemo(() => (s ? derive(s) : null), [s]);
  const fmt = useMemo(() => {
    const cur = s ? s.meta.cur : "$";
    return (n) => `${n < 0 ? "-" : ""}${cur}${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
  }, [s && s.meta.cur]);
  const U = useMemo(() => {
    const ha = s && s.meta.unit === "ha";
    return { ha, short: ha ? "ha" : "acres", one: ha ? "ha" : "acre", per: ha ? "hectare" : "acre", label: ha ? "hectares" : "acres", ar: (n) => `${num2(n)} ${ha ? "ha" : n === 1 ? "acre" : "acres"}` };
  }, [s && s.meta.unit]);

  if (!s) return <div className="yf" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}><style>{CSS}</style><p className="mut">Opening your farm records…</p></div>;

  const update = (fn, msg, undoable = false) => {
    setS((cur) => { if (undoable) prev.current = cur; return fn(cur); });
    if (msg) setToast({ msg, undo: undoable, k: Date.now() });
  };
  const undo = () => { if (prev.current) setS(prev.current); setToast(null); };
  const open = (kind, props = {}) => setSheet({ kind, ...props });
  const close = () => setSheet(null);
  const go = (tb) => { setTab(tb); setFieldId(null); setSheet(null); window.scrollTo({ top: 0 }); };
  const openField = (id) => { setFieldId(id); setTab("fields"); window.scrollTo({ top: 0 }); };
  const grades = s.grades.map((g) => ({ ...g, c: GCOL[g.k] }));
  const sell = grades.slice(0, 3);
  const typeOf = (id) => typeOfIn(s, id);
  const catIdx = (id) => s.cats.findIndex((c) => c.id === id);
  const catName = (id) => (s.cats.find((c) => c.id === id) || { name: "Uncategorised" }).name;
  const catColor = (id) => (catIdx(id) < 0 ? "#A39E92" : CAT_PAL[catIdx(id) % CAT_PAL.length]);

  const ctx = { s, d, fmt, U, ro, update, open, close, go, openField, sub, setSub, grades, sell, typeOf, catName, catColor };
  const NAV = [["today", "Today", "Home"], ["fields", "Fields", "Sprout"], ["activity", "Activity", "ClipboardList"], ["harvest", "Harvest", "Package"], ["money", "Money", "Wallet"]];

  let page;
  if (tab === "today") page = <Today />;
  else if (tab === "fields") page = fieldId && s.fields.find((f) => f.id === fieldId) ? <FieldDetail f={s.fields.find((f) => f.id === fieldId)} onBack={() => setFieldId(null)} /> : <Fields />;
  else if (tab === "activity") page = <Activity />;
  else if (tab === "harvest") page = <HarvestPage />;
  else page = <Money />;

  return (
    <Ctx.Provider value={ctx}>
      <div className="yf">
        <style>{CSS}</style>
        <div className="app">
          <aside className="rail">
            <div className="brand"><Logo /><div><b>{s.meta.farm}</b><span>Potato manager</span></div></div>
            <nav aria-label="Main">
              {NAV.map(([k, l, i]) => (
                <button key={k} className={"ni" + (tab === k ? " on" : "")} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined}><Ic n={i} />{l}</button>
              ))}
            </nav>
          </aside>
          <div className="main">
            <header className="top">
              <div className="brand m"><Logo /><b>{s.meta.farm}</b></div>
              <div className="grow" />
              <button className={"mode" + (ro ? " on" : "")} onClick={() => setRo(!ro)} aria-pressed={ro} title="Switch between manager and shareholder view">
                <Ic n={ro ? "Eye" : "Pencil"} s={16} />{ro ? "Shareholder view" : "Manager view"}
              </button>
              <button className="icon-btn" onClick={() => open("settings")} aria-label="Settings"><Ic n="Settings" /></button>
            </header>
            {ro && <div className="banner ro">Shareholder view. Everything is visible, nothing can be changed.</div>}
            {loadFail && <div className="banner bad">Saved records could not be read, so changes will not be saved until you reload.</div>}
            {saveErr && !loadFail && <div className="banner warn">Changes are not being saved in this preview. They will be lost when you close the page.</div>}
            <main className="page" key={tab + (fieldId || "")}>{page}</main>
          </div>
        </div>

        <nav className="bottom" aria-label="Main">
          {NAV.map(([k, l, i]) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined}><span className="pi"><Ic n={i} /></span><span>{l}</span></button>
          ))}
        </nav>
        {!ro && <button className="fab" onClick={() => open("add")}><Ic n="Plus" s={22} /><span>Add</span></button>}

        {sheet && sheet.kind === "add" && <AddMenu />}
        {sheet && sheet.kind === "activity" && <ActivityForm key={sheet.edit ? sheet.edit.id : "new"} preset={sheet.preset} edit={sheet.edit} />}
        {sheet && sheet.kind === "view" && <ActivityView a={sheet.a} />}
        {sheet && sheet.kind === "harvest" && <HarvestForm key={sheet.edit ? sheet.edit.id : "new"} preset={sheet.preset} edit={sheet.edit} />}
        {sheet && sheet.kind === "delivery" && <DeliveryForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "field" && <FieldForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "capital" && <CapitalForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "settings" && <Settings />}
        {sheet && sheet.kind === "budget" && <BudgetEditor />}
        {sheet && sheet.kind === "types" && <TypesEditor />}
        {sheet && sheet.kind === "grades" && <GradesEditor />}

        {toast && (
          <div className="toast" role="status" key={toast.k}>
            <span>{toast.msg}</span>
            {toast.undo && <button onClick={undo}>Undo</button>}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

/* ---------- shared bits ---------- */
function Logo() {
  return (
    <svg className="logo" viewBox="0 0 36 36" aria-hidden="true">
      <path d="M5 20c0-8 6-14 14-14 7 0 12 4 12 10 0 9-7 15-15 15-6 0-11-4-11-11z" fill="#E0AF3A" />
      <path d="M5 20c0-8 6-14 14-14 7 0 12 4 12 10" fill="none" stroke="#B88A1F" strokeWidth="1.2" opacity=".5" />
      <circle cx="14" cy="16" r="1.5" fill="#8A6414" /><circle cx="22" cy="21" r="1.5" fill="#8A6414" /><circle cx="15" cy="25" r="1.3" fill="#8A6414" />
    </svg>
  );
}
const Seg = ({ value, onChange, options }) => (
  <div className="seg" role="tablist">
    {options.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{l}</button>)}
  </div>
);
const Kpi = ({ label, value, sub, tone }) => (
  <div className="kpi"><div className="kl">{label}</div><div className={"kv " + (tone || "")}>{value}</div>{sub && <div className="ks">{sub}</div>}</div>
);
const Empty = ({ icon, title, text, action }) => (
  <div className="empty"><div className="ei"><Ic n={icon} s={28} /></div><h3>{title}</h3><p>{text}</p>{action}</div>
);
function Sheet({ title, onClose, children, footer }) {
  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grab" aria-hidden="true" />
        <div className="sheet-h"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Ic n="X" /></button></div>
        <div className="sheet-b">{children}</div>
        {footer && <div className="sheet-f">{footer}</div>}
      </div>
    </div>
  );
}
const Fld = ({ label, hint, children, id }) => (
  <div className="fld"><label htmlFor={id}>{label}</label>{children}{hint && <p className="hint">{hint}</p>}</div>
);
function Ring({ pct, size = 62, stroke = 7, color, children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * Math.min(1, Math.max(0.02, pct))} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="ring-c">{children}</div>
    </div>
  );
}
function CycleBar({ f, big }) {
  const c = cycle(f, today());
  const prevTo = [0, ...STAGES.map((x) => x.to)];
  return (
    <div className={"cb" + (big ? " big" : "")} role="img" aria-label={`${f.name}: ${c.label}`}>
      <div className="cb-track">
        {STAGES.map((x, i) => {
          let op = 1;
          if (c.state === "planned") op = 0.3;
          else if (c.state === "growing" && i > c.idx) op = 0.28;
          return <i key={x.k} style={{ flex: x.to - prevTo[i], background: c.state === "harvested" ? "#B7BDB3" : x.c, opacity: op }} />;
        })}
      </div>
      {(c.state === "growing" || c.state === "ready") && <span className="cb-dot" style={{ left: `${Math.min(c.pct, 1) * 100}%` }} />}
    </div>
  );
}
function GradeBar({ g }) {
  const { grades } = useApp();
  const total = sumBy(GKEYS, (k) => +g[k]);
  if (!total) return null;
  return (
    <>
      <div className="gb">{grades.map((x) => +g[x.k] > 0 && <i key={x.k} style={{ flex: +g[x.k], background: x.c }} title={`${x.name} ${tn(+g[x.k])}`} />)}</div>
      <div className="gl">{grades.map((x) => +g[x.k] > 0 && <span key={x.k}><i style={{ background: x.c }} />{x.name} {tn(+g[x.k])}</span>)}</div>
    </>
  );
}
function PhotoPick({ photo, setPhoto }) {
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setBusy(true);
    try { setPhoto(await compress(file)); } catch (err) { /* ignore */ }
    setBusy(false);
  };
  return photo ? (
    <div className="ph"><img src={photo} alt="Attached" /><button className="btn ghost sm" onClick={() => setPhoto(null)}>Remove photo</button></div>
  ) : (
    <label className="photo-btn"><Ic n="Camera" />{busy ? "Preparing photo…" : "Add a photo"}<input type="file" accept="image/*" onChange={pick} /></label>
  );
}

/* =====================================================================
   TODAY
   ===================================================================== */
function Today() {
  const { s, d, fmt, U, ro, open, go, openField, setSub, update } = useApp();
  const t = today();
  const items = useMemo(() => attention(s, d, t, fmt), [s, d]);
  const live = s.fields.filter((f) => ["growing", "ready"].includes(cycle(f, t).state));
  const liveArea = sumBy(live, (f) => f.area);
  const spentPct = d.totalBudget ? Math.round((d.cost / d.totalBudget) * 100) : 0;
  const recent = [...s.acts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const ready = live.filter((f) => cycle(f, t).state === "ready");
  const next = live.map((f) => ({ f, c: cycle(f, t) })).filter((x) => x.c.state === "growing").sort((a, b) => a.c.left - b.c.left)[0];
  const headline = ready.length ? `${ready[0].name} is ready to harvest` : next ? `Next harvest: ${next.f.name}, around ${fmtDate(next.c.harvestOn)} (${next.c.left} days)` : "No potatoes in the ground right now";
  const run = (a) => {
    if (a.kind === "activity") open("activity", { preset: { type: a.type, fieldIds: [a.id] } });
    else if (a.kind === "harvest") open("harvest", { preset: { fieldId: a.id } });
    else if (a.kind === "deliveries") { setSub("deliveries"); go("harvest"); }
    else if (a.kind === "money") go("money");
  };
  return (
    <>
      <div className="hero">
        <p className="hello">{greeting()}. {fmtLong(t)}</p>
        <h1 className="hero-n"><span className="num">{num2(liveArea)}</span> <em>{U.short} of potatoes growing</em></h1>
        <p className="hero-s">{headline}</p>
        <div className="hero-stats">
          <div><small>Cash in bank</small><b className={"num" + (d.cash < 0 ? " neg" : "")}>{fmt(d.cash)}</b></div>
          <div><small>Owed to us</small><b className="num">{fmt(d.owed)}</b></div>
          <div><small>Harvested</small><b className="num">{tn(d.gross)}</b></div>
          <div><small>Spent</small><b className="num">{fmt(d.cost)}</b><i>{d.totalBudget ? `${spentPct}% of budget` : ""}</i></div>
        </div>
      </div>

      {s.meta.demo && (
        <div className="demo">
          <div><b>This is demo data.</b> Explore freely, then clear it to start your real records.</div>
          {!ro && <button className="btn sm" onClick={() => update((st) => emptyState(st), "Demo data cleared", true)}>Clear demo data</button>}
        </div>
      )}

      {!ro && (
        <div className="quick">
          <button onClick={() => open("activity")}><span><Ic n="ClipboardList" /></span>Log work</button>
          <button onClick={() => open("harvest")}><span><Ic n="Package" /></span>Record harvest</button>
          <button onClick={() => open("delivery")}><span><Ic n="Truck" /></span>Record delivery</button>
        </div>
      )}

      <section>
        <div className="sec-h"><h2>Needs attention</h2>{items.length > 0 && <span className="count">{items.length}</span>}</div>
        {items.length === 0 ? (
          <div className="ok-card"><Ic n="CheckCircle2" />All clear. Nothing is overdue or running over budget.</div>
        ) : (
          <div className="stack">
            {items.slice(0, 6).map((x, i) => (
              <div className={"attn lv" + x.lv} key={i}>
                <div className="ai"><Ic n={x.ic} /></div>
                <div className="at"><b>{x.title}</b><p>{x.text}</p></div>
                {!ro && x.act && <button className="btn sm ghost" onClick={() => run(x.act)}>{x.act.label}</button>}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="sec-h"><h2>Season at a glance</h2></div>
        {s.fields.length === 0 ? (
          <Empty icon="Sprout" title="No fields yet" text="Add your first potato field to see the season timeline." action={!ro && <button className="btn" onClick={() => open("field")}>Add a field</button>} />
        ) : (
          <div className="card"><Timeline fields={s.fields} onOpen={openField} /></div>
        )}
      </section>

      <section>
        <div className="sec-h"><h2>Latest from the farm</h2><button className="link" onClick={() => go("activity")}>See all</button></div>
        {recent.length === 0 ? <p className="mut">Nothing logged yet.</p> : <div className="card flush">{recent.map((a) => <ActItem key={a.id} a={a} />)}</div>}
      </section>
    </>
  );
}
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Timeline({ fields, onOpen }) {
  const t = today();
  const rows = fields.filter((f) => f.planted).map((f) => ({ f, c: cycle(f, t), end: addDays(f.planted, f.cycle) })).sort((a, b) => a.f.planted.localeCompare(b.f.planted));
  if (!rows.length) return <p className="mut">Set a planting date on a field to see it here.</p>;
  let start = rows.reduce((m, r) => (r.f.planted < m ? r.f.planted : m), rows[0].f.planted);
  let end = rows.reduce((m, r) => (r.end > m ? r.end : m), rows[0].end);
  if (t < start) start = t;
  if (t > end) end = t;
  start = addDays(start, -4);
  end = addDays(end, 6);
  const total = diff(end, start);
  const pos = (x) => Math.max(0, Math.min(100, (diff(x, start) / total) * 100));
  const ticks = [];
  let m = parse(start);
  m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12);
  while (iso(m) < end) {
    ticks.push({ label: m.toLocaleDateString("en-GB", { month: "short" }), x: pos(iso(m)) });
    m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12);
  }
  const prevTo = [0, ...STAGES.map((x) => x.to)];
  const todayX = pos(t);
  return (
    <div className="tl">
      <div className="tl-axis">
        {ticks.map((k, i) => <span key={i} style={{ left: `${k.x}%` }}>{k.label}</span>)}
        <span className="tl-now" style={{ left: `${todayX}%` }}>Today</span>
      </div>
      {rows.map(({ f, c, end: e }) => (
        <button className="tl-row" key={f.id} onClick={() => onOpen(f.id)}>
          <div className="tl-lab"><b>{f.name}</b><span>{c.label}{c.state === "growing" ? `, day ${c.dap}` : ""}</span></div>
          <div className="tl-lane">
            {ticks.map((k, i) => <u key={i} className="tl-tick" style={{ left: `${k.x}%` }} />)}
            <u className="tl-today" style={{ left: `${todayX}%` }} />
            <div className="tl-bar" style={{ left: `${pos(f.planted)}%`, width: `${pos(e) - pos(f.planted)}%` }}>
              {STAGES.map((x, i) => {
                let op = 1;
                if (c.state === "planned") op = 0.3;
                else if (c.state === "growing" && i > c.idx) op = 0.28;
                return <i key={x.k} style={{ flex: x.to - prevTo[i], background: c.state === "harvested" ? "#B7BDB3" : x.c, opacity: op }} />;
              })}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

function ActItem({ a, showField = true }) {
  const { s, fmt, ro, open, typeOf, catColor } = useApp();
  const ty = typeOf(a.type);
  const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
  const where = f ? f.name : "Whole farm";
  return (
    <button className="act" onClick={() => (ro ? open("view", { a }) : open("activity", { edit: a }))}>
      <div className="act-i" style={{ "--ac": catColor(a.cat) }}><Ic n={ty.ic} /></div>
      <div className="act-t">
        <b>{ty.name}{showField ? <span className="mut">, {where}</span> : null}</b>
        {a.note ? <p>{a.note}</p> : null}
        <small>{relDay(a.date)}{a.workers ? `, ${a.workers} workers` : ""}{a.photo ? ", photo" : ""}</small>
      </div>
      {a.cost > 0 && <div className="act-c num">{fmt(a.cost)}</div>}
    </button>
  );
}
function ActivityView({ a }) {
  const { s, fmt, close, typeOf, catName } = useApp();
  const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
  return (
    <Sheet title={typeOf(a.type).name} onClose={close}>
      <dl className="dl">
        <dt>Date</dt><dd>{fmtLong(a.date)}</dd>
        <dt>Where</dt><dd>{f ? f.name : "Whole farm"}</dd>
        {a.cost > 0 && (<><dt>Cost</dt><dd>{fmt(a.cost)}, {catName(a.cat)}</dd></>)}
        {a.workers > 0 && (<><dt>Workers</dt><dd>{a.workers}</dd></>)}
      </dl>
      {a.note && <p className="note-t">{a.note}</p>}
      {a.photo && <img className="big-photo" src={a.photo} alt="Photo from the farm" />}
    </Sheet>
  );
}

/* =====================================================================
   FIELDS
   ===================================================================== */
function Fields() {
  const { s, d, fmt, U, ro, open, openField } = useApp();
  const [flt, setFlt] = useState("live");
  const t = today();
  const list = s.fields.filter((f) => {
    const st = cycle(f, t).state;
    return flt === "all" ? true : flt === "live" ? st !== "harvested" : st === "harvested";
  });
  return (
    <>
      <div className="ph-head row"><div><h1 className="pt">Fields</h1><p className="sub">{U.ar(sumBy(s.fields, (f) => f.area))} across {s.fields.length} {s.fields.length === 1 ? "field" : "fields"}</p></div>
        {!ro && <button className="btn" onClick={() => open("field")}><Ic n="Plus" s={18} />New field</button>}</div>
      <Seg value={flt} onChange={setFlt} options={[["live", "Growing"], ["done", "Harvested"], ["all", "All"]]} />
      {s.fields.length === 0 ? (
        <Empty icon="Sprout" title="No fields yet" text="Add a field with its size, variety and planting date. The app will work out the growth stages for you." action={!ro && <button className="btn" onClick={() => open("field")}>Add your first field</button>} />
      ) : list.length === 0 ? (
        <p className="mut pad">No fields in this view.</p>
      ) : (
        <div className="stack">
          {list.map((f) => {
            const c = cycle(f, t);
            const cost = d.costByField[f.id] || 0;
            return (
              <button className="fcard" key={f.id} onClick={() => openField(f.id)}>
                <div className="fc-top">
                  <Ring pct={c.pct} color={c.color}>{c.state === "growing" || c.state === "ready" ? <><b>{c.dap}</b><small>days</small></> : <Ic n={c.state === "harvested" ? "Check" : "CalendarDays"} s={18} />}</Ring>
                  <div className="fc-m">
                    <h3>{f.name}</h3>
                    <p className="mut">{U.ar(f.area)}, {f.variety || "variety not set"}</p>
                    <span className="badge" style={{ "--bc": c.color }}>{c.label}</span>
                  </div>
                  <Ic n="ChevronRight" s={18} className="chev" />
                </div>
                <CycleBar f={f} />
                <div className="fc-foot">
                  <span>{c.state === "growing" ? `Day ${c.dap} of ${f.cycle}` : c.state === "ready" ? `${c.over} days past maturity` : c.state === "planned" ? (c.startsIn != null ? `Planting in ${c.startsIn} days` : "No planting date") : `Cycle took ${c.dap} days`}</span>
                  <span>{c.state === "growing" ? `Harvest about ${fmtDate(c.harvestOn)}` : `${fmt(cost / f.area)} per ${U.one}`}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function FieldDetail({ f, onBack }) {
  const { s, d, fmt, U, ro, open } = useApp();
  const t = today();
  const c = cycle(f, t);
  const cost = d.costByField[f.id] || 0;
  const hv = s.harvests.filter((h) => h.fieldId === f.id);
  const gross = sumBy(hv, (h) => sumBy(GKEYS, (k) => +h.grades[k]));
  const mkt = sumBy(hv, (h) => sumBy(SKEYS, (k) => +h.grades[k]));
  const acts = s.acts.filter((a) => a.fieldId === f.id).sort((a, b) => b.date.localeCompare(a.date));
  const prevTo = [0, ...STAGES.map((x) => x.to)];
  return (
    <>
      <button className="back" onClick={onBack}><Ic n="ChevronLeft" s={18} />All fields</button>
      <div className="ph-head row">
        <div><h1 className="pt">{f.name}</h1><p className="sub">{U.ar(f.area)}, {f.variety || "variety not set"}{f.lot ? `, seed lot ${f.lot}` : ""}</p></div>
        {!ro && <button className="btn ghost" onClick={() => open("field", { edit: f })}><Ic n="Pencil" s={16} />Edit</button>}
      </div>

      <div className="card">
        <div className="fc-top"><h3 className="big-stage">{c.label}</h3><span className="badge" style={{ "--bc": c.color }}>{c.state === "growing" ? `Day ${c.dap}` : c.state === "ready" ? `${c.over} days over` : c.state}</span></div>
        <CycleBar f={f} big />
        {f.planted && (
          <div className="dates">
            <div><small>Planted</small><b>{fmtDate(f.planted)}</b></div>
            <div><small>Expected maturity</small><b>{fmtDate(addDays(f.planted, f.cycle))}</b></div>
            <div><small>{c.state === "growing" ? "Days left" : "Cycle"}</small><b>{c.state === "growing" ? c.left : `${f.cycle} days`}</b></div>
          </div>
        )}
        {c.state === "growing" && <p className="tip"><Ic n="Lightbulb" s={16} />{STAGES[c.idx].tip}</p>}
        {c.state === "ready" && <p className="tip"><Ic n="Lightbulb" s={16} />The crop has reached its expected cycle length. Dig a test row, check skin set and size, then plan the harvest.</p>}
      </div>

      {!ro && (
        <div className="quick two">
          <button onClick={() => open("activity", { preset: { fieldIds: [f.id] } })}><span><Ic n="ClipboardList" /></span>Log work</button>
          {!f.harvested && <button onClick={() => open("harvest", { preset: { fieldId: f.id } })}><span><Ic n="Package" /></span>Record harvest</button>}
        </div>
      )}

      <div className="kgrid">
        <Kpi label="Cost to date" value={fmt(cost)} sub={`${fmt(cost / f.area)} per ${U.one}`} />
        {hv.length > 0 ? <Kpi label="Yield" value={`${tn(gross / f.area)}/${U.one}`} sub={`${tn(gross)} total, ${Math.round((mkt / gross) * 100)}% sellable`} /> : <Kpi label="Yield" value="Not yet" sub="Record the harvest" />}
      </div>

      {f.planted && (
        <section>
          <div className="sec-h"><h2>Growth calendar</h2></div>
          <div className="card flush">
            {STAGES.map((x, i) => {
              const from = addDays(f.planted, Math.round(prevTo[i] * f.cycle));
              const to = addDays(f.planted, Math.round(x.to * f.cycle));
              const now = c.state === "growing" && c.idx === i;
              return (
                <div className={"gs" + (now ? " now" : "")} key={x.k}>
                  <i style={{ background: x.c }} /><b>{x.name}</b><span>{fmtDate(from)} to {fmtDate(to)}</span>{now && <em>Now</em>}
                </div>
              );
            })}
          </div>
          <p className="hint pad">Dates are estimates from the days to maturity set for this field. Real timing depends on weather and variety.</p>
        </section>
      )}

      {hv.length > 0 && (
        <section>
          <div className="sec-h"><h2>Harvest</h2></div>
          <div className="stack">{hv.map((h) => <HarvestCard key={h.id} h={h} />)}</div>
        </section>
      )}

      <section>
        <div className="sec-h"><h2>Field history</h2></div>
        {acts.length === 0 ? <p className="mut">No work logged on this field yet.</p> : <div className="card flush">{acts.slice(0, 15).map((a) => <ActItem key={a.id} a={a} showField={false} />)}</div>}
      </section>
    </>
  );
}

/* =====================================================================
   ACTIVITY
   ===================================================================== */
function Activity() {
  const { s, ro, open, catColor } = useApp();
  const [cf, setCf] = useState("all");
  const [fid, setFid] = useState("all");
  const list = s.acts.filter((a) => (cf === "all" || a.cat === cf) && (fid === "all" || (fid === "farm" ? !a.fieldId : a.fieldId === fid))).sort((a, b) => b.date.localeCompare(a.date));
  const byDate = [];
  list.forEach((a) => { const g = byDate.find((x) => x[0] === a.date); if (g) g[1].push(a); else byDate.push([a.date, [a]]); });
  return (
    <>
      <div className="ph-head row"><div><h1 className="pt">Activity</h1><p className="sub">{ro ? "Everything done on the farm" : "Tap any entry to edit or delete it"}</p></div>
        {!ro && <button className="btn" onClick={() => open("activity")}><Ic n="Plus" s={18} />Log work</button>}</div>
      <div className="chips scroll">
        <button className={"chip" + (cf === "all" ? " on" : "")} onClick={() => setCf("all")}>All</button>
        {s.cats.map((c) => <button key={c.id} className={"chip" + (cf === c.id ? " on" : "")} onClick={() => setCf(c.id)}><i className="dot" style={{ background: catColor(c.id) }} />{c.name}</button>)}
      </div>
      <div className="fld slim"><select aria-label="Filter by field" value={fid} onChange={(e) => setFid(e.target.value)}>
        <option value="all">All fields</option><option value="farm">Whole farm only</option>
        {s.fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select></div>
      {byDate.length === 0 ? (
        <Empty icon="ClipboardList" title="Nothing here yet" text="Spraying, feeding, weeding and expenses all show up here as they are logged." action={!ro && <button className="btn" onClick={() => open("activity")}>Log the first job</button>} />
      ) : byDate.map(([date, items]) => (
        <section key={date} className="daysec"><div className="day">{relDay(date)}<span>{fmtLong(date)}</span></div><div className="card flush">{items.map((a) => <ActItem key={a.id} a={a} />)}</div></section>
      ))}
    </>
  );
}

/* =====================================================================
   HARVEST + DELIVERIES
   ===================================================================== */
function HarvestPage() {
  const { sub, setSub } = useApp();
  return (
    <>
      <div className="ph-head"><h1 className="pt">Harvest and sales</h1></div>
      <Seg value={sub} onChange={setSub} options={[["harvests", "Harvests"], ["deliveries", "Deliveries"]]} />
      {sub === "harvests" ? <Harvests /> : <Deliveries />}
    </>
  );
}
function HarvestCard({ h }) {
  const { s, U, ro, open } = useApp();
  const f = s.fields.find((x) => x.id === h.fieldId);
  const gross = sumBy(GKEYS, (k) => +h.grades[k]);
  return (
    <button className="card hv" onClick={() => !ro && open("harvest", { edit: h })} disabled={ro}>
      <div className="fc-top"><div><h3>{f ? f.name : "Removed field"}</h3><p className="mut">{fmtLong(h.date)}</p></div>
        <div className="r"><b className="num big">{tn(gross)}</b>{f && <small>{tn(gross / f.area)} per {U.one}</small>}</div></div>
      <GradeBar g={h.grades} />
      {h.note && <p className="note-t">{h.note}</p>}
    </button>
  );
}
function Harvests() {
  const { d, U, ro, open } = useApp();
  const { s } = useApp();
  const list = [...s.harvests].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="kgrid">
        <Kpi label="Harvested" value={tn(d.gross)} sub={d.hvArea ? `${tn(d.gross / d.hvArea)} per ${U.one}` : "No harvest yet"} />
        <Kpi label="Sellable" value={d.gross ? `${Math.round((d.marketable / d.gross) * 100)}%` : "None"} sub={d.gross ? `${tn(d.marketable)} in sizes` : ""} />
        <Kpi label="In store" value={tn(Math.max(0, d.inStore))} sub="Harvested, not yet delivered" />
        <Kpi label="Rejects" value={tn(d.gross - d.marketable)} sub="Below grade" />
      </div>
      {!ro && <button className="btn wide" onClick={() => open("harvest")}><Ic n="Plus" s={18} />Record a harvest</button>}
      {list.length === 0 ? <Empty icon="Package" title="No harvests recorded" text={`When a field is dug, record the tonnes in each size grade. The app works out yield per ${U.one}.`} /> : <div className="stack">{list.map((h) => <HarvestCard key={h.id} h={h} />)}</div>}
    </>
  );
}
function payStatus(x, t) {
  if (x.paid) return { k: "paid", label: `Paid ${fmtDate(x.paid)}` };
  const due = dDue(x);
  if (due < t) return { k: "over", label: `Overdue ${diff(t, due)} days` };
  if (due === t) return { k: "soon", label: "Due today" };
  return { k: diff(due, t) <= 3 ? "soon" : "wait", label: `Due in ${diff(due, t)} days` };
}
function Deliveries() {
  const { s, d, fmt, ro, open, update, grades } = useApp();
  const t = today();
  const wait = s.deliveries.filter((x) => !x.paid).sort((a, b) => dDue(a).localeCompare(dDue(b)));
  const done = s.deliveries.filter((x) => x.paid).sort((a, b) => b.date.localeCompare(a.date));
  const Card = ({ x }) => {
    const st = payStatus(x, t);
    const f = x.fieldId ? s.fields.find((y) => y.id === x.fieldId) : null;
    return (
      <div className="card dv">
        <button className="dv-main" onClick={() => !ro && open("delivery", { edit: x })} disabled={ro}>
          <div className="fc-top"><div><h3>{x.buyer}</h3><p className="mut">{fmtDate(x.date)}{f ? `, from ${f.name}` : ""}</p></div>
            <div className="r"><b className="num big">{fmt(dVal(x))}</b><span className={"pill " + st.k}>{st.label}</span></div></div>
          <p className="lines">{x.lines.map((l) => `${(grades.find((g) => g.k === l.g) || { name: l.g }).name} ${tn(l.t)} at ${fmt(l.price)}`).join(", ")}</p>
          {x.rejected > 0 && <p className="mut sm">{tn(x.rejected)} rejected at the gate, not paid for</p>}
        </button>
        {!ro && !x.paid && <button className="btn sm" onClick={() => update((st) => ({ ...st, deliveries: st.deliveries.map((y) => (y.id === x.id ? { ...y, paid: t } : y)) }), `Marked as paid by ${x.buyer}`, true)}><Ic n="Check" s={16} />Mark as paid</button>}
      </div>
    );
  };
  return (
    <>
      <div className="kgrid">
        <Kpi label="Delivered" value={tn(d.deliveredT)} sub={d.avgPrice ? `${fmt(d.avgPrice)} average per t` : ""} />
        <Kpi label="Invoiced" value={fmt(d.revenue)} sub={`${fmt(d.paid)} received`} />
        <Kpi label="Waiting for payment" value={fmt(d.owed)} sub={`${wait.length} ${wait.length === 1 ? "invoice" : "invoices"}`} />
        <Kpi label="Overdue" value={fmt(sumBy(d.overdueList, dVal))} sub={d.overdueList.length ? `${d.overdueList.length} late` : "Nothing late"} tone={d.overdueList.length ? "neg" : ""} />
      </div>
      {!ro && <button className="btn wide" onClick={() => open("delivery")}><Ic n="Plus" s={18} />Record a delivery</button>}
      {s.deliveries.length === 0 && <Empty icon="Truck" title="No deliveries yet" text="Record each load that goes to a buyer, with tonnes, price and payment terms. The app tracks who owes what." />}
      {wait.length > 0 && <section><div className="sec-h"><h2>Waiting for payment</h2></div><div className="stack">{wait.map((x) => <Card key={x.id} x={x} />)}</div></section>}
      {done.length > 0 && <section><div className="sec-h"><h2>Paid</h2></div><div className="stack">{done.map((x) => <Card key={x.id} x={x} />)}</div></section>}
    </>
  );
}

/* =====================================================================
   MONEY
   ===================================================================== */
function Donut({ parts, total, fmt }) {
  const R = 50, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="Spending by category">
      <circle cx="70" cy="70" r={R} fill="none" stroke="var(--line)" strokeWidth="20" />
      {total > 0 && parts.filter((p) => p.v > 0).map((p) => {
        const len = (C * p.v) / total;
        const el = <circle key={p.id} cx="70" cy="70" r={R} fill="none" stroke={p.c} strokeWidth="20" strokeDasharray={`${Math.max(0, len - 1.5)} ${C - Math.max(0, len - 1.5)}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)"><title>{`${p.name}: ${fmt(p.v)}`}</title></circle>;
        acc += len;
        return el;
      })}
      <text x="70" y="68" textAnchor="middle" className="dn1">{fmt(total)}</text>
      <text x="70" y="85" textAnchor="middle">spent</text>
    </svg>
  );
}

function Money() {
  const { s, d, fmt, U, ro, open, catColor } = useApp();
  const t = today();
  const live = s.fields.filter((f) => ["growing", "ready"].includes(cycle(f, t).state));
  const liveArea = sumBy(live, (f) => f.area);
  const exp = liveArea * (+s.meta.yieldTarget || 0);
  const pct = d.gross > 0 ? d.marketable / d.gross : 0.85;
  const price = d.avgPrice || +s.meta.fallbackPrice || 0;
  const expSales = exp * pct * price;
  const remaining = Math.max(0, d.totalBudget - d.cost);
  const end = d.cash + d.owed - remaining;
  const plantedArea = sumBy(s.fields.filter((f) => f.planted && f.planted <= t), (f) => f.area);
  const costT = d.marketable > 0 && d.hvCost > 0 ? d.hvCost / d.marketable : 0;
  const maxB = Math.max(1, ...s.cats.map((c) => Math.max(+c.budget || 0, d.byCat[c.id]))) * 1.08;
  const parts = [...s.cats.map((c) => ({ id: c.id, name: c.name, v: d.byCat[c.id], c: catColor(c.id) })), ...(d.uncat > 0 ? [{ id: "_u", name: "Uncategorised", v: d.uncat, c: "#A39E92" }] : [])];

  return (
    <>
      <div className="ph-head"><h1 className="pt">Money</h1><p className="sub">Cash, costs and sales for the season</p></div>

      <div className="cash">
        <small>Cash in bank</small>
        <div className={"cv num" + (d.cash < 0 ? " neg" : "")}>{fmt(d.cash)}</div>
        <div className="cash-rows">
          <span>Capital in <b>{fmt(d.capital)}</b></span>
          <span>Paid by buyers <b>{fmt(d.paid)}</b></span>
          <span>Costs paid <b>{fmt(d.cost)}</b></span>
        </div>
      </div>

      <div className={"note " + (end < 0 ? "bad" : "")}>
        <b>{end < 0 ? "Cash could run short." : "Cash looks covered."}</b>
        <p>Buyers owe {fmt(d.owed)}{d.overdueList.length ? `, and ${fmt(sumBy(d.overdueList, dVal))} of that is late` : ""}. About {fmt(remaining)} of budget is still to spend. If every invoice is paid and the budget is used, cash ends near {fmt(end)}.</p>
      </div>

      <section>
        <div className="sec-h"><h2>Where the money went</h2></div>
        <div className="card split">
          <Donut parts={parts} total={d.cost} fmt={fmt} />
          <div className="legend-col">
            {parts.filter((p) => p.v > 0).sort((a, b) => b.v - a.v).map((p) => (
              <div key={p.id}><i style={{ background: p.c }} /><span>{p.name}</span><b className="num">{fmt(p.v)}</b></div>
            ))}
            {d.cost === 0 && <p className="mut">No costs logged yet.</p>}
          </div>
        </div>
      </section>

      <section>
        <div className="sec-h"><h2>Budget</h2>{!ro && <button className="btn sm ghost" onClick={() => open("budget")}><Ic n="Pencil" s={14} />Edit budget</button>}</div>
        <div className="card">
          {s.cats.map((c) => {
            const b = +c.budget || 0, a = d.byCat[c.id], over = b > 0 && a > b;
            return (
              <div className="brow" key={c.id}>
                <div className="bt"><span><i className="dot" style={{ background: catColor(c.id) }} />{c.name}</span><span className="num">{fmt(a)} of {fmt(b)}</span></div>
                <div className="bar" role="img" aria-label={`${c.name}: spent ${fmt(a)} of ${fmt(b)}`}><div className={"fill" + (over ? " over" : "")} style={{ width: `${(a / maxB) * 100}%` }} /><div className="cap" style={{ left: `${(b / maxB) * 100}%` }} /></div>
                {over && <p className="ov">{fmt(a - b)} over budget</p>}
              </div>
            );
          })}
          {d.uncat > 0 && <div className="bt"><span>Uncategorised</span><span className="num">{fmt(d.uncat)}</span></div>}
          <div className="bt tot"><b>Total</b><b className="num">{fmt(d.cost)} of {fmt(d.totalBudget)}</b></div>
        </div>
      </section>

      <section>
        <div className="sec-h"><h2>Unit costs</h2></div>
        <div className="kgrid">
          <Kpi label={`Cost per ${U.one}`} value={plantedArea ? fmt(d.cost / plantedArea) : "None"} sub={`${U.ar(plantedArea)} planted`} />
          <Kpi label="Cost per tonne sold" value={costT ? fmt(costT) : "Not yet"} sub="Harvested fields only" />
          <Kpi label="Average price" value={d.avgPrice ? fmt(d.avgPrice) : "Not yet"} sub="Per tonne delivered" />
          <Kpi label="Margin per tonne" value={costT && d.avgPrice ? fmt(d.avgPrice - costT) : "Not yet"} tone={costT && d.avgPrice - costT < 0 ? "neg" : ""} sub="Price minus cost" />
        </div>
      </section>

      <section>
        <div className="sec-h"><h2>Outlook for growing fields</h2></div>
        <div className="card">
          <div className="orow"><span>Expected harvest</span><b className="num">{tn(exp)}</b></div>
          <div className="orow"><span>Expected sales</span><b className="num">{fmt(expSales)}</b></div>
          <p className="hint">An estimate only: {U.ar(liveArea)} at {s.meta.yieldTarget} t per {U.one}, {Math.round(pct * 100)}% sellable, {fmt(price)} per tonne. Change the yield target and fallback price in Settings.</p>
        </div>
      </section>

      <section>
        <div className="sec-h"><h2>Cash by month</h2></div>
        <div className="card"><CashChart /></div>
      </section>

      <section>
        <div className="sec-h"><h2>Shareholder capital</h2>{!ro && <button className="link" onClick={() => open("capital")}>Add capital</button>}</div>
        {s.capital.length === 0 ? <p className="mut">No capital recorded yet.</p> : (
          <div className="card flush">
            {[...s.capital].sort((a, b) => b.date.localeCompare(a.date)).map((c) => (
              <button className="act" key={c.id} disabled={ro} onClick={() => open("capital", { edit: c })}>
                <div className="act-i" style={{ "--ac": "#1E5B45" }}><Ic n="Landmark" /></div>
                <div className="act-t"><b>{c.note || "Capital contribution"}</b><small>{fmtDate(c.date)}</small></div>
                <div className="act-c num">{fmt(c.amount)}</div>
              </button>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function CashChart() {
  const { s, fmt } = useApp();
  const t = today();
  const base = parse(t);
  const ms = [];
  for (let i = 5; i >= 0; i--) {
    const x = new Date(base.getFullYear(), base.getMonth() - i, 1, 12);
    ms.push({ key: `${x.getFullYear()}-${pad(x.getMonth() + 1)}`, label: x.toLocaleDateString("en-GB", { month: "short" }) });
  }
  const ins = [...s.capital.map((c) => [c.date, +c.amount]), ...s.deliveries.filter((x) => x.paid).map((x) => [x.paid, dVal(x)])];
  const outs = s.acts.map((a) => [a.date, +a.cost || 0]);
  const inM = ms.map((m) => sumBy(ins.filter(([dt]) => dt.slice(0, 7) === m.key), (x) => x[1]));
  const outM = ms.map((m) => sumBy(outs.filter(([dt]) => dt.slice(0, 7) === m.key), (x) => x[1]));
  const bal = ms.map((m) => sumBy(ins.filter(([dt]) => dt.slice(0, 7) <= m.key), (x) => x[1]) - sumBy(outs.filter(([dt]) => dt.slice(0, 7) <= m.key), (x) => x[1]));
  const W = 520, H = 230, pl = 40, pr = 8, pt = 10, pb = 26;
  const hi = Math.max(1, ...inM, ...outM, ...bal) * 1.1;
  const lo = Math.min(0, ...bal) * 1.1;
  const y = (v) => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
  const gw = (W - pl - pr) / ms.length;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Cash in, cash out and balance for the last six months">
        {[lo, 0, hi / 2, hi].filter((v, i, a) => a.indexOf(v) === i).map((v) => (
          <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className="gl-line" /><text x={pl - 6} y={y(v) + 4} textAnchor="end">{kfmt(v)}</text></g>
        ))}
        {ms.map((m, i) => {
          const x = pl + i * gw + gw * 0.12, bw = gw * 0.34;
          return (
            <g key={m.key}>
              <rect x={x} y={y(inM[i])} width={bw} height={Math.max(0, y(0) - y(inM[i]))} rx="2" fill="var(--pri)"><title>{`${m.label} in: ${fmt(inM[i])}`}</title></rect>
              <rect x={x + bw + 3} y={y(outM[i])} width={bw} height={Math.max(0, y(0) - y(outM[i]))} rx="2" fill="var(--gold)"><title>{`${m.label} out: ${fmt(outM[i])}`}</title></rect>
              <text x={pl + i * gw + gw / 2} y={H - 8} textAnchor="middle">{m.label}</text>
            </g>
          );
        })}
        <polyline fill="none" stroke="var(--blue)" strokeWidth="2.5" points={bal.map((v, i) => `${pl + i * gw + gw / 2},${y(v)}`).join(" ")} />
        {bal.map((v, i) => <circle key={i} cx={pl + i * gw + gw / 2} cy={y(v)} r="3.5" fill="var(--blue)"><title>{`${ms[i].label} balance: ${fmt(v)}`}</title></circle>)}
      </svg>
      <div className="gl"><span><i style={{ background: "var(--pri)" }} />Money in</span><span><i style={{ background: "var(--gold)" }} />Money out</span><span><i style={{ background: "var(--blue)" }} />Balance</span></div>
    </>
  );
}

/* =====================================================================
   FORMS
   ===================================================================== */
function AddMenu() {
  const { open, close } = useApp();
  const items = [
    ["ClipboardList", "Log work", "Spraying, feeding, weeding, scouting, expenses", () => open("activity")],
    ["Package", "Record harvest", "Tonnes by size grade for a field", () => open("harvest")],
    ["Truck", "Record delivery", "A load that went to a buyer", () => open("delivery")],
    ["Sprout", "Add a field", "A new potato field and its planting date", () => open("field")],
    ["Landmark", "Add capital", "Money put in by shareholders", () => open("capital")],
  ];
  return (
    <Sheet title="What do you want to add?" onClose={close}>
      <div className="menu">
        {items.map(([i, t, sub, fn]) => (
          <button key={t} onClick={fn}><div className="act-i" style={{ "--ac": "#1E5B45" }}><Ic n={i} /></div><div><b>{t}</b><small>{sub}</small></div><Ic n="ChevronRight" s={18} /></button>
        ))}
      </div>
    </Sheet>
  );
}

function ActivityForm({ preset = {}, edit }) {
  const { s, update, close } = useApp();
  const types = s.types;
  const firstCat = s.cats[0] ? s.cats[0].id : "";
  const defCat = (typeId) => { const ty = s.types.find((x) => x.id === typeId); return ty && s.cats.some((c) => c.id === ty.cat) ? ty.cat : firstCat; };
  const [type, setType] = useState(edit ? edit.type : preset.type || "");
  const [date, setDate] = useState(edit ? edit.date : today());
  const [where, setWhere] = useState(edit ? [edit.fieldId || "farm"] : preset.fieldIds || []);
  const [note, setNote] = useState(edit ? edit.note : "");
  const [cost, setCost] = useState(edit && edit.cost ? String(edit.cost) : "");
  const [cat, setCat] = useState(edit ? edit.cat : preset.type ? defCat(preset.type) : "");
  const [touched, setTouched] = useState(!!edit);
  const [workers, setWorkers] = useState(edit && edit.workers ? String(edit.workers) : "");
  const [photo, setPhoto] = useState(edit ? edit.photo : null);
  const t = today();
  const ordered = [...s.fields].sort((a, b) => Number(a.harvested) - Number(b.harvested));
  const liveIds = s.fields.filter((f) => !f.harvested).map((f) => f.id);
  const pickType = (k) => { setType(k); if (!touched) setCat(defCat(k)); };
  const toggle = (id) => setWhere((w) => {
    if (edit) return [id];
    if (id === "farm") return w.includes("farm") ? [] : ["farm"];
    const x = w.filter((i) => i !== "farm");
    return x.includes(id) ? x.filter((i) => i !== id) : [...x, id];
  });
  const ok = type && where.length > 0;
  const ty = s.types.find((x) => x.id === type);
  const shownTypes = edit && !types.some((x) => x.id === edit.type) ? [...types, { id: edit.type, name: "Other work", ic: "ClipboardList", cat: "" }] : types;
  const catValue = s.cats.some((c) => c.id === cat) ? cat : "";

  const save = () => {
    const c = parseFloat(cost) || 0;
    const w = parseInt(workers, 10) || 0;
    const useCat = catValue || defCat(type);
    if (edit) {
      update((st) => ({ ...st, acts: st.acts.map((a) => (a.id === edit.id ? { ...a, type, date, fieldId: where[0] === "farm" ? null : where[0], note: note.trim(), cost: c, cat: useCat, workers: w, photo } : a)) }), "Activity updated");
    } else {
      const ids = where[0] === "farm" ? [null] : where;
      const totArea = sumBy(ids, (id) => (s.fields.find((f) => f.id === id) || { area: 0 }).area);
      const rows = ids.map((id, i) => ({
        id: uid(), date, fieldId: id, type, cat: useCat, note: note.trim(), workers: w, photo: i === 0 ? photo : null,
        cost: ids.length > 1 && totArea ? Math.round((c * s.fields.find((f) => f.id === id).area) / totArea) : c,
      }));
      update((st) => ({ ...st, acts: [...rows, ...st.acts] }), `${ty ? ty.name : "Work"} logged${ids.length > 1 ? ` for ${ids.length} fields` : ""}`);
    }
    close();
  };
  const del = () => { update((st) => ({ ...st, acts: st.acts.filter((a) => a.id !== edit.id) }), "Activity deleted", true); close(); };

  return (
    <Sheet title={edit ? "Edit activity" : "Log work"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Save activity"}</button>{!ok && <p className="hint c">Pick what was done and where.</p>}{edit && <button className="btn danger wide" onClick={del}><Ic n="Trash2" s={16} />Delete this activity</button>}</>}>
      <div className="fld"><label>What was done?</label>
        <div className="types">{shownTypes.map((x) => <button key={x.id} className={type === x.id ? "on" : ""} onClick={() => pickType(x.id)}><Ic n={x.ic} /><span>{x.name}</span></button>)}</div>
        <button className="link small" onClick={() => open_types(close)}>Add or change work types</button>
      </div>
      <div className="fld"><label>Where?</label>
        <div className="chips">
          {!edit && liveIds.length > 1 && <button className="chip alt" onClick={() => setWhere(liveIds)}>All growing fields</button>}
          {ordered.map((f) => <button key={f.id} className={"chip" + (where.includes(f.id) ? " on" : "")} onClick={() => toggle(f.id)}>{f.name}</button>)}
          <button className={"chip" + (where.includes("farm") ? " on" : "")} onClick={() => toggle("farm")}>Whole farm</button>
        </div>
        {!edit && <p className="hint">Pick several fields to log the same job once. Any cost is shared by area.</p>}
      </div>
      <Fld label="Date" id="a-date"><input id="a-date" type="date" value={date} max={t} onChange={(e) => setDate(e.target.value)} /></Fld>
      <Fld label="Details" id="a-note"><textarea id="a-note" rows={3} value={note} placeholder={ty && ty.ph ? ty.ph : "Product, rate, observations"} onChange={(e) => setNote(e.target.value)} /></Fld>
      <div className="two">
        <Fld label="Cost (optional)" id="a-cost"><input id="a-cost" type="number" inputMode="decimal" min="0" step="any" value={cost} placeholder="0" onChange={(e) => setCost(e.target.value)} /></Fld>
        <Fld label="Workers (optional)" id="a-w"><input id="a-w" type="number" inputMode="numeric" min="0" value={workers} placeholder="0" onChange={(e) => setWorkers(e.target.value)} /></Fld>
      </div>
      {parseFloat(cost) > 0 && (
        <Fld label="Cost counts towards" id="a-cat"><select id="a-cat" value={catValue || defCat(type)} onChange={(e) => { setCat(e.target.value); setTouched(true); }}>{s.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Fld>
      )}
      <div className="fld"><label>Photo (optional)</label><PhotoPick photo={photo} setPhoto={setPhoto} /></div>
    </Sheet>
  );
}
function open_types(close) { close(); window.dispatchEvent(new CustomEvent("yf-open", { detail: "types" })); }

function HarvestForm({ preset = {}, edit }) {
  const { s, U, grades, update, close } = useApp();
  const t = today();
  const firstLive = (s.fields.find((f) => !f.harvested) || s.fields[0] || {}).id || "";
  const [fid, setFid] = useState(edit ? edit.fieldId : preset.fieldId || firstLive);
  const [date, setDate] = useState(edit ? edit.date : t);
  const [g, setG] = useState(edit ? Object.fromEntries(GKEYS.map((k) => [k, String(edit.grades[k] || "")])) : { large: "", medium: "", small: "", reject: "" });
  const [note, setNote] = useState(edit ? edit.note : "");
  const [fin, setFin] = useState(true);
  const f = s.fields.find((x) => x.id === fid);
  const nums = Object.fromEntries(GKEYS.map((k) => [k, parseFloat(g[k]) || 0]));
  const gross = sumBy(GKEYS, (k) => nums[k]);
  const mk = sumBy(SKEYS, (k) => nums[k]);
  const ok = fid && gross > 0;
  const save = () => {
    const rec = { id: edit ? edit.id : uid(), date, fieldId: fid, grades: nums, note: note.trim() };
    update((st) => ({
      ...st,
      harvests: edit ? st.harvests.map((h) => (h.id === edit.id ? rec : h)) : [rec, ...st.harvests],
      fields: !edit && fin ? st.fields.map((x) => (x.id === fid ? { ...x, harvested: true } : x)) : st.fields,
    }), edit ? "Harvest updated" : `Harvest recorded: ${tn(gross)}`);
    close();
  };
  const del = () => { update((st) => ({ ...st, harvests: st.harvests.filter((h) => h.id !== edit.id) }), "Harvest deleted", true); close(); };
  if (s.fields.length === 0) return <Sheet title="Record harvest" onClose={close}><p className="mut">Add a field first, then record its harvest.</p></Sheet>;
  return (
    <Sheet title={edit ? "Edit harvest" : "Record harvest"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Save harvest"}</button>{edit && <button className="btn danger wide" onClick={del}><Ic n="Trash2" s={16} />Delete this harvest</button>}</>}>
      <Fld label="Field" id="h-f"><select id="h-f" value={fid} onChange={(e) => setFid(e.target.value)}>{s.fields.map((x) => <option key={x.id} value={x.id}>{x.name}, {U.ar(x.area)}</option>)}</select></Fld>
      <Fld label="Date" id="h-d"><input id="h-d" type="date" value={date} max={t} onChange={(e) => setDate(e.target.value)} /></Fld>
      <div className="fld"><label>Tonnes by size grade</label>
        <div className="gin">
          {grades.map((x) => (
            <div className="gr" key={x.k}>
              <i style={{ background: x.c }} />
              <div><b>{x.name}</b><small>{x.sub}</small></div>
              <input aria-label={`${x.name} tonnes`} type="number" inputMode="decimal" min="0" step="any" placeholder="0" value={g[x.k]} onChange={(e) => setG({ ...g, [x.k]: e.target.value })} />
              <span>t</span>
            </div>
          ))}
        </div>
      </div>
      <div className="live">
        <div><small>Total dug</small><b className="num">{tn(gross)}</b></div>
        <div><small>Yield</small><b className="num">{f && gross ? `${tn(gross / f.area)}/${U.one}` : "None"}</b></div>
        <div><small>Sellable</small><b className="num">{gross ? `${Math.round((mk / gross) * 100)}%` : "None"}</b></div>
      </div>
      <Fld label="Notes (optional)" id="h-n"><textarea id="h-n" rows={2} value={note} placeholder="Quality, weather, anything worth remembering" onChange={(e) => setNote(e.target.value)} /></Fld>
      {!edit && <label className="check"><input type="checkbox" checked={fin} onChange={(e) => setFin(e.target.checked)} />This finishes the harvest of this field</label>}
    </Sheet>
  );
}

function DeliveryForm({ edit }) {
  const { s, fmt, sell, update, close } = useApp();
  const t = today();
  const [date, setDate] = useState(edit ? edit.date : t);
  const [buyer, setBuyer] = useState(edit ? edit.buyer : "");
  const [fid, setFid] = useState(edit ? edit.fieldId || "" : "");
  const init = { large: { t: "", p: "" }, medium: { t: "", p: "" }, small: { t: "", p: "" } };
  if (edit) edit.lines.forEach((l) => { init[l.g] = { t: String(l.t), p: String(l.price) }; });
  const [lines, setLines] = useState(init);
  const [rej, setRej] = useState(edit && edit.rejected ? String(edit.rejected) : "");
  const [terms, setTerms] = useState(String(edit ? edit.terms : s.meta.terms));
  const [paidNow, setPaidNow] = useState(!!(edit && edit.paid));
  const [paidDate, setPaidDate] = useState(edit && edit.paid ? edit.paid : t);
  const [note, setNote] = useState(edit ? edit.note : "");
  const buyers = [...new Set(s.deliveries.map((x) => x.buyer))];

  const lastPrice = (gk) => {
    const hit = [...s.deliveries].sort((a, b) => b.date.localeCompare(a.date)).find((x) => x.buyer.toLowerCase() === buyer.trim().toLowerCase() && x.lines.some((l) => l.g === gk));
    return hit ? hit.lines.find((l) => l.g === gk).price : null;
  };
  useEffect(() => {
    if (!buyer.trim()) return;
    setLines((cur) => {
      const n = { ...cur };
      SKEYS.forEach((k) => { if (!cur[k].p) { const p = lastPrice(k); if (p) n[k] = { ...cur[k], p: String(p) }; } });
      return n;
    });
  }, [buyer]);

  const total = sumBy(SKEYS, (k) => (parseFloat(lines[k].t) || 0) * (parseFloat(lines[k].p) || 0));
  const tons = sumBy(SKEYS, (k) => parseFloat(lines[k].t) || 0);
  const priced = SKEYS.every((k) => !(parseFloat(lines[k].t) > 0) || parseFloat(lines[k].p) > 0);
  const ok = buyer.trim() && tons > 0 && priced;
  const setL = (k, part, v) => setLines({ ...lines, [k]: { ...lines[k], [part]: v } });

  const save = () => {
    const rec = {
      id: edit ? edit.id : uid(), date, buyer: buyer.trim(), fieldId: fid || null,
      lines: SKEYS.filter((k) => parseFloat(lines[k].t) > 0).map((k) => ({ g: k, t: parseFloat(lines[k].t), price: parseFloat(lines[k].p) })),
      rejected: parseFloat(rej) || 0, terms: parseInt(terms, 10) || 0, paid: paidNow ? paidDate : null, note: note.trim(),
    };
    update((st) => ({ ...st, deliveries: edit ? st.deliveries.map((x) => (x.id === edit.id ? rec : x)) : [rec, ...st.deliveries] }), edit ? "Delivery updated" : `Delivery to ${rec.buyer} recorded`);
    close();
  };
  const del = () => { update((st) => ({ ...st, deliveries: st.deliveries.filter((x) => x.id !== edit.id) }), "Delivery deleted", true); close(); };

  return (
    <Sheet title={edit ? "Edit delivery" : "Record delivery"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Save delivery"}</button>{!ok && <p className="hint c">Add a buyer, and a price for each size you entered.</p>}{edit && <button className="btn danger wide" onClick={del}><Ic n="Trash2" s={16} />Delete this delivery</button>}</>}>
      <Fld label="Buyer" id="d-b">
        <input id="d-b" list="buyers" value={buyer} placeholder="Who bought it?" onChange={(e) => setBuyer(e.target.value)} />
        <datalist id="buyers">{buyers.map((b) => <option key={b} value={b} />)}</datalist>
      </Fld>
      <div className="two">
        <Fld label="Delivery date" id="d-d"><input id="d-d" type="date" value={date} max={t} onChange={(e) => setDate(e.target.value)} /></Fld>
        <Fld label="Payment terms (days)" id="d-t"><input id="d-t" type="number" inputMode="numeric" min="0" value={terms} onChange={(e) => setTerms(e.target.value)} /></Fld>
      </div>
      <div className="fld"><label>Accepted by the buyer</label>
        <div className="gin">
          {sell.map((x) => (
            <div className="gr two-in" key={x.k}>
              <i style={{ background: x.c }} />
              <div><b>{x.name}</b><small>{x.sub}</small></div>
              <input aria-label={`${x.name} tonnes`} type="number" inputMode="decimal" min="0" step="any" placeholder="0 t" value={lines[x.k].t} onChange={(e) => setL(x.k, "t", e.target.value)} />
              <input aria-label={`${x.name} price per tonne`} type="number" inputMode="decimal" min="0" step="any" placeholder="price/t" value={lines[x.k].p} onChange={(e) => setL(x.k, "p", e.target.value)} />
            </div>
          ))}
        </div>
      </div>
      <div className="live">
        <div><small>Tonnes</small><b className="num">{tn(tons)}</b></div>
        <div><small>Invoice total</small><b className="num">{fmt(total)}</b></div>
        <div><small>Payment due</small><b className="num">{fmtDate(addDays(date, parseInt(terms, 10) || 0))}</b></div>
      </div>
      <Fld label="Rejected at the gate, tonnes (optional)" id="d-r" hint="Tonnes the buyer refused. They are not paid for."><input id="d-r" type="number" inputMode="decimal" min="0" step="any" value={rej} placeholder="0" onChange={(e) => setRej(e.target.value)} /></Fld>
      <Fld label="Which field did it come from? (optional)" id="d-f"><select id="d-f" value={fid} onChange={(e) => setFid(e.target.value)}><option value="">Mixed or not sure</option>{s.fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Fld>
      <Fld label="Notes (optional)" id="d-n"><textarea id="d-n" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Fld>
      <label className="check"><input type="checkbox" checked={paidNow} onChange={(e) => setPaidNow(e.target.checked)} />The buyer has already paid</label>
      {paidNow && <Fld label="Date paid" id="d-pd"><input id="d-pd" type="date" value={paidDate} max={t} onChange={(e) => setPaidDate(e.target.value)} /></Fld>}
    </Sheet>
  );
}

function FieldForm({ edit }) {
  const { s, U, update, close } = useApp();
  const [name, setName] = useState(edit ? edit.name : "");
  const [area, setArea] = useState(edit ? String(edit.area) : "");
  const [variety, setVariety] = useState(edit ? edit.variety : "");
  const [cyc, setCyc] = useState(String(edit ? edit.cycle : 100));
  const [planted, setPlanted] = useState(edit ? edit.planted || "" : today());
  const [lot, setLot] = useState(edit ? edit.lot : "");
  const [seedCost, setSeedCost] = useState("");
  const [done, setDone] = useState(edit ? !!edit.harvested : false);
  const ok = name.trim() && parseFloat(area) > 0 && parseInt(cyc, 10) >= 40 && planted;
  const plantType = s.types.find((x) => x.id === "t_plant") || s.types.find((x) => x.name.toLowerCase().includes("plant"));
  const save = () => {
    const rec = { id: edit ? edit.id : uid(), name: name.trim(), area: parseFloat(area), variety: variety.trim(), cycle: parseInt(cyc, 10), planted, lot: lot.trim(), harvested: done };
    const sc = parseFloat(seedCost) || 0;
    update((st) => ({
      ...st,
      fields: edit ? st.fields.map((f) => (f.id === edit.id ? rec : f)) : [...st.fields, rec],
      acts: !edit && sc > 0 ? [{ id: uid(), date: planted, fieldId: rec.id, type: plantType ? plantType.id : "", cat: plantType ? plantType.cat : (st.cats[0] || {}).id, cost: sc, workers: 0, note: lot.trim() ? `Seed lot ${lot.trim()}` : "", photo: null }, ...st.acts] : st.acts,
    }), edit ? "Field updated" : `${rec.name} added`);
    close();
  };
  const del = () => {
    update((st) => ({
      ...st,
      fields: st.fields.filter((f) => f.id !== edit.id),
      acts: st.acts.filter((a) => a.fieldId !== edit.id),
      harvests: st.harvests.filter((h) => h.fieldId !== edit.id),
      deliveries: st.deliveries.map((x) => (x.fieldId === edit.id ? { ...x, fieldId: null } : x)),
    }), `${edit.name} deleted with its records`, true);
    close();
  };
  return (
    <Sheet title={edit ? "Edit field" : "New field"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Add field"}</button>{edit && <button className="btn danger wide" onClick={del}><Ic n="Trash2" s={16} />Delete field and its records</button>}</>}>
      <Fld label="Field name" id="f-n"><input id="f-n" value={name} placeholder="e.g. North 1" onChange={(e) => setName(e.target.value)} /></Fld>
      <div className="two">
        <Fld label={`Size (${U.label})`} id="f-h"><input id="f-h" type="number" inputMode="decimal" min="0" step="any" value={area} onChange={(e) => setArea(e.target.value)} /></Fld>
        <Fld label="Planting date" id="f-p"><input id="f-p" type="date" value={planted} onChange={(e) => setPlanted(e.target.value)} /></Fld>
      </div>
      <Fld label="Variety" id="f-v"><input id="f-v" list="vars" value={variety} placeholder="e.g. Markies" onChange={(e) => setVariety(e.target.value)} /><datalist id="vars">{VARIETIES.map((v) => <option key={v} value={v} />)}</datalist></Fld>
      <Fld label="Days to maturity" id="f-c" hint="Most varieties take 90 to 120 days. Check with your seed supplier. This sets the growth stages and harvest date."><input id="f-c" type="number" inputMode="numeric" min="40" value={cyc} onChange={(e) => setCyc(e.target.value)} /></Fld>
      <Fld label="Seed lot (optional)" id="f-l"><input id="f-l" value={lot} placeholder="Batch number from the seed bag" onChange={(e) => setLot(e.target.value)} /></Fld>
      {!edit && <Fld label="Seed and planting cost (optional)" id="f-s" hint="Saved as a planting activity so it counts in your costs."><input id="f-s" type="number" inputMode="decimal" min="0" step="any" value={seedCost} onChange={(e) => setSeedCost(e.target.value)} /></Fld>}
      {edit && <label className="check"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />This field has been fully harvested</label>}
    </Sheet>
  );
}

function CapitalForm({ edit }) {
  const { update, close } = useApp();
  const [date, setDate] = useState(edit ? edit.date : today());
  const [amount, setAmount] = useState(edit ? String(edit.amount) : "");
  const [note, setNote] = useState(edit ? edit.note : "");
  const ok = parseFloat(amount) > 0;
  const save = () => {
    const rec = { id: edit ? edit.id : uid(), date, amount: parseFloat(amount), note: note.trim() };
    update((st) => ({ ...st, capital: edit ? st.capital.map((c) => (c.id === edit.id ? rec : c)) : [rec, ...st.capital] }), edit ? "Capital updated" : "Capital added");
    close();
  };
  const del = () => { update((st) => ({ ...st, capital: st.capital.filter((c) => c.id !== edit.id) }), "Capital entry deleted", true); close(); };
  return (
    <Sheet title={edit ? "Edit capital" : "Add capital"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Add capital"}</button>{edit && <button className="btn danger wide" onClick={del}><Ic n="Trash2" s={16} />Delete this entry</button>}</>}>
      <Fld label="Amount" id="c-a"><input id="c-a" type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} /></Fld>
      <Fld label="Date" id="c-d"><input id="c-d" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Fld>
      <Fld label="Note (optional)" id="c-n"><input id="c-n" value={note} placeholder="Who put it in, or which round" onChange={(e) => setNote(e.target.value)} /></Fld>
    </Sheet>
  );
}

/* =====================================================================
   EDITORS: budget categories, work types, size grades, settings
   ===================================================================== */
function RemoveRow({ usedCount, options, onCancel, onConfirm, what }) {
  const [to, setTo] = useState(options[0] ? options[0].id : "");
  return (
    <div className="rm">
      <p><b>{usedCount} {usedCount === 1 ? "entry uses" : "entries use"} this {what}.</b> Move {usedCount === 1 ? "it" : "them"} to:</p>
      <select aria-label="Move entries to" value={to} onChange={(e) => setTo(e.target.value)}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
      <div className="two"><button className="btn ghost sm" onClick={onCancel}>Keep it</button><button className="btn danger sm" onClick={() => onConfirm(to)}>Remove</button></div>
    </div>
  );
}

function BudgetEditor() {
  const { s, d, fmt, update, close, catColor } = useApp();
  const [rows, setRows] = useState(s.cats.map((c) => ({ ...c, budget: String(c.budget || "") })));
  const [moves, setMoves] = useState({});
  const [asking, setAsking] = useState(null);
  const used = (id) => s.acts.filter((a) => a.cat === id).length;
  const set = (id, k, v) => setRows(rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)));
  const remove = (id, to) => { setRows(rows.filter((r) => r.id !== id)); if (to) setMoves({ ...moves, [id]: to }); setAsking(null); };
  const ask = (r) => { if (rows.length <= 1) return; if (used(r.id) === 0 || !s.acts.some((a) => a.cat === r.id)) remove(r.id); else setAsking(r.id); };
  const move = (id, dir) => { const i = rows.findIndex((r) => r.id === id), j = i + dir; if (j < 0 || j >= rows.length) return; const n = [...rows]; [n[i], n[j]] = [n[j], n[i]]; setRows(n); };
  const ok = rows.length > 0 && rows.every((r) => r.name.trim());
  const total = sumBy(rows, (r) => parseFloat(r.budget));
  const save = () => {
    const keep = rows.map((r) => ({ id: r.id, name: r.name.trim(), budget: parseFloat(r.budget) || 0 }));
    update((st) => ({
      ...st, cats: keep,
      acts: st.acts.map((a) => (moves[a.cat] && !keep.some((c) => c.id === a.cat) ? { ...a, cat: moves[a.cat] } : a)),
      types: st.types.map((t) => (keep.some((c) => c.id === t.cat) ? t : { ...t, cat: moves[t.cat] || keep[0].id })),
    }), "Budget saved");
    close();
  };
  return (
    <Sheet title="Budget and cost categories" onClose={close} footer={<button className="btn wide" disabled={!ok} onClick={save}>Save budget</button>}>
      <p className="mut sm">Rename, add or remove categories, and set what you plan to spend on each. Total planned: <b>{fmt(total)}</b></p>
      <div className="erows">
        {rows.map((r, i) => (
          <div key={r.id}>
            <div className="erow">
              <i className="dot lg" style={{ background: CAT_PAL[i % CAT_PAL.length] }} />
              <input aria-label="Category name" value={r.name} placeholder="Category name" onChange={(e) => set(r.id, "name", e.target.value)} />
              <input aria-label={`${r.name} budget`} className="amt" type="number" inputMode="decimal" min="0" step="any" value={r.budget} placeholder="0" onChange={(e) => set(r.id, "budget", e.target.value)} />
              <div className="ud"><button aria-label="Move up" onClick={() => move(r.id, -1)} disabled={i === 0}><Ic n="ChevronUp" s={16} /></button><button aria-label="Move down" onClick={() => move(r.id, 1)} disabled={i === rows.length - 1}><Ic n="ChevronDown" s={16} /></button></div>
              <button className="icon-btn danger-i" aria-label={`Remove ${r.name}`} onClick={() => ask(r)} disabled={rows.length <= 1}><Ic n="Trash2" s={18} /></button>
            </div>
            {asking === r.id && <RemoveRow what="category" usedCount={used(r.id)} options={rows.filter((x) => x.id !== r.id).map((x) => ({ id: x.id, name: x.name || "Unnamed" }))} onCancel={() => setAsking(null)} onConfirm={(to) => remove(r.id, to)} />}
          </div>
        ))}
      </div>
      <button className="btn ghost wide addrow" onClick={() => setRows([...rows, { id: uid(), name: "", budget: "" }])}><Ic n="Plus" s={18} />Add a category</button>
      <p className="hint">Removing a category moves its past spending to another one, so your totals never change. Changes apply when you save.</p>
    </Sheet>
  );
}

function TypesEditor() {
  const { s, update, close } = useApp();
  const [rows, setRows] = useState(s.types.map((t) => ({ ...t })));
  const [openId, setOpenId] = useState(null);
  const [moves, setMoves] = useState({});
  const [asking, setAsking] = useState(null);
  const used = (id) => s.acts.filter((a) => a.type === id).length;
  const set = (id, k, v) => setRows(rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)));
  const remove = (id, to) => { setRows(rows.filter((r) => r.id !== id)); if (to) setMoves({ ...moves, [id]: to }); setAsking(null); setOpenId(null); };
  const ask = (r) => { if (rows.length <= 1) return; if (!s.acts.some((a) => a.type === r.id)) remove(r.id); else setAsking(r.id); };
  const addRow = () => { const id = uid(); setRows([...rows, { id, name: "", ic: "Tag", cat: s.cats[0] ? s.cats[0].id : "", role: "", ph: "" }]); setOpenId(id); };
  const ok = rows.every((r) => r.name.trim());
  const save = () => {
    const keep = rows.map((r) => ({ ...r, name: r.name.trim() }));
    update((st) => ({ ...st, types: keep, acts: st.acts.map((a) => (moves[a.type] && !keep.some((t) => t.id === a.type) ? { ...a, type: moves[a.type] } : a)) }), "Work types saved");
    close();
  };
  return (
    <Sheet title="Work types" onClose={close} footer={<button className="btn wide" disabled={!ok} onClick={save}>Save work types</button>}>
      <p className="mut sm">These are the jobs you can log. Tap one to change its name, icon, default cost category or reminder behaviour.</p>
      <div className="erows">
        {rows.map((r) => (
          <div className="tcard" key={r.id}>
            <button className="trow" onClick={() => setOpenId(openId === r.id ? null : r.id)} aria-expanded={openId === r.id}>
              <div className="act-i" style={{ "--ac": "#1E5B45" }}><Ic n={r.ic} /></div>
              <b>{r.name || "New work type"}</b>
              {r.role && <span className="pill">{ROLES.find((x) => x[0] === r.role)[1].split(" (")[0]}</span>}
              <Ic n={openId === r.id ? "ChevronUp" : "ChevronDown"} s={18} className="chev" />
            </button>
            {openId === r.id && (
              <div className="tedit">
                <Fld label="Name" id={`tn-${r.id}`}><input id={`tn-${r.id}`} value={r.name} placeholder="e.g. Seed treatment" onChange={(e) => set(r.id, "name", e.target.value)} /></Fld>
                <div className="fld"><label>Icon</label><div className="icons">{ICONS.map((ic) => <button key={ic} aria-label={ic} className={r.ic === ic ? "on" : ""} onClick={() => set(r.id, "ic", ic)}><Ic n={ic} /></button>)}</div></div>
                <Fld label="Cost usually counts towards" id={`tc-${r.id}`}><select id={`tc-${r.id}`} value={r.cat} onChange={(e) => set(r.id, "cat", e.target.value)}>{s.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Fld>
                <Fld label="Counts as" id={`tr-${r.id}`} hint="Used for reminders. Only one type per role is used for the 'Log' shortcut."><select id={`tr-${r.id}`} value={r.role} onChange={(e) => set(r.id, "role", e.target.value)}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Fld>
                {asking === r.id ? (
                  <RemoveRow what="work type" usedCount={used(r.id)} options={rows.filter((x) => x.id !== r.id).map((x) => ({ id: x.id, name: x.name || "Unnamed" }))} onCancel={() => setAsking(null)} onConfirm={(to) => remove(r.id, to)} />
                ) : (
                  <button className="btn danger sm" onClick={() => ask(r)} disabled={rows.length <= 1}><Ic n="Trash2" s={16} />Remove this work type</button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <button className="btn ghost wide addrow" onClick={addRow}><Ic n="Plus" s={18} />Add a work type</button>
    </Sheet>
  );
}

function GradesEditor() {
  const { s, update, close } = useApp();
  const [rows, setRows] = useState(s.grades.map((g) => ({ ...g })));
  const set = (k, f, v) => setRows(rows.map((r) => (r.k === k ? { ...r, [f]: v } : r)));
  const ok = rows.every((r) => r.name.trim());
  return (
    <Sheet title="Size grades" onClose={close} footer={<button className="btn wide" disabled={!ok} onClick={() => { update((st) => ({ ...st, grades: rows.map((r) => ({ ...r, name: r.name.trim(), sub: r.sub.trim() })) }), "Size grades saved"); close(); }}>Save size grades</button>}>
      <p className="mut sm">Rename the grades to match what your buyers use. The first three are sold. The last one is the reject pile.</p>
      <div className="erows">
        {rows.map((r) => (
          <div className="grow2" key={r.k}>
            <i style={{ background: GCOL[r.k] }} />
            <div><input aria-label="Grade name" value={r.name} onChange={(e) => set(r.k, "name", e.target.value)} /><input aria-label="Grade description" className="sm-in" value={r.sub} placeholder="Size or quality rule" onChange={(e) => set(r.k, "sub", e.target.value)} /></div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

function Settings() {
  const { s, update, close, open } = useApp();
  const [m, setM] = useState({ ...s.meta });
  const apply = (msg) => {
    const toHa = m.unit === "ha" && s.meta.unit !== "ha", toAc = m.unit !== "ha" && s.meta.unit === "ha";
    const factor = toHa ? HA_PER_ACRE : toAc ? 1 / HA_PER_ACRE : 1;
    update((st) => ({
      ...st,
      meta: { ...st.meta, ...m, terms: parseInt(m.terms, 10) || 0, sprayDays: parseInt(m.sprayDays, 10) || 10, yieldTarget: parseFloat(m.yieldTarget) || 0, fallbackPrice: parseFloat(m.fallbackPrice) || 0, farm: (m.farm || "").trim() || "My farm" },
      fields: factor === 1 ? st.fields : st.fields.map((f) => ({ ...f, area: Math.round(f.area * factor * 100) / 100 })),
    }), msg);
  };
  const changeUnit = (u) => {
    if (u === m.unit) return;
    const f = u === "ha" ? HA_PER_ACRE : 1 / HA_PER_ACRE;
    setM({ ...m, unit: u, yieldTarget: String(Math.round(((parseFloat(m.yieldTarget) || 0) / f) * 10) / 10) });
  };
  const nav = (kind) => { apply(); open(kind); };
  return (
    <Sheet title="Settings" onClose={close} footer={<button className="btn wide" onClick={() => { apply("Settings saved"); close(); }}>Save settings</button>}>
      <div className="menu tight">
        <button onClick={() => nav("budget")}><div className="act-i" style={{ "--ac": "#1E5B45" }}><Ic n="Wallet" /></div><div><b>Budget and cost categories</b><small>Add, rename or remove categories</small></div><Ic n="ChevronRight" s={18} /></button>
        <button onClick={() => nav("types")}><div className="act-i" style={{ "--ac": "#1E5B45" }}><Ic n="ClipboardList" /></div><div><b>Work types</b><small>The jobs you log, and their icons</small></div><Ic n="ChevronRight" s={18} /></button>
        <button onClick={() => nav("grades")}><div className="act-i" style={{ "--ac": "#1E5B45" }}><Ic n="Scale" /></div><div><b>Size grades</b><small>Match the names your buyers use</small></div><Ic n="ChevronRight" s={18} /></button>
      </div>
      <Fld label="Farm name" id="s-f"><input id="s-f" value={m.farm} onChange={(e) => setM({ ...m, farm: e.target.value })} /></Fld>
      <div className="two">
        <Fld label="Currency" id="s-c"><select id="s-c" value={m.cur} onChange={(e) => setM({ ...m, cur: e.target.value })}>{CURRENCIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Fld>
        <Fld label="Land measurement" id="s-u"><select id="s-u" value={m.unit} onChange={(e) => changeUnit(e.target.value)}><option value="acre">Acres</option><option value="ha">Hectares</option></select></Fld>
      </div>
      {m.unit !== s.meta.unit && <p className="hint">Saving will convert all your field sizes to {m.unit === "ha" ? "hectares" : "acres"}.</p>}
      <div className="two">
        <Fld label="Default payment terms (days)" id="s-t"><input id="s-t" type="number" inputMode="numeric" min="0" value={m.terms} onChange={(e) => setM({ ...m, terms: e.target.value })} /></Fld>
        <Fld label="Blight spray every (days)" id="s-s"><input id="s-s" type="number" inputMode="numeric" min="3" value={m.sprayDays} onChange={(e) => setM({ ...m, sprayDays: e.target.value })} /></Fld>
      </div>
      <div className="two">
        <Fld label={`Yield target (t per ${m.unit === "ha" ? "ha" : "acre"})`} id="s-y"><input id="s-y" type="number" inputMode="decimal" min="0" step="any" value={m.yieldTarget} onChange={(e) => setM({ ...m, yieldTarget: e.target.value })} /></Fld>
        <Fld label="Fallback price per tonne" id="s-p"><input id="s-p" type="number" inputMode="decimal" min="0" step="any" value={m.fallbackPrice} onChange={(e) => setM({ ...m, fallbackPrice: e.target.value })} /></Fld>
      </div>
      <div className="fld"><label>Demo data</label>
        <div className="two">
          <button className="btn ghost" onClick={() => { update(() => seed(), "Demo data restored", true); close(); }}>Load demo data</button>
          <button className="btn ghost" onClick={() => { update((st) => emptyState(st), "All records cleared", true); close(); }}>Clear all records</button>
        </div>
        <p className="hint">Clearing keeps your categories, work types and settings. You can undo right after.</p>
      </div>
    </Sheet>
  );
}

/* =====================================================================
   STYLES
   ===================================================================== */
const RIDGES = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='26'><path d='M0 13 Q35 1 70 13 T140 13' fill='none' stroke='white' stroke-opacity='.075' stroke-width='2.2'/></svg>\")";
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Figtree:wght@400;500;600&display=swap');
.yf{--bg:#F0F3EE;--card:#FFFFFF;--ink:#17261F;--mut:#5F7066;--line:#DCE3D8;--pri:#1E5B45;--onpri:#fff;--soft:#E3EFE7;--gold:#E0AF3A;--goldsoft:#FBF0D3;--red:#BF3F2B;--redsoft:#F8E2DD;--amb:#9A5B08;--ambsoft:#FBEBD0;--blue:#2D6A93;--bluesoft:#DDEBF4;--deep:#123D2E;
 font-family:Figtree,system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--bg);min-height:100vh;font-size:15px;line-height:1.45;-webkit-font-smoothing:antialiased}
@media (prefers-color-scheme:dark){.yf{--bg:#0E1612;--card:#16201A;--ink:#E7EEE8;--mut:#9AAB9F;--line:#283730;--pri:#62B88E;--onpri:#0D1A13;--soft:#1D3125;--goldsoft:#3A3115;--red:#EE8A74;--redsoft:#3C231D;--amb:#E8B25E;--ambsoft:#3B2C14;--blue:#7DB5DB;--bluesoft:#1B2F3E;--deep:#0F2A20}}
.yf *{box-sizing:border-box}
:where(.yf) button{font:inherit;color:inherit;cursor:pointer;background:none;border:0;padding:0;text-align:left}
:where(.yf) button:disabled{cursor:default}
:where(.yf) :is(h1,h2,h3){font-family:"Bricolage Grotesque",Figtree,system-ui,sans-serif;margin:0;letter-spacing:-.015em;font-weight:700}
:where(.yf) p{margin:0}
.yf :focus-visible{outline:3px solid var(--blue);outline-offset:2px}
.yf .mut{color:var(--mut)} .yf .sm{font-size:.85rem} .yf .num{font-variant-numeric:tabular-nums} .yf .grow{flex:1}
.yf .pad{padding:12px 0}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px;vertical-align:1px;flex:none}
.dot.lg{width:12px;height:12px;margin:0}
.app{display:flex;min-height:100vh}
.rail{display:none}
.main{flex:1;min-width:0}
.top{display:flex;align-items:center;gap:8px;padding:10px 16px;position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--bg) 90%,transparent);backdrop-filter:blur(10px)}
.brand{display:flex;align-items:center;gap:10px}
.brand b{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-size:1.05rem;display:block}
.brand span{font-size:.78rem;color:var(--mut)}
.logo{width:30px;height:30px;flex:none}
.mode{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--card);border-radius:99px;padding:7px 13px;font-size:.82rem;font-weight:600;white-space:nowrap}
.mode.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.icon-btn{width:40px;height:40px;border-radius:12px;display:grid!important;place-items:center;color:var(--mut);flex:none}
.icon-btn:hover:not(:disabled){background:var(--soft)}
.icon-btn:disabled{opacity:.3}
.danger-i{color:var(--red)}
.banner{padding:9px 16px;font-size:.86rem;background:var(--bluesoft);color:var(--blue)}
.banner.bad{background:var(--redsoft);color:var(--red)} .banner.warn{background:var(--ambsoft);color:var(--amb)}
.page{max-width:860px;margin:0 auto;padding:10px 16px 150px;animation:rise .28s ease-out}
@keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.pt{font-size:2rem;line-height:1.08}
.sub{color:var(--mut);margin-top:4px}
.ph-head{margin:8px 0 16px}
.ph-head.row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
section{margin-top:28px}
.sec-h{display:flex;align-items:center;gap:8px;margin-bottom:10px}
.sec-h h2{font-size:1.2rem;flex:1}
.count{background:var(--red);color:#fff;border-radius:99px;font-size:.75rem;font-weight:700;min-width:22px;height:22px;display:grid;place-items:center;padding:0 7px}
.link{color:var(--pri);font-weight:600;font-size:.9rem}
.link.small{font-size:.82rem;margin-top:10px;display:inline-block}
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:16px;display:block;width:100%}
.card.flush{padding:4px 0;overflow:hidden}
.stack{display:grid;gap:10px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--pri);color:var(--onpri)!important;border-radius:14px;padding:11px 18px;font-weight:600;min-height:46px;white-space:nowrap;transition:transform .12s}
.btn:active:not(:disabled){transform:scale(.97)}
.btn:disabled{opacity:.4;cursor:not-allowed}
.btn.wide{width:100%;margin-bottom:10px}
.btn.sm{min-height:36px;padding:6px 13px;font-size:.88rem;border-radius:11px}
.btn.ghost{background:transparent;border:1px solid var(--line);color:var(--ink)!important}
.btn.danger{background:var(--redsoft);color:var(--red)!important}
.addrow{margin-top:14px}
.seg{display:inline-flex;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:4px;margin-bottom:16px;max-width:100%}
.seg button{padding:8px 18px;border-radius:10px;font-weight:600;color:var(--mut);white-space:nowrap}
.seg button.on{background:var(--pri);color:var(--onpri)}
/* hero */
.hero{position:relative;overflow:hidden;color:#fff;border-radius:28px;padding:22px 20px 20px;background-color:var(--deep);background-image:${RIDGES};margin-bottom:14px}
.hello{font-size:.88rem;opacity:.78}
.hero-n{font-size:clamp(2rem,8vw,2.9rem);line-height:1.02;margin:10px 0 8px;font-weight:700}
.hero-n em{font-style:normal;font-family:Figtree,system-ui,sans-serif;font-weight:500;font-size:.4em;opacity:.85;letter-spacing:0;display:block;margin-top:4px}
.hero-s{font-size:.95rem;color:#F4D98B;font-weight:500}
.hero-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:20px}
@media(min-width:700px){.hero-stats{grid-template-columns:repeat(4,1fr)}}
.hero-stats>div{background:rgba(255,255,255,.1);border-radius:16px;padding:11px 13px;backdrop-filter:blur(2px)}
.hero-stats small{display:block;font-size:.76rem;opacity:.75}
.hero-stats b{display:block;font-family:"Bricolage Grotesque",Figtree,sans-serif;font-size:1.3rem;line-height:1.2}
.hero-stats b.neg{color:#FFC9BD}
.hero-stats i{font-style:normal;font-size:.74rem;opacity:.75}
.kgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 14px}
@media(min-width:700px){.kgrid{grid-template-columns:repeat(4,1fr)}}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:13px 14px}
.kl{font-size:.8rem;color:var(--mut)}
.kv{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-weight:700;font-size:1.45rem;line-height:1.15;margin-top:2px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.kv.neg,.cv.neg{color:var(--red)}
.ks{font-size:.78rem;color:var(--mut);margin-top:2px}
.demo{display:flex;gap:12px;align-items:center;justify-content:space-between;background:var(--goldsoft);border-radius:16px;padding:12px 14px;margin-bottom:14px;font-size:.9rem}
.quick{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.quick.two{grid-template-columns:1fr 1fr;margin:14px 0}
.quick button{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:12px 6px;display:flex;flex-direction:column;align-items:center;gap:8px;font-weight:600;font-size:.86rem;text-align:center;transition:transform .12s,border-color .12s}
.quick button span{width:42px;height:42px;border-radius:14px;background:var(--soft);color:var(--pri);display:grid;place-items:center}
.quick button:hover{border-color:var(--pri)} .quick button:active{transform:scale(.97)}
.ok-card{display:flex;gap:10px;align-items:center;background:var(--soft);color:var(--pri);border-radius:16px;padding:14px;font-weight:500}
.attn{display:flex;gap:12px;align-items:center;background:var(--card);border:1px solid var(--line);border-left-width:5px;border-radius:16px;padding:12px}
.attn.lv0{border-left-color:var(--red)} .attn.lv1{border-left-color:var(--gold)} .attn.lv2{border-left-color:var(--pri)}
.ai{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;flex:none;background:var(--soft);color:var(--pri)}
.lv0 .ai{background:var(--redsoft);color:var(--red)} .lv1 .ai{background:var(--ambsoft);color:var(--amb)}
.at{flex:1;min-width:0} .at b{display:block} .at p{font-size:.86rem;color:var(--mut)}
@media(max-width:520px){.attn{flex-wrap:wrap}.attn .btn{margin-left:50px}}
/* timeline */
.tl{display:grid;gap:12px}
.tl-axis{position:relative;height:18px;font-size:.74rem;color:var(--mut)}
.tl-axis span{position:absolute;transform:translateX(-50%);white-space:nowrap}
.tl-axis .tl-now{color:var(--red);font-weight:700}
.tl-row{display:block;width:100%;border-radius:10px}
.tl-lab{display:flex;justify-content:space-between;gap:8px;font-size:.88rem;margin-bottom:4px}
.tl-lab span{color:var(--mut);font-size:.8rem}
.tl-lane{position:relative;height:24px;background:var(--bg);border-radius:8px;overflow:hidden}
.tl-tick{position:absolute;top:0;bottom:0;width:1px;background:var(--line);text-decoration:none}
.tl-today{position:absolute;top:0;bottom:0;width:2px;background:var(--red);z-index:2;text-decoration:none}
.tl-bar{position:absolute;top:4px;bottom:4px;display:flex;border-radius:6px;overflow:hidden;gap:1px}
.tl-bar i{display:block}
/* cycle bar + ring */
.cb{position:relative;margin:14px 0 4px}
.cb-track{display:flex;gap:2px;height:10px;border-radius:99px;overflow:hidden}
.cb.big .cb-track{height:16px}
.cb-track i{display:block}
.cb-dot{position:absolute;top:50%;width:18px;height:18px;border-radius:50%;background:var(--card);border:4px solid var(--ink);transform:translate(-50%,-50%)}
.cb.big .cb-dot{width:24px;height:24px}
.ring{position:relative;flex:none}
.ring svg{display:block}
.ring-c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;color:var(--mut)}
.ring-c b{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-size:1.2rem;color:var(--ink)}
.ring-c small{font-size:.62rem;margin-top:2px}
.fcard{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:16px;width:100%;display:block;transition:border-color .12s,transform .12s}
.fcard:hover{border-color:var(--pri)} .fcard:active{transform:scale(.99)}
.fc-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.fcard .fc-top{align-items:center}
.fc-m{flex:1;min-width:0} .fc-m h3{font-size:1.2rem} .fc-m .badge{margin-top:6px}
.chev{color:var(--mut);flex:none}
.fc-top h3{font-size:1.15rem}
.fc-top .r{text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.fc-top .big{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-size:1.25rem}
.big-stage{font-size:1.5rem!important}
.badge{display:inline-block;padding:3px 11px;border-radius:99px;font-size:.78rem;font-weight:600;background:color-mix(in srgb,var(--bc) 20%,var(--card));color:var(--ink);border:1px solid color-mix(in srgb,var(--bc) 55%,transparent);white-space:nowrap}
.fc-foot{display:flex;justify-content:space-between;gap:8px;font-size:.84rem;color:var(--mut);margin-top:8px;flex-wrap:wrap}
.back{display:inline-flex;align-items:center;gap:4px;color:var(--mut);font-weight:600;margin:6px 0;padding:6px 0}
.dates{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}
.dates small{display:block;font-size:.76rem;color:var(--mut)} .dates b{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-size:1.1rem}
.tip{display:flex;gap:8px;align-items:flex-start;margin-top:14px;padding:10px 12px;background:var(--goldsoft);border-radius:14px;font-size:.88rem}
.tip svg{flex:none;margin-top:2px}
.gs{display:flex;align-items:center;gap:10px;padding:11px 16px;border-bottom:1px solid var(--line);font-size:.92rem;flex-wrap:wrap}
.gs:last-child{border-bottom:0}
.gs i{width:12px;height:12px;border-radius:4px;flex:none}
.gs span{margin-left:auto;color:var(--mut)}
.gs.now{background:var(--soft)} .gs em{font-style:normal;font-size:.72rem;font-weight:700;background:var(--pri);color:var(--onpri);padding:1px 8px;border-radius:99px}
.hint{font-size:.8rem;color:var(--mut);margin-top:6px} .hint.c{text-align:center;margin:0 0 10px}
/* activity list */
.act{display:flex;gap:12px;align-items:flex-start;width:100%;padding:12px 16px;border-bottom:1px solid var(--line)}
.act:last-child{border-bottom:0}
.act:not(:disabled):hover{background:var(--soft)}
.act-i{--ac:#1E5B45;width:40px;height:40px;border-radius:13px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--ac) 16%,var(--card));color:color-mix(in srgb,var(--ac) 70%,var(--ink))}
.act-t{flex:1;min-width:0} .act-t b{display:block} .act-t p{font-size:.88rem;color:var(--mut);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.act-t small{color:var(--mut);font-size:.78rem}
.act-c{font-weight:600;white-space:nowrap}
.daysec{margin-top:6px}
.day{font-weight:700;margin:18px 0 8px;font-family:"Bricolage Grotesque",Figtree,sans-serif;display:flex;gap:10px;align-items:baseline}
.day span{font-family:Figtree,sans-serif;font-weight:400;color:var(--mut);font-size:.82rem}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chips.scroll{flex-wrap:nowrap;overflow-x:auto;padding-bottom:8px;margin:0 -16px 6px;padding-left:16px;padding-right:16px;scrollbar-width:none}
.chip{border:1px solid var(--line);background:var(--card);border-radius:99px;padding:8px 14px;font-weight:500;white-space:nowrap;min-height:38px;display:inline-flex;align-items:center}
.chip.on{background:var(--pri);color:var(--onpri);border-color:var(--pri)}
.chip.on .dot{box-shadow:0 0 0 2px rgba(255,255,255,.7)}
.chip.alt{border-style:dashed;color:var(--pri)}
/* harvest / delivery */
.hv{margin:0;text-align:left}
.gb{display:flex;gap:2px;height:14px;border-radius:99px;overflow:hidden;margin:14px 0 8px}
.gb i{display:block}
.gl{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.8rem;color:var(--mut);margin-top:4px}
.gl i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}
.note-t{margin-top:10px;font-size:.9rem;color:var(--mut)}
.dv{display:grid;gap:12px}
.dv-main{display:block;width:100%}
.lines{margin-top:10px;font-size:.88rem;color:var(--mut)}
.pill{font-size:.76rem;font-weight:600;padding:3px 10px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.pill.paid{background:var(--soft);color:var(--pri);border-color:transparent}
.pill.over{background:var(--redsoft);color:var(--red);border-color:transparent}
.pill.soon{background:var(--ambsoft);color:var(--amb);border-color:transparent}
/* money */
.cash{position:relative;overflow:hidden;background-color:var(--deep);background-image:${RIDGES};color:#fff;border-radius:28px;padding:20px;margin-bottom:14px}
.cash small{opacity:.8}
.cv{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-size:2.6rem;font-weight:700;line-height:1.1;margin:2px 0 12px}
.cash .cv.neg{color:#FFC9BD}
.cash-rows{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:.84rem;opacity:.92}
.cash-rows b{margin-left:4px}
.note{border-left:5px solid var(--gold);background:var(--card);border-radius:0 16px 16px 0;padding:12px 14px;border-top:1px solid var(--line);border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
.note.bad{border-left-color:var(--red)} .note p{font-size:.9rem;color:var(--mut);margin-top:2px}
.split{display:flex;gap:18px;align-items:center;flex-wrap:wrap;justify-content:center}
.legend-col{flex:1;min-width:200px;display:grid;gap:8px;font-size:.9rem}
.legend-col>div{display:flex;align-items:center;gap:9px}
.legend-col i{width:10px;height:10px;border-radius:3px;flex:none}
.legend-col span{flex:1;min-width:0}
.dn1{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-weight:700;font-size:15px;fill:var(--ink)!important}
.brow{margin-bottom:16px}
.bt{display:flex;justify-content:space-between;gap:10px;font-size:.9rem;margin-bottom:5px}
.bt.tot{border-top:1px solid var(--line);padding-top:12px;margin:0}
.bar{position:relative;height:12px;background:var(--soft);border-radius:5px}
.bar .fill{position:absolute;inset:0 auto 0 0;background:var(--pri);border-radius:5px}
.bar .fill.over{background:var(--red)}
.bar .cap{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--ink)}
.ov{font-size:.78rem;color:var(--red);margin-top:4px}
.orow{display:flex;justify-content:space-between;padding:6px 0;font-size:1rem}
.orow b{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-size:1.2rem}
svg text{fill:var(--mut);font-size:11px;font-family:Figtree,system-ui,sans-serif}
.gl-line{stroke:var(--line)}
.empty{text-align:center;padding:36px 20px;display:grid;gap:8px;justify-items:center}
.empty .ei{width:60px;height:60px;border-radius:20px;display:grid;place-items:center;background:var(--soft);color:var(--pri)}
.empty p{color:var(--mut);max-width:34ch}
/* nav */
.bottom{position:fixed;left:0;right:0;bottom:0;z-index:30;display:grid;grid-template-columns:repeat(5,1fr);background:color-mix(in srgb,var(--card) 94%,transparent);backdrop-filter:blur(12px);border-top:1px solid var(--line);padding:6px 4px calc(6px + env(safe-area-inset-bottom))}
.bottom button{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:.72rem;padding:4px 0;color:var(--mut);font-weight:500;text-align:center}
.bottom .pi{width:52px;height:30px;border-radius:99px;display:grid;place-items:center;transition:background .15s}
.bottom button.on{color:var(--pri);font-weight:700}
.bottom button.on .pi{background:var(--soft)}
.fab{position:fixed;right:16px;bottom:88px;z-index:31;display:flex;align-items:center;gap:6px;background:var(--gold);color:#2A2108!important;border-radius:99px;padding:14px 20px 14px 16px;font-weight:700;box-shadow:0 8px 24px rgba(20,30,20,.28);transition:transform .12s}
.fab:active{transform:scale(.95)}
@media(min-width:900px){
  .bottom{display:none}
  .rail{display:flex;flex-direction:column;gap:24px;width:240px;flex:none;position:sticky;top:0;height:100vh;padding:22px 14px;border-right:1px solid var(--line)}
  .rail nav{display:grid;gap:4px}
  .ni{display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:14px;font-weight:600;color:var(--mut)}
  .ni:hover{background:var(--soft)} .ni.on{background:var(--pri);color:var(--onpri)}
  .brand.m{display:none}
  .fab{bottom:28px;right:28px}
  .page{padding-bottom:100px}
}
/* sheet */
.scrim{position:fixed;inset:0;z-index:50;background:rgba(10,20,15,.5);display:flex;align-items:flex-end;justify-content:center;animation:fade .18s ease-out}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes up{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}
.sheet{background:var(--card);color:var(--ink);width:100%;max-width:600px;max-height:94vh;display:flex;flex-direction:column;border-radius:28px 28px 0 0;box-shadow:0 -10px 40px rgba(0,0,0,.25);animation:up .24s cubic-bezier(.2,.8,.2,1)}
.grab{width:40px;height:4px;border-radius:99px;background:var(--line);margin:8px auto 0}
@media(min-width:700px){.scrim{align-items:center}.sheet{border-radius:28px;max-height:90vh}.grab{display:none}}
@media(prefers-reduced-motion:reduce){.sheet,.scrim,.page{animation:none}}
.sheet-h{display:flex;align-items:center;justify-content:space-between;padding:10px 12px 6px 22px}
.sheet-h h2{font-size:1.3rem}
.sheet-b{overflow-y:auto;padding:4px 22px 22px;flex:1}
.sheet-f{padding:12px 22px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--line)}
.sheet-f .btn:last-child{margin-bottom:0}
.fld{margin-top:16px}
.fld.slim{margin:0 0 4px}
.fld>label{display:block;font-size:.84rem;font-weight:600;color:var(--mut);margin-bottom:6px}
.yf input[type=text],.yf input[type=number],.yf input[type=date],.yf input:not([type]),.yf select,.yf textarea{width:100%;min-height:48px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:10px 13px;font:inherit}
.yf textarea{resize:vertical}
.yf input:focus,.yf select:focus,.yf textarea:focus{border-color:var(--pri)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.types{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.types button{border:1px solid var(--line);border-radius:16px;padding:10px 4px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:.78rem;font-weight:500;text-align:center;min-height:68px;background:var(--bg);transition:transform .1s}
.types button:active{transform:scale(.96)}
.types button.on{border-color:var(--pri);background:var(--soft);color:var(--pri);font-weight:700}
.menu{display:grid;gap:8px;margin-top:6px}
.menu.tight{margin:0 0 6px}
.menu button{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:18px;padding:12px;width:100%}
.menu button>div:nth-child(2){flex:1} .menu small{display:block;color:var(--mut);font-size:.8rem}
.menu button:hover{border-color:var(--pri)}
.gin{display:grid;gap:8px}
.gr{display:grid;grid-template-columns:10px 1fr 96px 14px;align-items:center;gap:10px;background:var(--bg);border-radius:16px;padding:8px 12px}
.gr.two-in{grid-template-columns:10px 1fr 76px 88px}
.gr>i{width:10px;height:34px;border-radius:4px}
.gr b{display:block;font-size:.92rem} .gr small{color:var(--mut);font-size:.75rem}
.gr input{min-height:40px!important;padding:6px 8px!important;text-align:right}
.live{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px;background:var(--soft);border-radius:16px;padding:12px}
.live small{display:block;font-size:.74rem;color:var(--mut)} .live b{font-family:"Bricolage Grotesque",Figtree,sans-serif;font-size:1.1rem}
.check{display:flex;gap:10px;align-items:center;margin-top:16px;font-size:.92rem}
.check input{width:20px;height:20px;accent-color:var(--pri)}
.photo-btn{display:flex;align-items:center;justify-content:center;gap:8px;border:1.5px dashed var(--line);border-radius:16px;padding:16px;color:var(--pri);font-weight:600;cursor:pointer}
.photo-btn input{display:none}
.ph{display:grid;gap:8px;justify-items:start} .ph img,.big-photo{max-width:100%;max-height:260px;border-radius:16px;display:block}
.big-photo{margin-top:12px}
.dl{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;margin:8px 0}
.dl dt{color:var(--mut)} .dl dd{margin:0;text-align:right}
/* editors */
.erows{display:grid;gap:8px;margin-top:12px}
.erow{display:grid;grid-template-columns:12px 1fr 92px auto auto;gap:8px;align-items:center}
@media(max-width:480px){.erow{grid-template-columns:12px 1fr 78px auto}.erow .ud{display:none}}
.erow input{min-height:44px!important}
.erow .amt{text-align:right}
.ud{display:grid}
.ud button{width:28px;height:22px;display:grid;place-items:center;color:var(--mut);border-radius:6px}
.ud button:disabled{opacity:.25}
.rm{background:var(--redsoft);border-radius:16px;padding:12px;margin:6px 0;display:grid;gap:10px;font-size:.88rem}
.rm select{background:var(--card)!important}
.tcard{border:1px solid var(--line);border-radius:18px;overflow:hidden}
.trow{display:flex;align-items:center;gap:12px;padding:10px 12px;width:100%}
.trow b{flex:1}
.tedit{padding:0 14px 14px;border-top:1px solid var(--line);display:grid;gap:0}
.tedit .btn{margin-top:14px}
.icons{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.icons button{height:44px;border:1px solid var(--line);border-radius:12px;display:grid;place-items:center;background:var(--bg)}
.icons button.on{border-color:var(--pri);background:var(--soft);color:var(--pri)}
.grow2{display:flex;gap:12px;align-items:stretch;background:var(--bg);border-radius:16px;padding:10px 12px}
.grow2>i{width:10px;border-radius:4px;flex:none}
.grow2>div{flex:1;display:grid;gap:6px}
.sm-in{min-height:38px!important;font-size:.88rem}
.toast{position:fixed;left:50%;transform:translateX(-50%);bottom:96px;z-index:60;background:var(--ink);color:var(--bg);padding:12px 16px;border-radius:16px;display:flex;gap:16px;align-items:center;max-width:92vw;box-shadow:0 8px 24px rgba(0,0,0,.3);animation:rise .2s ease-out}
.toast button{color:var(--gold);font-weight:700}
@media(min-width:900px){.toast{bottom:32px}}
@media(max-width:380px){.types{grid-template-columns:repeat(2,1fr)}.two{grid-template-columns:1fr}}
`;
