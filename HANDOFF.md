# SurrealMind: Complete Session Handoff & Architecture Context

**Date:** 2026-11-30  
**Active Branch:** `feat/core-domain-promotion`  
**Repository:** `https://github.com/notyash/surrealmind`  
**License:** `FSL-1.1-Apache-2.0` (Functional Source License with 2-year Apache 2.0 Change License)  
**Live Edge API:** `https://surrealmind-api.yashdahapute7.workers.dev`  
**Current Milestone:** Phase 1–5 100% COMPLETE & VERIFIED ✅ | Active: Pre-UI Hardening & Scope Primitives ⏳  

---

## 1. Executive Summary: What We Accomplished in This Session

In this session, we completed the **entire backend domain lifecycle, database schema migrations, service orchestration, and end-to-end cloud verification**. 

### 🌟 All 10/10 Test Steps Passed Cleanly Against Surreal Cloud & Spectron:
```
==================================================
🚀 Starting SurrealMind End-to-End Promotion Test
==================================================
Principal: yashdahapute7@gmail.com | Role: ADMIN_KEY connected!
Step 1: Ensuring Hierarchical Memory Scopes Exist...
  ✓ Memory scope already active: company, devex, chiru, fde, yash
Step 2: Provisioning Test Graph Entities in SurrealDB...
  ✓ Seeded users (tobie [CEO], chiru [DevEx Lead], yash [FDE]), workspace (SurrealDB), scopes, agent, and parentOf tree relations.
Step 3: Staging Raw Draft in Leaf Scope (company/fde/yash)...
  ✓ Staged draft remembered in memory for 'company/fde/yash'
Step 4: Creating Promotion Request 1 (fde_bot -> devex)...
  ✓ Created Promotion Request ID: w31z5a6yvc4aw55e9go1
Step 5: Querying Pending Queue (includeChildren: true)...
  ✓ Found 1 pending request(s) for devex scope tree.
Step 6: Approving Promotion Request 1 (Chiru reviews & approves)...
  ✓ Approved Request ID: w31z5a6yvc4aw55e9go1 | Status: approved
Step 7: Verifying Memory Migration & Draft Retirement...
  ✓ Promoted fact confirmed in 'company/devex' with provenance metadata.
  ✓ Draft retirement confirmed: memory_chunk purged from 'company/fde/yash'.
Step 8: Creating Promotion Request 2 with derivedFrom Lineage DAG...
  ✓ Created Request 2 with derivedFromId pointing to Request 1.
Step 9: Rejecting Promotion Request 2 (Default Reason Fallback)...
  ✓ Rejected Request ID | Status: rejected | Rejection Reason: "A rejection reason wasn't provided."
Step 10: Final Pending Queue Check...
  ✓ Remaining pending requests: 0
==================================================
🎉 ALL TESTS PASSED: Full Promotion Lifecycle Verified!
==================================================
```

---

## 2. Key Architectural Decisions Made in This Session

1. **Licensing for Startup Launch (`FSL-1.1-Apache-2.0`)**:
   - Adopted Sentry's Functional Source License.
   - Forbids cloud competitors from hosting SurrealMind as a paid competing service for 2 years per release.
   - Converts to Apache 2.0 after 2 years (rolling window), giving enterprise users zero vendor lock-in fears.
2. **Dynamic Numbered Migrations (`01_` through `09_`)**:
   - Prefixed schema files with numbers (`01_access.surql` ... `09_derivedFrom.surql`) to enforce strict dependency order with zero hardcoded file arrays in code.
   - Unified all DB operations in root `scripts/` (`migrateDb.ts`, `resetDb.ts`, `seedDb.ts`).
3. **Decoupled Memory Operations**:
   - `approvePromotionRequest` is kept fast and deterministic: writes the fact with provenance and purges the draft with `{ purge: true }`.
   - Discovered that `@surrealdb/memory` has a native `POST /consolidate` endpoint! We will trigger this asynchronously as an MVP background consolidation event rather than blocking UI approval calls.
4. **Draft Purge vs. Conversational History**:
   - Proved that `adminMemory.forget(..., { purge: true })` physically purges the `memory_chunk`, while keeping conversational audit traces (`action:`) intact.
   - Verified that `recall()` returns 0 `memory_chunk` records for the retired draft.
5. **Network Resilience & Timeouts**:
   - Configured Node's global `undici` dispatcher with a 30s connection timeout for overseas Spectron calls.
   - Built a generic `withRetry` helper (`packages/core/src/utils/retry.ts`) utilizing native `node:timers/promises` to retry transient WAN drops with exponential backoff.
6. **Code Style & Adherence**:
   - Strictly **zero semicolons** (`;`).
   - Standard `function` syntax only.
   - Single-line function parameter definitions and single-line `if` statements.

---

## 3. Codebase File Inventory & Current State

| Path | Purpose / State |
| :--- | :--- |
| `LICENSE` | Official `FSL-1.1-Apache-2.0` license with Yash Dahapute & Contributors copyright. |
| `packages/core/src/db/*.surql` | 9 numbered schema files (`01` through `09`). Tested & migrated. |
| `scripts/migrateDb.ts` | Dynamic migration runner scanning and executing all `.surql` files in order. |
| `scripts/resetDb.ts` | Database drop + re-migration with production environment safety check. |
| `scripts/seedDb.ts` | Minimal test seed for local development. |
| `packages/core/src/repos/promotionRequest.ts` | `createPromotionRequest`, `fetchPromotionRequest`, `getPendingPromotionRequests`, `updatePromotionStatus`, `createDerivedFromEdge`. |
| `packages/core/src/services/approve.ts` | Cross-scope promotion orchestrator with retry and `{ purge: true }`. |
| `packages/core/src/services/reject.ts` | Rejection orchestrator with default reason fallback. |
| `packages/core/src/services/memorySetup.ts` | Spectron client factory with undici 30s timeout and `withRetry`. |
| `packages/core/src/utils/retry.ts` | Type-safe generic async retry with `node:timers/promises`. |
| `tests/testPromotionFlow.ts` | Automated end-to-end promotion test suite (all 10 steps green). |
| `TODO.md` | Tracks Phase 1–5 as complete, queuing Pre-UI Hardening & Phase 6 (TanStack Start). |
| `FEATURES.md` | Sequestered post-MVP enterprise roadmap (Ephemeral CI runner, Curator Agent, SAML/SSO). |

---

## 4. Next Session Action Items (Pre-UI Hardening & Phase 6)

When resuming at home:
1. **Pull and verify:**
   ```bash
   git pull origin feat/core-domain-promotion
   npx tsc --noEmit
   npm run test:promotion
   ```
2. **Pre-UI Hardening (Lightweight, Non-Overengineered):**
   - [ ] Build `packages/core/src/repos/scope.ts`:
     - `createScope(db, workspaceId, name, path, parentScopeId?)`: helper for the web UI to create a scope and link `parentOf`.
     - `getScopeTree(db, workspaceId)`: fetches the scope hierarchy for the UI sidebar.
   - [ ] Asynchronous consolidation: Trigger `adminMemory.consolidate({ ... })` in the background upon approval.
3. **Phase 6: Pilot Web UI (`apps/web`)**:
   - Unpark `apps/web` (TanStack Start).
   - Build the clean Scope / Memory Explorer and Promotion Queue Dashboard.
