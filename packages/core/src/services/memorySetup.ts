import { AgentMemory } from "@surrealdb/memory"
import { setGlobalDispatcher, Agent } from "undici"
import { getMemoryConfig, requireEnv } from "../utils/config.js"
import { withRetry } from "../utils/retry.js"

const globalAgent = new Agent({
  connect: {
    timeout: 30_000
  }
})
setGlobalDispatcher(globalAgent)

export type RoleKeyEnv = "ADMIN_KEY" | string

export type WhoAmIJson = {
  apiKey: string
  delegatedPrincipalId?: string | null
  displayName: string
  effectiveGrants: {
    [key: string]: string[]
  }
  grants: {
    [key: string]: string[]
  }
  kind: string
  principalId: string
  tokenGrants?: {
    [key: string]: string[]
  } | null
}

export type WhoAmI = {
  memory: AgentMemory
  info: WhoAmIJson
}

export function createMemoryClient(apiKey: string): AgentMemory {
  const { endpoint, context } = getMemoryConfig()
  return new AgentMemory({
    endpoint,
    context,
    apiKey
  })
}

export async function whoAmI(apiKey: RoleKeyEnv = "ADMIN_KEY"): Promise<WhoAmI> {
  const memory = createMemoryClient(requireEnv(apiKey))
  const me = await withRetry(() => memory.whoami(), 2, 1000)
  if (!me) throw new Error(`Failed to authenticate with key: ${apiKey}`)
  console.log(`Principal: ${me.displayName} | Role: ${apiKey} connected!`)
  return {
    memory,
    info: { apiKey, ...me }
  }
}