import { getRequestMember } from "@/lib/auth";
import {
  deleteCollectionOwned,
  getCollectionOwned,
  updateCollectionOwned,
} from "@/lib/bricks";
import { badRequest, notFound, ok, serverError, unauthorized } from "@/lib/http";
import { patchCollectionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    const { id } = await context.params;
    const collection = await getCollectionOwned(id, member.id);
    if (!collection) return notFound("未找到该收藏分组");

    return ok({ collection });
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

    const parsed = patchCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "更新参数无效", parsed.error.flatten());
    }

    const { id } = await context.params;
    const collection = await updateCollectionOwned(id, member.id, parsed.data);
    if (!collection) return notFound("未找到该收藏分组");

    return ok({ collection });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    const { id } = await context.params;
    const deleted = await deleteCollectionOwned(id, member.id);
    if (!deleted) return notFound("未找到该收藏分组");

    return ok({ deleted: true });
  } catch (err) {
    return serverError(err);
  }
}
