import { addDays, today, sumBy, cycle, dVal, dTons, GKEYS, SKEYS, typeOfIn, parse, fmtDate, diff } from "./model";
import { periodRange, totals, balanceAt, PeriodKind } from "./reports";

/* =====================================================================
   Derived figures for the module pages. Everything here is computed from
   the records the farm has logged; nothing is estimated unless the name
   says so (expected*, target*), and those use the farm's own settings.
   ===================================================================== */

export const TREND_N: Record<PeriodKind, number> = { weekly: 12, biweekly: 10, monthly: 12, quarterly: 8, yearly: 5 };

/** revenue / spend / cash for the last N periods (the current one runs to today) */
export function trend(s: any, kind: PeriodKind, n = TREND_N[kind]) {
  const t = today();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = periodRange(kind, -i);
    const end = p.end > t ? t : p.end;
    const tt = totals(s, p.start, end);
    const d0 = parse(p.start);
    const label =
      kind === "yearly" ? String(d0.getFullYear())
      : kind === "quarterly" ? `Q${Math.floor(d0.getMonth() / 3) + 1} ’${String(d0.getFullYear()).slice(2)}`
      : kind === "monthly" ? d0.toLocaleDateString("en-GB", { month: "short" })
      : fmtDate(p.start);
    out.push({
      key: p.start, label, tipLabel: p.label + (p.toDate ? " (to date)" : ""),
      revenue: tt.invoiced, expenses: tt.spent, received: tt.received + tt.capitalIn,
      net: tt.received - tt.spent, cash: balanceAt(s, end), workers: tt.workerDays, jobs: tt.jobs,
    });
  }
  return out;
}

/** season production against the farm's own yield target */
export function production(s: any, d: any) {
  const t = today();
  const target = +s.meta.yieldTarget || 0;
  const rows = s.fields.map((f) => {
    const c = cycle(f, t);
    const hv = s.harvests.filter((h) => h.fieldId === f.id);
    const gross = sumBy(hv, (h) => sumBy(GKEYS, (k) => +h.grades[k]));
    const mkt = sumBy(hv, (h) => sumBy(SKEYS, (k) => +h.grades[k]));
    return { f, c, gross, mkt, target: f.area * target, yieldPer: f.area ? gross / f.area : 0 };
  });
  const active = rows.filter((r) => r.c.state !== "planned");
  const seasonTarget = sumBy(active, (r) => r.target);
  const harvestedRows = rows.filter((r) => r.gross > 0);
  const hvTarget = sumBy(harvestedRows, (r) => r.target);
  const growing = rows.filter((r) => r.c.state === "growing" || r.c.state === "ready");
  const expectedMore = sumBy(growing, (r) => r.target);
  return {
    rows, seasonTarget, expectedMore, target,
    achieved: d.gross,
    pctOfSeason: seasonTarget ? d.gross / seasonTarget : 0,
    vsTarget: hvTarget ? d.gross / hvTarget : null, // harvested fields only
    yieldPer: d.hvArea ? d.gross / d.hvArea : 0,
    sellable: d.gross ? d.marketable / d.gross : 0,
  };
}

/** produce in store by grade, and every movement in and out */
export function stock(s: any) {
  const byGrade = s.grades.map((g) => {
    const inT = sumBy(s.harvests, (h) => +h.grades[g.k] || 0);
    const outT = sumBy(s.deliveries, (x) => sumBy(x.lines.filter((l) => l.g === g.k), (l) => +l.t || 0));
    return { ...g, inT, outT, sellable: SKEYS.includes(g.k) };
  });
  const gateRejects = sumBy(s.deliveries, (x) => +x.rejected || 0);
  const moves = [];
  s.harvests.forEach((h) => {
    const f = s.fields.find((x) => x.id === h.fieldId);
    moves.push({ id: h.id, date: h.date, kind: "in", label: `Harvest · ${f ? f.name : "Removed field"}`, t: sumBy(SKEYS, (k) => +h.grades[k] || 0), note: `${Math.round(sumBy(GKEYS, (k) => +h.grades[k] || 0) * 10) / 10} t dug, sellable sizes added to store` });
  });
  s.deliveries.forEach((x) => {
    moves.push({ id: x.id, date: x.date, kind: "out", label: `Delivery · ${x.buyer}`, t: -(dTons(x) + (+x.rejected || 0)), note: x.rejected ? `${dTons(x)} t accepted, ${x.rejected} t rejected at the gate` : `${dTons(x)} t accepted`, value: dVal(x) });
  });
  moves.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === "in" ? -1 : 1));
  let bal = 0;
  moves.forEach((m) => { bal += m.t; m.bal = bal; });
  return { byGrade, gateRejects, moves: moves.reverse() };
}

const INPUT_RX = /seed|plant|fert|protect|spray|chem|herb|pest|fung/i;
/** inputs applied in the field, read from the activity log */
export function inputs(s: any) {
  const inputCats = new Set(s.cats.filter((c) => INPUT_RX.test(c.name) || ["seed", "fert", "prot"].includes(c.id)).map((c) => c.id));
  const map = new Map();
  s.acts.forEach((a) => {
    const ty = typeOfIn(s, a.type);
    if (!inputCats.has(a.cat) && !INPUT_RX.test(ty.name)) return;
    const r = map.get(ty.id) || { id: ty.id, name: ty.name, ic: ty.ic, n: 0, cost: 0, fields: new Set(), last: "", lastNote: "" };
    r.n++; r.cost += +a.cost || 0;
    if (a.fieldId) r.fields.add(a.fieldId);
    if (a.date > r.last) { r.last = a.date; r.lastNote = a.note || ""; }
    map.set(ty.id, r);
  });
  return [...map.values()].sort((a, b) => b.cost - a.cost);
}

/** crew sizes logged with each job, grouped */
export function workforce(s: any) {
  const t = today();
  const crewActs = s.acts.filter((a) => +a.workers > 0);
  const byType = new Map();
  const byField = new Map();
  crewActs.forEach((a) => {
    const ty = typeOfIn(s, a.type);
    const r = byType.get(ty.id) || { id: ty.id, name: ty.name, v: 0, jobs: 0 };
    r.v += +a.workers; r.jobs++;
    byType.set(ty.id, r);
    const fk = a.fieldId || "_farm";
    const f = s.fields.find((x) => x.id === a.fieldId);
    const q = byField.get(fk) || { id: fk, name: f ? f.name : "Whole farm", v: 0 };
    q.v += +a.workers;
    byField.set(fk, q);
  });
  const last30 = crewActs.filter((a) => diff(t, a.date) < 30 && a.date <= t);
  const busiest = new Map();
  last30.forEach((a) => busiest.set(a.date, (busiest.get(a.date) || 0) + +a.workers));
  const peak = [...busiest.entries()].sort((a, b) => b[1] - a[1])[0] || null;
  return {
    byType: [...byType.values()].sort((a, b) => b.v - a.v),
    byField: [...byField.values()].sort((a, b) => b.v - a.v),
    recent: [...crewActs].sort((a, b) => b.date.localeCompare(a.date)),
    avgCrew: crewActs.length ? sumBy(crewActs, (a) => +a.workers) / crewActs.length : 0,
    total: sumBy(crewActs, (a) => +a.workers),
    last30: sumBy(last30, (a) => +a.workers),
    peak,
  };
}

/** work logged in the last `days` days, newest first (the "completed" lane of the task board) */
export const recentlyDone = (s: any, days = 7) => {
  const t = today(), from = addDays(t, -days);
  return s.acts.filter((a) => a.date >= from && a.date <= t).sort((a, b) => b.date.localeCompare(a.date));
};
