/* Appearance: "system" follows the phone/computer setting; "light" and "dark" force one.
   Stored per device. index.html applies it before first paint to avoid a flash. */
export type ThemePref = "system" | "light" | "dark";
const KEY = "yennuba-theme";
const mq = () => window.matchMedia("(prefers-color-scheme: dark)");

export const getTheme = (): ThemePref => {
  try { const v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : "system"; } catch (e) { return "system"; }
};

export function applyTheme(pref: ThemePref = getTheme()) {
  const dark = pref === "dark" || (pref === "system" && mq().matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? "dark" : "light";
  root.style.colorScheme = dark ? "dark" : "light";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#090d0b" : "#f3f5f1"));
}

export function setTheme(pref: ThemePref) {
  try { if (pref === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, pref); } catch (e) { /* ignore */ }
  applyTheme(pref);
}

/** keep "system" in step when the device switches between light and dark */
export function watchSystemTheme() {
  const m = mq();
  const h = () => { if (getTheme() === "system") applyTheme("system"); };
  m.addEventListener ? m.addEventListener("change", h) : m.addListener(h);
}
