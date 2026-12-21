import { useEffect, useId, useRef, useState } from "react";
import { compact, niceMax } from "../lib/format";
import { useInView } from "./fx";

/* =====================================================================
   SVG charts. Drawn at the real pixel width so text stays crisp on
   phones; each animates in once visible and has a hover / tap tooltip.
   Shared style: 12px axis labels, hairline grid, no chart junk.
   ===================================================================== */

export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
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
        <div key={i}><i style={{ background: r.c }} className={r.line ? "ln" : ""} /><span>{r.name}</span><em>{r.v}</em></div>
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

const colPath = (x, y0, w, h) => {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y0} v${-(h - r)} q0,${-r} ${r},${-r} h${w - 2 * r} q${r},0 ${r},${r} v${h - r} z`;
};

/** grouped columns: data = [{label, ...values}], series = [{key, name, c}] */
export function Columns({ data, series, fmt, height = 240, label = "Chart", axFmt = compact }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [vref, seen] = useInView<HTMLDivElement>();
  const [hi, setHi] = useState(-1);
  const pl = 48, pr = 6, pt = 10, pb = 28;
  const H = height;
  const max = niceMax(Math.max(1, ...data.flatMap((d) => series.map((s) => +d[s.key] || 0))));
  const iw = Math.max(0, W - pl - pr), ih = H - pt - pb;
  const bw = data.length ? iw / data.length : 0;
  const barW = Math.max(3, Math.min(20, (bw * 0.64) / series.length - 2));
  const y = (v) => pt + ih * (1 - v / max);
  const every = Math.ceil(data.length / Math.max(1, Math.floor(iw / 44)));
  const tip = hi >= 0 && data[hi] ? {
    x: Math.min(Math.max(pl + bw * hi + bw / 2, 90), W - 90), y: 0,
    title: data[hi].tipLabel || data[hi].label,
    rows: series.map((s) => ({ name: s.name, c: s.c, v: fmt(+data[hi][s.key] || 0) })),
  } : null;
  return (
    <div className="ch" ref={(el) => { (ref as any).current = el; (vref as any).current = el; }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={label} onMouseLeave={() => setHi(-1)} className={seen ? "in" : ""}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}><line x1={pl} x2={W - pr} y1={y(max * f)} y2={y(max * f)} className={f === 0 ? "ch-base" : "ch-grid"} /><text x={pl - 10} y={y(max * f) + 4} textAnchor="end" className="ch-ax">{axFmt(max * f)}</text></g>
          ))}
          {hi >= 0 && <rect x={pl + bw * hi + 2} y={pt} width={bw - 4} height={ih} rx="6" className="ch-hl" />}
          {data.map((d, i) => {
            const gx = pl + bw * i + bw / 2 - (series.length * (barW + 2)) / 2 + 1;
            return (
              <g key={d.key || i} opacity={hi < 0 || hi === i ? 1 : 0.45} className={d.live === false ? "ch-future" : ""}>
                {series.map((s, j) => {
                  const v = +d[s.key] || 0;
                  const h = Math.max(0, y(0) - y(v));
                  const x = gx + j * (barW + 2);
                  return h > 0 ? <path key={s.key} className="ch-col" style={{ animationDelay: `${i * 30 + j * 60}ms`, transformOrigin: `0 ${y(0)}px` }} fill={s.c} d={colPath(x, y(0), barW, h)} /> : null;
                })}
                {(i % every === 0) && <text x={pl + bw * i + bw / 2} y={H - 8} textAnchor="middle" className={"ch-ax" + (hi === i ? " on" : "")}>{d.label}</text>}
                <rect x={pl + bw * i} y={pt} width={bw} height={ih} fill="transparent" onMouseEnter={() => setHi(i)} onClick={() => setHi(hi === i ? -1 : i)} />
              </g>
            );
          })}
        </svg>
      )}
      <Tip tip={tip} />
    </div>
  );
}

/* monotone cubic (Fritsch–Carlson): smooth, but never overshoots the data,
   so a flat line at zero stays at zero and peaks are not exaggerated */
function smooth(pts: [number, number][]) {
  const n = pts.length;
  if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : "";
  const dx = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = dx[i] ? (pts[i + 1][1] - pts[i][1]) / dx[i] : 0; }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  t[n - 1] = m[n - 2];
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

/**
 * Revenue and spend as columns, cash balance as a line, on one money axis.
 * data = [{label, tipLabel, revenue, expenses, cash}]
 */
export function ComboChart({ data, fmt, height = 280, label = "Financial performance", axFmt = compact }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [vref, seen] = useInView<HTMLDivElement>();
  const [hi, setHi] = useState(-1);
  const pl = 50, pr = 8, pt = 12, pb = 28, H = height;
  const all = data.flatMap((d) => [d.revenue, d.expenses, d.cash]);
  const lo = Math.min(0, ...all), top = Math.max(1, ...all);
  const max = niceMax(top), min = lo < 0 ? -niceMax(-lo) : 0;
  const iw = Math.max(0, W - pl - pr), ih = H - pt - pb;
  const bw = data.length ? iw / data.length : 0;
  const barW = Math.max(3, Math.min(16, bw * 0.28));
  const y = (v) => pt + ih * (1 - (v - min) / (max - min));
  const cx = (i) => pl + bw * i + bw / 2;
  const every = Math.ceil(data.length / Math.max(1, Math.floor(iw / 46)));
  const ticks = min < 0 ? [min, min / 2, 0, max / 2, max] : [0, max / 4, max / 2, (max * 3) / 4, max];
  const line = smooth(data.map((d, i) => [cx(i), y(d.cash)] as [number, number]));
  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const i = Math.floor((px - pl) / (bw || 1));
    setHi(i >= 0 && i < data.length ? i : -1);
  };
  const tip = hi >= 0 && data[hi] ? {
    x: Math.min(Math.max(cx(hi), 96), W - 96), y: 0, title: data[hi].tipLabel,
    rows: [
      { name: "Revenue", c: "var(--c-rev)", v: fmt(data[hi].revenue) },
      { name: "Expenses", c: "var(--c-exp)", v: fmt(data[hi].expenses) },
      { name: "Cash balance", c: "var(--c-cash)", v: fmt(data[hi].cash), line: true },
    ],
  } : null;
  return (
    <div className="ch" ref={(el) => { (ref as any).current = el; (vref as any).current = el; }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={label} className={seen ? "in" : ""} onMouseMove={pick} onTouchStart={pick} onMouseLeave={() => setHi(-1)}>
          {ticks.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className={v === 0 ? "ch-base" : "ch-grid"} /><text x={pl - 10} y={y(v) + 4} textAnchor="end" className="ch-ax">{axFmt(v)}</text></g>)}
          {hi >= 0 && <rect x={pl + bw * hi + 2} y={pt} width={bw - 4} height={ih} rx="6" className="ch-hl" />}
          {data.map((d, i) => {
            const x0 = cx(i) - barW - 1.5;
            const h1 = Math.max(0, y(0) - y(d.revenue)), h2 = Math.max(0, y(0) - y(d.expenses));
            return (
              <g key={d.key || i} opacity={hi < 0 || hi === i ? 1 : 0.45}>
                {h1 > 0 && <path className="ch-col" style={{ animationDelay: `${i * 35}ms`, transformOrigin: `0 ${y(0)}px` }} fill="var(--c-rev)" d={colPath(x0, y(0), barW, h1)} />}
                {h2 > 0 && <path className="ch-col" style={{ animationDelay: `${i * 35 + 60}ms`, transformOrigin: `0 ${y(0)}px` }} fill="var(--c-exp)" d={colPath(x0 + barW + 3, y(0), barW, h2)} />}
                {i % every === 0 && <text x={cx(i)} y={H - 8} textAnchor="middle" className={"ch-ax" + (hi === i ? " on" : "")}>{d.label}</text>}
              </g>
            );
          })}
          {line && <path d={line} fill="none" stroke="var(--c-cash)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="ch-line" />}
          {data.map((d, i) => <circle key={i} cx={cx(i)} cy={y(d.cash)} r={hi === i ? 5.5 : i === data.length - 1 ? 4.5 : 0} fill="var(--c-cash)" stroke="var(--surface)" strokeWidth="2.5" className="ch-dot" />)}
        </svg>
      )}
      <Tip tip={tip} />
    </div>
  );
}

/** smooth line with gradient area: points = [{label, v}] (v null = future) */
export function AreaLine({ points, fmt, color = "var(--accent)", height = 220, label = "Trend", name = "Balance", axFmt = compact }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [vref, seen] = useInView<HTMLDivElement>();
  const [hi, setHi] = useState(-1);
  const gid = useId().replace(/:/g, "");
  const pl = 48, pr = 12, pt = 12, pb = 28, H = height;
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
  return (
    <div className="ch" ref={(el) => { (ref as any).current = el; (vref as any).current = el; }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={label} onMouseMove={move} onTouchStart={move} onMouseLeave={() => setHi(-1)} className={seen ? "in" : ""}>
          <defs>
            <linearGradient id={`g${gid}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity=".22" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className={v === 0 ? "ch-base" : "ch-grid"} /><text x={pl - 10} y={y(v) + 4} textAnchor="end" className="ch-ax">{axFmt(v)}</text></g>)}
          {points.map((p, i) => (i % every === 0 ? <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className={"ch-ax" + (i === focus && hi >= 0 ? " on" : "")}>{p.label}</text> : null))}
          {area && <path d={area} fill={`url(#g${gid})`} className="ch-area" />}
          {d && <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="ch-line" />}
          {fp && hi >= 0 && <line x1={x(focus)} x2={x(focus)} y1={pt} y2={base} className="ch-cross" />}
          {fp && <circle cx={x(focus)} cy={y(fp.v)} r="5.5" fill={color} stroke="var(--surface)" strokeWidth="2.5" className="ch-dot" />}
        </svg>
      )}
      {hi >= 0 && points[hi]?.v != null && <Tip tip={{ x: Math.min(Math.max(x(hi), 90), W - 90), title: points[hi].tipLabel || points[hi].label, rows: [{ name, c: color, v: fmt(points[hi].v), line: true }] }} />}
    </div>
  );
}

/** donut with centre total; `active`/`onActive` let a legend share the hover */
export function Donut({ parts, total, fmt, size = 176, caption = "spent", active = undefined, onActive = undefined }) {
  const [own, setOwn] = useState(-1);
  const hi = active !== undefined ? active : own;
  const setHi = onActive || setOwn;
  const [vref, seen] = useInView<SVGSVGElement>();
  const R = 62, SW = 18, C = 2 * Math.PI * R;
  let acc = 0;
  const shown = parts.filter((p) => p.v > 0);
  const h = hi >= 0 ? shown[hi] : null;
  return (
    <svg ref={vref} viewBox="0 0 160 160" width={size} height={size} role="img" aria-label={`Breakdown, total ${fmt(total)}`} className={"donut" + (seen ? " in" : "") + (h ? " hov" : "")} onMouseLeave={() => setHi(-1)}>
      <circle cx="80" cy="80" r={R} fill="none" stroke="var(--track)" strokeWidth={SW} />
      {total > 0 && shown.map((p, i) => {
        const len = (C * p.v) / total;
        const gap = shown.length > 1 ? 2 : 0;
        const el = (
          <circle key={p.id} cx="80" cy="80" r={R} fill="none" stroke={p.c} strokeWidth={hi === i ? SW + 4 : SW}
            strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)"
            onMouseEnter={() => setHi(i)} onClick={() => setHi(hi === i ? -1 : i)} className={"dn-seg" + (hi === i ? " on" : "")} style={{ animationDelay: `${i * 60}ms` }}>
            <title>{`${p.name}: ${fmt(p.v)}`}</title>
          </circle>
        );
        acc += len;
        return el;
      })}
      <text x="80" y="78" textAnchor="middle" className="dn-v">{h ? fmt(h.v) : fmt(total)}</text>
      <text x="80" y="96" textAnchor="middle" className="dn-l">{h ? `${Math.round((h.v / (total || 1)) * 100)}% · ${h.name.length > 14 ? h.name.slice(0, 13) + "…" : h.name}` : caption}</text>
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
          <div className="bl-track"><div style={{ width: `${(r.v / max) * 100}%`, background: r.c || "var(--accent)", animationDelay: `${i * 60}ms` }} />{r.cap ? <u style={{ left: `${Math.min(100, (r.cap / max) * 100)}%` }} /> : null}</div>
          {r.sub && <small>{r.sub}</small>}
        </div>
      ))}
    </div>
  );
}

/** one stacked bar with 2px gaps */
export function StackBar({ parts, fmt, lg = false }) {
  const tot = parts.reduce((a, p) => a + p.v, 0);
  if (!tot) return null;
  return (
    <div className={"stackbar" + (lg ? " lg" : "")} role="img" aria-label={parts.map((p) => `${p.name} ${fmt(p.v)}`).join(", ")}>
      {parts.filter((p) => p.v > 0).map((p) => <i key={p.name} style={{ flex: p.v, background: p.c }} title={`${p.name}: ${fmt(p.v)} (${Math.round((p.v / tot) * 100)}%)`} />)}
    </div>
  );
}

/** tiny trend line for KPI cells; stretches to its container */
export function Spark({ values, color = "var(--accent)", h = 30 }) {
  const gid = useId().replace(/:/g, "");
  if (values.length < 2) return null;
  const w = 100;
  const mx = Math.max(...values), mn = Math.min(...values);
  const pts: [number, number][] = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6)]);
  const d = smooth(pts);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true" className="spark">
      <defs><linearGradient id={`s${gid}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#s${gid})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
