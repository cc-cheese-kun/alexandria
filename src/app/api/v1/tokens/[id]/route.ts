import { getRequestMember, revokeApiToken } from "@/lib/auth";
import { notFound, ok, serverError, unauthorized } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    const { id } = await context.params;
    const deleted = await revokeApiToken(id, member.id);
    if (!deleted) return notFound("未找到该令牌或无权吊销");

    return ok({ deleted: true });
  } catch (err) {
    return serverError(err);
  }
}
