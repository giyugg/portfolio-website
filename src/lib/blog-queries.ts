import crypto from "node:crypto";
import { ensureSchema, getDb } from "./db";

export type PostStatus = "draft" | "published";

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  description: string;
  body_md: string;
  tags: string[];
  status: PostStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertPostInput {
  title: string;
  slug?: string;
  description?: string;
  body_md?: string;
  tags?: string[];
  status?: PostStatus;
}

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
      }
    } catch {
      return raw
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    }
  }
  return [];
}

function rowToPost(row: Record<string, unknown>): BlogPost {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    description: String(row.description ?? ""),
    body_md: String(row.body_md ?? ""),
    tags: parseTags(row.tags),
    status: row.status === "published" ? "published" : "draft",
    published_at: row.published_at ? String(row.published_at) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

async function generateUniqueSlug(
  base: string,
  excludeId?: string,
): Promise<string> {
  const db = getDb();
  const cleanBase = slugify(base) || `post-${Date.now()}`;
  let candidate = cleanBase;
  let counter = 2;

  while (true) {
    const existing = await db.execute({
      sql: excludeId
        ? "SELECT id FROM posts WHERE slug = ? AND id != ? LIMIT 1"
        : "SELECT id FROM posts WHERE slug = ? LIMIT 1",
      args: excludeId ? [candidate, excludeId] : [candidate],
    });
    if (existing.rows.length === 0) return candidate;
    candidate = `${cleanBase}-${counter++}`;
  }
}

export async function getPublishedPosts(tag?: string): Promise<BlogPost[]> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    "SELECT * FROM posts WHERE status = 'published' ORDER BY COALESCE(published_at, created_at) DESC, created_at DESC",
  );
  const posts = res.rows.map((r) => rowToPost(r as Record<string, unknown>));

  if (tag) {
    const normalized = tag.trim().toLowerCase();
    return posts.filter((p) => p.tags.includes(normalized));
  }
  return posts;
}

export async function getPublishedPostBySlug(
  slug: string,
): Promise<BlogPost | null> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: "SELECT * FROM posts WHERE slug = ? AND status = 'published' LIMIT 1",
    args: [slug],
  });
  if (res.rows.length === 0) return null;
  return rowToPost(res.rows[0] as Record<string, unknown>);
}

export async function getAllPostsAdmin(): Promise<BlogPost[]> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    "SELECT * FROM posts ORDER BY updated_at DESC, created_at DESC",
  );
  return res.rows.map((r) => rowToPost(r as Record<string, unknown>));
}

export async function getPostByIdAdmin(id: string): Promise<BlogPost | null> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: "SELECT * FROM posts WHERE id = ? LIMIT 1",
    args: [id],
  });
  if (res.rows.length === 0) return null;
  return rowToPost(res.rows[0] as Record<string, unknown>);
}

export async function createPost(input: UpsertPostInput): Promise<BlogPost> {
  await ensureSchema();
  const db = getDb();

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const status: PostStatus =
    input.status === "published" ? "published" : "draft";
  const slug = await generateUniqueSlug(input.slug?.trim() || input.title);
  const tags = [...new Set(parseTags(input.tags ?? []))];
  const publishedAt = status === "published" ? now : null;

  await db.execute({
    sql: `
      INSERT INTO posts (id, slug, title, description, body_md, tags, status, published_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
      id,
      slug,
      input.title.trim(),
      (input.description ?? "").trim(),
      input.body_md ?? "",
      JSON.stringify(tags),
      status,
      publishedAt,
      now,
      now,
    ],
  });

  const created = await getPostByIdAdmin(id);
  if (!created) throw new Error("Failed to fetch created post.");
  return created;
}

export async function updatePost(
  id: string,
  input: Partial<UpsertPostInput>,
): Promise<BlogPost | null> {
  await ensureSchema();
  const existing = await getPostByIdAdmin(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date().toISOString();
  const title = input.title !== undefined ? input.title.trim() : existing.title;
  const description =
    input.description !== undefined
      ? input.description.trim()
      : existing.description;
  const body_md =
    input.body_md !== undefined ? input.body_md : existing.body_md;
  const tags =
    input.tags !== undefined
      ? [...new Set(parseTags(input.tags))]
      : existing.tags;
  const status: PostStatus =
    input.status !== undefined
      ? input.status === "published"
        ? "published"
        : "draft"
      : existing.status;

  const slug =
    input.slug !== undefined && input.slug.trim()
      ? await generateUniqueSlug(input.slug.trim(), id)
      : existing.slug;

  const publishedAt =
    status === "published" ? existing.published_at ?? now : existing.published_at;

  await db.execute({
    sql: `
      UPDATE posts
      SET slug = ?, title = ?, description = ?, body_md = ?, tags = ?, status = ?, published_at = ?, updated_at = ?
      WHERE id = ?
    `,
    args: [
      slug,
      title,
      description,
      body_md,
      JSON.stringify(tags),
      status,
      publishedAt,
      now,
      id,
    ],
  });

  return getPostByIdAdmin(id);
}

export async function deletePost(id: string): Promise<boolean> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: "DELETE FROM posts WHERE id = ?",
    args: [id],
  });
  return res.rowsAffected > 0;
}
