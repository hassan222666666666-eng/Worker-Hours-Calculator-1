# Worker Hours Calculator

A React, TypeScript, Vite, and Tailwind CSS application for importing attendance workbooks, calculating worker hours and pay, and exporting a payroll workbook.

## Data handling

Workbook processing and calculations run in the browser. The app saves its current working state in that browser's local storage; it does not upload attendance data to a server. Imported attendance records, screenshots, and other personal sample files are intentionally not part of this repository.

## Local development

Install the workspace dependencies with `pnpm install`, then run the frontend with:

```sh
pnpm --filter @workspace/worker-hours dev
```

Build the Vercel frontend with:

```sh
pnpm --filter @workspace/worker-hours run build
```

## Vercel

Import this repository with the repository root as the Vercel project root. The root `vercel.json` sets the frontend build command and output directory. The Vercel function at `/api/healthz` preserves the existing API health-check response (`{"status":"ok"}`).

The Express API server source remains under `artifacts/api-server`; its current route is only the health check. Vercel uses the small serverless adapter in `api/healthz.mjs` rather than starting a persistent Express listener.
