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
      return badRequest("Request body is not valid JSON");
    }

    const parsed = toggleCollectionBrickSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Parameter validation failed", parsed.error.flatten());
    }

    const { id } = await context.params;
    const result = await toggleBrickInCollection(
      id,
      member.id,
      parsed.data.brick_id,
      parsed.data.action
    );
    if (!result) return notFound("Collection or target brick not found");

    return ok(result);
  } catch (err) {
    return serverError(err);
  }
}
