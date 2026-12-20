import { Ic, sumBy, fmtDate, fmtLong, tn, diff, today, dVal, dDue, GKEYS } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Seg, Empty, Kpi, GradeBar, SecHead } from "../components/ui";

export default function HarvestPage() {
  const { sub, setSub } = useApp();
  return (
    <>
      <PageHead title="Harvest & sales" sub="What came out of the ground, and where it went" />
      <Seg value={sub} onChange={setSub} options={[["harvests", "Harvests"], ["deliveries", "Deliveries"]]} />
      {sub === "harvests" ? <Harvests /> : <Deliveries />}
    </>
  );
}

export function HarvestCard({ h }) {
  const { s, U, ro, open } = useApp();
  const f = s.fields.find((x) => x.id === h.fieldId);
  const gross = sumBy(GKEYS, (k) => +h.grades[k]);
  return (
    <button className="card hv" onClick={() => !ro && open("harvest", { edit: h })} disabled={ro}>
      <div className="fc-top"><div><h3>{f ? f.name : "Removed field"}</h3><p className="mut sm">{fmtLong(h.date)}</p></div>
        <div className="r"><b className="big">{tn(gross)}</b>{f && <small>{tn(gross / f.area)} per {U.one}</small>}</div></div>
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
      <div className="kgrid">
        <Kpi icon="Package" label="Harvested" value={tn(d.gross)} sub={d.hvArea ? `${tn(d.gross / d.hvArea)} per ${U.one}` : "No harvest yet"} />
        <Kpi icon="BadgeCheck" label="Sellable" value={d.gross ? `${Math.round((d.marketable / d.gross) * 100)}%` : "–"} sub={d.gross ? `${tn(d.marketable)} in sizes` : ""} />
        <Kpi icon="Warehouse" label="In store" value={tn(Math.max(0, d.inStore))} sub="Not yet delivered" />
        <Kpi icon="Ban" label="Rejects" value={tn(d.gross - d.marketable)} sub="Below grade" />
      </div>
      {!ro && <button className="btn wide" onClick={() => open("harvest")}><Ic n="Plus" s={18} />Record a harvest</button>}
      {list.length === 0 ? <Empty icon="Package" title="No harvests recorded" text={`When a field is dug, record the tonnes in each size grade. The app works out yield per ${U.one}.`} /> : <div className="stack">{list.map((h) => <HarvestCard key={h.id} h={h} />)}</div>}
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
  const Card = ({ x }) => {
    const st = payStatus(x, t);
    const f = x.fieldId ? s.fields.find((y) => y.id === x.fieldId) : null;
    return (
      <div className="card dv">
        <button className="dv-main" onClick={() => !ro && open("delivery", { edit: x })} disabled={ro}>
          <div className="fc-top"><div><h3>{x.buyer}</h3><p className="mut sm">{fmtDate(x.date)}{f ? ` · from ${f.name}` : ""}</p></div>
            <div className="r"><b className="big">{fmt(dVal(x))}</b><span className={"pill " + st.k}>{st.label}</span></div></div>
          <p className="lines">{x.lines.map((l) => `${(grades.find((g) => g.k === l.g) || { name: l.g }).name} ${tn(l.t)} @ ${fmt(l.price)}`).join(" · ")}</p>
          {x.rejected > 0 && <p className="mut sm">{tn(x.rejected)} rejected at the gate, not paid for</p>}
        </button>
        {!ro && !x.paid && <button className="btn sm ghost" onClick={() => update((st) => ({ ...st, deliveries: st.deliveries.map((y) => (y.id === x.id ? { ...y, paid: t } : y)) }), `Marked as paid by ${x.buyer}`, true)}><Ic n="Check" s={16} />Mark as paid</button>}
      </div>
    );
  };
  return (
    <>
      <div className="kgrid">
        <Kpi icon="Truck" label="Delivered" value={tn(d.deliveredT)} sub={d.avgPrice ? `${fmt(d.avgPrice)} avg per t` : ""} />
        <Kpi icon="Receipt" label="Invoiced" value={fmt(d.revenue)} sub={`${fmt(d.paid)} received`} />
        <Kpi icon="Hourglass" label="Awaiting payment" value={fmt(d.owed)} sub={`${wait.length} ${wait.length === 1 ? "invoice" : "invoices"}`} />
        <Kpi icon="AlertTriangle" label="Overdue" value={fmt(sumBy(d.overdueList, dVal))} sub={d.overdueList.length ? `${d.overdueList.length} late` : "Nothing late"} tone={d.overdueList.length ? "neg" : ""} />
      </div>
      {!ro && <button className="btn wide" onClick={() => open("delivery")}><Ic n="Plus" s={18} />Record a delivery</button>}
      {s.deliveries.length === 0 && <Empty icon="Truck" title="No deliveries yet" text="Record each load that goes to a buyer, with tonnes, price and payment terms. The app tracks who owes what." />}
      {wait.length > 0 && <section><SecHead title="Waiting for payment" /><div className="stack">{wait.map((x) => <Card key={x.id} x={x} />)}</div></section>}
      {done.length > 0 && <section><SecHead title="Paid" /><div className="stack">{done.map((x) => <Card key={x.id} x={x} />)}</div></section>}
    </>
  );
}
