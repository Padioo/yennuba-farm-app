import { useMemo } from "react";
import { cycle, today, STAGES } from "../lib/model";
import { useApp } from "../context";
import { useWidth } from "./charts";

/* =====================================================================
   Farm layout: every field drawn as a block whose size is its real
   area, coloured by its growth stage, with crop rows and a progress
   strip. Schematic (not GPS); click a block to open the field.
   ===================================================================== */

type Item = { a: number; [k: string]: any };

/** squarified treemap: keeps blocks close to square so labels fit */
function squarify(items: Item[], x: number, y: number, w: number, h: number) {
  const out = [];
  let rest = [...items];
  while (rest.length) {
    const short = Math.min(w, h);
    const worst = (r: Item[]) => {
      const s = r.reduce((a, b) => a + b.a, 0);
      const mx = Math.max(...r.map((z) => z.a)), mn = Math.min(...r.map((z) => z.a));
      return Math.max((short * short * mx) / (s * s), (s * s) / (short * short * mn));
    };
    const row = [rest[0]];
    rest = rest.slice(1);
    while (rest.length && worst([...row, rest[0]]) <= worst(row)) { row.push(rest[0]); rest = rest.slice(1); }
    const s = row.reduce((a, b) => a + b.a, 0);
    if (w >= h) {
      const cw = s / h;
      let cy = y;
      row.forEach((r) => { const rh = r.a / cw; out.push({ ...r, x, y: cy, w: cw, h: rh }); cy += rh; });
      x += cw; w -= cw;
    } else {
      const rh = s / w;
      let cx = x;
      row.forEach((r) => { const rw = r.a / rh; out.push({ ...r, x: cx, y, w: rw, h: rh }); cx += rw; });
      y += rh; h -= rh;
    }
  }
  return out;
}

export default function FarmMap({ height = 0 }) {
  const { s, U, openField } = useApp();
  const [ref, W] = useWidth<HTMLDivElement>();
  const t = today();
  const H = height || (W < 520 ? Math.round(W * 0.78) : Math.max(260, Math.min(360, Math.round(W * 0.48))));
  const blocks = useMemo(() => {
    const fs = s.fields.filter((f) => +f.area > 0).map((f) => ({ f, c: cycle(f, t) })).sort((a, b) => b.f.area - a.f.area);
    const tot = fs.reduce((a, x) => a + +x.f.area, 0);
    if (!tot || !W) return [];
    return squarify(fs.map((x) => ({ ...x, a: (+x.f.area / tot) * W * H })), 0, 0, W, H);
  }, [s.fields, W, H]);
  const used = [...new Set(blocks.map((b) => b.c.state === "growing" ? b.c.idx : b.c.state))];
  return (
    <div className="fmap" ref={ref}>
      {W > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="group" aria-label="Farm layout: fields sized by area and coloured by growth stage">
          <defs>
            {blocks.map((b, i) => <clipPath key={i} id={`fm-${i}`}><rect x={b.x + 3} y={b.y + 3} width={Math.max(0, b.w - 6)} height={Math.max(0, b.h - 6)} rx="10" /></clipPath>)}
          </defs>
          {blocks.map((b, i) => {
            const { f, c } = b;
            const col = c.state === "harvested" ? "#8e958b" : c.state === "planned" ? "#8e958b" : c.color;
            const x = b.x + 3, y = b.y + 3, w = Math.max(0, b.w - 6), h = Math.max(0, b.h - 6);
            const rows = [];
            for (let k = -h; k < w + h; k += 9) rows.push(k);
            const showName = w >= 70 && h >= 38;
            const showSub = w >= 96 && h >= 70;
            const pct = c.state === "growing" || c.state === "ready" ? Math.min(1, c.pct) : c.state === "harvested" ? 1 : 0;
            const go = () => openField(f.id);
            return (
              <g key={f.id} className="plot" tabIndex={0} role="link" aria-label={`${f.name}, ${U.ar(f.area)}, ${c.label}`} onClick={go} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }} style={{ animation: `fade .5s ${i * 70}ms both` }}>
                <title>{`${f.name} · ${U.ar(f.area)} · ${c.label}`}</title>
                <rect x={x} y={y} width={w} height={h} rx="10" fill={col} fillOpacity={c.state === "planned" ? 0.06 : 0.13} />
                <g clipPath={`url(#fm-${i})`} stroke={col} strokeOpacity={c.state === "harvested" ? 0.18 : 0.3} strokeWidth="1.4">
                  {rows.map((k) => <line key={k} x1={x + k} y1={y + h} x2={x + k + h * 0.55} y2={y} />)}
                </g>
                <rect className="pf" x={x} y={y} width={w} height={h} rx="10" fill="none" stroke={col} strokeWidth="1.5" strokeDasharray={c.state === "planned" ? "5 4" : undefined} />
                {showName && (
                  <g style={{ pointerEvents: "none" }}>
                    <rect x={x + 10} y={y + 10} width={Math.min(w - 20, Math.max(f.name.length * 7.6 + 16, showSub ? 92 : 0))} height={showSub ? 42 : 24} rx="7" fill="var(--surface)" fillOpacity=".92" />
                    <text x={x + 18} y={y + 27} className="pn">{f.name.length * 7.6 > w - 36 ? f.name.slice(0, Math.max(3, Math.floor((w - 36) / 7.6))) + "…" : f.name}</text>
                    {showSub && <text x={x + 18} y={y + 44} className="ps">{`${U.ar(f.area)} · ${c.state === "growing" ? `day ${c.dap}` : c.label}`}</text>}
                  </g>
                )}
                {h >= 30 && w >= 40 && (
                  <g style={{ pointerEvents: "none" }}>
                    <rect x={x + 10} y={y + h - 16} width={w - 20} height="5" rx="2.5" fill="var(--surface)" fillOpacity=".75" />
                    {pct > 0 && <rect x={x + 10} y={y + h - 16} width={(w - 20) * pct} height="5" rx="2.5" fill={col} />}
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {blocks.length > 0 && (
        <div className="fmap-key">
          {STAGES.map((x, i) => used.includes(i) ? <span key={x.k}><i style={{ background: x.c }} />{x.name}</span> : null)}
          {used.includes("ready") && <span><i style={{ background: "#8B5E34" }} />Ready</span>}
          {used.includes("harvested") && <span><i style={{ background: "#8e958b" }} />Harvested</span>}
          {used.includes("planned") && <span><i style={{ background: "transparent", border: "1.5px dashed #8e958b" }} />Planned</span>}
        </div>
      )}
    </div>
  );
}
