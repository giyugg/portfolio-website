-- Turso / SQLite Schema for Event Archive Blog & People Tagging
-- Safe to run multiple times (idempotent)

CREATE TABLE IF NOT EXISTS posts (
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
);

CREATE TABLE IF NOT EXISTS media (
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
);

CREATE TABLE IF NOT EXISTS people (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  handle TEXT,
  avatar_url TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS post_people (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, person_id)
);

-- Indexes for fast feed queries, 500-photo chunked pagination, and hangout counts
CREATE INDEX IF NOT EXISTS idx_posts_status_date ON posts(status, event_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_post_order ON media(post_id, sort_order ASC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_media_post_highlight ON media(post_id, is_highlight DESC, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_post_people_person ON post_people(person_id, post_id);
