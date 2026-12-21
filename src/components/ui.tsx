import { useEffect, useState } from "react";
import { Ic, STAGES, cycle, today, sumBy, GKEYS, tn, compress } from "../lib/model";
import { useApp } from "../context";
import { Count } from "./fx";

/* =====================================================================
   Design-system primitives. Every page is built from these.
   ===================================================================== */

/** Yennuba mark: crop rows running to the horizon under a rising sun */
export function Logo({ size = 34, light = false }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="11" fill={light ? "rgba(255,255,255,.12)" : "#0f3d2e"} />
      <circle cx="20" cy="17.5" r="5.4" fill="#e9b949" />
      <rect x="5" y="20.6" width="30" height="16" fill={light ? "#0f3d2e" : "#0f3d2e"} />
      <g fill="none" stroke="#7fd8a3" strokeWidth="2.2" strokeLinecap="round">
        <path d="M18.6 23.6 L11.5 33.5" />
        <path d="M21.4 23.6 L28.5 33.5" />
        <path d="M16.4 23.4 L6 30.6" opacity=".5" />
        <path d="M23.6 23.4 L34 30.6" opacity=".5" />
        <path d="M20 23.8 V34" />
      </g>
      <path d="M7.5 21.4h25" stroke="#cfe9d9" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export const Seg = ({ value, onChange, options, full = false, label = "Options" }) => (
  <div className={"seg" + (full ? " full" : "")} role="tablist" aria-label={label}>
    {options.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{l}</button>)}
  </div>
);

/** page-level sub navigation (underline tabs, sticky under the top bar) */
export const Tabs = ({ value, onChange, items }) => (
  <nav className="tabs no-print" aria-label="Sections">
    {items.map(([k, l, n, tone]) => (
      <button key={k} className={value === k ? "on" : ""} aria-current={value === k ? "page" : undefined} onClick={() => onChange(k)}>
        {l}{n ? <span className={"count" + (tone ? " " + tone : "")}>{n}</span> : null}
      </button>
    ))}
  </nav>
);

export const PageHead = ({ title, sub = null, eyebrow = null, children = null }) => (
  <div className="phead">
    <div className="phead-t">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div>
    {children && <div className="phead-a">{children}</div>}
  </div>
);

export const SecHead = ({ title, sub = null, children = null }) => (
  <div className="sec-h"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{children}</div>
);

/** a surface with an optional title row */
export function Panel({ title = null, sub = null, action = null, children, flush = false, className = "", footer = null }) {
  return (
    <section className={"panel " + className}>
      {(title || action) && <div className="panel-h"><div>{title && <h3>{title}</h3>}{sub && <p>{sub}</p>}</div>{action && <div className="act">{action}</div>}</div>}
      <div className={"panel-b" + (flush ? " flush" : "")}>{children}</div>
      {footer && <div className="panel-f">{footer}</div>}
    </section>
  );
}

export function Delta({ v, upGood = true, flatLabel = "0%" }) {
  if (v === undefined) return null;
  if (v === null) return <span className="delta flat">New</span>;
  if (Math.abs(v) < 0.005) return <span className="delta flat">{flatLabel}</span>;
  const good = v > 0 === upGood;
  return <span className={"delta " + (good ? "up" : "down")}><Ic n={v > 0 ? "ArrowUpRight" : "ArrowDownRight"} s={13} />{Math.abs(Math.round(v * 100))}%</span>;
}

/** one KPI cell (use inside .kpis) */
export function Kpi({ label, value, sub = null, tone = "", icon = null, delta = undefined, upGood = true, children = null }) {
  return (
    <div className="kpi">
      <div className="kl">{icon && <Ic n={icon} s={16} />}<span>{label}</span></div>
      <div className={"kv " + tone} title={typeof value === "string" ? value : undefined}>{typeof value === "string" ? <Count text={value} /> : value}</div>
      {(sub || delta !== undefined) && <div className="ks"><Delta v={delta} upGood={upGood} flatLabel="No change" />{sub && <span>{sub}</span>}</div>}
      {children}
    </div>
  );
}

export const Empty = ({ icon, title, text, action = null }) => (
  <div className="empty"><div className="ei"><Ic n={icon} s={26} /></div><h3>{title}</h3><p>{text}</p>{action}</div>
);

export function Sheet({ title, onClose, children, footer = null, wide = false }) {
  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    document.body.classList.add("locked");
    return () => { window.removeEventListener("keydown", h); document.body.classList.remove("locked"); };
  }, [onClose]);
  return (
    <div className="scrim" onClick={onClose}>
      <div className={"sheet" + (wide ? " wide" : "")} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grab" aria-hidden="true" />
        <div className="sheet-h"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Ic n="X" /></button></div>
        <div className="sheet-b">{children}</div>
        {footer && <div className="sheet-f">{footer}</div>}
      </div>
    </div>
  );
}

/** destructive action that asks once before it runs */
export function ConfirmButton({ label, question, confirmLabel = "Yes, delete", onConfirm, icon = "Trash2", className = "btn danger wide" }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className={className} onClick={() => setAsk(true)}><Ic n={icon} s={16} />{label}</button>;
  return (
    <div className="confirm" role="alertdialog" aria-label={question}>
      <p>{question}</p>
      <div className="two"><button className="btn secondary sm" onClick={() => setAsk(false)}>Cancel</button><button className="btn danger solid sm" onClick={onConfirm}>{confirmLabel}</button></div>
    </div>
  );
}

export const Fld = ({ label, hint = null, children, id = undefined }) => (
  <div className="fld"><label htmlFor={id}>{label}</label>{children}{hint && <p className="hint">{hint}</p>}</div>
);

export function Ring({ pct, size = 56, stroke = 6, color, children, track = "var(--track)" }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const [p, setP] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => setP(pct)); return () => cancelAnimationFrame(id); }, [pct]);
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle className="arc" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * Math.min(1, Math.max(0.02, p))} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="ring-c">{children}</div>
    </div>
  );
}

const prevTo = [0, ...STAGES.map((x) => x.to)];
export function StageSegments({ c }) {
  return (
    <>
      {STAGES.map((x, i) => {
        let op = 1;
        if (c.state === "planned") op = 0.25;
        else if (c.state === "growing" && i > c.idx) op = 0.22;
        return <i key={x.k} style={{ flex: x.to - prevTo[i], background: c.state === "harvested" ? "var(--track-strong)" : x.c, opacity: op }} />;
      })}
    </>
  );
}

export function CycleBar({ f, big = false }) {
  const c = cycle(f, today());
  return (
    <div className={"cb" + (big ? " big" : "")} role="img" aria-label={`${f.name}: ${c.label}`}>
      <div className="cb-track"><StageSegments c={c} /></div>
      {(c.state === "growing" || c.state === "ready") && <span className="cb-dot" style={{ left: `${Math.min(c.pct, 1) * 100}%` }} />}
    </div>
  );
}

export function GradeBar({ g }) {
  const { grades } = useApp();
  const total = sumBy(GKEYS, (k) => +g[k]);
  if (!total) return null;
  return (
    <>
      <div className="stackbar">{grades.map((x) => +g[x.k] > 0 && <i key={x.k} style={{ flex: +g[x.k], background: x.c }} title={`${x.name} ${tn(+g[x.k])}`} />)}</div>
      <div className="ch-legend">{grades.map((x) => +g[x.k] > 0 && <span key={x.k}><i style={{ background: x.c }} />{x.name} {tn(+g[x.k])}</span>)}</div>
    </>
  );
}

export function PhotoPick({ photo, setPhoto }) {
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setBusy(true);
    try { setPhoto(await compress(file)); } catch (err) { /* ignore */ }
    setBusy(false);
  };
  return photo ? (
    <div className="ph"><img src={photo} alt="Attached" /><button className="btn secondary sm" onClick={() => setPhoto(null)}>Remove photo</button></div>
  ) : (
    <label className="photo-btn"><Ic n="Camera" />{busy ? "Preparing photo…" : "Add a photo"}<input type="file" accept="image/*" onChange={pick} /></label>
  );
}

export const Badge = ({ color, children }) => <span className="badge" style={{ "--bc": color } as any}><i />{children}</span>;

/** label + tone for an alert level from attention() */
export const LEVELS = [
  { k: 0, name: "Urgent", tone: "bad", c: "var(--bad)" },
  { k: 1, name: "Due soon", tone: "warn", c: "var(--warn)" },
  { k: 2, name: "Upcoming", tone: "info", c: "var(--info)" },
];
