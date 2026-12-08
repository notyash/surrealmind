import { Hono } from "hono"
import type { Surreal } from "surrealdb"
import { createPromotionRequest, getPendingPromotionRequests, type CreatePromotionRequestDto } from "@surrealmind/core"
import { connectDb, type Env } from "../db.js"

export const promotionsRouter = new Hono<{ Bindings: Env }>()

// GET /promotions/pending
promotionsRouter.get("/pending", async (c) => {
  const workspaceId = c.req.query("workspace") || "acme"
  const toScope = c.req.query("toScope")
  const includeChildren = c.req.query("includeChildren") === "true"
  let db: Surreal | null = null

  try {
    db = await connectDb(c.env)
    const requests = await getPendingPromotionRequests(db, workspaceId, toScope, includeChildren)

    return c.json({
      workspace: workspaceId,
      count: requests.length,
      requests
    })
  } catch (err: any) {
    return c.json({ error: err?.message || String(err) }, 500)
  } finally {
    if (db) {
      await db.close().catch(() => {})
    }
  }
})

// POST /promotions (with 1-roundtrip Idempotency Gate)
promotionsRouter.post("/", async (c) => {
  const body = await c.req.json<CreatePromotionRequestDto>().catch(() => null)
  const idempotencyKey = c.req.header("x-idempotency-key") || body?.idempotencyKey

  if (!body || !body.fromScope || !body.toScope || !body.originalDraft || !body.reviewedFact) {
    return c.json({ error: "Missing required fields (fromScope, toScope, originalDraft, reviewedFact)" }, 400)
  }

  let db: Surreal | null = null
  try {
    db = await connectDb(c.env)
    const isAgent = body.authorType === "agent" || body.authorId?.startsWith("agent:")
    const cleanAuthorId = (body.authorId || "system").replace(/^(agent|user):/, "")

    const { promotionRequest: promotion, created } = await createPromotionRequest(db, {
      fromScope: body.fromScope.replace("scope:", ""),
      toScope: body.toScope.replace("scope:", ""),
      originalDraft: body.originalDraft,
      reviewedFact: body.reviewedFact,
      authorId: cleanAuthorId,
      authorType: isAgent ? "agent" : "user",
      workspaceId: (body.workspaceId || "acme").replace("workspace:", ""),
      ...(idempotencyKey ? { idempotencyKey } : {}),
      ...(body.derivedFromId ? { derivedFromId: body.derivedFromId } : {})
    })

    if (!created) c.header("Idempotency-Replayed", "true")
    return c.json({ status: "ok", created, promotion }, created ? 201 : 200)
  } catch (err: any) {
    return c.json({ error: err?.message || String(err) }, 500)
  } finally {
    if (db) {
      await db.close().catch(() => {})
    }
  }
})
