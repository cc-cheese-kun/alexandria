import { NextResponse } from "next/server";

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function created<T>(data: T): NextResponse {
  return NextResponse.json(data, { status: 201 });
}

export function badRequest(message: string, details?: unknown): NextResponse {
  return NextResponse.json({ error: message, details }, { status: 400 });
}

export function unauthorized(message = "请先登录或提供有效的 Bearer API Token"): NextResponse {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function forbidden(message = "你没有权限执行此操作"): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function notFound(message = "未找到目标资源"): NextResponse {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function conflict(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 409 });
}

export function serverError(err: unknown): NextResponse {
  const msg = err instanceof Error ? err.message : "服务器内部错误";
  console.error("[Alexandria API Error]", err);
  return NextResponse.json({ error: msg }, { status: 500 });
}

export function getBaseUrl(req?: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_BASE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/$/, "");
  if (req) {
    try {
      const u = new URL(req.url);
      return `${u.protocol}//${u.host}`;
    } catch {
      // fallback
    }
  }
  return "http://localhost:3000";
}
