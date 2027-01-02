import { getRequestMember } from "@/lib/auth";
import { deleteComment } from "@/lib/bricks";
import { forbidden, notFound, ok, serverError, unauthorized } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    const { id } = await context.params;
    const result = await deleteComment(id, member.id);
    if (result.error === "not_found") return notFound("Comment not found");
    if (result.error === "forbidden") return forbidden("Only the comment author can delete this comment");

    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
}
