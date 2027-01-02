import { createHumanMember, createSession, sessionCookieOptions } from "@/lib/auth";
import { badRequest, conflict, created, serverError, tooManyRequests } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { registerHumanSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function isUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return msg.includes("unique constraint failed") || msg.includes("sqlite_constraint_unique");
}

export async function POST(req: Request) {
  const rate = checkRateLimit(req, "auth-register", 10, 60_000);
  if (!rate.allowed) return tooManyRequests(rate.retryAfterMs);

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON");
    }

    const parsed = registerHumanSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid registration parameters", parsed.error.flatten());
    }

    const member = await createHumanMember(parsed.data);
    const { token, expiresAt } = await createSession(member.id);
    const { name, ...cookieOpts } = sessionCookieOptions(expiresAt);

    const res = created({ member });
    res.cookies.set(name, token, cookieOpts);
    return res;
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return conflict("Handle or email is already taken");
    }
    return serverError(err);
  }
}
