import { createClient, type Client } from "@libsql/client";

let clientInstance: Client | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function getEnv(name: string): string | undefined {
  return (import.meta.env as Record<string, string | undefined>)[name] ?? process.env[name];
}

export function getDb(): Client {
  if (clientInstance) return clientInstance;

  const url = getEnv("TURSO_DATABASE_URL");
  const authToken = getEnv("TURSO_AUTH_TOKEN");

  if (!url) {
    if (import.meta.env.DEV) {
      clientInstance = createClient({ url: "file:./local-dev.db" });
    } else {
      throw new Error(
        "Missing TURSO_DATABASE_URL environment variable. Configure Turso in your Vercel project settings.",
      );
    }
  } else {
    clientInstance = createClient({
      url,
      authToken: authToken || undefined,
    });
  }

  return clientInstance;
}

const SCHEMA_STATEMENTS = [
  `PRAGMA foreign_keys = ON`,
  `CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    location TEXT,
    event_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
    cover_media_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS media (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('image', 'video')),
    r2_key TEXT NOT NULL,
    thumb_r2_key TEXT NOT NULL,
    width INTEGER,
    height INTEGER,
    size_bytes INTEGER,
    is_highlight INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS people (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    handle TEXT,
    avatar_url TEXT,
    note TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS post_people (
    post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    PRIMARY KEY (post_id, person_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_posts_status_date ON posts(status, event_date DESC, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_media_post_order ON media(post_id, sort_order ASC, created_at ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_media_post_highlight ON media(post_id, is_highlight DESC, sort_order ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_post_people_person ON post_people(person_id, post_id)`,
];

export async function ensureSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const db = getDb();
      for (const sql of SCHEMA_STATEMENTS) {
        await db.execute(sql);
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
