import { z } from "zod"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import {
  createPromotionRequest,
  getWorkspaceScopes,
  type CreatePromotionRequestDto
} from "@surrealmind/core"
import type { AgentContext } from "../context.js"
import { formatError } from "./memory.js"

export function registerPromotionTools(server: McpServer, ctx: AgentContext): void {
  server.registerTool(
    "list_scopes",
    {
      description: "List all active scopes in this workspace so you can choose a valid toScope ID for promotion.",
      annotations: {
        readOnlyHint: true
      }
    },
    async () => {
      try {
        const scopes = await getWorkspaceScopes(ctx.db, ctx.agent.workspace.id)
        if (scopes.length === 0) {
          return { content: [{ type: "text", text: "No active scopes found in this workspace." }] }
        }

        const formatted = scopes.map((s) => {
          const marker = s.id === ctx.agent.scope.id ? " (current scope)" : ""
          return `- ${s.id} (${s.path}) — ${s.name}${marker}`
        }).join("\n")
        return {
          content: [{ type: "text", text: formatted }]
        }
      } catch (err: unknown) {
        return formatError(err, "Promotion")
      }
    }
  )

  server.registerTool(
    "propose_promotion",
    {
      description: "Stage a promotion request to share or move a note, schedule, rule, or draft into a higher shared scope (such as company or a team scope) for human review.",
      inputSchema: {
        toScope: z.string().trim().min(1).describe("Target scope ID from list_scopes (e.g. 'devex')."),
        originalDraft: z.string().trim().min(1).describe("The original draft stored in this agent's private scope."),
        reviewedFact: z.string().trim().min(1).describe("The clean, distilled team rule proposed for shared memory."),
        derivedFromId: z.string().trim().optional().describe("Optional parent promotion request ID for lineage."),
        idempotencyKey: z.string().trim().optional().describe("Optional key to prevent duplicate requests.")
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false
      }
    },
    async ({ toScope, originalDraft, reviewedFact, derivedFromId, idempotencyKey }) => {
      try {
        const cleanToScope = toScope.replace(/^scope:/, "")
        if (cleanToScope === ctx.agent.scope.id) {
          return formatError("Target scope cannot be the agent's own current scope.", "Promotion")
        }

        const cleanDerivedFromId = derivedFromId ? derivedFromId.replace(/^promotionRequest:/, "") : undefined

        const request: CreatePromotionRequestDto = {
          fromScope: ctx.agent.scope.id,
          toScope: cleanToScope,
          originalDraft,
          reviewedFact,
          authorId: ctx.agent.id,
          authorType: "agent",
          workspaceId: ctx.agent.workspace.id,
          derivedFromId: cleanDerivedFromId,
          idempotencyKey
        }

        const { promotionRequest, created } = await createPromotionRequest(ctx.db, request)
        const summary = created
          ? `Promotion request '${promotionRequest.id}' staged (${promotionRequest.fromScope.path} -> ${promotionRequest.toScope.path}) with status '${promotionRequest.status}'.`
          : `Existing promotion request '${promotionRequest.id}' returned (${promotionRequest.fromScope.path} -> ${promotionRequest.toScope.path}) with status '${promotionRequest.status}' (idempotent replay).`

        return {
          content: [
            {
              type: "text",
              text: summary
            }
          ]
        }
      } catch (err: unknown) {
        return formatError(err, "Promotion")
      }
    }
  )
}
