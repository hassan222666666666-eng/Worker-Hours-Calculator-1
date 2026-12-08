# Vercel deployment

Use the repository root as the Vercel project root. The root `vercel.json` sets the frontend build command to `pnpm --filter @workspace/worker-hours run build` and serves `artifacts/worker-hours/dist/public`, which matches `artifacts/worker-hours/vite.config.ts`.

The frontend is a browser-only SPA. Its existing catch-all rewrite sends client-side routes to `index.html`. Vercel gives precedence to matching filesystem paths before rewrites, so the root `api/healthz.mjs` function remains available at `/api/healthz` rather than being sent to the SPA fallback. It returns the same `{ "status": "ok" }` health response as the original Express route.

The Express server under `artifacts/api-server` is retained as source, but its listener expects a persistent `PORT` and is not started by Vercel. The only current Express route is the health check, which is provided on Vercel by the serverless adapter. The calculator itself imports workbooks, performs calculations, saves its current data in browser local storage, and exports workbooks in the browser.

Vercel references:

- [Node.js Functions](https://vercel.com/docs/functions/runtimes/node-js) — functions are discovered from source files in the project's root `api/` directory.
- [Static Configuration with `vercel.json`](https://vercel.com/docs/project-configuration/vercel-json) — build/output settings and filesystem precedence before rewrites.
- [Configure a Build](https://vercel.com/docs/builds/configure-a-build) — build command, output directory, and root directory settings.
