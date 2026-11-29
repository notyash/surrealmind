# SurrealMind - Backend & Schema Implementation Roadmap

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

## ⏳ Phase 3: Repository Primitives (`packages/core/src/repos/promotionRequest.ts`)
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
- [ ] **`createDerivedFromEdge(db, childRequestId, parentRequestId)`**:
  - Insert graph relation: `RELATE $child->derivedFrom->$parent SET createdAt = time::now()`.

---

## ⏳ Phase 4: Service Orchestration (`packages/core/src/services/`)
- [ ] **`approvePromotionRequest(...)`**:
  - Verify pending state.
  - Verify reviewer's `rootScope` covers `request.toScope` via graph hierarchy check.
  - Execute cross-scope memory migration (`admin.forget()` in draft scope, `admin.remember()` in target scope with provenance labels).
  - Update DB status to `"approved"`.
  - Create `derivedFrom` edge if derived from parent proposal.
- [ ] **`rejectPromotionRequest(...)`**:
  - Verify scope authority.
  - Update DB status to `"rejected"` with reason.

---

## ⏳ Phase 5: Verification & Integration Testing
- [ ] Write integration test script `tests/test_promotion_flow.ts`.
- [ ] Verify full end-to-end lifecycle on Surreal Cloud.

---

## ⏳ Phase 6: Immediate MVP Surface (`apps/web` & `@surrealmind/mcp`)
- [ ] **TanStack Start Pilot UI (`apps/web`)**: Focus strictly on the **Engineering ↔ Product** pilot workflow (Scope/Memory Explorer + Promotion Queue Dashboard).
- [ ] **MCP Capture Wedge (`@surrealmind/mcp`)**: Minimal local stdio MCP tool calling `apps/api` (`POST /promotions` with `x-idempotency-key`) so coding agents can submit promotion requests directly.
