/* =====================================================================
   Information architecture. One list drives the sidebar, the phone tab
   bar, the More sheet, search and the hash router.
   ===================================================================== */

export type Mod = { k: string; label: string; short: string; ic: string; group: string; desc: string; subs?: [string, string][]; primary?: boolean };

export const NAV: Mod[] = [
  { k: "overview", label: "Overview", short: "Overview", ic: "LayoutGrid", group: "Workspace", desc: "The whole farm at a glance", primary: true },
  { k: "operations", label: "Farm operations", short: "Operations", ic: "Tractor", group: "Workspace", desc: "Fields, timeline, tasks and work log", primary: true, subs: [["fields", "Fields"], ["timeline", "Season timeline"], ["tasks", "Tasks & alerts"], ["activity", "Activity log"]] },
  { k: "production", label: "Production", short: "Production", ic: "Wheat", group: "Workspace", desc: "Yield, harvests and deliveries", primary: true, subs: [["overview", "Yield & performance"], ["harvests", "Harvest records"], ["deliveries", "Deliveries & sales"]] },
  { k: "financials", label: "Financials", short: "Finance", ic: "Landmark", group: "Business", desc: "Cash, budget and capital", primary: true, subs: [["overview", "Financial overview"], ["budget", "Budget"], ["capital", "Shareholder capital"]] },
  { k: "inventory", label: "Inventory", short: "Inventory", ic: "Boxes", group: "Business", desc: "Produce in store and inputs used", subs: [["produce", "Produce in store"], ["inputs", "Inputs applied"]] },
  { k: "workforce", label: "Workforce", short: "Workforce", ic: "HardHat", group: "Business", desc: "Crew effort and labour cost" },
  { k: "reports", label: "Reports", short: "Reports", ic: "FileBarChart", group: "Business", desc: "Download stakeholder reports" },
  { k: "settings", label: "Settings", short: "Settings", ic: "Settings", group: "System", desc: "Farm profile, appearance and data" },
];

export const MODS = Object.fromEntries(NAV.map((m) => [m.k, m]));

/** older links (#today, #money …) keep working */
const LEGACY: Record<string, string> = { today: "overview", fields: "operations/fields", activity: "operations/activity", harvest: "production/harvests", money: "financials" };

export type Route = { page: string; sub: string | null; id: string | null };

export function parseRoute(hash: string): Route {
  let h = hash.replace(/^#\/?/, "");
  if (LEGACY[h]) h = LEGACY[h];
  const [page, sub = null, id = null] = h.split("/");
  if (!MODS[page]) return { page: "overview", sub: null, id: null };
  if (page === "operations" && sub === "field" && id) return { page, sub: "field", id };
  const subs = MODS[page].subs || [];
  return { page, sub: subs.some(([k]) => k === sub) ? sub : null, id: null };
}

export const routeHash = (r: Route) => "#" + [r.page, r.sub, r.id].filter(Boolean).join("/");
