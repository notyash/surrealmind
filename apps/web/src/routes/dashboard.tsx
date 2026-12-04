import { createFileRoute } from "@tanstack/react-router"
import * as React from "react"
import type { PromotionRequestDto, ScopeDto } from "@surrealmind/core"
import {
  approvePendingRequest,
  fetchDashboardData,
  rejectPendingRequest,
  submitPromotionRequest,
  type DashboardData,
  type DraftMemoryItem
} from "~/server/dashboard"

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage
})

function formatAuthor(author: PromotionRequestDto["author"]): string {
  return author.kind === "agent" ? author.name : author.username
}

function formatTimeLabel(iso?: string | null): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

function getDefaultTargetScopeId(scopes: ScopeDto[], currentFromId?: string): string {
  const devex = scopes.find((s) => s.path === "company/devex" && s.id !== currentFromId)
  if (devex) return devex.id
  const upper = scopes.find((s) => s.id !== currentFromId)
  return upper?.id ?? ""
}

const EMPTY_DASHBOARD: DashboardData = {
  scopes: [],
  activeFromScope: "company/fde/yash",
  drafts: [],
  pendingRequests: []
}

function DashboardPage() {
  const [data, setData] = React.useState<DashboardData>(EMPTY_DASHBOARD)
  const [isInitialLoading, setIsInitialLoading] = React.useState<boolean>(true)
  const [activeTab, setActiveTab] = React.useState<"drafts" | "queue">("drafts")
  const [selectedFromScope, setSelectedFromScope] = React.useState<string>("company/fde/yash")
  const [searchQuery, setSearchQuery] = React.useState<string>("")
  const [isRefreshing, setIsRefreshing] = React.useState<boolean>(false)

  const [promotingDraft, setPromotingDraft] = React.useState<DraftMemoryItem | null>(null)
  const [targetScopeId, setTargetScopeId] = React.useState<string>("")
  const [reviewedFact, setReviewedFact] = React.useState<string>("")
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false)

  const [busyRequestId, setBusyRequestId] = React.useState<string | null>(null)
  const [rejectingId, setRejectingId] = React.useState<string | null>(null)
  const [rejectionReason, setRejectionReason] = React.useState<string>("")

  const [banner, setBanner] = React.useState<{ type: "success" | "error"; text: string; actionTab?: "queue" | "drafts" } | null>(null)

  const activeScopeRecord = data.scopes.find((s) => s.path === selectedFromScope)
  const targetScopeOptions = data.scopes.filter((s) => s.path !== selectedFromScope)

  React.useEffect(() => {
    void (async () => {
      try {
        const fresh = await fetchDashboardData({ data: {} })
        setData(fresh)
        setSelectedFromScope(fresh.activeFromScope)
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to load dashboard."
        setBanner({ type: "error", text: message })
      } finally {
        setIsInitialLoading(false)
      }
    })()
  }, [])

  async function refreshDashboard(scopePath: string = selectedFromScope, query: string = searchQuery): Promise<void> {
    setIsRefreshing(true)
    try {
      const fresh = await fetchDashboardData({ data: { fromScopePath: scopePath, searchQuery: query } })
      setData(fresh)
      setSelectedFromScope(fresh.activeFromScope)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to refresh dashboard."
      setBanner({ type: "error", text: message })
    } finally {
      setIsRefreshing(false)
    }
  }

  function handleScopeChange(nextScopePath: string): void {
    setSelectedFromScope(nextScopePath)
    setPromotingDraft(null)
    void refreshDashboard(nextScopePath, searchQuery)
  }

  function handleSearchSubmit(e: React.FormEvent): void {
    e.preventDefault()
    void refreshDashboard(selectedFromScope, searchQuery)
  }

  function openPromoteComposer(draft: DraftMemoryItem): void {
    setPromotingDraft(draft)
    setReviewedFact(draft.text)
    setTargetScopeId(getDefaultTargetScopeId(data.scopes, activeScopeRecord?.id))
    setBanner(null)
  }

  async function handleSubmitPromotion(e: React.FormEvent): Promise<void> {
    e.preventDefault()
    if (!promotingDraft || !activeScopeRecord || !targetScopeId) return

    setIsSubmitting(true)
    setBanner(null)
    try {
      const created = await submitPromotionRequest({
        data: {
          fromScopeId: activeScopeRecord.id,
          fromScopePath: activeScopeRecord.path,
          toScopeId: targetScopeId,
          workspaceId: activeScopeRecord.workspaceId,
          originalDraft: promotingDraft.text,
          reviewedFact: reviewedFact.trim() || promotingDraft.text
        }
      })
      setPromotingDraft(null)
      await refreshDashboard(selectedFromScope, searchQuery)
      setBanner({
        type: "success",
        text: `Promotion request submitted for ${created.toScope.name} (${created.toScope.path}).`,
        actionTab: "queue"
      })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Could not submit promotion request."
      setBanner({ type: "error", text: message })
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleApprove(request: PromotionRequestDto): Promise<void> {
    setBusyRequestId(request.id)
    setBanner(null)
    try {
      await approvePendingRequest({ data: { requestId: request.id } })
      await refreshDashboard(selectedFromScope, searchQuery)
      setBanner({
        type: "success",
        text: `Approved & promoted to ${request.toScope.name} (${request.toScope.path}). Agents in this scope can now recall this rule.`
      })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to approve request."
      setBanner({ type: "error", text: message })
    } finally {
      setBusyRequestId(null)
    }
  }

  async function handleConfirmReject(request: PromotionRequestDto): Promise<void> {
    setBusyRequestId(request.id)
    setBanner(null)
    try {
      await rejectPendingRequest({ data: { requestId: request.id, reason: rejectionReason.trim() || undefined } })
      setRejectingId(null)
      setRejectionReason("")
      await refreshDashboard(selectedFromScope, searchQuery)
      setBanner({
        type: "success",
        text: `Rejected promotion request from ${request.fromScope.path}.`
      })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to reject request."
      setBanner({ type: "error", text: message })
    } finally {
      setBusyRequestId(null)
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
              Memory Governance
            </h1>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              Work in Progress • Demo Preview
            </span>
          </div>
          <p className="text-sm text-zinc-500 mt-1">
            Review agent drafts from private scopes and promote verified rules to shared team memory.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshDashboard()}
          disabled={isRefreshing}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-50 transition cursor-pointer self-start sm:self-auto"
        >
          <span className={isRefreshing ? "inline-block animate-spin" : ""}>↻</span>
          {isRefreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-zinc-200 pb-px">
        <button
          type="button"
          onClick={() => setActiveTab("drafts")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer ${
            activeTab === "drafts"
              ? "border-zinc-950 text-zinc-950"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
        >
          Memory Drafts
          <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600">
            {data.drafts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("queue")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer ${
            activeTab === "queue"
              ? "border-zinc-950 text-zinc-950"
              : "border-transparent text-zinc-500 hover:text-zinc-800"
          }`}
        >
          Promotion Queue
          <span
            className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
              data.pendingRequests.length > 0
                ? "bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold"
                : "bg-zinc-100 text-zinc-600"
            }`}
          >
            {data.pendingRequests.length}
          </span>
        </button>
      </div>

      {/* Status Banner */}
      {banner && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm ${
            banner.type === "success"
              ? "bg-emerald-50/60 border-emerald-200 text-emerald-900"
              : "bg-red-50 border-red-200 text-red-900"
          }`}
        >
          <span>{banner.text}</span>
          {banner.actionTab === "queue" && (
            <button
              type="button"
              onClick={() => {
                setActiveTab("queue")
                setBanner(null)
              }}
              className="text-xs font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950 cursor-pointer"
            >
              Open Promotion Queue →
            </button>
          )}
        </div>
      )}

      {data.dbError && (
        <div className="p-4 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl">
          Database notice: {data.dbError}
        </div>
      )}

      {/* Tab 1: Memory Drafts */}
      {activeTab === "drafts" && (
        <div className="space-y-5">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="sm:w-64">
              <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                Source Scope
              </label>
              <select
                value={selectedFromScope}
                onChange={(e) => handleScopeChange(e.target.value)}
                className="w-full h-9 px-3 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:border-zinc-400"
              >
                {data.scopes.length === 0 ? (
                  <option value={selectedFromScope}>{selectedFromScope}</option>
                ) : (
                  data.scopes.map((scope) => (
                    <option key={scope.id} value={scope.path}>
                      {scope.name} ({scope.path})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex-1">
              <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                Search Topic (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter drafts by keyword, e.g. auth, caching, deploy..."
                  className="flex-1 h-9 px-3 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
                />
                <button
                  type="submit"
                  disabled={isRefreshing || isInitialLoading}
                  className="h-9 px-4 text-xs font-medium text-zinc-700 bg-zinc-50 border border-zinc-200 rounded-lg hover:bg-zinc-100 transition cursor-pointer"
                >
                  Search
                </button>
              </div>
            </div>
          </form>

          {data.draftError && (
            <div className="p-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl">
              {data.draftError}
            </div>
          )}

          {isInitialLoading ? (
            <div className="border border-zinc-200 rounded-xl p-10 text-center text-sm text-zinc-500 bg-white">
              Loading drafts and workspace scopes...
            </div>
          ) : data.drafts.length === 0 ? (
            <div className="border border-dashed border-zinc-200 rounded-xl p-10 text-center space-y-2 bg-zinc-50/40">
              <p className="text-sm font-medium text-zinc-800">
                No memory drafts found in {selectedFromScope}
              </p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Save a decision in your agent session connected to this scope, then click Refresh or search by a specific keyword.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.drafts.map((draft) => {
                const isPromoting = promotingDraft?.id === draft.id
                const timeLabel = formatTimeLabel(draft.occurredAt)

                return (
                  <div key={draft.id} className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2 text-xs text-zinc-500">
                          <span className="font-mono bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded">
                            {selectedFromScope}
                          </span>
                          {timeLabel && <span>• {timeLabel}</span>}
                        </div>
                        <p className="text-sm text-zinc-900 leading-relaxed">
                          {draft.text}
                        </p>
                      </div>

                      {!isPromoting && (
                        <button
                          type="button"
                          onClick={() => openPromoteComposer(draft)}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-zinc-950 rounded-lg hover:bg-zinc-800 transition cursor-pointer self-start"
                        >
                          Promote →
                        </button>
                      )}
                    </div>

                    {isPromoting && (
                      <form onSubmit={handleSubmitPromotion} className="border-t border-zinc-100 pt-4 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                              From Scope
                            </label>
                            <div className="h-9 px-3 flex items-center text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-600 font-mono">
                              {selectedFromScope}
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                              Promote to Scope
                            </label>
                            <select
                              value={targetScopeId}
                              onChange={(e) => setTargetScopeId(e.target.value)}
                              required
                              className="w-full h-9 px-3 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:border-zinc-400"
                            >
                              {targetScopeOptions.map((scope) => (
                                <option key={scope.id} value={scope.id}>
                                  {scope.name} ({scope.path})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                            Rule to Publish (Edit to refine before review)
                          </label>
                          <textarea
                            rows={3}
                            value={reviewedFact}
                            onChange={(e) => setReviewedFact(e.target.value)}
                            required
                            className="w-full p-3 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-900 focus:outline-none focus:border-zinc-400 leading-relaxed"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPromotingDraft(null)}
                            className="px-3.5 py-2 text-xs font-medium text-zinc-600 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isSubmitting || !targetScopeId}
                            className="px-4 py-2 text-xs font-medium text-white bg-zinc-950 rounded-lg hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                          >
                            {isSubmitting ? "Submitting..." : "Submit Promotion Request"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Promotion Queue */}
      {activeTab === "queue" && (
        <div className="space-y-4">
          {data.pendingRequests.length === 0 ? (
            <div className="border border-dashed border-zinc-200 rounded-xl p-10 text-center space-y-2 bg-zinc-50/40">
              <p className="text-sm font-medium text-zinc-800">
                No pending promotion requests
              </p>
              <p className="text-xs text-zinc-500">
                Select a draft in Memory Drafts and submit a promotion request to review it here.
              </p>
            </div>
          ) : (
            data.pendingRequests.map((req) => {
              const isBusy = busyRequestId === req.id
              const isRejecting = rejectingId === req.id
              const requestedTime = formatTimeLabel(req.requestedAt)

              return (
                <div key={req.id} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono bg-zinc-100 text-zinc-700 px-2.5 py-1 rounded-md">
                        {req.fromScope.path}
                      </span>
                      <span className="text-zinc-400">→</span>
                      <span className="font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-md font-medium">
                        {req.toScope.path}
                      </span>
                    </div>

                    <div className="text-xs text-zinc-500">
                      Proposed by <span className="font-medium text-zinc-700">{formatAuthor(req.author)}</span>
                      {requestedTime && <span> • {requestedTime}</span>}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-4 space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Original Draft
                      </div>
                      <p className="text-sm text-zinc-700 leading-relaxed">
                        {req.originalDraft}
                      </p>
                    </div>

                    <div className="bg-emerald-50/30 border border-emerald-200 rounded-lg p-4 space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                        Proposed Shared Rule
                      </div>
                      <p className="text-sm text-zinc-900 leading-relaxed font-medium">
                        {req.reviewedFact}
                      </p>
                    </div>
                  </div>

                  {isRejecting ? (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-t border-zinc-100 pt-4">
                      <input
                        type="text"
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Optional reason for rejecting..."
                        className="flex-1 h-9 px-3 text-sm bg-white border border-zinc-200 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
                      />
                      <div className="flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(null)
                            setRejectionReason("")
                          }}
                          className="h-9 px-3 text-xs font-medium text-zinc-600 border border-zinc-200 rounded-lg hover:bg-zinc-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmReject(req)}
                          className="h-9 px-3.5 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? "Rejecting..." : "Confirm Reject"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-end gap-2.5 border-t border-zinc-100 pt-4">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setRejectingId(req.id)}
                        className="px-3.5 py-2 text-xs font-medium text-zinc-600 bg-white border border-zinc-200 rounded-lg hover:bg-zinc-50 disabled:opacity-50 transition cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApprove(req)}
                        className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
                      >
                        {isBusy ? "Promoting..." : "Approve & Promote"}
                      </button>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
