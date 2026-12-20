import { useEffect, useId, useState } from "react";
import { Ic, STAGES, cycle, today, sumBy, GKEYS, tn, compress } from "../lib/model";
import { useApp } from "../context";
import { Count } from "./fx";

export function Logo({ size = 36 }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <defs>
        <linearGradient id={`a${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#34D399" /><stop offset=".5" stopColor="#16A34A" /><stop offset="1" stopColor="#0F5F2E" /></linearGradient>
        <linearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FDE68A" /><stop offset="1" stopColor="#F59E0B" /></linearGradient>
      </defs>
      <rect width="36" height="36" rx="11" fill={`url(#a${id})`} />
      <path d="M8 26c3-9 9-14 20-15-1 9-7 15-15 16" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10.5 21.5c0-5.3 4-9.3 9.3-9.3 4.4 0 7.5 2.7 7.5 6.6 0 5.8-4.5 9.7-9.7 9.7-4.1 0-7.1-2.8-7.1-7z" fill={`url(#b${id})`} />
      <circle cx="17" cy="18.5" r="1.2" fill="#9A6B12" /><circle cx="22" cy="21.8" r="1.2" fill="#9A6B12" /><circle cx="17.6" cy="24.4" r="1" fill="#9A6B12" />
    </svg>
  );
}

export const Seg = ({ value, onChange, options, full = false }) => (
  <div className={"seg" + (full ? " full" : "")} role="tablist">
    {options.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{l}</button>)}
  </div>
);

export const PageHead = ({ title, sub = null, children = null }) => (
  <div className="phead">
    <div className="phead-t"><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
    {children && <div className="phead-a">{children}</div>}
  </div>
);

export const SecHead = ({ title, sub = null, children = null }) => (
  <div className="sec-h"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{children}</div>
);

/** stat tile: label, value, optional delta (signed fraction) and footnote */
export function Kpi({ label, value, sub = null, tone = "", icon = null, delta = undefined, upGood = true, children = null }) {
  let dEl = null;
  if (delta !== undefined) {
    if (delta === null) dEl = <span className="delta flat">New</span>;
    else if (Math.abs(delta) < 0.005) dEl = <span className="delta flat">No change</span>;
    else {
      const good = delta > 0 === upGood;
      dEl = <span className={"delta " + (good ? "up" : "down")}><Ic n={delta > 0 ? "ArrowUpRight" : "ArrowDownRight"} s={13} />{Math.abs(Math.round(delta * 100))}%</span>;
    }
  }
  return (
    <div className="kpi">
      <div className="kpi-h"><span className="kl">{label}</span>{icon && <span className="kpi-i"><Ic n={icon} s={18} /></span>}</div>
      <div className={"kv " + tone}>{typeof value === "string" ? <Count text={value} /> : value}</div>
      {(sub || dEl) && <div className="ks">{dEl}{sub && <span>{sub}</span>}</div>}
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

export const Fld = ({ label, hint = null, children, id = undefined }) => (
  <div className="fld"><label htmlFor={id}>{label}</label>{children}{hint && <p className="hint">{hint}</p>}</div>
);

export function Ring({ pct, size = 56, stroke = 6, color, children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * Math.min(1, Math.max(0.02, pct))} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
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
    <div className="ph"><img src={photo} alt="Attached" /><button className="btn ghost sm" onClick={() => setPhoto(null)}>Remove photo</button></div>
  ) : (
    <label className="photo-btn"><Ic n="Camera" />{busy ? "Preparing photo…" : "Add a photo"}<input type="file" accept="image/*" onChange={pick} /></label>
  );
}

export const Badge = ({ color, children }) => <span className="badge" style={{ "--bc": color } as any}><i />{children}</span>;
