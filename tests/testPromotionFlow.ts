import { Surreal, RecordId } from "surrealdb"
import { getDb, closeDb } from "../packages/core/src/utils/surrealdb.js"
import { createMemoryClient, whoAmI } from "../packages/core/src/services/memorySetup.js"
import { createPromotionRequest, getPendingPromotionRequests } from "../packages/core/src/repos/promotionRequest.js"
import { approvePromotionRequest } from "../packages/core/src/services/approve.js"
import { rejectPromotionRequest } from "../packages/core/src/services/reject.js"
import { T } from "../packages/core/src/repos/_tables.js"

export default async function runPromotionFlowTest(): Promise<void> {
  console.log("\n==================================================")
  console.log("🚀 Starting SurrealMind End-to-End Promotion Test")
  console.log("==================================================\n")

  const db: Surreal = await getDb()
  const adminMemory = createMemoryClient()
  await whoAmI(adminMemory)

  console.log("Step 1: Ensuring Hierarchical Memory Scopes Exist...")
  const testScopes = [
    "company",
    "company/devex",
    "company/devex/chiru",
    "company/fde",
    "company/fde/yash"
  ]

  const existingScopes = (await adminMemory.scopes.listAll()).map((s: { path: string }) => s.path.replace(/\/+$/, ""))

  for (const path of testScopes) {
    if (!existingScopes.includes(path)) {
      await adminMemory.scopes.register({ path })
      console.log(`  ✓ Memory scope registered: ${path}`)
    } else {
      console.log(`  ✓ Memory scope already active: ${path}`)
    }
  }

  console.log("\nStep 2: Provisioning Test Graph Entities in SurrealDB...")
  await db.query(`
    UPSERT user:tobie SET
      username = 'tobie',
      email = 'tobie@surrealdb.com',
      passwordHash = crypto::argon2::generate('ceoSecret123'),
      updatedAt = time::now();

    UPSERT user:chiru SET
      username = 'chiru',
      email = 'chiru@surrealdb.com',
      passwordHash = crypto::argon2::generate('devexSecret123'),
      updatedAt = time::now();

    UPSERT user:yash SET
      username = 'yash',
      email = 'yash@surrealdb.com',
      passwordHash = crypto::argon2::generate('fdeSecret123'),
      updatedAt = time::now();

    UPSERT workspace:surrealdb SET
      name = 'SurrealDB',
      owner = user:tobie;

    UPSERT scope:company SET
      name = 'SurrealDB Company',
      path = 'company',
      workspace = workspace:surrealdb;

    UPSERT scope:devex SET
      name = 'Developer Experience',
      path = 'company/devex',
      workspace = workspace:surrealdb;

    UPSERT scope:devex_chiru SET
      name = 'Chiru Private Scope',
      path = 'company/devex/chiru',
      workspace = workspace:surrealdb;

    UPSERT scope:fde SET
      name = 'Forward Deployed Engineering',
      path = 'company/fde',
      workspace = workspace:surrealdb;

    UPSERT scope:fde_yash SET
      name = 'Yash FDE Scope',
      path = 'company/fde/yash',
      workspace = workspace:surrealdb;

    UPSERT agent:fde_bot SET
      name = 'FDE Agent',
      workspace = workspace:surrealdb,
      owner = user:yash,
      scope = scope:fde_yash;

    LET $existing0a = (SELECT id FROM parentOf WHERE in = scope:company AND out = scope:devex);
    IF count($existing0a) == 0 THEN
      RELATE scope:company->parentOf->scope:devex;
    END;

    LET $existing0b = (SELECT id FROM parentOf WHERE in = scope:company AND out = scope:fde);
    IF count($existing0b) == 0 THEN
      RELATE scope:company->parentOf->scope:fde;
    END;

    LET $existing1 = (SELECT id FROM parentOf WHERE in = scope:devex AND out = scope:devex_chiru);
    IF count($existing1) == 0 THEN
      RELATE scope:devex->parentOf->scope:devex_chiru;
    END;

    LET $existing2 = (SELECT id FROM parentOf WHERE in = scope:fde AND out = scope:fde_yash);
    IF count($existing2) == 0 THEN
      RELATE scope:fde->parentOf->scope:fde_yash;
    END;
  `)
  console.log("  ✓ Seeded users (Tobie [CEO], Chiru [DevEx Lead], Yash [FDE]), workspace (SurrealDB), scopes, agent, and parentOf tree relations.")

  // Seed clear organizational context into memory for rich 3D graph entities
  await adminMemory.remember("Tobie Morgan Hitchcock is the CEO and founder of SurrealDB leading company strategy.", {
    scopes: "company",
    labels: ["role=CEO", "org=SurrealDB"]
  })
  await adminMemory.remember("Chiru is the Lead of Developer Experience (DevEx) at SurrealDB governing developer tools and SDKs.", {
    scopes: "company/devex",
    labels: ["role=DevEx_Lead", "org=SurrealDB"]
  })
  await adminMemory.remember("Yash Dahapute is a Forward Deployed Engineer (FDE) at SurrealDB building the SurrealMind context governance hub.", {
    scopes: "company/fde",
    labels: ["role=FDE", "org=SurrealDB"]
  })

  console.log("\nStep 3: Staging Raw Draft in Leaf Scope (company/fde/yash)...")
  await db.query(`DELETE promotionRequest WHERE status = 'pending' OR idempotencyKey = 'test-pr-bearer-auth-001'`)
  const draftText = "In client pilot deployments, discovered that mobile clients lose session cookies on edge worker domains. Replaced session cookies with Bearer token authentication in the Authorization header to prevent silent auth drops."
  const reviewedFactText = "All mobile and edge API endpoints in SurrealDB must enforce Bearer token authentication in the Authorization header; session cookies are strictly deprecated for mobile clients."

  await adminMemory.remember(draftText, {
    scopes: "company/fde/yash",
    labels: ["tier=scratch", "author=fde_bot", "status=draft"]
  })
  console.log("  ✓ Staged draft remembered in memory for 'company/fde/yash'")

  console.log("\nStep 4: Creating Promotion Request 1 (fde_bot -> devex)...")
  const { promotionRequest: request1, created: created1 } = await createPromotionRequest(db, {
    fromScope: "fde_yash",
    toScope: "devex",
    originalDraft: draftText,
    reviewedFact: reviewedFactText,
    authorId: "fde_bot",
    authorType: "agent",
    workspaceId: "surrealdb",
    idempotencyKey: "test-pr-bearer-auth-001"
  })

  console.log(`  ✓ Created Promotion Request ID: ${request1.id}`)
  if (!created1) throw new Error("Expected created to be true on first call.")
  if (request1.status !== "pending") throw new Error("Expected initial status to be pending.")
  if (request1.author.kind !== "agent") throw new Error("Expected author kind to be agent.")

  const { promotionRequest: replay1, created: replayCreated1 } = await createPromotionRequest(db, {
    fromScope: "fde_yash",
    toScope: "devex",
    originalDraft: draftText,
    reviewedFact: reviewedFactText,
    authorId: "fde_bot",
    authorType: "agent",
    workspaceId: "surrealdb",
    idempotencyKey: "test-pr-bearer-auth-001"
  })
  if (replayCreated1) throw new Error("Expected created to be false on idempotent replay.")
  if (replay1.id !== request1.id) throw new Error("Expected idempotent replay to return the same request ID.")
  console.log("  ✓ Verified idempotent replay returned existing request without duplicating.")

  console.log("\nStep 5: Querying Pending Queue (includeChildren: true)...")
  const pendingList = await getPendingPromotionRequests(db, "surrealdb", "devex", true)
  console.log(`  ✓ Found ${pendingList.length} pending request(s) for devex scope tree.`)
  if (!pendingList.some(r => r.id === request1.id)) {
    throw new Error("Created request was not found in pending queue.")
  }

  console.log("\nStep 6: Approving Promotion Request 1 (Chiru reviews & approves)...")
  const approved = await approvePromotionRequest(db, request1.id, "chiru")
  console.log(`  ✓ Approved Request ID: ${approved.id} | Status: ${approved.status}`)
  if (approved.status !== "approved") throw new Error("Expected status to be approved.")
  if (approved.reviewedBy !== "chiru") throw new Error("Expected reviewedBy to be chiru.")

  console.log("\nStep 7: Verifying Memory Migration & Draft Retirement...")
  const searchResult = await adminMemory.recall("Bearer token authentication", {
    lens: "company/devex",
    k: 3
  })
  const factFoundInDevex = searchResult.hits.some((h: { text: string }) => h.text.includes("Bearer token"))
  if (!factFoundInDevex) {
    throw new Error("Promoted fact was not found in target scope 'company/devex'.")
  }
  console.log("  ✓ Promoted fact confirmed in 'company/devex' with provenance metadata.")

  const draftCheck = await adminMemory.recall("mobile clients lose session cookies", {
    lens: "company/fde/yash",
    k: 5
  })
  const draftRemains = draftCheck.hits.some((h: { id: string; text: string }) => h.id.startsWith("memory_chunk:") && h.text.includes("session cookies"))
  if (draftRemains) {
    throw new Error("Draft chunk still exists in private scope 'company/fde/yash' after approval.")
  }
  console.log("  ✓ Draft retirement confirmed: memory_chunk purged from 'company/fde/yash'.")

  console.log("\nStep 8: Creating Promotion Request 2 with derivedFrom Lineage DAG...")
  const draft2 = "Discovered that SurrealDB v2 client reconnect jitter prevents thundering herd spikes during cluster leader failover."
  const reviewed2 = "All SurrealDB v2 client connection pools must incorporate exponential backoff with full jitter during reconnects."

  const { promotionRequest: request2 } = await createPromotionRequest(db, {
    fromScope: "fde_yash",
    toScope: "devex",
    originalDraft: draft2,
    reviewedFact: reviewed2,
    authorId: "fde_bot",
    authorType: "agent",
    workspaceId: "surrealdb",
    derivedFromId: request1.id
  })
  console.log(`  ✓ Created Request 2 with derivedFromId pointing to Request 1 (ID: ${request2.id})`)

  console.log("\nStep 9: Rejecting Promotion Request 2 (Default Reason Fallback)...")
  const rejected = await rejectPromotionRequest(db, request2.id, "chiru")
  console.log(`  ✓ Rejected Request ID: ${rejected.id} | Status: ${rejected.status}`)
  console.log(`  ✓ Rejection Reason: "${rejected.rejectionReason}"`)
  if (rejected.status !== "rejected") throw new Error("Expected status to be rejected.")
  if (rejected.rejectionReason !== "A rejection reason wasn't provided.") {
    throw new Error(`Expected default fallback rejection reason, got: ${rejected.rejectionReason}`)
  }

  console.log("\nStep 10: Final Pending Queue Check...")
  const remainingPending = await getPendingPromotionRequests(db, "surrealdb", "devex", true)
  console.log(`  ✓ Remaining pending requests: ${remainingPending.length}`)
  if (remainingPending.length !== 0) {
    throw new Error(`Expected pending queue to be 0, found ${remainingPending.length}`)
  }

  console.log("\n==================================================")
  console.log("🎉 ALL TESTS PASSED: Full Promotion Lifecycle Verified!")
  console.log("==================================================\n")

  await closeDb()
}

if (process.argv[1] && (process.argv[1].endsWith("testPromotionFlow.ts") || process.argv[1].endsWith("testPromotionFlow.js"))) {
  runPromotionFlowTest().catch(async (err) => {
    console.error("\n❌ Test Failed with Error:", err)
    await closeDb()
    process.exit(1)
  })
}
