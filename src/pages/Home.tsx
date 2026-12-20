import { useMemo } from "react";
import { Ic, cycle, today, sumBy, fmtDate, fmtLong, relDay, num2, tn, addDays, diff, parse, iso, attention, emptyState, dVal } from "../lib/model";
import { useApp } from "../context";
import { Kpi, Empty, SecHead, StageSegments, Sheet } from "../components/ui";
import { Donut, AreaLine } from "../components/charts";
import { balanceAt } from "../lib/reports";

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function Home() {
  const { s, d, fmt, U, ro, open, go, openField, setSub, update, catColor } = useApp();
  const t = today();
  const items = useMemo(() => attention(s, d, t, fmt), [s, d]);
  const live = s.fields.filter((f) => ["growing", "ready"].includes(cycle(f, t).state));
  const liveArea = sumBy(live, (f) => f.area);
  const spentPct = d.totalBudget ? Math.min(100, Math.round((d.cost / d.totalBudget) * 100)) : 0;
  const recent = [...s.acts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const ready = live.filter((f) => cycle(f, t).state === "ready");
  const next = live.map((f) => ({ f, c: cycle(f, t) })).filter((x) => x.c.state === "growing").sort((a, b) => a.c.left - b.c.left)[0];
  const parts = [...s.cats.map((c) => ({ id: c.id, name: c.name, v: d.byCat[c.id], c: catColor(c.id) })), ...(d.uncat > 0 ? [{ id: "_u", name: "Uncategorised", v: d.uncat, c: "#9AA19A" }] : [])];
  const thisWeek = s.acts.filter((a) => diff(t, a.date) < 7 && a.date <= t);

  // cash balance, last 12 weeks
  const trend = useMemo(() => {
    const out = [];
    for (let i = 11; i >= 0; i--) {
      const day = addDays(t, -i * 7);
      out.push({ label: fmtDate(day), v: balanceAt(s, day) });
    }
    return out;
  }, [s]);

  const run = (a) => {
    if (a.kind === "activity") open("activity", { preset: { type: a.type, fieldIds: [a.id] } });
    else if (a.kind === "harvest") open("harvest", { preset: { fieldId: a.id } });
    else if (a.kind === "deliveries") { setSub("deliveries"); go("harvest"); }
    else if (a.kind === "money") go("money");
  };

  return (
    <>
      <div className="welcome">
        <div>
          <p className="eyebrow">{fmtLong(t)}</p>
          <h1>{greeting()}</h1>
          <p className="welcome-s">Here’s what’s happening at {s.meta.farm}.</p>
        </div>
        {!ro && (
          <div className="welcome-a">
            <button className="btn ghost" onClick={() => go("reports")}><Ic n="FileBarChart" s={18} />Reports</button>
            <button className="btn" onClick={() => open("activity")}><Ic n="Plus" s={18} />Log work</button>
          </div>
        )}
        {ro && <button className="btn" onClick={() => go("reports")}><Ic n="Download" s={18} />Download report</button>}
      </div>

      {s.meta.demo && (
        <div className="demo">
          <Ic n="Info" s={18} />
          <div><b>You’re viewing demo data.</b> Explore freely, then clear it to start your real records.</div>
          {!ro && <button className="btn sm ghost" onClick={() => update((st) => emptyState(st), "Demo data cleared", true)}>Clear demo</button>}
        </div>
      )}

      <div className="kgrid">
        <Kpi icon="Landmark" label="Cash in bank" value={fmt(d.cash)} tone={d.cash < 0 ? "neg" : ""} sub={`${fmt(d.capital)} capital in`} />
        <Kpi icon="Receipt" label="Owed to us" value={fmt(d.owed)} tone={d.overdueList.length ? "warn" : ""} sub={d.overdueList.length ? `${d.overdueList.length} overdue` : "Nothing overdue"} />
        <Kpi icon="Package" label="Harvested" value={tn(d.gross)} sub={d.gross ? `${Math.round((d.marketable / d.gross) * 100)}% sellable` : "No harvest yet"} />
        <Kpi icon="Wallet" label="Season spend" value={fmt(d.cost)} sub={d.totalBudget ? `${spentPct}% of ${fmt(d.totalBudget)} budget` : ""}>
          {d.totalBudget > 0 && <div className="meter"><div style={{ width: `${spentPct}%` }} className={d.cost > d.totalBudget ? "over" : ""} /></div>}
        </Kpi>
      </div>

      <div className="dash">
        <div className="dash-main">
          <div className="card season">
            <div className="season-top">
              <div>
                <p className="eyebrow">In the ground</p>
                <div className="season-n"><span>{num2(liveArea)}</span> {U.short}</div>
                <p className="mut">{live.length} {live.length === 1 ? "field" : "fields"} growing · {thisWeek.length} jobs logged this week</p>
              </div>
              <div className={"season-next" + (ready.length ? " ready" : "")}>
                <Ic n={ready.length ? "PackageCheck" : "CalendarClock"} s={20} />
                <div>
                  <small>{ready.length ? "Ready now" : "Next harvest"}</small>
                  <b>{ready.length ? ready.map((f) => f.name).join(", ") : next ? `${next.f.name} · ${fmtDate(next.c.harvestOn)}` : "None planned"}</b>
                  {!ready.length && next && <small>in {next.c.left} days</small>}
                </div>
              </div>
            </div>
            {s.fields.length === 0 ? (
              <Empty icon="Sprout" title="No fields yet" text="Add your first potato field to see the season timeline." action={!ro && <button className="btn" onClick={() => open("field")}>Add a field</button>} />
            ) : <Timeline fields={s.fields} onOpen={openField} />}
          </div>

          <section>
            <SecHead title="Needs attention">{items.length > 0 && <span className="count">{items.length}</span>}</SecHead>
            {items.length === 0 ? (
              <div className="ok-card"><Ic n="CircleCheck" />All clear. Nothing is overdue or running over budget.</div>
            ) : (
              <div className="card flush">
                {items.slice(0, 6).map((x, i) => (
                  <div className={"attn lv" + x.lv} key={i}>
                    <div className="ai"><Ic n={x.ic} s={18} /></div>
                    <div className="at"><b>{x.title}</b><p>{x.text}</p></div>
                    {!ro && x.act && <button className="btn sm ghost" onClick={() => run(x.act)}>{x.act.label}</button>}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <SecHead title="Latest from the farm"><button className="link" onClick={() => go("activity")}>See all<Ic n="ArrowRight" s={15} /></button></SecHead>
            {recent.length === 0 ? <p className="mut">Nothing logged yet.</p> : <div className="card flush">{recent.map((a) => <ActItem key={a.id} a={a} />)}</div>}
          </section>
        </div>

        <aside className="dash-side">
          <div className="card">
            <SecHead title="Where the money went"><button className="link" onClick={() => go("money")}>Details</button></SecHead>
            <div className="donut-wrap">
              <Donut parts={parts} total={d.cost} fmt={fmt} size={176} />
            </div>
            <div className="legend-list">
              {parts.filter((p) => p.v > 0).sort((a, b) => b.v - a.v).slice(0, 6).map((p) => (
                <div key={p.id}><i style={{ background: p.c }} /><span>{p.name}</span><b>{fmt(p.v)}</b></div>
              ))}
              {d.cost === 0 && <p className="mut">No costs logged yet.</p>}
            </div>
          </div>
          <div className="card">
            <SecHead title="Cash balance" sub="Last 12 weeks" />
            <AreaLine points={trend} fmt={fmt} height={170} label="Cash balance over the last 12 weeks" />
          </div>
          <div className="card mini-sales">
            <SecHead title="Sales" />
            <div className="ms-row"><span>Invoiced</span><b>{fmt(d.revenue)}</b></div>
            <div className="ms-row"><span>Received</span><b>{fmt(d.paid)}</b></div>
            <div className="ms-row"><span>Delivered</span><b>{tn(d.deliveredT)}</b></div>
            <div className="ms-row"><span>Average price</span><b>{d.avgPrice ? `${fmt(d.avgPrice)}/t` : "–"}</b></div>
            {d.overdueList.length > 0 && <p className="ms-warn"><Ic n="AlertTriangle" s={15} />{fmt(sumBy(d.overdueList, dVal))} overdue</p>}
          </div>
        </aside>
      </div>
    </>
  );
}

export function Timeline({ fields, onOpen }) {
  const t = today();
  const rows = fields.filter((f) => f.planted).map((f) => ({ f, c: cycle(f, t), end: addDays(f.planted, f.cycle) })).sort((a, b) => a.f.planted.localeCompare(b.f.planted));
  if (!rows.length) return <p className="mut">Set a planting date on a field to see it here.</p>;
  let start = rows.reduce((m, r) => (r.f.planted < m ? r.f.planted : m), rows[0].f.planted);
  let end = rows.reduce((m, r) => (r.end > m ? r.end : m), rows[0].end);
  if (t < start) start = t;
  if (t > end) end = t;
  start = addDays(start, -4);
  end = addDays(end, 6);
  const total = diff(end, start);
  const pos = (x) => Math.max(0, Math.min(100, (diff(x, start) / total) * 100));
  const ticks = [];
  let m = parse(start);
  m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12);
  while (iso(m) < end) {
    ticks.push({ label: m.toLocaleDateString("en-GB", { month: "short" }), x: pos(iso(m)) });
    m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12);
  }
  const todayX = pos(t);
  return (
    <div className="tl">
      <div className="tl-axis">
        {ticks.map((k, i) => <span key={i} style={{ left: `${k.x}%` }}>{k.label}</span>)}
      </div>
      {rows.map(({ f, c, end: e }) => (
        <button className="tl-row" key={f.id} onClick={() => onOpen(f.id)}>
          <div className="tl-lab"><b>{f.name}</b><span>{c.label}{c.state === "growing" ? ` · day ${c.dap}` : ""}</span></div>
          <div className="tl-lane">
            {ticks.map((k, i) => <u key={i} className="tl-tick" style={{ left: `${k.x}%` }} />)}
            <div className="tl-bar" style={{ left: `${pos(f.planted)}%`, width: `${pos(e) - pos(f.planted)}%` }}><StageSegments c={c} /></div>
            <u className="tl-today" style={{ left: `${todayX}%` }} />
          </div>
        </button>
      ))}
      <div className="tl-key"><span><u className="tl-today-k" />Today</span>{["Emergence", "Leaf growth", "Tuber set", "Bulking", "Maturing"].map((n, i) => <span key={n}><i style={{ background: ["#9C7E5C", "#7DB45E", "#3E9A62", "#E0AF3A", "#C27F3B"][i] }} />{n}</span>)}</div>
    </div>
  );
}

export function ActItem({ a, showField = true }) {
  const { s, fmt, ro, open, typeOf, catColor } = useApp();
  const ty = typeOf(a.type);
  const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
  const where = f ? f.name : "Whole farm";
  return (
    <button className="act" onClick={() => (ro ? open("view", { a }) : open("activity", { edit: a }))}>
      <div className="act-i" style={{ "--ac": catColor(a.cat) } as any}><Ic n={ty.ic} s={18} /></div>
      <div className="act-t">
        <b>{ty.name}{showField ? <span className="mut"> · {where}</span> : null}</b>
        {a.note ? <p>{a.note}</p> : null}
        <small>{relDay(a.date)}{a.workers ? ` · ${a.workers} ${a.workers === 1 ? "worker" : "workers"}` : ""}{a.photo ? " · photo" : ""}</small>
      </div>
      {a.cost > 0 && <div className="act-c">{fmt(a.cost)}</div>}
    </button>
  );
}

export function ActivityView({ a }) {
  const { s, fmt, close, typeOf, catName } = useApp();
  const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
  return (
    <Sheet title={typeOf(a.type).name} onClose={close}>
      <dl className="dl">
        <dt>Date</dt><dd>{fmtLong(a.date)}</dd>
        <dt>Where</dt><dd>{f ? f.name : "Whole farm"}</dd>
        {a.cost > 0 && (<><dt>Cost</dt><dd>{fmt(a.cost)} · {catName(a.cat)}</dd></>)}
        {a.workers > 0 && (<><dt>Workers</dt><dd>{a.workers}</dd></>)}
      </dl>
      {a.note && <p className="note-t">{a.note}</p>}
      {a.photo && <img className="big-photo" src={a.photo} alt="Photo from the farm" />}
    </Sheet>
  );
}
