import { Link, createFileRoute } from '@tanstack/react-router'
import * as React from 'react'

export const Route = createFileRoute('/')({
  component: MinimalPlaceholder,
})

function MinimalPlaceholder() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-16 space-y-12">
      {/* Hero */}
      <div className="space-y-4">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950">
          SurrealMind
        </h1>
        <p className="text-lg text-zinc-600 max-w-2xl leading-relaxed">
          The "Git Pull Request & Review System" for enterprise AI memory. Built on SurrealDB v2 and Cloudflare Workers.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-xs font-medium bg-zinc-950 text-white px-4 py-2 rounded-lg hover:bg-zinc-800 transition"
          >
            Open Dashboard →
          </Link>
          <div className="inline-flex items-center gap-2 text-xs text-zinc-500 bg-zinc-100 border border-zinc-200 px-3 py-1.5 rounded-md font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            Backend & Edge API: Live • Pilot Web Dashboard: Live
          </div>
        </div>
      </div>

      {/* How it Works */}
      <div className="border-t border-zinc-200 pt-8 space-y-6">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          How It Works
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="space-y-2">
            <div className="text-sm font-semibold text-zinc-900">1. Draft in Leaf Scopes</div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Autonomous coding agents (Cursor, Claude Code) make architectural decisions in private sandboxes without polluting shared memory.
            </p>
          </div>
          <div className="space-y-2">
            <div className="text-sm font-semibold text-zinc-900">2. Propose with Context</div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Decisions are staged via Cloudflare Edge API, preserving the raw technical rationale alongside the distilled rule.
            </p>
          </div>
          <div className="space-y-2">
            <div className="text-sm font-semibold text-zinc-900">3. Governed Promotion</div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Leads review and promote verified facts into company-wide memory with cryptographic multi-hop graph lineage.
            </p>
          </div>
        </div>
      </div>

      {/* Verification & Links */}
      <div className="border-t border-zinc-200 pt-8 space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
          Project Status & Artifacts
        </h2>
        <div className="border border-zinc-200 rounded-lg p-5 space-y-3 bg-zinc-50/50">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-900">Cloudflare Edge Health Check</span>
            <a
              href="https://surrealmind-api.yashdahapute7.workers.dev/health"
              target="_blank"
              rel="noreferrer"
              className="text-emerald-700 hover:underline font-mono"
            >
              surrealmind-api.yashdahapute7.workers.dev/health ↗
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-900">GitHub Repository</span>
            <a
              href="https://github.com/notyash/surrealmind"
              target="_blank"
              rel="noreferrer"
              className="text-zinc-700 hover:underline font-mono"
            >
              github.com/notyash/surrealmind ↗
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-900">License</span>
            <span className="font-mono text-zinc-600">FSL-1.1-Apache-2.0</span>
          </div>
        </div>
      </div>
    </div>
  )
}
