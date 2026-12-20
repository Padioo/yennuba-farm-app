import { useEffect, useRef, useState } from "react";

/* =====================================================================
   Motion helpers. All of them respect "reduce motion" settings.
   ===================================================================== */

const reduced = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Counts up the first number found in a string, keeping everything around it:
 * "$43,843" · "64 t" · "94%" · "-$1,200" · "12.5 t/acre".
 */
export function Count({ text, ms = 900 }: { text: string; ms?: number }) {
  const m = /(\d[\d,]*\.?\d*)/.exec(String(text));
  const [shown, setShown] = useState(m && !reduced() ? 0 : null);
  const from = useRef(0);
  const target = m ? parseFloat(m[1].replace(/,/g, "")) : 0;
  const dec = m && m[1].includes(".") ? m[1].split(".")[1].length : 0;
  const commas = m ? m[1].includes(",") || target >= 1000 : false;
  useEffect(() => {
    if (!m || reduced()) { setShown(null); return; }
    let raf = 0;
    const start = performance.now();
    const a = from.current;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const v = a + (target - a) * ease(p);
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
      else { from.current = target; setShown(null); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  if (!m || shown === null) return <>{text}</>;
  const n = Number(shown).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: commas });
  return <>{String(text).slice(0, m.index)}{n}{String(text).slice(m.index + m[1].length)}</>;
}

/** sets `true` once the element has scrolled into view (for chart entrances) */
export function useInView<T extends Element>(): [React.RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || seen) return;
    if (reduced() || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return [ref, seen];
}

/** a tile that fades up into place; `i` staggers siblings */
export function Tile({ i = 0, className = "", children, as: As = "div", style = {}, ...rest }: any) {
  return <As className={"tile " + className} style={{ "--i": i, ...style }} {...rest}>{children}</As>;
}
