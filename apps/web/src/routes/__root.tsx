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
            <div className="flex items-center gap-6">
              <Link to="/" className="text-base font-bold tracking-tight text-zinc-950">
                SurrealMind
              </Link>
              <nav className="flex items-center gap-4 text-xs font-medium">
                <Link
                  to="/"
                  activeOptions={{ exact: true }}
                  activeProps={{ className: 'text-zinc-950' }}
                  inactiveProps={{ className: 'text-zinc-500 hover:text-zinc-900 transition' }}
                >
                  Overview
                </Link>
                <Link
                  to="/dashboard"
                  activeProps={{ className: 'text-zinc-950' }}
                  inactiveProps={{ className: 'text-zinc-500 hover:text-zinc-900 transition' }}
                >
                  Dashboard
                </Link>
              </nav>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <span className="hidden sm:inline-flex text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                Work in Progress • Demo Preview
              </span>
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
