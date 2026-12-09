/// <reference types="vite/client" />
import { HeadContent, Link, Scripts, createRootRoute, useRouterState } from "@tanstack/react-router"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import * as React from "react"
import { ThemeProvider, useTheme } from "next-themes"
import { Toaster } from "sonner"
import { Home, LayoutDashboard, Moon, Sun, BrainCircuit } from "lucide-react"
import clsx from "clsx"
import { DefaultCatchBoundary } from "~/components/DefaultCatchBoundary"
import { NotFound } from "~/components/NotFound"
import appCss from "~/styles/app.css?url"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "SurrealMind — Governed Agent Memory" },
      { name: "description", content: "Human-in-the-loop governance and scoped memory hub on SurrealDB." }
    ],
    links: [
      { rel: "stylesheet", href: appCss }
    ]
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument
})

function ThemeToggleButton() {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => setMounted(true), [])

  const isDark = mounted && resolvedTheme === "dark"

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label="Toggle color theme"
      className="ui-press inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
    >
      {mounted ? (isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />) : <span className="h-4 w-4" />}
    </button>
  )
}

function TopNavbar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  return (
    <header className="sticky top-0 z-30 h-13 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md">
      <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-zinc-950 dark:text-white">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950">
              <BrainCircuit className="h-3.5 w-3.5" />
            </span>
            SurrealMind
          </Link>

          <nav className="flex items-center gap-1">
            <Link
              to="/"
              className={clsx(
                "ui-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium",
                pathname === "/"
                  ? "bg-zinc-100 dark:bg-zinc-800/80 text-zinc-950 dark:text-white"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100/60 dark:hover:bg-zinc-900"
              )}
            >
              <Home className="h-3.5 w-3.5" />
              Home
            </Link>
            <Link
              to="/dashboard"
              className={clsx(
                "ui-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium",
                pathname.startsWith("/dashboard")
                  ? "bg-zinc-100 dark:bg-zinc-800/80 text-zinc-950 dark:text-white"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100/60 dark:hover:bg-zinc-900"
              )}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Dashboard
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggleButton />
        </div>
      </div>
    </header>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            refetchOnWindowFocus: true
          }
        }
      })
  )

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen flex flex-col font-sans">
        <QueryClientProvider client={queryClient}>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
            <TopNavbar />
            <main className="flex-1 flex flex-col">
              {children}
            </main>
            <Toaster position="bottom-right" richColors closeButton />
          </ThemeProvider>
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  )
}
