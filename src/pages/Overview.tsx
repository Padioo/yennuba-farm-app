import { useMemo, useState } from "react";
import { Ic, cycle, today, sumBy, tn, attention, emptyState, fmtLong, num2 } from "../lib/model";
import { useApp } from "../context";
import { Seg, Panel, Kpi, LEVELS } from "../components/ui";
import { Spark } from "../components/charts";
import Weather from "../components/Weather";
import FarmMap from "../components/FarmMap";
import { ActItem, useRunAction } from "../components/records";
import { FinancePanel, SpendBreakdown, ProductionSummary, StatusPill, PERIOD_OPTS, PERIOD_NAME } from "../components/panels";
import { buildReport, pctChange, PeriodKind } from "../lib/reports";
import { trend, production } from "../lib/metrics";

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/* =====================================================================
   Overview: the executive picture in one screen. Depth lives in the
   module pages; every section here links to its module.
   ===================================================================== */
export default function Overview() {
  const { s, d, fmt, U, ro, open, go, update, toastMsg } = useApp();
  const t = today();
  const [kind, setKind] = useState<PeriodKind>("monthly");
  const [busy, setBusy] = useState(false);
  const r = useMemo(() => buildReport(s, kind, 0), [s, kind]);
  const tr = useMemo(() => trend(s, kind), [s, kind]);
  const p = useMemo(() => production(s, d), [s, d]);
  const items = useMemo(() => attention(s, d, t, fmt), [s, d]);
  const run = useRunAction();

  const states = s.fields.map((f) => ({ f, c: cycle(f, t) }));
  const live = states.filter((x) => x.c.state === "growing" || x.c.state === "ready");
  const liveArea = sumBy(live, (x) => x.f.area);
  const next = live.filter((x) => x.c.state === "growing").sort((a, b) => a.c.left - b.c.left)[0];
  const ready = live.filter((x) => x.c.state === "ready");
  const remaining = Math.max(0, d.totalBudget - d.cost);
  const net = r.cur.received - r.cur.spent, prevNet = r.prev.received - r.prev.spent;
  const recent = [...s.acts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const name = s.meta.owner ? `, ${s.meta.owner.split(" ")[0]}` : "";

  const exportPdf = async () => {
    setBusy(true);
    try { const m = await import("../lib/exporters"); m.downloadPdf(s, r); toastMsg(`Report for ${r.label} downloaded`); } catch (e) { toastMsg("Could not create the PDF"); }
    setBusy(false);
  };

  return (
    <>
      <div className="ov-head">
        <div>
          <h1>{greeting()}{name}</h1>
          <p>Here is how {s.meta.farm} is performing {PERIOD_NAME[kind]}.</p>
        </div>
        <div className="phead-a">
          <Seg value={kind} onChange={setKind} options={PERIOD_OPTS} label="Reporting period" />
          <button className="btn secondary" onClick={exportPdf} disabled={busy} aria-label="Export report as PDF">{busy ? <Ic n="Loader2" s={17} className="spin" /> : <Ic n="Download" s={17} />}<span className="d-lbl">Export</span></button>
        </div>
      </div>

      {s.meta.demo && (
        <div className="demo-bar">
          <Ic n="Sparkles" s={18} />
          <span><b>You’re viewing demo data.</b> Clear it when you’re ready to enter your own records.</span>
          {!ro && <button className="btn secondary sm" onClick={() => update((st) => emptyState(st), "Demo data cleared", true)}>Clear demo data</button>}
        </div>
      )}

      {/* farm at a glance */}
      <section className="hero" aria-label="Farm at a glance">
        <div className="hero-top">
          <span>{fmtLong(t)}</span>
          <StatusPill items={items} onClick={() => go("operations/tasks")} />
        </div>
        <div className="hero-main">
          <div className="hero-l">
            <small>Cash position</small>
            <div className={"hero-v" + (d.cash < 0 ? " neg" : "")}>{fmt(d.cash)}</div>
            <p><b>{fmt(d.owed)}</b> owed by buyers{d.overdueList.length ? ` (${d.overdueList.length} late)` : ""} · <b>{fmt(remaining)}</b> of season budget left</p>
          </div>
          <div className="hero-stats">
            <div><small>Cultivated</small><b>{num2(liveArea)}<span>{U.short}</span></b></div>
            <div><small>Active fields</small><b>{live.length}<span>of {s.fields.length}</span></b></div>
            <div><small>{ready.length ? "Ready now" : "Next harvest"}</small><b>{ready.length ? `${ready.length}` : next ? `${next.c.left}` : "–"}<span>{ready.length ? (ready.length === 1 ? "field" : "fields") : next ? "days" : ""}</span></b></div>
          </div>
        </div>
        <Weather />
      </section>

      {/* KPIs for the chosen period */}
      <div className="kpis" style={{ marginTop: "var(--gap)" }}>
        <Kpi icon="TrendingUp" label="Revenue" value={fmt(r.cur.invoiced)} delta={pctChange(r.cur.invoiced, r.prev.invoiced)} sub={`vs ${fmt(r.prev.invoiced)}`}>
          <Spark values={tr.map((x) => x.revenue)} color="var(--c-rev)" />
        </Kpi>
        <Kpi icon="Wallet" label="Operating spend" value={fmt(r.cur.spent)} delta={pctChange(r.cur.spent, r.prev.spent)} upGood={false} sub={d.totalBudget ? `${Math.round((d.cost / d.totalBudget) * 100)}% of budget used` : null}>
          <Spark values={tr.map((x) => x.expenses)} color="var(--c-exp)" />
        </Kpi>
        <Kpi icon="ArrowLeftRight" label="Net cash flow" value={fmt(net)} tone={net < 0 ? "neg" : ""} delta={pctChange(net, prevNet)} sub="received minus spent">
          <Spark values={tr.map((x) => x.net)} color={net < 0 ? "var(--bad)" : "var(--accent)"} />
        </Kpi>
        <Kpi icon="Wheat" label="Season harvest" value={tn(d.gross)} sub={p.seasonTarget ? `${Math.round((d.gross / p.seasonTarget) * 100)}% of ${tn(p.seasonTarget)} target` : "No target set"}>
          <div className="kbar"><i style={{ width: `${Math.min(100, p.seasonTarget ? (d.gross / p.seasonTarget) * 100 : 0)}%` }} /></div>
        </Kpi>
      </div>

      <div className="grid g-84" style={{ marginTop: "var(--gap)" }}>
        <FinancePanel kind={kind} />
        <Panel title="Needs attention" sub={items.length ? `${items.length} open ${items.length === 1 ? "item" : "items"}, most urgent first` : "Nothing overdue"} flush className="attn"
          footer={<><span>Updated from today’s records</span><button className="link" onClick={() => go("operations/tasks")}>All tasks<Ic n="ArrowRight" s={14} /></button></>}>
          {items.length === 0 ? <div className="all-clear"><Ic n="CircleCheck" s={22} />Nothing is overdue or over budget.</div> : (
            <div className="rows">
              {items.slice(0, 4).map((x, k) => (
                <div className="row" key={k}>
                  <span className={"ri lv" + x.lv}><Ic n={x.ic} s={17} /></span>
                  <span className="rt">
                    <b>{x.title}</b>
                    <small>{x.text}</small>
                    {!ro && x.act ? <button className="link" onClick={() => run(x.act)}>{x.act.label}<Ic n="ArrowRight" s={14} /></button> : null}
                  </span>
                  <span className={"pill " + LEVELS[x.lv].tone}>{LEVELS[x.lv].name}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid g-73" style={{ marginTop: "var(--gap)" }}>
        <Panel title="Farm layout" sub="Fields to scale by area, coloured by growth stage. Tap a field for detail." action={<button className="link" onClick={() => go("operations")}>Operations<Ic n="ArrowRight" s={14} /></button>}>
          {s.fields.length ? <FarmMap /> : <p className="mut">No fields yet. {!ro && <button className="link" onClick={() => open("field")}>Add a field</button>}</p>}
        </Panel>
        <ProductionSummary action={<button className="link" onClick={() => go("production")}>Details<Ic n="ArrowRight" s={14} /></button>} />
      </div>

      <div className="grid g-73" style={{ marginTop: "var(--gap)" }}>
        <Panel title="Recent activity" sub="Latest work logged in the field" flush action={<button className="link" onClick={() => go("operations/activity")}>Full log<Ic n="ArrowRight" s={14} /></button>}>
          {recent.length === 0 ? <p className="mut" style={{ padding: "8px 22px 18px" }}>Nothing logged yet.</p> : <div className="feed">{recent.map((a) => <ActItem key={a.id} a={a} />)}</div>}
        </Panel>
        <SpendBreakdown action={<button className="link" onClick={() => go("financials")}>Financials<Ic n="ArrowRight" s={14} /></button>} />
      </div>
    </>
  );
}
