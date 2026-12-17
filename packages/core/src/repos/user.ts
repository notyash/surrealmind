import { RecordId, Surreal } from "surrealdb"
import { toUserDto, type UserDto } from "../dto/user.js"
import type { UserRecord } from "../models/user.js"

/**
 * Returns active users belonging to a workspace (either owner or memberOf edge).
 */
export async function getWorkspaceUsers(db: Surreal, workspaceId: string): Promise<UserDto[]> {
  const query = `
    SELECT * FROM user
    WHERE id IN (SELECT VALUE owner FROM $workspace)
       OR id IN (SELECT VALUE in FROM memberOf WHERE out = $workspace)
    ORDER BY username ASC
  `

  const [rows] = await db.query<[UserRecord[]]>(query, {
    workspace: new RecordId("workspace", workspaceId)
  })

  return (rows ?? []).map((row) => toUserDto(row))
}
