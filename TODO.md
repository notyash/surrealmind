# SurrealMind — CA / GST Firm Brain Roadmap (`TODO.md`)

> **Branch:** `feat/ca-firm-brain` (generic snapshot preserved on `v0-generic` and `main`)
> **Strategy & Research Docs:** `/ca-strategy/` (gitignored — start at `ca-strategy/README.md`)
> **Workflow:** High effort drops exact execution prompts in chat → switch to Low/Medium and say `"execute"`.

---

## Completed Foundation
- [x] Preserved generic snapshot on `v0-generic` and pushed clean `origin` (`main`, `v0-generic`, `demo/build-2036`).
- [x] Moved all 11 CA strategy/research docs into gitignored `/ca-strategy/`.
- [x] Reset & migrated SurrealDB `surrealmind` database (`01_access.surql` → `09_derivedFrom.surql`).
- [x] Wiped old Agent Memory context cleanly via `scripts/wipeMemory.ts` (kept running deployment intact).
- [x] Replaced `scripts/seedDb.ts` with `scripts/seedCaFirm.ts` and seeded SurrealDB (`52` staff across Pune/Aurangabad/Ahmednagar, `19` scopes, `8` sample clients, `5` pending review items incl. 2 conflicting `Sahyadri Auto` canteen submissions, `3` audit-log items).
- [x] Dropped `packages/core/src/db/10_memoryDraft.surql` (redundant for CA Firm Brain).
- [x] Cleaned up legacy `docs/` files and consolidated rules into root `GEMINI.md`.

---

## Phase 1 — Cleanup Dead Stubs & Verify Baseline
- [x] Finish deleting remaining empty `memoryDraft` TODO stubs & exports (`models/`, `dto/`, `repos/`, `index.ts`, `_tables.ts`, `dashboard.ts`, `approve.ts`, `apps/mcp/src/tools/memory.ts`).
- [x] Update fallback workspace/actor IDs in `apps/web/src/server/dashboard.ts` (`"surrealdb"` → `"pma"`, `"yash"` → `"pritam_mahure"`).
- [x] Fix 4 pre-existing TypeScript errors in `tests/testPromotionFlow.ts`.
- [ ] Retry Step 3 of `npm run db:seed` once SurrealDB Cloud Agent Memory `POST /facts` stops returning `[500] unknown error`.
- [x] Verify clean `tsc --noEmit`.

---

## Phase 2 — Tax-Year Metadata & Conflict Detection (`packages/core`)
- [ ] Add optional CA metadata fields to `06_promotionRequest.surql` + matching model/DTO/repo: `applicableTaxYear`, `effectiveFrom`, `effectiveTo`, `sourceRef`, `category`.
- [ ] Add a Conflict Check helper that flags other `pending` or `approved` items targeting the same `toScope` (Client + Financial Year), surfacing Pune vs. Aurangabad contradictions side-by-side.
- [ ] Re-run `db:migrate` + `db:seed` and verify conflict badges fire on `Sahyadri Auto FY 2023-24`.

---

## Phase 3 — "Ask the Firm Brain" Q&A + Privacy Scrubber
- [ ] Add deterministic PII scrubber helper (mask client names/GSTINs/PANs before any external LLM call, restore on display).
- [ ] Add `askFirmBrain` server function / Hono route querying scoped Agent Memory (`pma` + `pma/gst-law` + selected client/FY) via Gemini API (paid no-training tier required before real client data).
- [ ] Return plain-English answer, exact source citations, outdated-rule/year warnings, time-saved estimate, and clean `"Not in Firm Brain yet"` fallback.

---

## Phase 4 — CA-Grade UI & Add-On Previews (`apps/web`)
- [ ] Remove leftover TanStack Start template routes (`posts.*`, `users.*`, `deferred.tsx`, `_pathlessLayout*`, `api/users*`, `utils/posts.tsx`, `utils/users.tsx`).
- [ ] Build 4 clean, high-trust views (no dev jargon, clearly label fictional accounts as `Sample Client`):
  1. **Ask Firm Brain** (Q&A + Client/FY selector + citations + warning cards)
  2. **Firm Playbook & Clients** (`pma`, `pma/gst-law`, 8 sample clients → FY scopes, 52-staff directory)
  3. **Partner Review Queue** (diff view, conflict badges, `Approve & Promote` / `Reject`, Audit Log)
  4. **Add-On Previews** (interactive mockups: *Client Data Chaser*, *Evidence Pack Builder*, *Notice Timeline*, *Messy Excel Cleaner*, *Circular Alerts*, *Contradiction Checker*)
- [ ] Verify `apps/web` build and record the 90-second demo video (`ca-strategy/pitch-plan.md`).

---

## Future / Post-Pilot Backlog (Do Not Build Yet)
- On-demand CBIC PDF upload/parse using `@surrealdb/memory`'s built-in `/documents` Layer 0 ingestion.
- Scheduled CBIC watcher (`taxinformation.cbic.gov.in`) sending only *new* Notifications/Circulars to the Partner Review Queue.
- Separate shared Public GST Law Archive service (full 2017–present patch/diff history across firms).
- Configurable **Maker-Checker** rule (`author != reviewer` on approval) for larger firms.
- Deterministic canary isolation tests (`node:test`) & remote Terraform state if needed at scale.
- Google OAuth & self-serve multi-firm onboarding (keep `workspaceId` in DB quietly for now).
