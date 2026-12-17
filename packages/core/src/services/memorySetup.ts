import { AgentMemory } from "@surrealdb/memory"
import { getMemoryConfig, requireEnv } from "../utils/config.js"

export type WhoAmIJson = Awaited<ReturnType<AgentMemory["whoami"]>>

/**
 * Initializes an `AgentMemory` client for the given API key (defaults to `ADMIN_KEY`).
 */
export function createMemoryClient(apiKey: string = requireEnv("ADMIN_KEY")): AgentMemory {
  const { endpoint, context } = getMemoryConfig()
  return new AgentMemory({
    endpoint,
    context,
    apiKey
  })
}

/**
 * Fetches the authenticated principal identity and grants for an `AgentMemory` client.
 */
export async function whoAmI(memory: AgentMemory): Promise<WhoAmIJson> {
  const me = await memory.whoami()
  if (!me) throw new Error("Failed to authenticate with Agent Memory key.")
  return me
}