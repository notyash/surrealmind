import type { RecordId } from "surrealdb"
import type { AgentRecord } from "./agent.js"
import type { ScopeRecord } from "./scope.js"
import type { UserRecord } from "./user.js"

export type MemoryDraftStatus = "draft" | "promoted" | "retired"

export interface MemoryDraftRecord {
  id: RecordId<"memoryDraft">
  workspace: RecordId<"workspace">
  scope: RecordId<"scope">
  author: RecordId<"user" | "agent">
  rawText: string
  labels?: string[] | null
  status: MemoryDraftStatus
  promotedRequest?: RecordId<"promotionRequest"> | null
  createdAt: Date
  updatedAt: Date
}

export interface HydratedMemoryDraftRecord extends Omit<MemoryDraftRecord, "scope" | "author"> {
  scope: ScopeRecord
  author: UserRecord | AgentRecord
}
