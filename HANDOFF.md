# SurrealMind: Complete Session Handoff & Architecture Context

**Date:** 2026-11-30  
**Active Branch:** `feat/core-domain-promotion`  
**Repository:** `https://github.com/notyash/surrealmind`  
**Live Edge API:** `https://surrealmind-api.yashdahapute7.workers.dev`  
**Current Progress:** Phase 1, 2, & 3 Completed ✅ | Edge API & CI/CD Deployed ✅ | Active: Phase 4 (Service Orchestration: `approvePromotionRequest` & `rejectPromotionRequest`) ⏳  

---

## 1. Instructions for Incoming Antigravity Agent (Read First!)

When resuming this project on a new machine / session:
1. **Pull the latest branch:**
   ```bash
   git checkout feat/core-domain-promotion
   git pull origin feat/core-domain-promotion
   ```
2. **Verify environment health:**
   ```bash
   npx tsc --noEmit
   ```
   *(Should exit with 0 errors across the entire monorepo).*
3. **Strictly adhere to [AGENT_RULES.md](file:///projects/surrealmind/AGENT_RULES.md):**
   * **Plan first, from the user:** Ask the user to draft function signatures, queries, and logic before critiquing. Never proactively hand full code or finished queries unprompted (Rule 9).
   * **Predict before explaining:** When the user asks "why" or "how", first ask for their prediction in 1–2 sentences (Rule 2).
   * **Hints before answers:** Provide small hints first; escalate only if stuck (Rule 3).
   * **Code style:** **NEVER include semicolons (`;`)** in JavaScript/TypeScript code snippets (Rule 8).
   * **Function style:** Always use standard `function` syntax (`export function foo(...)` or `export async function foo(...)`), never arrow function assignments.
   * **Parameter formatting:** Keep function parameters on a single line unless there is a very large number of parameters that warrants multiline.
   * **Single-line if statements:** If an `if` statement contains only a single line of code (such as a `return` or `throw new Error(...)`), write it on a single line (e.g. `if (!x) return null` or `if (!x) throw new Error(...)`).
   * **Label casing:** Use **`camelCase`** for provenance labels and metadata keys (`authorType=...`, `promotedFrom=...`, `requestId=...`) to match the rest of the monorepo.
   * **Strict sequencing:** Do **NOT** touch `apps/web` until `packages/core` is 100% completed and tested against Surreal Cloud.
   * **User runs bash commands:** The user runs terminal commands in their WSL Ubuntu environment; do not execute background mutations without explicit alignment.
4. **Immediate Task:** Implement Phase 4 Service Orchestration: `rejectPromotionRequest(db, requestId, reviewerId, rejectionReason)` in `packages/core/src/services/reject.ts`.

---

## 2. Executive Summary & Product Strategy

**SurrealMind** is an enterprise multi-agent memory hub and context governance system built on **SurrealDB v2** and **SurrealDB Agent Memory** (`@surrealdb/memory`). It functions as an automated "pull request and review" system for organizational AI memory:

* **The Pilot Wedge (Engineering ↔ Product):** Instead of trying to boil the ocean of company knowledge, SurrealMind targets the most acute, fragmented handoff in software companies: the **Engineering ↔ Product alignment loop**.
  * Coding agents (Claude Code, Cursor, Codex, Gemini CLI) frequently make architectural decisions, discover edge cases, and hit trade-offs.
  * Today, this critical context gets buried in PR descriptions, Jira tickets, and ephemeral agent chats, while Notion/Confluence docs rot.
  * SurrealMind captures these decisions automatically as pending memory promotion proposals.
* **Preserving the *"Why"*:** Every promotion request preserves:
  1. `originalDraft`: The raw, unfiltered context (the *why*, the trade-offs, the technical problem).
  2. `reviewedFact`: The concise, distilled rule promoted into organizational memory.
  3. `derivedFrom`: Multi-hop graph lineage linking new facts back to their parent decisions.
* **Governed Promotion:** Product managers and tech leads review pending proposals via a clean UI dashboard or API, approving or rejecting with immutable audit trails.

---

## 3. Architecture & Infrastructure Overview

### A. Database Layer (SurrealDB v2 on Surreal Cloud `quick-mountain`)
* **Multi-Tenancy & Zero-Trust RLS:** Root `workspace` isolates all company data. Access is validated via graph relationships:
  `WHERE workspace IN $auth->memberOf.out`.
* **First-Class Graph Scopes:** `scope` records (`name`, `path`, `workspace`) organized into hierarchical trees via `scope -> parentOf -> scope` relation edges.
* **"Protected Branch" Model:** Shared scopes (`company/product`, `company/engineering`, `company`) reject unauthenticated/direct writes. Agents and humans write proposals in private leaf scopes.
* **Autonomous Agents vs Users:** Polymorphic `author: record<user | agent>` with dedicated `agent` table (`owner: record<user>`, `scope: record<scope>`, `model`).
* **Lineage DAG:** `promotionRequest -> derivedFrom -> promotionRequest` with `createdAt READONLY` timestamps.
* **Composite Indexes:**
  * `promotion_scope_status_idx` on `[workspace, toScope, status]` for instant pending queue lookups.
  * `promotion_idempotency_idx` on `[workspace, idempotencyKey]` for deduplication.

### B. Edge API (`apps/api`)
* **Framework:** Hono running on Cloudflare Workers (`https://surrealmind-api.yashdahapute7.workers.dev`).
* **Architecture:** Stateless HTTPS per request over SurrealDB v2 HTTP engine (avoiding persistent WebSocket disconnection issues in V8 isolates).
* **Endpoints:**
  * `GET /health`: Live DB ping via `RETURN time::now()`.
  * `GET /promotions/pending`: Fetches pending queue for a scope.
  * `POST /promotions`: Ingests promotion requests with `x-idempotency-key` deduplication gate.

### C. Infrastructure as Code & CI/CD
* **Terraform (`infra/main.tf`):** Cloudflare Worker script and route managed as code.
* **GitHub Actions (`.github/workflows/deploy.yml`):**
  * Quality Gate: Runs on all branches/PRs (`npx tsc --noEmit -p packages/core/tsconfig.json` & `apps/api/tsconfig.json`).
  * CD Deployment: Runs exclusively on push to `main`, deploying via Wrangler and polling the live `/health` endpoint with automated retries.

---

## 4. Current Codebase Status

| File / Component | Status | Details |
| :--- | :--- | :--- |
| `packages/core/src/db/*.surql` | ✅ Completed | 9 schema files: `access`, `user`, `workspace`, `scope`, `agent`, `promotionRequest`, `memberOf`, `parentOf`, `derivedFrom`. |
| `packages/core/scripts/` | ✅ Completed | `migrate.ts`, `reset.ts`, and `seed_test.ts` for clean automated migrations. |
| `packages/core/src/models/` | ✅ Completed | `promotionRequest.ts`, `scope.ts`, `agent.ts`, `workspace.ts`, `user.ts`. Strict RecordId types. |
| `packages/core/src/dto/` | ✅ Completed | Hydrated DTOs with bare string IDs and `toPromotionRequestDto()` mapper. |
| `packages/core/src/repos/_tables.ts` | ✅ Completed | Strongly typed table references for SurrealQL queries. |
| `packages/core/src/repos/promotionRequest.ts` | ✅ Completed | `createPromotionRequest` ✅, `fetchPromotionRequest` ✅, `getPendingPromotionRequests` ✅, `updatePromotionStatus` ✅, `createDerivedFromEdge` ✅. |
| `AGENTS.md` | ✅ Completed | Autonomous agent lifecycle, MCP interface, anti-hallucination guardrails, and roadmap. |
| `packages/core/tsconfig.json` & root `tsconfig.json` | ✅ Completed | Monorepo typecheck cleaned up; `"noEmit": true`, `"declaration": false`, `"exclude": ["node_modules", "apps/web", "dist"]`. Exits with 0 errors. |
| `apps/api/` | ✅ Completed | Live on Cloudflare Workers (`feat/infra-edge-api` merged to `main` via PR #2 `e09e6ac`). |
| `apps/web/` | ⏸️ Parked | TanStack Start starter. Strictly parked until `packages/core` is 100% complete and tested. |

---

## 5. Implementation Roadmap: What to do Next

```
Phase 3: Repository Primitives (Finishing createDerivedFromEdge)
   │
   ▼
Phase 4: Service Orchestration (packages/core/src/services/)
   ├── services/approve.ts: approvePromotionRequest(...)
   └── services/reject.ts: rejectPromotionRequest(...)
   │
   ▼
Phase 5: Verification & Integration Testing
   └── tests/test_promotion_flow.ts: End-to-end promotion lifecycle on Surreal Cloud
   │
   ▼
Phase 6: Pilot Web UI (apps/web - TanStack Start)
   └── Scope/Memory Explorer + Promotion Queue Dashboard (Engineering ↔ Product focus)
   │
   ▼
Phase 7: MCP Capture Wedge (@surrealmind/mcp)
   └── Minimal stdio MCP tool for coding agents to submit memory proposals directly
```

### Detailed Spec for Immediate Steps:

#### Step 1: `createDerivedFromEdge(db, childRequestId, parentRequestId)`
* **Location:** `packages/core/src/repos/promotionRequest.ts`
* **Schema:** `DEFINE TABLE OVERWRITE derivedFrom TYPE RELATION IN promotionRequest OUT promotionRequest SCHEMAFULL`
* **Query Pattern:**
  ```surrealql
  RELATE ONLY $child->derivedFrom->$parent SET createdAt = time::now()
  ```
* **Parameters:** `db: Surreal`, `childRequestId: string`, `parentRequestId: string`
* **Return:** `Promise<void>`

#### Step 2: Phase 4 Service Orchestration (`packages/core/src/services/`)
1. **`services/approve.ts` — `approvePromotionRequest(db, adminMemory, params)`**:
   * Verify request is in `"pending"` state.
   * Verify reviewer's `rootScope` covers target `toScope` via graph traversal hierarchy check.
   * Execute cross-scope memory migration:
     - `adminMemory.forget(...)` from `fromScope`.
     - `adminMemory.remember(...)` in `toScope` with metadata tags and provenance labels.
   * Call `updatePromotionStatus(db, id, "approved", reviewerId)`.
   * If derived from an existing parent proposal, call `createDerivedFromEdge(db, id, parentId)`.
2. **`services/reject.ts` — `rejectPromotionRequest(db, params)`**:
   * Verify scope authority.
   * Call `updatePromotionStatus(db, id, "rejected", reviewerId, rejectionReason)`.

#### Step 3: Phase 5 Verification (`tests/test_promotion_flow.ts`)
* Run migration reset (`npm run db:reset`).
* Seed test actors (Product Manager, Backend Agent).
* Simulate:
  1. Agent creates promotion request from `eng_scratch` to `prod_decisions`.
  2. Verify request appears in `getPendingPromotionRequests(db, workspaceId, prodScopeId, true)`.
  3. Product Manager approves proposal.
  4. Verify memory is migrated into target scope and edge `derivedFrom` is created.
  5. Verify pending queue is now empty.

---

## 6. Key Commands Quick Reference

* **Typecheck Monorepo:** `npx tsc --noEmit`
* **Typecheck Core Only:** `npx tsc --noEmit -p packages/core/tsconfig.json`
* **Run Database Migrations:** `npm run db:migrate`
* **Reset Database (Schema + Clean Slate):** `npm run db:reset`
* **Run Test Seed:** `npx tsx packages/core/scripts/seed_test.ts`
* **Live Worker URL:** `https://surrealmind-api.yashdahapute7.workers.dev/health`
