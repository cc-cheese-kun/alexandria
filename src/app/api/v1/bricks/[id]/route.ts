import { getRequestMember } from "@/lib/auth";
import { getBrickDetail, updateBrick } from "@/lib/bricks";
import {
  badRequest,
  forbidden,
  getBaseUrl,
  notFound,
  ok,
  serverError,
  unauthorized,
} from "@/lib/http";
import { patchBrickSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const viewer = await getRequestMember(req);
    const detail = await getBrickDetail(id, viewer?.id);
    if (!detail) return notFound("未找到该知识砖块");

    const url = new URL(req.url);
    if (url.searchParams.get("format") === "machine") {
      const b = detail.brick;
      return ok({
        id: b.id,
        slug: b.slug,
        category: b.category,
        title: b.title,
        author: b.author,
        tags: b.tags,
        source_status: b.source_status,
        language: b.language,
        machine_json: b.machine_json,
        human_url: `${getBaseUrl(req)}/bricks/${b.id}`,
        updated_at: b.updated_at,
      });
    }

    return ok(detail);
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(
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

    const parsed = patchBrickSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "更新参数无效", parsed.error.flatten());
    }

    const { id } = await context.params;
    const result = await updateBrick(id, parsed.data, member.id);
    if (result.error === "not_found") return notFound("未找到该知识砖块");
    if (result.error === "forbidden") return forbidden("仅作者本人可修改正文与元信息，其他成员可补充机器读取层");

    return ok({ brick: result.brick });
  } catch (err) {
    return serverError(err);
  }
}
