import { RecordId, Surreal } from "surrealdb"
import { T } from "./_tables.js"
import { toPromotionRequestDto, type CreatePromotionRequestDto, type PromotionRequestDto } from "../dto/promotionRequest.js"
import type { HydratedPromotionRequestRecord, PromotionStatus } from "../models/promotionRequest.js"

export interface CreatePromotionRequestResult {
  promotionRequest: PromotionRequestDto
  created: boolean
}

interface CreatePromotionQueryResult {
  record: HydratedPromotionRequestRecord | null
  created: boolean
}

export async function createPromotionRequest(db: Surreal, request: CreatePromotionRequestDto): Promise<CreatePromotionRequestResult> {
  const authorId = request.authorType === "agent"
    ? new RecordId(T.agent, request.authorId)
    : new RecordId(T.user, request.authorId)

  const query = `
    LET $existing = IF $idempotencyKey != NONE
      THEN (SELECT * FROM ONLY type::table($table) WHERE workspace = $workspace AND idempotencyKey = $idempotencyKey LIMIT 1 FETCH fromScope, toScope, author, workspace)
      ELSE NONE
    END;

    LET $created = IF $existing == NONE
      THEN (
        SELECT * FROM ONLY (
          CREATE ONLY type::table($table) CONTENT {
            fromScope: $fromScope,
            toScope: $toScope,
            originalDraft: $originalDraft,
            reviewedFact: $reviewedFact,
            author: $author,
            workspace: $workspace,
            idempotencyKey: $idempotencyKey
          } RETURN AFTER
        ) FETCH fromScope, toScope, author, workspace
      )
      ELSE NONE
    END;

    {
      record: IF $existing != NONE THEN $existing ELSE $created END,
      created: $existing == NONE
    };
  `

  const results = await db.query<[unknown, unknown, CreatePromotionQueryResult | null]>(query, {
    table: T.promotionRequest,
    fromScope: new RecordId(T.scope, request.fromScope),
    toScope: new RecordId(T.scope, request.toScope),
    originalDraft: request.originalDraft ?? undefined,
    reviewedFact: request.reviewedFact,
    author: authorId,
    workspace: new RecordId(T.workspace, request.workspaceId),
    idempotencyKey: request.idempotencyKey ?? undefined
  })

  const queryResult = results[results.length - 1] as CreatePromotionQueryResult | null
  if (!queryResult?.record) throw new Error("Failed to create promotion request")

  if (queryResult.created && request.derivedFromId) {
    await createDerivedFromEdge(db, String(queryResult.record.id.id), request.derivedFromId)
  }

  return {
    promotionRequest: toPromotionRequestDto(queryResult.record, request.derivedFromId),
    created: queryResult.created
  }
}

export async function fetchPromotionRequest(db: Surreal, requestId: string): Promise<PromotionRequestDto | null> {
  const recordId = new RecordId(T.promotionRequest, requestId)
  const query = `SELECT * FROM ONLY $id FETCH fromScope, toScope, author, workspace`

  const [promotionRequest] = await db.query<[HydratedPromotionRequestRecord | null]>(query, { id: recordId })
  if (!promotionRequest) return null

  return toPromotionRequestDto(promotionRequest)
}

export async function getPendingPromotionRequests(db: Surreal, workspaceId: string, toScopeId?: string | undefined, includeChildren: boolean = false): Promise<PromotionRequestDto[]> {
  const scopeFilter = !toScopeId
    ? ""
    : includeChildren
      ? "AND toScope IN $toScopeId.{..+collect+inclusive}->parentOf->scope"
      : "AND toScope = $toScopeId"

  const query = `
    SELECT * FROM type::table($table)
    WHERE workspace = $workspace
      AND status = "pending"
      ${scopeFilter}
    ORDER BY requestedAt DESC
    FETCH fromScope, toScope, author, workspace
  `

  const [promotionRequests] = await db.query<[HydratedPromotionRequestRecord[]]>(query, {
    table: T.promotionRequest,
    workspace: new RecordId(T.workspace, workspaceId),
    toScopeId: toScopeId ? new RecordId(T.scope, toScopeId) : undefined
  })

  return (promotionRequests ?? []).map((req) => toPromotionRequestDto(req))
}

export async function getPromotionHistory(db: Surreal, workspaceId: string, limit: number = 25): Promise<PromotionRequestDto[]> {
  const query = `
    SELECT * FROM type::table($table)
    WHERE workspace = $workspace
      AND status != "pending"
    ORDER BY reviewedAt DESC, requestedAt DESC
    LIMIT $limit
    FETCH fromScope, toScope, author, workspace
  `

  const [promotionRequests] = await db.query<[HydratedPromotionRequestRecord[]]>(query, {
    table: T.promotionRequest,
    workspace: new RecordId(T.workspace, workspaceId),
    limit
  })

  return (promotionRequests ?? []).map((req) => toPromotionRequestDto(req))
}

export async function updatePromotionStatus(db: Surreal, requestId: string, status: PromotionStatus, reviewedBy: string, rejectionReason?: string) : Promise<PromotionRequestDto | null> {
  const query = `
  SELECT * FROM ONLY (
    UPDATE ONLY $requestId
    SET status = $status,
        reviewedBy = $reviewedBy,
        reviewedAt = time::now(),
        rejectionReason = IF $reason != NONE THEN $reason ELSE NONE END
    RETURN AFTER
  ) FETCH fromScope, toScope, author, workspace
  `

  const [promotionRequest] = await db.query<[HydratedPromotionRequestRecord | null]>(query, {
    requestId: new RecordId(T.promotionRequest, requestId),
    status,
    reviewedBy: new RecordId(T.user, reviewedBy),
    reason: rejectionReason ?? undefined
  })

  if (!promotionRequest) return null
  return toPromotionRequestDto(promotionRequest)
}

export async function createDerivedFromEdge(db: Surreal, childRequestId: string, parentRequestId: string): Promise<string> {
  const edge = await db.relate<{ id: RecordId }>(
    new RecordId(T.promotionRequest, childRequestId),
    T.derivedFrom,
    new RecordId(T.promotionRequest, parentRequestId)
  )

  if (!edge) { throw new Error("Failed to create derivedFrom edge")}

  return String(edge.id.id)
}