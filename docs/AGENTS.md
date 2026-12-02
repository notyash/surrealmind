# SurrealMind - Autonomous Agent Architecture & Governance Blueprint

## 1. Executive Summary & Thesis

Autonomous coding agents (Claude Code, Cursor, Codex, Gemini CLI, custom LangChain/LlamaIndex agents) frequently discover crucial architectural patterns, make trade-off decisions, and resolve edge cases during development. 

Today, this context is lost in ephemeral chat transcripts, squashed git commits, or rotting wiki pages. 

**SurrealMind** provides autonomous agents with a structured, Git-like organizational memory workflow:
1. **Private Working Scopes (Feature Branches):** Agents write intermediate working notes to isolated leaf scopes (`company/engineering/agents/backend_bot`).
2. **Protected Department Memory (Main Branches):** Shared department knowledge (`company/engineering`) cannot be directly edited by agents.
3. **Automated Promotion Proposals (Pull Requests for Memory):** Agents propose knowledge additions or revisions via standard MCP tools or HTTP endpoints.
4. **Lineage DAG (`derivedFrom`):** When agents update or overturn a previous architectural decision, the relationship is linked directly in SurrealDB's relation graph.

---

## 2. Agent Operational Lifecycle

```
┌─────────────────────────────────────────────────────────────┐
│                   Autonomous Coding Agent                   │
│         (Cursor, Claude Code, Gemini CLI, LangChain)         │
└───────────────┬─────────────────────────────▲───────────────┘
                │                             │
    1. Recall   │                 4. Propose  │
   Context &    │                 Promotion / │
   Prior Rules  │                  Revision   │
                ▼                             │
┌───────────────────────────────┐             │
│    SurrealMind Edge API /     │             │
│          MCP Server           │             │
└───────┬───────────────┬───────┘             │
        │               │                     │
 2. Read│         3. Write                    │
Department        Private                     │
 Memory │         Scratchpad                  │
        ▼               ▼                     │
┌───────────────────────────────┐             │
│        SurrealDB v2           │             │
│  - scope:company/engineering  │             │
│  - scope:.../agents/bot_1     │             │
│  - promotionRequest table     │─────────────┘
│  - derivedFrom DAG relation   │
└───────────────────────────────┘
```

### Stage 1: Session Boot & Context Retrieval
1. The agent boots inside an IDE or CLI with access to SurrealMind (via Model Context Protocol or SDK).
2. The agent executes `recall_memory("database migration patterns")`.
3. SurrealMind queries:
   - Inherited department scopes (`company/engineering`) for locked company rules.
   - The agent's private leaf scope (`company/engineering/agents/bot_1`) for past session scratchpads.
4. Recalled facts return with provenance metadata tags (`proposal_id`, `promoted_at`, `promoted_by`).

### Stage 2: Private Experimentation (Scratchpad)
During multi-step reasoning, agents write working notes and draft findings directly to their private scope using `@surrealdb/memory`:
- *Private Scope Write:* Allowed (unrestricted scratchpad).
- *Shared Department Write:* Rejected with `403 Forbidden` (protected branch rule).

### Stage 3: Proposing a New Memory / RFC
When the agent finishes an implementation and identifies a reusable rule (e.g. *"Use SurrealQL atomic subqueries for single-roundtrip updates"*), it calls `propose_promotion`:
```json
{
  "fromScope": "scope:bot_1",
  "toScope": "scope:engineering",
  "originalDraft": "Detailed explanation of SurrealQL subquery mechanics and why UPDATE ONLY RETURN AFTER alone was insufficient in SurrealDB v2...",
  "reviewedFact": "In SurrealDB v2, atomic update-and-fetch queries must be structured as SELECT * FROM ONLY (UPDATE ONLY ... RETURN AFTER) FETCH ...",
  "authorId": "bot_1",
  "authorType": "agent",
  "workspace": "acme",
  "idempotencyKey": "eng_subquery_rule_v1"
}
```

### Stage 4: Proposing a Revision to an Existing Decision (Lineage DAG)
If an agent discovers that a previous organizational rule is obsolete or flawed:
1. It reads the existing rule along with its `proposal_id` (e.g. `req_42`).
2. The agent calls `propose_revision`:
```json
{
  "toScope": "scope:engineering",
  "reviewedFact": "Adopt Hono on Cloudflare Workers instead of Express for microservices",
  "originalDraft": "Express does not run on edge V8 isolates without Node.js emulation...",
  "parentRequestId": "req_42",
  "authorId": "bot_1",
  "authorType": "agent"
}
```
3. SurrealMind creates the `promotionRequest` and links it:
   ```surrealql
   RELATE promotionRequest:req_new->derivedFrom->promotionRequest:req_42 SET createdAt = time::now()
   ```

---

## 3. Tool Interface: Model Context Protocol (MCP)

To enable seamless plug-and-play for coding agents without custom scripting, SurrealMind provides a standard MCP Server (`@surrealmind/mcp`):

| Tool Name | Parameters | Purpose |
| :--- | :--- | :--- |
| `recall_memory` | `query: string`, `scope?: string`, `limit?: number` | Semantic search over organizational memory with provenance tags. |
| `save_draft_note` | `content: string` | Writes ephemeral working notes to the agent's private leaf scope. |
| `propose_promotion` | `reviewedFact: string`, `originalDraft: string`, `toScope: string` | Proposes a new rule or pattern into department memory. |
| `propose_revision` | `reviewedFact: string`, `originalDraft: string`, `parentRequestId: string` | Proposes an update to an existing decision, creating a `derivedFrom` graph edge. |
| `check_proposal_status`| `requestId: string` | Checks if a human tech lead has approved or rejected a proposal. |

---

## 4. Multi-Tenant Guardrails & Anti-Hallucination Controls

1. **Zero Direct Writes to Department Memory:**
   No autonomous bot API key has `memory:write` privileges to company scopes. Only the human-reviewed approval orchestrator executes cross-scope migration.
2. **Idempotency Deduplication Gate:**
   Autonomous agents running loops can accidentally generate redundant proposals. Every proposal supports `x-idempotency-key` checked against `promotion_idempotency_idx` on `[workspace, idempotencyKey]`.
3. **Preservation of the "Why" (`originalDraft`):**
   LLMs tend to over-compress rules into brief one-liners. SurrealMind requires `originalDraft` so human reviewers can inspect the raw benchmark, logs, and trade-offs before approving.
4. **Immutable Audit Lineage:**
   `derivedFrom.createdAt` is `READONLY` in the schema. Once an edge is related, the decision hierarchy cannot be modified or forged.

---

## 5. Implementation Roadmap for Autonomous Agent Integration

```
Phase 3: Repository Primitives ✅ (Completed)
   │
   ▼
Phase 4: Service Orchestration (In Progress)
   ├── services/approve.ts: approvePromotionRequest(db, adminMemory, params)
   └── services/reject.ts: rejectPromotionRequest(db, params)
   │
   ▼
Phase 5: Verification & Integration Testing
   └── tests/test_promotion_flow.ts: End-to-end memory promotion lifecycle on Surreal Cloud
   │
   ▼
Phase 6: Pilot Web Dashboard (apps/web)
   └── TanStack Start UI for human tech leads to review pending proposals and lineage DAG
   │
   ▼
Phase 7: Autonomous Agent Package (@surrealmind/mcp)
   ├── packages/mcp/src/server.ts: Stdio & SSE MCP Server
   ├── packages/mcp/src/tools/promotion.ts: propose_promotion & propose_revision tools
   └── Configuration presets for Cursor (.cursorrules) and Claude Code (claude_desktop_config.json)
```
