import type { RecordId } from "surrealdb"
import type { ScopeRecord } from "./scope.js"
import type { WorkspaceRecord } from "./workspace.js"

export interface AgentRecord {
  id: RecordId<"agent">
  name: string
  workspace: RecordId<"workspace">
  owner: RecordId<"user">
  scope: RecordId<"scope">
  model?: string
  createdAt: Date
  tombstonedAt?: Date | null
}

export interface HydratedAgentRecord extends Omit<AgentRecord, "workspace" | "scope"> {
  workspace: WorkspaceRecord
  scope: ScopeRecord
}
