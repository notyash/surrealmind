# SurrealMind

**A governed multi-agent context hub and human-in-the-loop memory promotion system built on [SurrealDB](https://surrealdb.com/) and `@surrealdb/memory`.**

AI coding agents learn valuable lessons across sessions — pilot deployment workarounds, edge-case bug fixes, and architectural constraints — but letting every agent write directly into shared team memory causes **hallucination poisoning, stale contradictions, and scope leaks**.

**SurrealMind** separates **private agent working drafts** from **shared team truth** using least-privilege scoped memory keys, multi-model SurrealDB graph + document storage, and a human-reviewed promotion workflow.

---

## Core Workflow

1. **Private Drafts (`save_draft`):** Each agent writes observations strictly into its own isolated leaf scope (e.g., `company/fde/yash`) using a scoped `AGENT_MEMORY_KEY`.
2. **Scoped Recall (`recall_memory`):** Agents search their own private scope (`strictOnly: true`) or inherit approved parent team/company rules (`strictOnly: false` / `merged` view).
3. **Stage Promotion (`propose_promotion`):** When an agent finds a reusable rule, it lists valid targets (`list_scopes`) and stages a `pending` `promotionRequest` (`originalDraft` + distilled `reviewedFact`, with workspace-scoped `idempotencyKey` and optional `derivedFrom` lineage).
4. **Human Review & Migration (`approvePromotionRequest` / `rejectPromotionRequest`):** A human reviewer inspects the diff (`originalDraft` vs. `reviewedFact`). Approving promotes the rule into `toScope` with provenance metadata and retires the raw draft `memory_chunk` from `fromScope`.

---

## Monorepo Structure

```text
surrealmind/
├── packages/core/     # SurrealQL schemas, typed models/DTOs, repos, and promotion services
├── apps/mcp/          # Stdio MCP server (save_draft, recall_memory, list_scopes, propose_promotion)
├── apps/api/          # Hono HTTP API for pending queues & staging promotion requests
├── apps/web/          # TanStack Start governance dashboard
├── scripts/           # Schema migration (migrateDb.ts), seed, and reset scripts
├── tests/             # End-to-end promotion lifecycle test (testPromotionFlow.ts)
└── docs/              # Architecture, features, handoff, and roadmap notes
```

---

## Status
> **Work in Progress:** Currently in active MVP development. Setup instructions and a hosted Remote MCP (Streamable HTTP) endpoint are coming soon.

## Tech Stack
- **Database & Memory:** SurrealDB (`SCHEMAFULL` tables, graph relations `parentOf` / `memberOf` / `derivedFrom`) + `@surrealdb/memory`
- **MCP Server:** `@modelcontextprotocol/sdk` + `zod`
- **API & Web:** Hono + TanStack Start + TypeScript (strict ESM)

## License
`FSL-1.1-Apache-2.0`
