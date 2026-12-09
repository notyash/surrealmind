import { RecordId, Surreal } from "surrealdb"
import type { HydratedAgentDto } from "../dto/agent.js"
import type { ScopeDto } from "../dto/scope.js"
import { T } from "../repos/_tables.js"
import { createAgent } from "../repos/agent.js"
import { createScope, fetchScope } from "../repos/scope.js"
import { withRetry } from "../utils/retry.js"
import { whoAmI } from "./memorySetup.js"

export interface ProvisionAgentInput {
  workspaceId: string
  scopeId: string
  ownerId: string
  name: string
  ttlSeconds?: number | undefined
  newChildSlug?: string | undefined
}

export interface ProvisionAgentResult {
  agent: HydratedAgentDto
  scope: ScopeDto
  createdScope: boolean
  keyId: string
  apiKey: string
  validUntil: string | null
  grants: {
    readScopes: string[]
    writeScopes: string[]
  }
}

/**
 * Builds the upward read-inheritance chain for a scope path (e.g.
 * `"company/devex/chiru"` -> `["company", "company/devex", "company/devex/chiru"]`).
 */
export function buildReadScopeChain(scopePath: string): string[] {
  const parts = scopePath.split("/").map((p) => p.trim()).filter(Boolean)
  return parts.map((_, idx) => parts.slice(0, idx + 1).join("/"))
}

/**
 * Resolves (or creates a child) scope, registers it in Agent Memory if absent,
 * persists the agent record in SurrealDB, and mints a least-privilege API key.
 * Rolls back newly created SurrealDB records if key minting fails.
 */
export async function provisionAgent(db: Surreal, input: ProvisionAgentInput): Promise<ProvisionAgentResult> {
  const trimmedName = input.name.trim()
  if (!trimmedName) throw new Error("Agent name is required.")

  const parentScope = await fetchScope(db, input.scopeId)
  if (!parentScope || parentScope.isTombstoned) throw new Error(`Scope not found: ${input.scopeId}`)
  if (parentScope.workspaceId !== input.workspaceId) {
    throw new Error(`Scope '${parentScope.path}' does not belong to workspace '${input.workspaceId}'.`)
  }

  const { memory: adminMemory } = await whoAmI("ADMIN_KEY")

  let targetScope: ScopeDto = parentScope
  let createdScopeRecord = false
  const cleanChildSlug = input.newChildSlug?.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "")

  if (cleanChildSlug) {
    const childPath = `${parentScope.path}/${cleanChildSlug}`
    targetScope = await createScope(db, {
      name: `${cleanChildSlug} Scope`,
      path: childPath,
      workspaceId: input.workspaceId,
      parentScopeId: parentScope.id
    })
    createdScopeRecord = true
  }

  let agent: HydratedAgentDto | null = null

  try {
    const registeredScopes = await withRetry(() => adminMemory.scopes.listAll())
    const activePaths = new Set(registeredScopes.map((s) => s.path.replace(/\/+$/, "")))
    if (!activePaths.has(targetScope.path)) {
      await withRetry(() => adminMemory.scopes.register({ path: targetScope.path }))
    }

    agent = await createAgent(db, {
      name: trimmedName,
      workspaceId: input.workspaceId,
      ownerId: input.ownerId.trim(),
      scopeId: targetScope.id
    })

    const readScopes = buildReadScopeChain(targetScope.path)
    const writeScopes = [targetScope.path]
    const keyName = `${input.workspaceId}-${agent.id}`

    const minted = await withRetry(() =>
      adminMemory.keys.create({
        name: keyName,
        grants: {
          "memory:read": readScopes,
          "memory:write": writeScopes
        },
        ...(input.ttlSeconds && input.ttlSeconds > 0 ? { ttlSeconds: input.ttlSeconds } : {})
      })
    )

    return {
      agent,
      scope: targetScope,
      createdScope: createdScopeRecord,
      keyId: minted.id,
      apiKey: minted.key,
      validUntil: minted.validUntil ?? null,
      grants: {
        readScopes,
        writeScopes
      }
    }
  } catch (err: unknown) {
    if (agent) {
      await db.delete(new RecordId(T.agent, agent.id)).catch(() => {})
    }
    if (createdScopeRecord) {
      await db.query(`DELETE parentOf WHERE out = $scopeId; DELETE $scopeId;`, {
        scopeId: new RecordId(T.scope, targetScope.id)
      }).catch(() => {})
    }
    throw err
  }
}
