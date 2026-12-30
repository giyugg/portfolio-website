-- Turso / SQLite Schema for Markdown Tech Blog & S3 Glacier Archive Cache
-- Safe to run multiple times (idempotent)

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
);

CREATE INDEX IF NOT EXISTS idx_posts_status_date
  ON posts(status, published_at DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS s3_snapshots (
  bucket_name TEXT PRIMARY KEY,
  object_count INTEGER NOT NULL DEFAULT 0,
  total_bytes INTEGER NOT NULL DEFAULT 0,
  storage_class_breakdown TEXT NOT NULL DEFAULT '{}',
  synced_at TEXT NOT NULL
);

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
);

CREATE INDEX IF NOT EXISTS idx_s3_objects_prefix
  ON s3_objects(bucket_name, parent_prefix, size_bytes DESC);

CREATE TABLE IF NOT EXISTS s3_billing_cache (
  period_month TEXT PRIMARY KEY,
  mtd_gross_usd REAL NOT NULL DEFAULT 0,
  mtd_net_usd REAL NOT NULL DEFAULT 0,
  credits_used_usd REAL NOT NULL DEFAULT 0,
  forecast_usd REAL,
  synced_at TEXT NOT NULL
);
