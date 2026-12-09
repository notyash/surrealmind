import { Link, createFileRoute } from "@tanstack/react-router"
import * as React from "react"
import { ArrowRight, GitPullRequest, Layers, ShieldCheck } from "lucide-react"

export const Route = createFileRoute("/")({
  component: HomePage
})

function HomePage() {
  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-16 sm:py-24 space-y-16">
      <section className="space-y-6 max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          SurrealDB + @surrealdb/memory Governance Hub
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white leading-[1.12]">
          Human-in-the-loop memory for autonomous agents.
        </h1>
        <p className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Separate unverified agent drafts from shared company truth. Coding agents propose rules via MCP; team leads review diffs and promote verified knowledge with full provenance.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            to="/dashboard"
            className="ui-press inline-flex items-center gap-2 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-4 py-2.5 text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200"
          >
            Open Dashboard
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-5 border-t border-zinc-200 dark:border-zinc-800 pt-10">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-2.5">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200">
            <Layers className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Scoped Isolation</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Agents draft privately inside leaf scopes (`company/fde/yash`) using least-privilege keys and inherit parent rules without cross-agent leaks.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-2.5">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200">
            <GitPullRequest className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Side-by-Side Promotion</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Agents stage proposals with the original context alongside a clean distilled rule — backed by workspace-scoped idempotency.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-5 space-y-2.5">
          <div className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Lineage & Retirement</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Promoting migrates verified facts to the target scope with provenance labels, retires raw draft chunks, and preserves `derivedFrom` links.
          </p>
        </div>
      </section>
    </div>
  )
}
