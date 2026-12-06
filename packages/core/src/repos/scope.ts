import { RecordId, Surreal } from "surrealdb"
import { T } from "./_tables.js"
import { toScopeDto, type ScopeDto } from "../dto/scope.js"
import type { ScopeRecord } from "../models/scope.js"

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
