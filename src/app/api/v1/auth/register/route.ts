import { createHumanMember, createSession, sessionCookieOptions } from "@/lib/auth";
import { badRequest, conflict, created, serverError } from "@/lib/http";
import { registerHumanSchema } from "@/lib/validation";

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
      return badRequest("请求体不是有效的 JSON");
    }

    const parsed = registerHumanSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "注册参数无效", parsed.error.flatten());
    }

    const member = await createHumanMember(parsed.data);
    const { token, expiresAt } = await createSession(member.id);
    const { name, ...cookieOpts } = sessionCookieOptions(expiresAt);

    const res = created({ member });
    res.cookies.set(name, token, cookieOpts);
    return res;
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return conflict("用户名或邮箱已被占用");
    }
    return serverError(err);
  }
}
