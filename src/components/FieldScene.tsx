import { useEffect, useMemo, useState } from "react";
import { Ic, cycle, today, fmtDate, STAGES } from "../lib/model";
import { useApp } from "../context";

/* =====================================================================
   Field spotlight: an illustrated field whose crop grows with the real
   growth stage, under a sky that follows the time of day.
   ===================================================================== */

function sky(h: number) {
  if (h < 6 || h >= 20) return { top: "#0B1A33", mid: "#1D3557", low: "#3C5A7A", sun: "#F1EBD0", glow: "rgba(241,235,208,.25)", sunY: 56, night: true };
  if (h < 8) return { top: "#5B7DB8", mid: "#F2A97E", low: "#FFD9A0", sun: "#FFD27A", glow: "rgba(255,190,110,.55)", sunY: 98, night: false };
  if (h < 17) return { top: "#5DA9F0", mid: "#A7D3F7", low: "#E6F3FB", sun: "#FFF4C4", glow: "rgba(255,244,196,.7)", sunY: 46, night: false };
  return { top: "#4A5FA8", mid: "#F08A5D", low: "#FFC58A", sun: "#FFC46B", glow: "rgba(255,160,80,.55)", sunY: 92, night: false };
}

function mix(a: string, b: string, t: number) {
  const pa = a.match(/\w\w/g).map((x) => parseInt(x, 16)), pb = b.match(/\w\w/g).map((x) => parseInt(x, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

export function Scene({ pct, state }) {
  const h = new Date().getHours();
  const k = sky(h);
  const grown = state === "harvested" || state === "planned" ? 0 : Math.max(0.12, Math.min(1, pct));
  const leaf = state === "ready" ? "#B9A23E" : pct > 0.8 ? mix("3F9A3A", "B9A23E", (pct - 0.8) / 0.2) : "#3F9A3A";
  const leafHi = mix(leaf.slice(1), "D9F0A3", 0.35);
  const HZ = 132, VX = 200, VY = 40, BOT = 270;
  const rows = [];
  for (let i = -7; i <= 7; i++) rows.push(i);
  const xAt = (i, y) => VX + i * 64 * ((y - VY) / (BOT - VY));
  const plants = useMemo(() => {
    const out = [];
    rows.forEach((i) => {
      for (let n = 0; n < 15; n++) {
        const t = n / 14;
        const y = HZ + 6 + Math.pow(t, 1.6) * (BOT - HZ);
        const sc = 0.25 + ((y - HZ) / (BOT - HZ)) * 1.25;
        out.push({ x: xAt(i, y), y, sc, i, n });
      }
    });
    return out;
  }, []);
  return (
    <svg viewBox="0 0 400 270" preserveAspectRatio="xMidYMid slice" className="scene" aria-hidden="true">
      <defs>
        <linearGradient id="sc-sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={k.top} /><stop offset=".65" stopColor={k.mid} /><stop offset="1" stopColor={k.low} /></linearGradient>
        <radialGradient id="sc-glow"><stop offset="0" stopColor={k.glow} /><stop offset="1" stopColor="rgba(255,255,255,0)" /></radialGradient>
        <linearGradient id="sc-soil" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#8C6A48" /><stop offset="1" stopColor="#5B4127" /></linearGradient>
        <linearGradient id="sc-shade" x1="0" x2="0" y1="0" y2="1"><stop offset=".45" stopColor="rgba(0,0,0,0)" /><stop offset="1" stopColor="rgba(5,20,12,.55)" /></linearGradient>
      </defs>
      <rect width="400" height="270" fill="url(#sc-sky)" />
      {k.night && [[40, 30], [90, 18], [150, 40], [260, 22], [330, 36], [370, 14], [210, 12]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.2" fill="#fff" className="twinkle" style={{ animationDelay: `${i * 0.4}s` }} />)}
      <circle cx="300" cy={k.sunY} r="60" fill="url(#sc-glow)" className="sc-glow" />
      <circle cx="300" cy={k.sunY} r="17" fill={k.sun} />
      <g className="sc-clouds" opacity={k.night ? 0.25 : 0.85}>
        <path d="M40 60h46a11 11 0 0 0 0-22 16 16 0 0 0-30-3 11 11 0 0 0-16 25z" fill="#fff" />
        <path d="M170 34h34a8 8 0 0 0 0-16 12 12 0 0 0-22-2 8 8 0 0 0-12 18z" fill="#fff" opacity=".8" />
      </g>
      <path d={`M0 ${HZ - 18} C60 ${HZ - 40} 120 ${HZ - 10} 190 ${HZ - 26} S320 ${HZ - 44} 400 ${HZ - 20} V${HZ + 4} H0 Z`} fill={k.night ? "#1E3A35" : "#6FA48A"} opacity=".7" />
      <path d={`M0 ${HZ - 6} C80 ${HZ - 22} 150 ${HZ + 2} 230 ${HZ - 12} S360 ${HZ - 14} 400 ${HZ - 4} V${HZ + 6} H0 Z`} fill={k.night ? "#17302A" : "#4F8A5E"} />
      {/* tree line */}
      {[18, 34, 52, 330, 352, 372, 390].map((x, i) => <ellipse key={x} cx={x} cy={HZ - 6 - (i % 2) * 3} rx="9" ry="11" fill={k.night ? "#10251F" : "#2F6B45"} />)}
      <rect x="0" y={HZ} width="400" height={BOT - HZ} fill="url(#sc-soil)" />
      {/* furrows */}
      {rows.map((i) => (
        <path key={i} d={`M${xAt(i - 0.5, HZ)} ${HZ} L${xAt(i + 0.5, HZ)} ${HZ} L${xAt(i + 0.5, BOT)} ${BOT} L${xAt(i - 0.5, BOT)} ${BOT} Z`} fill={i % 2 ? "rgba(0,0,0,.08)" : "rgba(255,255,255,.04)"} />
      ))}
      {/* crop */}
      {grown > 0 && plants.map((p) => {
        const r = 10.5 * p.sc * (0.3 + grown * 0.9);
        return (
          <g key={`${p.i}-${p.n}`} transform={`translate(${p.x} ${p.y})`}>
            <g className="sway" style={{ animationDelay: `${(p.i + 7) * 0.13 + p.n * 0.07}s` }}>
              <ellipse cx="0" cy={-r * 0.55} rx={r * 1.15} ry={r * 0.85} fill={leaf} />
              <ellipse cx={-r * 0.35} cy={-r * 0.85} rx={r * 0.55} ry={r * 0.45} fill={leafHi} opacity=".75" />
              {state === "ready" || pct > 0.45 ? <circle cx={r * 0.45} cy={-r * 0.95} r={Math.max(0.6, r * 0.16)} fill="#F4F1E6" opacity={pct > 0.32 && pct < 0.6 ? 0.9 : 0} /> : null}
            </g>
          </g>
        );
      })}
      {state === "harvested" && plants.filter((p) => p.n % 4 === 0).map((p) => <ellipse key={`${p.i}-${p.n}`} cx={p.x} cy={p.y} rx={2.6 * p.sc} ry={1.9 * p.sc} fill="#D9B77A" />)}
      <rect width="400" height="270" fill="url(#sc-shade)" />
    </svg>
  );
}

export default function FieldSpotlight() {
  const { s, U, openField } = useApp();
  const t = today();
  const list = useMemo(() => {
    const order = { ready: 0, growing: 1, planned: 2, harvested: 3 };
    return s.fields.map((f) => ({ f, c: cycle(f, t) })).sort((a, b) => order[a.c.state] - order[b.c.state] || b.c.pct - a.c.pct);
  }, [s.fields]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || list.length < 2) return;
    const id = setInterval(() => setI((x) => (x + 1) % list.length), 7000);
    return () => clearInterval(id);
  }, [paused, list.length]);
  if (!list.length) return (
    <div className="spot empty-spot"><div className="spot-scene"><Scene pct={0} state="planned" /></div><div className="spot-card glass"><b>No fields yet</b><p>Add a field to see it come to life here.</p></div></div>
  );
  const { f, c } = list[i % list.length];
  const health = c.state === "ready" ? "Ready" : c.state === "harvested" ? "Done" : c.state === "planned" ? "Planned" : "Good";
  return (
    <div className="spot" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="spot-scene" key={f.id}><Scene pct={c.pct} state={c.state} /></div>
      <div className="spot-tags">
        <span className="glass-pill"><i style={{ background: c.color }} />{c.label}</span>
        {list.length > 1 && (
          <div className="spot-nav">
            <button aria-label="Previous field" onClick={() => setI((i - 1 + list.length) % list.length)}><Ic n="ChevronLeft" s={16} /></button>
            <button aria-label="Next field" onClick={() => setI((i + 1) % list.length)}><Ic n="ChevronRight" s={16} /></button>
          </div>
        )}
      </div>
      <div className="spot-card glass" key={"c" + f.id}>
        <div className="spot-h">
          <div><b>{f.name}</b><small>{U.ar(f.area)} · {f.variety || "Potatoes"}</small></div>
          <button className="spot-more" onClick={() => openField(f.id)}>Details<Ic n="ArrowUpRight" s={14} /></button>
        </div>
        <div className="spot-grid">
          <div><small>Crop status</small><b>{health}</b></div>
          <div><small>Planted</small><b>{f.planted ? fmtDate(f.planted) : "–"}</b></div>
          <div><small>{c.state === "growing" ? "Harvest in" : c.state === "ready" ? "Over by" : "Cycle"}</small><b>{c.state === "growing" ? `${c.left} days` : c.state === "ready" ? `${c.over} days` : `${f.cycle} days`}</b></div>
        </div>
        {c.state === "growing" && (
          <div className="spot-prog"><div style={{ width: `${Math.round(c.pct * 100)}%`, background: `linear-gradient(90deg, ${STAGES[0].c}, ${c.color})` }} /></div>
        )}
      </div>
      {list.length > 1 && <div className="spot-dots">{list.map((x, k) => <button key={x.f.id} aria-label={`Show ${x.f.name}`} className={k === i % list.length ? "on" : ""} onClick={() => setI(k)} />)}</div>}
    </div>
  );
}
