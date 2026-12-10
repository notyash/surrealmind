import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { createMemoryDraft } from "@surrealmind/core"
import type { AgentContext } from "../context.js"

export function formatError(err: unknown, label: string = "Memory"): { isError: true; content: { type: "text"; text: string }[] } {
  const message = err instanceof Error ? err.message : String(err)
  return { isError: true, content: [{ type: "text", text: `${label} error: ${message}` }] }
}

export function registerMemoryTools(server: McpServer, ctx: AgentContext): void {
  server.registerTool(
    "save_draft",
    {
      description: "Save a note, preference, schedule, team update, technical decision, or rule into this agent's private draft scope so it is remembered later and can be proposed for promotion.",
      inputSchema: {
        text: z.string().trim().min(1).describe("The decision or context to save as a private draft."),
        labels: z.array(z.string()).optional().describe("Optional key=value metadata labels.")
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false
      }
    },
    async ({ text, labels }) => {
      try {
        const mergedLabels = [`agent=${ctx.agent.id}`, `scope=${ctx.agent.scope.path}`, ...(labels ?? [])]
        await ctx.memory.remember(text, {
          scopes: ctx.agent.scope.path,
          labels: mergedLabels
        })
        await createMemoryDraft(ctx.db, {
          workspaceId: ctx.agent.workspace.id,
          scopeId: ctx.agent.scope.id,
          authorId: ctx.agent.id,
          authorType: "agent",
          rawText: text,
          labels: mergedLabels
        })

        return {
          content: [
            {
              type: "text",
              text: `Saved draft to private scope '${ctx.agent.scope.path}'. Use propose_promotion when ready to submit for team review.`
            }
          ]
        }
      } catch (err: unknown) {
        return formatError(err)
      }
    }
  )

  server.registerTool(
    "recall_memory",
    {
      description: "Search and recall verified memories from this agent's granted scopes (private scope and shared workspace/team scopes).",
      inputSchema: {
        query: z.string().trim().min(1).describe("Natural-language search query."),
        strictOnly: z.boolean().optional().describe("Only search this agent's private scope without inheriting parent scopes (default: false)."),
        limit: z.number().int().min(1).max(20).optional().describe("Max hits to return (default: 8).")
      },
      annotations: {
        readOnlyHint: true
      }
    },
    async ({ query, strictOnly, limit }) => {
      try {
        const lens = strictOnly ? ctx.agent.scope.path : (ctx.readScopes.length > 0 ? ctx.readScopes : undefined)
        const result = await ctx.memory.recall(query, {
          lens,
          scopeView: "strict",
          k: limit ?? 8
        })

        if (!result.hits || result.hits.length === 0) {
          return {
            content: [{ type: "text", text: `No memories found in '${ctx.agent.scope.path}' (${strictOnly ? "strict" : "granted"}).` }]
          }
        }

        const formatted = result.hits.map((hit, i) => {
          const meta = hit.occurredAt ? `${hit.source} | ${hit.occurredAt}` : String(hit.source)
          return `${i + 1}. [${meta}] ${hit.text}`
        }).join("\n")

        return {
          content: [{ type: "text", text: formatted }]
        }
      } catch (err: unknown) {
        return formatError(err)
      }
    }
  )
}
