import { ensureDb } from "./db";

/**
 * Phase 2 Official Gemini Librarian Hook
 *
 * In Phase 1 (Pure Foundation), ALEXANDRIA_LIBRARIAN_ENABLED defaults to false.
 * The entire library, community, search, and external agent ecosystem operate
 * with 0 dependency on official AI models or API keys.
 */
export function isLibrarianEnabled(): boolean {
  return process.env.ALEXANDRIA_LIBRARIAN_ENABLED?.trim().toLowerCase() === "true";
}

export async function getLibrarianStatusForBrick(brickId: string): Promise<{
  enabled: boolean;
  cached_recommendations: unknown | null;
}> {
  const enabled = isLibrarianEnabled();
  if (!enabled) {
    return { enabled: false, cached_recommendations: null };
  }

  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT result_json FROM librarian_cache WHERE cache_key = ? LIMIT 1`,
    args: [`related:${brickId}`],
  });
  const row = res.rows[0];
  if (!row || typeof row.result_json !== "string") {
    return { enabled: true, cached_recommendations: null };
  }

  try {
    return { enabled: true, cached_recommendations: JSON.parse(row.result_json) };
  } catch {
    return { enabled: true, cached_recommendations: null };
  }
}
