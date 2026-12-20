import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Ic, KEY, seed, derive, num2, typeOfIn, GCOL, CAT_PAL, CAT_OTHER } from "./lib/model";
import { Ctx } from "./context";
import { Logo } from "./components/ui";
import { Search, Bell, Profile } from "./components/TopBar";
import Home, { ActivityView } from "./pages/Home";
import { Fields, FieldDetail } from "./pages/Fields";
import Activity from "./pages/Activity";
import HarvestPage from "./pages/Harvest";
import Money from "./pages/Money";
import Reports from "./pages/Reports";
import { AddMenu, ActivityForm, HarvestForm, DeliveryForm, FieldForm, CapitalForm, Settings, BudgetEditor, TypesEditor, GradesEditor } from "./forms/Forms";

/* =====================================================================
   Yennuba Farms: farm ERP
   Manager view: log work, harvests, deliveries, costs. Everything is editable.
   Shareholder view: same numbers, read only, with downloadable reports.
   ===================================================================== */

const NAV: [string, string, string][] = [
  ["today", "Dashboard", "LayoutDashboard"],
  ["fields", "Fields", "Sprout"],
  ["activity", "Activity", "ClipboardList"],
  ["harvest", "Harvest", "Package"],
  ["money", "Money", "Wallet"],
  ["reports", "Reports", "FileBarChart"],
];
const TITLES = Object.fromEntries(NAV.map(([k, l]) => [k, l]));
const SHORT = { today: "Home", fields: "Fields", activity: "Activity", harvest: "Harvest", money: "Money", reports: "Reports" };

export default function App() {
  const [s, setS] = useState(null);
  const [tab, setTab] = useState(() => (location.hash.slice(1) in TITLES ? location.hash.slice(1) : "today"));
  const [sub, setSub] = useState("harvests");
  const [fieldId, setFieldId] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [ro, setRo] = useState(() => localStorage.getItem(KEY + "-view") === "ro");
  const [toast, setToast] = useState(null);
  const [saveErr, setSaveErr] = useState(false);
  const [loadFail, setLoadFail] = useState(false);
  const [msearch, setMsearch] = useState(false);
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
  useEffect(() => {
    const h = () => { const k = location.hash.slice(1); if (k in TITLES) { setTab(k); setFieldId(null); setSheet(null); } };
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  useEffect(() => { if (location.hash.slice(1) !== tab) history.replaceState(null, "", `#${tab}`); }, [tab]);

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
    return { ha, short: ha ? "ha" : "acres", one: ha ? "ha" : "acre", per: ha ? "hectare" : "acre", label: ha ? "hectares" : "acres", ar: (n) => `${num2(n)} ${ha ? "ha" : n === 1 ? "acre" : "acres"}` };
  }, [s && s.meta.unit]);
  const close = useCallback(() => setSheet(null), []);

  if (!s) return <div className="yf boot"><Logo /><p>Opening your farm records…</p></div>;

  const update = (fn, msg, undoable = false) => {
    setS((cur) => { if (undoable) prev.current = cur; return fn(cur); });
    if (msg) setToast({ msg, undo: undoable, k: Date.now() });
  };
  const toastMsg = (msg) => setToast({ msg, undo: false, k: Date.now() });
  const undo = () => { if (prev.current) setS(prev.current); setToast(null); };
  const open = (kind, props = {}) => setSheet({ kind, ...props });
  const go = (tb) => { setTab(tb); setFieldId(null); setSheet(null); window.scrollTo({ top: 0 }); };
  const openField = (id) => { setFieldId(id); setTab("fields"); window.scrollTo({ top: 0 }); };
  const grades = s.grades.map((g) => ({ ...g, c: GCOL[g.k] }));
  const sell = grades.slice(0, 3);
  const typeOf = (id) => typeOfIn(s, id);
  const catIdx = (id) => s.cats.findIndex((c) => c.id === id);
  const catName = (id) => (s.cats.find((c) => c.id === id) || { name: "Uncategorised" }).name;
  const catColor = (id) => { const i = catIdx(id); return i < 0 || i >= CAT_PAL.length ? CAT_OTHER : CAT_PAL[i]; };

  const ctx = { s, d, fmt, U, ro, update, open, close, go, openField, sub, setSub, grades, sell, typeOf, catName, catColor, toastMsg };

  let page;
  if (tab === "today") page = <Home />;
  else if (tab === "fields") page = fieldId && s.fields.find((f) => f.id === fieldId) ? <FieldDetail f={s.fields.find((f) => f.id === fieldId)} onBack={() => setFieldId(null)} /> : <Fields />;
  else if (tab === "activity") page = <Activity />;
  else if (tab === "harvest") page = <HarvestPage />;
  else if (tab === "reports") page = <Reports />;
  else page = <Money />;

  const pdfNow = async () => {
    try { const [m, r] = await Promise.all([import("./lib/exporters"), import("./lib/reports")]); m.downloadPdf(s, r.buildReport(s, "monthly", 0)); toastMsg("This month’s report downloaded"); } catch (e) { toastMsg("Could not create the PDF"); }
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className="yf">
        <div className="app">
          <aside className="rail">
            <div className="brand"><Logo /><div><b>{s.meta.farm}</b><span>Farm intelligence</span></div></div>
            <nav aria-label="Main">
              <p className="rail-l">Overview</p>
              {NAV.slice(0, 4).map(([k, l, i]) => (
                <button key={k} className={"ni" + (tab === k ? " on" : "")} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined}><Ic n={i} s={19} />{l}</button>
              ))}
              <p className="rail-l">Finance</p>
              {NAV.slice(4).map(([k, l, i]) => (
                <button key={k} className={"ni" + (tab === k ? " on" : "")} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined}><Ic n={i} s={19} />{l}</button>
              ))}
              <p className="rail-l">System</p>
              <button className="ni" onClick={() => open("settings")}><Ic n="Settings" s={19} />Settings</button>
            </nav>
            <div className="rail-card">
              <span className="rc-i"><Ic n="FileBarChart" s={18} /></span>
              <b>Stakeholder report</b>
              <p>This month’s performance as a polished PDF.</p>
              <button className="btn sm light" onClick={pdfNow}><Ic n="Download" s={15} />Download</button>
            </div>
          </aside>

          <div className="main">
            <header className="top">
              <div className="brand m"><Logo size={32} /><b>{tab === "today" ? s.meta.farm : TITLES[tab]}</b></div>
              <div className="top-d"><Search /></div>
              <div className="grow" />
              <button className="icon-btn round m-only" onClick={() => setMsearch(true)} aria-label="Search"><Ic n="Search" s={19} /></button>
              <Bell />
              <Profile ro={ro} setRo={setRo} />
            </header>
            {msearch && <div className="msearch"><Search mobile onDone={() => setMsearch(false)} /><button className="link" onClick={() => setMsearch(false)}>Cancel</button></div>}
            {ro && <div className="banner ro"><Ic n="Eye" s={16} />Shareholder view · everything is visible, nothing can be changed.</div>}
            {loadFail && <div className="banner bad">Saved records could not be read, so changes will not be saved until you reload.</div>}
            {saveErr && !loadFail && <div className="banner warn">Changes are not being saved on this device. They will be lost when you close the page.</div>}
            <main className="page" key={tab + (fieldId || "")}>{page}</main>
          </div>
        </div>

        <nav className="bottom" aria-label="Main">
          {NAV.map(([k, l, i]) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => go(k)} aria-current={tab === k ? "page" : undefined}><span className="pi"><Ic n={i} s={21} /></span><span className="pl">{SHORT[k]}</span></button>
          ))}
        </nav>
        {!ro && <button className="fab" onClick={() => open("add")} aria-label="Add record"><Ic n="Plus" s={24} /><span>Add</span></button>}

        {sheet && sheet.kind === "add" && <AddMenu />}
        {sheet && sheet.kind === "activity" && <ActivityForm key={sheet.edit ? sheet.edit.id : "new"} preset={sheet.preset} edit={sheet.edit} />}
        {sheet && sheet.kind === "view" && <ActivityView a={sheet.a} />}
        {sheet && sheet.kind === "harvest" && <HarvestForm key={sheet.edit ? sheet.edit.id : "new"} preset={sheet.preset} edit={sheet.edit} />}
        {sheet && sheet.kind === "delivery" && <DeliveryForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "field" && <FieldForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "capital" && <CapitalForm key={sheet.edit ? sheet.edit.id : "new"} edit={sheet.edit} />}
        {sheet && sheet.kind === "settings" && <Settings />}
        {sheet && sheet.kind === "budget" && <BudgetEditor />}
        {sheet && sheet.kind === "types" && <TypesEditor />}
        {sheet && sheet.kind === "grades" && <GradesEditor />}

        {toast && (
          <div className="toast" role="status" key={toast.k}>
            <span>{toast.msg}</span>
            {toast.undo && <button onClick={undo}>Undo</button>}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
