import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createServerFn } from "@tanstack/react-start"
import {
  closeDb,
  createPromotionRequest,
  getDb,
  getPendingPromotionRequests,
  getPromotionHistory,
  getScopeMemoryDraftsPage,
  getWorkspaceAgents,
  getWorkspaces,
  getWorkspaceScopes,
  getWorkspaceUsers,
  type HydratedAgentDto,
  type MemoryDraftDto,
  type MemoryDraftPageDto,
  type PromotionRequestDto,
  type ScopeDto,
  type UserDto,
  type WorkspaceDto
} from "@surrealmind/core"
import { approvePromotionRequest } from "@surrealmind/core/approve"
import { rejectPromotionRequest } from "@surrealmind/core/reject"
import { provisionAgent } from "@surrealmind/core/provision"

export type DraftMemoryItem = MemoryDraftDto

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

export interface ScopeDraftsPageResult extends MemoryDraftPageDto {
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
  .handler(async ({ data }): Promise<ScopeDraftsPageResult> => {
    loadWorkspaceEnv()

    try {
      const db = await withTimeout(getDb(), 10_000, "SurrealDB connection")
      return await withTimeout(
        getScopeMemoryDraftsPage(db, {
          workspaceId: data.workspaceId,
          scopeId: data.scopeId,
          search: data.search,
          cursor: data.cursor,
          limit: data.limit ?? 50
        }),
        10_000,
        "Memory drafts query"
      )
    } catch (err: unknown) {
      return {
        items: [],
        nextCursor: null,
        hasMore: false,
        error: err instanceof Error ? err.message : "Failed to load memory drafts"
      }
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
  .handler(async ({ data }): Promise<ConnectAgentResponse> => {
    loadWorkspaceEnv()
    const db = await getDb()
    const provisioned = await provisionAgent(db, {
      workspaceId: data.workspaceId,
      scopeId: data.scopeId,
      ownerId: data.ownerId,
      name: data.name,
      newChildSlug: data.newChildSlug?.trim() || undefined
    })

    const serverSlug = provisioned.agent.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || provisioned.agent.id

    const mcpConfig = {
      mcpServers: {
        [`surrealmind-${serverSlug}`]: {
          command: "wsl",
          args: [
            "/bin/sh",
            "-c",
            "cd /projects/surrealmind && exec /home/yash/.nvm/versions/node/v24.14.0/bin/node /projects/surrealmind/node_modules/.bin/tsx /projects/surrealmind/apps/mcp/src/index.ts"
          ],
          env: {
            SURREALMIND_AGENT_ID: provisioned.agent.id,
            AGENT_MEMORY_KEY: provisioned.apiKey,
            ...(process.env.SURREAL_MEMORY_ENDPOINT ? { SURREAL_MEMORY_ENDPOINT: process.env.SURREAL_MEMORY_ENDPOINT } : {}),
            ...(process.env.SURREAL_MEMORY_CONTEXT ? { SURREAL_MEMORY_CONTEXT: process.env.SURREAL_MEMORY_CONTEXT } : {}),
            WSLENV: "SURREALMIND_AGENT_ID/u:AGENT_MEMORY_KEY/u:SURREAL_MEMORY_ENDPOINT/u:SURREAL_MEMORY_CONTEXT/u"
          }
        }
      }
    }

    return {
      ...provisioned,
      mcpConfigJson: JSON.stringify(mcpConfig, null, 2)
    }
  })
