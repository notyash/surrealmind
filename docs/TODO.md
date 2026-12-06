# SurrealMind - Backend & Schema Implementation Roadmap

## 📌 Home PC Action Items
- [ ] **Track & Update `AGENT_RULES.md` on PC:**
  - Remove `AGENT_RULES.md` from `.gitignore`.
  - Add Rule: **Single-Line Function Parameters** (keep parameters on a single line unless unusually long).
  - Add Rule: **Single-Line `if` Statements** (if an `if` block has 1 line like `return` or `throw`, write it inline: `if (!x) return null`).
  - Commit and push `AGENT_RULES.md`.

---

## ✅ Phase 1: Database Schema Finalized (`packages/core/src/db/`)
- [x] **`user.surql`**: Hardened with Argon2, private email, hidden password hash, and colleague-only discovery (`$auth->memberOf.out<-memberOf.in`).
- [x] **`workspace.surql`**: Hardened multi-tenant root with owner and member access controls.
- [x] **`scope.surql`**: First-class graph entity (`name`, `path`, `workspace`, `createdAt`, `tombstonedAt`) with compound unique index `[workspace, path]`.
- [x] **`agent.surql`**: Dedicated autonomous bot entity (`name`, `workspace`, `owner: record<user>`, `scope: record<scope>`, `model`, `tombstonedAt`).
- [x] **`promotionRequest.surql`**:
  - Replaced `PERMISSIONS FULL` with strict workspace boundaries (`workspace IN $auth->memberOf.out`).
  - Added typed foreign keys: `fromScope: record<scope>`, `toScope: record<scope>`, `author: record<user | agent>`, `workspace: record<workspace>`.
  - Added composite index: `promotion_scope_status_idx` on `[workspace, toScope, status]`.
- [x] **`relations/memberOf.surql`**: Binds users to workspaces with `rootScope: record<scope>` and role.
- [x] **`relations/parentOf.surql`**: Models the scope hierarchy tree (`scope -> parentOf -> scope`) with workspace-bounded permissions.
- [x] **`relations/derivedFrom.surql`**: Models multi-hop PR lineage DAG with `createdAt READONLY` audit timestamps.
- [x] **`access.surql`**: SurrealDB v2 record authentication for `user`.

---

## ⏳ Phase 2: Update TypeScript Models & DTOs (`packages/core/src/`)
- [x] **`models/promotionRequest.ts`**:
  - Update `fromScope: RecordId<"scope">`, `toScope: RecordId<"scope">`.
  - Update `author: RecordId<"user"> | RecordId<"agent">`.
  - Add `workspace: RecordId<"workspace">`.
  - Update `reviewedBy?: RecordId<"user">`.
  - Add `HydratedPromotionRequestRecord` for queries with `FETCH`.
- [x] **`dto/promotionRequest.ts`**:
  - Update input/output DTOs with hydrated child DTOs (`ScopeDto`, `WorkspaceDto`, `UserDto | AgentDto`) and mapper `toPromotionRequestDto()`.
- [x] **Create Domain Models & DTOs**:
  - `models/scope.ts` & `dto/scope.ts`
  - `models/agent.ts` & `dto/agent.ts`
  - `models/workspace.ts` & `dto/workspace.ts`
  - `models/user.ts` & `dto/user.ts`
- [x] **`repos/_tables.ts`**:
  - Export `Table` constants for `scope`, `agent`, `workspace`, `memberOf`, `parentOf`, `derivedFrom`.

---

## ✅ Phase 3: Repository Primitives (`packages/core/src/repos/promotionRequest.ts`)
- [x] **`createPromotionRequest(db, request)`**: Single-roundtrip `CREATE ONLY ... RETURN AFTER FETCH fromScope, toScope, author, workspace`. Uses typed `authorId` and `authorType: "user" | "agent"` with zero `.replace()`.
- [x] **`fetchPromotionRequest(db, id)`**: Single-roundtrip `SELECT * FROM ONLY $id FETCH fromScope, toScope, author, workspace`.
- [x] **`getPendingPromotionRequests(db, workspaceId, toScopeId, includeChildren: boolean)`**:
  - Filter by `workspace = $workspace AND status = 'pending'`.
  - When `includeChildren === false`: match exact `toScope = $toScopeId`.
  - When `includeChildren === true`: traverse graph `toScope IN $toScopeId.{..+collect+inclusive}->parentOf->scope`.
  - Hydrate with `FETCH fromScope, toScope, author, workspace`.
  - Maps to hydrated DTOs with bare IDs.
- [x] **`updatePromotionStatus(db, id, status, reviewDetails)`**:
  - Implemented using atomic subquery expression: `SELECT * FROM ONLY ( UPDATE ONLY $requestId SET status = $status, reviewedBy = $reviewedBy, rejectionReason = $reason, reviewedAt = time::now() RETURN AFTER ) FETCH fromScope, toScope, author, workspace`.
  - Single-roundtrip mutation + hydration returning `PromotionRequestDto`.
- [x] **`createDerivedFromEdge(db, childRequestId, parentRequestId)`**:
  - Insert graph relation: `RELATE $child->derivedFrom->$parent SET createdAt = time::now()`. Returns bare edge ID string.

---

## ⏳ Active MVP Sprint: Finishing the Presentable Demo

## ✅ Phase 4: Service Orchestration (`packages/core/src/services/`)
- [x] **`approvePromotionRequest(...)`**:
  - Validates pending status.
  - Generates type-safe provenance labels (`Provenance.forApproval`).
  - Executes cross-scope memory migration (`adminMemory.forget` & `adminMemory.remember`).
  - Updates DB status to `"approved"` with reviewer ID and timestamp.
  - Links lineage DAG edge via `createDerivedFromEdge` if `derivedFromId` is present.
  - Returns updated `PromotionRequestDto`.
- [x] **`rejectPromotionRequest(...)`**:
  - Validates pending status.
  - Updates DB status to `"rejected"` with reviewer ID and rejection reason.
  - Returns updated `PromotionRequestDto`.

---

## ✅ Phase 5: Verification & Integration Testing
- [x] **`tests/testPromotionFlow.ts`**:
  - Registered scopes in `@surrealdb/memory` (Spectron Cloud).
  - Seeded multi-tenant topology (`workspace:surrealdb`, `user:tobie`, `user:chiru`, `user:yash`, `agent:fde_bot`, `scope:devex`, `scope:fde_yash`).
  - Staged draft fact in `company/fde/yash`.
  - Created proposal from `fde_bot` to `company/devex`.
  - Verified pending queue discovery with recursive tree traversal (`includeChildren: true`).
  - Approved request with Chiru, verified memory promotion in `company/devex`, and asserted draft retirement in `company/fde/yash`.
  - Linked follow-up request via `derivedFrom` DAG relation.
  - Rejected proposal and verified default reason fallback (`"A rejection reason wasn't provided."`).
  - Verified final pending queue transitions to 0.

---

### 🎯 Pre-UI Hardening & MVP Gaps (Next Session Kickoff)
- [ ] **Background Memory Consolidation Trigger**:
  - Automatically fire `adminMemory.consolidate({ ... })` asynchronously upon successful promotion to pool recent facts and consolidate observations in target `toScope` without blocking the reviewer UI.
- [ ] **Basic Scope Service Primitives (`packages/core/src/repos/scope.ts`)**:
  - `createScope(db, workspaceId, name, path, parentScopeId?)`: Clean helper for UI consumption to create a scope and link `parentOf` edge.
  - `getScopeTree(db, workspaceId)`: Returns the hierarchical tree of scopes for the UI Explorer.
- [x] **Idempotency Guard**: Handle duplicate `createPromotionRequest` calls gracefully when `idempotencyKey` matches an existing proposal (returns `{ promotionRequest, created }` in a single SurrealQL round-trip).

---

### Phase 6: Pilot Web UI & Demo Dashboard (`apps/web`)
- [ ] **TanStack Start Pilot UI (`apps/web`)**: Focused strictly on the **Engineering ↔ Product** pilot workflow:
  - Scope/Memory Explorer (browsing active facts per scope).
  - Promotion Queue Dashboard (visual diff: `originalDraft` vs `reviewedFact`).
  - 1-click Approval/Rejection executing live backend cross-scope memory migration.
  - Provenance Lineage Badge showing parent `derivedFrom` link.

---

### 🛡️ Deferred Hardening & Security Notes (Post-MVP)
- [ ] **Idempotency Payload Verification (`payloadHash`)**: Hash retry payloads (`toScope`, `originalDraft`, `reviewedFact`) and reject with a conflict error if an `idempotencyKey` is reused with different parameters (workspace scoping is already enforced).
- [ ] **Read-Access Scope Filtering (`list_scopes` & `propose_promotion`)**: Filter `list_scopes` and validate `toScope` in `propose_promotion` against the scopes the agent actually has read access to (e.g. via `ctx.memory.scopes.list()`), rather than all scopes in the workspace.
- [ ] **Automated Agent Provisioning (`provisionAgent`)**: Automate `createScope` + `createAgent` + `adminMemory.keys.create(...)` in `packages/core/src/services/` so onboarding mints scoped keys without Studio and supports rotation/revocation.
- [ ] **Remote MCP Transport & Auth**: Add Streamable HTTP transport and per-request authentication to `apps/mcp` for hosted multi-tenant deployments (beyond local `StdioServerTransport`).
- [ ] **API Auth & Zod Validation (`apps/api`)**: Add authentication middleware and Zod request schemas to `apps/api/src/routes/promotions.ts`.
- [ ] **Scope Attribution on `recall_memory` Hits**: Surface which scope each recalled hit came from (if exposed by `@surrealdb/memory`) so agents can tell directly whether a rule is from private vs. parent/shared memory.

---

## 🔮 Post-MVP Enterprise Backlog
All advanced features (Autonomous Curator Agent, Role-Gated Authority, Proactive IDE Priming, Semantic CI/CD Linter, TTL Pruning) are documented and tracked in [FEATURES.md](file:///projects/surrealmind/FEATURES.md).
