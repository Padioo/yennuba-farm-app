# Yennuba Farms
Farm management app (Vite + React + TypeScript). Deploy the contents of this folder as the GitHub repository root on Vercel.
Build command: npm run build
Output directory: dist

The app stores data in this browser's localStorage, so records stay on each browser or device. Use Settings → Download backup to move records between devices.

## Structure
- `src/App.tsx`: app shell (collapsible sidebar on desktop, bottom tabs plus a More sheet on phones), hash routing
- `src/nav.ts`: modules, their sub-tabs and routes (`#operations/fields`, `#operations/field/<id>`, ...)
- `src/pages/`: Overview, Farm operations (fields, season timeline, tasks, activity log, field detail), Production (yield, harvests, deliveries), Financials (overview, budget, capital), Inventory (produce in store, inputs applied), Workforce, Reports
- `src/forms/Forms.tsx`: add/edit sheets and the Settings page
- `src/components/`: design-system primitives (`ui.tsx`), SVG charts (`charts.tsx`), shared dashboard panels (`panels.tsx`), activity timeline items (`records.tsx`), farm layout map (`FarmMap.tsx`), live weather (Open-Meteo, no key), top bar (search, notifications, profile)
- `src/lib/model.tsx`: data model, demo data and derived numbers
- `src/lib/metrics.ts`: trends, production, stock, inputs and workforce figures derived from the records
- `src/lib/reports.ts`: weekly, bi-weekly, monthly, quarterly and yearly report periods and totals
- `src/lib/exporters.ts`: PDF (jsPDF) and CSV report downloads, loaded only when needed
- `src/styles.css`: design system (Manrope, forest green palette, light and dark themes)
