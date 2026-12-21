import {
  AlertCircle, AlertTriangle, ArrowRight, ArrowUpRight, ArrowDownRight, BadgeCheck, Ban, Banknote, Bug, CalendarClock, CalendarDays, CalendarX, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Circle, CircleCheck, ClipboardList, CloudRain, Download, Droplets, Eye, FileBarChart, FileDown, Flame, Hammer, HandCoins, Hourglass, Info, Landmark, LayoutDashboard, Leaf, Lightbulb, Loader2, Package, PackageCheck, Pencil, Plus, Printer, Receipt, Scale, Scissors, Search, Settings, Sheet, ShieldCheck, Shovel, SprayCan, Sprout, Star, Sun, Tag, Tractor, Trash2, TrendingUp, Truck, Upload, Users, Wallet, Warehouse, Wrench, X,
  Cloud, CloudSun, CloudFog, CloudDrizzle, CloudLightning, Snowflake, MapPin, Wind, Droplet, Bell, User, LogOut, Sparkles, Thermometer, Navigation, RefreshCw, Clock, Gauge, Layers, ArrowUpDown, Command, CornerDownLeft, Moon, Monitor,
  PanelLeftClose, PanelLeftOpen, LayoutGrid, Boxes, HardHat, ListChecks, Map as MapIcon, BarChart3, Activity, MoreHorizontal, Target, PieChart, ArrowLeftRight, History, Timer, Wheat, CalendarRange, CircleDashed, ArrowDownLeft, Minus, Coins, CheckCheck, Building2, LineChart,
} from "lucide-react";

/* Only the icons the app uses are bundled (keeps the phone download small). */
const ICON_MAP: Record<string, any> = { AlertCircle, AlertTriangle, ArrowRight, ArrowUpRight, ArrowDownRight, BadgeCheck, Ban, Banknote, Bug, CalendarClock, CalendarDays, CalendarX, Camera, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Circle, CircleCheck, ClipboardList, CloudRain, Download, Droplets, Eye, FileBarChart, FileDown, Flame, Hammer, HandCoins, Hourglass, Info, Landmark, LayoutDashboard, Leaf, Lightbulb, Loader2, Package, PackageCheck, Pencil, Plus, Printer, Receipt, Scale, Scissors, Search, Settings, Sheet, ShieldCheck, Shovel, SprayCan, Sprout, Star, Sun, Tag, Tractor, Trash2, TrendingUp, Truck, Upload, Users, Wallet, Warehouse, Wrench, X, Cloud, CloudSun, CloudFog, CloudDrizzle, CloudLightning, Snowflake, MapPin, Wind, Droplet, Bell, User, LogOut, Sparkles, Thermometer, Navigation, RefreshCw, Clock, Gauge, Layers, ArrowUpDown, Command, CornerDownLeft, Moon, Monitor, PanelLeftClose, PanelLeftOpen, LayoutGrid, Boxes, HardHat, ListChecks, Map: MapIcon, BarChart3, Activity, MoreHorizontal, Target, PieChart, ArrowLeftRight, History, Timer, Wheat, CalendarRange, CircleDashed, ArrowDownLeft, Minus, Coins, CheckCheck, Building2, LineChart };

export const KEY = "yennuba-potato-app-v2";
/* ---------- utilities ---------- */
export const Ic = ({ n, s = 20, ...p }: any) => {
  const C = ICON_MAP[n] || Circle;
  return <C size={s} strokeWidth={1.75} aria-hidden="true" {...p} />;
};
export const uid = () => Math.random().toString(36).slice(2, 10);
export const pad = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (a, b) => Math.round((+parse(a) - +parse(b)) / 86400000);
export const fmtDate = (s) => parse(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const fmtLong = (s) => parse(s).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
export const relDay = (s) => {
  const n = diff(today(), s);
  if (n === 0) return "Today";
  if (n === 1) return "Yesterday";
  if (n > 1 && n < 7) return `${n} days ago`;
  return fmtDate(s);
};
export const num2 = (n) => (Math.round(n * 100) / 100).toLocaleString("en-US");
export const tn = (n) => `${(Math.round(n * 10) / 10).toLocaleString("en-US")} t`;
export const sumBy = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
export const kfmt = (n) => (Math.abs(n) >= 1000 ? `${Math.round(n / 100) / 10}k` : `${Math.round(n)}`);
export const HA_PER_ACRE = 0.404686;

/* ---------- crop model ---------- */
export const STAGES = [
  { k: "emerge", name: "Emergence", to: 0.14, c: "#9C7E5C", tip: "Sprouts are pushing through the soil. Keep the soil moist but not wet, and watch for cutworm and late frost." },
  { k: "leaf", name: "Leaf growth", to: 0.32, c: "#7DB45E", tip: "Weed early and build up the ridges. Start your blight spray rhythm." },
  { k: "set", name: "Tuber set", to: 0.45, c: "#3E9A62", tip: "Tubers are forming. Water evenly, because swings in moisture cause cracking and scab." },
  { k: "bulk", name: "Bulking", to: 0.78, c: "#E0AF3A", tip: "This is where yield is made. Keep irrigating steadily and keep up the blight sprays." },
  { k: "mature", name: "Maturing", to: 1, c: "#C27F3B", tip: "Stop nitrogen and plan haulm kill so the skins can set before harvest." },
];
export function cycle(f, t) {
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
export const DEFAULT_CATS = [
  { id: "seed", name: "Seed and planting", budget: 25000 },
  { id: "fert", name: "Fertiliser", budget: 12000 },
  { id: "prot", name: "Crop protection", budget: 9000 },
  { id: "lab", name: "Labour", budget: 10000 },
  { id: "irr", name: "Irrigation", budget: 4000 },
  { id: "mach", name: "Machinery and fuel", budget: 4500 },
  { id: "trans", name: "Transport", budget: 3500 },
  { id: "other", name: "Other", budget: 2000 },
];
export const DEFAULT_TYPES = [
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
export const DEFAULT_GRADES = [
  { k: "large", name: "Large", sub: "55 mm and above" },
  { k: "medium", name: "Medium", sub: "40 to 55 mm" },
  { k: "small", name: "Small", sub: "under 40 mm" },
  { k: "reject", name: "Rejects", sub: "green, damaged or diseased" },
];
export const GCOL = { large: "#14532D", medium: "#22A05A", small: "#8FD3A8", reject: "#B9BDB5" };
export const GKEYS = ["large", "medium", "small", "reject"];
export const SKEYS = ["large", "medium", "small"];
/* Validated categorical order (CVD-safe adjacent pairs). A 9th+ category folds to neutral grey. */
export const CAT_PAL = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const CAT_OTHER = "#9AA19A";
export const ICONS = ["Tractor", "Sprout", "Leaf", "SprayCan", "Bug", "Droplets", "Shovel", "Scissors", "Flame", "Package", "Eye", "Banknote", "Wrench", "Truck", "Users", "Sun", "CloudRain", "Hammer", "Tag", "Star"];
export const ROLES = [["", "Nothing special"], ["spray", "Blight spray (drives spray reminders)"], ["hill", "Hilling (drives hilling reminder)"], ["haulm", "Haulm kill (drives harvest planning)"]];
export const CURRENCIES = [["$", "US dollar ($)"], ["₦", "Nigerian naira (₦)"], ["GH₵ ", "Ghana cedi (GH₵)"], ["KSh ", "Kenyan shilling (KSh)"], ["R ", "South African rand (R)"], ["€", "Euro (€)"], ["£", "British pound (£)"]];
export const VARIETIES = ["Markies", "Panamera", "Santana", "Spunta", "Désirée", "Bellarosa", "Nicola", "Russet Burbank", "Granola"];
export const BASE_META = { farm: "Yennuba Farms", cur: "$", unit: "acre", terms: 14, sprayDays: 10, yieldTarget: 12, fallbackPrice: 300, demo: false, owner: "", loc: { name: "Tamale, Ghana", lat: 9.4008, lon: -0.8393 } };
/** existing saved records may predate the location setting; null means the user turned weather off */
export const locOf = (meta) => (meta.loc === undefined ? BASE_META.loc : meta.loc);

export const baseConfig = () => ({ cats: DEFAULT_CATS.map((c) => ({ ...c })), types: DEFAULT_TYPES.map((t) => ({ ...t })), grades: DEFAULT_GRADES.map((g) => ({ ...g })) });
export const emptyState = (st) => ({ ...st, meta: { ...st.meta, demo: false }, fields: [], acts: [], harvests: [], deliveries: [], capital: [] });

export function seed() {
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
export const dVal = (x) => sumBy(x.lines, (l) => (+l.t || 0) * (+l.price || 0));
export const dTons = (x) => sumBy(x.lines, (l) => +l.t || 0);
export const dDue = (x) => addDays(x.date, +x.terms || 0);
export const typeOfIn = (s, id) => s.types.find((x) => x.id === id) || { id, name: "Other work", ic: "ClipboardList", cat: "", role: "", ph: "" };
export const roleOf = (s, a) => typeOfIn(s, a.type).role;

export function derive(s) {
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

export function attention(s, d, t, fmt) {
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
export function compress(file, max = 720, q = 0.6) {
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
