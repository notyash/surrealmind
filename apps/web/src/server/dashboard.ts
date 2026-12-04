import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createServerFn } from "@tanstack/react-start"
import {
  closeDb,
  createPromotionRequest,
  getDb,
  requireEnv,
  T,
  toPromotionRequestDto,
  toScopeDto,
  type HydratedPromotionRequestRecord,
  type PromotionRequestDto,
  type ScopeDto,
  type ScopeRecord
} from "@surrealmind/core"
import { approvePromotionRequest } from "@surrealmind/core/approve"
import { rejectPromotionRequest } from "@surrealmind/core/reject"
import { createMemoryClient } from "@surrealmind/core/memory"

export interface DraftMemoryItem {
  id: string
  text: string
  occurredAt?: string | null
  source: string
}

export interface DashboardData {
  scopes: ScopeDto[]
  activeFromScope: string
  drafts: DraftMemoryItem[]
  pendingRequests: PromotionRequestDto[]
  dbError?: string
  draftError?: string
}

const DEFAULT_RECALL_QUERY = "decision rule architecture configuration workflow service api"

function withTimeout<TValue>(promise: Promise<TValue>, ms: number, label: string): Promise<TValue> {
  return Promise.race([
    promise,
    new Promise<TValue>((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`)), ms))
  ])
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

async function fetchDbState(): Promise<{ scopes: ScopeDto[]; pendingRequests: PromotionRequestDto[] }> {
  try {
    const db = await getDb()
    const [rawScopes] = await db.query<[ScopeRecord[]]>(
      `SELECT * FROM type::table($table) WHERE tombstonedAt = NONE ORDER BY path ASC`,
      { table: T.scope }
    )
    const [rawPending] = await db.query<[HydratedPromotionRequestRecord[]]>(
      `SELECT * FROM type::table($table) WHERE status = 'pending' ORDER BY requestedAt DESC FETCH fromScope, toScope, author, workspace`,
      { table: T.promotionRequest }
    )
    return {
      scopes: (rawScopes ?? []).map((row) => toScopeDto(row)),
      pendingRequests: (rawPending ?? []).map((row) => toPromotionRequestDto(row))
    }
  } catch (err: unknown) {
    await closeDb().catch(() => {})
    throw err
  }
}

export const fetchDashboardData = createServerFn({ method: "POST" })
  .validator((input: { fromScopePath?: string; searchQuery?: string }) => input)
  .handler(async ({ data }): Promise<DashboardData> => {
    loadWorkspaceEnv()

    const initialScope = data.fromScopePath?.trim() || "company/fde/yash"
    const recallQuery = data.searchQuery?.trim() || DEFAULT_RECALL_QUERY

    const [dbResult, memoryResult] = await Promise.allSettled([
      withTimeout(fetchDbState(), 12_000, "SurrealDB query"),
      withTimeout(
        createMemoryClient(requireEnv("ADMIN_KEY")).recall(recallQuery, {
          lens: initialScope,
          scopeView: "strict",
          k: 20
        }),
        12_000,
        "Agent Memory recall"
      )
    ])

    let scopes: ScopeDto[] = []
    let pendingRequests: PromotionRequestDto[] = []
    let dbError: string | undefined

    if (dbResult.status === "fulfilled") {
      scopes = dbResult.value.scopes
      pendingRequests = dbResult.value.pendingRequests
    } else {
      dbError = dbResult.reason instanceof Error ? dbResult.reason.message : "Could not connect to database."
    }

    const activeFromScope = data.fromScopePath?.trim()
      || scopes.find((s) => s.path === "company/fde/yash")?.path
      || scopes[scopes.length - 1]?.path
      || initialScope

    const drafts: DraftMemoryItem[] = []
    let draftError: string | undefined

    if (memoryResult.status === "fulfilled") {
      const seenTexts = new Set<string>()
      for (const hit of memoryResult.value.hits ?? []) {
        const cleanText = hit.text.trim()
        if (!cleanText || seenTexts.has(cleanText)) continue
        seenTexts.add(cleanText)
        drafts.push({
          id: hit.id,
          text: cleanText,
          occurredAt: hit.occurredAt ?? null,
          source: String(hit.source)
        })
      }
    } else {
      draftError = memoryResult.reason instanceof Error ? memoryResult.reason.message : "Could not load drafts from memory."
    }

    return {
      scopes,
      activeFromScope,
      drafts,
      pendingRequests,
      dbError,
      draftError
    }
  })

export const submitPromotionRequest = createServerFn({ method: "POST" })
  .validator((input: { fromScopeId: string; fromScopePath: string; toScopeId: string; workspaceId: string; originalDraft: string; reviewedFact: string }) => input)
  .handler(async ({ data }): Promise<PromotionRequestDto> => {
    loadWorkspaceEnv()
    const db = await getDb()

    const [agents] = await db.query<[{ id: { id: unknown } }[]]>(
      `SELECT id FROM type::table($table) WHERE scope.path = $path LIMIT 1`,
      { table: T.agent, path: data.fromScopePath }
    )

    let authorId = "fde_bot"
    let authorType: "user" | "agent" = "agent"

    if (agents && agents.length > 0) {
      authorId = String(agents[0].id.id)
    } else {
      const [users] = await db.query<[{ id: { id: unknown } }[]]>(
        `SELECT id FROM type::table($table) LIMIT 1`,
        { table: T.user }
      )
      if (!users || users.length === 0) throw new Error("No valid user or agent author found in database.")
      authorId = String(users[0].id.id)
      authorType = "user"
    }

    return createPromotionRequest(db, {
      fromScope: data.fromScopeId,
      toScope: data.toScopeId,
      originalDraft: data.originalDraft,
      reviewedFact: data.reviewedFact,
      authorId,
      authorType,
      workspace: data.workspaceId
    })
  })

async function resolveReviewerId(): Promise<string> {
  const db = await getDb()
  const [chiru] = await db.query<[{ id: { id: unknown } }[]]>(
    `SELECT id FROM type::table($table) WHERE username = 'chiru' LIMIT 1`,
    { table: T.user }
  )
  if (chiru && chiru.length > 0) return String(chiru[0].id.id)

  const [fallback] = await db.query<[{ id: { id: unknown } }[]]>(
    `SELECT id FROM type::table($table) LIMIT 1`,
    { table: T.user }
  )
  if (!fallback || fallback.length === 0) throw new Error("No reviewer user found in database.")
  return String(fallback[0].id.id)
}

export const approvePendingRequest = createServerFn({ method: "POST" })
  .validator((input: { requestId: string }) => input)
  .handler(async ({ data }): Promise<PromotionRequestDto> => {
    loadWorkspaceEnv()
    const db = await getDb()
    const reviewerId = await resolveReviewerId()
    return approvePromotionRequest(db, data.requestId, reviewerId)
  })

export const rejectPendingRequest = createServerFn({ method: "POST" })
  .validator((input: { requestId: string; reason?: string }) => input)
  .handler(async ({ data }): Promise<PromotionRequestDto> => {
    loadWorkspaceEnv()
    const db = await getDb()
    const reviewerId = await resolveReviewerId()
    return rejectPromotionRequest(db, data.requestId, reviewerId, data.reason)
  })
