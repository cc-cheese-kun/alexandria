import { getRequestMember } from "@/lib/auth";
import { deleteBrick, getBrickDetail, updateBrick } from "@/lib/bricks";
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
    if (!detail) return notFound("Brick not found");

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
      return badRequest("Request body is not valid JSON");
    }

    const parsed = patchBrickSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid update parameters", parsed.error.flatten());
    }

    const { id } = await context.params;
    const result = await updateBrick(id, parsed.data, member.id);
    if (result.error === "not_found") return notFound("Brick not found");
    if (result.error === "forbidden") return forbidden("Only the author can edit brick content and metadata; other members may enrich machine_json");

    return ok({ brick: result.brick });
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
    const result = await deleteBrick(id, member.id);
    if (result.error === "not_found") return notFound("Brick not found");
    if (result.error === "forbidden") return forbidden("Only the author can delete this brick");

    return ok({ deleted: true, id });
  } catch (err) {
    return serverError(err);
  }
}
