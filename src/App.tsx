import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Ic, KEY, seed, derive, num2, typeOfIn, GCOL, CAT_PAL, CAT_OTHER, attention, today } from "./lib/model";
import { Ctx } from "./context";
import { Logo, Sheet } from "./components/ui";
import { Search, Bell, Profile } from "./components/TopBar";
import { ActivityView } from "./components/records";
import Overview from "./pages/Overview";
import Operations, { FieldDetail } from "./pages/Operations";
import Production from "./pages/Production";
import Financials from "./pages/Financials";
import Inventory from "./pages/Inventory";
import Workforce from "./pages/Workforce";
import Reports from "./pages/Reports";
import { AddMenu, ActivityForm, HarvestForm, DeliveryForm, FieldForm, CapitalForm, Settings, BudgetEditor, TypesEditor, GradesEditor } from "./forms/Forms";
import { NAV, MODS, parseRoute, routeHash, Route } from "./nav";
import { buildReport } from "./lib/reports";

/* =====================================================================
   Yennuba Farms: agricultural management platform
   Manager view: log work, harvests, deliveries, costs. Everything is editable.
   Shareholder view: same numbers, read only, with downloadable reports.
   ===================================================================== */

const GROUPS = [...new Set(NAV.map((m) => m.group))];

export default function App() {
  const [s, setS] = useState(null);
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash));
  const [sheet, setSheet] = useState(null);
  const [ro, setRo] = useState(() => localStorage.getItem(KEY + "-view") === "ro");
  const [slim, setSlim] = useState(() => localStorage.getItem(KEY + "-side") === "slim");
  const [toast, setToast] = useState(null);
  const [saveErr, setSaveErr] = useState(false);
  const [loadFail, setLoadFail] = useState(false);
  const [msearch, setMsearch] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const canSave = useRef(true);
  const prev = useRef(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEY);
      setS(saved ? JSON.parse(saved) : seed());
    } catch (e) {
      canSave.current = false;
      setLoadFail(true);
      setS(seed());
    }
  }, []);

  useEffect(() => {
    if (!s || !canSave.current) return;
    const id = setTimeout(() => {
      try { window.localStorage.setItem(KEY, JSON.stringify(s)); setSaveErr(false); } catch (e) { setSaveErr(true); }
    }, 400);
    return () => clearTimeout(id);
  }, [s]);

  useEffect(() => { try { localStorage.setItem(KEY + "-view", ro ? "ro" : "rw"); } catch (e) { /* ignore */ } }, [ro]);
  useEffect(() => { try { localStorage.setItem(KEY + "-side", slim ? "slim" : "full"); } catch (e) { /* ignore */ } }, [slim]);
  useEffect(() => {
    const h = () => { setRoute(parseRoute(location.hash)); setSheet(null); };
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  useEffect(() => {
    const want = routeHash(route);
    if (location.hash !== want) history.replaceState(null, "", want);
  }, [route]);
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 4);
    window.addEventListener("scroll", h, { passive: true });
    return () => window.removeEventListener("scroll", h);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const d = useMemo(() => (s ? derive(s) : null), [s]);
  const fmt = useMemo(() => {
    const cur = s ? s.meta.cur : "$";
    return (n) => `${n < 0 ? "-" : ""}${cur}${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
  }, [s && s.meta.cur]);
  const U = useMemo(() => {
    const ha = s && s.meta.unit === "ha";
    return { ha, short: ha ? "ha" : "ac", one: ha ? "ha" : "acre", per: ha ? "hectare" : "acre", label: ha ? "hectares" : "acres", ar: (n) => `${num2(n)} ${ha ? "ha" : n === 1 ? "acre" : "acres"}` };
  }, [s && s.meta.unit]);
  const alerts = useMemo(() => (s ? attention(s, d, today(), fmt) : []), [s, d]);
  const close = useCallback(() => setSheet(null), []);

  if (!s) return <div className="yf boot"><Logo size={44} /><div className="bars"><i className="skel" /><i className="skel" style={{ width: "70%" }} /></div><p>Opening your farm records…</p></div>;

  const update = (fn, msg, undoable = false) => {
    setS((cur) => { if (undoable) prev.current = cur; return fn(cur); });
    if (msg) setToast({ msg, undo: undoable, k: Date.now() });
  };
  const toastMsg = (msg) => setToast({ msg, undo: false, k: Date.now() });
  const undo = () => { if (prev.current) setS(prev.current); setToast(null); };
  const go = (target: string) => {
    const r = parseRoute("#" + target);
    const h = routeHash(r);
    setSheet(null);
    if (location.hash !== h) location.hash = h; else setRoute(r);
    window.scrollTo({ top: 0 });
  };
  const open = (kind, props = {}) => (kind === "settings" ? go("settings") : setSheet({ kind, ...props }));
  const openField = (id) => go(`operations/field/${id}`);
  const grades = s.grades.map((g) => ({ ...g, c: GCOL[g.k] }));
  const sell = grades.slice(0, 3);
  const typeOf = (id) => typeOfIn(s, id);
  const catIdx = (id) => s.cats.findIndex((c) => c.id === id);
  const catName = (id) => (s.cats.find((c) => c.id === id) || { name: "Uncategorised" }).name;
  const catColor = (id) => { const i = catIdx(id); return i < 0 || i >= CAT_PAL.length ? CAT_OTHER : CAT_PAL[i]; };

  const ctx = { s, d, fmt, U, ro, setRo, update, open, close, go, openField, route, grades, sell, typeOf, catName, catColor, toastMsg };

  const mod = MODS[route.page];
  let page;
  if (route.page === "operations" && route.sub === "field") {
    const f = s.fields.find((x) => x.id === route.id);
    page = f ? <FieldDetail f={f} /> : <Operations />;
  } else if (route.page === "operations") page = <Operations />;
  else if (route.page === "production") page = <Production />;
  else if (route.page === "financials") page = <Financials />;
  else if (route.page === "inventory") page = <Inventory />;
  else if (route.page === "workforce") page = <Workforce />;
  else if (route.page === "reports") page = <Reports />;
  else if (route.page === "settings") page = <Settings page />;
  else page = <Overview />;

  const fieldName = route.sub === "field" ? (s.fields.find((x) => x.id === route.id) || {}).name : null;
  const subName = fieldName || (mod.subs || []).find(([k]) => k === route.sub)?.[1];
  const urgent = alerts.filter((x) => x.lv === 0).length;
  const primary = NAV.filter((m) => m.primary);
  const inMore = !mod.primary;

  const pdfNow = async () => {
    try { const m = await import("./lib/exporters"); m.downloadPdf(s, buildReport(s, "monthly", 0)); toastMsg("This month’s report downloaded"); } catch (e) { toastMsg("Could not create the PDF"); }
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className="yf">
        <div className="shell">
          <aside className={"side" + (slim ? " collapsed" : "")} aria-label="Main navigation">
            <div className="side-brand"><Logo light /><div className="wm"><b>{s.meta.farm}</b><span>Farm intelligence</span></div></div>
            <nav>
              {GROUPS.filter((g) => g !== "System").map((g) => (
                <div key={g} style={{ display: "contents" }}>
                  <p className="grp">{g}</p>
                  {NAV.filter((m) => m.group === g).map((m) => (
                    <button key={m.k} className={"nav-i" + (route.page === m.k ? " on" : "")} onClick={() => go(m.k)} aria-current={route.page === m.k ? "page" : undefined} title={slim ? m.label : undefined}>
                      <Ic n={m.ic} s={19} /><span className="lbl">{m.label}</span>
                      {m.k === "operations" && urgent > 0 && <span className="nb" aria-label={`${urgent} urgent`}>{urgent}</span>}
                    </button>
                  ))}
                </div>
              ))}
            </nav>
            <div className="side-card">
              <b>Stakeholder report</b>
              <p>This month’s performance as a polished PDF.</p>
              <button className="btn light sm" onClick={pdfNow}><Ic n="Download" s={15} />Download</button>
            </div>
            <div className="side-foot">
              <button className={"nav-i" + (route.page === "settings" ? " on" : "")} onClick={() => go("settings")} title={slim ? "Settings" : undefined}><Ic n="Settings" s={19} /><span className="lbl">Settings</span></button>
              <button className="nav-i" onClick={() => setSlim(!slim)} aria-label={slim ? "Expand sidebar" : "Collapse sidebar"} title={slim ? "Expand sidebar" : undefined}><Ic n={slim ? "PanelLeftOpen" : "PanelLeftClose"} s={19} /><span className="lbl">Collapse</span></button>
            </div>
          </aside>

          <div className="main">
            <header className={"top" + (scrolled ? " scrolled" : "")}>
              <div className="m-brand">
                <Logo size={32} />
                <b>{route.page === "overview" ? s.meta.farm : fieldName || mod.short}</b>
              </div>
              <div className="crumbs">
                <span>{s.meta.farm}</span><Ic n="ChevronRight" s={14} />
                {subName ? <><button className="link mute" style={{ color: "inherit", fontSize: 14 }} onClick={() => go(route.sub === "field" ? "operations/fields" : mod.k)}>{mod.label}</button><Ic n="ChevronRight" s={14} /><b>{subName}</b></> : <b>{mod.label}</b>}
              </div>
              <div className="d-only"><Search /></div>
              <button className="icon-btn m-only" onClick={() => setMsearch(true)} aria-label="Search"><Ic n="Search" s={20} /></button>
              <Bell />
              {!ro && <button className="btn add-btn" onClick={() => open("add")} aria-label="New record"><Ic n="Plus" s={19} /><span className="lbl">New record</span></button>}
              <Profile ro={ro} setRo={setRo} />
            </header>
            {msearch && <div className="msearch"><Search mobile onDone={() => setMsearch(false)} /><button className="link" onClick={() => setMsearch(false)}>Cancel</button></div>}
            {ro && <div className="banner ro"><Ic n="Eye" s={16} />Shareholder view · everything is visible, nothing can be changed.</div>}
            {loadFail && <div className="banner bad">Saved records could not be read, so changes will not be saved until you reload.</div>}
            {saveErr && !loadFail && <div className="banner warn">Changes are not being saved on this device. They will be lost when you close the page.</div>}
            <main className="page" key={routeHash(route)}>{page}</main>
          </div>
        </div>

        <nav className="tabbar" aria-label="Main">
          {primary.map((m) => (
            <button key={m.k} className={route.page === m.k ? "on" : ""} onClick={() => go(m.k)} aria-current={route.page === m.k ? "page" : undefined}>
              <span className="ti"><Ic n={m.ic} s={21} />{m.k === "operations" && urgent > 0 && <span className="nb">{urgent}</span>}</span>{m.short}
            </button>
          ))}
          <button className={inMore ? "on" : ""} onClick={() => setSheet({ kind: "more" })} aria-haspopup="dialog"><span className="ti"><Ic n="MoreHorizontal" s={21} /></span>More</button>
        </nav>

        {sheet && sheet.kind === "more" && (
          <Sheet title="More" onClose={close}>
            <div className="more-grid">
              {NAV.filter((m) => !m.primary).map((m) => (
                <button key={m.k} className={route.page === m.k ? "on" : ""} onClick={() => go(m.k)}>
                  <span className="mi"><Ic n={m.ic} s={20} /></span>
                  <span><b>{m.label}</b><small>{m.desc}</small></span>
                </button>
              ))}
            </div>
            <div className="menu">
              <button onClick={() => { setRo(!ro); close(); }}><div className="act-i"><Ic n={ro ? "Pencil" : "Eye"} /></div><div><b>{ro ? "Switch to manager view" : "Switch to shareholder view"}</b><small>{ro ? "Log and edit records" : "Read-only, for investors"}</small></div><Ic n="ChevronRight" s={18} /></button>
              <button onClick={() => { close(); pdfNow(); }}><div className="act-i"><Ic n="FileDown" /></div><div><b>Download this month’s report</b><small>A PDF for stakeholders</small></div><Ic n="ChevronRight" s={18} /></button>
            </div>
          </Sheet>
        )}
        {sheet && sheet.kind === "add" && <AddMenu />}
        {sheet && sheet.kind === "activity" && <ActivityForm key={sheet.edit ? sheet.edit.id : "new"} preset={sheet.preset} edit={sheet.edit} />}
        {sheet && sheet.kind === "view" && <ActivityView a={sheet.a} />}
        {sheet && sheet.kind === "harvest" && <HarvestForm key={sheet.edit ? sheet.edit.id : "new"} preset={sheet.preset} edit={sheet.edit} />}
        {sheet && sheet.kind === "delivery" && <DeliveryForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "field" && <FieldForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "capital" && <CapitalForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "budget" && <BudgetEditor />}
        {sheet && sheet.kind === "types" && <TypesEditor />}
        {sheet && sheet.kind === "grades" && <GradesEditor />}

        {toast && (
          <div className="toast" role="status" key={toast.k}>
            <Ic n="CircleCheck" s={18} />
            <span>{toast.msg}</span>
            {toast.undo && <button onClick={undo}>Undo</button>}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
