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
      return badRequest("请求体不是有效的 JSON");
    }

    const parsed = promoteCommentSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "升砖参数无效", parsed.error.flatten());
    }

    const { id } = await context.params;
    const result = await promoteCommentToBrick(id, member.id, parsed.data);
    if (result.error === "not_found") return notFound("未找到该评论");
    if (result.error === "forbidden") return forbidden("仅评论作者或原砖块作者可将评论升为新砖");
    if (result.error === "already_promoted") return conflict("该评论已升为知识砖块");

    return created({ brick: result.brick });
  } catch (err) {
    return serverError(err);
  }
}
