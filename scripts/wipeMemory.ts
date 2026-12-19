import path from "node:path"
import { fileURLToPath } from "node:url"
import dotenv from "dotenv"
import { createMemoryClient, whoAmI } from "../packages/core/src/services/memorySetup.js"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
dotenv.config({ path: path.resolve(__dirname, "../.env") })

async function wipeMemory(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("ABORTED: Cannot wipe Agent Memory in production environment.")
  }

  const adminMemory = createMemoryClient()
  const me = await whoAmI(adminMemory)
  console.log(`Connected as ${me.displayName} (${me.principalId})`)

  const [initialScopes, initialDocs, initialEntities, initialAttrs, initialRels] = await Promise.all([
    adminMemory.scopes.listAll(),
    adminMemory.documents.listAll().catch(() => []),
    adminMemory.entities.listAll().catch(() => []),
    adminMemory.facts.allAttributes({ limit: 500 }).catch(() => []),
    adminMemory.facts.allRelations({ limit: 500 }).catch(() => [])
  ])

  console.log(
    `Before wipe: ${initialScopes.length} scopes, ${initialDocs.length} documents, ${initialEntities.length} entities, ${initialAttrs.length} attributes, ${initialRels.length} relations.`
  )

  // 1. Forget entire root subtree first, then each registered scope deepest-first
  await adminMemory.scopes.forget({ path: "/" }).catch(() => {})
  const sortedScopes = [...initialScopes].sort((a, b) => b.path.length - a.path.length)
  for (const s of sortedScopes) {
    const cleanPath = s.path.replace(/^\/+|\/+$/g, "")
    if (!cleanPath) continue
    await adminMemory.scopes.forget({ path: cleanPath }).catch(() => {})
    await adminMemory.scopes.delete(cleanPath).catch(() => {})
    console.log(`  - Removed scope: ${cleanPath}`)
  }

  // 2. Delete uploaded documents if any
  for (const doc of initialDocs) {
    await adminMemory.documents.delete(doc.id).catch(() => {})
    console.log(`  - Deleted document: ${doc.id}`)
  }

  // 3. Soft-delete any remaining entities
  for (const ent of initialEntities) {
    await adminMemory.entities.delete(ent.entityType, ent.name).catch(() => {})
    console.log(`  - Deleted entity: ${ent.entityType}/${ent.name}`)
  }

  // 4. Verify remaining state
  const [afterScopes, afterDocs, afterEntities, afterAttrs, afterRels] = await Promise.all([
    adminMemory.scopes.listAll(),
    adminMemory.documents.listAll().catch(() => []),
    adminMemory.entities.listAll().catch(() => []),
    adminMemory.facts.allAttributes({ limit: 500 }).catch(() => []),
    adminMemory.facts.allRelations({ limit: 500 }).catch(() => [])
  ])

  console.log(
    `After wipe: ${afterScopes.length} scopes, ${afterDocs.length} documents, ${afterEntities.length} entities, ${afterAttrs.length} attributes, ${afterRels.length} relations.`
  )
}

wipeMemory().catch((err) => {
  console.error("Wipe failed:", err)
  process.exit(1)
})
