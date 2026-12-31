import { getRequestMember } from "@/lib/auth";
import { toggleBrickInCollection } from "@/lib/bricks";
import { badRequest, notFound, ok, serverError, unauthorized } from "@/lib/http";
import { toggleCollectionBrickSchema } from "@/lib/validation";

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
      return badRequest("请求体不是有效的 JSON");
    }

    const parsed = toggleCollectionBrickSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "参数校验失败", parsed.error.flatten());
    }

    const { id } = await context.params;
    const result = await toggleBrickInCollection(
      id,
      member.id,
      parsed.data.brick_id,
      parsed.data.action
    );
    if (!result) return notFound("未找到该收藏分组或目标砖块");

    return ok(result);
  } catch (err) {
    return serverError(err);
  }
}
