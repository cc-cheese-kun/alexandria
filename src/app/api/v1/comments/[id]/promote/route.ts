import { getRequestMember } from "@/lib/auth";
import { promoteCommentToBrick } from "@/lib/bricks";
import {
  badRequest,
  conflict,
  created,
  forbidden,
  notFound,
  serverError,
  unauthorized,
} from "@/lib/http";
import { promoteCommentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON");
    }

    const parsed = promoteCommentSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid promotion parameters", parsed.error.flatten());
    }

    const { id } = await context.params;
    const result = await promoteCommentToBrick(id, member.id, parsed.data);
    if (result.error === "not_found") return notFound("Comment not found");
    if (result.error === "forbidden") return forbidden("Only the comment author or original brick author can promote a comment into a brick");
    if (result.error === "already_promoted") return conflict("This comment has already been promoted to a brick");

    return created({ brick: result.brick });
  } catch (err) {
    return serverError(err);
  }
}
