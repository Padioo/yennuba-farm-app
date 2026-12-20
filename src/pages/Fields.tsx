import { useState } from "react";
import { Ic, cycle, today, sumBy, fmtDate, addDays, tn, STAGES, GKEYS, SKEYS } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Seg, Empty, Ring, CycleBar, Kpi, SecHead, Badge } from "../components/ui";
import { ActItem } from "./Home";
import { HarvestCard } from "./Harvest";

export function Fields() {
  const { s, d, fmt, U, ro, open, openField } = useApp();
  const [flt, setFlt] = useState("live");
  const t = today();
  const list = s.fields.filter((f) => {
    const st = cycle(f, t).state;
    return flt === "all" ? true : flt === "live" ? st !== "harvested" : st === "harvested";
  });
  return (
    <>
      <PageHead title="Fields" sub={`${U.ar(sumBy(s.fields, (f) => f.area))} across ${s.fields.length} ${s.fields.length === 1 ? "field" : "fields"}`}>
        {!ro && <button className="btn" onClick={() => open("field")}><Ic n="Plus" s={18} />New field</button>}
      </PageHead>
      <Seg value={flt} onChange={setFlt} options={[["live", "Growing"], ["done", "Harvested"], ["all", "All"]]} />
      {s.fields.length === 0 ? (
        <Empty icon="Sprout" title="No fields yet" text="Add a field with its size, variety and planting date. The app works out the growth stages for you." action={!ro && <button className="btn" onClick={() => open("field")}>Add your first field</button>} />
      ) : list.length === 0 ? (
        <p className="mut pad">No fields in this view.</p>
      ) : (
        <div className="fgrid">
          {list.map((f) => {
            const c = cycle(f, t);
            const cost = d.costByField[f.id] || 0;
            return (
              <button className="fcard" key={f.id} onClick={() => openField(f.id)}>
                <div className="fc-top">
                  <Ring pct={c.pct} color={c.color}>{c.state === "growing" || c.state === "ready" ? <><b>{c.dap}</b><small>days</small></> : <Ic n={c.state === "harvested" ? "Check" : "CalendarDays"} s={18} />}</Ring>
                  <div className="fc-m">
                    <h3>{f.name}</h3>
                    <p>{U.ar(f.area)} · {f.variety || "variety not set"}</p>
                  </div>
                  <Badge color={c.color}>{c.label}</Badge>
                </div>
                <CycleBar f={f} />
                <div className="fc-foot">
                  <span>{c.state === "growing" ? `Day ${c.dap} of ${f.cycle}` : c.state === "ready" ? `${c.over} days past maturity` : c.state === "planned" ? (c.startsIn != null ? `Planting in ${c.startsIn} days` : "No planting date") : `Cycle took ${c.dap} days`}</span>
                  <span>{c.state === "growing" ? `Harvest ~${fmtDate(c.harvestOn)}` : `${fmt(cost / f.area)} / ${U.one}`}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

export function FieldDetail({ f, onBack }) {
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
      <PageHead title={f.name} sub={`${U.ar(f.area)} · ${f.variety || "variety not set"}${f.lot ? ` · seed lot ${f.lot}` : ""}`}>
        {!ro && <button className="btn ghost" onClick={() => open("field", { edit: f })}><Ic n="Pencil" s={16} />Edit</button>}
      </PageHead>

      <div className="card">
        <div className="fc-top"><h3 className="big-stage">{c.label}</h3><Badge color={c.color}>{c.state === "growing" ? `Day ${c.dap}` : c.state === "ready" ? `${c.over} days over` : c.state}</Badge></div>
        <CycleBar f={f} big />
        {f.planted && (
          <div className="dates">
            <div><small>Planted</small><b>{fmtDate(f.planted)}</b></div>
            <div><small>Maturity</small><b>{fmtDate(addDays(f.planted, f.cycle))}</b></div>
            <div><small>{c.state === "growing" ? "Days left" : "Cycle"}</small><b>{c.state === "growing" ? c.left : `${f.cycle} d`}</b></div>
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

      <div className="kgrid two-col">
        <Kpi icon="Wallet" label="Cost to date" value={fmt(cost)} sub={`${fmt(cost / f.area)} per ${U.one}`} />
        {hv.length > 0 ? <Kpi icon="Package" label="Yield" value={`${tn(gross / f.area)}/${U.one}`} sub={`${tn(gross)} total · ${Math.round((mkt / gross) * 100)}% sellable`} /> : <Kpi icon="Package" label="Yield" value="Not yet" sub="Record the harvest" />}
      </div>

      <div className="cols">
        {f.planted && (
          <section>
            <SecHead title="Growth calendar" />
            <div className="card flush">
              {STAGES.map((x, i) => {
                const from = addDays(f.planted, Math.round(prevTo[i] * f.cycle));
                const to = addDays(f.planted, Math.round(x.to * f.cycle));
                const now = c.state === "growing" && c.idx === i;
                return (
                  <div className={"gs" + (now ? " now" : "")} key={x.k}>
                    <i style={{ background: x.c }} /><b>{x.name}</b>{now && <em>Now</em>}<span>{fmtDate(from)} – {fmtDate(to)}</span>
                  </div>
                );
              })}
            </div>
            <p className="hint">Dates are estimates from the days to maturity set for this field.</p>
          </section>
        )}
        <section>
          <SecHead title="Field history" />
          {acts.length === 0 ? <p className="mut">No work logged on this field yet.</p> : <div className="card flush">{acts.slice(0, 15).map((a) => <ActItem key={a.id} a={a} showField={false} />)}</div>}
        </section>
      </div>

      {hv.length > 0 && (
        <section>
          <SecHead title="Harvest" />
          <div className="stack">{hv.map((h) => <HarvestCard key={h.id} h={h} />)}</div>
        </section>
      )}
    </>
  );
}
