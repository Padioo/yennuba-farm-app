import { useMemo, useState } from "react";
import { Ic, cycle, today, sumBy, fmtDate, fmtLong, relDay, num2, tn, addDays, diff, parse, iso, attention, emptyState, dVal, GKEYS, pad } from "../lib/model";
import { useApp } from "../context";
import { Empty, StageSegments, Sheet } from "../components/ui";
import { Donut, AreaLine, Gauge } from "../components/charts";
import { Count, Tile } from "../components/fx";
import WeatherTile from "../components/Weather";
import FieldSpotlight from "../components/FieldScene";
import { balanceAt, buildReport, pctChange, PERIODS, PeriodKind } from "../lib/reports";

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const PERIOD_NAME = { weekly: "This week", biweekly: "This fortnight", monthly: "This month", quarterly: "This quarter", yearly: "This year" };

export function Delta({ v, upGood = true }) {
  if (v === undefined) return null;
  if (v === null) return <span className="delta flat">New</span>;
  if (Math.abs(v) < 0.005) return <span className="delta flat">0%</span>;
  const good = v > 0 === upGood;
  return <span className={"delta " + (good ? "up" : "down")}><Ic n={v > 0 ? "ArrowUpRight" : "ArrowDownRight"} s={13} />{Math.abs(Math.round(v * 100))}%</span>;
}

function Mini({ i, icon, label, value, children = null, tone = "" }) {
  return (
    <Tile i={i} className="card mini">
      <div className="mini-h"><span>{label}</span><span className={"mini-i " + tone}><Ic n={icon} s={18} /></span></div>
      <div className="mini-v"><Count text={value} /></div>
      {children}
    </Tile>
  );
}

export default function Home() {
  const { s, d, fmt, U, ro, open, go, openField, setSub, update, catColor, toastMsg, grades } = useApp();
  const t = today();
  const [kind, setKind] = useState<PeriodKind>("monthly");
  const [metric, setMetric] = useState("bal");
  const [busy, setBusy] = useState(false);
  const r = useMemo(() => buildReport(s, kind, 0), [s, kind]);
  const items = useMemo(() => attention(s, d, t, fmt), [s, d]);
  const live = s.fields.filter((f) => ["growing", "ready"].includes(cycle(f, t).state));
  const liveArea = sumBy(live, (f) => f.area);
  const allArea = sumBy(s.fields, (f) => f.area);
  const expected = d.gross + liveArea * (+s.meta.yieldTarget || 0);
  const parts = [...s.cats.map((c) => ({ id: c.id, name: c.name, v: d.byCat[c.id], c: catColor(c.id) })), ...(d.uncat > 0 ? [{ id: "_u", name: "Uncategorised", v: d.uncat, c: "#9AA19A" }] : [])];
  const recent = [...s.acts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const gradeTotals = grades.map((g) => ({ ...g, v: sumBy(s.harvests, (h) => +h.grades[g.k] || 0) }));

  // finance analysis, last 8 months
  const series = useMemo(() => {
    const base = parse(t);
    const out = [];
    for (let i = 7; i >= 0; i--) {
      const m0 = new Date(base.getFullYear(), base.getMonth() - i, 1, 12);
      const key = `${m0.getFullYear()}-${pad(m0.getMonth() + 1)}`;
      const end = i === 0 ? t : iso(new Date(m0.getFullYear(), m0.getMonth() + 1, 0, 12));
      const inMonth = (x) => x && x.slice(0, 7) === key;
      out.push({
        label: m0.toLocaleDateString("en-GB", { month: "short" }),
        tipLabel: m0.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
        bal: balanceAt(s, end),
        out: sumBy(s.acts.filter((a) => inMonth(a.date)), (a) => +a.cost),
        sales: sumBy(s.deliveries.filter((x) => inMonth(x.date)), dVal),
      });
    }
    return out;
  }, [s]);
  const METRICS = { bal: ["Cash balance", "var(--brand)"], out: ["Spending", "#E8890C"], sales: ["Sales", "#2F7FE0"] };

  const run = (a) => {
    if (!a) return;
    if (a.kind === "activity") open("activity", { preset: { type: a.type, fieldIds: [a.id] } });
    else if (a.kind === "harvest") open("harvest", { preset: { fieldId: a.id } });
    else if (a.kind === "deliveries") { setSub("deliveries"); go("harvest"); }
    else if (a.kind === "money") go("money");
  };
  const exportPdf = async () => {
    setBusy(true);
    try { const m = await import("../lib/exporters"); m.downloadPdf(s, r); toastMsg("Report downloaded"); } catch (e) { toastMsg("Could not create the PDF"); }
    setBusy(false);
  };

  return (
    <>
      <div className="hero-head">
        <div className="hh-t">
          <h1>{greeting()}{s.meta.owner ? `, ${s.meta.owner.split(" ")[0]}` : ""}!</h1>
          <p>Monitor {s.meta.farm} with live figures from the field.</p>
        </div>
        <div className="hh-a">
          <label className="select-pill">
            <Ic n="CalendarDays" s={16} />
            <select value={kind} onChange={(e) => setKind(e.target.value as PeriodKind)} aria-label="Period">
              {PERIODS.map(([k]) => <option key={k} value={k}>{PERIOD_NAME[k]}</option>)}
            </select>
            <Ic n="ChevronDown" s={15} />
          </label>
          <button className="btn" onClick={exportPdf} disabled={busy}>{busy ? <Ic n="Loader2" s={17} className="spin" /> : <Ic n="Download" s={17} />}Export</button>
        </div>
      </div>

      {s.meta.demo && (
        <div className="demo">
          <Ic n="Sparkles" s={18} />
          <div><b>You’re exploring demo data.</b> Clear it whenever you’re ready to start your real records.</div>
          {!ro && <button className="btn sm ghost" onClick={() => update((st) => emptyState(st), "Demo data cleared", true)}>Clear demo</button>}
        </div>
      )}

      <div className="hgrid">
        <Tile i={0} className="card a-wx"><WeatherTile /></Tile>

        <Tile i={1} className="card a-prod">
          <div className="t-head"><div><h2>Production overview</h2><p>{expected > d.gross ? `~${tn(expected - d.gross)} more expected from growing fields` : "Harvest by size grade"}</p></div><span className="chip-s">Season</span></div>
          <div className="gauge-wrap">
            <Gauge parts={gradeTotals.map((g) => ({ v: g.v, c: g.c }))} capacity={d.gross} center={tn(d.gross)} sub="Total harvested" />
          </div>
          <div className="g-legend">
            {gradeTotals.map((g) => <span key={g.k}><i style={{ background: g.c }} />{g.name}<b>{d.gross ? Math.round((g.v / d.gross) * 100) : 0}%</b></span>)}
          </div>
        </Tile>

        <div className="a-stats">
          <Mini i={2} icon="Layers" label="Land under crop" value={`${num2(liveArea)} ${U.short}`} tone="green">
            <p className="mini-s">{live.length} of {s.fields.length} fields growing · {num2(allArea)} {U.short} total</p>
          </Mini>
          <Mini i={3} icon="TrendingUp" label={`Revenue · ${PERIOD_NAME[kind].toLowerCase()}`} value={fmt(r.cur.invoiced)} tone="blue">
            <p className="mini-s"><Delta v={pctChange(r.cur.invoiced, r.prev.invoiced)} /> vs {fmt(r.prev.invoiced)} before</p>
          </Mini>
          <Mini i={4} icon="Landmark" label="Cash in bank" value={fmt(d.cash)} tone={d.cash < 0 ? "red" : "gold"}>
            <p className="mini-s">{fmt(d.owed)} owed to us{d.overdueList.length ? ` · ${d.overdueList.length} late` : ""}</p>
          </Mini>
          <Mini i={5} icon="Wallet" label={`Spent · ${PERIOD_NAME[kind].toLowerCase()}`} value={fmt(r.cur.spent)} tone="purple">
            <p className="mini-s"><Delta v={pctChange(r.cur.spent, r.prev.spent)} upGood={false} /> {d.totalBudget ? `${Math.round((d.cost / d.totalBudget) * 100)}% of season budget` : ""}</p>
          </Mini>
        </div>

        <Tile i={6} className="card a-chart">
          <div className="t-head">
            <div><h2>Financial analysis</h2><p>Last 8 months</p></div>
            <div className="tabs-s" role="tablist">
              {Object.entries(METRICS).map(([k, [l]]) => <button key={k} role="tab" aria-selected={metric === k} className={metric === k ? "on" : ""} onClick={() => setMetric(k)}>{l}</button>)}
            </div>
          </div>
          <AreaLine key={metric} points={series.map((p) => ({ label: p.label, tipLabel: p.tipLabel, v: p[metric] }))} fmt={fmt} color={METRICS[metric][1]} height={290} name={METRICS[metric][0]} label={`${METRICS[metric][0]} over the last 8 months`} />
        </Tile>

        <Tile i={7} className="card flush a-spot"><FieldSpotlight /></Tile>

        <Tile i={8} className="card a-tasks">
          <div className="t-head">
            <div><h2>Tasks & alerts</h2><p>{items.length ? `${items.length} need attention` : "All clear"}</p></div>
            {!ro && <button className="btn sm" onClick={() => open("activity")}><Ic n="Plus" s={16} />Log work</button>}
          </div>
          {items.length === 0 ? (
            <div className="ok-card"><Ic n="CircleCheck" />Nothing is overdue or running over budget.</div>
          ) : (
            <div className="tasks">
              <div className="task th"><span>Task</span><span>Details</span><span>Status</span><span /></div>
              {items.slice(0, 5).map((x, k) => (
                <div className="task" key={k}>
                  <span className="task-n"><i className={"ti lv" + x.lv}><Ic n={x.ic} s={16} /></i><b>{x.title}</b></span>
                  <span className="task-d">{x.text}</span>
                  <span><em className={"status lv" + x.lv}>{x.lv === 0 ? "Urgent" : x.lv === 1 ? "Due soon" : "Upcoming"}</em></span>
                  <span className="task-a">{!ro && x.act && <button className="link" onClick={() => run(x.act)}>{x.act.label}<Ic n="ArrowRight" s={14} /></button>}</span>
                </div>
              ))}
            </div>
          )}
        </Tile>

        <Tile i={9} className="card a-fields">
          <div className="t-head"><div><h2>Field summary</h2><p>{s.fields.length} fields</p></div><button className="link" onClick={() => go("fields")}>View all</button></div>
          {s.fields.length === 0 ? <Empty icon="Sprout" title="No fields yet" text="Add your first field." action={!ro && <button className="btn" onClick={() => open("field")}>Add a field</button>} /> : (
            <div className="fsum">
              {s.fields.map((f) => {
                const c = cycle(f, t);
                const hv = sumBy(s.harvests.filter((h) => h.fieldId === f.id), (h) => sumBy(GKEYS, (k) => +h.grades[k]));
                return (
                  <button key={f.id} className="fs-row" onClick={() => openField(f.id)}>
                    <span className="fs-i" style={{ "--fc": c.color } as any}><Ic n={c.state === "harvested" ? "PackageCheck" : c.state === "ready" ? "Package" : "Sprout"} s={17} /></span>
                    <span className="fs-t"><b>{f.name}</b><small>{c.label}{c.state === "growing" ? ` · day ${c.dap}` : ""}</small></span>
                    <span className="fs-p">
                      {c.state === "growing" ? <span className="fs-bar"><i style={{ width: `${Math.round(c.pct * 100)}%`, background: c.color }} /></span> : null}
                      <b>{hv ? tn(hv) : c.state === "growing" ? `${Math.round(c.pct * 100)}%` : U.ar(f.area)}</b>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Tile>

        <Tile i={10} className="card flush a-feed">
          <div className="t-head pad-h"><div><h2>Latest from the farm</h2><p>Live log of work in the field</p></div><button className="link" onClick={() => go("activity")}>See all</button></div>
          {recent.length === 0 ? <p className="mut pad-h">Nothing logged yet.</p> : <div className="feed">{recent.map((a) => <ActItem key={a.id} a={a} />)}</div>}
        </Tile>

        <Tile i={11} className="card a-spend">
          <div className="t-head"><div><h2>Where the money went</h2><p>Season to date</p></div><button className="link" onClick={() => go("money")}>Details</button></div>
          <div className="spend">
            <Donut parts={parts} total={d.cost} fmt={fmt} size={168} />
            <div className="legend-list">
              {parts.filter((p) => p.v > 0).sort((a, b) => b.v - a.v).slice(0, 5).map((p) => (
                <div key={p.id}><i style={{ background: p.c }} /><span>{p.name}</span><b>{fmt(p.v)}</b></div>
              ))}
              {d.cost === 0 && <p className="mut">No costs logged yet.</p>}
            </div>
          </div>
        </Tile>

        <Tile i={12} className="card a-time">
          <div className="t-head"><div><h2>Season timeline</h2><p>Growth stages across every field</p></div></div>
          {s.fields.length === 0 ? <p className="mut">No fields yet.</p> : <Timeline fields={s.fields} onOpen={openField} />}
        </Tile>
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
      {rows.map(({ f, c, end: e }, i) => (
        <button className="tl-row" key={f.id} onClick={() => onOpen(f.id)}>
          <div className="tl-lab"><b>{f.name}</b><span>{c.label}{c.state === "growing" ? ` · day ${c.dap}` : ""}</span></div>
          <div className="tl-lane">
            {ticks.map((k, j) => <u key={j} className="tl-tick" style={{ left: `${k.x}%` }} />)}
            <div className="tl-bar" style={{ left: `${pos(f.planted)}%`, width: `${pos(e) - pos(f.planted)}%`, animationDelay: `${i * 80}ms` }}><StageSegments c={c} /></div>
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
