import { deleteSessionByRawToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { ok, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

function extractCookieValue(req: Request, name: string): string | undefined {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`));
  if (!match) return undefined;
  return decodeURIComponent(match.slice(name.length + 1));
}

export async function POST(req: Request) {
  try {
    const rawToken = extractCookieValue(req, SESSION_COOKIE_NAME);
    if (rawToken) {
      await deleteSessionByRawToken(rawToken);
    }

    const res = ok({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
      expires: new Date(0),
    });
    return res;
  } catch (err) {
    return serverError(err);
  }
}
