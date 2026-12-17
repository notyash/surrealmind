import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createServerFn } from "@tanstack/react-start"
import {
  closeDb,
  createPromotionRequest,
  getDb,
  getPendingPromotionRequests,
  getPromotionHistory,
  getWorkspaceAgents,
  getWorkspaces,
  getWorkspaceScopes,
  getWorkspaceUsers,
  type AgentDto,
  type HydratedAgentDto,
  type PromotionRequestDto,
  type ScopeDto,
  type UserDto,
  type WorkspaceDto
} from "@surrealmind/core"
import { approvePromotionRequest } from "@surrealmind/core/approve"
import { rejectPromotionRequest } from "@surrealmind/core/reject"

export interface DraftMemoryItem {
  id: string
  workspaceId: string
  scope: ScopeDto
  author: UserDto | AgentDto
  rawText: string
  labels: string[]
  status: string
  createdAt: string
}

export interface GovernanceState {
  workspaces: WorkspaceDto[]
  activeWorkspaceId: string
  scopes: ScopeDto[]
  agents: HydratedAgentDto[]
  users: UserDto[]
  pendingRequests: PromotionRequestDto[]
  history: PromotionRequestDto[]
  syncedAt: string
  dbError?: string
}

export interface ScopeDraftsPageResult {
  items: DraftMemoryItem[]
  nextCursor: string | null
  hasMore: boolean
  error?: string
}

export interface ManualPromotionResponse {
  promotionRequest: PromotionRequestDto
  autoPromoted: boolean
}

export interface ConnectAgentResponse {
  agent: HydratedAgentDto
  scope: ScopeDto
  createdScope: boolean
  keyId: string
  apiKey: string
  validUntil: string | null
  grants: {
    readScopes: string[]
    writeScopes: string[]
  }
  mcpConfigJson: string
}

function loadWorkspaceEnv(): void {
  if (process.env.SURREAL_DATABASE_URL && process.env.ADMIN_KEY) return

  const candidates = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue
    const lines = readFileSync(filePath, "utf8").split(/\r?\n/)
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line || line.startsWith("#")) continue
      const eqIndex = line.indexOf("=")
      if (eqIndex <= 0) continue
      const key = line.slice(0, eqIndex).trim()
      const value = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "")
      if (!process.env[key]) process.env[key] = value
    }
    break
  }
}

function withTimeout<TValue>(promise: Promise<TValue>, ms: number, label: string): Promise<TValue> {
  return Promise.race([
    promise,
    new Promise<TValue>((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)), ms))
  ])
}

export const fetchGovernanceState = createServerFn({ method: "POST" })
  .validator((input: { workspaceId?: string }) => input)
  .handler(async ({ data }): Promise<GovernanceState> => {
    loadWorkspaceEnv()

    try {
      const db = await withTimeout(getDb(), 10_000, "SurrealDB connection")
      const workspaces = await getWorkspaces(db)
      const fallbackWs = workspaces.find((w) => w.id === "surrealdb")?.id ?? workspaces[0]?.id ?? "surrealdb"
      const activeWorkspaceId = data.workspaceId && workspaces.some((w) => w.id === data.workspaceId)
        ? data.workspaceId
        : fallbackWs

      const [scopes, agents, users, pendingRequests, history] = await withTimeout(
        Promise.all([
          getWorkspaceScopes(db, activeWorkspaceId),
          getWorkspaceAgents(db, activeWorkspaceId),
          getWorkspaceUsers(db, activeWorkspaceId),
          getPendingPromotionRequests(db, activeWorkspaceId),
          getPromotionHistory(db, activeWorkspaceId, 30)
        ]),
        10_000,
        "Governance query"
      )

      return {
        workspaces,
        activeWorkspaceId,
        scopes,
        agents,
        users,
        pendingRequests,
        history,
        syncedAt: new Date().toISOString()
      }
    } catch (err: unknown) {
      await closeDb().catch(() => {})
      const dbError = err instanceof Error ? err.message : "Failed to load governance state"
      return {
        workspaces: [],
        activeWorkspaceId: data.workspaceId ?? "surrealdb",
        scopes: [],
        agents: [],
        users: [],
        pendingRequests: [],
        history: [],
        syncedAt: new Date().toISOString(),
        dbError
      }
    }
  })

export const fetchScopeDraftsPage = createServerFn({ method: "POST" })
  .validator((input: {
    workspaceId: string
    scopeId: string
    search?: string
    cursor?: string
    limit?: number
  }) => input)
  .handler(async (): Promise<ScopeDraftsPageResult> => {
    // TODO: implement paginated memoryDraft query for scope
    return {
      items: [],
      nextCursor: null,
      hasMore: false
    }
  })

export const submitManualPromotionRequest = createServerFn({ method: "POST" })
  .validator((input: {
    workspaceId: string
    fromScopeId: string
    toScopeId: string
    reviewedFact: string
    originalDraft?: string
    reviewerId?: string
    autoPromote?: boolean
  }) => input)
  .handler(async ({ data }): Promise<ManualPromotionResponse> => {
    loadWorkspaceEnv()
    const db = await getDb()
    const actorId = data.reviewerId?.trim() || "yash"

    const { promotionRequest } = await createPromotionRequest(db, {
      workspaceId: data.workspaceId,
      fromScope: data.fromScopeId,
      toScope: data.toScopeId,
      reviewedFact: data.reviewedFact,
      originalDraft: data.originalDraft?.trim() || undefined,
      authorId: actorId,
      authorType: "user"
    })

    if (data.autoPromote) {
      const approved = await approvePromotionRequest(db, promotionRequest.id, actorId)
      return { promotionRequest: approved, autoPromoted: true }
    }

    return { promotionRequest, autoPromoted: false }
  })

export const promotePendingRequest = createServerFn({ method: "POST" })
  .validator((input: { requestId: string; reviewerId?: string }) => input)
  .handler(async ({ data }): Promise<PromotionRequestDto> => {
    loadWorkspaceEnv()
    const db = await getDb()
    return approvePromotionRequest(db, data.requestId, data.reviewerId?.trim() || "yash")
  })

export const rejectPendingRequest = createServerFn({ method: "POST" })
  .validator((input: { requestId: string; reviewerId?: string; reason?: string }) => input)
  .handler(async ({ data }): Promise<PromotionRequestDto> => {
    loadWorkspaceEnv()
    const db = await getDb()
    return rejectPromotionRequest(db, data.requestId, data.reviewerId?.trim() || "yash", data.reason?.trim() || undefined)
  })

export const connectAgentToScope = createServerFn({ method: "POST" })
  .validator((input: {
    workspaceId: string
    scopeId: string
    ownerId: string
    name: string
    newChildSlug?: string
  }) => input)
  .handler(async (): Promise<ConnectAgentResponse> => {
    // TODO: call your agent provisioning service and build the client MCP config
    throw new Error("Agent provisioning is not implemented yet.")
  })
