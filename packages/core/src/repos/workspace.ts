import { Surreal } from "surrealdb"
import { T } from "./_tables.js"
import { toWorkspaceDto, type WorkspaceDto } from "../dto/workspace.js"
import type { WorkspaceRecord } from "../models/workspace.js"

export async function getWorkspaces(db: Surreal): Promise<WorkspaceDto[]> {
  const query = `
    SELECT * FROM type::table($table)
    ORDER BY name ASC
  `

  const [rawWorkspaces] = await db.query<[WorkspaceRecord[]]>(query, { table: T.workspace })
  return (rawWorkspaces ?? []).map((row) => toWorkspaceDto(row))
}
