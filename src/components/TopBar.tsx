import { useEffect, useMemo, useRef, useState } from "react";
import { Ic, today, attention, cycle, fmtDate, dVal, typeOfIn } from "../lib/model";
import { useApp } from "../context";

function useOutside(ref, on, active) {
  useEffect(() => {
    if (!active) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) on(); };
    const k = (e) => { if (e.key === "Escape") on(); };
    document.addEventListener("pointerdown", h);
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("pointerdown", h); document.removeEventListener("keydown", k); };
  }, [active]);
}

/* ---------------- global search ---------------- */
export function Search({ mobile = false, onDone = null }) {
  const { s, fmt, go, openField, open, ro, setSub } = useApp();
  const [q, setQ] = useState("");
  const [on, setOn] = useState(mobile);
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  const inp = useRef(null);
  useOutside(box, () => { if (!mobile) setOn(false); }, on);
  useEffect(() => {
    const k = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); inp.current?.focus(); setOn(true); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  useEffect(() => { if (mobile) inp.current?.focus(); }, []);
  const t = today();
  const res = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    const out = [];
    const pages = [["today", "Dashboard", "LayoutDashboard"], ["fields", "Fields", "Sprout"], ["activity", "Activity", "ClipboardList"], ["harvest", "Harvest & sales", "Package"], ["money", "Money", "Wallet"], ["reports", "Reports", "FileBarChart"]];
    pages.filter(([, l]) => l.toLowerCase().includes(n)).forEach(([k, l, i]) => out.push({ g: "Pages", ic: i, t: l, sub: "Go to page", run: () => go(k) }));
    s.fields.filter((f) => `${f.name} ${f.variety}`.toLowerCase().includes(n)).forEach((f) => out.push({ g: "Fields", ic: "Sprout", t: f.name, sub: `${cycle(f, t).label} · ${f.variety || ""}`, run: () => openField(f.id) }));
    [...new Set(s.deliveries.map((x) => x.buyer))].filter((b: string) => b.toLowerCase().includes(n)).forEach((b) => {
      const v = s.deliveries.filter((x) => x.buyer === b);
      out.push({ g: "Buyers", ic: "Truck", t: b, sub: `${v.length} deliveries · ${fmt(v.reduce((a, x) => a + dVal(x), 0))}`, run: () => { setSub("deliveries"); go("harvest"); } });
    });
    [...s.acts].sort((a, b) => b.date.localeCompare(a.date)).filter((a) => `${typeOfIn(s, a.type).name} ${a.note}`.toLowerCase().includes(n)).slice(0, 6).forEach((a) => {
      const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
      out.push({ g: "Activity", ic: typeOfIn(s, a.type).ic, t: `${typeOfIn(s, a.type).name} · ${f ? f.name : "Whole farm"}`, sub: `${fmtDate(a.date)}${a.note ? ` · ${a.note}` : ""}`, run: () => open(ro ? "view" : "activity", ro ? { a } : { edit: a }) });
    });
    return out.slice(0, 12);
  }, [q, s]);
  const pick = (r) => { r.run(); setQ(""); setOn(false); onDone && onDone(); };
  const key = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(res.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === "Enter" && res[hi]) pick(res[hi]);
  };
  let lastG = "";
  return (
    <div className={"gsearch" + (on && q ? " open" : "") + (mobile ? " mobile" : "")} ref={box}>
      <Ic n="Search" s={17} />
      <input ref={inp} type="search" value={q} placeholder="Search fields, buyers, work…" aria-label="Search" onFocus={() => setOn(true)} onChange={(e) => { setQ(e.target.value); setHi(0); setOn(true); }} onKeyDown={key} />
      {!mobile && <kbd>⌘K</kbd>}
      {on && q && (
        <div className="pop gs-pop" role="listbox">
          {res.length === 0 ? <p className="pop-empty">No matches for “{q}”</p> : res.map((r, i) => {
            const head = r.g !== lastG ? <p className="pop-g">{r.g}</p> : null;
            lastG = r.g;
            return (
              <div key={i}>
                {head}
                <button role="option" aria-selected={i === hi} className={"pop-row" + (i === hi ? " on" : "")} onMouseEnter={() => setHi(i)} onClick={() => pick(r)}>
                  <span className="pop-i"><Ic n={r.ic} s={16} /></span>
                  <span className="pop-t"><b>{r.t}</b><small>{r.sub}</small></span>
                  <Ic n="CornerDownLeft" s={14} className="pop-k" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------- notifications ---------------- */
export function Bell() {
  const { s, d, fmt, go, open, ro, setSub } = useApp();
  const [on, setOn] = useState(false);
  const box = useRef(null);
  useOutside(box, () => setOn(false), on);
  const items = useMemo(() => attention(s, d, today(), fmt), [s, d]);
  const run = (a) => {
    setOn(false);
    if (!a) return;
    if (a.kind === "activity" && !ro) open("activity", { preset: { type: a.type, fieldIds: [a.id] } });
    else if (a.kind === "harvest" && !ro) open("harvest", { preset: { fieldId: a.id } });
    else if (a.kind === "deliveries") { setSub("deliveries"); go("harvest"); }
    else if (a.kind === "money") go("money");
    else go("today");
  };
  return (
    <div className="bell" ref={box}>
      <button className="icon-btn round" onClick={() => setOn(!on)} aria-label={`Notifications, ${items.length}`} aria-expanded={on}>
        <Ic n="Bell" s={19} />
        {items.length > 0 && <span className="bell-dot">{items.length}</span>}
      </button>
      {on && (
        <div className="pop bell-pop">
          <div className="pop-head"><b>Notifications</b><span>{items.length} active</span></div>
          {items.length === 0 ? <p className="pop-empty"><Ic n="CircleCheck" s={16} /> You’re all caught up.</p> : items.map((x, i) => (
            <button key={i} className="pop-row" onClick={() => run(x.act)}>
              <span className={"pop-i lv" + x.lv}><Ic n={x.ic} s={16} /></span>
              <span className="pop-t"><b>{x.title}</b><small>{x.text}</small></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- profile ---------------- */
export function Profile({ ro, setRo }) {
  const { s, open } = useApp();
  const [on, setOn] = useState(false);
  const box = useRef(null);
  useOutside(box, () => setOn(false), on);
  const name = s.meta.owner || (ro ? "Shareholder" : "Farm manager");
  const initials = (s.meta.owner || s.meta.farm).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="prof" ref={box}>
      <button className="prof-b" onClick={() => setOn(!on)} aria-expanded={on} aria-label="Account menu">
        <span className="avatar">{initials}</span>
        <span className="prof-t"><b>{name}</b><small>{ro ? "Shareholder view" : "Manager view"}</small></span>
        <Ic n="ChevronDown" s={15} className="prof-c" />
      </button>
      {on && (
        <div className="pop prof-pop">
          <div className="pop-head col"><b>{name}</b><span>{s.meta.farm}</span></div>
          <p className="pop-g">View as</p>
          <button className={"pop-row" + (!ro ? " sel" : "")} onClick={() => { setRo(false); setOn(false); }}>
            <span className="pop-i"><Ic n="Pencil" s={16} /></span><span className="pop-t"><b>Manager</b><small>Log and edit records</small></span>{!ro && <Ic n="Check" s={16} className="pop-k on" />}
          </button>
          <button className={"pop-row" + (ro ? " sel" : "")} onClick={() => { setRo(true); setOn(false); }}>
            <span className="pop-i"><Ic n="Eye" s={16} /></span><span className="pop-t"><b>Shareholder</b><small>Read-only, for investors</small></span>{ro && <Ic n="Check" s={16} className="pop-k on" />}
          </button>
          <div className="pop-sep" />
          <button className="pop-row" onClick={() => { setOn(false); open("settings"); }}><span className="pop-i"><Ic n="Settings" s={16} /></span><span className="pop-t"><b>Settings</b></span></button>
        </div>
      )}
    </div>
  );
}
