/// <reference types="vite/client" />
import {
  HeadContent,
  Link,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import * as React from 'react'
import { DefaultCatchBoundary } from '~/components/DefaultCatchBoundary'
import { NotFound } from '~/components/NotFound'
import appCss from '~/styles/app.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'SurrealMind' },
      { name: 'description', content: 'Governed memory hub for autonomous AI agents on SurrealDB v2.' }
    ],
    links: [
      { rel: 'stylesheet', href: appCss }
    ]
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen bg-white text-zinc-900 flex flex-col font-sans antialiased">
        <header className="border-b border-zinc-200 bg-white">
          <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Link to="/" className="text-base font-bold tracking-tight text-zinc-950">
                SurrealMind
              </Link>
              <span className="text-[11px] bg-zinc-100 text-zinc-600 border border-zinc-200 px-2 py-0.5 rounded font-medium">
                BUILD 2036
              </span>
            </div>
            <div className="flex items-center gap-5 text-sm">
              <a
                href="https://surrealmind-api.yashdahapute7.workers.dev/health"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-zinc-600 hover:text-zinc-950 flex items-center gap-1.5 transition"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Edge API
              </a>
              <a
                href="https://github.com/notyash/surrealmind"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-zinc-600 hover:text-zinc-950 transition"
              >
                GitHub ↗
              </a>
            </div>
          </div>
        </header>

        <main className="flex-1">
          {children}
        </main>

        <footer className="border-t border-zinc-100 py-6 text-center text-xs text-zinc-400">
          SurrealMind • Built for TiE Global Summit 2026 Indore & Hack2Skill • FSL-1.1-Apache-2.0
        </footer>

        <Scripts />
      </body>
    </html>
  )
}
