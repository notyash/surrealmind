import { connectAdminDb } from "./migrateDb.js"
import { createMemoryClient, whoAmI } from "../packages/core/src/services/memorySetup.js"

interface SeedMemoryItem {
  scope: string
  text: string
  matchKey: string
  labels: string[]
}

const MEMORY_SCOPES = [
  "company",
  "company/engineering",
  "company/engineering/drew",
  "company/devex",
  "company/devex/chiru",
  "company/fde",
  "company/fde/yash"
]

const SEED_MEMORIES: SeedMemoryItem[] = [
  // Company root (SurrealDB verified company facts)
  {
    scope: "company",
    matchKey: "written in Rust",
    text: "SurrealDB is a cloud-native multi-model database written in Rust that unifies document, relational, graph, time-series, key-value, vector, and full-text search under SurrealQL.",
    labels: ["org=SurrealDB", "category=company", "status=promoted"]
  },
  {
    scope: "company",
    matchKey: "London, United Kingdom",
    text: "SurrealDB is headquartered in London, United Kingdom, and was co-founded in 2021 by brothers Tobie Morgan Hitchcock (CEO) and Jaime Morgan Hitchcock (COO).",
    labels: ["org=SurrealDB", "role=leadership", "status=promoted"]
  },
  {
    scope: "company",
    matchKey: "golf-analytics",
    text: "SurrealDB originated from the founders' frustration syncing separate databases such as MySQL, InfluxDB, OrientDB, and DynamoDB on a previous golf-analytics platform.",
    labels: ["org=SurrealDB", "category=origin_story", "status=promoted"]
  },
  {
    scope: "company",
    matchKey: "Project Kestrel",
    text: "Project Kestrel is SurrealDB's internal Q4 enterprise context-isolation rollout led jointly by the FDE and Engineering teams.",
    labels: ["org=SurrealDB", "category=internal_project", "status=promoted"]
  },
  {
    scope: "company",
    matchKey: "weekly deploy freeze",
    text: "Internal team schedule: Our weekly engineering deploy freeze starts every Thursday at 4 PM London time.",
    labels: ["org=SurrealDB", "category=internal_policy", "status=promoted"]
  },
  {
    scope: "company",
    matchKey: "SurrealGuest-5G",
    text: "SurrealDB London office info: The guest Wi-Fi network is SurrealGuest-5G and team lunch is every Friday at 1 PM.",
    labels: ["org=SurrealDB", "category=office_info", "status=promoted"]
  },
  {
    scope: "company",
    matchKey: "30 days",
    text: "Internal SurrealDB reliability policy: Production customer deployments require weekly SurrealKV snapshot backups retained for 30 days.",
    labels: ["org=SurrealDB", "category=internal_policy", "status=promoted"]
  },

  // Engineering + Drew (Database Engineer)
  {
    scope: "company/engineering",
    matchKey: "Database Engineer",
    text: "Drew is a Database Engineer on SurrealDB's Engineering team focusing on storage engine internals, query performance, and distributed reliability.",
    labels: ["role=Database_Engineer", "team=engineering", "status=promoted"]
  },
  {
    scope: "company/engineering",
    matchKey: "post-filter recall collapse",
    text: "Engineering standard: Multi-tenant HNSW vector queries must apply scope pre-filtering prior to index traversal to prevent post-filter recall collapse.",
    labels: ["team=engineering", "category=architecture", "status=promoted"]
  },
  {
    scope: "company/engineering/drew",
    matchKey: "enjoys playing CS:GO",
    text: "Drew enjoys playing CS:GO and Valorant outside of debugging SurrealKV storage benchmarks.",
    labels: ["tier=scratch", "owner=drew", "category=personal"]
  },
  {
    scope: "company/engineering/drew",
    matchKey: "Keychron Q11",
    text: "Drew's personal desk setup uses a split Keychron Q11 keyboard and he prefers oat flat whites during morning standup.",
    labels: ["tier=scratch", "owner=drew", "category=personal"]
  },
  {
    scope: "company/engineering/drew",
    matchKey: "p99 agent state hydration",
    text: "Draft finding: Batching RecordId relation fetches inside a single SurrealQL query cuts p99 agent state hydration latency by 60%.",
    labels: ["tier=scratch", "owner=drew", "status=draft"]
  },

  // DevEx + Chiru
  {
    scope: "company/devex",
    matchKey: "Developer Experience",
    text: "Chiru leads Developer Experience (DevEx) at SurrealDB, governing SDK ergonomics, documentation, tutorials, and quickstart templates.",
    labels: ["role=DevEx_Lead", "team=devex", "status=promoted"]
  },
  {
    scope: "company/devex/chiru",
    matchKey: "deterministic idempotency keys",
    text: "Draft note: DevEx TypeScript SDK examples should demonstrate deterministic idempotency keys when staging async promotion workflows.",
    labels: ["tier=scratch", "author=chiru", "status=draft"]
  },

  // FDE + Yash
  {
    scope: "company/fde",
    matchKey: "Forward Deployed Engineer",
    text: "Yash Dahapute is a Forward Deployed Engineer (FDE) at SurrealDB architecting enterprise multi-agent context governance on Agent Memory.",
    labels: ["role=FDE", "team=fde", "status=promoted"]
  },
  {
    scope: "company/fde/yash",
    matchKey: "edge worker domains",
    text: "Draft finding: In customer pilot deployments, mobile clients drop session cookies larger than 4KB on edge worker domains; use compact Bearer JWTs instead.",
    labels: ["tier=scratch", "author=fde_bot", "status=draft"]
  },
  {
    scope: "company/fde/yash",
    matchKey: "Shannon entropy PII",
    text: "Pilot security note: Enforce deterministic regex plus Shannon entropy PII filtering before promoting scratch drafts into shared team scopes.",
    labels: ["tier=scratch", "author=fde_bot", "status=draft"]
  }
]

async function seed(): Promise<void> {
  const db = await connectAdminDb()
  const adminMemory = createMemoryClient()
  const me = await whoAmI(adminMemory)
  console.log(`Principal: ${me.displayName} | Role: ADMIN_KEY connected!`)

  console.log("\n1. Ensuring Agent Memory scopes...")
  const existingScopes = (await adminMemory.scopes.listAll()).map((s) => s.path.replace(/\/+$/, ""))
  for (const scopePath of MEMORY_SCOPES) {
    if (!existingScopes.includes(scopePath)) {
      await adminMemory.scopes.register({ path: scopePath })
      console.log(`  + Registered memory scope: ${scopePath}`)
    } else {
      console.log(`  ✓ Memory scope active: ${scopePath}`)
    }
  }

  console.log("\n2. Cleaning old demo records and seeding SurrealDB workspace graph...")
  await db.query(`
    DELETE derivedFrom;
    DELETE promotionRequest;
    DELETE memoryDraft;
    DELETE parentOf WHERE in.workspace = workspace:surrealdb OR out.workspace = workspace:surrealdb;
    DELETE memberOf WHERE out = workspace:surrealdb OR out = workspace:acme;
    DELETE agent:db_eng_bot, agent:finance_bot, scope:finance, scope:finance_draft, workspace:acme;

    UPSERT user:tobie SET
      username = 'tobie',
      email = 'tobie@surrealdb.com',
      passwordHash = crypto::argon2::generate('ceoSecret123'),
      updatedAt = time::now();

    UPSERT user:drew SET
      username = 'drew',
      email = 'drew@surrealdb.com',
      passwordHash = crypto::argon2::generate('drewSecret123'),
      updatedAt = time::now();

    UPSERT user:chiru SET
      username = 'chiru',
      email = 'chiru@surrealdb.com',
      passwordHash = crypto::argon2::generate('chiruSecret123'),
      updatedAt = time::now();

    UPSERT user:yash SET
      username = 'yash',
      email = 'yash@surrealdb.com',
      passwordHash = crypto::argon2::generate('yashSecret123'),
      updatedAt = time::now();

    UPSERT workspace:surrealdb SET
      name = 'SurrealDB',
      owner = user:tobie;

    UPSERT scope:company SET
      name = 'SurrealDB Company',
      path = 'company',
      workspace = workspace:surrealdb;

    UPSERT scope:engineering SET
      name = 'Engineering',
      path = 'company/engineering',
      workspace = workspace:surrealdb;

    UPSERT scope:engineering_drew SET
      name = 'Drew Private Scope',
      path = 'company/engineering/drew',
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

    RELATE user:tobie->memberOf->workspace:surrealdb SET role = 'owner', rootScope = scope:company;
    RELATE user:drew->memberOf->workspace:surrealdb SET role = 'admin', rootScope = scope:engineering;
    RELATE user:chiru->memberOf->workspace:surrealdb SET role = 'admin', rootScope = scope:devex;
    RELATE user:yash->memberOf->workspace:surrealdb SET role = 'member', rootScope = scope:fde_yash;

    RELATE scope:company->parentOf->scope:engineering;
    RELATE scope:engineering->parentOf->scope:engineering_drew;
    RELATE scope:company->parentOf->scope:devex;
    RELATE scope:devex->parentOf->scope:devex_chiru;
    RELATE scope:company->parentOf->scope:fde;
    RELATE scope:fde->parentOf->scope:fde_yash;

    -- Only register fde_bot (the live provisioned agent principal in Agent Memory);
    -- leave Drew (engineering) and Chiru (devex) open until provisioned via + Connect Agent
    UPSERT agent:fde_bot SET
      name = 'FDE Agent',
      workspace = workspace:surrealdb,
      owner = user:yash,
      scope = scope:fde_yash;

    -- Pending Review Queue items (manual engineering proposal by Drew + agent proposal by fde_bot)
    CREATE promotionRequest CONTENT {
      fromScope: scope:engineering_drew,
      toScope: scope:engineering,
      originalDraft: 'Observed tail latency spikes when fetching scope trees and pending queues in separate roundtrips.',
      reviewedFact: 'Batch RecordId relation lookups and multi-statement queries inside a single SurrealQL roundtrip for governance dashboards.',
      author: user:drew,
      workspace: workspace:surrealdb,
      status: 'pending',
      idempotencyKey: 'seed-pending-eng-001'
    };

    CREATE promotionRequest CONTENT {
      fromScope: scope:fde_yash,
      toScope: scope:devex,
      originalDraft: 'In client pilot deployments, edge workers drop >4KB session cookies and fail silently on mobile clients.',
      reviewedFact: 'All DevEx mobile and edge API starters must enforce compact Bearer JWTs in the Authorization header instead of session cookies.',
      author: agent:fde_bot,
      workspace: workspace:surrealdb,
      status: 'pending',
      idempotencyKey: 'seed-pending-devex-001'
    };

    -- Audit Log sample history (1 Promoted, 1 Rejected)
    CREATE promotionRequest CONTENT {
      fromScope: scope:engineering_drew,
      toScope: scope:engineering,
      originalDraft: 'Post-filtering global HNSW vector hits by scope dropped relevant tenant memories.',
      reviewedFact: 'Always apply workspace and scope pre-filtering prior to HNSW vector traversal in multi-tenant agent queries.',
      author: user:drew,
      workspace: workspace:surrealdb,
      status: 'approved',
      reviewedBy: user:drew,
      reviewedAt: time::now(),
      idempotencyKey: 'seed-audit-approved-001'
    };

    CREATE promotionRequest CONTENT {
      fromScope: scope:fde_yash,
      toScope: scope:devex,
      originalDraft: 'Hardcode x-debug-tenant-token header on mobile SDK retries during edge debugging.',
      reviewedFact: 'Add x-debug-tenant-token header to default TypeScript SDK retry middleware.',
      author: agent:fde_bot,
      workspace: workspace:surrealdb,
      status: 'rejected',
      reviewedBy: user:chiru,
      reviewedAt: time::now(),
      rejectionReason: 'Contains customer-specific debug header; keep public DevEx SDKs tenant-agnostic.',
      idempotencyKey: 'seed-audit-rejected-001'
    };

    -- Verbatim memoryDraft index rows for instant scope browsing (50/page by recency)
    CREATE memoryDraft CONTENT {
      workspace: workspace:surrealdb,
      scope: scope:engineering_drew,
      author: user:drew,
      rawText: 'Drew enjoys playing CS:GO and Valorant outside of debugging SurrealKV storage benchmarks.',
      labels: ['tier=scratch', 'owner=drew', 'category=personal'],
      status: 'draft'
    };

    CREATE memoryDraft CONTENT {
      workspace: workspace:surrealdb,
      scope: scope:engineering_drew,
      author: user:drew,
      rawText: 'Draft finding: Batching RecordId relation fetches inside a single SurrealQL query cuts p99 agent state hydration latency by 60%.',
      labels: ['tier=scratch', 'owner=drew', 'status=draft'],
      status: 'draft'
    };

    CREATE memoryDraft CONTENT {
      workspace: workspace:surrealdb,
      scope: scope:devex_chiru,
      author: user:chiru,
      rawText: 'Draft note: DevEx TypeScript SDK examples should demonstrate deterministic idempotency keys when staging async promotion workflows.',
      labels: ['tier=scratch', 'author=chiru', 'status=draft'],
      status: 'draft'
    };

    CREATE memoryDraft CONTENT {
      workspace: workspace:surrealdb,
      scope: scope:fde_yash,
      author: agent:fde_bot,
      rawText: 'Draft finding: In customer pilot deployments, mobile clients drop session cookies larger than 4KB on edge worker domains; use compact Bearer JWTs instead.',
      labels: ['agent=fde_bot', 'scope=company/fde/yash', 'status=draft'],
      status: 'draft'
    };

    CREATE memoryDraft CONTENT {
      workspace: workspace:surrealdb,
      scope: scope:fde_yash,
      author: agent:fde_bot,
      rawText: 'Pilot security note: Enforce deterministic regex plus Shannon entropy PII filtering before promoting scratch drafts into shared team scopes.',
      labels: ['agent=fde_bot', 'scope=company/fde/yash', 'status=draft'],
      status: 'draft'
    };
  `)
  console.log("  ✓ Seeded workspace, users (Tobie, Drew, Chiru, Yash), scopes, agents, queue, and audit log.")

  console.log("\n3. Seeding Agent Memory facts across company, engineering, drew, devex, chiru, fde, and yash...")
  await adminMemory.forget("Dry-run", { purge: true }).catch(() => {})
  const [existingAttrs, existingRels] = await Promise.all([
    adminMemory.facts.allAttributes({ limit: 300 }),
    adminMemory.facts.allRelations({ limit: 300 })
  ])

  for (const item of SEED_MEMORIES) {
    const inAttrs = existingAttrs.some((a) => {
      const attrScope = (a.scope?.[0]?.[0] ?? "").replace(/\/+$/, "")
      const text = `${a.summary ?? ""} ${a.value ?? ""}`.toLowerCase()
      return attrScope === item.scope && text.includes(item.matchKey.toLowerCase())
    })
    const inRels = existingRels.some((r) => {
      const relScope = (r.scope?.[0]?.[0] ?? "").replace(/\/+$/, "")
      return relScope === item.scope && (r.summary ?? "").toLowerCase().includes(item.matchKey.toLowerCase())
    })
    const alreadyExists = inAttrs || inRels

    if (alreadyExists) {
      console.log(`  ✓ Already present [${item.scope}]: ${item.matchKey}`)
      continue
    }

    await adminMemory.remember(item.text, {
      scopes: item.scope,
      labels: item.labels
    })
    console.log(`  + Remembered [${item.scope}]: ${item.matchKey}`)
  }

  console.log("\nInterview demo seed complete.")
  await db.close()
}

seed().catch((err) => {
  console.error("Seed failed:", err)
  process.exit(1)
})
