import type { HydratedPromotionRequestRecord, PromotionStatus } from "../models/promotionRequest.js"
import { type ScopeDto, toScopeDto } from "./scope.js"
import { type WorkspaceDto, toWorkspaceDto } from "./workspace.js"
import { type UserDto, toUserDto } from "./user.js"
import { type AgentDto, toAgentDto } from "./agent.js"
import type { AgentRecord } from "../models/agent.js"

export interface PromotionRequestDto {
  id: string
  fromScope: ScopeDto
  toScope: ScopeDto
  author: UserDto | AgentDto
  workspace: WorkspaceDto
  originalDraft?: string | undefined
  reviewedFact: string
  status: PromotionStatus
  requestedAt: string
  reviewedBy?: string | undefined
  reviewedAt?: string | undefined
  rejectionReason?: string | undefined
  derivedFromId?: string | undefined
}

export interface CreatePromotionRequestDto {
  fromScope: string
  toScope: string
  originalDraft?: string | undefined
  reviewedFact: string
  authorId: string
  authorType: "user" | "agent"
  workspaceId: string
  idempotencyKey?: string | undefined
  derivedFromId?: string | undefined
}

export interface PromotionResult {
  sessionId: string
  turnId?: string | undefined
  promotedToScope: string
  provenanceLabels: string[]
}

function isAgentRecord(author: HydratedPromotionRequestRecord["author"]): author is AgentRecord {
  return "scope" in author
}

export function toPromotionRequestDto(r: HydratedPromotionRequestRecord, derivedFromId?: string): PromotionRequestDto {
  const authorDto = isAgentRecord(r.author) ? toAgentDto(r.author) : toUserDto(r.author)

  return {
    id: String(r.id.id),
    fromScope: toScopeDto(r.fromScope),
    toScope: toScopeDto(r.toScope),
    author: authorDto,
    workspace: toWorkspaceDto(r.workspace),
    originalDraft: r.originalDraft ?? undefined,
    reviewedFact: r.reviewedFact,
    status: r.status,
    requestedAt: r.requestedAt instanceof Date ? r.requestedAt.toISOString() : String(r.requestedAt),
    reviewedBy: r.reviewedBy ? String(r.reviewedBy.id) : undefined,
    reviewedAt: r.reviewedAt instanceof Date ? r.reviewedAt.toISOString() : (r.reviewedAt ? String(r.reviewedAt) : undefined),
    rejectionReason: r.rejectionReason ?? undefined,
    derivedFromId
  }
}
