# SurrealMind — Project Rules (`GEMINI.md`)

> Auto-loaded by Antigravity at the root of this repository on every turn.

## Two-Tier Model Workflow

To stay token-efficient and accurate, we keep **one** roadmap file (`TODO.md`) and pass immediate execution instructions directly in chat (no `plan.md` file overhead):

1. **Research & Planning (`Gemini Helium — High Effort`):**
   - Research domain/codebase questions, resolve decisions with the user, and drop a crisp, self-contained **execution prompt directly in chat** (exact files, exact behavior, exact verification step).
   - Do **not** execute large code changes during this phase.
2. **Execution (`Gemini Helium — Low / Medium Effort`):**
   - When the user says **"execute"**, run the exact prompt written in chat—cleanly, accurately, and without re-planning from scratch.
   - Update checkboxes in `/TODO.md` when items complete and report a brief summary.

## Core Working Rules

1. **Always ask for confirmation** before creating, modifying, or deleting files, or running git/DB state-changing commands (unless the user says **"execute"** or explicitly confirms a specific action).
2. **Be honest & direct:** If a plan, assumption, or code snippet is wrong or risky, say so clearly without flattering or sugarcoating.
3. **Plain English:** Avoid unexplained domain or dev jargon. Explain CA/GST terms simply whenever introducing them.
4. **Code style:**
   - No semicolons (`;`) in JavaScript/TypeScript.
   - Keep function parameters on a single line unless unusually long.
   - Write single-line `if` statements inline (`if (!x) return null`).
5. **Explain what & why:** Whenever you create, change, or delete code/schema/files, briefly summarize what changed and why.
6. **Keep docs clean:** Do not spawn scattered markdown files. Strategy/research lives inside gitignored `ca-strategy/`; roadmap lives in `TODO.md`.
