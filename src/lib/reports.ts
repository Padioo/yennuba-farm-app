import { addDays, diff, iso, parse, today, sumBy, dVal, dTons, dDue, GKEYS, SKEYS, cycle, typeOfIn, pad } from "./model";

/* =====================================================================
   Report periods + aggregation
   A report covers [start, end] inclusive. The current period ends today
   (period "to date"); past periods are complete.
   ===================================================================== */

export type PeriodKind = "weekly" | "biweekly" | "monthly" | "quarterly" | "yearly";

export const PERIODS: [PeriodKind, string, string][] = [
  ["weekly", "Weekly", "Week"],
  ["biweekly", "Bi-weekly", "Fortnight"],
  ["monthly", "Monthly", "Month"],
  ["quarterly", "Quarterly", "Quarter"],
  ["yearly", "Yearly", "Year"],
];

const EPOCH_MONDAY = "2024-01-01"; // anchors bi-weekly periods so they are stable

const mondayOf = (s: string) => {
  const d = parse(s);
  const dow = (d.getDay() + 6) % 7; // Mon = 0
  return addDays(s, -dow);
};
const monthStart = (y: number, m: number) => iso(new Date(y, m, 1, 12));
const monthEnd = (y: number, m: number) => iso(new Date(y, m + 1, 0, 12));
const fmtD = (s: string, o: Intl.DateTimeFormatOptions) => parse(s).toLocaleDateString("en-GB", o);

export function periodRange(kind: PeriodKind, offset: number, ref = today()) {
  let start: string, end: string;
  if (kind === "weekly") {
    start = addDays(mondayOf(ref), offset * 7);
    end = addDays(start, 6);
  } else if (kind === "biweekly") {
    const n = Math.floor(diff(mondayOf(ref), EPOCH_MONDAY) / 14);
    start = addDays(EPOCH_MONDAY, (n + offset) * 14);
    end = addDays(start, 13);
  } else if (kind === "monthly") {
    const d = parse(ref);
    const m = d.getMonth() + offset;
    start = monthStart(d.getFullYear(), m);
    end = monthEnd(d.getFullYear(), m);
  } else if (kind === "quarterly") {
    const d = parse(ref);
    const q = Math.floor(d.getMonth() / 3) + offset;
    start = monthStart(d.getFullYear(), q * 3);
    end = monthEnd(d.getFullYear(), q * 3 + 2);
  } else {
    const y = parse(ref).getFullYear() + offset;
    start = `${y}-01-01`;
    end = `${y}-12-31`;
  }
  const t = today();
  const toDate = start <= t && end >= t;
  return { start, end, toDate, future: start > t, label: periodLabel(kind, start, end) };
}

export function periodLabel(kind: PeriodKind, start: string, end: string) {
  const s = parse(start);
  if (kind === "monthly") return fmtD(start, { month: "long", year: "numeric" });
  if (kind === "quarterly") return `Q${Math.floor(s.getMonth() / 3) + 1} ${s.getFullYear()}`;
  if (kind === "yearly") return `${s.getFullYear()}`;
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const a = fmtD(start, sameMonth ? { day: "numeric" } : sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  const b = fmtD(end, { day: "numeric", month: "short", year: "numeric" });
  return `${a} – ${b}`;
}

export function relativeName(kind: PeriodKind, offset: number) {
  const unit = PERIODS.find((p) => p[0] === kind)[2].toLowerCase();
  if (offset === 0) return `This ${unit}`;
  if (offset === -1) return `Last ${unit}`;
  return offset < 0 ? `${-offset} ${unit}s ago` : `In ${offset} ${unit}s`;
}

/* chart buckets inside a period */
function buckets(kind: PeriodKind, start: string, end: string) {
  const out: { key: string; label: string; start: string; end: string }[] = [];
  if (kind === "weekly" || kind === "biweekly") {
    for (let d = start; d <= end; d = addDays(d, 1)) {
      out.push({ key: d, start: d, end: d, label: kind === "weekly" ? fmtD(d, { weekday: "short" }) : fmtD(d, { day: "numeric" }) });
    }
  } else if (kind === "monthly" || kind === "quarterly") {
    let d = start;
    while (d <= end) {
      const e = addDays(mondayOf(d), 6) < end ? addDays(mondayOf(d), 6) : end;
      out.push({ key: d, start: d, end: e, label: fmtD(d, { day: "numeric", month: "short" }) });
      d = addDays(e, 1);
    }
  } else {
    const y = parse(start).getFullYear();
    for (let m = 0; m < 12; m++) out.push({ key: `${y}-${pad(m + 1)}`, start: monthStart(y, m), end: monthEnd(y, m), label: fmtD(monthStart(y, m), { month: "short" }) });
  }
  return out;
}

const inR = (d: string, a: string, b: string) => !!d && d >= a && d <= b;

export function totals(s: any, start: string, end: string) {
  const acts = s.acts.filter((a) => inR(a.date, start, end));
  const hv = s.harvests.filter((h) => inR(h.date, start, end));
  const dl = s.deliveries.filter((x) => inR(x.date, start, end));
  const paidIn = s.deliveries.filter((x) => inR(x.paid, start, end));
  const cap = s.capital.filter((c) => inR(c.date, start, end));
  const gross = sumBy(hv, (h) => sumBy(GKEYS, (k) => +h.grades[k]));
  const marketable = sumBy(hv, (h) => sumBy(SKEYS, (k) => +h.grades[k]));
  return {
    acts, hv, dl, paidIn, cap,
    spent: sumBy(acts, (a) => +a.cost),
    invoiced: sumBy(dl, dVal),
    received: sumBy(paidIn, dVal),
    capitalIn: sumBy(cap, (c) => +c.amount),
    gross, marketable,
    deliveredT: sumBy(dl, dTons),
    jobs: acts.length,
    workerDays: sumBy(acts, (a) => +a.workers),
  };
}

/** cash balance at the end of a given day (all time up to that date) */
export function balanceAt(s: any, day: string) {
  const ins = sumBy(s.capital.filter((c) => c.date <= day), (c) => +c.amount) + sumBy(s.deliveries.filter((x) => x.paid && x.paid <= day), dVal);
  const outs = sumBy(s.acts.filter((a) => a.date <= day), (a) => +a.cost);
  return ins - outs;
}

export function pctChange(cur: number, prev: number) {
  if (!prev && !cur) return 0;
  if (!prev) return null; // new activity, no base to compare
  return (cur - prev) / Math.abs(prev);
}

export function buildReport(s: any, kind: PeriodKind, offset: number) {
  const p = periodRange(kind, offset);
  const pp = periodRange(kind, offset - 1);
  const t = today();
  // a "to date" period is compared with the same number of days of the previous one
  const effEnd = p.toDate ? t : p.end;
  const span = diff(effEnd, p.start);
  const ppEnd = p.toDate ? (addDays(pp.start, span) < pp.end ? addDays(pp.start, span) : pp.end) : pp.end;
  const cur = totals(s, p.start, effEnd);
  const prev = totals(s, pp.start, ppEnd);

  const bk = buckets(kind, p.start, p.end).map((b) => {
    const live = b.start <= t;
    const tt = totals(s, b.start, b.end);
    return { ...b, live, spent: tt.spent, invoiced: tt.invoiced, received: tt.received + tt.capitalIn, balance: live ? balanceAt(s, b.end < t ? b.end : t) : null };
  });

  // spend by category
  const byCat = s.cats.map((c, i) => ({ id: c.id, idx: i, name: c.name, v: sumBy(cur.acts.filter((a) => a.cat === c.id), (a) => +a.cost), budget: +c.budget || 0 }));
  const uncat = sumBy(cur.acts.filter((a) => !s.cats.some((c) => c.id === a.cat)), (a) => +a.cost);
  if (uncat > 0) byCat.push({ id: "_u", idx: -1, name: "Uncategorised", v: uncat, budget: 0 });

  // work by type
  const typeMap = new Map();
  cur.acts.forEach((a) => {
    const ty = typeOfIn(s, a.type);
    const r = typeMap.get(ty.id) || { id: ty.id, name: ty.name, ic: ty.ic, n: 0, cost: 0, workers: 0 };
    r.n++; r.cost += +a.cost || 0; r.workers += +a.workers || 0;
    typeMap.set(ty.id, r);
  });
  const byType = [...typeMap.values()].sort((a, b) => b.n - a.n);

  // field status as at the end of the period
  const asAt = effEnd;
  const byField = s.fields.map((f) => {
    const c = cycle(f, asAt);
    const fa = cur.acts.filter((a) => a.fieldId === f.id);
    const fh = cur.hv.filter((h) => h.fieldId === f.id);
    return { f, c, jobs: fa.length, spent: sumBy(fa, (a) => +a.cost), harvested: sumBy(fh, (h) => sumBy(GKEYS, (k) => +h.grades[k])), last: fa.map((a) => a.date).sort().pop() || null };
  });

  // buyers
  const buyerMap = new Map();
  cur.dl.forEach((x) => {
    const r = buyerMap.get(x.buyer) || { buyer: x.buyer, loads: 0, t: 0, v: 0, unpaid: 0 };
    r.loads++; r.t += dTons(x); r.v += dVal(x); if (!x.paid) r.unpaid += dVal(x);
    buyerMap.set(x.buyer, r);
  });
  const byBuyer = [...buyerMap.values()].sort((a, b) => b.v - a.v);

  const grades = Object.fromEntries(GKEYS.map((k) => [k, sumBy(cur.hv, (h) => +h.grades[k])]));
  const outstanding = sumBy(s.deliveries.filter((x) => x.date <= effEnd && (!x.paid || x.paid > effEnd)), dVal);
  const overdue = sumBy(s.deliveries.filter((x) => x.date <= effEnd && (!x.paid || x.paid > effEnd) && dDue(x) < effEnd), dVal);

  return {
    kind, offset, ...p, effEnd, prevLabel: pp.label, days: span + 1,
    cur, prev, buckets: bk, byCat, byType, byField, byBuyer, grades, outstanding, overdue,
    openBal: balanceAt(s, addDays(p.start, -1)),
    closeBal: balanceAt(s, effEnd),
  };
}

export type Report = ReturnType<typeof buildReport>;

/** short plain-language highlights for stakeholders */
export function highlights(r: Report, s: any, fmt: (n: number) => string) {
  const out: { tone: "good" | "warn" | "bad" | "info"; text: string }[] = [];
  const { cur, prev } = r;
  const per = r.kind === "yearly" ? "year" : r.kind === "quarterly" ? "quarter" : r.kind === "monthly" ? "month" : r.kind === "biweekly" ? "fortnight" : "week";
  const ch = pctChange(cur.spent, prev.spent);
  if (cur.spent > 0) {
    const top = [...r.byCat].sort((a, b) => b.v - a.v)[0];
    const share = top && cur.spent ? Math.round((top.v / cur.spent) * 100) : 0;
    let line = `${fmt(cur.spent)} was spent this ${per}`;
    if (ch !== null && prev.spent > 0) line += `, ${Math.abs(Math.round(ch * 100))}% ${ch >= 0 ? "more" : "less"} than the previous ${per}`;
    if (top && top.v > 0) line += `. ${top.name} took the biggest share (${share}%).`;
    else line += ".";
    out.push({ tone: ch !== null && ch > 0.25 ? "warn" : "info", text: line });
  } else out.push({ tone: "info", text: `No costs were logged this ${per}.` });
  if (cur.jobs > 0) {
    const topT = r.byType[0];
    out.push({ tone: "info", text: `${cur.jobs} ${cur.jobs === 1 ? "job was" : "jobs were"} logged${cur.workerDays ? ` using ${cur.workerDays} worker-days` : ""}. Most common: ${topT.name.toLowerCase()} (${topT.n}).` });
  }
  if (cur.gross > 0) out.push({ tone: "good", text: `${Math.round(cur.gross * 10) / 10} t harvested, ${Math.round((cur.marketable / cur.gross) * 100)}% of it sellable.` });
  if (cur.invoiced > 0) out.push({ tone: "good", text: `${fmt(cur.invoiced)} invoiced to buyers for ${Math.round(cur.deliveredT * 10) / 10} t delivered.` });
  if (cur.received > 0) out.push({ tone: "good", text: `${fmt(cur.received)} received from buyers.` });
  if (r.overdue > 0) out.push({ tone: "bad", text: `${fmt(r.overdue)} from buyers is overdue at the end of the period.` });
  const ready = r.byField.filter((x) => x.c.state === "ready");
  if (ready.length) out.push({ tone: "warn", text: `${ready.map((x) => x.f.name).join(", ")} ${ready.length === 1 ? "is" : "are"} ready to harvest.` });
  const over = s.cats.filter((c) => +c.budget > 0 && sumBy(s.acts.filter((a) => a.cat === c.id && a.date <= r.effEnd), (a) => +a.cost) > +c.budget);
  if (over.length) out.push({ tone: "bad", text: `Over budget for the season: ${over.map((c) => c.name).join(", ")}.` });
  return out;
}
