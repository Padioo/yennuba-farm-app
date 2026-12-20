import { CAT_PAL, CAT_OTHER } from "./model";

export function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
export const compact = (n: number) => (Math.abs(n) >= 1e6 ? `${Math.round(n / 1e5) / 10}M` : Math.abs(n) >= 1e4 ? `${Math.round(n / 1e3)}K` : Math.round(n).toLocaleString("en-US"));
export const catColorAt = (i: number) => (i < 0 || i >= CAT_PAL.length ? CAT_OTHER : CAT_PAL[i]);
