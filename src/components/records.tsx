import { Ic, relDay, fmtLong } from "../lib/model";
import { useApp } from "../context";
import { Sheet } from "./ui";

/* =====================================================================
   Building blocks shared by several modules: one activity in the farm
   timeline, its read-only view, and the handler that turns an alert's
   suggested action into the right form or page.
   ===================================================================== */

export function ActItem({ a, showField = true }) {
  const { s, fmt, ro, open, typeOf, catColor } = useApp();
  const ty = typeOf(a.type);
  const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
  return (
    <button className="ev" onClick={() => (ro ? open("view", { a }) : open("activity", { edit: a }))}>
      <span className="ei" style={{ "--ac": catColor(a.cat) } as any}><Ic n={ty.ic} s={17} /></span>
      <span className="et">
        <b>{ty.name}{showField ? <span> · {f ? f.name : "Whole farm"}</span> : null}</b>
        {a.note ? <p>{a.note}</p> : null}
        <small>{relDay(a.date)}{a.workers ? ` · ${a.workers} ${a.workers === 1 ? "worker" : "workers"}` : ""}{a.photo ? " · photo" : ""}</small>
      </span>
      {a.cost > 0 ? <span className="ec">{fmt(a.cost)}</span> : <span />}
    </button>
  );
}

export function ActivityView({ a }) {
  const { s, fmt, close, typeOf, catName } = useApp();
  const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
  return (
    <Sheet title={typeOf(a.type).name} onClose={close}>
      <dl className="dl">
        <dt>Date</dt><dd>{fmtLong(a.date)}</dd>
        <dt>Where</dt><dd>{f ? f.name : "Whole farm"}</dd>
        {a.cost > 0 && (<><dt>Cost</dt><dd>{fmt(a.cost)} · {catName(a.cat)}</dd></>)}
        {a.workers > 0 && (<><dt>Workers</dt><dd>{a.workers}</dd></>)}
      </dl>
      {a.note && <p className="note-t">{a.note}</p>}
      {a.photo && <img className="big-photo" src={a.photo} alt="Photo from the farm" />}
    </Sheet>
  );
}

/** run the suggested action attached to an attention() item */
export function useRunAction() {
  const { open, go, ro } = useApp();
  return (a) => {
    if (!a) return;
    if (a.kind === "activity" && !ro) open("activity", { preset: { type: a.type, fieldIds: [a.id] } });
    else if (a.kind === "harvest" && !ro) open("harvest", { preset: { fieldId: a.id } });
    else if (a.kind === "deliveries") go("production/deliveries");
    else if (a.kind === "money") go("financials/budget");
    else go("operations/tasks");
  };
}
