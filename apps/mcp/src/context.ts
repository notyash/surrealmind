import type { Surreal } from "surrealdb"
import type { AgentMemory } from "@surrealdb/memory"
import { fetchAgent, getDb, requireEnv, type HydratedAgentDto } from "@surrealmind/core"
import { createMemoryClient, whoAmI } from "@surrealmind/core/memory"

export interface AgentContext {
  db: Surreal
  memory: AgentMemory
  agent: HydratedAgentDto
  readScopes: string[]
}

export async function initAgentContext(): Promise<AgentContext> {
  const db = await getDb()
  const agentId = requireEnv("SURREALMIND_AGENT_ID")
  const memoryKey = requireEnv("AGENT_MEMORY_KEY")

  const agent = await fetchAgent(db, agentId)
  if (!agent || agent.isTombstoned) throw new Error(`Agent not found or tombstoned: ${agentId}`)

  const memory = createMemoryClient(memoryKey)
  const identity = await whoAmI(memory)
  const readScopes = identity.effectiveGrants?.["memory:read"] ?? [agent.scope.path]
  return { db, memory, agent, readScopes }
}
