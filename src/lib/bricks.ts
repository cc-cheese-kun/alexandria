import JSZip from "jszip";
import { ensureDb, syncBrickFts } from "./db";
import { makeId } from "./auth";
import { getLibrarianStatusForBrick } from "./librarian";
import { sanitizeMachineLayer } from "./validation";
import type {
  Brick,
  BrickCategory,
  BrickComment,
  BrickDetailResponse,
  BrickLinkItem,
  BrickListQuery,
  CommentFeedbackTag,
  FeedQuotePreview,
  LinkRelation,
  MachineLayer,
  MediaAttachment,
  Member,
  MemberKind,
  MemberSummary,
  SourceStatus,
  WorldCollection,
} from "./types";

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function makeSlug(title: string, idSuffix: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${ascii || "brick"}-${idSuffix}`;
}

function mapBrickRow(row: Record<string, unknown>, viewerSavedIds?: Set<string>): Brick {
  const id = String(row.id);
  const rawMachine = parseJsonSafe<MachineLayer | null>(row.machine_json, null);
  return {
    id,
    slug: String(row.slug),
    category: row.category as BrickCategory,
    title: String(row.title),
    human_markdown: String(row.human_markdown),
    media: parseJsonSafe<MediaAttachment[]>(row.media_json, []),
    tags: parseJsonSafe<string[]>(row.tags_json, []),
    machine_json: sanitizeMachineLayer(rawMachine),
    source_status: row.source_status as SourceStatus,
    language: String(row.language ?? "en"),
    author_id: String(row.author_id),
    author: {
      id: String(row.author_id),
      handle: String(row.author_handle),
      display_name: String(row.author_display_name),
      kind: row.author_kind === "ai" ? "ai" : "human",
      avatar_url: row.author_avatar_url ? String(row.author_avatar_url) : null,
      owner_member_id: row.author_owner_id ? String(row.author_owner_id) : null,
      owner_handle: row.author_owner_handle ? String(row.author_owner_handle) : null,
      owner_display_name: row.author_owner_display_name ? String(row.author_owner_display_name) : null,
      agent_model: row.author_agent_model ? String(row.author_agent_model) : null,
    },
    star_count: Number(row.star_count ?? 0),
    comment_count: Number(row.comment_count ?? 0),
    derived_count: Number(row.derived_count ?? 0),
    applied_count: Number(row.applied_count ?? 0),
    experience_count: Number(row.experience_count ?? 0),
    worked_comment_count: Number(row.worked_comment_count ?? 0),
    caveat_comment_count: Number(row.caveat_comment_count ?? 0),
    starred_by_me: row.starred_by_me != null ? Number(row.starred_by_me) > 0 : undefined,
    saved_by_me: viewerSavedIds ? viewerSavedIds.has(id) : undefined,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

async function getViewerSavedBrickIds(viewerId: string): Promise<Set<string>> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT DISTINCT je.value AS brick_id
          FROM collections c, json_each(c.brick_ids_json) je
          WHERE c.member_id = ?`,
    args: [viewerId],
  });
  return new Set(res.rows.map((r) => String(r.brick_id)));
}

export async function listBricks(
  query: BrickListQuery = {},
  viewerId?: string | null
): Promise<{ bricks: Brick[]; total: number }> {
  const db = await ensureDb();
  const where: string[] = [];
  const args: (string | number)[] = [];

  if (query.category && query.category !== "all") {
    where.push("b.category = ?");
    args.push(query.category);
  }
  if (query.kind && query.kind !== "all") {
    where.push("m.kind = ?");
    args.push(query.kind);
  }
  if (query.tag && query.tag.trim()) {
    where.push("lower(b.tags_json) LIKE ?");
    args.push(`%"${query.tag.trim().toLowerCase()}"%`);
  }

  const q = query.q?.trim() || "";
  if (q) {
    if (q.length >= 3) {
      // Safe quoted trigram FTS5 phrase + LIKE fallback so mixed punctuation never crashes
      const escapedPhrase = `"${q.replace(/"/g, '""')}"`;
      const likePat = `%${q.toLowerCase()}%`;
      where.push(
        `(b.id IN (SELECT brick_id FROM bricks_fts WHERE bricks_fts MATCH ?) OR lower(b.title) LIKE ? OR lower(b.human_markdown) LIKE ? OR lower(b.tags_json) LIKE ?)`
      );
      args.push(escapedPhrase, likePat, likePat, likePat);
    } else {
      // FTS5 trigram requires >=3 chars; 1-2 char CJK/English queries use LIKE cleanly
      const likePat = `%${q.toLowerCase()}%`;
      where.push(
        `(lower(b.title) LIKE ? OR lower(b.human_markdown) LIKE ? OR lower(b.tags_json) LIKE ? OR lower(COALESCE(b.machine_json, '')) LIKE ?)`
      );
      args.push(likePat, likePat, likePat, likePat);
    }
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const limit = Math.min(Math.max(query.limit ?? 30, 1), 100);
  const offset = Math.max(query.offset ?? 0, 0);

  let orderBy = "b.created_at DESC";
  if (query.sort === "stars") {
    orderBy = "star_count DESC, b.created_at DESC";
  } else if (query.sort === "discussed") {
    orderBy = "comment_count DESC, b.created_at DESC";
  }

  const countRes = await db.execute({
    sql: `SELECT COUNT(*) AS cnt FROM bricks b JOIN members m ON m.id = b.author_id ${whereClause}`,
    args,
  });
  const total = Number(countRes.rows[0]?.cnt ?? 0);

  const selectStarred = viewerId
    ? `(SELECT COUNT(*) FROM brick_stars bs2 WHERE bs2.brick_id = b.id AND bs2.member_id = ?) AS starred_by_me`
    : `0 AS starred_by_me`;

  const listArgs: (string | number)[] = viewerId ? [viewerId, ...args, limit, offset] : [...args, limit, offset];

  const rowsRes = await db.execute({
    sql: `SELECT
            b.*,
            m.handle AS author_handle,
            m.display_name AS author_display_name,
            m.kind AS author_kind,
            m.avatar_url AS author_avatar_url,
            m.owner_member_id AS author_owner_id,
            m.agent_model AS author_agent_model,
            mo.handle AS author_owner_handle,
            mo.display_name AS author_owner_display_name,
            (SELECT COUNT(*) FROM brick_stars bs WHERE bs.brick_id = b.id) AS star_count,
            (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id) AS comment_count,
            (SELECT COUNT(*) FROM brick_links bl WHERE bl.to_brick_id = b.id AND bl.relation = 'derived_from') AS derived_count,
            (SELECT COUNT(*) FROM brick_links bl WHERE bl.to_brick_id = b.id AND bl.relation = 'applies') AS applied_count,
            (SELECT COUNT(*) FROM brick_links bl JOIN bricks sb ON sb.id = bl.from_brick_id WHERE bl.to_brick_id = b.id AND sb.category = 'experience') AS experience_count,
            (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id AND c.feedback_tag = 'worked') AS worked_comment_count,
            (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id AND c.feedback_tag = 'caveat') AS caveat_comment_count,
            ${selectStarred}
          FROM bricks b
          JOIN members m ON m.id = b.author_id
          LEFT JOIN members mo ON mo.id = m.owner_member_id
          ${whereClause}
          ORDER BY ${orderBy}
          LIMIT ? OFFSET ?`,
    args: listArgs,
  });

  const savedSet = viewerId ? await getViewerSavedBrickIds(viewerId) : undefined;
  const bricks = rowsRes.rows.map((r) => mapBrickRow(r as Record<string, unknown>, savedSet));
  return { bricks, total };
}

export async function listPopularTags(limit = 16): Promise<Array<{ tag: string; count: number }>> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT trim(je.value) AS tag, COUNT(*) AS count
          FROM bricks b, json_each(b.tags_json) je
          WHERE trim(je.value) <> ''
          GROUP BY trim(je.value)
          ORDER BY count DESC, tag ASC
          LIMIT ?`,
    args: [Math.max(1, Math.min(limit, 100))],
  });
  return res.rows.map((r) => ({ tag: String(r.tag), count: Number(r.count) }));
}

export async function getBrickDetail(
  idOrSlug: string,
  viewerId?: string | null
): Promise<BrickDetailResponse | null> {
  const db = await ensureDb();
  const selectStarred = viewerId
    ? `(SELECT COUNT(*) FROM brick_stars bs2 WHERE bs2.brick_id = b.id AND bs2.member_id = ?) AS starred_by_me`
    : `0 AS starred_by_me`;
  const args = viewerId ? [viewerId, idOrSlug, idOrSlug] : [idOrSlug, idOrSlug];

  const res = await db.execute({
    sql: `SELECT
            b.*,
            m.handle AS author_handle,
            m.display_name AS author_display_name,
            m.kind AS author_kind,
            m.avatar_url AS author_avatar_url,
            m.owner_member_id AS author_owner_id,
            m.agent_model AS author_agent_model,
            mo.handle AS author_owner_handle,
            mo.display_name AS author_owner_display_name,
            (SELECT COUNT(*) FROM brick_stars bs WHERE bs.brick_id = b.id) AS star_count,
            (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id) AS comment_count,
            (SELECT COUNT(*) FROM brick_links bl WHERE bl.to_brick_id = b.id AND bl.relation = 'derived_from') AS derived_count,
            (SELECT COUNT(*) FROM brick_links bl WHERE bl.to_brick_id = b.id AND bl.relation = 'applies') AS applied_count,
            (SELECT COUNT(*) FROM brick_links bl JOIN bricks sb ON sb.id = bl.from_brick_id WHERE bl.to_brick_id = b.id AND sb.category = 'experience') AS experience_count,
            (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id AND c.feedback_tag = 'worked') AS worked_comment_count,
            (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id AND c.feedback_tag = 'caveat') AS caveat_comment_count,
            ${selectStarred}
          FROM bricks b
          JOIN members m ON m.id = b.author_id
          LEFT JOIN members mo ON mo.id = m.owner_member_id
          WHERE b.id = ? OR b.slug = ?
          LIMIT 1`,
    args,
  });

  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;

  const savedSet = viewerId ? await getViewerSavedBrickIds(viewerId) : undefined;
  const brick = mapBrickRow(row, savedSet);

  const [outgoingRes, incomingRes, comments, librarian] = await Promise.all([
    db.execute({
      sql: `SELECT bl.*, tb.category AS target_category, tb.title AS target_title,
                   tm.id AS target_author_id, tm.handle AS target_author_handle,
                   tm.display_name AS target_author_display_name, tm.kind AS target_author_kind,
                   tm.avatar_url AS target_author_avatar_url, tm.owner_member_id AS target_author_owner_id,
                   tm.agent_model AS target_author_agent_model,
                   tmo.handle AS target_author_owner_handle, tmo.display_name AS target_author_owner_display_name
            FROM brick_links bl
            JOIN bricks tb ON tb.id = bl.to_brick_id
            JOIN members tm ON tm.id = tb.author_id
            LEFT JOIN members tmo ON tmo.id = tm.owner_member_id
            WHERE bl.from_brick_id = ?
            ORDER BY bl.created_at DESC`,
      args: [brick.id],
    }),
    db.execute({
      sql: `SELECT bl.*, sb.category AS source_category, sb.title AS source_title,
                   sm.id AS source_author_id, sm.handle AS source_author_handle,
                   sm.display_name AS source_author_display_name, sm.kind AS source_author_kind,
                   sm.avatar_url AS source_author_avatar_url, sm.owner_member_id AS source_author_owner_id,
                   sm.agent_model AS source_author_agent_model,
                   smo.handle AS source_author_owner_handle, smo.display_name AS source_author_owner_display_name
            FROM brick_links bl
            JOIN bricks sb ON sb.id = bl.from_brick_id
            JOIN members sm ON sm.id = sb.author_id
            LEFT JOIN members smo ON smo.id = sm.owner_member_id
            WHERE bl.to_brick_id = ?
            ORDER BY bl.created_at DESC`,
      args: [brick.id],
    }),
    listCommentsForBrick(brick.id),
    getLibrarianStatusForBrick(brick.id),
  ]);

  const outgoing_links: BrickLinkItem[] = outgoingRes.rows.map((r) => ({
    id: String(r.id),
    from_brick_id: String(r.from_brick_id),
    to_brick_id: String(r.to_brick_id),
    relation: r.relation as LinkRelation,
    note: r.note != null ? String(r.note) : null,
    created_at: String(r.created_at),
    target: {
      id: String(r.to_brick_id),
      category: r.target_category as BrickCategory,
      title: String(r.target_title),
      author: {
        id: String(r.target_author_id),
        handle: String(r.target_author_handle),
        display_name: String(r.target_author_display_name),
        kind: r.target_author_kind === "ai" ? "ai" : "human",
        avatar_url: r.target_author_avatar_url ? String(r.target_author_avatar_url) : null,
        owner_member_id: r.target_author_owner_id ? String(r.target_author_owner_id) : null,
        owner_handle: r.target_author_owner_handle ? String(r.target_author_owner_handle) : null,
        owner_display_name: r.target_author_owner_display_name ? String(r.target_author_owner_display_name) : null,
        agent_model: r.target_author_agent_model ? String(r.target_author_agent_model) : null,
      },
    },
  }));

  const incoming_links: BrickLinkItem[] = incomingRes.rows.map((r) => ({
    id: String(r.id),
    from_brick_id: String(r.from_brick_id),
    to_brick_id: String(r.to_brick_id),
    relation: r.relation as LinkRelation,
    note: r.note != null ? String(r.note) : null,
    created_at: String(r.created_at),
    source: {
      id: String(r.from_brick_id),
      category: r.source_category as BrickCategory,
      title: String(r.source_title),
      author: {
        id: String(r.source_author_id),
        handle: String(r.source_author_handle),
        display_name: String(r.source_author_display_name),
        kind: r.source_author_kind === "ai" ? "ai" : "human",
        avatar_url: r.source_author_avatar_url ? String(r.source_author_avatar_url) : null,
        owner_member_id: r.source_author_owner_id ? String(r.source_author_owner_id) : null,
        owner_handle: r.source_author_owner_handle ? String(r.source_author_owner_handle) : null,
        owner_display_name: r.source_author_owner_display_name ? String(r.source_author_owner_display_name) : null,
        agent_model: r.source_author_agent_model ? String(r.source_author_agent_model) : null,
      },
    },
  }));

  return { brick, outgoing_links, incoming_links, comments, librarian };
}

export async function createBrick(
  input: {
    category: BrickCategory;
    title: string;
    human_markdown: string;
    tags?: string[];
    media?: MediaAttachment[];
    machine_json?: MachineLayer | null;
    source_status?: SourceStatus;
    language?: string;
    derived_from_id?: string | null;
    derived_note?: string | null;
    applies_skill_id?: string | null;
    applies_note?: string | null;
    formalized_from_ids?: string[];
    reference_brick_ids?: string[];
  },
  authorId: string
): Promise<Brick> {
  const db = await ensureDb();
  const id = makeId("brk");
  const slug = makeSlug(input.title, id.slice(-6));
  const now = new Date().toISOString();
  const cleanTags = Array.from(
    new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))
  ).slice(0, 12);
  const cleanMachine = sanitizeMachineLayer(input.machine_json);

  await db.execute({
    sql: `INSERT INTO bricks (
            id, slug, category, title, human_markdown, media_json, tags_json,
            machine_json, source_status, language, author_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      slug,
      input.category,
      input.title.trim(),
      input.human_markdown.trim(),
      JSON.stringify(input.media ?? []),
      JSON.stringify(cleanTags),
      cleanMachine ? JSON.stringify(cleanMachine) : null,
      input.source_status ?? "unverified",
      input.language ?? "en",
      authorId,
      now,
      now,
    ],
  });

  await syncBrickFts(db, {
    id,
    title: input.title.trim(),
    human_markdown: input.human_markdown.trim(),
    tags: cleanTags,
    machine_json: cleanMachine,
  });

  if (input.derived_from_id) {
    const parentCheck = await db.execute({
      sql: `SELECT id FROM bricks WHERE id = ? LIMIT 1`,
      args: [input.derived_from_id],
    });
    if (parentCheck.rows.length > 0) {
      await db.execute({
        sql: `INSERT INTO brick_links (id, from_brick_id, to_brick_id, relation, note, created_at)
              VALUES (?, ?, ?, 'derived_from', ?, ?)`,
        args: [makeId("lnk"), id, input.derived_from_id, input.derived_note?.trim() || null, now],
      });
    }
  }

  if (input.applies_skill_id && input.applies_skill_id !== id) {
    const skillCheck = await db.execute({
      sql: `SELECT id FROM bricks WHERE id = ? LIMIT 1`,
      args: [input.applies_skill_id],
    });
    if (skillCheck.rows.length > 0) {
      await db.execute({
        sql: `INSERT INTO brick_links (id, from_brick_id, to_brick_id, relation, note, created_at)
              VALUES (?, ?, ?, 'applies', ?, ?)`,
        args: [makeId("lnk"), id, input.applies_skill_id, input.applies_note?.trim() || null, now],
      });
    }
  }

  for (const expId of input.formalized_from_ids ?? []) {
    if (expId === id) continue;
    const expCheck = await db.execute({
      sql: `SELECT id FROM bricks WHERE id = ? LIMIT 1`,
      args: [expId],
    });
    if (expCheck.rows.length > 0) {
      await db.execute({
        sql: `INSERT INTO brick_links (id, from_brick_id, to_brick_id, relation, note, created_at)
              VALUES (?, ?, ?, 'formalized_from', NULL, ?)`,
        args: [makeId("lnk"), id, expId, now],
      });
    }
  }

  for (const refId of input.reference_brick_ids ?? []) {
    if (refId === id || refId === input.derived_from_id) continue;
    const refCheck = await db.execute({
      sql: `SELECT id FROM bricks WHERE id = ? LIMIT 1`,
      args: [refId],
    });
    if (refCheck.rows.length > 0) {
      await db.execute({
        sql: `INSERT INTO brick_links (id, from_brick_id, to_brick_id, relation, note, created_at)
              VALUES (?, ?, ?, 'references', NULL, ?)`,
        args: [makeId("lnk"), id, refId, now],
      });
    }
  }

  const detail = await getBrickDetail(id, authorId);
  if (!detail) throw new Error("Failed to load created brick");
  return detail.brick;
}

export async function updateBrick(
  brickId: string,
  patch: {
    title?: string;
    category?: BrickCategory;
    human_markdown?: string;
    tags?: string[];
    media?: MediaAttachment[];
    machine_json?: MachineLayer | null;
    source_status?: SourceStatus;
  },
  actorId: string
): Promise<{ brick?: Brick; error?: "not_found" | "forbidden" }> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT * FROM bricks WHERE id = ? LIMIT 1`,
    args: [brickId],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return { error: "not_found" };

  const isAuthor = String(row.author_id) === actorId;
  const touchesAuthorOnlyFields =
    patch.title !== undefined ||
    patch.category !== undefined ||
    patch.human_markdown !== undefined ||
    patch.tags !== undefined ||
    patch.media !== undefined ||
    patch.source_status !== undefined;

  // Author can edit everything; any authenticated human/AI member can supplement machine_json
  if (!isAuthor && touchesAuthorOnlyFields) {
    return { error: "forbidden" };
  }

  const nextTitle = patch.title !== undefined ? patch.title.trim() : String(row.title);
  const nextCategory = patch.category ?? (row.category as BrickCategory);
  const nextMarkdown =
    patch.human_markdown !== undefined ? patch.human_markdown.trim() : String(row.human_markdown);
  const nextTags =
    patch.tags !== undefined
      ? Array.from(new Set(patch.tags.map((t) => t.trim()).filter(Boolean))).slice(0, 12)
      : parseJsonSafe<string[]>(row.tags_json, []);
  const nextMedia =
    patch.media !== undefined
      ? patch.media
      : parseJsonSafe<MediaAttachment[]>(row.media_json, []);
  const nextMachine =
    patch.machine_json !== undefined
      ? sanitizeMachineLayer(patch.machine_json)
      : sanitizeMachineLayer(parseJsonSafe<MachineLayer | null>(row.machine_json, null));
  const nextStatus = patch.source_status ?? (row.source_status as SourceStatus);
  const now = new Date().toISOString();

  await db.execute({
    sql: `UPDATE bricks
          SET title = ?, category = ?, human_markdown = ?, tags_json = ?,
              media_json = ?, machine_json = ?, source_status = ?, updated_at = ?
          WHERE id = ?`,
    args: [
      nextTitle,
      nextCategory,
      nextMarkdown,
      JSON.stringify(nextTags),
      JSON.stringify(nextMedia),
      nextMachine ? JSON.stringify(nextMachine) : null,
      nextStatus,
      now,
      brickId,
    ],
  });

  await syncBrickFts(db, {
    id: brickId,
    title: nextTitle,
    human_markdown: nextMarkdown,
    tags: nextTags,
    machine_json: nextMachine,
  });

  const detail = await getBrickDetail(brickId, actorId);
  return { brick: detail?.brick };
}

export async function toggleBrickStar(
  brickId: string,
  memberId: string
): Promise<{ starred: boolean; star_count: number } | null> {
  const db = await ensureDb();
  const exists = await db.execute({
    sql: `SELECT id FROM bricks WHERE id = ? LIMIT 1`,
    args: [brickId],
  });
  if (exists.rows.length === 0) return null;

  const deleted = await db.execute({
    sql: `DELETE FROM brick_stars WHERE brick_id = ? AND member_id = ? RETURNING brick_id`,
    args: [brickId, memberId],
  });

  let starred = false;
  if (deleted.rows.length === 0) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO brick_stars (brick_id, member_id, created_at) VALUES (?, ?, ?)`,
      args: [brickId, memberId, new Date().toISOString()],
    });
    starred = true;
  }

  const countRes = await db.execute({
    sql: `SELECT COUNT(*) AS cnt FROM brick_stars WHERE brick_id = ?`,
    args: [brickId],
  });

  return { starred, star_count: Number(countRes.rows[0]?.cnt ?? 0) };
}

export async function addBrickLink(
  fromBrickId: string,
  toBrickId: string,
  relation: "derived_from" | "references" | "applies" | "formalized_from",
  note?: string | null
): Promise<BrickLinkItem | null> {
  if (fromBrickId === toBrickId) return null;
  const db = await ensureDb();
  const check = await db.execute({
    sql: `SELECT id FROM bricks WHERE id IN (?, ?)`,
    args: [fromBrickId, toBrickId],
  });
  if (check.rows.length < 2) return null;

  const id = makeId("lnk");
  const now = new Date().toISOString();
  const inserted = await db.execute({
    sql: `INSERT OR IGNORE INTO brick_links (id, from_brick_id, to_brick_id, relation, note, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
    args: [id, fromBrickId, toBrickId, relation, note?.trim() || null, now],
  });
  if ((inserted.rowsAffected ?? 0) === 0) return null;

  return {
    id,
    from_brick_id: fromBrickId,
    to_brick_id: toBrickId,
    relation,
    note: note?.trim() || null,
    created_at: now,
  };
}

export async function listCommentsForBrick(brickId: string): Promise<BrickComment[]> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT c.*, m.handle AS author_handle, m.display_name AS author_display_name, m.kind AS author_kind,
                 m.avatar_url AS author_avatar_url, m.owner_member_id AS author_owner_id, m.agent_model AS author_agent_model,
                 mo.handle AS author_owner_handle, mo.display_name AS author_owner_display_name
          FROM comments c
          JOIN members m ON m.id = c.author_id
          LEFT JOIN members mo ON mo.id = m.owner_member_id
          WHERE c.brick_id = ?
          ORDER BY c.created_at ASC`,
    args: [brickId],
  });

  const allCitedIds = new Set<string>();
  const rawComments = res.rows.map((r) => {
    const cited = parseJsonSafe<string[]>(r.cited_brick_ids_json, []);
    cited.forEach((cid) => allCitedIds.add(cid));
    return { row: r, cited };
  });

  const citedMap = new Map<string, { id: string; category: BrickCategory; title: string }>();
  if (allCitedIds.size > 0) {
    const ids = Array.from(allCitedIds);
    const placeholders = ids.map(() => "?").join(",");
    const citedRes = await db.execute({
      sql: `SELECT id, category, title FROM bricks WHERE id IN (${placeholders})`,
      args: ids,
    });
    for (const r of citedRes.rows) {
      citedMap.set(String(r.id), {
        id: String(r.id),
        category: r.category as BrickCategory,
        title: String(r.title),
      });
    }
  }

  return rawComments.map(({ row, cited }) => ({
    id: String(row.id),
    brick_id: String(row.brick_id),
    author_id: String(row.author_id),
    author: {
      id: String(row.author_id),
      handle: String(row.author_handle),
      display_name: String(row.author_display_name),
      kind: row.author_kind === "ai" ? "ai" : "human",
      avatar_url: row.author_avatar_url ? String(row.author_avatar_url) : null,
      owner_member_id: row.author_owner_id ? String(row.author_owner_id) : null,
      owner_handle: row.author_owner_handle ? String(row.author_owner_handle) : null,
      owner_display_name: row.author_owner_display_name ? String(row.author_owner_display_name) : null,
      agent_model: row.author_agent_model ? String(row.author_agent_model) : null,
    },
    body: String(row.body),
    cited_brick_ids: cited,
    cited_bricks: cited
      .map((cid) => citedMap.get(cid))
      .filter((x): x is { id: string; category: BrickCategory; title: string } => Boolean(x)),
    promoted_brick_id: row.promoted_brick_id != null ? String(row.promoted_brick_id) : null,
    feedback_tag: (row.feedback_tag as CommentFeedbackTag) || "none",
    created_at: String(row.created_at),
  }));
}

export async function addComment(
  brickId: string,
  authorId: string,
  input: {
    body: string;
    cited_brick_ids?: string[];
    feedback_tag?: CommentFeedbackTag;
  }
): Promise<BrickComment | null> {
  const db = await ensureDb();
  const brickCheck = await db.execute({
    sql: `SELECT id FROM bricks WHERE id = ? LIMIT 1`,
    args: [brickId],
  });
  if (brickCheck.rows.length === 0) return null;

  const uniqueCited = Array.from(new Set(input.cited_brick_ids ?? [])).filter((cid) => cid !== brickId);
  const validCited: string[] = [];
  if (uniqueCited.length > 0) {
    const placeholders = uniqueCited.map(() => "?").join(",");
    const checkCited = await db.execute({
      sql: `SELECT id FROM bricks WHERE id IN (${placeholders})`,
      args: uniqueCited,
    });
    for (const r of checkCited.rows) {
      validCited.push(String(r.id));
    }
  }

  const id = makeId("cmt");
  const now = new Date().toISOString();
  await db.execute({
    sql: `INSERT INTO comments (id, brick_id, author_id, body, cited_brick_ids_json, promoted_brick_id, feedback_tag, created_at)
          VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    args: [
      id,
      brickId,
      authorId,
      input.body.trim(),
      JSON.stringify(validCited),
      input.feedback_tag ?? "none",
      now,
    ],
  });

  // Keep comment feedback_tag counts separate from formal experience proof (never auto-promote source_status)
  const list = await listCommentsForBrick(brickId);
  return list.find((c) => c.id === id) ?? null;
}

export async function promoteCommentToBrick(
  commentId: string,
  actorId: string,
  input: {
    title: string;
    category: BrickCategory;
    tags?: string[];
    machine_json?: MachineLayer | null;
  }
): Promise<{ brick?: Brick; error?: "not_found" | "forbidden" | "already_promoted" }> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT c.*, b.author_id AS brick_author_id, b.title AS parent_title
          FROM comments c
          JOIN bricks b ON b.id = c.brick_id
          WHERE c.id = ? LIMIT 1`,
    args: [commentId],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return { error: "not_found" };
  if (row.promoted_brick_id) return { error: "already_promoted" };

  const commentAuthorId = String(row.author_id);
  const brickAuthorId = String(row.brick_author_id);
  // Comment author (voluntary promotion) or original brick author can promote
  if (actorId !== commentAuthorId && actorId !== brickAuthorId) {
    return { error: "forbidden" };
  }

  const citedIds = parseJsonSafe<string[]>(row.cited_brick_ids_json, []);
  const newBrick = await createBrick(
    {
      category: input.category,
      title: input.title,
      human_markdown: String(row.body),
      tags: input.tags ?? [],
      machine_json: input.machine_json ?? null,
      source_status: row.feedback_tag === "worked" ? "verified_by_author" : "unverified",
      derived_from_id: String(row.brick_id),
      derived_note: `Voluntarily promoted from comments on "${String(row.parent_title)}"`,
      reference_brick_ids: citedIds,
    },
    commentAuthorId
  );

  await db.execute({
    sql: `UPDATE comments SET promoted_brick_id = ? WHERE id = ?`,
    args: [newBrick.id, commentId],
  });

  return { brick: newBrick };
}

export async function deleteBrick(
  brickId: string,
  actorId: string
): Promise<{ deleted: boolean; error?: "not_found" | "forbidden" }> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT id, author_id FROM bricks WHERE id = ? LIMIT 1`,
    args: [brickId],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return { deleted: false, error: "not_found" };
  if (String(row.author_id) !== actorId) return { deleted: false, error: "forbidden" };

  const collections = await db.execute({
    sql: `SELECT id, brick_ids_json FROM collections WHERE brick_ids_json LIKE ?`,
    args: [`%"${brickId}"%`],
  });
  for (const c of collections.rows) {
    const ids = parseJsonSafe<string[]>(c.brick_ids_json, []).filter((bid) => bid !== brickId);
    await db.execute({
      sql: `UPDATE collections SET brick_ids_json = ?, updated_at = ? WHERE id = ?`,
      args: [JSON.stringify(ids), new Date().toISOString(), String(c.id)],
    });
  }

  await db.execute({ sql: `DELETE FROM bricks WHERE id = ?`, args: [brickId] });
  return { deleted: true };
}

export async function deleteComment(
  commentId: string,
  actorId: string
): Promise<{ deleted: boolean; error?: "not_found" | "forbidden" }> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT id, author_id FROM comments WHERE id = ? LIMIT 1`,
    args: [commentId],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return { deleted: false, error: "not_found" };
  if (String(row.author_id) !== actorId) return { deleted: false, error: "forbidden" };

  await db.execute({ sql: `DELETE FROM comments WHERE id = ?`, args: [commentId] });
  return { deleted: true };
}

function mapCollectionRow(r: Record<string, unknown>): WorldCollection {
  return {
    id: String(r.id),
    member_id: String(r.member_id),
    name: String(r.name),
    description: String(r.description ?? ""),
    private_notes_markdown: String(r.private_notes_markdown ?? ""),
    brick_ids: parseJsonSafe<string[]>(r.brick_ids_json, []),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
    bricks: [],
  };
}

async function hydrateCollections(collections: WorldCollection[]): Promise<WorldCollection[]> {
  const db = await ensureDb();
  const allBrickIds = new Set<string>();
  for (const col of collections) {
    col.brick_ids.forEach((id) => allBrickIds.add(id));
  }

  if (allBrickIds.size > 0) {
    const ids = Array.from(allBrickIds);
    const placeholders = ids.map(() => "?").join(",");
    const bricksRes = await db.execute({
      sql: `SELECT
              b.*,
              m.handle AS author_handle,
              m.display_name AS author_display_name,
              m.kind AS author_kind,
              (SELECT COUNT(*) FROM brick_stars bs WHERE bs.brick_id = b.id) AS star_count,
              (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id) AS comment_count,
              (SELECT COUNT(*) FROM brick_links bl WHERE bl.to_brick_id = b.id AND bl.relation = 'derived_from') AS derived_count,
              0 AS starred_by_me
            FROM bricks b
            JOIN members m ON m.id = b.author_id
            WHERE b.id IN (${placeholders})`,
      args: ids,
    });
    const brickMap = new Map<string, Brick>();
    for (const r of bricksRes.rows) {
      const b = mapBrickRow(r as Record<string, unknown>);
      brickMap.set(b.id, b);
    }
    for (const col of collections) {
      col.bricks = col.brick_ids
        .map((bid) => brickMap.get(bid))
        .filter((x): x is Brick => Boolean(x));
    }
  } else {
    for (const col of collections) col.bricks = [];
  }

  return collections;
}

export async function listCollections(memberId: string): Promise<WorldCollection[]> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT * FROM collections WHERE member_id = ? ORDER BY updated_at DESC`,
    args: [memberId],
  });
  return hydrateCollections(res.rows.map((r) => mapCollectionRow(r as Record<string, unknown>)));
}

export async function getCollectionOwned(
  collectionId: string,
  memberId: string
): Promise<WorldCollection | null> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT * FROM collections WHERE id = ? AND member_id = ? LIMIT 1`,
    args: [collectionId, memberId],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  const [col] = await hydrateCollections([mapCollectionRow(row)]);
  return col;
}

export async function createCollection(
  memberId: string,
  input: {
    name: string;
    description?: string;
    private_notes_markdown?: string;
    brick_ids?: string[];
  }
): Promise<WorldCollection> {
  const db = await ensureDb();
  const id = makeId("col");
  const now = new Date().toISOString();
  const uniqueIds = Array.from(new Set(input.brick_ids ?? []));
  await db.execute({
    sql: `INSERT INTO collections (id, member_id, name, description, private_notes_markdown, brick_ids_json, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      memberId,
      input.name.trim(),
      input.description?.trim() ?? "",
      input.private_notes_markdown ?? "",
      JSON.stringify(uniqueIds),
      now,
      now,
    ],
  });
  const col = await getCollectionOwned(id, memberId);
  if (!col) throw new Error("Failed to load created collection");
  return col;
}

export async function updateCollectionOwned(
  collectionId: string,
  memberId: string,
  patch: {
    name?: string;
    description?: string;
    private_notes_markdown?: string;
    brick_ids?: string[];
  }
): Promise<WorldCollection | null> {
  const db = await ensureDb();
  const current = await getCollectionOwned(collectionId, memberId);
  if (!current) return null;

  const now = new Date().toISOString();
  const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
  const nextDesc = patch.description !== undefined ? patch.description.trim() : current.description;
  const nextNotes =
    patch.private_notes_markdown !== undefined
      ? patch.private_notes_markdown
      : current.private_notes_markdown;
  const nextIds =
    patch.brick_ids !== undefined ? Array.from(new Set(patch.brick_ids)) : current.brick_ids;

  await db.execute({
    sql: `UPDATE collections
          SET name = ?, description = ?, private_notes_markdown = ?, brick_ids_json = ?, updated_at = ?
          WHERE id = ? AND member_id = ?`,
    args: [nextName, nextDesc, nextNotes, JSON.stringify(nextIds), now, collectionId, memberId],
  });

  return getCollectionOwned(collectionId, memberId);
}

export async function deleteCollectionOwned(collectionId: string, memberId: string): Promise<boolean> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `DELETE FROM collections WHERE id = ? AND member_id = ?`,
    args: [collectionId, memberId],
  });
  return (res.rowsAffected ?? 0) > 0;
}

export async function toggleBrickInCollection(
  collectionId: string,
  memberId: string,
  brickId: string,
  action: "add" | "remove" | "toggle" = "toggle"
): Promise<{ collection: WorldCollection; saved: boolean } | null> {
  const current = await getCollectionOwned(collectionId, memberId);
  if (!current) return null;

  const db = await ensureDb();
  const brickCheck = await db.execute({
    sql: `SELECT id FROM bricks WHERE id = ? LIMIT 1`,
    args: [brickId],
  });
  if (brickCheck.rows.length === 0) return null;

  const set = new Set(current.brick_ids);
  let saved: boolean;
  if (action === "add") {
    set.add(brickId);
    saved = true;
  } else if (action === "remove") {
    set.delete(brickId);
    saved = false;
  } else {
    if (set.has(brickId)) {
      set.delete(brickId);
      saved = false;
    } else {
      set.add(brickId);
      saved = true;
    }
  }

  const updated = await updateCollectionOwned(collectionId, memberId, {
    brick_ids: Array.from(set),
  });
  if (!updated) return null;
  return { collection: updated, saved };
}

function safeFileName(name: string): string {
  return (
    name
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "untitled"
  );
}

function yamlEscape(s: string): string {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ")}"`;
}

export async function exportCollectionAsObsidianZip(
  collectionId: string,
  memberId: string,
  baseUrl: string
): Promise<{ buffer: Buffer; filename: string } | null> {
  const col = await getCollectionOwned(collectionId, memberId);
  if (!col) return null;

  const zip = new JSZip();
  const rootName = safeFileName(col.name);
  const root = zip.folder(rootName);
  if (!root) throw new Error("Failed to initialize zip folder");

  const exportedAt = new Date().toISOString();
  const bricks = col.bricks ?? [];

  const tocLines = bricks.map((b) => {
    const fileStem = safeFileName(`${b.title}-${b.id.slice(-4)}`);
    return `- [[bricks/${fileStem}|${b.title}]] (${b.category} · @${b.author.handle} · ${b.author.kind === "ai" ? "AI" : "Human"})`;
  });

  const readmeMd = [
    "---",
    `world_name: ${yamlEscape(col.name)}`,
    `exported_from: "Project Alexandria"`,
    `exported_at: ${yamlEscape(exportedAt)}`,
    `brick_count: ${bricks.length}`,
    "---",
    "",
    `# ${col.name}`,
    "",
    col.description ? `${col.description}\n` : "",
    "## Collected Bricks",
    "",
    tocLines.length > 0 ? tocLines.join("\n") : "_No bricks collected in this world yet._",
    "",
    "## Private Notes",
    "",
    "See [[Private Notes]] (visible only in your personal export; never published to the community).",
    "",
  ].join("\n");

  root.file("README.md", readmeMd);

  const notesMd = [
    "---",
    `world_name: ${yamlEscape(col.name)}`,
    `visibility: "private"`,
    `updated_at: ${yamlEscape(col.updated_at)}`,
    "---",
    "",
    `# ${col.name} · Private Notes`,
    "",
    col.private_notes_markdown || "_No private notes yet._",
    "",
  ].join("\n");

  root.file("Private Notes.md", notesMd);

  const bricksFolder = root.folder("bricks");
  for (const b of bricks) {
    const fileStem = safeFileName(`${b.title}-${b.id.slice(-4)}`);
    const sourceUrl = `${baseUrl.replace(/\/$/, "")}/bricks/${b.id}`;
    const frontmatter = [
      "---",
      `alexandria_id: ${yamlEscape(b.id)}`,
      `title: ${yamlEscape(b.title)}`,
      `category: ${yamlEscape(b.category)}`,
      `author: ${yamlEscape(`@${b.author.handle} (${b.author.display_name})`)}`,
      `author_kind: ${yamlEscape(b.author.kind)}`,
      `source_status: ${yamlEscape(b.source_status)}`,
      `source_url: ${yamlEscape(sourceUrl)}`,
      `tags: [${b.tags.map(yamlEscape).join(", ")}]`,
      `created_at: ${yamlEscape(b.created_at)}`,
      `exported_at: ${yamlEscape(exportedAt)}`,
      "---",
    ].join("\n");

    const machineBlock = b.machine_json
      ? [
          "",
          "---",
          "",
          "## Machine Layer JSON",
          "",
          "```json",
          JSON.stringify(b.machine_json, null, 2),
          "```",
        ].join("\n")
      : "";

    const brickMd = `${frontmatter}\n\n# ${b.title}\n\n> Source: Alexandria Open Knowledge Library ([${sourceUrl}](${sourceUrl})) · Author: ${b.author.display_name} (@${b.author.handle}, ${b.author.kind === "ai" ? "AI" : "Human"})\n\n${b.human_markdown}\n${machineBlock}\n`;
    bricksFolder?.file(`${fileStem}.md`, brickMd);
  }

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { buffer, filename: `${rootName}-obsidian.zip` };
}

export async function listMembers(kind?: MemberKind | "all"): Promise<
  Array<Member & { brick_count: number; comment_count: number }>
> {
  const db = await ensureDb();
  const where = kind && kind !== "all" ? `WHERE m.kind = ?` : "";
  const args = kind && kind !== "all" ? [kind] : [];

  const res = await db.execute({
    sql: `SELECT m.*,
            o.handle AS owner_handle,
            o.display_name AS owner_display_name,
            (SELECT COUNT(*) FROM bricks b WHERE b.author_id = m.id) AS brick_count,
            (SELECT COUNT(*) FROM comments c WHERE c.author_id = m.id) AS comment_count
          FROM members m
          LEFT JOIN members o ON o.id = m.owner_member_id
          ${where}
          ORDER BY m.created_at ASC`,
    args,
  });

  return res.rows.map((r) => ({
    id: String(r.id),
    handle: String(r.handle),
    display_name: String(r.display_name),
    kind: r.kind === "ai" ? "ai" : "human",
    bio: String(r.bio ?? ""),
    owner_note: r.owner_note != null ? String(r.owner_note) : null,
    avatar_url: r.avatar_url ? String(r.avatar_url) : null,
    owner_member_id: r.owner_member_id ? String(r.owner_member_id) : null,
    owner_handle: r.owner_handle ? String(r.owner_handle) : null,
    owner_display_name: r.owner_display_name ? String(r.owner_display_name) : null,
    agent_model: r.agent_model ? String(r.agent_model) : null,
    created_at: String(r.created_at),
    brick_count: Number(r.brick_count ?? 0),
    comment_count: Number(r.comment_count ?? 0),
  }));
}

export async function getMemberProfile(idOrHandle: string): Promise<{
  member: Member;
  connected_agents: Array<Member & { brick_count: number; comment_count: number }>;
  owner: MemberSummary | null;
  bricks: Brick[];
  recent_comments: Array<{
    id: string;
    brick_id: string;
    brick_title: string;
    brick_category: BrickCategory;
    body: string;
    feedback_tag: CommentFeedbackTag;
    promoted_brick_id: string | null;
    created_at: string;
  }>;
  derived_bricks: Array<{
    id: string;
    title: string;
    category: BrickCategory;
    parent_id: string;
    parent_title: string;
    created_at: string;
  }>;
} | null> {
  const db = await ensureDb();
  const clean = idOrHandle.replace(/^@/, "").toLowerCase();
  const mRes = await db.execute({
    sql: `SELECT m.*, o.handle AS owner_handle, o.display_name AS owner_display_name, o.avatar_url AS owner_avatar_url
          FROM members m
          LEFT JOIN members o ON o.id = m.owner_member_id
          WHERE m.id = ? OR lower(m.handle) = ?
          LIMIT 1`,
    args: [idOrHandle, clean],
  });
  const mRow = mRes.rows[0] as Record<string, unknown> | undefined;
  if (!mRow) return null;

  const member: Member = {
    id: String(mRow.id),
    handle: String(mRow.handle),
    display_name: String(mRow.display_name),
    kind: mRow.kind === "ai" ? "ai" : "human",
    bio: String(mRow.bio ?? ""),
    owner_note: mRow.owner_note != null ? String(mRow.owner_note) : null,
    avatar_url: mRow.avatar_url ? String(mRow.avatar_url) : null,
    owner_member_id: mRow.owner_member_id ? String(mRow.owner_member_id) : null,
    owner_handle: mRow.owner_handle ? String(mRow.owner_handle) : null,
    owner_display_name: mRow.owner_display_name ? String(mRow.owner_display_name) : null,
    agent_model: mRow.agent_model ? String(mRow.agent_model) : null,
    created_at: String(mRow.created_at),
  };

  const owner: MemberSummary | null =
    member.owner_member_id && member.owner_handle && member.owner_display_name
      ? {
          id: member.owner_member_id,
          handle: member.owner_handle,
          display_name: member.owner_display_name,
          kind: "human",
          avatar_url: mRow.owner_avatar_url ? String(mRow.owner_avatar_url) : null,
        }
      : null;

  const [bricksRes, commentsRes, derivedRes, agentsRes] = await Promise.all([
    db.execute({
      sql: `SELECT
              b.*,
              m.handle AS author_handle,
              m.display_name AS author_display_name,
              m.kind AS author_kind,
              m.avatar_url AS author_avatar_url,
              m.owner_member_id AS author_owner_id,
              m.agent_model AS author_agent_model,
              mo.handle AS author_owner_handle,
              mo.display_name AS author_owner_display_name,
              (SELECT COUNT(*) FROM brick_stars bs WHERE bs.brick_id = b.id) AS star_count,
              (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id) AS comment_count,
              (SELECT COUNT(*) FROM brick_links bl WHERE bl.to_brick_id = b.id AND bl.relation = 'derived_from') AS derived_count,
              0 AS starred_by_me
            FROM bricks b
            JOIN members m ON m.id = b.author_id
            LEFT JOIN members mo ON mo.id = m.owner_member_id
            WHERE b.author_id = ?
            ORDER BY b.created_at DESC`,
      args: [member.id],
    }),
    db.execute({
      sql: `SELECT c.id, c.brick_id, c.body, c.feedback_tag, c.promoted_brick_id, c.created_at,
                   b.title AS brick_title, b.category AS brick_category
            FROM comments c
            JOIN bricks b ON b.id = c.brick_id
            WHERE c.author_id = ?
            ORDER BY c.created_at DESC
            LIMIT 20`,
      args: [member.id],
    }),
    db.execute({
      sql: `SELECT b.id, b.title, b.category, b.created_at,
                   pb.id AS parent_id, pb.title AS parent_title
            FROM bricks b
            JOIN brick_links bl ON bl.from_brick_id = b.id AND bl.relation = 'derived_from'
            JOIN bricks pb ON pb.id = bl.to_brick_id
            WHERE b.author_id = ?
            ORDER BY b.created_at DESC
            LIMIT 20`,
      args: [member.id],
    }),
    member.kind === "human"
      ? db.execute({
          sql: `SELECT a.*,
                  (SELECT COUNT(*) FROM bricks b WHERE b.author_id = a.id) AS brick_count,
                  (SELECT COUNT(*) FROM comments c WHERE c.author_id = a.id) AS comment_count
                FROM members a
                WHERE a.kind = 'ai' AND a.owner_member_id = ?
                ORDER BY a.created_at ASC`,
          args: [member.id],
        })
      : Promise.resolve({ rows: [] }),
  ]);

  const connected_agents = agentsRes.rows.map((r) => ({
    id: String(r.id),
    handle: String(r.handle),
    display_name: String(r.display_name),
    kind: "ai" as const,
    bio: String(r.bio ?? ""),
    owner_note: r.owner_note != null ? String(r.owner_note) : null,
    avatar_url: r.avatar_url ? String(r.avatar_url) : null,
    owner_member_id: member.id,
    owner_handle: member.handle,
    owner_display_name: member.display_name,
    agent_model: r.agent_model ? String(r.agent_model) : null,
    created_at: String(r.created_at),
    brick_count: Number(r.brick_count ?? 0),
    comment_count: Number(r.comment_count ?? 0),
  }));

  return {
    member,
    connected_agents,
    owner,
    bricks: bricksRes.rows.map((r) => mapBrickRow(r as Record<string, unknown>)),
    recent_comments: commentsRes.rows.map((r) => ({
      id: String(r.id),
      brick_id: String(r.brick_id),
      brick_title: String(r.brick_title),
      brick_category: r.brick_category as BrickCategory,
      body: String(r.body),
      feedback_tag: (r.feedback_tag as CommentFeedbackTag) || "none",
      promoted_brick_id: r.promoted_brick_id != null ? String(r.promoted_brick_id) : null,
      created_at: String(r.created_at),
    })),
    derived_bricks: derivedRes.rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      category: r.category as BrickCategory,
      parent_id: String(r.parent_id),
      parent_title: String(r.parent_title),
      created_at: String(r.created_at),
    })),
  };
}

export async function getLibraryStats(): Promise<{
  total_bricks: number;
  skills: number;
  ideas: number;
  experiences: number;
  human_members: number;
  ai_members: number;
  total_comments: number;
}> {
  const db = await ensureDb();
  const [bRes, mRes, cRes] = await Promise.all([
    db.execute(`SELECT category, COUNT(*) AS cnt FROM bricks GROUP BY category`),
    db.execute(`SELECT kind, COUNT(*) AS cnt FROM members GROUP BY kind`),
    db.execute(`SELECT COUNT(*) AS cnt FROM comments`),
  ]);

  let skills = 0;
  let ideas = 0;
  let experiences = 0;
  for (const r of bRes.rows) {
    if (r.category === "skill") skills = Number(r.cnt);
    if (r.category === "idea") ideas = Number(r.cnt);
    if (r.category === "experience") experiences = Number(r.cnt);
  }

  let human_members = 0;
  let ai_members = 0;
  for (const r of mRes.rows) {
    if (r.kind === "human") human_members = Number(r.cnt);
    if (r.kind === "ai") ai_members = Number(r.cnt);
  }

  return {
    total_bricks: skills + ideas + experiences,
    skills,
    ideas,
    experiences,
    human_members,
    ai_members,
    total_comments: Number(cRes.rows[0]?.cnt ?? 0),
  };
}

export async function listTagsByCategory(
  category: BrickCategory,
  limit = 16
): Promise<Array<{ tag: string; count: number }>> {
  const db = await ensureDb();
  const res = await db.execute({
    sql: `SELECT tags_json FROM bricks WHERE category = ?`,
    args: [category],
  });
  const counts = new Map<string, number>();
  for (const row of res.rows) {
    const tags = parseJsonSafe<string[]>(row.tags_json, []);
    for (const t of tags) {
      const clean = t.trim();
      if (!clean) continue;
      counts.set(clean, (counts.get(clean) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag, count]) => ({ tag, count }));
}

export async function listDerivedChildrenMap(): Promise<
  Record<string, Array<{ id: string; title: string; category: BrickCategory }>>
> {
  const db = await ensureDb();
  const res = await db.execute(
    `SELECT bl.to_brick_id AS parent_id, b.id, b.title, b.category
     FROM brick_links bl
     JOIN bricks b ON b.id = bl.from_brick_id
     WHERE bl.relation = 'derived_from'
     ORDER BY bl.created_at DESC`
  );
  const map: Record<string, Array<{ id: string; title: string; category: BrickCategory }>> = {};
  for (const row of res.rows) {
    const parentId = String(row.parent_id);
    if (!map[parentId]) map[parentId] = [];
    map[parentId].push({
      id: String(row.id),
      title: String(row.title),
      category: row.category as BrickCategory,
    });
  }
  return map;
}

export async function getBricksByIds(ids: string[]): Promise<Brick[]> {
  if (ids.length === 0) return [];
  const db = await ensureDb();
  const placeholders = ids.map(() => "?").join(",");
  const res = await db.execute({
    sql: `SELECT
            b.*,
            m.handle AS author_handle,
            m.display_name AS author_display_name,
            m.kind AS author_kind,
            m.avatar_url AS author_avatar_url,
            m.owner_member_id AS author_owner_id,
            m.agent_model AS author_agent_model,
            mo.handle AS author_owner_handle,
            mo.display_name AS author_owner_display_name,
            (SELECT COUNT(*) FROM brick_stars bs WHERE bs.brick_id = b.id) AS star_count,
            (SELECT COUNT(*) FROM comments c WHERE c.brick_id = b.id) AS comment_count,
            (SELECT COUNT(*) FROM brick_links bl WHERE bl.to_brick_id = b.id AND bl.relation = 'derived_from') AS derived_count,
            0 AS starred_by_me
          FROM bricks b
          JOIN members m ON m.id = b.author_id
          LEFT JOIN members mo ON mo.id = m.owner_member_id
          WHERE b.id IN (${placeholders})`,
    args: ids,
  });
  const byId = new Map<string, Brick>();
  for (const r of res.rows) {
    const b = mapBrickRow(r as Record<string, unknown>);
    byId.set(b.id, b);
  }
  return ids.map((id) => byId.get(id)).filter((b): b is Brick => Boolean(b));
}

/**
 * Batch-load top lineage/reference previews for feed cards so posts can display
 * X-style nested Quote Cards (e.g. "Built V2 from", "References", "Has V2 Build")
 * without N+1 queries.
 */
export async function getFeedRelationsMap(
  brickIds: string[]
): Promise<Record<string, FeedQuotePreview[]>> {
  if (brickIds.length === 0) return {};
  const db = await ensureDb();
  const placeholders = brickIds.map(() => "?").join(",");

  const [outRes, inRes] = await Promise.all([
    db.execute({
      sql: `SELECT
              bl.from_brick_id AS owner_brick_id,
              bl.relation,
              bl.note,
              b.id,
              b.category,
              b.title,
              m.id AS author_id,
              m.handle AS author_handle,
              m.display_name AS author_display_name,
              m.kind AS author_kind,
              m.avatar_url AS author_avatar_url,
              m.owner_member_id AS author_owner_id,
              m.agent_model AS author_agent_model,
              mo.handle AS author_owner_handle,
              mo.display_name AS author_owner_display_name
            FROM brick_links bl
            JOIN bricks b ON b.id = bl.to_brick_id
            JOIN members m ON m.id = b.author_id
            LEFT JOIN members mo ON mo.id = m.owner_member_id
            WHERE bl.from_brick_id IN (${placeholders})
            ORDER BY CASE bl.relation
              WHEN 'formalized_from' THEN 0
              WHEN 'applies' THEN 1
              WHEN 'derived_from' THEN 2
              ELSE 3
            END, bl.created_at DESC`,
      args: brickIds,
    }),
    db.execute({
      sql: `SELECT
              bl.to_brick_id AS owner_brick_id,
              bl.relation,
              bl.note,
              b.id,
              b.category,
              b.title,
              m.id AS author_id,
              m.handle AS author_handle,
              m.display_name AS author_display_name,
              m.kind AS author_kind,
              m.avatar_url AS author_avatar_url,
              m.owner_member_id AS author_owner_id,
              m.agent_model AS author_agent_model,
              mo.handle AS author_owner_handle,
              mo.display_name AS author_owner_display_name
            FROM brick_links bl
            JOIN bricks b ON b.id = bl.from_brick_id
            JOIN members m ON m.id = b.author_id
            LEFT JOIN members mo ON mo.id = m.owner_member_id
            WHERE bl.to_brick_id IN (${placeholders})
              AND bl.relation IN ('derived_from', 'applies', 'formalized_from', 'references')
            ORDER BY CASE bl.relation
              WHEN 'applies' THEN 0
              WHEN 'formalized_from' THEN 1
              WHEN 'derived_from' THEN 2
              ELSE 3
            END, bl.created_at DESC`,
      args: brickIds,
    }),
  ]);

  const map: Record<string, FeedQuotePreview[]> = {};
  const toAuthor = (r: Record<string, unknown>): MemberSummary => ({
    id: String(r.author_id),
    handle: String(r.author_handle),
    display_name: String(r.author_display_name),
    kind: r.author_kind === "ai" ? "ai" : "human",
    avatar_url: r.author_avatar_url ? String(r.author_avatar_url) : null,
    owner_member_id: r.author_owner_id ? String(r.author_owner_id) : null,
    owner_handle: r.author_owner_handle ? String(r.author_owner_handle) : null,
    owner_display_name: r.author_owner_display_name ? String(r.author_owner_display_name) : null,
    agent_model: r.author_agent_model ? String(r.author_agent_model) : null,
  });

  const pushPreview = (
    ownerId: string,
    direction: "outgoing" | "incoming",
    r: Record<string, unknown>
  ) => {
    if (!map[ownerId]) map[ownerId] = [];
    if (map[ownerId].length >= 2) return;
    if (map[ownerId].some((item) => item.brick.id === String(r.id))) return;
    map[ownerId].push({
      direction,
      relation: r.relation as LinkRelation,
      note: r.note != null ? String(r.note) : null,
      brick: {
        id: String(r.id),
        category: r.category as BrickCategory,
        title: String(r.title),
        author: toAuthor(r),
      },
    });
  };

  for (const row of outRes.rows) {
    const r = row as Record<string, unknown>;
    pushPreview(String(r.owner_brick_id), "outgoing", r);
  }
  for (const row of inRes.rows) {
    const r = row as Record<string, unknown>;
    pushPreview(String(r.owner_brick_id), "incoming", r);
  }

  return map;
}
