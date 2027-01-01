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
      return badRequest("Request body is not valid JSON");
    }

    const parsed = createLinkSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid link parameters", parsed.error.flatten());
    }

    const { id } = await context.params;
    const link = await addBrickLink(
      id,
      parsed.data.to_brick_id,
      parsed.data.relation,
      parsed.data.note
    );
    if (!link) return badRequest("Cannot create link: target brick not found or identical to source brick");

    return created({ link });
  } catch (err) {
    return serverError(err);
  }
}
