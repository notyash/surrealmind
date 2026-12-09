import { RecordId, Surreal } from "surrealdb"
import { T } from "./_tables.js"
import {
  toMemoryDraftDto,
  type CreateMemoryDraftDto,
  type MemoryDraftDto,
  type MemoryDraftPageDto
} from "../dto/memoryDraft.js"
import type { HydratedMemoryDraftRecord } from "../models/memoryDraft.js"

export interface GetScopeMemoryDraftsPageOptions {
  workspaceId: string
  scopeId: string
  search?: string | undefined
  limit?: number | undefined
  cursor?: string | undefined
}

export interface RetireMemoryDraftsOptions {
  workspaceId: string
  fromScopeId: string
  rawText: string
  promotedRequestId: string
}

function encodeCursor(createdAt: string, id: string): string {
  return `${createdAt}|${id}`
}

function decodeCursor(cursor: string): { createdAt: string; id: string } | null {
  const sep = cursor.indexOf("|")
  if (sep <= 0) return null
  const createdAt = cursor.slice(0, sep).trim()
  const id = cursor.slice(sep + 1).trim()
  if (!createdAt || !id) return null
  return { createdAt, id }
}

/**
 * Inserts a verbatim draft pointer into SurrealDB (`memoryDraft`) for fast scope browsing.
 */
export async function createMemoryDraft(db: Surreal, input: CreateMemoryDraftDto): Promise<MemoryDraftDto> {
  const authorRecord = input.authorType === "agent"
    ? new RecordId(T.agent, input.authorId)
    : new RecordId(T.user, input.authorId)

  const query = `
    SELECT * FROM ONLY (
      CREATE ONLY type::table($table) CONTENT {
        workspace: $workspace,
        scope: $scope,
        author: $author,
        rawText: $rawText,
        labels: $labels
      } RETURN AFTER
    ) FETCH scope, author
  `

  const [created] = await db.query<[HydratedMemoryDraftRecord | null]>(query, {
    table: T.memoryDraft,
    workspace: new RecordId(T.workspace, input.workspaceId),
    scope: new RecordId(T.scope, input.scopeId),
    author: authorRecord,
    rawText: input.rawText.trim(),
    labels: input.labels && input.labels.length > 0 ? input.labels : undefined
  })

  if (!created) throw new Error("Failed to create memory draft.")
  return toMemoryDraftDto(created)
}

/**
 * Returns one page of active drafts for a scope ordered newest-first, using
 * keyset cursor pagination on `(createdAt, id)`.
 */
export async function getScopeMemoryDraftsPage(
  db: Surreal,
  options: GetScopeMemoryDraftsPageOptions
): Promise<MemoryDraftPageDto> {
  const pageSize = Math.min(Math.max(options.limit ?? 50, 1), 100)
  const cleanSearch = options.search?.trim().toLowerCase() || undefined
  const parsedCursor = options.cursor ? decodeCursor(options.cursor) : null

  const conditions = [
    "workspace = $workspace",
    "scope = $scope",
    'status = "draft"'
  ]

  if (cleanSearch) {
    conditions.push("string::lowercase(rawText) CONTAINS $search")
  }

  if (parsedCursor) {
    conditions.push("(createdAt < type::datetime($cursorTime) OR (createdAt = type::datetime($cursorTime) AND id < $cursorId))")
  }

  const query = `
    SELECT * FROM type::table($table)
    WHERE ${conditions.join(" AND ")}
    ORDER BY createdAt DESC, id DESC
    LIMIT $fetchLimit
    FETCH scope, author
  `

  const [rows] = await db.query<[HydratedMemoryDraftRecord[]]>(query, {
    table: T.memoryDraft,
    workspace: new RecordId(T.workspace, options.workspaceId),
    scope: new RecordId(T.scope, options.scopeId),
    ...(cleanSearch ? { search: cleanSearch } : {}),
    ...(parsedCursor ? {
      cursorTime: parsedCursor.createdAt,
      cursorId: new RecordId(T.memoryDraft, parsedCursor.id)
    } : {}),
    fetchLimit: pageSize + 1
  })

  const all = rows ?? []
  const hasMore = all.length > pageSize
  const pageRows = hasMore ? all.slice(0, pageSize) : all
  const items = pageRows.map((row) => toMemoryDraftDto(row))
  const last = items[items.length - 1]
  const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null

  return { items, nextCursor, hasMore }
}

/**
 * Marks matching active drafts in the source scope as promoted after approval.
 */
export async function retireMatchingMemoryDrafts(db: Surreal, options: RetireMemoryDraftsOptions): Promise<number> {
  const query = `
    UPDATE type::table($table)
    SET status = "promoted",
        promotedRequest = $promotedRequest
    WHERE workspace = $workspace
      AND scope = $scope
      AND status = "draft"
      AND rawText = $rawText
    RETURN AFTER
  `

  const [updated] = await db.query<[unknown[]]>(query, {
    table: T.memoryDraft,
    workspace: new RecordId(T.workspace, options.workspaceId),
    scope: new RecordId(T.scope, options.fromScopeId),
    rawText: options.rawText.trim(),
    promotedRequest: new RecordId(T.promotionRequest, options.promotedRequestId)
  })

  return (updated ?? []).length
}
