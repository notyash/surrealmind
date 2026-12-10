import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { closeDb } from "@surrealmind/core"
import { initAgentContext } from "./context.js"
import { registerMemoryTools } from "./tools/memory.js"
import { registerPromotionTools } from "./tools/promotion.js"

async function main(): Promise<void> {
  const ctx = await initAgentContext()

  const server = new McpServer(
    {
      name: "surrealmind",
      version: "1.0.0"
    },
    {
      instructions: `Connected to SurrealMind workspace memory (agent '${ctx.agent.id}', scope '${ctx.agent.scope.path}'). Use these tools when recalling or saving private/team workspace notes and when proposing knowledge promotions to shared scopes.`
    }
  )

  registerMemoryTools(server, ctx)
  registerPromotionTools(server, ctx)

  const transport = new StdioServerTransport()
  await server.connect(transport)

  const shutdown = async (): Promise<void> => {
    await server.close().catch(() => {})
    await closeDb().catch(() => {})
    process.exit(0)
  }

  process.on("SIGINT", () => void shutdown())
  process.on("SIGTERM", () => void shutdown())

  console.error(`SurrealMind MCP connected as agent '${ctx.agent.id}' (${ctx.agent.scope.path})`)
}

main().catch(async (err: unknown) => {
  console.error("Failed to start SurrealMind MCP:", err)
  await closeDb().catch(() => {})
  process.exit(1)
})
