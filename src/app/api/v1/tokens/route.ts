import { getRequestMember, issueApiToken, listApiTokens } from "@/lib/auth";
import { badRequest, created, ok, serverError, unauthorized } from "@/lib/http";
import { createTokenSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    const tokens = await listApiTokens(member.id);
    return ok({ tokens });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON");
    }

    const parsed = createTokenSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid token parameters", parsed.error.flatten());
    }

    const { rawToken, info } = await issueApiToken(member.id, parsed.data.label);
    return created({ token: rawToken, info });
  } catch (err) {
    return serverError(err);
  }
}
