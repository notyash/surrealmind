import { createFileRoute } from "@tanstack/react-router"
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import * as React from "react"
import { Dialog } from "@base-ui/react/dialog"
import { Menu } from "@base-ui/react/menu"
import { toast } from "sonner"
import clsx from "clsx"
import {
  ArrowRight,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Folder,
  FolderOpen,
  GitBranch,
  History,
  Inbox,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  User as UserIcon,
  X,
  XCircle
} from "lucide-react"
import type { HydratedAgentDto, PromotionRequestDto, ScopeDto } from "@surrealmind/core"
import { AppSelect } from "~/components/AppSelect"
import {
  connectAgentToScope,
  fetchGovernanceState,
  fetchScopeDraftsPage,
  promotePendingRequest,
  rejectPendingRequest,
  submitManualPromotionRequest,
  type ConnectAgentResponse,
  type DraftMemoryItem,
  type GovernanceState
} from "~/server/dashboard"

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage
})

type ActiveTab = "queue" | "scopes" | "drafts" | "audit"
type HistoryFilter = "all" | "approved" | "rejected"

interface ScopeTreeNode {
  scope: ScopeDto
  children: ScopeTreeNode[]
}

const EMPTY_STATE: GovernanceState = {
  workspaces: [],
  activeWorkspaceId: "surrealdb",
  scopes: [],
  agents: [],
  users: [],
  pendingRequests: [],
  history: [],
  syncedAt: ""
}

function formatAuthor(author: PromotionRequestDto["author"]): string {
  return author.kind === "agent" ? author.name : author.username
}

function formatRelativeTime(iso?: string | null): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (diffSec < 60) return "just now"
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  return date.toLocaleDateString([], { month: "short", day: "numeric" })
}

function formatClockTime(iso?: string | null): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

function buildScopeTree(scopes: ScopeDto[]): ScopeTreeNode[] {
  const byPath = new Map<string, ScopeTreeNode>()
  const sorted = [...scopes].sort((a, b) => a.path.localeCompare(b.path))

  for (const scope of sorted) {
    byPath.set(scope.path, { scope, children: [] })
  }

  const roots: ScopeTreeNode[] = []
  for (const scope of sorted) {
    const node = byPath.get(scope.path)
    if (!node) continue
    const parts = scope.path.split("/").filter(Boolean)
    const parentPath = parts.slice(0, -1).join("/")
    const parentNode = parentPath ? byPath.get(parentPath) : undefined
    if (parentNode) {
      parentNode.children.push(node)
    } else {
      roots.push(node)
    }
  }

  return roots
}

function getDefaultTargetScopeId(scopes: ScopeDto[], fromScopeId: string): string {
  const devex = scopes.find((s) => s.path === "company/devex" && s.id !== fromScopeId)
  if (devex) return devex.id
  const other = scopes.find((s) => s.id !== fromScopeId)
  return other?.id ?? ""
}

function DashboardPage() {
  const queryClient = useQueryClient()
  const [selectedWorkspaceId, setSelectedWorkspaceId] = React.useState<string>("surrealdb")
  const [activeTab, setActiveTab] = React.useState<ActiveTab>("queue")

  // Review Queue state
  const [scopeFilter, setScopeFilter] = React.useState<string>("all")
  const [promotingId, setPromotingId] = React.useState<string | null>(null)
  const [rejectTarget, setRejectTarget] = React.useState<PromotionRequestDto | null>(null)
  const [rejectionReason, setRejectionReason] = React.useState<string>("")

  // Scope tree expand/collapse & active focus state
  const [expandedPaths, setExpandedPaths] = React.useState<Set<string>>(
    () => new Set(["company", "company/engineering", "company/devex", "company/fde"])
  )
  const [focusedScopePath, setFocusedScopePath] = React.useState<string | null>(null)

  // Connect Agent dialog state
  const [connectTargetScope, setConnectTargetScope] = React.useState<ScopeDto | null>(null)
  const [newAgentName, setNewAgentName] = React.useState<string>("")
  const [newAgentOwner, setNewAgentOwner] = React.useState<string>("yash")
  const [newChildScopeSlug, setNewChildScopeSlug] = React.useState<string>("")
  const [provisionedResult, setProvisionedResult] = React.useState<ConnectAgentResponse | null>(null)
  const [copiedField, setCopiedField] = React.useState<"key" | "config" | null>(null)

  // Memory Drafts state
  const [draftsScopePath, setDraftsScopePath] = React.useState<string>("company/fde/yash")
  const [draftsInput, setDraftsInput] = React.useState<string>("")
  const [committedDraftSearch, setCommittedDraftSearch] = React.useState<string>("")

  // New / Stage Promotion modal state
  const [promoModalOpen, setPromoModalOpen] = React.useState<boolean>(false)
  const [promoFromScopeId, setPromoFromScopeId] = React.useState<string>("")
  const [promoToScopeId, setPromoToScopeId] = React.useState<string>("")
  const [promoFact, setPromoFact] = React.useState<string>("")
  const [promoAttachedDraft, setPromoAttachedDraft] = React.useState<string | undefined>(undefined)
  const [promoAutoApprove, setPromoAutoApprove] = React.useState<boolean>(false)

  // Audit filter
  const [historyFilter, setHistoryFilter] = React.useState<HistoryFilter>("all")

  const seenPendingIdsRef = React.useRef<Set<string>>(new Set())
  const hasHydratedRef = React.useRef<boolean>(false)

  // Always-live Governance Query (auto-refreshes every 3.5s while visible)
  const governanceQuery = useQuery({
    queryKey: ["governance", selectedWorkspaceId],
    queryFn: () => fetchGovernanceState({ data: { workspaceId: selectedWorkspaceId } }),
    refetchInterval: 3500,
    refetchIntervalInBackground: false
  })

  const state = governanceQuery.data ?? EMPTY_STATE

  // Notify when a new pending request arrives live
  React.useEffect(() => {
    const pending = governanceQuery.data?.pendingRequests
    if (!pending) return

    if (hasHydratedRef.current) {
      for (const req of pending) {
        if (!seenPendingIdsRef.current.has(req.id)) {
          toast.info(`New promotion staged: ${req.fromScope.path} → ${req.toScope.path}`, {
            description: req.reviewedFact.slice(0, 90)
          })
        }
      }
    }

    seenPendingIdsRef.current = new Set(pending.map((r) => r.id))
    hasHydratedRef.current = true
  }, [governanceQuery.data?.pendingRequests])

  // Keep selected drafts scope valid
  React.useEffect(() => {
    if (state.scopes.length === 0) return
    setExpandedPaths((prev) => {
      if (prev.size > 0) return prev
      return new Set(state.scopes.map((s) => s.path))
    })
    if (!state.scopes.some((s) => s.path === draftsScopePath)) {
      const fdeYash = state.scopes.find((s) => s.path === "company/fde/yash")
      setDraftsScopePath(fdeYash?.path ?? state.scopes[0]?.path ?? "company")
    }
  }, [state.scopes, draftsScopePath])

  const activeDraftScope = React.useMemo(
    () => state.scopes.find((s) => s.path === draftsScopePath),
    [state.scopes, draftsScopePath]
  )

  // Paginated Recency Query on SurrealDB memoryDraft table (50/page + Next Page)
  const draftsQuery = useInfiniteQuery({
    queryKey: ["drafts", state.activeWorkspaceId, activeDraftScope?.id ?? "", committedDraftSearch],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      if (!activeDraftScope) throw new Error("Scope not found.")
      return fetchScopeDraftsPage({
        data: {
          workspaceId: state.activeWorkspaceId,
          scopeId: activeDraftScope.id,
          search: committedDraftSearch || undefined,
          cursor: pageParam,
          limit: 50
        }
      })
    },
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor ?? undefined : undefined),
    enabled: Boolean(state.activeWorkspaceId) && Boolean(activeDraftScope?.id) && activeTab === "drafts",
    staleTime: 5_000,
    refetchInterval: activeTab === "drafts" ? 5_000 : false,
    refetchIntervalInBackground: false
  })

  // Background prefetch per-scope drafts (~22ms each in SurrealDB) so switching scopes is instant
  React.useEffect(() => {
    if (!state.activeWorkspaceId || state.scopes.length === 0 || committedDraftSearch) return
    for (const scope of state.scopes) {
      void queryClient.prefetchInfiniteQuery({
        queryKey: ["drafts", state.activeWorkspaceId, scope.id, ""],
        initialPageParam: undefined as string | undefined,
        queryFn: ({ pageParam }) =>
          fetchScopeDraftsPage({
            data: {
              workspaceId: state.activeWorkspaceId,
              scopeId: scope.id,
              cursor: pageParam,
              limit: 50
            }
          }),
        getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor ?? undefined : undefined),
        staleTime: 5_000
      })
    }
  }, [state.activeWorkspaceId, state.scopes, committedDraftSearch, queryClient])

  const promoteMutation = useMutation({
    mutationFn: (req: PromotionRequestDto) =>
      promotePendingRequest({ data: { requestId: req.id, reviewerId: "yash" } }),
    onMutate: (req) => {
      setPromotingId(req.id)
    },
    onSuccess: async (_, req) => {
      toast.success(`Promoted to ${req.toScope.path}`, {
        description: req.originalDraft
          ? `Verified rule saved to ${req.toScope.path} and draft retired from ${req.fromScope.path}.`
          : `Verified rule saved to ${req.toScope.path}.`
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["governance"] }),
        queryClient.invalidateQueries({ queryKey: ["drafts"] })
      ])
    },
    onError: (err) => {
      toast.error("Promotion failed", {
        description: err instanceof Error ? err.message : "Unknown error"
      })
    },
    onSettled: () => {
      setPromotingId(null)
    }
  })

  const rejectMutation = useMutation({
    mutationFn: ({ req, reason }: { req: PromotionRequestDto; reason: string }) =>
      rejectPendingRequest({ data: { requestId: req.id, reviewerId: "yash", reason } }),
    onSuccess: async (_, { req }) => {
      toast.success("Promotion request rejected", {
        description: `${req.fromScope.path} → ${req.toScope.path}`
      })
      setRejectTarget(null)
      setRejectionReason("")
      await queryClient.invalidateQueries({ queryKey: ["governance"] })
    },
    onError: (err) => {
      toast.error("Rejection failed", {
        description: err instanceof Error ? err.message : "Unknown error"
      })
    }
  })

  const createPromoMutation = useMutation({
    mutationFn: () =>
      submitManualPromotionRequest({
        data: {
          workspaceId: state.activeWorkspaceId,
          fromScopeId: promoFromScopeId,
          toScopeId: promoToScopeId,
          reviewedFact: promoFact,
          originalDraft: promoAttachedDraft,
          reviewerId: "yash",
          autoPromote: promoAutoApprove
        }
      }),
    onSuccess: async (res) => {
      if (res.autoPromoted) {
        toast.success(`Promoted to ${res.promotionRequest.toScope.path}`, {
          description: "Fact created and immediately promoted to target scope."
        })
      } else {
        toast.success("Promotion request staged", {
          description: `${res.promotionRequest.fromScope.path} → ${res.promotionRequest.toScope.path}`
        })
      }
      setPromoModalOpen(false)
      setPromoFact("")
      setPromoAttachedDraft(undefined)
      setPromoAutoApprove(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["governance"] }),
        queryClient.invalidateQueries({ queryKey: ["drafts"] })
      ])
    },
    onError: (err) => {
      toast.error("Failed to create promotion request", {
        description: err instanceof Error ? err.message : "Unknown error"
      })
    }
  })

  function handleWorkspaceSwitch(workspaceId: string): void {
    if (workspaceId === state.activeWorkspaceId) return
    hasHydratedRef.current = false
    setScopeFilter("all")
    setSelectedWorkspaceId(workspaceId)
  }

  function toggleScopeExpanded(path: string): void {
    setExpandedPaths((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  function openDraftsForScope(scopePath: string): void {
    setDraftsScopePath(scopePath)
    setActiveTab("drafts")
  }

  function openManualPromotionModal(draft?: DraftMemoryItem, scopePath?: string): void {
    const sourceScope = state.scopes.find((s) => s.path === (scopePath ?? draftsScopePath)) ?? state.scopes[0]
    const fromId = sourceScope?.id ?? ""
    setPromoFromScopeId(fromId)
    setPromoToScopeId(getDefaultTargetScopeId(state.scopes, fromId))
    setPromoFact(draft?.rawText ?? "")
    setPromoAttachedDraft(draft?.rawText)
    setPromoAutoApprove(false)
    setPromoModalOpen(true)
  }

  const connectAgentMutation = useMutation({
    mutationFn: () => {
      if (!connectTargetScope) throw new Error("No target scope selected.")
      return connectAgentToScope({
        data: {
          workspaceId: state.activeWorkspaceId,
          scopeId: connectTargetScope.id,
          ownerId: newAgentOwner,
          name: newAgentName,
          newChildSlug: newChildScopeSlug.trim() || undefined
        }
      })
    },
    onSuccess: async (res) => {
      setProvisionedResult(res)
      if (res.createdScope) {
        setExpandedPaths((prev) => {
          const next = new Set(prev)
          next.add(connectTargetScope?.path ?? "")
          next.add(res.scope.path)
          return next
        })
      }
      toast.success(`Agent '${res.agent.name}' provisioned`, {
        description: `Scoped key minted for ${res.scope.path}. Copy your MCP config below.`
      })
      await queryClient.invalidateQueries({ queryKey: ["governance"] })
    },
    onError: (err) => {
      toast.error("Failed to provision agent", {
        description: err instanceof Error ? err.message : "Unknown error"
      })
    }
  })

  function openConnectAgentModal(scope: ScopeDto): void {
    const leafSegment = scope.path.split("/").filter(Boolean).pop() ?? ""
    const matchingUser = state.users.find((u) => u.username === leafSegment || u.id === leafSegment)
    setConnectTargetScope(scope)
    setProvisionedResult(null)
    setCopiedField(null)
    setNewChildScopeSlug("")
    setNewAgentName("")
    setNewAgentOwner(matchingUser?.id ?? state.users[0]?.id ?? "yash")
  }

  function handleConnectAgentSubmit(e: React.FormEvent): void {
    e.preventDefault()
    if (!connectTargetScope || !newAgentName.trim() || !newAgentOwner) return
    connectAgentMutation.mutate()
  }

  async function copyText(text: string, field: "key" | "config"): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(field)
      toast.success(field === "key" ? "API key copied" : "MCP config copied")
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000)
    } catch {
      toast.error("Clipboard copy blocked by browser permissions.")
    }
  }

  const activeWorkspace = state.workspaces.find((w) => w.id === state.activeWorkspaceId)
  const activeWorkspaceName = activeWorkspace?.name ?? state.activeWorkspaceId

  const scopeTree = React.useMemo(() => buildScopeTree(state.scopes), [state.scopes])

  const agentsByScopeId = React.useMemo(() => {
    const map = new Map<string, HydratedAgentDto[]>()
    for (const agent of state.agents) {
      const existing = map.get(agent.scope.id) ?? []
      existing.push(agent)
      map.set(agent.scope.id, existing)
    }
    return map
  }, [state.agents])

  const filteredPending = React.useMemo(() => {
    if (scopeFilter === "all") return state.pendingRequests
    return state.pendingRequests.filter((r) => r.toScope.id === scopeFilter || r.fromScope.id === scopeFilter)
  }, [state.pendingRequests, scopeFilter])

  const filteredHistory = React.useMemo(() => {
    if (historyFilter === "all") return state.history
    return state.history.filter((r) => r.status === historyFilter)
  }, [state.history, historyFilter])

  const loadedDrafts = React.useMemo(
    () => (draftsQuery.data?.pages ?? []).flatMap((page) => page.items),
    [draftsQuery.data?.pages]
  )

  const filteredDrafts = React.useMemo(() => {
    const q = draftsInput.trim().toLowerCase()
    if (!q) return loadedDrafts
    return loadedDrafts.filter((draft) => draft.rawText.toLowerCase().includes(q))
  }, [loadedDrafts, draftsInput])

  const draftsError = draftsQuery.data?.pages.find((p) => p.error)?.error
    ?? (draftsQuery.error instanceof Error ? draftsQuery.error.message : undefined)

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "queue", label: "Review Queue", icon: <Inbox className="h-4 w-4" />, badge: state.pendingRequests.length },
    { id: "scopes", label: "Scopes & Agents", icon: <Layers className="h-4 w-4" />, badge: state.scopes.length },
    { id: "drafts", label: "Memory Drafts", icon: <FileText className="h-4 w-4" /> },
    { id: "audit", label: "Audit Log", icon: <History className="h-4 w-4" /> }
  ]

  function renderScopeTreeNodes(nodes: ScopeTreeNode[], depth: number = 0): React.ReactNode {
    return nodes.map((node) => {
      const { scope, children } = node
      const hasChildren = children.length > 0
      const isExpanded = expandedPaths.has(scope.path)
      const isParentHighlighted = hasChildren && isExpanded && focusedScopePath === scope.path
      const connectedAgents = agentsByScopeId.get(scope.id) ?? []

      function handleExpandToggle(): void {
        if (!hasChildren) return
        toggleScopeExpanded(scope.path)
        if (!isExpanded) {
          setFocusedScopePath(scope.path)
        } else if (focusedScopePath === scope.path) {
          setFocusedScopePath(null)
        }
      }

      return (
        <div key={scope.id} className="space-y-2">
          <div
            onClick={hasChildren ? handleExpandToggle : undefined}
            style={{ marginLeft: `${Math.min(depth, 4) * 20}px` }}
            className={clsx(
              "rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors",
              hasChildren && "hover:border-zinc-300 dark:hover:border-zinc-700 cursor-pointer"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              {hasChildren ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleExpandToggle()
                  }}
                  aria-label={isExpanded ? `Collapse ${scope.path}` : `Expand ${scope.path}`}
                  className={clsx(
                    "ui-press inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md cursor-pointer",
                    isParentHighlighted
                      ? "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                      : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
                  )}
                >
                  {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
              ) : (
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-zinc-400">
                  <Folder className="h-3.5 w-3.5" />
                </span>
              )}

              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <div
                  className={clsx(
                    "flex items-center gap-1.5 rounded-md transition-colors",
                    isParentHighlighted && "bg-emerald-500/12 ring-1 ring-emerald-500/30 px-2 py-0.5"
                  )}
                >
                  {hasChildren && (
                    isExpanded
                      ? <FolderOpen className={clsx("h-4 w-4 shrink-0", isParentHighlighted ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-500")} />
                      : <Folder className="h-4 w-4 shrink-0 text-zinc-500" />
                  )}
                  <code
                    className={clsx(
                      "text-sm font-mono font-semibold",
                      isParentHighlighted ? "text-emerald-700 dark:text-emerald-300" : "text-zinc-950 dark:text-white"
                    )}
                  >
                    {scope.path}
                  </code>
                </div>

                {connectedAgents.length === 0 ? (
                  <span className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                    No agent connected
                  </span>
                ) : (
                  connectedAgents.map((agent) => (
                    <span
                      key={agent.id}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                    >
                      <Bot className="h-3 w-3" />
                      {agent.name}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => openConnectAgentModal(scope)}
                className="ui-press inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Connect Agent
              </button>
              <button
                type="button"
                onClick={() => openDraftsForScope(scope.path)}
                className="ui-press inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                Drafts
              </button>
            </div>
          </div>

          {hasChildren && isExpanded && (
            <div className="space-y-2">
              {renderScopeTreeNodes(children, depth + 1)}
            </div>
          )}
        </div>
      )
    })
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row max-w-7xl mx-auto w-full">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:shrink-0 border-r border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-950/60 p-4 justify-between gap-6">
        <div className="space-y-5">
          {/* Workspace Switcher */}
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500 px-2 mb-1.5">
              Workspace
            </div>
            <Menu.Root>
              <Menu.Trigger className="ui-press w-full flex items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-left text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 cursor-pointer">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-bold">
                    {activeWorkspaceName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="truncate">{activeWorkspaceName}</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner sideOffset={6} align="start" className="z-50">
                  <Menu.Popup className="w-56 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1 shadow-lg outline-none">
                    {state.workspaces.length === 0 ? (
                      <div className="px-2.5 py-2 text-xs text-zinc-500">No workspaces found</div>
                    ) : (
                      state.workspaces.map((ws) => (
                        <Menu.Item
                          key={ws.id}
                          onClick={() => handleWorkspaceSwitch(ws.id)}
                          className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer outline-none"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <Building2 className="h-3.5 w-3.5 text-zinc-400" />
                            <span className="truncate">{ws.name}</span>
                          </span>
                          {ws.id === state.activeWorkspaceId && <Check className="h-3.5 w-3.5 text-emerald-500" />}
                        </Menu.Item>
                      ))
                    )}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </div>

          {/* Primary Nav */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={clsx(
                    "ui-press w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium cursor-pointer",
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-950 dark:hover:text-zinc-100"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {typeof item.badge === "number" && (
                    <span
                      className={clsx(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                        active
                          ? "bg-white/20 text-white dark:bg-zinc-950/15 dark:text-zinc-950"
                          : "bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        {/* Reviewer Card */}
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-900 dark:text-zinc-100">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
              Y
            </span>
            Yash · Reviewer
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Workspace ID: <code className="font-mono">{state.activeWorkspaceId}</code>
          </p>
        </div>
      </aside>

      {/* Main Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sub-header */}
        <div className="border-b border-zinc-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 px-4 sm:px-6 py-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* Mobile Workspace Select */}
              <div className="md:hidden">
                <select
                  aria-label="Select workspace"
                  value={state.activeWorkspaceId}
                  onChange={(e) => handleWorkspaceSwitch(e.target.value)}
                  className="rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium"
                >
                  {state.workspaces.length === 0 ? (
                    <option value={state.activeWorkspaceId}>{activeWorkspaceName}</option>
                  ) : (
                    state.workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-950 dark:text-white">
                  {navItems.find((n) => n.id === activeTab)?.label}
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:block">
                  {activeTab === "queue" && "Review and promote verified agent discoveries into shared team memory."}
                  {activeTab === "scopes" && "Expand your scope tree, inspect connected agents, or attach a new agent."}
                  {activeTab === "drafts" && "Browse raw agent drafts inside any scope and stage them for promotion."}
                  {activeTab === "audit" && "History of promoted and rejected requests with reviewer attribution."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => openManualPromotionModal()}
                disabled={state.scopes.length < 2}
                className="ui-press inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                New Promotion
              </button>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>

              {state.syncedAt && (
                <span className="hidden sm:inline text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                  {formatClockTime(state.syncedAt)}
                </span>
              )}
            </div>
          </div>

          {/* Mobile Tab Bar */}
          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-0.5">
            {navItems.map((item) => {
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={clsx(
                    "ui-press shrink-0 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer",
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400"
                  )}
                >
                  {item.icon}
                  {item.label}
                  {typeof item.badge === "number" && (
                    <span className="text-[11px] opacity-80">({item.badge})</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* DB Connection Error Banner */}
        {state.dbError && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
            Database error: {state.dbError}
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 p-4 sm:p-6 space-y-5 max-w-5xl w-full">
          {governanceQuery.isLoading ? (
            <div className="space-y-3">
              <div className="h-28 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />
              <div className="h-28 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />
            </div>
          ) : (
            <>
              {/* TAB 1: REVIEW QUEUE */}
              {activeTab === "queue" && (
                <div className="space-y-4">
                  {/* Scope Dropdown Filter across ALL workspace scopes (path only) */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label htmlFor="queue-scope-filter" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Filter by scope:
                      </label>
                      <AppSelect
                        id="queue-scope-filter"
                        ariaLabel="Filter queue by scope"
                        value={scopeFilter}
                        onValueChange={setScopeFilter}
                        mono
                        options={[
                          { value: "all", label: `All scopes (${state.pendingRequests.length})` },
                          ...state.scopes.map((sc) => ({ value: sc.id, label: sc.path }))
                        ]}
                        className="min-w-[200px]"
                      />
                    </div>

                    {scopeFilter !== "all" && (
                      <button
                        type="button"
                        onClick={() => setScopeFilter("all")}
                        className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                      >
                        Clear filter
                      </button>
                    )}
                  </div>

                  {filteredPending.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/40 px-6 py-14 text-center space-y-2">
                      <div className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {scopeFilter === "all" ? "Review queue is clear" : "No pending requests for this scope"}
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                        Stage a proposal via Claude/Cursor MCP or click <strong>New Promotion</strong> above — incoming requests appear automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredPending.map((req) => {
                        const isBusy = promotingId === req.id
                        return (
                          <article
                            key={req.id}
                            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 shadow-xs overflow-hidden"
                          >
                            {/* Card Header */}
                            <div className="px-4 sm:px-5 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 bg-zinc-50/60 dark:bg-zinc-900">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 font-mono text-zinc-700 dark:text-zinc-200">
                                  {req.fromScope.path}
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 font-mono font-medium text-emerald-700 dark:text-emerald-300">
                                  {req.toScope.path}
                                </span>
                                {req.derivedFromId && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/10 border border-violet-500/20 px-2 py-0.5 text-[11px] font-medium text-violet-700 dark:text-violet-300">
                                    <GitBranch className="h-3 w-3" />
                                    Lineage
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                                <span className="inline-flex items-center gap-1">
                                  {req.author.kind === "agent" ? <Bot className="h-3.5 w-3.5" /> : <UserIcon className="h-3.5 w-3.5" />}
                                  {formatAuthor(req.author)}
                                </span>
                                <span className="inline-flex items-center gap-1 tabular-nums" title={req.requestedAt}>
                                  <Clock className="h-3 w-3" />
                                  {formatRelativeTime(req.requestedAt)}
                                </span>
                              </div>
                            </div>

                            {/* Side-by-Side Diff (or clean single column for direct manual rules) */}
                            {req.originalDraft ? (
                              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-zinc-100 dark:divide-zinc-800">
                                <div className="p-4 sm:p-5 space-y-1.5">
                                  <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                    Original Draft ({req.fromScope.path})
                                  </div>
                                  <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap">
                                    {req.originalDraft}
                                  </p>
                                </div>
                                <div className="p-4 sm:p-5 space-y-1.5 bg-emerald-500/[0.02] dark:bg-emerald-500/[0.03]">
                                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                    <Sparkles className="h-3 w-3" />
                                    Proposed Rule ({req.toScope.path})
                                  </div>
                                  <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50 leading-relaxed whitespace-pre-wrap">
                                    {req.reviewedFact}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="p-4 sm:p-5 space-y-1.5 bg-emerald-500/[0.02] dark:bg-emerald-500/[0.03]">
                                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                  <Sparkles className="h-3 w-3" />
                                  Proposed Fact ({req.toScope.path})
                                </div>
                                <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50 leading-relaxed whitespace-pre-wrap">
                                  {req.reviewedFact}
                                </p>
                              </div>
                            )}

                            {/* Actions Footer */}
                            <div className="px-4 sm:px-5 py-3 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
                              <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                                ID: {req.id}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setRejectTarget(req)
                                    setRejectionReason("")
                                  }}
                                  className="ui-press inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" />
                                  Reject
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => promoteMutation.mutate(req)}
                                  className="ui-press inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-3.5 py-1.5 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
                                >
                                  {isBusy ? (
                                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                  Promote
                                </button>
                              </div>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: SCOPES & AGENTS (Collapsible Tree, path only) */}
              {activeTab === "scopes" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Click any parent scope to expand or collapse child scopes.
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setExpandedPaths(new Set(state.scopes.map((s) => s.path)))}
                        className="text-zinc-600 dark:text-zinc-300 hover:underline cursor-pointer"
                      >
                        Expand all
                      </button>
                      <span className="text-zinc-300 dark:text-zinc-700">·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedPaths(new Set())
                          setFocusedScopePath(null)
                        }}
                        className="text-zinc-600 dark:text-zinc-300 hover:underline cursor-pointer"
                      >
                        Collapse all
                      </button>
                    </div>
                  </div>

                  {scopeTree.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center text-xs text-zinc-500">
                      No scopes found in this workspace.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {renderScopeTreeNodes(scopeTree)}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: MEMORY DRAFTS (Strict agent drafts per scope, TanStack Query cached) */}
              {activeTab === "drafts" && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <label htmlFor="drafts-scope-select" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Scope:
                      </label>
                      <AppSelect
                        id="drafts-scope-select"
                        ariaLabel="Draft scope path"
                        value={draftsScopePath}
                        onValueChange={setDraftsScopePath}
                        mono
                        options={state.scopes.map((s) => ({ value: s.path, label: s.path }))}
                        className="min-w-[220px]"
                      />
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        setCommittedDraftSearch(draftsInput.trim())
                        if (committedDraftSearch === draftsInput.trim()) {
                          void draftsQuery.refetch()
                        }
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={draftsInput}
                        onChange={(e) => {
                          const next = e.target.value
                          setDraftsInput(next)
                          if (!next.trim() && committedDraftSearch) {
                            setCommittedDraftSearch("")
                          }
                        }}
                        placeholder="Search drafts..."
                        className="w-full sm:w-56 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-600"
                      />
                      <button
                        type="submit"
                        disabled={draftsQuery.isFetching}
                        className="ui-press inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-3 py-1.5 text-xs font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
                      >
                        {draftsQuery.isFetching && !draftsQuery.isFetchingNextPage ? (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Search className="h-3.5 w-3.5" />
                        )}
                        Search
                      </button>
                    </form>
                  </div>

                  {draftsError && (
                    <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
                      {draftsError}
                    </div>
                  )}

                  {draftsQuery.isLoading ? (
                    <div className="space-y-2.5">
                      <div className="h-20 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />
                      <div className="h-20 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 animate-pulse" />
                    </div>
                  ) : filteredDrafts.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-12 text-center space-y-2">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        No promotable drafts found inside <code className="font-mono">{draftsScopePath}</code>.
                      </p>
                      <button
                        type="button"
                        onClick={() => openManualPromotionModal(undefined, draftsScopePath)}
                        className="ui-press inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create Promotion Request Manually
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500 px-1">
                        <span>
                          Showing {filteredDrafts.length} draft(s) in <code className="font-mono">{draftsScopePath}</code> by recency
                        </span>
                        {draftsQuery.isFetching && !draftsQuery.isFetchingNextPage && <span>Refreshing…</span>}
                      </div>
                      {filteredDrafts.map((draft) => (
                        <div
                          key={draft.id}
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500">
                              <span className="inline-flex items-center rounded border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 font-mono text-amber-700 dark:text-amber-300">
                                draft
                              </span>
                              <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                                {draft.author.kind === "agent" ? <Bot className="h-3 w-3" /> : <UserIcon className="h-3 w-3" />}
                                {formatAuthor(draft.author)}
                              </span>
                              <span>·</span>
                              <span>{formatRelativeTime(draft.createdAt)}</span>
                            </div>
                            <p className="text-sm text-zinc-800 dark:text-zinc-100 leading-relaxed whitespace-pre-wrap">
                              {draft.rawText}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => openManualPromotionModal(draft, draftsScopePath)}
                            className="ui-press shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                            Promote Draft
                          </button>
                        </div>
                      ))}

                      {draftsQuery.hasNextPage && (
                        <div className="pt-2 flex justify-center">
                          <button
                            type="button"
                            onClick={() => void draftsQuery.fetchNextPage()}
                            disabled={draftsQuery.isFetchingNextPage}
                            className="ui-press inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                          >
                            {draftsQuery.isFetchingNextPage && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                            {draftsQuery.isFetchingNextPage ? "Loading older drafts..." : "Next Page"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: AUDIT LOG (Promoted & Rejected history only) */}
              {activeTab === "audit" && (
                <div className="space-y-4">
                  <div className="flex items-center gap-1.5">
                    {(["all", "approved", "rejected"] as HistoryFilter[]).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setHistoryFilter(status)}
                        className={clsx(
                          "ui-press rounded-full px-3 py-1 text-xs font-medium border capitalize cursor-pointer",
                          historyFilter === status
                            ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100"
                            : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400"
                        )}
                      >
                        {status === "approved" ? "Promoted" : status}
                      </button>
                    ))}
                  </div>

                  {filteredHistory.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 px-6 py-12 text-center text-xs text-zinc-500">
                      No promoted or rejected history yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredHistory.map((item) => {
                        const approved = item.status === "approved"
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 p-4 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={clsx(
                                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                    approved
                                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                      : "bg-red-500/10 text-red-700 dark:text-red-300"
                                  )}
                                >
                                  {approved ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                  {approved ? "Promoted" : "Rejected"}
                                </span>
                                <code className="text-[11px] font-mono text-zinc-600 dark:text-zinc-300">
                                  {item.fromScope.path} → {item.toScope.path}
                                </code>
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                Reviewed by <strong>{item.reviewedBy ?? "reviewer"}</strong> · {formatRelativeTime(item.reviewedAt ?? item.requestedAt)}
                              </div>
                            </div>

                            <p className="text-sm text-zinc-900 dark:text-zinc-100 leading-relaxed">
                              {item.reviewedFact}
                            </p>

                            {!approved && item.rejectionReason && (
                              <div className="rounded-md bg-red-500/5 border border-red-500/15 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                                Reason: {item.rejectionReason}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* New / Manual Promotion Request Dialog */}
      <Dialog.Root
        open={promoModalOpen}
        onOpenChange={(open) => {
          if (!open && !createPromoMutation.isPending) setPromoModalOpen(false)
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px]" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xl space-y-4 outline-none">
            <div className="space-y-1">
              <Dialog.Title className="text-sm font-semibold text-zinc-950 dark:text-white">
                Create Promotion Request
              </Dialog.Title>
              <Dialog.Description className="text-xs text-zinc-500 dark:text-zinc-400">
                Select source and target scopes, enter the fact to promote, and submit for review (or auto-promote immediately).
              </Dialog.Description>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!promoFromScopeId || !promoToScopeId || !promoFact.trim()) return
                createPromoMutation.mutate()
              }}
              className="space-y-3.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">From Scope</label>
                  <AppSelect
                    ariaLabel="From Scope"
                    value={promoFromScopeId}
                    onValueChange={(nextFrom) => {
                      setPromoFromScopeId(nextFrom)
                      if (promoToScopeId === nextFrom) {
                        setPromoToScopeId(getDefaultTargetScopeId(state.scopes, nextFrom))
                      }
                    }}
                    mono
                    options={state.scopes.map((sc) => ({ value: sc.id, label: sc.path }))}
                    className="w-full py-2"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">To Scope</label>
                  <AppSelect
                    ariaLabel="To Scope"
                    value={promoToScopeId}
                    onValueChange={setPromoToScopeId}
                    mono
                    options={state.scopes
                      .filter((sc) => sc.id !== promoFromScopeId)
                      .map((sc) => ({ value: sc.id, label: sc.path }))}
                    className="w-full py-2"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Fact to Promote</label>
                <textarea
                  required
                  rows={4}
                  value={promoFact}
                  onChange={(e) => setPromoFact(e.target.value)}
                  placeholder="Enter the rule or fact to promote into the target scope..."
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                />
              </div>

              <label className="flex items-start gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={promoAutoApprove}
                  onChange={(e) => setPromoAutoApprove(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-300"
                />
                <span className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  <strong>Auto-promote immediately</strong> (submit &amp; approve right away using my reviewer permission on the target scope)
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <Dialog.Close
                  disabled={createPromoMutation.isPending}
                  className="ui-press rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={createPromoMutation.isPending || !promoFact.trim() || !promoToScopeId}
                  className="ui-press inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-3.5 py-1.5 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
                >
                  {createPromoMutation.isPending ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  {promoAutoApprove ? "Submit & Promote" : "Submit Request"}
                </button>
              </div>
            </form>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Reject Dialog */}
      <Dialog.Root
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open && !rejectMutation.isPending) setRejectTarget(null)
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px]" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xl space-y-4 outline-none">
            <div className="space-y-1">
              <Dialog.Title className="text-sm font-semibold text-zinc-950 dark:text-white">
                Reject Promotion Request
              </Dialog.Title>
              <Dialog.Description className="text-xs text-zinc-500 dark:text-zinc-400">
                {rejectTarget ? `${rejectTarget.fromScope.path} → ${rejectTarget.toScope.path}` : ""}
              </Dialog.Description>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!rejectTarget) return
                rejectMutation.mutate({ req: rejectTarget, reason: rejectionReason })
              }}
              className="space-y-4"
            >
              <textarea
                rows={3}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Optional reason for rejection (leave blank for default fallback)..."
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400"
              />
              <div className="flex items-center justify-end gap-2">
                <Dialog.Close
                  disabled={rejectMutation.isPending}
                  className="ui-press rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={rejectMutation.isPending}
                  className="ui-press inline-flex items-center gap-1.5 rounded-lg bg-red-600 text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {rejectMutation.isPending && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Reject
                </button>
              </div>
            </form>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Connect Agent Dialog */}
      <Dialog.Root
        open={Boolean(connectTargetScope)}
        onOpenChange={(open) => {
          if (!open && !connectAgentMutation.isPending) {
            setConnectTargetScope(null)
            setProvisionedResult(null)
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px]" />
          <Dialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-lg max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xl space-y-4 outline-none">
            <div className="space-y-1">
              <Dialog.Title className="text-sm font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
                <KeyRound className="h-4 w-4" />
                {provisionedResult ? "Agent Provisioned & MCP Config Ready" : "Connect Agent to Scope"}
              </Dialog.Title>
              <Dialog.Description className="text-xs text-zinc-500 dark:text-zinc-400">
                {provisionedResult
                  ? `Agent '${provisionedResult.agent.name}' is bound to ${provisionedResult.scope.path}. Copy your secret key now — it cannot be retrieved again.`
                  : (
                    <>
                      Register an agent in <code className="font-mono font-semibold">{connectTargetScope?.path}</code>, mint a least-privilege key, and generate your MCP config.
                    </>
                  )}
              </Dialog.Description>
            </div>

            {provisionedResult ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-emerald-700 dark:text-emerald-300">Scope Grants</span>
                    <code className="font-mono text-[11px] text-zinc-500">id: {provisionedResult.agent.id}</code>
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-300 space-y-0.5 font-mono">
                    <div>read: {provisionedResult.grants.readScopes.join(", ")}</div>
                    <div>write: {provisionedResult.grants.writeScopes.join(", ")}</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      AGENT_MEMORY_KEY (shown once)
                    </label>
                    <button
                      type="button"
                      onClick={() => void copyText(provisionedResult.apiKey, "key")}
                      className="ui-press inline-flex items-center gap-1 rounded border border-zinc-200 dark:border-zinc-700 px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {copiedField === "key" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      {copiedField === "key" ? "Copied" : "Copy Key"}
                    </button>
                  </div>
                  <pre className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-2.5 text-[11px] font-mono text-zinc-900 dark:text-zinc-100 overflow-x-auto">
                    {provisionedResult.apiKey}
                  </pre>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Cursor / Claude Desktop MCP Config
                    </label>
                    <button
                      type="button"
                      onClick={() => void copyText(provisionedResult.mcpConfigJson, "config")}
                      className="ui-press inline-flex items-center gap-1 rounded border border-zinc-200 dark:border-zinc-700 px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {copiedField === "config" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      {copiedField === "config" ? "Copied" : "Copy JSON"}
                    </button>
                  </div>
                  <pre className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 text-[11px] font-mono text-zinc-900 dark:text-zinc-100 overflow-x-auto leading-relaxed">
                    {provisionedResult.mcpConfigJson}
                  </pre>
                </div>

                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConnectTargetScope(null)
                      setProvisionedResult(null)
                    }}
                    className="ui-press rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-3.5 py-1.5 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConnectAgentSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Agent Display Name</label>
                  <input
                    type="text"
                    required
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                    placeholder="e.g. Chiru DevEx Agent"
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    New Child Sub-Scope Slug <span className="text-zinc-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={newChildScopeSlug}
                    onChange={(e) => setNewChildScopeSlug(e.target.value)}
                    placeholder={`Leave blank for ${connectTargetScope?.path ?? ""}, or enter slug`}
                    className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Owner</label>
                  <AppSelect
                    ariaLabel="Agent Owner"
                    value={newAgentOwner}
                    onValueChange={setNewAgentOwner}
                    options={
                      state.users.length === 0
                        ? [{ value: newAgentOwner, label: newAgentOwner }]
                        : state.users.map((u) => ({ value: u.id, label: u.username }))
                    }
                    className="w-full py-2"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Dialog.Close
                    disabled={connectAgentMutation.isPending}
                    className="ui-press rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Cancel
                  </Dialog.Close>
                  <button
                    type="submit"
                    disabled={connectAgentMutation.isPending || !newAgentName.trim()}
                    className="ui-press inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 px-3.5 py-1.5 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
                  >
                    {connectAgentMutation.isPending ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Bot className="h-3.5 w-3.5" />
                    )}
                    {connectAgentMutation.isPending ? "Provisioning..." : "Provision Agent"}
                  </button>
                </div>
              </form>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
