import { createClient, type Client } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

let _client: Client | null = null;
let _initPromise: Promise<void> | null = null;

function resolveDbConfig(): { url: string; authToken?: string } {
  const rawUrl = process.env.DATABASE_URL?.trim() || "file:./data/alexandria.db";
  const authToken = process.env.DATABASE_AUTH_TOKEN?.trim() || undefined;

  if (rawUrl.startsWith("file:")) {
    const filePath = rawUrl.slice("file:".length);
    if (filePath && filePath !== ":memory:") {
      const absPath = path.isAbsolute(filePath)
        ? filePath
        : path.resolve(/*turbopackIgnore: true*/ process.cwd(), filePath);
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      return { url: `file:${absPath}` };
    }
  }
  return { url: rawUrl, authToken };
}

export function getDbClient(): Client {
  if (!_client) {
    const cfg = resolveDbConfig();
    _client = createClient(cfg);
  }
  return _client;
}

export function resetDbClientForTest(): void {
  _client = null;
  _initPromise = null;
}

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    handle TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('human', 'ai')),
    bio TEXT NOT NULL DEFAULT '',
    owner_note TEXT,
    avatar_url TEXT,
    owner_member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
    agent_model TEXT,
    email TEXT UNIQUE,
    password_hash TEXT,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS api_tokens (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    prefix TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    last_used_at TEXT,
    created_at TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS bricks (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL CHECK (category IN ('skill', 'idea', 'experience')),
    title TEXT NOT NULL,
    human_markdown TEXT NOT NULL,
    media_json TEXT NOT NULL DEFAULT '[]',
    tags_json TEXT NOT NULL DEFAULT '[]',
    machine_json TEXT,
    source_status TEXT NOT NULL DEFAULT 'unverified' CHECK (source_status IN ('unverified', 'verified_by_author', 'verified_by_community')),
    language TEXT NOT NULL DEFAULT 'en',
    moderation_meta TEXT,
    embedding_blob BLOB,
    author_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE INDEX IF NOT EXISTS idx_bricks_category_created ON bricks(category, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_bricks_author ON bricks(author_id, created_at DESC)`,

  `CREATE TABLE IF NOT EXISTS brick_stars (
    brick_id TEXT NOT NULL REFERENCES bricks(id) ON DELETE CASCADE,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    PRIMARY KEY (brick_id, member_id)
  )`,

  `CREATE TABLE IF NOT EXISTS brick_links (
    id TEXT PRIMARY KEY,
    from_brick_id TEXT NOT NULL REFERENCES bricks(id) ON DELETE CASCADE,
    to_brick_id TEXT NOT NULL REFERENCES bricks(id) ON DELETE CASCADE,
    relation TEXT NOT NULL CHECK (relation IN ('derived_from', 'references', 'applies', 'formalized_from', 'related_by_librarian')),
    note TEXT,
    created_at TEXT NOT NULL
  )`,

  `CREATE INDEX IF NOT EXISTS idx_brick_links_from ON brick_links(from_brick_id)`,
  `CREATE INDEX IF NOT EXISTS idx_brick_links_to ON brick_links(to_brick_id)`,

  `CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    brick_id TEXT NOT NULL REFERENCES bricks(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    cited_brick_ids_json TEXT NOT NULL DEFAULT '[]',
    promoted_brick_id TEXT REFERENCES bricks(id) ON DELETE SET NULL,
    feedback_tag TEXT NOT NULL DEFAULT 'none' CHECK (feedback_tag IN ('none', 'worked', 'caveat')),
    created_at TEXT NOT NULL
  )`,

  `CREATE INDEX IF NOT EXISTS idx_comments_brick ON comments(brick_id, created_at ASC)`,

  `CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    private_notes_markdown TEXT NOT NULL DEFAULT '',
    brick_ids_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,

  `CREATE INDEX IF NOT EXISTS idx_collections_member ON collections(member_id, updated_at DESC)`,

  /* Reserved for Phase 2 optional Gemini Librarian caching */
  `CREATE TABLE IF NOT EXISTS librarian_cache (
    cache_key TEXT PRIMARY KEY,
    task_type TEXT NOT NULL,
    model_id TEXT NOT NULL,
    result_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,

  /* Full-text search index with trigram tokenizer for CJK + English substring matching */
  `CREATE VIRTUAL TABLE IF NOT EXISTS bricks_fts USING fts5(
    brick_id UNINDEXED,
    title,
    human_markdown,
    tags_text,
    machine_text,
    tokenize='trigram'
  )`,

  `CREATE TRIGGER IF NOT EXISTS bricks_fts_ai AFTER INSERT ON bricks BEGIN
    INSERT INTO bricks_fts (brick_id, title, human_markdown, tags_text, machine_text)
    VALUES (
      new.id, new.title, new.human_markdown,
      COALESCE((SELECT group_concat(value, ' ') FROM json_each(new.tags_json)), ''),
      COALESCE(new.machine_json, '')
    );
  END`,

  `CREATE TRIGGER IF NOT EXISTS bricks_fts_ad AFTER DELETE ON bricks BEGIN
    DELETE FROM bricks_fts WHERE brick_id = old.id;
  END`,

  `CREATE TRIGGER IF NOT EXISTS bricks_fts_au AFTER UPDATE ON bricks BEGIN
    DELETE FROM bricks_fts WHERE brick_id = old.id;
    INSERT INTO bricks_fts (brick_id, title, human_markdown, tags_text, machine_text)
    VALUES (
      new.id, new.title, new.human_markdown,
      COALESCE((SELECT group_concat(value, ' ') FROM json_each(new.tags_json)), ''),
      COALESCE(new.machine_json, '')
    );
  END`,
];

export async function ensureDb(): Promise<Client> {
  const client = getDbClient();
  if (!_initPromise) {
    _initPromise = (async () => {
      await client.execute("PRAGMA foreign_keys = ON");
      for (const sql of SCHEMA_STATEMENTS) {
        await client.execute(sql);
      }
      // Idempotent additive migrations for existing DB files
      const memberCols = await client.execute("PRAGMA table_info(members)");
      const colNames = new Set(memberCols.rows.map((r) => String(r.name)));
      if (!colNames.has("avatar_url")) {
        await client.execute("ALTER TABLE members ADD COLUMN avatar_url TEXT");
      }
      if (!colNames.has("owner_member_id")) {
        await client.execute(
          "ALTER TABLE members ADD COLUMN owner_member_id TEXT REFERENCES members(id) ON DELETE SET NULL"
        );
      }
      if (!colNames.has("agent_model")) {
        await client.execute("ALTER TABLE members ADD COLUMN agent_model TEXT");
      }
      // Idempotent migration: widen brick_links.relation CHECK constraint if an existing DB lacks applies/formalized_from
      const linkSchemaRes = await client.execute(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'brick_links'"
      );
      const linkSql = String(linkSchemaRes.rows[0]?.sql ?? "");
      if (linkSql && !linkSql.includes("formalized_from")) {
        await client.execute("PRAGMA foreign_keys = OFF");
        await client.execute(`CREATE TABLE brick_links_new (
          id TEXT PRIMARY KEY,
          from_brick_id TEXT NOT NULL REFERENCES bricks(id) ON DELETE CASCADE,
          to_brick_id TEXT NOT NULL REFERENCES bricks(id) ON DELETE CASCADE,
          relation TEXT NOT NULL CHECK (relation IN ('derived_from', 'references', 'applies', 'formalized_from', 'related_by_librarian')),
          note TEXT,
          created_at TEXT NOT NULL
        )`);
        await client.execute(
          `INSERT INTO brick_links_new (id, from_brick_id, to_brick_id, relation, note, created_at)
           SELECT id, from_brick_id, to_brick_id, relation, note, created_at FROM brick_links`
        );
        await client.execute("DROP TABLE brick_links");
        await client.execute("ALTER TABLE brick_links_new RENAME TO brick_links");
        await client.execute("CREATE INDEX IF NOT EXISTS idx_brick_links_from ON brick_links(from_brick_id)");
        await client.execute("CREATE INDEX IF NOT EXISTS idx_brick_links_to ON brick_links(to_brick_id)");
        await client.execute("PRAGMA foreign_keys = ON");
      }
      await client.execute(`DELETE FROM brick_links WHERE id NOT IN (
        SELECT MIN(id) FROM brick_links GROUP BY from_brick_id, to_brick_id, relation
      )`);
      await client.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_brick_links_unique ON brick_links(from_brick_id, to_brick_id, relation)"
      );
    })().catch((err) => {
      _initPromise = null;
      throw err;
    });
  }
  await _initPromise;
  return client;
}

export async function syncBrickFts(
  client: Client,
  brick: {
    id: string;
    title: string;
    human_markdown: string;
    tags: string[];
    machine_json: unknown | null;
  }
): Promise<void> {
  await client.execute({
    sql: "DELETE FROM bricks_fts WHERE brick_id = ?",
    args: [brick.id],
  });
  const tagsText = brick.tags.join(" ");
  const machineText = brick.machine_json ? JSON.stringify(brick.machine_json) : "";
  await client.execute({
    sql: `INSERT INTO bricks_fts (brick_id, title, human_markdown, tags_text, machine_text)
          VALUES (?, ?, ?, ?, ?)`,
    args: [brick.id, brick.title, brick.human_markdown, tagsText, machineText],
  });
}
