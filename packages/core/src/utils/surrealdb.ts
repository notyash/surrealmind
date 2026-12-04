import { Surreal } from "surrealdb"
import { getDatabaseConfig } from "./config.js"

let dbInstance: Surreal | null = null

export async function getDb(): Promise<Surreal> {
  if (!dbInstance) {
    const db = new Surreal()
    const { url, username, password } = getDatabaseConfig()
    const rpcUrl = url.replace(/^wss:/, "https:").replace(/^ws:/, "http:")

    await db.connect(rpcUrl, {
      namespace: "surrealmind",
      database: "surrealmind",
      authentication: {
        username,
        password
      }
    })

    await db.ready
    dbInstance = db
  }
  return dbInstance
}

export async function closeDb(): Promise<void> {
  if (dbInstance) {
    await dbInstance.close()
    dbInstance = null
  }
}
