import { Ic, cycle, today, sumBy, fmtDate, tn, parse, pad, dVal } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Kpi, SecHead } from "../components/ui";
import { Donut, Columns, Legend, BarList } from "../components/charts";

export default function Money() {
  const { s, d, fmt, U, ro, open, catColor } = useApp();
  const t = today();
  const live = s.fields.filter((f) => ["growing", "ready"].includes(cycle(f, t).state));
  const liveArea = sumBy(live, (f) => f.area);
  const exp = liveArea * (+s.meta.yieldTarget || 0);
  const pct = d.gross > 0 ? d.marketable / d.gross : 0.85;
  const price = d.avgPrice || +s.meta.fallbackPrice || 0;
  const expSales = exp * pct * price;
  const remaining = Math.max(0, d.totalBudget - d.cost);
  const end = d.cash + d.owed - remaining;
  const plantedArea = sumBy(s.fields.filter((f) => f.planted && f.planted <= t), (f) => f.area);
  const costT = d.marketable > 0 && d.hvCost > 0 ? d.hvCost / d.marketable : 0;
  const parts = [...s.cats.map((c) => ({ id: c.id, name: c.name, v: d.byCat[c.id], c: catColor(c.id) })), ...(d.uncat > 0 ? [{ id: "_u", name: "Uncategorised", v: d.uncat, c: "#9AA19A" }] : [])];

  // monthly money in / out, last 6 months
  const base = parse(t);
  const ins = [...s.capital.map((c) => [c.date, +c.amount]), ...s.deliveries.filter((x) => x.paid).map((x) => [x.paid, dVal(x)])];
  const outs = s.acts.map((a) => [a.date, +a.cost || 0]);
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const x = new Date(base.getFullYear(), base.getMonth() - i, 1, 12);
    const key = `${x.getFullYear()}-${pad(x.getMonth() + 1)}`;
    months.push({
      key, label: x.toLocaleDateString("en-GB", { month: "short" }), tipLabel: x.toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
      in: sumBy(ins.filter(([dt]) => String(dt).slice(0, 7) === key), (z) => +z[1]),
      out: sumBy(outs.filter(([dt]) => String(dt).slice(0, 7) === key), (z) => +z[1]),
    });
  }
  const IN_C = "var(--brand)", OUT_C = "#f2a600";

  return (
    <>
      <PageHead title="Money" sub="Cash, costs and sales for the season">
        {!ro && <button className="btn ghost" onClick={() => open("capital")}><Ic n="Plus" s={18} />Add capital</button>}
      </PageHead>

      <div className="cash">
        <div>
          <small>Cash in bank</small>
          <div className={"cv" + (d.cash < 0 ? " neg" : "")}>{fmt(d.cash)}</div>
        </div>
        <div className="cash-rows">
          <div><span>Capital in</span><b>{fmt(d.capital)}</b></div>
          <div><span>Paid by buyers</span><b>{fmt(d.paid)}</b></div>
          <div><span>Costs paid</span><b>{fmt(d.cost)}</b></div>
        </div>
      </div>

      <div className={"note " + (end < 0 ? "bad" : "good")}>
        <Ic n={end < 0 ? "AlertTriangle" : "ShieldCheck"} s={20} />
        <div>
          <b>{end < 0 ? "Cash could run short." : "Cash looks covered."}</b>
          <p>Buyers owe {fmt(d.owed)}{d.overdueList.length ? `, and ${fmt(sumBy(d.overdueList, dVal))} of that is late` : ""}. About {fmt(remaining)} of budget is still to spend. If every invoice is paid and the budget is used, cash ends near {fmt(end)}.</p>
        </div>
      </div>

      <div className="cols">
        <section>
          <div className="card">
            <SecHead title="Money in and out" sub="Last 6 months" />
            <Legend items={[{ name: "Money in", c: IN_C }, { name: "Money out", c: OUT_C }]} />
            <Columns data={months} series={[{ key: "in", name: "Money in", c: IN_C }, { key: "out", name: "Money out", c: OUT_C }]} fmt={fmt} label="Money in and out for the last six months" />
          </div>
        </section>
        <section>
          <div className="card">
            <SecHead title="Where the money went" />
            <div className="split">
              <Donut parts={parts} total={d.cost} fmt={fmt} size={164} />
              <div className="legend-list">
                {parts.filter((p) => p.v > 0).sort((a, b) => b.v - a.v).map((p) => (
                  <div key={p.id}><i style={{ background: p.c }} /><span>{p.name}</span><b>{fmt(p.v)}</b></div>
                ))}
                {d.cost === 0 && <p className="mut">No costs logged yet.</p>}
              </div>
            </div>
          </div>
        </section>
      </div>

      <section>
        <SecHead title="Budget" sub={`${fmt(d.cost)} of ${fmt(d.totalBudget)} used`}>{!ro && <button className="btn sm ghost" onClick={() => open("budget")}><Ic n="Pencil" s={14} />Edit</button>}</SecHead>
        <div className="card">
          <BarList fmt={fmt} max={Math.max(1, ...s.cats.map((c) => Math.max(+c.budget || 0, d.byCat[c.id]))) * 1.05}
            rows={s.cats.map((c) => {
              const b = +c.budget || 0, a = d.byCat[c.id], over = b > 0 && a > b;
              return { id: c.id, name: c.name, v: a, c: over ? "var(--bad)" : catColor(c.id), cap: b, sub: b ? (over ? `${fmt(a - b)} over the ${fmt(b)} budget` : `${fmt(b - a)} left of ${fmt(b)}`) : "No budget set" };
            })} />
          {d.uncat > 0 && <div className="bt"><span>Uncategorised</span><span>{fmt(d.uncat)}</span></div>}
          <p className="hint">The dark tick on each bar marks the budget.</p>
        </div>
      </section>

      <section>
        <SecHead title="Unit economics" />
        <div className="kgrid">
          <Kpi label={`Cost per ${U.one}`} value={plantedArea ? fmt(d.cost / plantedArea) : "–"} sub={`${U.ar(plantedArea)} planted`} />
          <Kpi label="Cost per tonne" value={costT ? fmt(costT) : "Not yet"} sub="Harvested fields only" />
          <Kpi label="Average price" value={d.avgPrice ? fmt(d.avgPrice) : "Not yet"} sub="Per tonne delivered" />
          <Kpi label="Margin per tonne" value={costT && d.avgPrice ? fmt(d.avgPrice - costT) : "Not yet"} tone={costT && d.avgPrice - costT < 0 ? "neg" : ""} sub="Price minus cost" />
        </div>
      </section>

      <div className="cols">
        <section>
          <SecHead title="Outlook for growing fields" />
          <div className="card">
            <div className="orow"><span>Expected harvest</span><b>{tn(exp)}</b></div>
            <div className="orow"><span>Expected sales</span><b>{fmt(expSales)}</b></div>
            <p className="hint">Estimate: {U.ar(liveArea)} at {s.meta.yieldTarget} t per {U.one}, {Math.round(pct * 100)}% sellable, {fmt(price)} per tonne. Change these in Settings.</p>
          </div>
        </section>
        <section>
          <SecHead title="Shareholder capital">{!ro && <button className="link" onClick={() => open("capital")}>Add</button>}</SecHead>
          {s.capital.length === 0 ? <p className="mut">No capital recorded yet.</p> : (
            <div className="card flush">
              {[...s.capital].sort((a, b) => b.date.localeCompare(a.date)).map((c) => (
                <button className="act" key={c.id} disabled={ro} onClick={() => open("capital", { edit: c })}>
                  <div className="act-i" style={{ "--ac": "#166534" } as any}><Ic n="Landmark" s={18} /></div>
                  <div className="act-t"><b>{c.note || "Capital contribution"}</b><small>{fmtDate(c.date)}</small></div>
                  <div className="act-c">{fmt(c.amount)}</div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
