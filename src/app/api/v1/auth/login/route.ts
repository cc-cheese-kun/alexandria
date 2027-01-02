import { createSession, sessionCookieOptions, verifyHumanLogin } from "@/lib/auth";
import { badRequest, ok, serverError, tooManyRequests, unauthorized } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { loginHumanSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rate = checkRateLimit(req, "auth-login", 20, 60_000);
  if (!rate.allowed) return tooManyRequests(rate.retryAfterMs);

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON");
    }

    const parsed = loginHumanSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid login parameters", parsed.error.flatten());
    }

    const member = await verifyHumanLogin(parsed.data.identifier, parsed.data.password);
    if (!member) {
      return unauthorized("Invalid email/handle or password");
    }

    const { token, expiresAt } = await createSession(member.id);
    const { name, ...cookieOpts } = sessionCookieOptions(expiresAt);

    const res = ok({ member });
    res.cookies.set(name, token, cookieOpts);
    return res;
  } catch (err) {
    return serverError(err);
  }
}
