export interface StagedProvenanceParams {
  authorType: "user" | "agent"
  authorId: string
  workspaceId: string
}

export interface ApprovedProvenanceParams {
  requestId: string
  fromScope: string
  toScope: string
  authorType: "user" | "agent"
  authorId: string
  reviewedBy: string
  workspaceId: string
  derivedFromId?: string | undefined
}

export interface RejectedProvenanceParams {
  requestId: string
  reviewedBy: string
  reason?: string | undefined
}

export function createStagedProvenance(params: StagedProvenanceParams): string[] {
  return [
    "status=staged",
    `authorType=${params.authorType}`,
    `authorId=${params.authorId}`,
    `workspaceId=${params.workspaceId}`,
    `createdAt=${new Date().toISOString()}`
  ]
}

export function createApprovedProvenance(params: ApprovedProvenanceParams): string[] {
  const labels = [
    "status=promoted",
    "origin=promotion",
    `requestId=${params.requestId}`,
    `promotedFrom=${params.fromScope}`,
    `promotedTo=${params.toScope}`,
    `authorType=${params.authorType}`,
    `authorId=${params.authorId}`,
    `reviewedBy=${params.reviewedBy}`,
    `workspaceId=${params.workspaceId}`,
    `promotedAt=${new Date().toISOString()}`
  ]

  if (params.derivedFromId) {
    labels.push(`derivedFrom=${params.derivedFromId}`)
  }

  return labels
}

export function createRejectedProvenance(params: RejectedProvenanceParams): string[] {
  const labels = [
    "status=rejected",
    `requestId=${params.requestId}`,
    `reviewedBy=${params.reviewedBy}`,
    `rejectedAt=${new Date().toISOString()}`
  ]

  if (params.reason) {
    labels.push(`rejectionReason=${params.reason}`)
  }

  return labels
}

export const Provenance = {
  forStaging: createStagedProvenance,
  forApproval: createApprovedProvenance,
  forRejection: createRejectedProvenance
}
