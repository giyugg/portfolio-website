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
      clientInstance = createClient({ url: "file:local-dev.db" });
    } else {
      throw new Error(
        "Missing TURSO_DATABASE_URL environment variable in production.",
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

export async function ensureSchema(): Promise<void> {
  if (schemaReadyPromise) return schemaReadyPromise;

  schemaReadyPromise = (async () => {
    const db = getDb();

    // Remove legacy event-archive tables if present
    await db.execute("DROP TABLE IF EXISTS post_people");
    await db.execute("DROP TABLE IF EXISTS people");
    await db.execute("DROP TABLE IF EXISTS media");

    // If an old event-archive `posts` table exists without `body_md`, reset it cleanly
    const tableInfo = await db.execute("PRAGMA table_info(posts)");
    if (tableInfo.rows.length > 0) {
      const hasBodyMd = tableInfo.rows.some(
        (row) => String(row.name) === "body_md",
      );
      if (!hasBodyMd) {
        await db.execute("DROP TABLE IF EXISTS posts");
      }
    }

    await db.execute(`
      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        body_md TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
        published_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_posts_status_date
        ON posts(status, published_at DESC, created_at DESC)
    `);
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}
