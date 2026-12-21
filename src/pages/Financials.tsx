import { Ic, cycle, today, sumBy, fmtDate, tn, dVal } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Tabs, Panel, Kpi, Empty } from "../components/ui";
import { BarList, StackBar } from "../components/charts";
import { FinancePanel, SpendBreakdown } from "../components/panels";

/* =====================================================================
   Financials: cash, performance over time, spend, budget and capital.
   ===================================================================== */
export default function Financials() {
  const { d, ro, open, route, go } = useApp();
  const tab = route.sub || "overview";
  const over = (useApp().s.cats || []).filter((c) => +c.budget > 0 && d.byCat[c.id] > +c.budget).length;
  return (
    <>
      <PageHead eyebrow="Financials" title={tab === "overview" ? "Financial overview" : tab === "budget" ? "Budget" : "Shareholder capital"}
        sub={tab === "overview" ? "Cash, revenue and costs for the season" : tab === "budget" ? "Planned against actual spend, by category" : "Money put into the farm by shareholders"}>
        {!ro && tab === "budget" && <button className="btn" onClick={() => open("budget")}><Ic n="Pencil" s={16} />Edit budget</button>}
        {!ro && tab !== "budget" && <button className="btn" onClick={() => open("capital")}><Ic n="Plus" s={18} />Add capital</button>}
      </PageHead>
      <Tabs value={tab} onChange={(k) => go(`financials/${k}`)} items={[["overview", "Overview"], ["budget", "Budget", over, over ? "bad" : ""], ["capital", "Capital"]]} />
      {tab === "overview" ? <FinOverview /> : tab === "budget" ? <Budget /> : <Capital />}
    </>
  );
}

function FinOverview() {
  const { s, d, fmt, U, go } = useApp();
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
  const margin = d.revenue - d.cost;
  return (
    <>
      <section className="panel pad">
        <div className="cash">
          <div>
            <small className="l">Cash position</small>
            <div className={"cv" + (d.cash < 0 ? " neg" : "")}>{fmt(d.cash)}</div>
            <div className={"note " + (end < 0 ? "bad" : "good")}>
              <Ic n={end < 0 ? "AlertTriangle" : "ShieldCheck"} s={18} />
              <div><b>{end < 0 ? "Cash could run short." : "Cash looks covered."}</b> Buyers owe {fmt(d.owed)}{d.overdueList.length ? ` (${fmt(sumBy(d.overdueList, dVal))} late)` : ""} and {fmt(remaining)} of budget is still to spend. If every invoice is paid and the budget is used, cash ends near <b>{fmt(end)}</b>.</div>
            </div>
          </div>
          <div className="flow">
            <div><span><i style={{ background: "var(--info)" }} />Capital put in</span><b>{fmt(d.capital)}</b></div>
            <div><span><i style={{ background: "var(--accent)" }} />Paid by buyers</span><b>{fmt(d.paid)}</b></div>
            <div><span><i style={{ background: "var(--clay)" }} />Costs paid</span><b>−{fmt(d.cost)}</b></div>
            <div className="tot"><span>Cash in bank</span><b>{fmt(d.cash)}</b></div>
          </div>
        </div>
      </section>

      <div className="kpis" style={{ marginTop: "var(--gap)" }}>
        <Kpi icon="Receipt" label="Revenue, season" value={fmt(d.revenue)} sub={`${fmt(d.paid)} received`} />
        <Kpi icon="Wallet" label="Costs, season" value={fmt(d.cost)} sub={d.totalBudget ? `${Math.round((d.cost / d.totalBudget) * 100)}% of ${fmt(d.totalBudget)} budget` : "No budget set"} />
        <Kpi icon="Coins" label="Gross margin" value={fmt(margin)} tone={margin < 0 ? "neg" : ""} sub={margin < 0 ? "Costs ahead of sales so far" : "Revenue minus costs"} />
        <Kpi icon="Hourglass" label="Owed by buyers" value={fmt(d.owed)} sub={d.overdueList.length ? `${d.overdueList.length} overdue` : "Nothing late"} tone={d.overdueList.length ? "neg" : ""} />
      </div>

      <div className="grid g-84" style={{ marginTop: "var(--gap)" }}>
        <FinancePanel />
        <Panel title="Outlook" sub="For fields still in the ground">
          <div className="flow">
            <div><span>Expected harvest</span><b>{tn(exp)}</b></div>
            <div><span>Expected sales</span><b>{fmt(expSales)}</b></div>
            <div><span>Budget still to spend</span><b>{fmt(remaining)}</b></div>
          </div>
          <p className="hint">Estimate: {U.ar(liveArea)} at {s.meta.yieldTarget} t per {U.one}, {Math.round(pct * 100)}% sellable, {fmt(price)} per tonne. Change these in <button className="link" onClick={() => go("settings")} style={{ padding: 0 }}>Settings</button>.</p>
        </Panel>
      </div>

      <div className="grid g2" style={{ marginTop: "var(--gap)" }}>
        <SpendBreakdown />
        <section className="panel">
          <div className="panel-h"><div><h3>Unit economics</h3><p>What a {U.one} and a tonne cost and earn</p></div></div>
          <div className="panel-b flush rows">
            <div className="row"><span className="ri"><Ic n="Layers" s={17} /></span><span className="rt"><b>Cost per {U.one}</b><small>{U.ar(plantedArea)} planted</small></span><span className="rv">{plantedArea ? fmt(d.cost / plantedArea) : "–"}</span></div>
            <div className="row"><span className="ri"><Ic n="Scale" s={17} /></span><span className="rt"><b>Cost per tonne</b><small>Harvested fields only</small></span><span className="rv">{costT ? fmt(costT) : "Not yet"}</span></div>
            <div className="row"><span className="ri"><Ic n="Tag" s={17} /></span><span className="rt"><b>Average price</b><small>Per tonne delivered</small></span><span className="rv">{d.avgPrice ? fmt(d.avgPrice) : "Not yet"}</span></div>
            <div className="row"><span className="ri"><Ic n="TrendingUp" s={17} /></span><span className="rt"><b>Margin per tonne</b><small>Price minus cost</small></span><span className="rv" style={costT && d.avgPrice - costT < 0 ? { color: "var(--bad)" } : undefined}>{costT && d.avgPrice ? fmt(d.avgPrice - costT) : "Not yet"}</span></div>
          </div>
        </section>
      </div>
    </>
  );
}

function Budget() {
  const { s, d, fmt, ro, open, catColor } = useApp();
  const over = s.cats.filter((c) => +c.budget > 0 && d.byCat[c.id] > +c.budget);
  return (
    <>
      <div className="kpis k3" style={{ gridTemplateColumns: undefined }}>
        <Kpi icon="Wallet" label="Budget" value={fmt(d.totalBudget)} sub={`${s.cats.length} categories`} />
        <Kpi icon="Receipt" label="Spent" value={fmt(d.cost)} sub={d.totalBudget ? `${Math.round((d.cost / d.totalBudget) * 100)}% used` : ""} />
        <Kpi icon="Coins" label="Remaining" value={fmt(Math.max(0, d.totalBudget - d.cost))} sub={over.length ? `${over.length} over budget` : "All within budget"} tone={d.cost > d.totalBudget ? "neg" : ""} />
      </div>
      {d.totalBudget > 0 && (
        <div className="panel pad" style={{ marginTop: "var(--gap)" }}>
          <StackBar lg parts={[{ name: "Spent", v: Math.min(d.cost, d.totalBudget), c: d.cost > d.totalBudget ? "var(--bad)" : "var(--accent)" }, { name: "Remaining", v: Math.max(0, d.totalBudget - d.cost), c: "var(--track)" }]} fmt={fmt} />
          <div className="ch-legend"><span><i style={{ background: "var(--accent)" }} />Spent {fmt(d.cost)}</span><span><i style={{ background: "var(--track-strong)" }} />Remaining {fmt(Math.max(0, d.totalBudget - d.cost))}</span></div>
        </div>
      )}
      <Panel className="sec" title="By category" sub="The dark tick on each bar marks the budget" action={!ro && <button className="btn secondary sm" onClick={() => open("budget")}><Ic n="Pencil" s={14} />Edit</button>}>
        <BarList fmt={fmt} max={Math.max(1, ...s.cats.map((c) => Math.max(+c.budget || 0, d.byCat[c.id]))) * 1.05}
          rows={s.cats.map((c) => {
            const b = +c.budget || 0, a = d.byCat[c.id], ov = b > 0 && a > b;
            return { id: c.id, name: c.name, v: a, c: ov ? "var(--bad)" : catColor(c.id), cap: b, sub: b ? (ov ? `${fmt(a - b)} over the ${fmt(b)} budget` : `${fmt(b - a)} left of ${fmt(b)}`) : "No budget set" };
          })} />
        {d.uncat > 0 && <p className="hint">Uncategorised spending: {fmt(d.uncat)}</p>}
      </Panel>
    </>
  );
}

function Capital() {
  const { s, d, fmt, ro, open } = useApp();
  const list = [...s.capital].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="kpis k3">
        <Kpi icon="Landmark" label="Capital raised" value={fmt(d.capital)} sub={`${s.capital.length} ${s.capital.length === 1 ? "contribution" : "contributions"}`} />
        <Kpi icon="Wallet" label="Deployed in costs" value={fmt(d.cost)} sub={d.capital ? `${Math.round((d.cost / d.capital) * 100)}% of capital` : ""} />
        <Kpi icon="Coins" label="Cash in bank" value={fmt(d.cash)} tone={d.cash < 0 ? "neg" : ""} sub="After sales received" />
      </div>
      <div className="sec">
        {list.length === 0 ? <div className="panel"><Empty icon="Landmark" title="No capital recorded" text="Record money put in by shareholders so the cash position is complete." action={!ro && <button className="btn" onClick={() => open("capital")}>Add capital</button>} /></div> : (
          <div className="panel rows">
            {list.map((c) => (
              <button className="row" key={c.id} disabled={ro} onClick={() => open("capital", { edit: c })}>
                <span className="ri"><Ic n="Landmark" s={17} /></span>
                <span className="rt"><b>{c.note || "Capital contribution"}</b><small>{fmtDate(c.date)}</small></span>
                <span className="rv">{fmt(c.amount)}</span>
                {!ro && <Ic n="ChevronRight" s={18} className="chev" />}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
