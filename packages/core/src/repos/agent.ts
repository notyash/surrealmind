import { RecordId, Surreal } from "surrealdb"
import { T } from "./_tables.js"
import { toHydratedAgentDto, type CreateAgentDto, type HydratedAgentDto } from "../dto/agent.js"
import type { HydratedAgentRecord } from "../models/agent.js"

export async function createAgent(db: Surreal, input: CreateAgentDto): Promise<HydratedAgentDto> {
  const query = `
    SELECT * FROM ONLY (
      CREATE ONLY type::table($table) CONTENT {
        name: $name,
        workspace: $workspace,
        owner: $owner,
        scope: $scope
      } RETURN AFTER
    ) FETCH workspace, scope
  `

  const [agent] = await db.query<[HydratedAgentRecord | null]>(query, {
    table: T.agent,
    name: input.name,
    workspace: new RecordId(T.workspace, input.workspaceId),
    owner: new RecordId(T.user, input.ownerId),
    scope: new RecordId(T.scope, input.scopeId)
  })

  if (!agent) throw new Error("Failed to create agent")
  return toHydratedAgentDto(agent)
}

export async function fetchAgent(db: Surreal, agentId: string): Promise<HydratedAgentDto | null> {
  const query = `SELECT * FROM ONLY $id FETCH workspace, scope`
  const [agent] = await db.query<[HydratedAgentRecord | null]>(query, { id: new RecordId(T.agent, agentId) })
  if (!agent) return null
  return toHydratedAgentDto(agent)
}

export async function getWorkspaceAgents(db: Surreal, workspaceId: string): Promise<HydratedAgentDto[]> {
  const query = `
    SELECT * FROM type::table($table)
    WHERE workspace = $workspace
      AND tombstonedAt = NONE
    ORDER BY name ASC
    FETCH workspace, scope
  `

  const [agents] = await db.query<[HydratedAgentRecord[]]>(query, {
    table: T.agent,
    workspace: new RecordId(T.workspace, workspaceId)
  })

  return (agents ?? []).map((row) => toHydratedAgentDto(row))
}
