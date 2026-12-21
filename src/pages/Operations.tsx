import { useMemo, useState } from "react";
import { Ic, cycle, today, sumBy, fmtDate, fmtLong, relDay, addDays, diff, parse, iso, tn, attention, STAGES, GKEYS, SKEYS } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Tabs, Seg, Panel, Empty, Ring, CycleBar, Kpi, Badge, StageSegments, LEVELS } from "../components/ui";
import FarmMap from "../components/FarmMap";
import { Scene } from "../components/FieldScene";
import { ActItem, useRunAction } from "../components/records";
import { HarvestRecord } from "./Production";
import { recentlyDone } from "../lib/metrics";

/* =====================================================================
   Farm Operations: where the work happens. Fields, the season
   timeline, the task board and the full activity log.
   ===================================================================== */
export default function Operations() {
  const { s, d, fmt, ro, open, route, go } = useApp();
  const tab = route.sub || "fields";
  const items = useMemo(() => attention(s, d, today(), fmt), [s, d]);
  const urgent = items.filter((x) => x.lv === 0).length;
  return (
    <>
      <PageHead eyebrow="Farm operations" title={tab === "fields" ? "Fields" : tab === "timeline" ? "Season timeline" : tab === "tasks" ? "Tasks & alerts" : "Activity log"}
        sub={tab === "fields" ? `${s.fields.length} ${s.fields.length === 1 ? "field" : "fields"} on the farm` : tab === "timeline" ? "Growth stages across every field" : tab === "tasks" ? "What needs doing, most urgent first" : "Every job logged on the farm"}>
        {!ro && tab === "fields" && <button className="btn" onClick={() => open("field")}><Ic n="Plus" s={18} />New field</button>}
        {!ro && tab !== "fields" && <button className="btn" onClick={() => open("activity")}><Ic n="Plus" s={18} />Log work</button>}
      </PageHead>
      <Tabs value={tab} onChange={(k) => go(`operations/${k}`)} items={[["fields", "Fields", s.fields.length], ["timeline", "Timeline"], ["tasks", "Tasks", items.length, urgent ? "bad" : ""], ["activity", "Activity log"]]} />
      {tab === "fields" ? <FieldsTab /> : tab === "timeline" ? <TimelineTab /> : tab === "tasks" ? <TasksTab items={items} /> : <ActivityTab />}
    </>
  );
}

/* ---------------- fields ---------------- */
function FieldsTab() {
  const { s, d, fmt, U, ro, open, openField } = useApp();
  const [flt, setFlt] = useState("live");
  const t = today();
  if (s.fields.length === 0) return <div className="panel"><Empty icon="Sprout" title="No fields yet" text="Add a field with its size, variety and planting date. The app works out the growth stages for you." action={!ro && <button className="btn" onClick={() => open("field")}>Add your first field</button>} /></div>;
  const all = s.fields.map((f) => ({ f, c: cycle(f, t) }));
  const list = all.filter(({ c }) => (flt === "all" ? true : flt === "live" ? c.state !== "harvested" : c.state === "harvested"));
  const liveArea = sumBy(all.filter((x) => x.c.state === "growing" || x.c.state === "ready"), (x) => x.f.area);
  return (
    <>
      <div className="kpis">
        <Kpi icon="Layers" label="Total land" value={`${num(sumBy(s.fields, (f) => f.area))} ${U.short}`} sub={`${s.fields.length} fields`} />
        <Kpi icon="Sprout" label="Under crop" value={`${num(liveArea)} ${U.short}`} sub={`${all.filter((x) => x.c.state === "growing").length} growing now`} />
        <Kpi icon="Package" label="Ready to harvest" value={String(all.filter((x) => x.c.state === "ready").length)} sub={all.some((x) => x.c.state === "ready") ? "Plan the dig" : "None yet"} />
        <Kpi icon="Wallet" label={`Avg cost per ${U.one}`} value={fmt(d.cost && sumBy(s.fields, (f) => f.area) ? sumBy(s.fields, (f) => d.costByField[f.id] || 0) / sumBy(s.fields, (f) => f.area) : 0)} sub="Field work only" />
      </div>
      <div className="grid g-73" style={{ marginTop: "var(--gap)" }}>
        <Panel title="Farm layout" sub="Blocks to scale by area. Tap one to open it.">
          <FarmMap />
        </Panel>
        <section className="panel">
          <div className="panel-h"><div><h3>All fields</h3><p>{list.length} shown</p></div><div className="act"><Seg value={flt} onChange={setFlt} options={[["live", "Active"], ["done", "Harvested"], ["all", "All"]]} label="Filter fields" /></div></div>
          <div className="panel-b flush rows">
            {list.length === 0 ? <p className="mut" style={{ padding: "12px 22px" }}>No fields in this view.</p> : list.map(({ f, c }) => (
              <button className="frow" key={f.id} onClick={() => openField(f.id)}>
                <Ring pct={c.state === "harvested" ? 1 : c.pct} size={46} stroke={5} color={c.color}>{c.state === "growing" || c.state === "ready" ? <b style={{ fontSize: 13 }}>{Math.round(Math.min(1, c.pct) * 100)}</b> : <Ic n={c.state === "harvested" ? "Check" : "CalendarDays"} s={16} />}</Ring>
                <span className="fr-m">
                  <b>{f.name}</b>
                  <small>{U.ar(f.area)} · {f.variety || "variety not set"}</small>
                  <CycleBar f={f} />
                </span>
                <span className="fr-r">
                  <Badge color={c.color}>{c.label}</Badge>
                  <small>{c.state === "growing" ? `Harvest ~${fmtDate(c.harvestOn)}` : c.state === "ready" ? `${c.over} days past maturity` : c.state === "planned" ? (c.startsIn != null ? `Plants in ${c.startsIn} days` : "No date") : `${fmt((d.costByField[f.id] || 0) / f.area)} / ${U.one}`}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
const num = (n) => (Math.round(n * 10) / 10).toLocaleString("en-US");

/* ---------------- field detail ---------------- */
export function FieldDetail({ f }) {
  const { s, d, fmt, U, ro, open, go } = useApp();
  const t = today();
  const c = cycle(f, t);
  const cost = d.costByField[f.id] || 0;
  const hv = s.harvests.filter((h) => h.fieldId === f.id);
  const gross = sumBy(hv, (h) => sumBy(GKEYS, (k) => +h.grades[k]));
  const mkt = sumBy(hv, (h) => sumBy(SKEYS, (k) => +h.grades[k]));
  const acts = s.acts.filter((a) => a.fieldId === f.id).sort((a, b) => b.date.localeCompare(a.date));
  const [all, setAll] = useState(false);
  const prevTo = [0, ...STAGES.map((x) => x.to)];
  const target = f.area * (+s.meta.yieldTarget || 0);
  const crew = sumBy(acts, (a) => +a.workers);
  return (
    <>
      <button className="back" onClick={() => go("operations/fields")}><Ic n="ChevronLeft" s={18} />All fields</button>
      <section className="fhero">
        <Scene pct={c.pct} state={c.state} />
        <div className="fhero-c">
          <div><h1>{f.name}</h1><p>{U.ar(f.area)} · {f.variety || "variety not set"}{f.lot ? ` · seed lot ${f.lot}` : ""}</p></div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Badge color={c.color}>{c.label}{c.state === "growing" ? ` · day ${c.dap}` : ""}</Badge>
            {!ro && <button className="btn on-forest sm" onClick={() => open("field", { edit: f })}><Ic n="Pencil" s={15} />Edit</button>}
          </div>
        </div>
      </section>

      {!ro && (
        <div className="quick">
          <button className="btn secondary" onClick={() => open("activity", { preset: { fieldIds: [f.id] } })}><Ic n="ClipboardList" s={18} />Log work</button>
          {!f.harvested ? <button className="btn" onClick={() => open("harvest", { preset: { fieldId: f.id } })}><Ic n="Package" s={18} />Record harvest</button> : <button className="btn secondary" onClick={() => go("production/harvests")}><Ic n="Package" s={18} />See harvests</button>}
        </div>
      )}

      <div className="kpis" style={{ marginTop: "var(--gap)" }}>
        <Kpi icon="Wallet" label="Cost to date" value={fmt(cost)} sub={`${fmt(cost / f.area)} per ${U.one}`} />
        <Kpi icon="Wheat" label="Yield" value={hv.length ? `${tn(gross / f.area)}` : "Not yet"} sub={hv.length ? `per ${U.one} · ${tn(gross)} total` : `Target ${tn(target)}`} />
        <Kpi icon="BadgeCheck" label="Sellable" value={gross ? `${Math.round((mkt / gross) * 100)}%` : "–"} sub={gross ? `${tn(mkt)} in sizes` : "After harvest"} />
        <Kpi icon="HardHat" label="Worker-days" value={String(crew)} sub={`${acts.length} jobs logged`} />
      </div>

      <div className="grid g-73" style={{ marginTop: "var(--gap)" }}>
        <div className="stack">
          <Panel title="Growth cycle" sub={f.planted ? `Planted ${fmtLong(f.planted)}` : "No planting date"}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, marginBottom: 10 }}>
              <span className="stage-big">{c.label}</span>
              <span className="mut sm">{c.state === "growing" ? `${Math.round(c.pct * 100)}% through the cycle` : c.state === "ready" ? `${c.over} days past maturity` : ""}</span>
            </div>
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
          </Panel>
          {f.planted && (
            <Panel title="Stage calendar" sub="Estimated from the days to maturity set for this field" flush>
              {STAGES.map((x, i) => {
                const from = addDays(f.planted, Math.round(prevTo[i] * f.cycle));
                const to = addDays(f.planted, Math.round(x.to * f.cycle));
                const now = c.state === "growing" && c.idx === i;
                return <div className={"gs" + (now ? " now" : "")} key={x.k}><i style={{ background: x.c }} /><b>{x.name}{now && <em>Now</em>}</b><span>{fmtDate(from)} – {fmtDate(to)}</span></div>;
              })}
            </Panel>
          )}
        </div>
        <Panel title="Field history" sub={`${acts.length} ${acts.length === 1 ? "entry" : "entries"}`} flush>
          {acts.length === 0 ? <p className="mut" style={{ padding: "8px 22px 18px" }}>No work logged on this field yet.</p> : (
            <>
              <div className="feed">{(all ? acts : acts.slice(0, 8)).map((a) => <ActItem key={a.id} a={a} showField={false} />)}</div>
              {acts.length > 8 && <button className="more" onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${acts.length}`}<Ic n={all ? "ChevronUp" : "ChevronDown"} s={16} /></button>}
            </>
          )}
        </Panel>
      </div>

      {hv.length > 0 && (
        <section className="sec">
          <div className="sec-h"><div><h2>Harvest</h2><p>{tn(gross)} from this field</p></div></div>
          <div className="panel rows">{hv.map((h) => <HarvestRecord key={h.id} h={h} />)}</div>
        </section>
      )}
    </>
  );
}

/* ---------------- season timeline ---------------- */
function TimelineTab() {
  const { s, openField } = useApp();
  if (!s.fields.length) return <div className="panel"><Empty icon="CalendarRange" title="No fields yet" text="Add fields with planting dates to see the season laid out here." /></div>;
  return (
    <Panel title="Season at a glance" sub="Each bar runs from planting to expected maturity. Tap a field to see its stage dates.">
      <Timeline fields={s.fields} onOpen={openField} />
    </Panel>
  );
}

export function Timeline({ fields, onOpen }) {
  const t = today();
  const [sel, setSel] = useState(null);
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
  const pick = rows.find((r) => r.f.id === sel);
  const prevTo = [0, ...STAGES.map((x) => x.to)];
  return (
    <>
      <div className="tl-wrap">
        <div className="tl">
          <div className="tl-axis">
            {ticks.map((k, i) => <span key={i} style={{ left: `${k.x}%` }}>{k.label}</span>)}
          </div>
          <div style={{ position: "relative" }}>
            {rows.map(({ f, c, end: e }, i) => (
              <button className={"tl-row" + (sel === f.id ? " on" : "")} key={f.id} onClick={() => setSel(sel === f.id ? null : f.id)} aria-expanded={sel === f.id}>
                <div className="tl-lab"><b>{f.name}</b><span>{c.label}{c.state === "growing" ? ` · day ${c.dap}` : ""}</span></div>
                <div className="tl-lane">
                  {ticks.map((k, j) => <u key={j} className="tl-tick" style={{ left: `${k.x}%` }} />)}
                  <div className="tl-bar" style={{ left: `${pos(f.planted)}%`, width: `${pos(e) - pos(f.planted)}%`, animationDelay: `${i * 70}ms` }}><StageSegments c={c} /></div>
                </div>
              </button>
            ))}
            <div style={{ position: "absolute", inset: 0, left: "var(--tl-lab)", pointerEvents: "none" }}><u className="tl-today" style={{ left: `${todayX}%` }}><b>Today</b></u></div>
          </div>
        </div>
      </div>
      <div className="tl-key">{STAGES.map((x) => <span key={x.k}><i style={{ background: x.c }} />{x.name}</span>)}</div>
      {pick && (
        <div className="tl-detail">
          <div className="tl-detail-h">
            <h4>{pick.f.name}<Badge color={pick.c.color}>{pick.c.label}</Badge></h4>
            <button className="link" onClick={() => onOpen(pick.f.id)}>Open field<Ic n="ArrowRight" s={14} /></button>
          </div>
          <div className="tl-stages">
            {STAGES.map((x, i) => (
              <div key={x.k} className={pick.c.state === "growing" && pick.c.idx === i ? "now" : ""}>
                <small><i style={{ background: x.c }} />{x.name}</small>
                <b>{fmtDate(addDays(pick.f.planted, Math.round(prevTo[i] * pick.f.cycle)))} – {fmtDate(addDays(pick.f.planted, Math.round(x.to * pick.f.cycle)))}</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------- tasks ---------------- */
function TasksTab({ items }) {
  const { s, ro, typeOf } = useApp();
  const run = useRunAction();
  const [flt, setFlt] = useState("open");
  const [openK, setOpenK] = useState<string | null>(null);
  const done = recentlyDone(s, 7);
  const lanes = [0, 1, 2].map((lv) => ({ ...LEVELS[lv], list: items.filter((x) => x.lv === lv) }));
  const showOpen = flt === "open" || flt === "all";
  const showDone = flt === "done" || flt === "all";
  return (
    <>
      <div className="kpis">
        {lanes.map((l) => <Kpi key={l.k} label={l.name} value={String(l.list.length)} sub={l.k === 0 ? "Act today" : l.k === 1 ? "Within a few days" : "Plan ahead"} tone={l.k === 0 && l.list.length ? "neg" : ""} />)}
        <Kpi label="Done this week" value={String(done.length)} sub="Jobs logged in 7 days" />
      </div>
      <div style={{ margin: "var(--gap) 0 12px" }}><Seg value={flt} onChange={setFlt} options={[["open", "Open"], ["done", "Completed"], ["all", "All"]]} label="Show tasks" /></div>
      <div className="panel">
        {showOpen && (items.length === 0 ? <div className="all-clear"><Ic n="CircleCheck" s={22} />No open tasks. Sprays, payments and budgets are all on track.</div> : lanes.filter((l) => l.list.length).map((l) => (
          <div key={l.k}>
            <div className="lane-h"><i style={{ background: l.c }} />{l.name}<span>{l.list.length}</span></div>
            {l.list.map((x, i) => {
              const k = `${l.k}-${i}`;
              const isOpen = openK === k;
              return (
                <div className={"task" + (isOpen ? " open" : "")} key={k}>
                  <button className="task-b" onClick={() => setOpenK(isOpen ? null : k)} aria-expanded={isOpen}>
                    <span className={"ri lv" + x.lv}><Ic n={x.ic} s={17} /></span>
                    <span className="rt"><b>{x.title}</b><small>{x.text}</small></span>
                    <span className={"pill " + l.tone}>{l.name}</span>
                    <Ic n="ChevronDown" s={18} className="chev" />
                  </button>
                  {isOpen && (
                    <div className="task-d">
                      <p>{x.text} {x.lv === 0 ? "This is past due, so it is at the top of the list." : x.lv === 1 ? "Plan to handle this in the next few days." : "Nothing to do yet, but keep it on the plan."}</p>
                      {!ro && x.act && <button className="btn sm" onClick={() => run(x.act)}>{x.act.label}<Ic n="ArrowRight" s={15} /></button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )))}
        {showDone && (
          <div>
            <div className="lane-h"><i style={{ background: "var(--accent)" }} />Completed · last 7 days<span>{done.length}</span></div>
            {done.length === 0 ? <p className="mut" style={{ padding: "14px 22px" }}>No work logged this week.</p> : done.slice(0, 12).map((a) => {
              const ty = typeOf(a.type);
              const f = a.fieldId ? s.fields.find((y) => y.id === a.fieldId) : null;
              return (
                <div className="task" key={a.id}>
                  <div className="task-b" style={{ cursor: "default" }}>
                    <span className="ri done"><Ic n="Check" s={17} /></span>
                    <span className="rt"><b>{ty.name} · {f ? f.name : "Whole farm"}</b><small>{relDay(a.date)}{a.workers ? ` · ${a.workers} ${a.workers === 1 ? "worker" : "workers"}` : ""}{a.note ? ` · ${a.note}` : ""}</small></span>
                    <span className="pill good">Done</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

/* ---------------- activity log ---------------- */
function ActivityTab() {
  const { s, fmt, ro, open, catColor } = useApp();
  const [cf, setCf] = useState("all");
  const [fid, setFid] = useState("all");
  const [qq, setQ] = useState("");
  const [limit, setLimit] = useState(40);
  const q = qq.trim().toLowerCase();
  const list = s.acts
    .filter((a) => (cf === "all" || a.cat === cf) && (fid === "all" || (fid === "farm" ? !a.fieldId : a.fieldId === fid)))
    .filter((a) => !q || (a.note || "").toLowerCase().includes(q) || (s.types.find((t) => t.id === a.type)?.name || "").toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date));
  const byDate = [];
  list.slice(0, limit).forEach((a) => { const g = byDate.find((x) => x[0] === a.date); if (g) g[1].push(a); else byDate.push([a.date, [a]]); });
  return (
    <>
      <div className="filters">
        <label className="search"><Ic n="Search" s={18} /><input type="search" placeholder="Search notes and work types" value={qq} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" /></label>
        <select aria-label="Filter by field" value={fid} onChange={(e) => setFid(e.target.value)}>
          <option value="all">All fields</option><option value="farm">Whole farm only</option>
          {s.fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </div>
      <div className="chips scroll">
        <button className={"chip" + (cf === "all" ? " on" : "")} onClick={() => setCf("all")}>All categories</button>
        {s.cats.map((c) => <button key={c.id} className={"chip" + (cf === c.id ? " on" : "")} onClick={() => setCf(c.id)}><i className="dot" style={{ background: catColor(c.id) }} />{c.name}</button>)}
      </div>
      {list.length > 0 && <p className="results">{list.length} {list.length === 1 ? "entry" : "entries"} · {fmt(sumBy(list, (a) => +a.cost))} total cost{ro ? "" : " · tap an entry to edit it"}</p>}
      {byDate.length === 0 ? (
        <div className="panel" style={{ marginTop: 14 }}><Empty icon="ClipboardList" title={s.acts.length ? "No matching entries" : "Nothing here yet"} text={s.acts.length ? "Try another search or filter." : "Spraying, feeding, weeding and expenses all show up here as they are logged."} action={!ro && !s.acts.length && <button className="btn" onClick={() => open("activity")}>Log the first job</button>} /></div>
      ) : byDate.map(([date, items], i) => (
        <section key={date}>
          <div className={"day-h" + (i === 0 ? " first" : "")} style={i === 0 ? { marginTop: 18 } : undefined}><b>{relDay(date)}</b><span>{fmtLong(date)}</span></div>
          <div className="panel"><div className="feed">{items.map((a) => <ActItem key={a.id} a={a} />)}</div></div>
        </section>
      ))}
      {list.length > limit && <button className="btn secondary wide" style={{ marginTop: 16 }} onClick={() => setLimit(limit + 40)}>Show older entries</button>}
    </>
  );
}
