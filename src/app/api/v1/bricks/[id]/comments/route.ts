import { getRequestMember } from "@/lib/auth";
import { addComment, listCommentsForBrick } from "@/lib/bricks";
import { badRequest, created, notFound, ok, serverError, unauthorized } from "@/lib/http";
import { createCommentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const comments = await listCommentsForBrick(id);
    return ok({ comments });
  } catch (err) {
    return serverError(err);
  }
}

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

    const parsed = createCommentSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid comment parameters", parsed.error.flatten());
    }

    const { id } = await context.params;
    const comment = await addComment(id, member.id, parsed.data);
    if (!comment) return notFound("Target brick not found");

    return created({ comment });
  } catch (err) {
    return serverError(err);
  }
}
