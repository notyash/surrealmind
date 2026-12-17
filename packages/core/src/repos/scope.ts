import { RecordId, Surreal } from "surrealdb"
import { T } from "./_tables.js"
import { toScopeDto, type ScopeDto } from "../dto/scope.js"
import type { ScopeRecord } from "../models/scope.js"

export interface CreateScopeInput {
  name: string
  path: string
  workspaceId: string
  parentScopeId?: string | undefined
}

export async function getWorkspaceScopes(db: Surreal, workspaceId: string): Promise<ScopeDto[]> {
  const query = `
    SELECT * FROM type::table($table)
    WHERE workspace = $workspace
      AND tombstonedAt = NONE
    ORDER BY path ASC
  `

  const [rawScopes] = await db.query<[ScopeRecord[]]>(query, {
    table: T.scope,
    workspace: new RecordId(T.workspace, workspaceId)
  })

  return (rawScopes ?? []).map((row) => toScopeDto(row))
}

export async function fetchScope(db: Surreal, scopeId: string): Promise<ScopeDto | null> {
  const query = `SELECT * FROM ONLY $id`
  const [scope] = await db.query<[ScopeRecord | null]>(query, {
    id: new RecordId(T.scope, scopeId)
  })

  if (!scope) return null
  return toScopeDto(scope)
}

export async function createScope(db: Surreal, input: CreateScopeInput): Promise<ScopeDto> {
  const normalizedPath = input.path.trim().toLowerCase().replace(/^\/+|\/+$/g, "")
  if (!normalizedPath) throw new Error("Scope path cannot be empty.")

  const query = `
    CREATE ONLY type::table($table) CONTENT {
      name: $name,
      path: $path,
      workspace: $workspace
    } RETURN AFTER
  `

  const [created] = await db.query<[ScopeRecord | null]>(query, {
    table: T.scope,
    name: input.name.trim(),
    path: normalizedPath,
    workspace: new RecordId(T.workspace, input.workspaceId)
  })

  if (!created) throw new Error("Failed to create scope.")

  if (input.parentScopeId) {
    await db.relate(
      new RecordId(T.scope, input.parentScopeId),
      T.parentOf,
      created.id
    )
  }

  return toScopeDto(created)
}
