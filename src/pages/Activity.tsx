import { useState } from "react";
import { Ic, relDay, fmtLong, sumBy } from "../lib/model";
import { useApp } from "../context";
import { PageHead, Empty } from "../components/ui";
import { ActItem } from "./Home";

export default function Activity() {
  const { s, fmt, ro, open, catColor } = useApp();
  const [cf, setCf] = useState("all");
  const [fid, setFid] = useState("all");
  const [qq, setQ] = useState("");
  const q = qq.trim().toLowerCase();
  const list = s.acts
    .filter((a) => (cf === "all" || a.cat === cf) && (fid === "all" || (fid === "farm" ? !a.fieldId : a.fieldId === fid)))
    .filter((a) => !q || (a.note || "").toLowerCase().includes(q) || (s.types.find((t) => t.id === a.type)?.name || "").toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date));
  const byDate = [];
  list.forEach((a) => { const g = byDate.find((x) => x[0] === a.date); if (g) g[1].push(a); else byDate.push([a.date, [a]]); });
  return (
    <>
      <PageHead title="Activity" sub={ro ? "Everything done on the farm" : "Tap any entry to edit or delete it"}>
        {!ro && <button className="btn" onClick={() => open("activity")}><Ic n="Plus" s={18} />Log work</button>}
      </PageHead>
      <div className="filters">
        <label className="search"><Ic n="Search" s={18} /><input type="search" placeholder="Search notes and work types" value={qq} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" /></label>
        <select aria-label="Filter by field" value={fid} onChange={(e) => setFid(e.target.value)}>
          <option value="all">All fields</option><option value="farm">Whole farm only</option>
          {s.fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </div>
      <div className="chips scroll">
        <button className={"chip" + (cf === "all" ? " on" : "")} onClick={() => setCf("all")}>All</button>
        {s.cats.map((c) => <button key={c.id} className={"chip" + (cf === c.id ? " on" : "")} onClick={() => setCf(c.id)}><i className="dot" style={{ background: catColor(c.id) }} />{c.name}</button>)}
      </div>
      {list.length > 0 && <p className="mut sm results">{list.length} {list.length === 1 ? "entry" : "entries"} · {fmt(sumBy(list, (a) => +a.cost))} total cost</p>}
      {byDate.length === 0 ? (
        <Empty icon="ClipboardList" title="Nothing here yet" text="Spraying, feeding, weeding and expenses all show up here as they are logged." action={!ro && <button className="btn" onClick={() => open("activity")}>Log the first job</button>} />
      ) : byDate.map(([date, items]) => (
        <section key={date} className="daysec"><div className="day">{relDay(date)}<span>{fmtLong(date)}</span></div><div className="card flush">{items.map((a) => <ActItem key={a.id} a={a} />)}</div></section>
      ))}
    </>
  );
}
