import { useMemo, useState } from "react";
import { Ic, fmtDate, tn } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Kpi, SecHead, Badge, Empty } from "../components/ui";
import { Columns, AreaLine, BarList, StackBar, Legend } from "../components/charts";
import { PERIODS, PeriodKind, buildReport, highlights, pctChange, relativeName } from "../lib/reports";
import { catColorAt } from "../lib/format";

const IN_C = "var(--brand)";
const OUT_C = "#f2a600";

export default function Reports() {
  const { s, fmt, U, grades, typeOf, toastMsg } = useApp();
  const [kind, setKind] = useState<PeriodKind>("weekly");
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState("");
  const [allLog, setAllLog] = useState(false);
  const r = useMemo(() => buildReport(s, kind, offset), [s, kind, offset]);
  const hl = useMemo(() => highlights(r, s, fmt), [r, fmt]);
  const pick = (k) => { setKind(k); setOffset(0); setAllLog(false); };

  const pdf = async () => {
    setBusy("pdf");
    try {
      const m = await import("../lib/exporters");
      m.downloadPdf(s, r);
      toastMsg && toastMsg("PDF report downloaded");
    } catch (e) {
      console.error(e);
      toastMsg && toastMsg("Could not create the PDF. Try Print instead.");
    }
    setBusy("");
  };
  const csv = async () => { const m = await import("../lib/exporters"); m.downloadCsv(s, r); toastMsg && toastMsg("Spreadsheet downloaded"); };

  const { cur, prev } = r;
  const unit = PERIODS.find((p) => p[0] === kind)[2].toLowerCase();
  const catRows = r.byCat.filter((c) => c.v > 0).sort((a, b) => b.v - a.v).map((c) => ({ id: c.id, name: c.name, v: c.v, c: catColorAt(c.idx), sub: `${Math.round((c.v / (cur.spent || 1)) * 100)}% of spend` }));
  const typeRows = r.byType.slice(0, 8).map((x) => ({ id: x.id, name: x.name, v: x.n, sub: x.cost ? `${fmt(x.cost)} · ${x.workers} worker-days` : x.workers ? `${x.workers} worker-days` : null }));
  const gParts = grades.map((g) => ({ name: g.name, v: r.grades[g.k] || 0, c: g.c }));
  const log = [...cur.acts].sort((a, b) => b.date.localeCompare(a.date));
  const balPts = r.buckets.map((b) => ({ label: b.label, tipLabel: b.start === b.end ? fmtDate(b.start) : `${fmtDate(b.start)} – ${fmtDate(b.end)}`, v: b.balance }));
  const colData = r.buckets.map((b) => ({ ...b, tipLabel: b.start === b.end ? fmtDate(b.start) : `${fmtDate(b.start)} – ${fmtDate(b.end)}` }));
  const nothing = cur.jobs === 0 && cur.invoiced === 0 && cur.received === 0 && cur.gross === 0 && cur.capitalIn === 0;

  return (
    <div className="reports">
      <PageHead title="Reports" sub="Farm performance for stakeholders, ready to download and share" />

      <div className="rp-bar no-print">
        <div className="seg scrollx" role="tablist" aria-label="Report period">
          {PERIODS.map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? "on" : ""} onClick={() => pick(k)}>{l}</button>)}
        </div>
      </div>

      <div className="rp-head">
        <div className="rp-nav no-print-hide">
          <button className="icon-btn bordered no-print" onClick={() => setOffset(offset - 1)} aria-label={`Previous ${unit}`}><Ic n="ChevronLeft" /></button>
          <div className="rp-label">
            <small>{relativeName(kind, offset)}{r.toDate ? " · to date" : ""}</small>
            <b>{r.label}</b>
            {(kind === "monthly" || kind === "quarterly" || kind === "yearly") && <span>{fmtDate(r.start)} – {fmtDate(r.end)}</span>}
          </div>
          <button className="icon-btn bordered no-print" onClick={() => setOffset(offset + 1)} disabled={offset >= 0} aria-label={`Next ${unit}`}><Ic n="ChevronRight" /></button>
        </div>
        <div className="rp-dl no-print">
          <button className="btn" onClick={pdf} disabled={!!busy}><Ic n={busy === "pdf" ? "Loader2" : "FileDown"} s={18} className={busy === "pdf" ? "spin" : ""} />PDF</button>
          <button className="btn ghost" onClick={csv}><Ic n="Sheet" s={18} />Excel (CSV)</button>
          <button className="btn ghost" onClick={() => window.print()}><Ic n="Printer" s={18} />Print</button>
        </div>
      </div>
      <p className="print-only rp-print-h">{s.meta.farm} · {PERIODS.find((p) => p[0] === kind)[1]} report · {r.label}</p>

      <div className="card hl">
        <SecHead title="Highlights" sub={`Compared with ${r.prevLabel}${r.toDate ? ` (first ${r.days} ${r.days === 1 ? "day" : "days"})` : ""}`} />
        <ul>
          {hl.map((h, i) => <li key={i} className={h.tone}><Ic n={h.tone === "bad" ? "AlertCircle" : h.tone === "warn" ? "AlertTriangle" : h.tone === "good" ? "CircleCheck" : "Info"} s={17} /><span>{h.text}</span></li>)}
        </ul>
      </div>

      <div className="kgrid">
        <Kpi icon="Wallet" label="Money spent" value={fmt(cur.spent)} delta={pctChange(cur.spent, prev.spent)} upGood={false} sub={`vs ${fmt(prev.spent)}`} />
        <Kpi icon="Receipt" label="Sales invoiced" value={fmt(cur.invoiced)} delta={pctChange(cur.invoiced, prev.invoiced)} sub={`vs ${fmt(prev.invoiced)}`} />
        <Kpi icon="HandCoins" label="Cash received" value={fmt(cur.received)} delta={pctChange(cur.received, prev.received)} sub={cur.capitalIn ? `+ ${fmt(cur.capitalIn)} capital` : `vs ${fmt(prev.received)}`} />
        <Kpi icon="Landmark" label="Cash at end" value={fmt(r.closeBal)} tone={r.closeBal < 0 ? "neg" : ""} sub={`Opened at ${fmt(r.openBal)}`} />
        <Kpi icon="Package" label="Harvested" value={tn(cur.gross)} delta={pctChange(cur.gross, prev.gross)} sub={cur.gross ? `${Math.round((cur.marketable / cur.gross) * 100)}% sellable` : `vs ${tn(prev.gross)}`} />
        <Kpi icon="Truck" label="Delivered" value={tn(cur.deliveredT)} delta={pctChange(cur.deliveredT, prev.deliveredT)} sub={`vs ${tn(prev.deliveredT)}`} />
        <Kpi icon="ClipboardList" label="Jobs logged" value={String(cur.jobs)} delta={pctChange(cur.jobs, prev.jobs)} sub={`vs ${prev.jobs}`} />
        <Kpi icon="Users" label="Worker-days" value={String(cur.workerDays)} delta={pctChange(cur.workerDays, prev.workerDays)} sub={`vs ${prev.workerDays}`} />
      </div>

      {nothing && <div className="card"><Empty icon="CalendarX" title="Nothing recorded in this period" text="Pick another period, or log some work to see it here." /></div>}

      <div className="cols">
        <div className="card">
          <SecHead title="Money in and out" sub={kind === "yearly" ? "By month" : kind === "weekly" || kind === "biweekly" ? "By day" : "By week"} />
          <Legend items={[{ name: "Received (sales + capital)", c: IN_C }, { name: "Spent", c: OUT_C }]} />
          <Columns data={colData} series={[{ key: "received", name: "Received", c: IN_C }, { key: "spent", name: "Spent", c: OUT_C }]} fmt={fmt} label="Money received and spent in this period" />
        </div>
        <div className="card">
          <SecHead title="Cash balance" sub={`${fmt(r.openBal)} → ${fmt(r.closeBal)}`} />
          <AreaLine points={balPts} fmt={fmt} height={244} label="Cash balance through the period" />
        </div>
      </div>

      <div className="cols">
        <div className="card">
          <SecHead title="Spending by category" sub={fmt(cur.spent)} />
          {catRows.length ? <BarList rows={catRows} fmt={fmt} /> : <p className="mut">No spending in this period.</p>}
        </div>
        <div className="card">
          <SecHead title="Work done" sub={`${cur.jobs} jobs`} />
          {typeRows.length ? <BarList rows={typeRows} fmt={(n) => `${n}×`} /> : <p className="mut">No work logged in this period.</p>}
        </div>
      </div>

      {(cur.gross > 0 || r.byBuyer.length > 0) && (
        <div className="cols">
          <div className="card">
            <SecHead title="Harvest by size" sub={tn(cur.gross)} />
            {cur.gross > 0 ? <><StackBar parts={gParts} fmt={tn} /><Legend items={gParts.filter((g) => g.v > 0).map((g) => ({ name: `${g.name} · ${tn(g.v)}`, c: g.c }))} /></> : <p className="mut">No harvest in this period.</p>}
          </div>
          <div className="card">
            <SecHead title="Sales by buyer" sub={fmt(cur.invoiced)} />
            {r.byBuyer.length ? (
              <div className="tbl-wrap"><table className="tbl">
                <thead><tr><th>Buyer</th><th className="r">Tonnes</th><th className="r">Invoiced</th><th className="r">Unpaid</th></tr></thead>
                <tbody>{r.byBuyer.map((b) => <tr key={b.buyer}><td>{b.buyer}<small>{b.loads} {b.loads === 1 ? "load" : "loads"}</small></td><td className="r">{tn(b.t)}</td><td className="r">{fmt(b.v)}</td><td className="r">{b.unpaid ? fmt(b.unpaid) : "–"}</td></tr>)}</tbody>
              </table></div>
            ) : <p className="mut">No deliveries in this period.</p>}
          </div>
        </div>
      )}

      <section>
        <SecHead title="Fields" sub={`Status at ${fmtDate(r.effEnd)}`} />
        <div className="card flush">
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Field</th><th>Stage</th><th className="r hide-sm">Jobs</th><th className="r">Spent</th><th className="r hide-sm">Last work</th></tr></thead>
            <tbody>
              {r.byField.map((x) => (
                <tr key={x.f.id}>
                  <td><b>{x.f.name}</b><small>{U.ar(x.f.area)} · {x.f.variety || "–"}</small></td>
                  <td><Badge color={x.c.color}>{x.c.label}{x.c.state === "growing" ? ` · d${x.c.dap}` : ""}</Badge></td>
                  <td className="r hide-sm">{x.jobs}</td>
                  <td className="r">{fmt(x.spent)}</td>
                  <td className="r hide-sm">{x.last ? fmtDate(x.last) : "–"}</td>
                </tr>
              ))}
              {r.byField.length === 0 && <tr><td colSpan={5} className="mut">No fields yet.</td></tr>}
            </tbody>
          </table></div>
        </div>
      </section>

      <section>
        <SecHead title="Activity log" sub={`${log.length} ${log.length === 1 ? "entry" : "entries"}`} />
        {log.length === 0 ? <p className="mut">No work logged in this period.</p> : (
          <div className="card flush">
            {(allLog ? log : log.slice(0, 8)).map((a) => {
              const ty = typeOf(a.type);
              const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
              return (
                <div className="logrow" key={a.id}>
                  <span className="lr-d">{fmtDate(a.date)}</span>
                  <div className="lr-t"><b>{ty.name} <span className="mut">· {f ? f.name : "Whole farm"}</span></b>{a.note && <p>{a.note}</p>}</div>
                  <span className="lr-c">{a.cost ? fmt(a.cost) : ""}</span>
                </div>
              );
            })}
            {log.length > 8 && <button className="more no-print" onClick={() => setAllLog(!allLog)}>{allLog ? "Show less" : `Show all ${log.length} entries`}<Ic n={allLog ? "ChevronUp" : "ChevronDown"} s={16} /></button>}
          </div>
        )}
      </section>
      <p className="hint c">Generated {new Date().toLocaleString("en-GB")}. All figures come from the records logged in this app.</p>
    </div>
  );
}
