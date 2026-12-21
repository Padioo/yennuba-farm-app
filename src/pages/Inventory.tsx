import { useMemo, useState } from "react";
import { Ic, fmtDate, tn, sumBy, relDay } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Tabs, Panel, Kpi, Empty } from "../components/ui";
import { stock, inputs } from "../lib/metrics";

/* =====================================================================
   Inventory: produce in store (harvest in, deliveries out) and the
   inputs applied in the field, both read from the farm's records.
   ===================================================================== */
export default function Inventory() {
  const { route, go, ro, open } = useApp();
  const tab = route.sub || "produce";
  return (
    <>
      <PageHead eyebrow="Inventory" title={tab === "produce" ? "Produce in store" : "Inputs applied"}
        sub={tab === "produce" ? "Potatoes harvested and not yet delivered, by size grade" : "Seed, fertiliser and crop protection used in the field"}>
        {!ro && tab === "produce" && <button className="btn secondary" onClick={() => open("delivery")}><Ic n="Truck" s={17} />Record delivery</button>}
        {!ro && tab === "produce" && <button className="btn" onClick={() => open("harvest")}><Ic n="Plus" s={18} />Record harvest</button>}
        {!ro && tab === "inputs" && <button className="btn" onClick={() => open("activity")}><Ic n="Plus" s={18} />Log application</button>}
      </PageHead>
      <Tabs value={tab} onChange={(k) => go(`inventory/${k}`)} items={[["produce", "Produce"], ["inputs", "Inputs"]]} />
      {tab === "produce" ? <Produce /> : <Inputs />}
    </>
  );
}

function Produce() {
  const { s, d, fmt } = useApp();
  const st = useMemo(() => stock(s), [s]);
  const [all, setAll] = useState(false);
  const sellable = st.byGrade.filter((g) => g.sellable);
  const maxIn = Math.max(1, ...sellable.map((g) => g.inT));
  if (!s.harvests.length && !s.deliveries.length) return <div className="panel"><Empty icon="Warehouse" title="Nothing in store yet" text="Record a harvest and the sellable tonnes appear here by size grade. Deliveries take them back out." /></div>;
  return (
    <>
      <div className="kpis">
        <Kpi icon="Warehouse" label="In store" value={tn(Math.max(0, d.inStore))} sub="Sellable, not yet delivered" />
        <Kpi icon="ArrowDownLeft" label="Taken in" value={tn(d.marketable)} sub={`${s.harvests.length} ${s.harvests.length === 1 ? "harvest" : "harvests"}`} />
        <Kpi icon="Truck" label="Sent out" value={tn(d.deliveredT)} sub={`${s.deliveries.length} ${s.deliveries.length === 1 ? "load" : "loads"}`} />
        <Kpi icon="Ban" label="Losses" value={tn(st.gateRejects + (d.gross - d.marketable))} sub={`${tn(d.gross - d.marketable)} graded out · ${tn(st.gateRejects)} gate rejects`} />
      </div>

      <section className="sec">
        <div className="sec-h"><div><h2>Stock by grade</h2><p>Harvested minus delivered</p></div></div>
        <div className="stock-cards">
          {sellable.map((g) => {
            const left = g.inT - g.outT;
            return (
              <div key={g.k}>
                <small><i style={{ background: g.c }} />{g.name}</small>
                <b>{tn(Math.max(0, left))}</b>
                <p>{tn(g.inT)} in · {tn(g.outT)} out</p>
                <div className="bar"><i style={{ width: `${(Math.max(0, left) / maxIn) * 100}%`, background: g.c }} /></div>
              </div>
            );
          })}
          <div>
            <small><i style={{ background: "var(--track-strong)" }} />Gate rejections</small>
            <b>{tn(st.gateRejects)}</b>
            <p>Refused by buyers, deducted from store</p>
          </div>
        </div>
      </section>

      <Panel className="sec" title="Stock movements" sub="Every harvest in and delivery out, newest first, with the running balance" flush>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Date</th><th>Movement</th><th className="r">Tonnes</th><th className="r hide-sm">Balance</th></tr></thead>
            <tbody>
              {(all ? st.moves : st.moves.slice(0, 10)).map((m) => (
                <tr key={m.id + m.kind}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDate(m.date)}<small>{relDay(m.date)}</small></td>
                  <td><b style={{ fontWeight: 650 }}>{m.label}</b><small>{m.note}{m.value ? ` · ${fmt(m.value)}` : ""}</small></td>
                  <td className={"r " + (m.t >= 0 ? "mv-in" : "mv-out")} style={{ fontWeight: 700 }}>{m.t >= 0 ? "+" : "−"}{tn(Math.abs(m.t))}</td>
                  <td className="r hide-sm">{tn(m.bal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {st.moves.length > 10 && <button className="more" onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${st.moves.length}`}<Ic n={all ? "ChevronUp" : "ChevronDown"} s={16} /></button>}
      </Panel>
    </>
  );
}

function Inputs() {
  const { s, fmt, U } = useApp();
  const rows = useMemo(() => inputs(s), [s]);
  const lots = s.fields.filter((f) => f.lot || f.variety);
  const total = sumBy(rows, (r) => r.cost);
  return (
    <>
      <div className="note" style={{ marginBottom: "var(--gap)" }}>
        <Ic n="Info" s={18} />
        <div>Bag and drum counts are not tracked yet. This page reads the activity log, so every planting, fertiliser and spray application you log shows here with its cost and fields.</div>
      </div>
      <div className="kpis k3">
        <Kpi icon="Leaf" label="Inputs cost" value={fmt(total)} sub="Seed, fertiliser, crop protection" />
        <Kpi icon="SprayCan" label="Applications" value={String(sumBy(rows, (r) => r.n))} sub={`${rows.length} input types`} />
        <Kpi icon="Sprout" label="Seed lots in use" value={String(new Set(s.fields.filter((f) => f.lot).map((f) => f.lot)).size)} sub={`${new Set(s.fields.map((f) => f.variety).filter(Boolean)).size} varieties`} />
      </div>
      <Panel className="sec" title="By input type" sub="Ordered by cost" flush>
        {rows.length === 0 ? <p className="mut" style={{ padding: "8px 22px 18px" }}>No planting, fertiliser or spray work logged yet.</p> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Input</th><th className="r">Uses</th><th className="r hide-sm">Fields</th><th className="r">Cost</th><th className="hide-sm">Last used</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><span className="ri" style={{ width: 32, height: 32, borderRadius: 8 }}><Ic n={r.ic} s={15} /></span><span><b style={{ fontWeight: 650 }}>{r.name}</b>{r.lastNote && <small style={{ maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.lastNote}</small>}</span></span></td>
                    <td className="r">{r.n}</td>
                    <td className="r hide-sm">{r.fields.size}</td>
                    <td className="r" style={{ fontWeight: 700 }}>{fmt(r.cost)}</td>
                    <td className="hide-sm" style={{ whiteSpace: "nowrap" }}>{r.last ? fmtDate(r.last) : "–"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>Total</td><td className="r">{sumBy(rows, (r) => r.n)}</td><td className="hide-sm" /><td className="r">{fmt(total)}</td><td className="hide-sm" /></tr></tfoot>
            </table>
          </div>
        )}
      </Panel>
      {lots.length > 0 && (
        <Panel className="sec" title="Seed by field" sub="Variety and seed lot planted on each field" flush>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Field</th><th>Variety</th><th>Seed lot</th><th className="r hide-sm">Area</th><th className="hide-sm">Planted</th></tr></thead>
              <tbody>{lots.map((f) => <tr key={f.id}><td><b style={{ fontWeight: 650 }}>{f.name}</b></td><td>{f.variety || "–"}</td><td>{f.lot || "–"}</td><td className="r hide-sm">{U.ar(f.area)}</td><td className="hide-sm">{f.planted ? fmtDate(f.planted) : "–"}</td></tr>)}</tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}
