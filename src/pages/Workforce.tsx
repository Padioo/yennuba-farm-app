import { useMemo, useState } from "react";
import { Ic, fmtDate, relDay } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Panel, Kpi, Empty } from "../components/ui";
import { Columns, BarList } from "../components/charts";
import { buildReport, pctChange } from "../lib/reports";
import { trend, workforce } from "../lib/metrics";

/* =====================================================================
   Workforce: crew effort from the worker counts logged with each job.
   ===================================================================== */
export default function Workforce() {
  const { s, fmt, ro, open, typeOf } = useApp();
  const w = useMemo(() => workforce(s), [s]);
  const r = useMemo(() => buildReport(s, "monthly", 0), [s]);
  const weeks = useMemo(() => trend(s, "weekly", 12), [s]);
  const [all, setAll] = useState(false);
  const labourCat = s.cats.find((c) => c.id === "lab" || /labou?r/i.test(c.name));
  const labourMonth = labourCat ? r.cur.acts.filter((a) => a.cat === labourCat.id).reduce((a, x) => a + (+x.cost || 0), 0) : 0;
  const perDay = r.cur.workerDays && labourMonth ? labourMonth / r.cur.workerDays : 0;
  return (
    <>
      <PageHead eyebrow="Workforce" title="Crew & labour" sub="Effort on the farm, from the crew size logged with each job">
        {!ro && <button className="btn" onClick={() => open("activity")}><Ic n="Plus" s={18} />Log work</button>}
      </PageHead>
      <div className="note" style={{ marginBottom: "var(--gap)" }}>
        <Ic n="Info" s={18} />
        <div>Staff names and attendance are not recorded yet. Figures here count <b>worker-days</b>: one person working on one logged job for a day.</div>
      </div>
      {w.total === 0 ? <div className="panel"><Empty icon="HardHat" title="No crew logged yet" text="Add the number of workers when you log a job, and labour effort shows up here by week, job and field." action={!ro && <button className="btn" onClick={() => open("activity")}>Log work</button>} /></div> : (
        <>
          <div className="kpis">
            <Kpi icon="HardHat" label="Worker-days" value={String(r.cur.workerDays)} delta={pctChange(r.cur.workerDays, r.prev.workerDays)} sub={`This month · vs ${r.prev.workerDays}`} />
            <Kpi icon="Users" label="Average crew" value={`${Math.round(w.avgCrew * 10) / 10}`} sub="workers per job" />
            <Kpi icon="Wallet" label="Labour spend" value={fmt(labourMonth)} sub={perDay ? `This month · ${fmt(perDay)}/worker-day` : labourCat ? labourCat.name : "No labour category"} />
            <Kpi icon="CalendarDays" label="Busiest day" value={w.peak ? `${w.peak[1]}` : "–"} sub={w.peak ? `Workers on ${fmtDate(w.peak[0])} (30 days)` : "Nothing logged"} />
          </div>
          <Panel className="sec" title="Worker-days per week" sub="Last 12 weeks">
            <Columns data={weeks.map((x) => ({ ...x, v: x.workers }))} series={[{ key: "v", name: "Worker-days", c: "var(--accent)" }]} fmt={(n) => `${Math.round(n)} worker-days`} height={240} axFmt={(n) => String(Math.round(n))} label="Worker-days per week for the last 12 weeks" />
          </Panel>
          <div className="grid g2 sec">
            <Panel title="By type of work" sub="All season">
              <BarList rows={w.byType.slice(0, 8).map((x) => ({ id: x.id, name: x.name, v: x.v, sub: `${x.jobs} ${x.jobs === 1 ? "job" : "jobs"} · ${Math.round((x.v / x.jobs) * 10) / 10} per job` }))} fmt={(n) => `${n} days`} />
            </Panel>
            <Panel title="By field" sub="All season">
              <BarList rows={w.byField.map((x) => ({ id: x.id, name: x.name, v: x.v, c: "var(--forest-3)" }))} fmt={(n) => `${n} days`} />
            </Panel>
          </div>
          <Panel className="sec" title="Crew log" sub="Jobs with a crew size, newest first" flush>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Date</th><th>Job</th><th className="hide-sm">Field</th><th className="r">Crew</th><th className="r hide-sm">Cost</th></tr></thead>
                <tbody>
                  {(all ? w.recent : w.recent.slice(0, 10)).map((a) => {
                    const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
                    return (
                      <tr key={a.id}>
                        <td style={{ whiteSpace: "nowrap" }}>{fmtDate(a.date)}<small>{relDay(a.date)}</small></td>
                        <td><b style={{ fontWeight: 650 }}>{typeOf(a.type).name}</b><small className="m-only-sm">{f ? f.name : "Whole farm"}</small></td>
                        <td className="hide-sm">{f ? f.name : "Whole farm"}</td>
                        <td className="r" style={{ fontWeight: 700 }}>{a.workers}</td>
                        <td className="r hide-sm">{a.cost ? fmt(a.cost) : "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {w.recent.length > 10 && <button className="more" onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${w.recent.length}`}<Ic n={all ? "ChevronUp" : "ChevronDown"} s={16} /></button>}
          </Panel>
        </>
      )}
    </>
  );
}
