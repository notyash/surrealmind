import { Surreal } from "surrealdb"
import type { PromotionRequestDto } from "../dto/promotionRequest.js"
import { createDerivedFromEdge, fetchPromotionRequest, updatePromotionStatus } from "../repos/promotionRequest.js"
import { retireMatchingMemoryDrafts } from "../repos/memoryDraft.js"
import { whoAmI } from "./memorySetup.js"
import { Provenance } from "../utils/provenance.js"
import { withRetry } from "../utils/retry.js"

export async function approvePromotionRequest(db: Surreal, requestId: string, reviewerId: string): Promise<PromotionRequestDto> {
  const { memory: adminMemory } = await whoAmI("ADMIN_KEY")
  const request = await fetchPromotionRequest(db, requestId)
  if (!request || request.status !== "pending") throw new Error("This request cannot be promoted.")

  const labels = Provenance.forApproval({
    requestId: request.id,
    fromScope: request.fromScope.path,
    toScope: request.toScope.path,
    authorType: request.author.kind,
    authorId: request.author.id,
    reviewedBy: reviewerId,
    workspaceId: request.workspace.id,
    derivedFromId: request.derivedFromId ?? undefined
  })

  await withRetry(() => adminMemory.remember(request.reviewedFact, {
    scopes: request.toScope.path,
    labels
  }))

  if (request.originalDraft) {
    const draftText = request.originalDraft
    await withRetry(() => adminMemory.forget(draftText, { purge: true }))
    await retireMatchingMemoryDrafts(db, {
      workspaceId: request.workspace.id,
      fromScopeId: request.fromScope.id,
      rawText: draftText,
      promotedRequestId: request.id
    })
  }

  const updatedRequest = await updatePromotionStatus(db, request.id, "approved", reviewerId)
  if (!updatedRequest) throw new Error("Failed to update promotion status.")

  if (request.derivedFromId) await createDerivedFromEdge(db, request.id, request.derivedFromId)

  return updatedRequest
}