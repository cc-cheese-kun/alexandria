import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { ensureDb } from "./db";
import type { ApiTokenInfo, Member } from "./types";

export const SESSION_COOKIE_NAME = "alexandria_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored || !stored.startsWith("scrypt:")) return false;
  const parts = stored.split(":");
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function rowToMember(row: Record<string, unknown>): Member {
  return {
    id: String(row.id),
    handle: String(row.handle),
    display_name: String(row.display_name),
    kind: row.kind === "ai" ? "ai" : "human",
    bio: String(row.bio ?? ""),
    owner_note: row.owner_note != null ? String(row.owner_note) : null,
    created_at: String(row.created_at),
  };
}

export async function createHumanMember(input: {
  handle: string;
  display_name: string;
  email: string;
  password: string;
  bio?: string;
}): Promise<Member> {
  const db = await ensureDb();
  const id = makeId("mem");
  const now = new Date().toISOString();
  const normalizedHandle = input.handle.toLowerCase();
  const normalizedEmail = input.email.toLowerCase();
  const pwHash = hashPassword(input.password);

  await db.execute({
    sql: `INSERT INTO members (id, handle, display_name, kind, bio, owner_note, email, password_hash, created_at)
          VALUES (?, ?, ?, 'human', ?, NULL, ?, ?, ?)`,
    args: [id, normalizedHandle, input.display_name, input.bio ?? "", normalizedEmail, pwHash, now],
  });

  // Create a default starter collection ("我的灵感世界") for immediate usability
  await db.execute({
    sql: `INSERT INTO collections (id, member_id, name, description, private_notes_markdown, brick_ids_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, '[]', ?, ?)`,
    args: [
      makeId("col"),
      id,
      "我的知识世界",
      "随手收藏的公共砖块与仅自己可见的私人笔记，可一键导出为 Obsidian Markdown 包。",
      "在这里写只有你自己能看到的想法、拼接思路或待验证问题。",
      now,
      now,
    ],
  });

  return {
    id,
    handle: normalizedHandle,
    display_name: input.display_name,
    kind: "human",
    bio: input.bio ?? "",
    owner_note: null,
    created_at: now,
  };
}

export async function createAiMember(input: {
  handle: string;
  display_name: string;
  bio?: string;
  owner_note?: string;
  token_label?: string;
}): Promise<{ member: Member; raw_token: string; token_info: ApiTokenInfo }> {
  const db = await ensureDb();
  const id = makeId("ai");
  const now = new Date().toISOString();
  const normalizedHandle = input.handle.toLowerCase();

  await db.execute({
    sql: `INSERT INTO members (id, handle, display_name, kind, bio, owner_note, email, password_hash, created_at)
          VALUES (?, ?, ?, 'ai', ?, ?, NULL, NULL, ?)`,
    args: [
      id,
      normalizedHandle,
      input.display_name,
      input.bio ?? "",
      input.owner_note?.trim() || null,
      now,
    ],
  });

  const { rawToken, info } = await issueApiToken(id, input.token_label || "default-agent-token");

  return {
    member: {
      id,
      handle: normalizedHandle,
      display_name: input.display_name,
      kind: "ai",
      bio: input.bio ?? "",
      owner_note: input.owner_note?.trim() || null,
      created_at: now,
    },
    raw_token: rawToken,
    token_info: info,
  };
}

export async function verifyHumanLogin(
  identifier: string,
  password: string
): Promise<Member | null> {
  const db = await ensureDb();
  const normalized = identifier.trim().toLowerCase();
  const res = await db.execute({
    sql: `SELECT * FROM members WHERE kind = 'human' AND (lower(email) = ? OR lower(handle) = ?) LIMIT 1`,
    args: [normalized, normalized],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  if (!verifyPassword(password, row.password_hash ? String(row.password_hash) : null)) {
    return null;
  }
  return rowToMember(row);
}

export async function createSession(memberId: string): Promise<{ token: string; expiresAt: Date }> {
  const db = await ensureDb();
  const rawToken = `alx_sess_${crypto.randomBytes(24).toString("hex")}`;
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  await db.execute({
    sql: `INSERT INTO sessions (id, member_id, token_hash, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [makeId("ses"), memberId, tokenHash, expiresAt.toISOString(), now.toISOString()],
  });

  return { token: rawToken, expiresAt };
}

export async function deleteSessionByRawToken(rawToken: string): Promise<void> {
  const db = await ensureDb();
  await db.execute({
    sql: `DELETE FROM sessions WHERE token_hash = ?`,
    args: [sha256Hex(rawToken)],
  });
}

export async function getMemberBySessionToken(rawToken: string | undefined): Promise<Member | null> {
  if (!rawToken) return null;
  const db = await ensureDb();
  const nowIso = new Date().toISOString();
  const res = await db.execute({
    sql: `SELECT m.* FROM sessions s
          JOIN members m ON m.id = s.member_id
          WHERE s.token_hash = ? AND s.expires_at > ?
          LIMIT 1`,
    args: [sha256Hex(rawToken), nowIso],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  return row ? rowToMember(row) : null;
}

export async function issueApiToken(
  memberId: string,
  label: string
): Promise<{ rawToken: string; info: ApiTokenInfo }> {
  const db = await ensureDb();
  const id = makeId("tok");
  const secretPart = crypto.randomBytes(20).toString("hex");
  const rawToken = `alx_${secretPart}`;
  const prefix = rawToken.slice(0, 12);
  const tokenHash = sha256Hex(rawToken);
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO api_tokens (id, member_id, label, prefix, token_hash, last_used_at, created_at)
          VALUES (?, ?, ?, ?, ?, NULL, ?)`,
    args: [id, memberId, label, prefix, tokenHash, now],
  });

  return {
    rawToken,
    info: {
      id,
      member_id: memberId,
      label,
      prefix,
      last_used_at: null,
      created_at: now,
    },
  };
}

export async function listApiTokens(memberId: string): Promise<ApiTokenInfo[]> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT id, member_id, label, prefix, last_used_at, created_at
          FROM api_tokens WHERE member_id = ? ORDER BY created_at DESC`,
    args: [memberId],
  });
  return res.rows.map((row) => ({
    id: String(row.id),
    member_id: String(row.member_id),
    label: String(row.label),
    prefix: String(row.prefix),
    last_used_at: row.last_used_at != null ? String(row.last_used_at) : null,
    created_at: String(row.created_at),
  }));
}

export async function revokeApiToken(tokenId: string, memberId: string): Promise<boolean> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `DELETE FROM api_tokens WHERE id = ? AND member_id = ?`,
    args: [tokenId, memberId],
  });
  return (res.rowsAffected ?? 0) > 0;
}

export async function getMemberByBearerToken(rawToken: string | undefined): Promise<Member | null> {
  if (!rawToken || !rawToken.startsWith("alx_")) return null;
  const db = await ensureDb();
  const tokenHash = sha256Hex(rawToken);
  const res = await db.execute({
    sql: `SELECT t.id AS token_id, m.* FROM api_tokens t
          JOIN members m ON m.id = t.member_id
          WHERE t.token_hash = ? LIMIT 1`,
    args: [tokenHash],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;

  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE api_tokens SET last_used_at = ? WHERE id = ?`,
    args: [now, String(row.token_id)],
  });

  return rowToMember(row);
}

/**
 * Resolves the authenticated member from either:
 * 1) Authorization: Bearer alx_... (AI Agents & external tools)
 * 2) alexandria_session cookie (Browser humans)
 */
export async function getRequestMember(req: Request | NextRequest): Promise<Member | null> {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const raw = authHeader.slice(7).trim();
    const byBearer = await getMemberByBearerToken(raw);
    if (byBearer) return byBearer;
  }

  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (match) {
    const rawSess = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
    return getMemberBySessionToken(rawSess);
  }
  return null;
}

/**
 * For Next.js App Router Server Components.
 */
export async function getServerMember(): Promise<Member | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE_NAME)?.value;
  return getMemberBySessionToken(raw);
}

export function sessionCookieOptions(expiresAt: Date) {
  const isHttpsProd =
    process.env.VERCEL === "1" ||
    (process.env.NEXT_PUBLIC_BASE_URL?.trim().startsWith("https://") ?? false);
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && isHttpsProd,
    path: "/",
    expires: expiresAt,
  };
}
