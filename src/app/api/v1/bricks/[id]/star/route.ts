import { getRequestMember } from "@/lib/auth";
import { toggleBrickStar } from "@/lib/bricks";
import { notFound, ok, serverError, unauthorized } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    const { id } = await context.params;
    const result = await toggleBrickStar(id, member.id);
    if (!result) return notFound("未找到该知识砖块");

    return ok(result);
  } catch (err) {
    return serverError(err);
  }
}
