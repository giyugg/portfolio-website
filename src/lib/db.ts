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

    await db.execute(`
      CREATE TABLE IF NOT EXISTS s3_snapshots (
        bucket_name TEXT PRIMARY KEY,
        object_count INTEGER NOT NULL DEFAULT 0,
        total_bytes INTEGER NOT NULL DEFAULT 0,
        storage_class_breakdown TEXT NOT NULL DEFAULT '{}',
        synced_at TEXT NOT NULL
      )
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS s3_objects (
        bucket_name TEXT NOT NULL,
        object_key TEXT NOT NULL,
        parent_prefix TEXT NOT NULL DEFAULT '',
        size_bytes INTEGER NOT NULL DEFAULT 0,
        storage_class TEXT NOT NULL DEFAULT 'STANDARD',
        last_modified TEXT,
        etag TEXT,
        restore_status TEXT NOT NULL DEFAULT 'NONE' CHECK (restore_status IN ('NONE', 'IN_PROGRESS', 'RESTORED')),
        restore_expiry TEXT,
        sync_run_id TEXT NOT NULL,
        PRIMARY KEY (bucket_name, object_key)
      )
    `);

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_s3_objects_prefix
        ON s3_objects(bucket_name, parent_prefix, size_bytes DESC)
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS s3_billing_cache (
        period_month TEXT PRIMARY KEY,
        mtd_gross_usd REAL NOT NULL DEFAULT 0,
        mtd_net_usd REAL NOT NULL DEFAULT 0,
        credits_used_usd REAL NOT NULL DEFAULT 0,
        forecast_usd REAL,
        synced_at TEXT NOT NULL
      )
    `);
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}
