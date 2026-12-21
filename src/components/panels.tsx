import { useMemo, useState } from "react";
import { Ic, tn, sumBy } from "../lib/model";
import { useApp } from "../context";
import { Panel, Seg, Ring } from "./ui";
import { ComboChart, Donut, StackBar } from "./charts";
import { trend, production } from "../lib/metrics";
import { PeriodKind } from "../lib/reports";

/* =====================================================================
   Composite panels that appear on more than one page.
   ===================================================================== */

export const PERIOD_OPTS: [PeriodKind, string][] = [["weekly", "Week"], ["monthly", "Month"], ["quarterly", "Quarter"], ["yearly", "Year"]];
export const PERIOD_NAME = { weekly: "this week", biweekly: "this fortnight", monthly: "this month", quarterly: "this quarter", yearly: "this year" };
const WINDOW = { weekly: "Last 12 weeks", biweekly: "Last 10 fortnights", monthly: "Last 12 months", quarterly: "Last 8 quarters", yearly: "Last 5 years" };

/** revenue, spend and cash over time, with an optional own period switch */
export function FinancePanel({ kind: kindIn = null, title = "Financial performance" }) {
  const { s, fmt } = useApp();
  const [own, setOwn] = useState<PeriodKind>("monthly");
  const kind = kindIn || own;
  const data = useMemo(() => trend(s, kind), [s, kind]);
  const rev = sumBy(data, (d) => d.revenue), exp = sumBy(data, (d) => d.expenses);
  const cash = data.length ? data[data.length - 1].cash : 0;
  return (
    <Panel title={title} sub={`${WINDOW[kind]} · revenue invoiced, costs logged and cash at each period end`} action={!kindIn && <Seg value={own} onChange={setOwn} options={PERIOD_OPTS} label="Period" />}>
      <div className="ch-sum">
        <div><small><i style={{ background: "var(--c-rev)" }} />Revenue</small><b>{fmt(rev)}</b></div>
        <div><small><i style={{ background: "var(--c-exp)" }} />Expenses</small><b>{fmt(exp)}</b></div>
        <div><small><i className="ln" style={{ background: "var(--c-cash)" }} />Cash now</small><b style={cash < 0 ? { color: "var(--bad)" } : undefined}>{fmt(cash)}</b></div>
      </div>
      <ComboChart key={kind} data={data} fmt={fmt} height={280} label={`Revenue, expenses and cash balance, ${WINDOW[kind].toLowerCase()}`} />
    </Panel>
  );
}

/** donut + table of where the money went, hover shared between both */
export function SpendBreakdown({ title = "Where the money went", sub = "Season to date, by cost category", action = null }) {
  const { s, d, fmt, catColor } = useApp();
  const [hi, setHi] = useState(-1);
  const parts = [...s.cats.map((c) => ({ id: c.id, name: c.name, v: d.byCat[c.id], c: catColor(c.id) })), ...(d.uncat > 0 ? [{ id: "_u", name: "Uncategorised", v: d.uncat, c: "#9AA19A" }] : [])];
  const shown = parts.filter((p) => p.v > 0);
  const rows = shown.map((p, i) => ({ ...p, i })).sort((a, b) => b.v - a.v);
  return (
    <Panel title={title} sub={sub} action={action}>
      {d.cost === 0 ? <p className="mut">No costs logged yet.</p> : (
        <div className="spend-w"><div className="spend">
          <Donut parts={parts} total={d.cost} fmt={fmt} size={184} active={hi} onActive={setHi} />
          <div className="legend-tbl" onMouseLeave={() => setHi(-1)}>
            {rows.map((p) => (
              <div key={p.id} className={hi === p.i ? "hi" : ""} onMouseEnter={() => setHi(p.i)}>
                <i style={{ background: p.c }} /><span>{p.name}</span><b>{fmt(p.v)}</b><em>{Math.round((p.v / d.cost) * 100)}%</em>
              </div>
            ))}
          </div>
        </div></div>
      )}
    </Panel>
  );
}

/** season harvest against target, yield, sellable share and grade mix */
export function ProductionSummary({ action = null }) {
  const { s, d, U, grades } = useApp();
  const p = useMemo(() => production(s, d), [s, d]);
  const gradeTotals = grades.map((g) => ({ name: g.name, c: g.c, v: sumBy(s.harvests, (h) => +h.grades[g.k] || 0) }));
  const pct = p.seasonTarget ? d.gross / p.seasonTarget : 0;
  return (
    <Panel title="Production" sub="Season harvest against your yield target" action={action}>
      <div className="prog-top">
        <Ring pct={pct} size={92} stroke={9} color="var(--accent)"><b>{Math.round(pct * 100)}%</b><small>of target</small></Ring>
        <div className="prog-l">
          <small>Harvested this season</small>
          <b>{tn(d.gross)} <span>/ {tn(p.seasonTarget)}</span></b>
          <p>{p.expectedMore > 0 ? `About ${tn(p.expectedMore)} more expected from growing fields` : `Target ${s.meta.yieldTarget} t per ${U.one} on every planted field`}</p>
        </div>
      </div>
      <div className="mini-stats">
        <div><small>Yield per {U.one}</small><b>{p.yieldPer ? tn(p.yieldPer) : "–"}</b></div>
        <div><small>vs target</small><b style={p.vsTarget != null ? { color: p.vsTarget >= 1 ? "var(--accent-2)" : "var(--warn)" } : undefined}>{p.vsTarget != null ? `${Math.round(p.vsTarget * 100)}%` : "–"}</b></div>
        <div><small>Sellable</small><b>{d.gross ? `${Math.round(p.sellable * 100)}%` : "–"}</b></div>
      </div>
      {d.gross > 0 && (
        <div className="grades">
          <StackBar parts={gradeTotals} fmt={tn} />
          <div className="ch-legend">{gradeTotals.map((g) => <span key={g.name}><i style={{ background: g.c }} />{g.name}<b>{Math.round((g.v / d.gross) * 100)}%</b></span>)}</div>
        </div>
      )}
    </Panel>
  );
}

/** status line for the hero, from attention() */
export function StatusPill({ items, onClick }) {
  const urgent = items.filter((x) => x.lv === 0).length;
  const label = urgent ? `${urgent} urgent ${urgent === 1 ? "item" : "items"}` : items.length ? `${items.length} to keep an eye on` : "Operations on track";
  return <button className={"st" + (urgent ? " bad" : "")} onClick={onClick}><i />{label}<Ic n="ChevronRight" s={14} /></button>;
}
