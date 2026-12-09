import type { AgentRecord } from "../models/agent.js"
import type { HydratedMemoryDraftRecord, MemoryDraftStatus } from "../models/memoryDraft.js"
import { toAgentDto, type AgentDto } from "./agent.js"
import { toScopeDto, type ScopeDto } from "./scope.js"
import { toUserDto, type UserDto } from "./user.js"

export interface MemoryDraftDto {
  id: string
  workspaceId: string
  scope: ScopeDto
  author: UserDto | AgentDto
  rawText: string
  labels: string[]
  status: MemoryDraftStatus
  promotedRequestId?: string | undefined
  createdAt: string
  updatedAt: string
}

export interface CreateMemoryDraftDto {
  workspaceId: string
  scopeId: string
  authorId: string
  authorType: "user" | "agent"
  rawText: string
  labels?: string[] | undefined
}

export interface MemoryDraftPageDto {
  items: MemoryDraftDto[]
  nextCursor: string | null
  hasMore: boolean
}

function isAgentAuthor(author: HydratedMemoryDraftRecord["author"]): author is AgentRecord {
  return "scope" in author
}

export function toMemoryDraftDto(r: HydratedMemoryDraftRecord): MemoryDraftDto {
  const authorDto = isAgentAuthor(r.author) ? toAgentDto(r.author) : toUserDto(r.author)

  return {
    id: String(r.id.id),
    workspaceId: String(r.workspace.id),
    scope: toScopeDto(r.scope),
    author: authorDto,
    rawText: r.rawText,
    labels: r.labels ?? [],
    status: r.status,
    promotedRequestId: r.promotedRequest ? String(r.promotedRequest.id) : undefined,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt)
  }
}
