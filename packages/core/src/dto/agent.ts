import type { AgentRecord, HydratedAgentRecord } from "../models/agent.js"
import { toScopeDto, type ScopeDto } from "./scope.js"
import { toWorkspaceDto, type WorkspaceDto } from "./workspace.js"

export interface AgentDto {
  kind: "agent"
  id: string
  name: string
  workspaceId: string
  ownerId: string
  scopeId: string
  model?: string | undefined
  createdAt: string
  isTombstoned: boolean
}

export interface CreateAgentDto {
  name: string
  workspaceId: string
  ownerId: string
  scopeId: string
  model?: string | undefined
}

export function toAgentDto(r: AgentRecord): AgentDto {
  return {
    kind: "agent",
    id: String(r.id.id),
    name: r.name,
    workspaceId: String(r.workspace.id),
    ownerId: String(r.owner.id),
    scopeId: String(r.scope.id),
    model: r.model ?? undefined,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    isTombstoned: Boolean(r.tombstonedAt)
  }
}

export interface HydratedAgentDto extends Omit<AgentDto, "workspaceId" | "scopeId"> {
  workspace: WorkspaceDto
  scope: ScopeDto
}

export function toHydratedAgentDto(r: HydratedAgentRecord): HydratedAgentDto {
  return {
    kind: "agent",
    id: String(r.id.id),
    name: r.name,
    workspace: toWorkspaceDto(r.workspace),
    ownerId: String(r.owner.id),
    scope: toScopeDto(r.scope),
    model: r.model ?? undefined,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    isTombstoned: Boolean(r.tombstonedAt)
  }
}
