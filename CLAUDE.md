# Forest Finance — Kawardha Forest Division

Production rebuild of the old single-file `katghora.html` demo (which lives at
`/Users/vipinkumargautam/forest-dash/`). This is the real multi-user app.

## Stack
- **Next.js 16** (App Router, TS, Turbopack) + **Tailwind 4** + custom UI (`src/components/ui.tsx`)
- **Supabase** (Postgres) project `fvdhmqukkhbfawmtilme`, schema **`forest`**
  (migrated 2026-09-02 from old `vknemthgkkbseucxgmyc`, which remains intact as a fallback)
- **Custom auth** — NOT Supabase Auth. Self-contained `forest.users` table (bcrypt),
  JWT cookie sessions (`jose`), all authorization enforced server-side via the
  service-role client (`src/lib/db.ts`). RLS is deny-by-default; the app is the only path.
- Deployed on **Vercel** (project `forest-finance`).

## Live
- App: **https://forest-finance-pearl.vercel.app**
- GitHub: **https://github.com/vipin2510/forest-finance** (private; `main` + `develop` kept in sync)
- Test logins: temp password `Forest@2026` for all 20 officers.
  Admin `pchandel111@gmail.com` · DFO `dfokabirdham@gmail.com` ·
  Maker `devbatikorram380@gmail.com` · Checker `ro.kawardha@gmail.com`

## Secrets
Only in `.env.local` (gitignored): `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`,
`GEMINI_API_KEY` (an `AQ.` token that works as `?key=`), `NEXT_PUBLIC_SUPABASE_*`.
Same values are set in Vercel env for production.

## Roles & approval chain
`admin | dfo | range_maker | range_checker`. Voucher chain: Range Maker (RFO) raises →
Range Checker (SDO) certifies → DFO passes & disburses. DFO/Admin are division-scoped
(no fixed range) so the voucher builder shows them a range picker.

## Data model (schema `forest`)
Org: `divisions → sub_divisions → ranges → beats → circles → compartments` (402 seeded).
`users` (login+role+scope). `projects → subprojects(year) → works`. `vouchers` (+ approval
RPC-less, logic in `src/app/(app)/finance/vouchers/actions.ts`). `sanction_letters/rows`.
`tracker_tasks/status`. Migrations in `supabase/migrations/` (run in Supabase SQL editor).

## Features (all live)
Auth+RBAC · Projects tree w/ budget rollups + year filter · Vouchers (IX-59) raise/certify/
pass + print + QR + public `/status/[id]` · Sanction letters · Work Tracker + Ops dashboard ·
Admin (Users, Areas, SOR) · Gemini PDF extraction (Upload page, batched client-side).

## Key commands
```bash
pnpm dev            # local dev (http://localhost:3000)
pnpm build          # production build (must pass before deploy)
pnpm typecheck      # tsc --noEmit
pnpm seed           # seed org + 20 officers (idempotent)
vercel --prod --yes --scope vipin2510s-projects   # deploy
```

## Data-load scripts (offline, use Gemini + service role)
- `scripts/batch_import.ts <folder|files> [--shard=i/n] [--all]` — import coupe PDFs.
  Whole-PDF extraction; skips already-imported by `source_pdf`; runs in parallel workers.
- `scripts/load_compartments.ts` — seed the 402 compartments from the Division-Details PDF.
- `scripts/import_ledger.ts`, `scripts/audit.ts` — one-off helpers.
- Source PDFs live in `/Users/vipinkumargautam/forest-dash/import/`.

## Gotchas
- In a `"use server"` file, every export must be an `async function` declaration (not an arrow const).
- Server actions **return `{ok,error}`** instead of throwing (thrown errors get redacted to React #441 in prod).
- Gemini: `responseSchema` makes it return empty for dense docs — use JSON mode + prompt spec.
  Disable thinking (`thinkingConfig.thinkingBudget: 0`) for ~5-16× speedup. Files >15MB → File API.
- Deploys go straight via `vercel --prod` (GitHub auto-deploy isn't connected).
- Branch protection needs GitHub Pro (private repo) — currently off; push feature → develop → main.

## Current state (2026-08-24)
110 projects · 229 subprojects · 2683 works imported from 45 coupe PDFs (13 numbered ANR
plans = accurate 10-year; scanned DocScanner/WhatsApp = multi-coupe, some thin on poor scans).
