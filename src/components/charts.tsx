import { useEffect, useId, useRef, useState } from "react";
import { compact, niceMax } from "../lib/format";
import { useInView } from "./fx";

/* =====================================================================
   SVG charts. Drawn at the real pixel width so text stays crisp on
   phones; each animates in once visible and has a hover / tap tooltip.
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
    <div className="ch-tip" style={{ left: tip.x, top: tip.y ?? 0 }} role="status">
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
  const [vref, seen] = useInView<HTMLDivElement>();
  const [hi, setHi] = useState(-1);
  const pl = 44, pr = 6, pt = 10, pb = 26;
  const H = height;
  const max = niceMax(Math.max(1, ...data.flatMap((d) => series.map((s) => +d[s.key] || 0))));
  const iw = Math.max(0, W - pl - pr), ih = H - pt - pb;
  const bw = data.length ? iw / data.length : 0;
  const barW = Math.max(3, Math.min(18, (bw * 0.66) / series.length - 2));
  const y = (v) => pt + ih * (1 - v / max);
  const every = Math.ceil(data.length / Math.max(1, Math.floor(iw / 42)));
  const tip = hi >= 0 && data[hi] ? {
    x: Math.min(Math.max(pl + bw * hi + bw / 2, 80), W - 80), y: 0,
    title: data[hi].tipLabel || data[hi].label,
    rows: series.map((s) => ({ name: s.name, c: s.c, v: fmt(+data[hi][s.key] || 0) })),
  } : null;
  return (
    <div className="ch" ref={(el) => { (ref as any).current = el; (vref as any).current = el; }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={label} onMouseLeave={() => setHi(-1)} className={seen ? "in" : ""}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}><line x1={pl} x2={W - pr} y1={y(max * f)} y2={y(max * f)} className="ch-grid" /><text x={pl - 8} y={y(max * f) + 4} textAnchor="end" className="ch-ax">{compact(max * f)}</text></g>
          ))}
          {hi >= 0 && <rect x={pl + bw * hi + 2} y={pt} width={bw - 4} height={ih} rx="8" className="ch-hl" />}
          {data.map((d, i) => {
            const gx = pl + bw * i + bw / 2 - (series.length * (barW + 2)) / 2 + 1;
            return (
              <g key={d.key || i} opacity={hi < 0 || hi === i ? 1 : 0.5} className={d.live === false ? "ch-future" : ""}>
                {series.map((s, j) => {
                  const v = +d[s.key] || 0;
                  const h = Math.max(0, y(0) - y(v));
                  const x = gx + j * (barW + 2);
                  const r = Math.min(4, barW / 2, h);
                  return h > 0 ? <path key={s.key} className="ch-col" style={{ animationDelay: `${i * 35 + j * 60}ms`, transformOrigin: `0 ${y(0)}px` }} fill={s.c} d={`M${x},${y(0)} v${-(h - r)} q0,${-r} ${r},${-r} h${barW - 2 * r} q${r},0 ${r},${r} v${h - r} z`} /> : null;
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

/* Catmull-Rom → cubic Bézier, clamped so the curve never overshoots wildly */
function smooth(pts: [number, number][]) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const t = 0.18;
    const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
    const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** smooth line with gradient area: points = [{label, v}] (v null = future) */
export function AreaLine({ points, fmt, color = "var(--brand)", height = 200, label = "Trend", name = "Balance", pill = true }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [vref, seen] = useInView<HTMLDivElement>();
  const [hi, setHi] = useState(-1);
  const gid = useId().replace(/:/g, "");
  const pl = 44, pr = 12, pt = pill ? 30 : 12, pb = 26, H = height;
  const vals = points.filter((p) => p.v != null).map((p) => p.v);
  const lo0 = Math.min(0, ...vals), hi0 = Math.max(1, ...vals);
  const max = niceMax(hi0), min = lo0 < 0 ? -niceMax(-lo0) : 0;
  const iw = Math.max(0, W - pl - pr), ih = H - pt - pb;
  const x = (i) => pl + (points.length <= 1 ? iw / 2 : (iw * i) / (points.length - 1));
  const y = (v) => pt + ih * (1 - (v - min) / (max - min));
  const live = points.map((p, i) => ({ ...p, i })).filter((p) => p.v != null);
  const xy: [number, number][] = live.map((p) => [x(p.i), y(p.v)]);
  const d = smooth(xy);
  const base = y(Math.max(0, min));
  const area = live.length ? `${d} L${xy[xy.length - 1][0]},${base} L${xy[0][0]},${base} Z` : "";
  const every = Math.ceil(points.length / Math.max(1, Math.floor(iw / 46)));
  const ticks = min < 0 ? [min, 0, max / 2, max] : [0, max / 4, max / 2, (max * 3) / 4, max];
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    let best = -1, bd = 1e9;
    live.forEach((p) => { const dd = Math.abs(x(p.i) - px); if (dd < bd) { bd = dd; best = p.i; } });
    setHi(best);
  };
  const last = live[live.length - 1];
  const focus = hi >= 0 && points[hi]?.v != null ? hi : last ? last.i : -1;
  const fp = focus >= 0 ? points[focus] : null;
  const pillTxt = fp ? fmt(fp.v) : "";
  const pw = Math.max(64, pillTxt.length * 7.4 + 22);
  const px = fp ? Math.min(Math.max(x(focus), pl + pw / 2), W - pr - pw / 2) : 0;
  return (
    <div className="ch" ref={(el) => { (ref as any).current = el; (vref as any).current = el; }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={label} onMouseMove={move} onTouchStart={move} onMouseLeave={() => setHi(-1)} className={seen ? "in" : ""}>
          <defs>
            <linearGradient id={`g${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity=".28" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className={v === 0 ? "ch-base" : "ch-grid"} /><text x={pl - 8} y={y(v) + 4} textAnchor="end" className="ch-ax">{compact(v)}</text></g>)}
          {points.map((p, i) => (i % every === 0 ? <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className={"ch-ax" + (i === focus ? " on" : "")}>{p.label}</text> : null))}
          {area && <path d={area} fill={`url(#g${gid})`} className="ch-area" />}
          {d && <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="ch-line" />}
          {fp && <line x1={x(focus)} x2={x(focus)} y1={pt - 4} y2={base} className="ch-cross" />}
          {fp && <circle cx={x(focus)} cy={y(fp.v)} r="6" fill={color} stroke="var(--surface)" strokeWidth="3" className="ch-dot" />}
          {fp && pill && (
            <g className="ch-pill" transform={`translate(${px},${Math.max(14, y(fp.v) - 22)})`}>
              <rect x={-pw / 2} y={-13} width={pw} height={24} rx={12} fill={color} />
              <text x="0" y="3.5" textAnchor="middle">{pillTxt}</text>
            </g>
          )}
        </svg>
      )}
      {hi >= 0 && points[hi]?.v != null && !pill && <Tip tip={{ x: Math.min(Math.max(x(hi), 80), W - 80), title: points[hi].tipLabel || points[hi].label, rows: [{ name, c: color, v: fmt(points[hi].v) }] }} />}
      {pill && fp && <p className="sr">{fp.tipLabel || fp.label}: {pillTxt}</p>}
    </div>
  );
}

/** donut with centre total */
export function Donut({ parts, total, fmt, size = 168, caption = "spent" }) {
  const [hi, setHi] = useState(-1);
  const [vref, seen] = useInView<SVGSVGElement>();
  const R = 62, SW = 16, C = 2 * Math.PI * R;
  let acc = 0;
  const shown = parts.filter((p) => p.v > 0);
  const h = hi >= 0 ? shown[hi] : null;
  return (
    <svg ref={vref} viewBox="0 0 160 160" width={size} height={size} role="img" aria-label={`Breakdown, total ${fmt(total)}`} className={"donut" + (seen ? " in" : "")} onMouseLeave={() => setHi(-1)}>
      <circle cx="80" cy="80" r={R} fill="none" stroke="var(--track)" strokeWidth={SW} />
      {total > 0 && shown.map((p, i) => {
        const len = (C * p.v) / total;
        const gap = shown.length > 1 ? 2.5 : 0;
        const el = (
          <circle key={p.id} cx="80" cy="80" r={R} fill="none" stroke={p.c} strokeWidth={hi === i ? SW + 5 : SW}
            strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)"
            onMouseEnter={() => setHi(i)} onClick={() => setHi(hi === i ? -1 : i)} className="dn-seg" style={{ animationDelay: `${i * 70}ms` }}>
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

/**
 * Segmented half-ring gauge. parts fill the arc in order; the rest is track.
 * `capacity` is the full-scale value (e.g. the expected harvest).
 */
export function Gauge({ parts, capacity, center, sub, segments = 34 }) {
  const [vref, seen] = useInView<SVGSVGElement>();
  const W = 260, H = 150, cx = 130, cy = 136, r1 = 82, r2 = 118;
  const total = parts.reduce((a, p) => a + p.v, 0);
  const cap = Math.max(capacity || 0, total, 1e-9);
  const filled = Math.round((total / cap) * segments);
  // colour of each lit segment follows the share of each part
  const colours: string[] = [];
  parts.forEach((p) => { const n = Math.round((p.v / cap) * segments); for (let k = 0; k < n; k++) colours.push(p.c); });
  while (colours.length < filled) colours.push(parts.length ? parts[parts.length - 1].c : "var(--brand)");
  const segs = [];
  for (let i = 0; i < segments; i++) {
    const a = Math.PI + (Math.PI * (i + 0.5)) / segments;
    const half = (Math.PI / segments) * 0.32;
    const pt = (rad, ang) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
    const d = `M${pt(r1, a - half)} L${pt(r2, a - half * 0.8)} A${r2},${r2} 0 0 1 ${pt(r2, a + half * 0.8)} L${pt(r1, a + half)} A${r1},${r1} 0 0 0 ${pt(r1, a - half)} Z`;
    const lit = i < filled;
    segs.push(<path key={i} d={d} fill={lit ? colours[i] : "var(--track)"} className={lit ? "g-seg lit" : "g-seg"} style={{ animationDelay: `${i * 22}ms` }} />);
  }
  return (
    <svg ref={vref} viewBox={`0 0 ${W} ${H}`} className={"gauge" + (seen ? " in" : "")} role="img" aria-label={`${center} ${sub}`}>
      {segs}
      <text x={cx} y={cy - 26} textAnchor="middle" className="g-v">{center}</text>
      <text x={cx} y={cy - 6} textAnchor="middle" className="g-l">{sub}</text>
    </svg>
  );
}

/** horizontal bars as HTML rows */
export function BarList({ rows, fmt, max: maxIn = 0 }) {
  const [vref, seen] = useInView<HTMLDivElement>();
  const max = maxIn || Math.max(1, ...rows.map((r) => r.v));
  return (
    <div className={"barlist" + (seen ? " in" : "")} ref={vref}>
      {rows.map((r, i) => (
        <div className="bl-row" key={r.id || r.name} title={`${r.name}: ${fmt(r.v)}`}>
          <div className="bl-top"><span>{r.c && <i style={{ background: r.c }} />}{r.name}</span><b>{fmt(r.v)}</b></div>
          <div className="bl-track"><div style={{ width: `${(r.v / max) * 100}%`, background: r.c || "var(--brand)", animationDelay: `${i * 60}ms` }} />{r.cap ? <u style={{ left: `${Math.min(100, (r.cap / max) * 100)}%` }} /> : null}</div>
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
  const pts: [number, number][] = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * (w - 4) + 2, h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6)]);
  return <svg width={w} height={h} aria-hidden="true" className="spark"><path d={smooth(pts)} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
