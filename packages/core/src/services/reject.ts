import { Surreal } from "surrealdb"
import type { PromotionRequestDto } from "../dto/promotionRequest.js"
import { fetchPromotionRequest, updatePromotionStatus } from "../repos/promotionRequest.js"

export async function rejectPromotionRequest(db: Surreal, requestId: string, reviewerId: string, rejectionReason?: string): Promise<PromotionRequestDto> {
  const request = await fetchPromotionRequest(db, requestId)
  if (!request || request.status !== "pending") throw new Error("This request cannot be rejected.")

  const reason = rejectionReason?.trim() || "A rejection reason wasn't provided."
  const updatedRequest = await updatePromotionStatus(db, request.id, "rejected", reviewerId, reason)
  if (!updatedRequest) throw new Error("Failed to reject the request.")

  return updatedRequest
}
