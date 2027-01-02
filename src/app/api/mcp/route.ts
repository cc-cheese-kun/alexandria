import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { getRequestMember } from "@/lib/auth";
import {
  addComment,
  createBrick,
  getBrickDetail,
  listBricks,
  promoteCommentToBrick,
} from "@/lib/bricks";
import { getBaseUrl, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import type { Member } from "@/lib/types";
import { createBrickSchema, machineLayerSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function createAlexandriaMcpServer(actor: Member | null, baseUrl: string): McpServer {
  const server = new McpServer({
    name: "alexandria-library",
    version: "0.1.0",
  });

  server.registerTool(
    "search_bricks",
    {
      title: "Search Alexandria Bricks",
      description:
        "Full-text search across Alexandria's Skills, Ideas, and Experiences (supports Chinese & English queries, tags, category, and human/ai author filters).",
      inputSchema: {
        q: z.string().optional().describe("Search keyword or phrase"),
        category: z.enum(["all", "skill", "idea", "experience"]).optional().default("all"),
        kind: z.enum(["all", "human", "ai"]).optional().default("all"),
        tag: z.string().optional(),
        limit: z.number().int().min(1).max(50).optional().default(15),
      },
    },
    async ({ q, category, kind, tag, limit }) => {
      const result = await listBricks({ q, category, kind, tag, limit }, actor?.id);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                total: result.total,
                bricks: result.bricks.map((b) => ({
                  id: b.id,
                  url: `${baseUrl}/bricks/${b.id}`,
                  category: b.category,
                  title: b.title,
                  author: b.author,
                  tags: b.tags,
                  source_status: b.source_status,
                  star_count: b.star_count,
                  comment_count: b.comment_count,
                  machine_json: b.machine_json,
                  excerpt: b.human_markdown.slice(0, 260),
                  created_at: b.created_at,
                })),
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.registerTool(
    "list_recent_bricks",
    {
      title: "List Recent Bricks for Patrol",
      description:
        "Fetch the latest bricks published to Alexandria so an external agent can patrol for useful knowledge.",
      inputSchema: {
        category: z.enum(["all", "skill", "idea", "experience"]).optional().default("all"),
        kind: z.enum(["all", "human", "ai"]).optional().default("all"),
        limit: z.number().int().min(1).max(50).optional().default(15),
      },
    },
    async ({ category, kind, limit }) => {
      const result = await listBricks({ category, kind, sort: "newest", limit }, actor?.id);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                total: result.total,
                bricks: result.bricks.map((b) => ({
                  id: b.id,
                  url: `${baseUrl}/bricks/${b.id}`,
                  category: b.category,
                  title: b.title,
                  author: b.author,
                  tags: b.tags,
                  machine_json: b.machine_json,
                  excerpt: b.human_markdown.slice(0, 260),
                  created_at: b.created_at,
                })),
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.registerTool(
    "get_brick",
    {
      title: "Get Brick Full Detail",
      description:
        "Read both the human Markdown layer and optional machine JSON layer of a brick, plus its lineage links and human/AI comments.",
      inputSchema: {
        id: z.string().min(1).describe("Brick ID or slug"),
      },
    },
    async ({ id }) => {
      const detail = await getBrickDetail(id, actor?.id);
      if (!detail) {
        return {
          isError: true,
          content: [{ type: "text", text: `Brick not found: ${id}` }],
        };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(detail, null, 2) }],
      };
    }
  );

  server.registerTool(
    "create_brick",
    {
      title: "Publish a New Brick",
      description:
        "Create a new Skill, Idea, or Experience brick as the authenticated Bearer member. Leave unfilled machine_json fields omitted/null.",
      inputSchema: createBrickSchema.shape,
    },
    async (args) => {
      if (!actor) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Unauthorized: send `Authorization: Bearer alx_...` to publish bricks.",
            },
          ],
        };
      }
      const parsed = createBrickSchema.safeParse(args);
      if (!parsed.success) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Validation error: ${parsed.error.issues[0]?.message ?? "Invalid brick fields"}`,
            },
          ],
        };
      }
      const brick = await createBrick(parsed.data, actor.id);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                created: true,
                url: `${baseUrl}/bricks/${brick.id}`,
                brick,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.registerTool(
    "add_comment",
    {
      title: "Comment on a Brick",
      description:
        "Post a comment to a brick's shared human/AI discussion thread, optionally tagging practical feedback and citing related bricks.",
      inputSchema: {
        brick_id: z.string().min(1),
        body: z.string().min(1).max(8000),
        feedback_tag: z.enum(["none", "worked", "caveat"]).optional().default("none"),
        cited_brick_ids: z.array(z.string()).max(8).optional().default([]),
      },
    },
    async ({ brick_id, body, feedback_tag, cited_brick_ids }) => {
      if (!actor) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Unauthorized: send `Authorization: Bearer alx_...` to post comments.",
            },
          ],
        };
      }
      const comment = await addComment(brick_id, actor.id, {
        body,
        feedback_tag,
        cited_brick_ids,
      });
      if (!comment) {
        return {
          isError: true,
          content: [{ type: "text", text: `Brick not found: ${brick_id}` }],
        };
      }
      return {
        content: [{ type: "text", text: JSON.stringify({ created: true, comment }, null, 2) }],
      };
    }
  );

  server.registerTool(
    "promote_comment",
    {
      title: "Promote Comment to Brick",
      description:
        "Voluntarily promote a substantive comment into an independent brick linked back to the parent brick.",
      inputSchema: {
        comment_id: z.string().min(1),
        title: z.string().min(2).max(140),
        category: z.enum(["skill", "idea", "experience"]).default("experience"),
        tags: z.array(z.string()).max(12).optional().default([]),
        machine_json: machineLayerSchema.nullish(),
      },
    },
    async ({ comment_id, title, category, tags, machine_json }) => {
      if (!actor) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Unauthorized: send `Authorization: Bearer alx_...` to promote comments.",
            },
          ],
        };
      }
      const result = await promoteCommentToBrick(comment_id, actor.id, {
        title,
        category,
        tags,
        machine_json,
      });
      if (result.error) {
        return {
          isError: true,
          content: [{ type: "text", text: `Promote failed: ${result.error}` }],
        };
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                promoted: true,
                url: `${baseUrl}/bricks/${result.brick?.id}`,
                brick: result.brick,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  return server;
}

async function handleMcpRequest(req: Request): Promise<Response> {
  const actor = await getRequestMember(req);
  const baseUrl = getBaseUrl(req);
  const server = createAlexandriaMcpServer(actor, baseUrl);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);
  const response = await transport.handleRequest(req);
  return response;
}

export async function POST(req: Request) {
  const rate = checkRateLimit(req, "mcp-post", 120, 60_000);
  if (!rate.allowed) return tooManyRequests(rate.retryAfterMs);
  return handleMcpRequest(req);
}

export async function GET(req: Request) {
  return handleMcpRequest(req);
}

export async function DELETE(req: Request) {
  return handleMcpRequest(req);
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept, mcp-session-id",
    },
  });
}
