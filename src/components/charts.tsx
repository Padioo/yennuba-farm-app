import { useEffect, useRef, useState } from "react";
import { compact, niceMax } from "../lib/format";

/* =====================================================================
   Lightweight SVG charts. Drawn at the real pixel width so text stays
   crisp on phones; every chart has a hover / tap tooltip.
   ===================================================================== */

function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    setW(el.clientWidth);
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function Tip({ tip }) {
  if (!tip) return null;
  return (
    <div className="ch-tip" style={{ left: tip.x, top: tip.y }} role="status">
      <b>{tip.title}</b>
      {tip.rows.map((r, i) => (
        <div key={i}><i style={{ background: r.c }} /><span>{r.name}</span><em>{r.v}</em></div>
      ))}
    </div>
  );
}

export function Legend({ items }) {
  return (
    <div className="ch-legend">
      {items.map((x) => <span key={x.name}><i style={{ background: x.c }} className={x.line ? "ln" : ""} />{x.name}</span>)}
    </div>
  );
}

/** grouped columns: data = [{label, ...values}], series = [{key, name, c}] */
export function Columns({ data, series, fmt, height = 220, label = "Chart" }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hi, setHi] = useState(-1);
  const pl = 44, pr = 6, pt = 10, pb = 26;
  const H = height;
  const max = niceMax(Math.max(1, ...data.flatMap((d) => series.map((s) => +d[s.key] || 0))));
  const iw = Math.max(0, W - pl - pr), ih = H - pt - pb;
  const bw = data.length ? iw / data.length : 0;
  const barW = Math.max(3, Math.min(20, (bw * 0.7) / series.length - 2));
  const y = (v) => pt + ih * (1 - v / max);
  const every = Math.ceil(data.length / Math.max(1, Math.floor(iw / 42)));
  const tip = hi >= 0 && data[hi] ? {
    x: Math.min(Math.max(pl + bw * hi + bw / 2, 80), W - 80), y: 0,
    title: data[hi].tipLabel || data[hi].label,
    rows: series.map((s) => ({ name: s.name, c: s.c, v: fmt(+data[hi][s.key] || 0) })),
  } : null;
  return (
    <div className="ch" ref={ref}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={label} onMouseLeave={() => setHi(-1)}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}><line x1={pl} x2={W - pr} y1={y(max * f)} y2={y(max * f)} className="ch-grid" /><text x={pl - 8} y={y(max * f) + 4} textAnchor="end" className="ch-ax">{compact(max * f)}</text></g>
          ))}
          {data.map((d, i) => {
            const gx = pl + bw * i + bw / 2 - (series.length * (barW + 2)) / 2 + 1;
            return (
              <g key={d.key || i} opacity={hi < 0 || hi === i ? 1 : 0.45} className={d.live === false ? "ch-future" : ""}>
                {series.map((s, j) => {
                  const v = +d[s.key] || 0;
                  const h = Math.max(0, y(0) - y(v));
                  const x = gx + j * (barW + 2);
                  const r = Math.min(4, barW / 2, h);
                  return h > 0 ? <path key={s.key} fill={s.c} d={`M${x},${y(0)} v${-(h - r)} q0,${-r} ${r},${-r} h${barW - 2 * r} q${r},0 ${r},${r} v${h - r} z`} /> : null;
                })}
                {(i % every === 0) && <text x={pl + bw * i + bw / 2} y={H - 8} textAnchor="middle" className="ch-ax">{d.label}</text>}
                <rect x={pl + bw * i} y={pt} width={bw} height={ih} fill="transparent" onMouseEnter={() => setHi(i)} onClick={() => setHi(hi === i ? -1 : i)} />
              </g>
            );
          })}
          <line x1={pl} x2={W - pr} y1={y(0)} y2={y(0)} className="ch-base" />
        </svg>
      )}
      <Tip tip={tip} />
    </div>
  );
}

/** single line with soft area: points = [{label, v}] (v null = future) */
export function AreaLine({ points, fmt, color = "var(--brand)", height = 200, label = "Trend", name = "Balance" }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hi, setHi] = useState(-1);
  const pl = 44, pr = 10, pt = 12, pb = 26, H = height;
  const vals = points.filter((p) => p.v != null).map((p) => p.v);
  const lo0 = Math.min(0, ...vals), hi0 = Math.max(1, ...vals);
  const max = niceMax(hi0), min = lo0 < 0 ? -niceMax(-lo0) : 0;
  const iw = Math.max(0, W - pl - pr), ih = H - pt - pb;
  const x = (i) => pl + (points.length <= 1 ? iw / 2 : (iw * i) / (points.length - 1));
  const y = (v) => pt + ih * (1 - (v - min) / (max - min));
  const live = points.map((p, i) => ({ ...p, i })).filter((p) => p.v != null);
  const d = live.map((p, k) => `${k ? "L" : "M"}${x(p.i)},${y(p.v)}`).join(" ");
  const area = live.length ? `${d} L${x(live[live.length - 1].i)},${y(Math.max(0, min))} L${x(live[0].i)},${y(Math.max(0, min))} Z` : "";
  const every = Math.ceil(points.length / Math.max(1, Math.floor(iw / 42)));
  const ticks = min < 0 ? [min, 0, max / 2, max] : [0, max / 4, max / 2, (max * 3) / 4, max];
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    let best = -1, bd = 1e9;
    live.forEach((p) => { const dd = Math.abs(x(p.i) - px); if (dd < bd) { bd = dd; best = p.i; } });
    setHi(best);
  };
  const tip = hi >= 0 && points[hi] && points[hi].v != null ? { x: Math.min(Math.max(x(hi), 80), W - 80), y: 0, title: points[hi].tipLabel || points[hi].label, rows: [{ name, c: color, v: fmt(points[hi].v) }] } : null;
  const last = live[live.length - 1];
  return (
    <div className="ch" ref={ref}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={label} onMouseMove={move} onTouchStart={move} onMouseLeave={() => setHi(-1)}>
          {ticks.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className={v === 0 ? "ch-base" : "ch-grid"} /><text x={pl - 8} y={y(v) + 4} textAnchor="end" className="ch-ax">{compact(v)}</text></g>)}
          {points.map((p, i) => (i % every === 0 ? <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="ch-ax">{p.label}</text> : null))}
          {area && <path d={area} fill={color} opacity=".1" />}
          {d && <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
          {hi >= 0 && points[hi]?.v != null && <line x1={x(hi)} x2={x(hi)} y1={pt} y2={pt + ih} className="ch-cross" />}
          {last && <circle cx={x(last.i)} cy={y(last.v)} r="4.5" fill={color} stroke="var(--surface)" strokeWidth="2" />}
          {hi >= 0 && points[hi]?.v != null && <circle cx={x(hi)} cy={y(points[hi].v)} r="5" fill={color} stroke="var(--surface)" strokeWidth="2" />}
        </svg>
      )}
      <Tip tip={tip} />
    </div>
  );
}

/** donut with centre total */
export function Donut({ parts, total, fmt, size = 168, caption = "spent" }) {
  const [hi, setHi] = useState(-1);
  const R = 62, SW = 18, C = 2 * Math.PI * R;
  let acc = 0;
  const shown = parts.filter((p) => p.v > 0);
  const h = hi >= 0 ? shown[hi] : null;
  return (
    <svg viewBox="0 0 160 160" width={size} height={size} role="img" aria-label={`Breakdown, total ${fmt(total)}`} className="donut" onMouseLeave={() => setHi(-1)}>
      <circle cx="80" cy="80" r={R} fill="none" stroke="var(--track)" strokeWidth={SW} />
      {total > 0 && shown.map((p, i) => {
        const len = (C * p.v) / total;
        const gap = shown.length > 1 ? 2 : 0;
        const el = (
          <circle key={p.id} cx="80" cy="80" r={R} fill="none" stroke={p.c} strokeWidth={hi === i ? SW + 4 : SW}
            strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)"
            onMouseEnter={() => setHi(i)} onClick={() => setHi(hi === i ? -1 : i)} style={{ transition: "stroke-width .15s", cursor: "pointer" }}>
            <title>{`${p.name}: ${fmt(p.v)}`}</title>
          </circle>
        );
        acc += len;
        return el;
      })}
      <text x="80" y="78" textAnchor="middle" className="dn-v">{h ? fmt(h.v) : fmt(total)}</text>
      <text x="80" y="96" textAnchor="middle" className="dn-l">{h ? (h.name.length > 18 ? h.name.slice(0, 17) + "…" : h.name) : caption}</text>
    </svg>
  );
}

/** horizontal bars as HTML rows */
export function BarList({ rows, fmt, max: maxIn = 0 }) {
  const max = maxIn || Math.max(1, ...rows.map((r) => r.v));
  return (
    <div className="barlist">
      {rows.map((r) => (
        <div className="bl-row" key={r.id || r.name} title={`${r.name}: ${fmt(r.v)}`}>
          <div className="bl-top"><span>{r.c && <i style={{ background: r.c }} />}{r.name}</span><b>{fmt(r.v)}</b></div>
          <div className="bl-track"><div style={{ width: `${(r.v / max) * 100}%`, background: r.c || "var(--brand)" }} />{r.cap ? <u style={{ left: `${Math.min(100, (r.cap / max) * 100)}%` }} /> : null}</div>
          {r.sub && <small>{r.sub}</small>}
        </div>
      ))}
    </div>
  );
}

/** one stacked bar with 2px surface gaps */
export function StackBar({ parts, fmt }) {
  const tot = parts.reduce((a, p) => a + p.v, 0);
  if (!tot) return null;
  return (
    <div className="stackbar" role="img" aria-label={parts.map((p) => `${p.name} ${fmt(p.v)}`).join(", ")}>
      {parts.filter((p) => p.v > 0).map((p) => <i key={p.name} style={{ flex: p.v, background: p.c }} title={`${p.name}: ${fmt(p.v)} (${Math.round((p.v / tot) * 100)}%)`} />)}
    </div>
  );
}

export function Spark({ values, color = "var(--brand)", w = 84, h = 28 }) {
  if (!values.length) return null;
  const mx = Math.max(...values), mn = Math.min(...values);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * (w - 4) + 2},${h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6)}`).join(" ");
  return <svg width={w} height={h} aria-hidden="true" className="spark"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
