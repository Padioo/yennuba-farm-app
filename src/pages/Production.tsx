import { useMemo } from "react";
import { Ic, sumBy, fmtDate, fmtLong, tn, diff, today, dVal, dDue, GKEYS } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Tabs, Panel, Empty, Kpi, GradeBar, Badge, ConfirmButton } from "../components/ui";
import { StackBar } from "../components/charts";
import { ProductionSummary } from "../components/panels";
import { production } from "../lib/metrics";

/* =====================================================================
   Production: what came out of the ground, against target, and where
   it went.
   ===================================================================== */
export default function Production() {
  const { s, d, ro, open, route, go } = useApp();
  const tab = route.sub || "overview";
  const unpaid = s.deliveries.filter((x) => !x.paid).length;
  return (
    <>
      <PageHead eyebrow="Production" title={tab === "overview" ? "Yield & performance" : tab === "harvests" ? "Harvest records" : "Deliveries & sales"}
        sub={tab === "overview" ? "Harvest against target, by field and by size grade" : tab === "harvests" ? "Tonnes dug per field, by size grade" : "Loads sent to buyers and who has paid"}>
        {!ro && tab !== "deliveries" && <button className="btn" onClick={() => open("harvest")}><Ic n="Plus" s={18} />Record harvest</button>}
        {!ro && tab === "deliveries" && <button className="btn" onClick={() => open("delivery")}><Ic n="Plus" s={18} />Record delivery</button>}
      </PageHead>
      <Tabs value={tab} onChange={(k) => go(`production/${k}`)} items={[["overview", "Overview"], ["harvests", "Harvests", s.harvests.length], ["deliveries", "Deliveries", unpaid, d.overdueList.length ? "bad" : ""]]} />
      {tab === "overview" ? <ProdOverview /> : tab === "harvests" ? <Harvests /> : <Deliveries />}
    </>
  );
}

function ProdOverview() {
  const { s, d, fmt, U, go, openField } = useApp();
  const p = useMemo(() => production(s, d), [s, d]);
  const rows = p.rows.filter((r) => r.c.state !== "planned").sort((a, b) => b.gross - a.gross || b.target - a.target);
  const maxT = Math.max(1, ...rows.map((r) => Math.max(r.gross, r.target)));
  return (
    <>
      <div className="kpis">
        <Kpi icon="Wheat" label="Harvested" value={tn(d.gross)} sub={d.hvArea ? `from ${U.ar(d.hvArea)}` : "No harvest yet"} />
        <Kpi icon="Target" label={`Yield per ${U.one}`} value={p.yieldPer ? tn(p.yieldPer) : "–"} sub={`Target ${s.meta.yieldTarget} t`} delta={p.vsTarget != null ? p.vsTarget - 1 : undefined} />
        <Kpi icon="BadgeCheck" label="Sellable" value={d.gross ? `${Math.round(p.sellable * 100)}%` : "–"} sub={d.gross ? `${tn(d.marketable)} in sizes` : ""} />
        <Kpi icon="Truck" label="Delivered" value={tn(d.deliveredT)} sub={d.avgPrice ? `${fmt(d.avgPrice)} average per t` : "No sales yet"} />
      </div>
      <div className="grid g-73" style={{ marginTop: "var(--gap)" }}>
        <section className="panel">
          <div className="panel-h"><div><h3>Yield by field</h3><p>Harvested tonnes against each field’s target ({s.meta.yieldTarget} t per {U.one})</p></div></div>
          <div className="panel-b flush">
            {rows.length === 0 ? <p className="mut" style={{ padding: "8px 22px 16px" }}>No planted fields yet.</p> : rows.map((r) => {
              const harvested = r.gross > 0;
              return (
                <button className="ybar" key={r.f.id} onClick={() => openField(r.f.id)} style={{ width: "100%", textAlign: "left" }}>
                  <div className="ybar-h">
                    <b>{r.f.name}<small>{U.ar(r.f.area)}</small></b>
                    <span>{harvested ? `${tn(r.gross)} of ${tn(r.target)} · ${r.target ? Math.round((r.gross / r.target) * 100) : 0}%` : r.c.state === "growing" ? `~${tn(r.target)} expected · ${r.c.left} days to go` : r.c.state === "ready" ? `~${tn(r.target)} ready to dig` : "Harvested, not recorded"}</span>
                  </div>
                  <div className="ybar-t">
                    {harvested ? <i style={{ width: `${(r.gross / maxT) * 100}%`, background: r.gross >= r.target ? "var(--accent)" : "var(--clay)" }} /> : <i className="exp" style={{ width: `${(r.target / maxT) * 100}%` }} />}
                    {harvested && <u style={{ left: `${(r.target / maxT) * 100}%` }} title="Target" />}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="panel-f"><span style={{ display: "inline-flex", gap: 14, flexWrap: "wrap" }}><span className="ch-legend"><span><i style={{ background: "var(--accent)" }} />On or above target</span><span><i style={{ background: "var(--clay)" }} />Below target</span><span><i className="ln" style={{ background: "var(--text)" }} />Target</span></span></span></div>
        </section>
        <ProductionSummary action={<button className="link" onClick={() => go("inventory")}>Stock<Ic n="ArrowRight" s={14} /></button>} />
      </div>
    </>
  );
}

export function HarvestRecord({ h }) {
  const { s, U, ro, open } = useApp();
  const f = s.fields.find((x) => x.id === h.fieldId);
  const gross = sumBy(GKEYS, (k) => +h.grades[k]);
  return (
    <button className="rec" onClick={() => !ro && open("harvest", { edit: h })} disabled={ro}>
      <div className="rec-h">
        <div><h3>{f ? f.name : "Removed field"}</h3><p>{fmtLong(h.date)}</p></div>
        <div className="r"><b className="big">{tn(gross)}</b>{f && <small>{tn(gross / f.area)} per {U.one}</small>}</div>
      </div>
      <GradeBar g={h.grades} />
      {h.note && <p className="note-t">{h.note}</p>}
    </button>
  );
}

function Harvests() {
  const { s, d, U, ro, open } = useApp();
  const list = [...s.harvests].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="kpis">
        <Kpi icon="Package" label="Harvested" value={tn(d.gross)} sub={d.hvArea ? `${tn(d.gross / d.hvArea)} per ${U.one}` : "No harvest yet"} />
        <Kpi icon="BadgeCheck" label="Sellable" value={d.gross ? `${Math.round((d.marketable / d.gross) * 100)}%` : "–"} sub={d.gross ? `${tn(d.marketable)} in sizes` : ""} />
        <Kpi icon="Warehouse" label="In store" value={tn(Math.max(0, d.inStore))} sub="Not yet delivered" />
        <Kpi icon="Ban" label="Rejects" value={tn(d.gross - d.marketable)} sub="Below grade" />
      </div>
      <div className="sec">
        {list.length === 0 ? <div className="panel"><Empty icon="Package" title="No harvests recorded" text={`When a field is dug, record the tonnes in each size grade. The app works out yield per ${U.one}.`} action={!ro && <button className="btn" onClick={() => open("harvest")}>Record a harvest</button>} /></div> : <div className="panel rows">{list.map((h) => <HarvestRecord key={h.id} h={h} />)}</div>}
      </div>
    </>
  );
}

export function payStatus(x, t) {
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
  const buyers = [...new Set(s.deliveries.map((x) => x.buyer))].map((b) => {
    const v = s.deliveries.filter((x) => x.buyer === b);
    return { b, v: sumBy(v, dVal), owed: sumBy(v.filter((x) => !x.paid), dVal) };
  }).sort((a, b) => b.v - a.v);
  const Rec = ({ x }) => {
    const st = payStatus(x, t);
    const f = x.fieldId ? s.fields.find((y) => y.id === x.fieldId) : null;
    return (
      <div className="rec-wrap">
        <button className="rec" onClick={() => !ro && open("delivery", { edit: x })} disabled={ro}>
          <div className="rec-h">
            <div><h3>{x.buyer}</h3><p>{fmtDate(x.date)}{f ? ` · from ${f.name}` : ""}</p></div>
            <div className="r"><b className="big">{fmt(dVal(x))}</b><span className={"pill " + st.k}>{st.label}</span></div>
          </div>
          <p className="lines">{x.lines.map((l) => `${(grades.find((g) => g.k === l.g) || { name: l.g }).name} ${tn(l.t)} @ ${fmt(l.price)}`).join(" · ")}</p>
          {x.rejected > 0 && <p className="lines">{tn(x.rejected)} rejected at the gate, not paid for</p>}
        </button>
        {!ro && !x.paid && <div className="rec-a"><button className="btn secondary sm" onClick={() => update((st) => ({ ...st, deliveries: st.deliveries.map((y) => (y.id === x.id ? { ...y, paid: t } : y)) }), `Marked as paid by ${x.buyer}`, true)}><Ic n="Check" s={16} />Mark as paid</button></div>}
      </div>
    );
  };
  return (
    <>
      <div className="kpis">
        <Kpi icon="Truck" label="Delivered" value={tn(d.deliveredT)} sub={d.avgPrice ? `${fmt(d.avgPrice)} avg per t` : ""} />
        <Kpi icon="Receipt" label="Invoiced" value={fmt(d.revenue)} sub={`${fmt(d.paid)} received`} />
        <Kpi icon="Hourglass" label="Awaiting payment" value={fmt(d.owed)} sub={`${wait.length} ${wait.length === 1 ? "invoice" : "invoices"}`} />
        <Kpi icon="AlertTriangle" label="Overdue" value={fmt(sumBy(d.overdueList, dVal))} sub={d.overdueList.length ? `${d.overdueList.length} late` : "Nothing late"} tone={d.overdueList.length ? "neg" : ""} />
      </div>
      {s.deliveries.length === 0 ? <div className="panel sec"><Empty icon="Truck" title="No deliveries yet" text="Record each load that goes to a buyer, with tonnes, price and payment terms. The app tracks who owes what." action={!ro && <button className="btn" onClick={() => open("delivery")}>Record a delivery</button>} /></div> : (
        <div className="grid g-84 sec">
          <div className="stack">
            {wait.length > 0 && <div><div className="sec-h"><div><h2>Waiting for payment</h2><p>{fmt(d.owed)} outstanding</p></div></div><div className="panel">{wait.map((x) => <Rec key={x.id} x={x} />)}</div></div>}
            {done.length > 0 && <div><div className="sec-h"><div><h2>Paid</h2><p>{fmt(d.paid)} received</p></div></div><div className="panel">{done.map((x) => <Rec key={x.id} x={x} />)}</div></div>}
          </div>
          <Panel title="Buyers" sub="Invoiced to date" flush>
            <div className="rows">
              {buyers.map((b) => (
                <div className="row" key={b.b}>
                  <span className="ri"><Ic n="Building2" s={17} /></span>
                  <span className="rt"><b>{b.b}</b><small>{b.owed ? `${fmt(b.owed)} unpaid` : "All paid"}</small></span>
                  <span className="rv">{fmt(b.v)}</span>
                </div>
              ))}
            </div>
            {d.revenue > 0 && <div style={{ padding: "6px 22px 18px" }}><StackBar parts={[{ name: "Received", v: d.paid, c: "var(--accent)" }, { name: "Owed", v: d.owed, c: "var(--clay)" }]} fmt={fmt} /><div className="ch-legend"><span><i style={{ background: "var(--accent)" }} />Received {fmt(d.paid)}</span><span><i style={{ background: "var(--clay)" }} />Owed {fmt(d.owed)}</span></div></div>}
          </Panel>
        </div>
      )}
    </>
  );
}
