import { connectAdminDb, runMigrations } from "./migrateDb.js"

const DB = "surrealmind"

async function reset() {
  if (process.env.NODE_ENV === "production" || process.env.SURREAL_DATABASE_URL?.includes("prod")) {
    throw new Error("ABORTED: Cannot reset database in production environment.")
  }

  const db = await connectAdminDb()
  console.log(`Resetting database: ${DB}`)
  try {
    await db.query(`REMOVE DATABASE ${DB};`)
  } catch (err: any) {
    console.log(`Remove notice: ${err?.message || err}`)
  }
  await db.close()

  console.log("Applying migrations...")
  await runMigrations()
  console.log("Reset complete.")
}

reset().catch((err) => {
  console.error("Reset failed:", err)
  process.exit(1)
})
