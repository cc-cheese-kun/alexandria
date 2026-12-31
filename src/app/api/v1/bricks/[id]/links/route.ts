import { getRequestMember } from "@/lib/auth";
import { addBrickLink } from "@/lib/bricks";
import { badRequest, created, serverError, unauthorized } from "@/lib/http";
import { createLinkSchema } from "@/lib/validation";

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

    const parsed = createLinkSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "关联参数无效", parsed.error.flatten());
    }

    const { id } = await context.params;
    const link = await addBrickLink(
      id,
      parsed.data.to_brick_id,
      parsed.data.relation,
      parsed.data.note
    );
    if (!link) return badRequest("无法创建关联：目标砖块不存在或与源砖块相同");

    return created({ link });
  } catch (err) {
    return serverError(err);
  }
}
