import { useState, useEffect } from "react";
import { Ic, uid, today, addDays, fmtDate, tn, sumBy, seed, emptyState, GKEYS, SKEYS, GCOL, CAT_PAL, ICONS, ROLES, CURRENCIES, VARIETIES, HA_PER_ACRE, locOf } from "../lib/model";
import { useApp } from "../context";
import { getTheme, setTheme, ThemePref } from "../lib/theme";
import { Sheet, Fld, PhotoPick, ConfirmButton, PageHead } from "../components/ui";

export function AddMenu() {
  const { open, close } = useApp();
  const items = [
    ["ClipboardList", "Log work", "Spraying, feeding, weeding, scouting, expenses", () => open("activity")],
    ["Package", "Record harvest", "Tonnes by size grade for a field", () => open("harvest")],
    ["Truck", "Record delivery", "A load that went to a buyer", () => open("delivery")],
    ["Sprout", "Add a field", "A new potato field and its planting date", () => open("field")],
    ["Landmark", "Add capital", "Money put in by shareholders", () => open("capital")],
  ];
  return (
    <Sheet title="What do you want to add?" onClose={close}>
      <div className="menu">
        {items.map(([i, t, sub, fn]) => (
          <button key={t} onClick={fn}><div className="act-i"><Ic n={i} /></div><div><b>{t}</b><small>{sub}</small></div><Ic n="ChevronRight" s={18} /></button>
        ))}
      </div>
    </Sheet>
  );
}

export function ActivityForm({ preset = {} as any, edit }) {
  const { s, update, close, open } = useApp();
  const types = s.types;
  const firstCat = s.cats[0] ? s.cats[0].id : "";
  const defCat = (typeId) => { const ty = s.types.find((x) => x.id === typeId); return ty && s.cats.some((c) => c.id === ty.cat) ? ty.cat : firstCat; };
  const [type, setType] = useState(edit ? edit.type : preset.type || "");
  const [date, setDate] = useState(edit ? edit.date : today());
  const [where, setWhere] = useState(edit ? [edit.fieldId || "farm"] : preset.fieldIds || []);
  const [note, setNote] = useState(edit ? edit.note : "");
  const [cost, setCost] = useState(edit && edit.cost ? String(edit.cost) : "");
  const [cat, setCat] = useState(edit ? edit.cat : preset.type ? defCat(preset.type) : "");
  const [touched, setTouched] = useState(!!edit);
  const [workers, setWorkers] = useState(edit && edit.workers ? String(edit.workers) : "");
  const [photo, setPhoto] = useState(edit ? edit.photo : null);
  const t = today();
  const ordered = [...s.fields].sort((a, b) => Number(a.harvested) - Number(b.harvested));
  const liveIds = s.fields.filter((f) => !f.harvested).map((f) => f.id);
  const pickType = (k) => { setType(k); if (!touched) setCat(defCat(k)); };
  const toggle = (id) => setWhere((w) => {
    if (edit) return [id];
    if (id === "farm") return w.includes("farm") ? [] : ["farm"];
    const x = w.filter((i) => i !== "farm");
    return x.includes(id) ? x.filter((i) => i !== id) : [...x, id];
  });
  const ok = type && where.length > 0;
  const ty = s.types.find((x) => x.id === type);
  const shownTypes = edit && !types.some((x) => x.id === edit.type) ? [...types, { id: edit.type, name: "Other work", ic: "ClipboardList", cat: "" }] : types;
  const catValue = s.cats.some((c) => c.id === cat) ? cat : "";

  const save = () => {
    const c = parseFloat(cost) || 0;
    const w = parseInt(workers, 10) || 0;
    const useCat = catValue || defCat(type);
    if (edit) {
      update((st) => ({ ...st, acts: st.acts.map((a) => (a.id === edit.id ? { ...a, type, date, fieldId: where[0] === "farm" ? null : where[0], note: note.trim(), cost: c, cat: useCat, workers: w, photo } : a)) }), "Activity updated");
    } else {
      const ids = where[0] === "farm" ? [null] : where;
      const totArea = sumBy(ids, (id) => (s.fields.find((f) => f.id === id) || { area: 0 }).area);
      const rows = ids.map((id, i) => ({
        id: uid(), date, fieldId: id, type, cat: useCat, note: note.trim(), workers: w, photo: i === 0 ? photo : null,
        cost: ids.length > 1 && totArea ? Math.round((c * s.fields.find((f) => f.id === id).area) / totArea) : c,
      }));
      update((st) => ({ ...st, acts: [...rows, ...st.acts] }), `${ty ? ty.name : "Work"} logged${ids.length > 1 ? ` for ${ids.length} fields` : ""}`);
    }
    close();
  };
  const del = () => { update((st) => ({ ...st, acts: st.acts.filter((a) => a.id !== edit.id) }), "Activity deleted", true); close(); };

  return (
    <Sheet title={edit ? "Edit activity" : "Log work"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Save activity"}</button>{!ok && <p className="hint c">Pick what was done and where.</p>}{edit && <ConfirmButton label="Delete this activity" question="Delete this activity? Its cost comes off your totals. You can undo right after." onConfirm={del} />}</>}>
      <div className="fld"><label>What was done?</label>
        <div className="types">{shownTypes.map((x) => <button key={x.id} className={type === x.id ? "on" : ""} onClick={() => pickType(x.id)}><Ic n={x.ic} /><span>{x.name}</span></button>)}</div>
        <button className="link small" onClick={() => open("types")}>Add or change work types</button>
      </div>
      <div className="fld"><label>Where?</label>
        <div className="chips">
          {!edit && liveIds.length > 1 && <button className="chip alt" onClick={() => setWhere(liveIds)}>All growing fields</button>}
          {ordered.map((f) => <button key={f.id} className={"chip" + (where.includes(f.id) ? " on" : "")} onClick={() => toggle(f.id)}>{f.name}</button>)}
          <button className={"chip" + (where.includes("farm") ? " on" : "")} onClick={() => toggle("farm")}>Whole farm</button>
        </div>
        {!edit && <p className="hint">Pick several fields to log the same job once. Any cost is shared by area.</p>}
      </div>
      <Fld label="Date" id="a-date"><input id="a-date" type="date" value={date} max={t} onChange={(e) => setDate(e.target.value)} /></Fld>
      <Fld label="Details" id="a-note"><textarea id="a-note" rows={3} value={note} placeholder={ty && ty.ph ? ty.ph : "Product, rate, observations"} onChange={(e) => setNote(e.target.value)} /></Fld>
      <div className="two">
        <Fld label="Cost (optional)" id="a-cost"><input id="a-cost" type="number" inputMode="decimal" min="0" step="any" value={cost} placeholder="0" onChange={(e) => setCost(e.target.value)} /></Fld>
        <Fld label="Workers (optional)" id="a-w"><input id="a-w" type="number" inputMode="numeric" min="0" value={workers} placeholder="0" onChange={(e) => setWorkers(e.target.value)} /></Fld>
      </div>
      {parseFloat(cost) > 0 && (
        <Fld label="Cost counts towards" id="a-cat"><select id="a-cat" value={catValue || defCat(type)} onChange={(e) => { setCat(e.target.value); setTouched(true); }}>{s.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Fld>
      )}
      <div className="fld"><label>Photo (optional)</label><PhotoPick photo={photo} setPhoto={setPhoto} /></div>
    </Sheet>
  );
}

export function HarvestForm({ preset = {} as any, edit }) {
  const { s, U, grades, update, close } = useApp();
  const t = today();
  const firstLive = (s.fields.find((f) => !f.harvested) || s.fields[0] || {}).id || "";
  const [fid, setFid] = useState(edit ? edit.fieldId : preset.fieldId || firstLive);
  const [date, setDate] = useState(edit ? edit.date : t);
  const [g, setG] = useState(edit ? Object.fromEntries(GKEYS.map((k) => [k, String(edit.grades[k] || "")])) : { large: "", medium: "", small: "", reject: "" });
  const [note, setNote] = useState(edit ? edit.note : "");
  const [fin, setFin] = useState(true);
  const f = s.fields.find((x) => x.id === fid);
  const nums = Object.fromEntries(GKEYS.map((k) => [k, parseFloat(g[k]) || 0]));
  const gross = sumBy(GKEYS, (k) => nums[k]);
  const mk = sumBy(SKEYS, (k) => nums[k]);
  const ok = fid && gross > 0;
  const save = () => {
    const rec = { id: edit ? edit.id : uid(), date, fieldId: fid, grades: nums, note: note.trim() };
    update((st) => ({
      ...st,
      harvests: edit ? st.harvests.map((h) => (h.id === edit.id ? rec : h)) : [rec, ...st.harvests],
      fields: !edit && fin ? st.fields.map((x) => (x.id === fid ? { ...x, harvested: true } : x)) : st.fields,
    }), edit ? "Harvest updated" : `Harvest recorded: ${tn(gross)}`);
    close();
  };
  const del = () => { update((st) => ({ ...st, harvests: st.harvests.filter((h) => h.id !== edit.id) }), "Harvest deleted", true); close(); };
  if (s.fields.length === 0) return <Sheet title="Record harvest" onClose={close}><p className="mut">Add a field first, then record its harvest.</p></Sheet>;
  return (
    <Sheet title={edit ? "Edit harvest" : "Record harvest"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Save harvest"}</button>{edit && <ConfirmButton label="Delete this harvest" question="Delete this harvest record? Yield and stock figures will change. You can undo right after." onConfirm={del} />}</>}>
      <Fld label="Field" id="h-f"><select id="h-f" value={fid} onChange={(e) => setFid(e.target.value)}>{s.fields.map((x) => <option key={x.id} value={x.id}>{x.name}, {U.ar(x.area)}</option>)}</select></Fld>
      <Fld label="Date" id="h-d"><input id="h-d" type="date" value={date} max={t} onChange={(e) => setDate(e.target.value)} /></Fld>
      <div className="fld"><label>Tonnes by size grade</label>
        <div className="gin">
          {grades.map((x) => (
            <div className="gr" key={x.k}>
              <i style={{ background: x.c }} />
              <div><b>{x.name}</b><small>{x.sub}</small></div>
              <input aria-label={`${x.name} tonnes`} type="number" inputMode="decimal" min="0" step="any" placeholder="0" value={g[x.k]} onChange={(e) => setG({ ...g, [x.k]: e.target.value })} />
              <span>t</span>
            </div>
          ))}
        </div>
      </div>
      <div className="live">
        <div><small>Total dug</small><b className="num">{tn(gross)}</b></div>
        <div><small>Yield</small><b className="num">{f && gross ? `${tn(gross / f.area)}/${U.one}` : "None"}</b></div>
        <div><small>Sellable</small><b className="num">{gross ? `${Math.round((mk / gross) * 100)}%` : "None"}</b></div>
      </div>
      <Fld label="Notes (optional)" id="h-n"><textarea id="h-n" rows={2} value={note} placeholder="Quality, weather, anything worth remembering" onChange={(e) => setNote(e.target.value)} /></Fld>
      {!edit && <label className="check"><input type="checkbox" checked={fin} onChange={(e) => setFin(e.target.checked)} />This finishes the harvest of this field</label>}
    </Sheet>
  );
}

export function DeliveryForm({ edit }) {
  const { s, fmt, sell, update, close } = useApp();
  const t = today();
  const [date, setDate] = useState(edit ? edit.date : t);
  const [buyer, setBuyer] = useState(edit ? edit.buyer : "");
  const [fid, setFid] = useState(edit ? edit.fieldId || "" : "");
  const init = { large: { t: "", p: "" }, medium: { t: "", p: "" }, small: { t: "", p: "" } };
  if (edit) edit.lines.forEach((l) => { init[l.g] = { t: String(l.t), p: String(l.price) }; });
  const [lines, setLines] = useState(init);
  const [rej, setRej] = useState(edit && edit.rejected ? String(edit.rejected) : "");
  const [terms, setTerms] = useState(String(edit ? edit.terms : s.meta.terms));
  const [paidNow, setPaidNow] = useState(!!(edit && edit.paid));
  const [paidDate, setPaidDate] = useState(edit && edit.paid ? edit.paid : t);
  const [note, setNote] = useState(edit ? edit.note : "");
  const buyers = [...new Set(s.deliveries.map((x) => x.buyer))];

  const lastPrice = (gk) => {
    const hit = [...s.deliveries].sort((a, b) => b.date.localeCompare(a.date)).find((x) => x.buyer.toLowerCase() === buyer.trim().toLowerCase() && x.lines.some((l) => l.g === gk));
    return hit ? hit.lines.find((l) => l.g === gk).price : null;
  };
  useEffect(() => {
    if (!buyer.trim()) return;
    setLines((cur) => {
      const n = { ...cur };
      SKEYS.forEach((k) => { if (!cur[k].p) { const p = lastPrice(k); if (p) n[k] = { ...cur[k], p: String(p) }; } });
      return n;
    });
  }, [buyer]);

  const total = sumBy(SKEYS, (k) => (parseFloat(lines[k].t) || 0) * (parseFloat(lines[k].p) || 0));
  const tons = sumBy(SKEYS, (k) => parseFloat(lines[k].t) || 0);
  const priced = SKEYS.every((k) => !(parseFloat(lines[k].t) > 0) || parseFloat(lines[k].p) > 0);
  const ok = buyer.trim() && tons > 0 && priced;
  const setL = (k, part, v) => setLines({ ...lines, [k]: { ...lines[k], [part]: v } });

  const save = () => {
    const rec = {
      id: edit ? edit.id : uid(), date, buyer: buyer.trim(), fieldId: fid || null,
      lines: SKEYS.filter((k) => parseFloat(lines[k].t) > 0).map((k) => ({ g: k, t: parseFloat(lines[k].t), price: parseFloat(lines[k].p) })),
      rejected: parseFloat(rej) || 0, terms: parseInt(terms, 10) || 0, paid: paidNow ? paidDate : null, note: note.trim(),
    };
    update((st) => ({ ...st, deliveries: edit ? st.deliveries.map((x) => (x.id === edit.id ? rec : x)) : [rec, ...st.deliveries] }), edit ? "Delivery updated" : `Delivery to ${rec.buyer} recorded`);
    close();
  };
  const del = () => { update((st) => ({ ...st, deliveries: st.deliveries.filter((x) => x.id !== edit.id) }), "Delivery deleted", true); close(); };

  return (
    <Sheet title={edit ? "Edit delivery" : "Record delivery"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Save delivery"}</button>{!ok && <p className="hint c">Add a buyer, and a price for each size you entered.</p>}{edit && <ConfirmButton label="Delete this delivery" question="Delete this delivery? Its sale and any payment come off your totals. You can undo right after." onConfirm={del} />}</>}>
      <Fld label="Buyer" id="d-b">
        <input id="d-b" list="buyers" value={buyer} placeholder="Who bought it?" onChange={(e) => setBuyer(e.target.value)} />
        <datalist id="buyers">{buyers.map((b) => <option key={b} value={b} />)}</datalist>
      </Fld>
      <div className="two">
        <Fld label="Delivery date" id="d-d"><input id="d-d" type="date" value={date} max={t} onChange={(e) => setDate(e.target.value)} /></Fld>
        <Fld label="Payment terms (days)" id="d-t"><input id="d-t" type="number" inputMode="numeric" min="0" value={terms} onChange={(e) => setTerms(e.target.value)} /></Fld>
      </div>
      <div className="fld"><label>Accepted by the buyer</label>
        <div className="gin">
          {sell.map((x) => (
            <div className="gr two-in" key={x.k}>
              <i style={{ background: x.c }} />
              <div><b>{x.name}</b><small>{x.sub}</small></div>
              <input aria-label={`${x.name} tonnes`} type="number" inputMode="decimal" min="0" step="any" placeholder="0 t" value={lines[x.k].t} onChange={(e) => setL(x.k, "t", e.target.value)} />
              <input aria-label={`${x.name} price per tonne`} type="number" inputMode="decimal" min="0" step="any" placeholder="price/t" value={lines[x.k].p} onChange={(e) => setL(x.k, "p", e.target.value)} />
            </div>
          ))}
        </div>
      </div>
      <div className="live">
        <div><small>Tonnes</small><b className="num">{tn(tons)}</b></div>
        <div><small>Invoice total</small><b className="num">{fmt(total)}</b></div>
        <div><small>Payment due</small><b className="num">{fmtDate(addDays(date, parseInt(terms, 10) || 0))}</b></div>
      </div>
      <Fld label="Rejected at the gate, tonnes (optional)" id="d-r" hint="Tonnes the buyer refused. They are not paid for."><input id="d-r" type="number" inputMode="decimal" min="0" step="any" value={rej} placeholder="0" onChange={(e) => setRej(e.target.value)} /></Fld>
      <Fld label="Which field did it come from? (optional)" id="d-f"><select id="d-f" value={fid} onChange={(e) => setFid(e.target.value)}><option value="">Mixed or not sure</option>{s.fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Fld>
      <Fld label="Notes (optional)" id="d-n"><textarea id="d-n" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Fld>
      <label className="check"><input type="checkbox" checked={paidNow} onChange={(e) => setPaidNow(e.target.checked)} />The buyer has already paid</label>
      {paidNow && <Fld label="Date paid" id="d-pd"><input id="d-pd" type="date" value={paidDate} max={t} onChange={(e) => setPaidDate(e.target.value)} /></Fld>}
    </Sheet>
  );
}

export function FieldForm({ edit }) {
  const { s, U, update, close } = useApp();
  const [name, setName] = useState(edit ? edit.name : "");
  const [area, setArea] = useState(edit ? String(edit.area) : "");
  const [variety, setVariety] = useState(edit ? edit.variety : "");
  const [cyc, setCyc] = useState(String(edit ? edit.cycle : 100));
  const [planted, setPlanted] = useState(edit ? edit.planted || "" : today());
  const [lot, setLot] = useState(edit ? edit.lot : "");
  const [seedCost, setSeedCost] = useState("");
  const [done, setDone] = useState(edit ? !!edit.harvested : false);
  const ok = name.trim() && parseFloat(area) > 0 && parseInt(cyc, 10) >= 40 && planted;
  const plantType = s.types.find((x) => x.id === "t_plant") || s.types.find((x) => x.name.toLowerCase().includes("plant"));
  const save = () => {
    const rec = { id: edit ? edit.id : uid(), name: name.trim(), area: parseFloat(area), variety: variety.trim(), cycle: parseInt(cyc, 10), planted, lot: lot.trim(), harvested: done };
    const sc = parseFloat(seedCost) || 0;
    update((st) => ({
      ...st,
      fields: edit ? st.fields.map((f) => (f.id === edit.id ? rec : f)) : [...st.fields, rec],
      acts: !edit && sc > 0 ? [{ id: uid(), date: planted, fieldId: rec.id, type: plantType ? plantType.id : "", cat: plantType ? plantType.cat : (st.cats[0] || {}).id, cost: sc, workers: 0, note: lot.trim() ? `Seed lot ${lot.trim()}` : "", photo: null }, ...st.acts] : st.acts,
    }), edit ? "Field updated" : `${rec.name} added`);
    close();
  };
  const del = () => {
    update((st) => ({
      ...st,
      fields: st.fields.filter((f) => f.id !== edit.id),
      acts: st.acts.filter((a) => a.fieldId !== edit.id),
      harvests: st.harvests.filter((h) => h.fieldId !== edit.id),
      deliveries: st.deliveries.map((x) => (x.fieldId === edit.id ? { ...x, fieldId: null } : x)),
    }), `${edit.name} deleted with its records`, true);
    close();
  };
  return (
    <Sheet title={edit ? "Edit field" : "New field"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Add field"}</button>{edit && <ConfirmButton label="Delete field and its records" question={`Delete ${edit.name} with all its work and harvest records? Deliveries are kept but unlinked. You can undo right after.`} confirmLabel="Delete field" onConfirm={del} />}</>}>
      <Fld label="Field name" id="f-n"><input id="f-n" value={name} placeholder="e.g. North 1" onChange={(e) => setName(e.target.value)} /></Fld>
      <div className="two">
        <Fld label={`Size (${U.label})`} id="f-h"><input id="f-h" type="number" inputMode="decimal" min="0" step="any" value={area} onChange={(e) => setArea(e.target.value)} /></Fld>
        <Fld label="Planting date" id="f-p"><input id="f-p" type="date" value={planted} onChange={(e) => setPlanted(e.target.value)} /></Fld>
      </div>
      <Fld label="Variety" id="f-v"><input id="f-v" list="vars" value={variety} placeholder="e.g. Markies" onChange={(e) => setVariety(e.target.value)} /><datalist id="vars">{VARIETIES.map((v) => <option key={v} value={v} />)}</datalist></Fld>
      <Fld label="Days to maturity" id="f-c" hint="Most varieties take 90 to 120 days. Check with your seed supplier. This sets the growth stages and harvest date."><input id="f-c" type="number" inputMode="numeric" min="40" value={cyc} onChange={(e) => setCyc(e.target.value)} /></Fld>
      <Fld label="Seed lot (optional)" id="f-l"><input id="f-l" value={lot} placeholder="Batch number from the seed bag" onChange={(e) => setLot(e.target.value)} /></Fld>
      {!edit && <Fld label="Seed and planting cost (optional)" id="f-s" hint="Saved as a planting activity so it counts in your costs."><input id="f-s" type="number" inputMode="decimal" min="0" step="any" value={seedCost} onChange={(e) => setSeedCost(e.target.value)} /></Fld>}
      {edit && <label className="check"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />This field has been fully harvested</label>}
    </Sheet>
  );
}

export function CapitalForm({ edit }) {
  const { update, close } = useApp();
  const [date, setDate] = useState(edit ? edit.date : today());
  const [amount, setAmount] = useState(edit ? String(edit.amount) : "");
  const [note, setNote] = useState(edit ? edit.note : "");
  const ok = parseFloat(amount) > 0;
  const save = () => {
    const rec = { id: edit ? edit.id : uid(), date, amount: parseFloat(amount), note: note.trim() };
    update((st) => ({ ...st, capital: edit ? st.capital.map((c) => (c.id === edit.id ? rec : c)) : [rec, ...st.capital] }), edit ? "Capital updated" : "Capital added");
    close();
  };
  const del = () => { update((st) => ({ ...st, capital: st.capital.filter((c) => c.id !== edit.id) }), "Capital entry deleted", true); close(); };
  return (
    <Sheet title={edit ? "Edit capital" : "Add capital"} onClose={close}
      footer={<><button className="btn wide" disabled={!ok} onClick={save}>{edit ? "Save changes" : "Add capital"}</button>{edit && <ConfirmButton label="Delete this entry" question="Delete this capital entry? The cash position will change. You can undo right after." onConfirm={del} />}</>}>
      <Fld label="Amount" id="c-a"><input id="c-a" type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} /></Fld>
      <Fld label="Date" id="c-d"><input id="c-d" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></Fld>
      <Fld label="Note (optional)" id="c-n"><input id="c-n" value={note} placeholder="Who put it in, or which round" onChange={(e) => setNote(e.target.value)} /></Fld>
    </Sheet>
  );
}

/* =====================================================================
   EDITORS: budget categories, work types, size grades, settings
   ===================================================================== */
export function RemoveRow({ usedCount, options, onCancel, onConfirm, what }) {
  const [to, setTo] = useState(options[0] ? options[0].id : "");
  return (
    <div className="rm">
      <p><b>{usedCount} {usedCount === 1 ? "entry uses" : "entries use"} this {what}.</b> Move {usedCount === 1 ? "it" : "them"} to:</p>
      <select aria-label="Move entries to" value={to} onChange={(e) => setTo(e.target.value)}>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
      <div className="two"><button className="btn ghost sm" onClick={onCancel}>Keep it</button><button className="btn danger sm" onClick={() => onConfirm(to)}>Remove</button></div>
    </div>
  );
}

export function BudgetEditor() {
  const { s, d, fmt, update, close, catColor } = useApp();
  const [rows, setRows] = useState(s.cats.map((c) => ({ ...c, budget: String(c.budget || "") })));
  const [moves, setMoves] = useState({});
  const [asking, setAsking] = useState(null);
  const used = (id) => s.acts.filter((a) => a.cat === id).length;
  const set = (id, k, v) => setRows(rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)));
  const remove = (id, to) => { setRows(rows.filter((r) => r.id !== id)); if (to) setMoves({ ...moves, [id]: to }); setAsking(null); };
  const ask = (r) => { if (rows.length <= 1) return; if (used(r.id) === 0 || !s.acts.some((a) => a.cat === r.id)) remove(r.id); else setAsking(r.id); };
  const move = (id, dir) => { const i = rows.findIndex((r) => r.id === id), j = i + dir; if (j < 0 || j >= rows.length) return; const n = [...rows]; [n[i], n[j]] = [n[j], n[i]]; setRows(n); };
  const ok = rows.length > 0 && rows.every((r) => r.name.trim());
  const total = sumBy(rows, (r) => parseFloat(r.budget));
  const save = () => {
    const keep = rows.map((r) => ({ id: r.id, name: r.name.trim(), budget: parseFloat(r.budget) || 0 }));
    update((st) => ({
      ...st, cats: keep,
      acts: st.acts.map((a) => (moves[a.cat] && !keep.some((c) => c.id === a.cat) ? { ...a, cat: moves[a.cat] } : a)),
      types: st.types.map((t) => (keep.some((c) => c.id === t.cat) ? t : { ...t, cat: moves[t.cat] || keep[0].id })),
    }), "Budget saved");
    close();
  };
  return (
    <Sheet title="Budget and cost categories" onClose={close} footer={<button className="btn wide" disabled={!ok} onClick={save}>Save budget</button>}>
      <p className="mut sm">Rename, add or remove categories, and set what you plan to spend on each. Total planned: <b>{fmt(total)}</b></p>
      <div className="erows">
        {rows.map((r, i) => (
          <div key={r.id}>
            <div className="erow">
              <i className="dot lg" style={{ background: CAT_PAL[i % CAT_PAL.length] }} />
              <input aria-label="Category name" value={r.name} placeholder="Category name" onChange={(e) => set(r.id, "name", e.target.value)} />
              <input aria-label={`${r.name} budget`} className="amt" type="number" inputMode="decimal" min="0" step="any" value={r.budget} placeholder="0" onChange={(e) => set(r.id, "budget", e.target.value)} />
              <div className="ud"><button aria-label="Move up" onClick={() => move(r.id, -1)} disabled={i === 0}><Ic n="ChevronUp" s={16} /></button><button aria-label="Move down" onClick={() => move(r.id, 1)} disabled={i === rows.length - 1}><Ic n="ChevronDown" s={16} /></button></div>
              <button className="icon-btn danger-i" aria-label={`Remove ${r.name}`} onClick={() => ask(r)} disabled={rows.length <= 1}><Ic n="Trash2" s={18} /></button>
            </div>
            {asking === r.id && <RemoveRow what="category" usedCount={used(r.id)} options={rows.filter((x) => x.id !== r.id).map((x) => ({ id: x.id, name: x.name || "Unnamed" }))} onCancel={() => setAsking(null)} onConfirm={(to) => remove(r.id, to)} />}
          </div>
        ))}
      </div>
      <button className="btn ghost wide addrow" onClick={() => setRows([...rows, { id: uid(), name: "", budget: "" }])}><Ic n="Plus" s={18} />Add a category</button>
      <p className="hint">Removing a category moves its past spending to another one, so your totals never change. Changes apply when you save.</p>
    </Sheet>
  );
}

export function TypesEditor() {
  const { s, update, close } = useApp();
  const [rows, setRows] = useState(s.types.map((t) => ({ ...t })));
  const [openId, setOpenId] = useState(null);
  const [moves, setMoves] = useState({});
  const [asking, setAsking] = useState(null);
  const used = (id) => s.acts.filter((a) => a.type === id).length;
  const set = (id, k, v) => setRows(rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)));
  const remove = (id, to) => { setRows(rows.filter((r) => r.id !== id)); if (to) setMoves({ ...moves, [id]: to }); setAsking(null); setOpenId(null); };
  const ask = (r) => { if (rows.length <= 1) return; if (!s.acts.some((a) => a.type === r.id)) remove(r.id); else setAsking(r.id); };
  const addRow = () => { const id = uid(); setRows([...rows, { id, name: "", ic: "Tag", cat: s.cats[0] ? s.cats[0].id : "", role: "", ph: "" }]); setOpenId(id); };
  const ok = rows.every((r) => r.name.trim());
  const save = () => {
    const keep = rows.map((r) => ({ ...r, name: r.name.trim() }));
    update((st) => ({ ...st, types: keep, acts: st.acts.map((a) => (moves[a.type] && !keep.some((t) => t.id === a.type) ? { ...a, type: moves[a.type] } : a)) }), "Work types saved");
    close();
  };
  return (
    <Sheet title="Work types" onClose={close} footer={<button className="btn wide" disabled={!ok} onClick={save}>Save work types</button>}>
      <p className="mut sm">These are the jobs you can log. Tap one to change its name, icon, default cost category or reminder behaviour.</p>
      <div className="erows">
        {rows.map((r) => (
          <div className="tcard" key={r.id}>
            <button className="trow" onClick={() => setOpenId(openId === r.id ? null : r.id)} aria-expanded={openId === r.id}>
              <div className="act-i"><Ic n={r.ic} /></div>
              <b>{r.name || "New work type"}</b>
              {r.role && <span className="pill">{ROLES.find((x) => x[0] === r.role)[1].split(" (")[0]}</span>}
              <Ic n={openId === r.id ? "ChevronUp" : "ChevronDown"} s={18} className="chev" />
            </button>
            {openId === r.id && (
              <div className="tedit">
                <Fld label="Name" id={`tn-${r.id}`}><input id={`tn-${r.id}`} value={r.name} placeholder="e.g. Seed treatment" onChange={(e) => set(r.id, "name", e.target.value)} /></Fld>
                <div className="fld"><label>Icon</label><div className="icons">{ICONS.map((ic) => <button key={ic} aria-label={ic} className={r.ic === ic ? "on" : ""} onClick={() => set(r.id, "ic", ic)}><Ic n={ic} /></button>)}</div></div>
                <Fld label="Cost usually counts towards" id={`tc-${r.id}`}><select id={`tc-${r.id}`} value={r.cat} onChange={(e) => set(r.id, "cat", e.target.value)}>{s.cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Fld>
                <Fld label="Counts as" id={`tr-${r.id}`} hint="Used for reminders. Only one type per role is used for the 'Log' shortcut."><select id={`tr-${r.id}`} value={r.role} onChange={(e) => set(r.id, "role", e.target.value)}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Fld>
                {asking === r.id ? (
                  <RemoveRow what="work type" usedCount={used(r.id)} options={rows.filter((x) => x.id !== r.id).map((x) => ({ id: x.id, name: x.name || "Unnamed" }))} onCancel={() => setAsking(null)} onConfirm={(to) => remove(r.id, to)} />
                ) : (
                  <button className="btn danger sm" onClick={() => ask(r)} disabled={rows.length <= 1}><Ic n="Trash2" s={16} />Remove this work type</button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <button className="btn ghost wide addrow" onClick={addRow}><Ic n="Plus" s={18} />Add a work type</button>
    </Sheet>
  );
}

export function GradesEditor() {
  const { s, update, close } = useApp();
  const [rows, setRows] = useState(s.grades.map((g) => ({ ...g })));
  const set = (k, f, v) => setRows(rows.map((r) => (r.k === k ? { ...r, [f]: v } : r)));
  const ok = rows.every((r) => r.name.trim());
  return (
    <Sheet title="Size grades" onClose={close} footer={<button className="btn wide" disabled={!ok} onClick={() => { update((st) => ({ ...st, grades: rows.map((r) => ({ ...r, name: r.name.trim(), sub: r.sub.trim() })) }), "Size grades saved"); close(); }}>Save size grades</button>}>
      <p className="mut sm">Rename the grades to match what your buyers use. The first three are sold. The last one is the reject pile.</p>
      <div className="erows">
        {rows.map((r) => (
          <div className="grow2" key={r.k}>
            <i style={{ background: GCOL[r.k] }} />
            <div><input aria-label="Grade name" value={r.name} onChange={(e) => set(r.k, "name", e.target.value)} /><input aria-label="Grade description" className="sm-in" value={r.sub} placeholder="Size or quality rule" onChange={(e) => set(r.k, "sub", e.target.value)} /></div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

export function Settings({ page = false }) {
  const { s, update, close, open, go } = useApp();
  const [m, setM] = useState({ ...s.meta, loc: locOf(s.meta), owner: s.meta.owner || "" });
  const done = () => (page ? go("overview") : close());
  const apply = (msg?) => {
    const toHa = m.unit === "ha" && s.meta.unit !== "ha", toAc = m.unit !== "ha" && s.meta.unit === "ha";
    const factor = toHa ? HA_PER_ACRE : toAc ? 1 / HA_PER_ACRE : 1;
    update((st) => ({
      ...st,
      meta: { ...st.meta, ...m, terms: parseInt(m.terms, 10) || 0, sprayDays: parseInt(m.sprayDays, 10) || 10, yieldTarget: parseFloat(m.yieldTarget) || 0, fallbackPrice: parseFloat(m.fallbackPrice) || 0, farm: (m.farm || "").trim() || "My farm", owner: (m.owner || "").trim() },
      fields: factor === 1 ? st.fields : st.fields.map((f) => ({ ...f, area: Math.round(f.area * factor * 100) / 100 })),
    }), msg);
  };
  const keys = ["farm", "owner", "cur", "unit", "terms", "sprayDays", "yieldTarget", "fallbackPrice"];
  const dirty = keys.some((k) => String(m[k] ?? "") !== String(s.meta[k] ?? "")) || JSON.stringify(m.loc) !== JSON.stringify(locOf(s.meta));
  const changeUnit = (u) => {
    if (u === m.unit) return;
    const f = u === "ha" ? HA_PER_ACRE : 1 / HA_PER_ACRE;
    setM({ ...m, unit: u, yieldTarget: String(Math.round(((parseFloat(m.yieldTarget) || 0) / f) * 10) / 10) });
  };
  const nav = (kind) => { if (dirty) apply(); open(kind); };
  const backup = () => {
    const blob = new Blob([JSON.stringify(s, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(s.meta.farm || "farm").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-backup-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const restore = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    file.text().then((txt) => {
      try {
        const data = JSON.parse(txt);
        if (!data || !Array.isArray(data.fields) || !Array.isArray(data.acts) || !data.meta) throw new Error("bad");
        update(() => data, "Backup restored", true);
        done();
      } catch (err) { alert("That file is not a valid farm backup."); }
    });
  };
  const sections: [string, string, any][] = [
    ["Appearance", "Light, dark, or follow this device. Saved on this device only.", <ThemePicker key="t" />],
    ["Farm profile", "Shown in the sidebar, greeting and on every report.", <div key="p">
      <div className="two">
        <Fld label="Farm name" id="s-f"><input id="s-f" value={m.farm} onChange={(e) => setM({ ...m, farm: e.target.value })} /></Fld>
        <Fld label="Your name (optional)" id="s-o"><input id="s-o" value={m.owner} placeholder="Shown in the greeting" onChange={(e) => setM({ ...m, owner: e.target.value })} /></Fld>
      </div>
      <LocationPicker loc={m.loc} onChange={(loc) => setM({ ...m, loc })} />
    </div>],
    ["Units and money", "How amounts and land are shown everywhere.", <div key="u">
      <div className="two">
        <Fld label="Currency" id="s-c"><select id="s-c" value={m.cur} onChange={(e) => setM({ ...m, cur: e.target.value })}>{CURRENCIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Fld>
        <Fld label="Land measurement" id="s-u"><select id="s-u" value={m.unit} onChange={(e) => changeUnit(e.target.value)}><option value="acre">Acres</option><option value="ha">Hectares</option></select></Fld>
      </div>
      {m.unit !== s.meta.unit && <p className="hint" style={{ marginTop: -8, marginBottom: 14 }}>Saving will convert all your field sizes to {m.unit === "ha" ? "hectares" : "acres"}.</p>}
      <div className="two">
        <Fld label="Default payment terms (days)" id="s-t"><input id="s-t" type="number" inputMode="numeric" min="0" value={m.terms} onChange={(e) => setM({ ...m, terms: e.target.value })} /></Fld>
        <Fld label="Fallback price per tonne" id="s-p"><input id="s-p" type="number" inputMode="decimal" min="0" step="any" value={m.fallbackPrice} onChange={(e) => setM({ ...m, fallbackPrice: e.target.value })} /></Fld>
      </div>
    </div>],
    ["Agronomy", "Drive the yield target, spray reminders and outlook.", <div key="a" className="two">
      <Fld label={`Yield target (t per ${m.unit === "ha" ? "ha" : "acre"})`} id="s-y"><input id="s-y" type="number" inputMode="decimal" min="0" step="any" value={m.yieldTarget} onChange={(e) => setM({ ...m, yieldTarget: e.target.value })} /></Fld>
      <Fld label="Blight spray every (days)" id="s-s"><input id="s-s" type="number" inputMode="numeric" min="3" value={m.sprayDays} onChange={(e) => setM({ ...m, sprayDays: e.target.value })} /></Fld>
    </div>],
    ["Records setup", "Categories, work types and size grades used across the app.", <div key="r" className="menu">
      <button onClick={() => nav("budget")}><div className="act-i"><Ic n="Wallet" /></div><div><b>Budget and cost categories</b><small>Add, rename or remove categories</small></div><Ic n="ChevronRight" s={18} /></button>
      <button onClick={() => nav("types")}><div className="act-i"><Ic n="ClipboardList" /></div><div><b>Work types</b><small>The jobs you log, and their icons</small></div><Ic n="ChevronRight" s={18} /></button>
      <button onClick={() => nav("grades")}><div className="act-i"><Ic n="Scale" /></div><div><b>Size grades</b><small>Match the names your buyers use</small></div><Ic n="ChevronRight" s={18} /></button>
    </div>],
    ["Data", "Records are stored on this device only. Download a backup regularly, or to move to another phone or computer.", <div key="d">
      <div className="two" style={{ marginBottom: 12 }}>
        <button className="btn secondary" onClick={backup}><Ic n="Download" s={16} />Download backup</button>
        <label className="btn secondary"><Ic n="Upload" s={16} />Restore backup<input type="file" accept="application/json,.json" hidden onChange={restore} /></label>
      </div>
      <div className="two">
        <button className="btn secondary" onClick={() => { update(() => seed(), "Demo data loaded", true); done(); }}>Load demo data</button>
        <ConfirmButton className="btn danger" label="Clear all records" question="Clear every field, activity, harvest, delivery and capital entry? Categories, work types and settings are kept. You can undo right after." confirmLabel="Clear records" onConfirm={() => { update((st) => emptyState(st), "All records cleared", true); done(); }} />
      </div>
    </div>],
  ];
  if (page) {
    return (
      <>
        <PageHead eyebrow="System" title="Settings" sub="Farm profile, appearance, units and data" />
        <div className="panel">
          {sections.map(([t, sub, body]) => (
            <section className="set-sec" key={t}>
              <header><h3>{t}</h3><p>{sub}</p></header>
              <div className="body">{body}</div>
            </section>
          ))}
        </div>
        {dirty && <div className="savebar" role="status"><span>You have unsaved changes</span><span style={{ display: "flex", gap: 8 }}><button className="btn tertiary sm" onClick={() => setM({ ...s.meta, loc: locOf(s.meta), owner: s.meta.owner || "" })}>Discard</button><button className="btn sm" onClick={() => apply("Settings saved")}>Save changes</button></span></div>}
      </>
    );
  }
  return (
    <Sheet title="Settings" onClose={close} footer={<button className="btn wide" onClick={() => { apply("Settings saved"); close(); }}>Save settings</button>}>
      {sections.map(([t, , body]) => <div className="fld" key={t}><label>{t}</label>{body}</div>)}
    </Sheet>
  );
}

/* farm location for live weather (Open-Meteo geocoding, no key needed) */
function LocationPicker({ loc, onChange }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState([]);
  const [st, setSt] = useState("");
  useEffect(() => {
    const n = q.trim();
    if (n.length < 2) { setRes([]); return; }
    const id = setTimeout(() => {
      setSt("loading");
      fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(n)}&count=6&language=en&format=json`)
        .then((r) => r.json())
        .then((j) => { setRes(j.results || []); setSt(""); })
        .catch(() => setSt("error"));
    }, 350);
    return () => clearTimeout(id);
  }, [q]);
  return (
    <div className="fld"><label htmlFor="s-loc">Farm location (for live weather)</label>
      {loc && <div className="loc-now"><Ic n="MapPin" s={16} /><span>{loc.name}</span><button className="link" onClick={() => onChange(null)}>Turn off</button></div>}
      <div className="search"><Ic n="Search" s={18} /><input id="s-loc" type="search" value={q} placeholder={loc ? "Search to change town or district" : "Search for your town or district"} onChange={(e) => setQ(e.target.value)} /></div>
      {st === "error" && <p className="hint">Can’t reach the location service right now.</p>}
      {res.length > 0 && (
        <div className="loc-res">
          {res.map((r) => {
            const name = [r.name, r.admin1, r.country].filter(Boolean).join(", ");
            return <button key={r.id} onClick={() => { onChange({ name: `${r.name}, ${r.country}`, lat: r.latitude, lon: r.longitude }); setQ(""); setRes([]); }}><Ic n="MapPin" s={15} />{name}</button>;
          })}
        </div>
      )}
    </div>
  );
}

/* light / dark / follow the device; applies at once and is remembered on this device */
export function ThemePicker() {
  const [t, setT] = useState<ThemePref>(getTheme());
  const pick = (v: ThemePref) => {
    const root = document.documentElement;
    root.classList.add("theme-anim");
    setTheme(v);
    setT(v);
    setTimeout(() => root.classList.remove("theme-anim"), 450);
  };
  const opts: [ThemePref, string, string, string[]][] = [["light", "Light", "Sun", ["l", "l"]], ["dark", "Dark", "Moon", ["d", "d"]], ["system", "Automatic", "Monitor", ["l", "d"]]];
  return (
    <div>
      <div className="theme-pick" role="radiogroup" aria-label="Appearance">
        {opts.map(([v, l, ic, sw]) => (
          <button key={v} role="radio" aria-checked={t === v} className={t === v ? "on" : ""} onClick={() => pick(v)}>
            <span className="sw">{sw.map((c, i) => <i key={i} className={c} />)}</span>
            <span><Ic n={ic} s={14} />{l}</span>
          </button>
        ))}
      </div>
      <p className="hint">Automatic follows your phone or computer’s setting.</p>
    </div>
  );
}
