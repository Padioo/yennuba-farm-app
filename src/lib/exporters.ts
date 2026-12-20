import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { fmtDate, sumBy, dVal, dTons, GKEYS, typeOfIn } from "./model";
import { niceMax, compact } from "./format";
import { Report, highlights, pctChange, PERIODS } from "./reports";

/* The standard PDF fonts only cover Latin-1, so map symbols they lack. */
const PDF_CUR: Record<string, string> = { "₦": "NGN ", "GH₵ ": "GHS " };
const pdfFmt = (cur: string) => (n: number) => `${n < 0 ? "-" : ""}${PDF_CUR[cur] ?? cur}${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
const t1 = (n: number) => `${(Math.round(n * 10) / 10).toLocaleString("en-US")} t`;
const clean = (x: string) => (x || "").replace(/[–—]/g, "-").replace(/[^\x00-\xFF]/g, "");

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
export const reportFileName = (s: any, r: Report, ext: string) => `${slug(s.meta.farm)}-${r.kind}-report-${r.start}-to-${r.effEnd}.${ext}`;

export function hex(c: string): [number, number, number] {
  const h = c.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const INK: [number, number, number] = [17, 24, 20];
const MUT: [number, number, number] = [102, 112, 106];
const LINE: [number, number, number] = [228, 231, 226];
const BRAND: [number, number, number] = [22, 101, 52];

export function downloadPdf(s: any, r: Report) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const fmt = pdfFmt(s.meta.cur);
  const kindName = PERIODS.find((p) => p[0] === r.kind)[1];
  let y = 0;

  // header band
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, W, 96, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(clean(s.meta.farm), M, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(`${kindName} farm report  |  ${clean(r.label)}${r.toDate ? " (to date)" : ""}`, M, 62);
  doc.setFontSize(9);
  doc.setTextColor(210, 235, 220);
  doc.text(`${fmtDate(r.start)} - ${fmtDate(r.effEnd)}  |  compared with ${clean(r.prevLabel)}  |  generated ${new Date().toLocaleString("en-GB")}`, M, 80);
  y = 120;

  // KPI tiles
  const kpis: [string, string, number, number, boolean][] = [
    ["Money spent", fmt(r.cur.spent), r.cur.spent, r.prev.spent, false],
    ["Sales invoiced", fmt(r.cur.invoiced), r.cur.invoiced, r.prev.invoiced, true],
    ["Cash received", fmt(r.cur.received), r.cur.received, r.prev.received, true],
    ["Cash at end", fmt(r.closeBal), r.closeBal, r.openBal, true],
    ["Harvested", t1(r.cur.gross), r.cur.gross, r.prev.gross, true],
    ["Delivered", t1(r.cur.deliveredT), r.cur.deliveredT, r.prev.deliveredT, true],
    ["Jobs logged", String(r.cur.jobs), r.cur.jobs, r.prev.jobs, true],
    ["Worker-days", String(r.cur.workerDays), r.cur.workerDays, r.prev.workerDays, true],
  ];
  const cols = 4, gap = 10, kw = (W - M * 2 - gap * (cols - 1)) / cols, kh = 58;
  kpis.forEach(([label, val, c, p, upGood], i) => {
    const x = M + (i % cols) * (kw + gap);
    const yy = y + Math.floor(i / cols) * (kh + gap);
    doc.setDrawColor(...LINE);
    doc.setFillColor(250, 251, 249);
    doc.roundedRect(x, yy, kw, kh, 6, 6, "FD");
    doc.setFontSize(8.5); doc.setTextColor(...MUT); doc.setFont("helvetica", "normal");
    doc.text(label, x + 10, yy + 16);
    doc.setFontSize(15); doc.setTextColor(...INK); doc.setFont("helvetica", "bold");
    doc.text(val, x + 10, yy + 36);
    const ch = label === "Cash at end" ? null : pctChange(c, p);
    doc.setFontSize(8); doc.setFont("helvetica", "normal");
    if (label === "Cash at end") { doc.setTextColor(...MUT); doc.text(`Opening ${fmt(r.openBal)}`, x + 10, yy + 50); }
    else if (ch === null) { doc.setTextColor(...MUT); doc.text("New this period", x + 10, yy + 50); }
    else if (ch === 0) { doc.setTextColor(...MUT); doc.text("No change", x + 10, yy + 50); }
    else {
      const good = ch > 0 === upGood;
      doc.setTextColor(...(good ? [22, 128, 61] as [number, number, number] : [196, 50, 40] as [number, number, number]));
      doc.text(`${ch > 0 ? "+" : "-"}${Math.abs(Math.round(ch * 100))}% vs previous`, x + 10, yy + 50);
    }
  });
  y += kh * 2 + gap + 26;

  // highlights
  doc.setTextColor(...INK); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text("Highlights", M, y);
  y += 14;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5);
  highlights(r, s, fmt).forEach((h) => {
    const lines = doc.splitTextToSize(clean(h.text), W - M * 2 - 14);
    const col = h.tone === "bad" ? [196, 50, 40] : h.tone === "warn" ? [214, 140, 0] : h.tone === "good" ? [22, 128, 61] : [120, 128, 122];
    doc.setFillColor(col[0], col[1], col[2]);
    doc.circle(M + 3, y - 3, 2.5, "F");
    doc.setTextColor(...INK);
    doc.text(lines, M + 12, y);
    y += lines.length * 12 + 4;
  });
  y += 10;

  // chart: money in vs out per bucket
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...INK);
  doc.text("Money in and out", M, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MUT);
  const lg = [["Received (sales + capital)", [22, 128, 61]], ["Spent", [242, 166, 0]]] as const;
  let lx = W - M - 220;
  lg.forEach(([n, c]) => { doc.setFillColor(c[0], c[1], c[2]); doc.rect(lx, y - 7, 8, 8, "F"); doc.text(n, lx + 12, y); lx += 120; });
  y += 12;
  const ch = { x: M + 36, y, w: W - M * 2 - 36, h: 130 };
  const maxV = Math.max(1, ...r.buckets.flatMap((b) => [b.received, b.spent]));
  const nice = niceMax(maxV);
  doc.setDrawColor(...LINE); doc.setLineWidth(0.6);
  for (let i = 0; i <= 4; i++) {
    const gy = ch.y + ch.h - (ch.h * i) / 4;
    doc.line(ch.x, gy, ch.x + ch.w, gy);
    doc.setTextColor(...MUT); doc.setFontSize(7);
    doc.text(compact((nice * i) / 4), ch.x - 6, gy + 2.5, { align: "right" });
  }
  const bw = ch.w / r.buckets.length;
  const barW = Math.min(12, bw * 0.32);
  r.buckets.forEach((b, i) => {
    const cx = ch.x + bw * i + bw / 2;
    const h1 = (b.received / nice) * ch.h, h2 = (b.spent / nice) * ch.h;
    doc.setFillColor(22, 128, 61); if (h1 > 0) doc.rect(cx - barW - 1, ch.y + ch.h - h1, barW, h1, "F");
    doc.setFillColor(242, 166, 0); if (h2 > 0) doc.rect(cx + 1, ch.y + ch.h - h2, barW, h2, "F");
    if (r.buckets.length <= 14 || i % 2 === 0) { doc.setTextColor(...MUT); doc.setFontSize(7); doc.text(clean(b.label), cx, ch.y + ch.h + 11, { align: "center" }); }
  });
  y = ch.y + ch.h + 30;

  const table = (title: string, head: string[], body: any[][], opts: any = {}) => {
    if (y > H - 120) { doc.addPage(); y = 50; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...INK);
    doc.text(title, M, y);
    autoTable(doc, {
      startY: y + 8, head: [head], body: body.length ? body : [[{ content: "Nothing recorded in this period", colSpan: head.length, styles: { textColor: MUT, fontStyle: "italic" } }]],
      margin: { left: M, right: M }, theme: "plain",
      styles: { fontSize: 8.5, cellPadding: 5, textColor: INK, lineColor: LINE, lineWidth: { bottom: 0.5 } as any },
      headStyles: { fillColor: [243, 245, 242], textColor: MUT, fontStyle: "bold" },
      ...opts,
    });
    y = (doc as any).lastAutoTable.finalY + 26;
  };

  const sc = r.cur.spent || 1;
  table("Spending by category", ["Category", "Spent", "Share", "Season budget"],
    r.byCat.filter((c) => c.v > 0).sort((a, b) => b.v - a.v).map((c) => [clean(c.name), fmt(c.v), `${Math.round((c.v / sc) * 100)}%`, c.budget ? fmt(c.budget) : "-"]),
    { columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } } });

  table("Fields", ["Field", "Size", "Variety", "Stage at period end", "Jobs", "Spent", "Harvested"],
    r.byField.map((x) => [clean(x.f.name), `${x.f.area} ${s.meta.unit === "ha" ? "ha" : "ac"}`, clean(x.f.variety || "-"), x.c.label + (x.c.state === "growing" ? ` (day ${x.c.dap})` : ""), x.jobs, fmt(x.spent), x.harvested ? t1(x.harvested) : "-"]),
    { columnStyles: { 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" } } });

  table("Work done by type", ["Work type", "Times", "Worker-days", "Cost"],
    r.byType.map((x) => [clean(x.name), x.n, x.workers, fmt(x.cost)]),
    { columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } } });

  if (r.cur.hv.length || r.cur.dl.length) {
    const gname = (k: string) => (s.grades.find((g) => g.k === k) || { name: k }).name;
    table("Harvest by size grade", ["Grade", "Tonnes", "Share"],
      GKEYS.filter((k) => r.grades[k] > 0).map((k) => [clean(gname(k)), t1(r.grades[k]), `${Math.round((r.grades[k] / (r.cur.gross || 1)) * 100)}%`]),
      { columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } } });
    table("Sales by buyer", ["Buyer", "Loads", "Tonnes", "Invoiced", "Unpaid"],
      r.byBuyer.map((b) => [clean(b.buyer), b.loads, t1(b.t), fmt(b.v), b.unpaid ? fmt(b.unpaid) : "-"]),
      { columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } } });
  }

  const acts = [...r.cur.acts].sort((a, b) => b.date.localeCompare(a.date));
  table("Activity log", ["Date", "Work", "Where", "Details", "Workers", "Cost"],
    acts.map((a) => {
      const f = a.fieldId ? s.fields.find((x) => x.id === a.fieldId) : null;
      return [fmtDate(a.date), clean(typeOfIn(s, a.type).name), clean(f ? f.name : "Whole farm"), clean(a.note || ""), a.workers || "", a.cost ? fmt(a.cost) : ""];
    }),
    { columnStyles: { 0: { cellWidth: 46 }, 3: { cellWidth: 190 }, 4: { halign: "right" }, 5: { halign: "right" } } });

  // footer
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8); doc.setTextColor(...MUT); doc.setFont("helvetica", "normal");
    doc.text(`${clean(s.meta.farm)}  |  ${kindName} report  |  ${clean(r.label)}`, M, H - 22);
    doc.text(`Page ${i} of ${n}`, W - M, H - 22, { align: "right" });
  }
  doc.save(reportFileName(s, r, "pdf"));
}

/* ---------- CSV (opens in Excel / Google Sheets) ---------- */
const q = (v: any) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function downloadCsv(s: any, r: Report) {
  const rows: any[][] = [];
  const kindName = PERIODS.find((p) => p[0] === r.kind)[1];
  rows.push([`${s.meta.farm} - ${kindName} report`, r.label]);
  rows.push(["Period", r.start, r.effEnd]);
  rows.push(["Currency", s.meta.cur.trim()]);
  rows.push([]);
  rows.push(["Summary", "This period", "Previous period"]);
  rows.push(["Money spent", r.cur.spent, r.prev.spent]);
  rows.push(["Sales invoiced", r.cur.invoiced, r.prev.invoiced]);
  rows.push(["Cash received from buyers", r.cur.received, r.prev.received]);
  rows.push(["Capital put in", r.cur.capitalIn, r.prev.capitalIn]);
  rows.push(["Harvested (t)", r.cur.gross, r.prev.gross]);
  rows.push(["Delivered (t)", r.cur.deliveredT, r.prev.deliveredT]);
  rows.push(["Jobs logged", r.cur.jobs, r.prev.jobs]);
  rows.push(["Worker-days", r.cur.workerDays, r.prev.workerDays]);
  rows.push(["Opening cash", r.openBal]);
  rows.push(["Closing cash", r.closeBal]);
  rows.push(["Owed by buyers at end", r.outstanding]);
  rows.push([]);
  rows.push(["Spending by category", "Spent", "Season budget"]);
  r.byCat.forEach((c) => rows.push([c.name, c.v, c.budget]));
  rows.push([]);
  rows.push(["Transactions"]);
  rows.push(["Date", "Kind", "Field", "Work / buyer", "Category", "Details", "Workers", "Tonnes", "Money in", "Money out"]);
  const fname = (id) => (id ? (s.fields.find((f) => f.id === id) || { name: "Removed field" }).name : "Whole farm");
  const cname = (id) => (s.cats.find((c) => c.id === id) || { name: "" }).name;
  const tx: any[][] = [];
  r.cur.acts.forEach((a) => tx.push([a.date, "Activity", fname(a.fieldId), typeOfIn(s, a.type).name, cname(a.cat), a.note, a.workers || "", "", "", a.cost || ""]));
  r.cur.hv.forEach((h) => tx.push([h.date, "Harvest", fname(h.fieldId), "", "", h.note, "", sumBy(GKEYS, (k) => +h.grades[k]), "", ""]));
  r.cur.dl.forEach((x) => tx.push([x.date, "Delivery (invoice)", fname(x.fieldId), x.buyer, "", x.note, "", dTons(x), "", ""]));
  r.cur.paidIn.forEach((x) => tx.push([x.paid, "Payment received", fname(x.fieldId), x.buyer, "", `Invoice of ${x.date}`, "", "", dVal(x), ""]));
  r.cur.cap.forEach((c) => tx.push([c.date, "Capital", "", "", "", c.note, "", "", c.amount, ""]));
  tx.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  rows.push(...tx);
  const csv = "\uFEFF" + rows.map((row) => row.map(q).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = reportFileName(s, r, "csv");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

