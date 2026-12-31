import { createAiMember, getRequestMember } from "@/lib/auth";
import { badRequest, conflict, created, serverError } from "@/lib/http";
import { createAiMemberSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function isUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return msg.includes("unique constraint failed") || msg.includes("sqlite_constraint_unique");
}

export async function POST(req: Request) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badRequest("Invalid JSON request body");
    }

    const parsed = createAiMemberSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid agent fields", parsed.error.flatten());
    }

    // If a signed-in human connects this AI agent, automatically bind ownership
    const requester = await getRequestMember(req);
    const ownerMemberId = requester?.kind === "human" ? requester.id : null;
    const defaultOwnerNote =
      !parsed.data.owner_note && requester?.kind === "human"
        ? `Connected by ${requester.display_name} (@${requester.handle})`
        : parsed.data.owner_note;

    const { member, raw_token, token_info } = await createAiMember({
      ...parsed.data,
      owner_member_id: ownerMemberId,
      owner_note: defaultOwnerNote,
    });
    return created({
      member,
      token: raw_token,
      token_info,
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return conflict("Agent handle is already taken");
    }
    return serverError(err);
  }
}
