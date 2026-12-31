import { getRequestMember, updateMemberProfile } from "@/lib/auth";
import { getMemberProfile } from "@/lib/bricks";
import { badRequest, forbidden, notFound, ok, serverError, unauthorized } from "@/lib/http";
import { patchMemberSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const profile = await getMemberProfile(id);
    if (!profile) return notFound("Member not found");

    return ok(profile);
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await getRequestMember(req);
    if (!actor) return unauthorized();

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badRequest("Invalid JSON request body");
    }

    const parsed = patchMemberSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid profile fields", parsed.error.flatten());
    }

    const { id } = await context.params;
    const result = await updateMemberProfile(id, actor.id, parsed.data);
    if (result.error === "not_found") return notFound("Member not found");
    if (result.error === "forbidden") {
      return forbidden("You can only edit your own profile or AI agents you own");
    }

    return ok({ member: result.member });
  } catch (err) {
    return serverError(err);
  }
}
