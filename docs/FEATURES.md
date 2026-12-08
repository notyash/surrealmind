# SurrealMind - Future Enterprise Features & Product Roadmap

This document captures advanced post-MVP enterprise features, architectural ideas, and scaling mechanisms. These items are strictly sequestered from the initial presentable prototype to ensure fast, focused delivery.

---

## 1. Autonomous Curator & Tiered Governance

Instead of requiring human tech leads to manually click "Approve" on every proposal, an autonomous Curator Agent handles routine knowledge promotion:

* **Tier 1: Auto-Promotion (Low Blast Radius):**
  - Evaluates non-conflicting, scope-authorized proposals with high confidence ($\ge 0.90$).
  - Gated by author authority (Tech Lead / Senior roles only; never junior roles).
  - Automatically executes cross-scope migration via `adminMemory`.
* **Tier 2: Contradiction Arbitration & Synthesis:**
  - Detects semantic conflicts between simultaneous proposals using hybrid vector distance and SurrealDB graph traversal.
  - Automatically resolves temporal updates (superseding older proposals).
  - Creates `disputedWith` graph edges when strategic disagreements occur, generating a concise decision memo for tech leads.
* **Tier 3: Executive Escalation:**
  - High blast-radius proposals (security policies, breaking API changes, root `company` scope changes) are automatically routed to human leads.

---

## 2. Role-Based Authority Vectors (Preventing the "Junior Cowboy" Loophole)

Absence of conflict does not equal technical competence. A junior proposal might not contradict existing rules simply because no one previously conceived of the flawed approach.

* **Role Gating on `memberOf`:**
  - `role: "intern" | "junior"`: Auto-promotion permanently disabled. All proposals require Senior/Tech Lead review.
  - `role: "mid"`: Auto-promotion restricted to direct leaf/team scopes only.
  - `role: "senior" | "tech_lead"`: Can auto-promote within their department jurisdiction.
* **Scope Altitude Thresholds:**
  - The higher up the tree a proposal targets (`company/` vs `company/eng/team/`), the stricter the evaluation requirements.

---

## 3. Proactive Memory Enforcement (Beyond Passive Retrieval)

Prevents agents from hallucinating or using obsolete patterns when they fail to ask for context:

* **Proactive Workspace Priming (IDE Boot Hook):**
  - When an agent initializes in Cursor, Claude Code, or Gemini CLI, the MCP server inspects the workspace directory/git branch.
  - Proactively injects top active rules and deprecations into the agent's system prompt before the agent writes a single token.
* **Semantic CI/CD Memory Linter (`verify-diff`):**
  - A GitHub Action / pre-commit CLI tool that scans PR git diffs against promoted rules in SurrealDB.
  - Blocks merges if code violates promoted architectural decisions (e.g. using deprecated headers or unencrypted caches).

---

## 4. Lifecycle & Cost Optimizations

* **Automated Scratchpad Tombstoning (TTL):**
  - Unpromoted scratchpad chunks in private scopes receive a 30-day Time-To-Live.
  - Lightweight SurrealDB event automatically purges stale drafts:
    ```surrealql
    DELETE memory_chunk WHERE status = 'draft' AND createdAt < time::now() - 30d
    ```
  - Promoted facts and `derivedFrom` relation edges remain permanently in the governance DAG.
* **Pull-Based Scope Lenses:**
  - Agents only pull the top $K$ relevant facts via SurrealDB `search::rrf` over their authorized `lens`, preventing context window bloat across 100+ company scopes.

---

## 5. Enterprise Monetization & Security

* **Audit Proof Export:** Generates cryptographic lineage reports for SOC2/ISO compliance proving why an AI agent made an autonomous decision.
* **Dedicated Cloud Clusters:** Support for enterprise-managed SurrealDB clusters and SAML/SSO integration.
* **Ephemeral In-Memory CI/CD Test Harness:** Automated GitHub Actions pipeline running integration tests against local ephemeral SurrealDB and mocked Spectron instances for external open-source contributors without exposing production cloud credentials.

---

## 6. Automated Multi-Source Capture (GitHub PRs & Slack)

* **GitHub Actions PR Decision Extractor:**
  - Triggered on PR merge when either a PR label (e.g. `decision` / `architecture`), a PR template section (`## Architectural Decision`), or an LLM diff classifier detects a policy/API/schema change.
  - Extracts the PR rationale (*"the Why"*) + distilled rule (*"the What"*) and calls `POST /promotions` on `apps/api` with `x-idempotency-key: github-pr-<number>`.
* **Deliberate Slack Thread Capture:**
  - Instead of noisy passive scraping, teams use an explicit Slack slash command (e.g. `/surrealmind propose`) or a gated reaction (`:brain:` from an authorized lead) on a thread to summarize and stage a pending promotion request via `apps/api`.
