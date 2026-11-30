import { RecordId, Surreal } from "surrealdb"
import { T } from "./_tables.js"
import { toPromotionRequestDto, type CreatePromotionRequestDto, type PromotionRequestDto } from "../dto/promotionRequest.js"
import type { HydratedPromotionRequestRecord, PromotionStatus } from "../models/promotionRequest.js"

export async function createPromotionRequest(db: Surreal, request: CreatePromotionRequestDto): Promise<PromotionRequestDto> {
  const authorId = request.authorType === "agent"
    ? new RecordId(T.agent, request.authorId)
    : new RecordId(T.user, request.authorId)

  const query = `
    SELECT * FROM ONLY (
      CREATE ONLY type::table($table) CONTENT {
        fromScope: $fromScope,
        toScope: $toScope,
        originalDraft: $originalDraft,
        reviewedFact: $reviewedFact,
        author: $author,
        workspace: $workspace
      } RETURN AFTER
    ) FETCH fromScope, toScope, author, workspace
  `

  const [promotionRequest] = await db.query<[HydratedPromotionRequestRecord | null]>(query, {
    table: T.promotionRequest,
    fromScope: new RecordId(T.scope, request.fromScope),
    toScope: new RecordId(T.scope, request.toScope),
    originalDraft: request.originalDraft,
    reviewedFact: request.reviewedFact,
    author: authorId,
    workspace: new RecordId(T.workspace, request.workspace)
  })

  if (!promotionRequest) {
    throw new Error("Failed to create promotion request")
  }

  if (request.derivedFromId) {
    await createDerivedFromEdge(db, String(promotionRequest.id.id), request.derivedFromId)
  }

  return toPromotionRequestDto(promotionRequest, request.derivedFromId)
}

export async function fetchPromotionRequest(db: Surreal, requestId: string): Promise<PromotionRequestDto | null> {
  const recordId = new RecordId(T.promotionRequest, requestId)
  const query = `SELECT * FROM ONLY $id FETCH fromScope, toScope, author, workspace`

  const [promotionRequest] = await db.query<[HydratedPromotionRequestRecord | null]>(query, { id: recordId })
  if (!promotionRequest) return null

  return toPromotionRequestDto(promotionRequest)
}

export async function getPendingPromotionRequests(db: Surreal, workspaceId: string, toScopeId: string, includeChildren: boolean = false): Promise<PromotionRequestDto[]> {
  const scopeCondition = includeChildren
    ? "toScope IN $toScopeId.{..+collect+inclusive}->parentOf->scope"
    : "toScope = $toScopeId"

  const query = `
    SELECT * FROM type::table($table)
    WHERE workspace = $workspace
      AND status = "pending"
      AND ${scopeCondition}
    FETCH fromScope, toScope, author, workspace
  `

  const [promotionRequests] = await db.query<[HydratedPromotionRequestRecord[]]>(query, {
    table: T.promotionRequest,
    workspace: new RecordId(T.workspace, workspaceId),
    toScopeId: new RecordId(T.scope, toScopeId)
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