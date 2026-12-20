# Yennuba Farms
Farm management app (Vite + React + TypeScript). Deploy the contents of this folder as the GitHub repository root on Vercel.
Build command: npm run build
Output directory: dist

The app stores data in this browser's localStorage, so records stay on each browser or device. Use Settings → Download backup to move records between devices.

## Structure
- `src/App.tsx`: app shell (sidebar on desktop, bottom tabs on phones)
- `src/pages/`: Home dashboard, Fields, Activity, Harvest & sales, Money, Reports
- `src/forms/Forms.tsx`: add/edit sheets and settings
- `src/components/`: shared UI, animated SVG charts, live weather tile (Open-Meteo, no key), field spotlight illustration, top bar (search, notifications, profile)
- `src/lib/model.tsx`: data model, demo data and derived numbers
- `src/lib/reports.ts`: weekly, bi-weekly, monthly, quarterly and yearly report periods and totals
- `src/lib/exporters.ts`: PDF (jsPDF) and CSV report downloads, loaded only when needed
- `src/styles.css`: design system
