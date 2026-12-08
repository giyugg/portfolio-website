import { ensureSchema, getDb } from "@lib/db";
import { getPublicMediaUrl } from "@lib/r2";

export interface MediaItem {
  id: string;
  post_id: string;
  type: "image" | "video";
  r2_key: string;
  thumb_r2_key: string;
  url: string;
  thumb_url: string;
  width: number | null;
  height: number | null;
  size_bytes: number | null;
  is_highlight: boolean;
  sort_order: number;
  created_at: string;
}

export interface PersonWithCount {
  id: string;
  slug: string;
  name: string;
  handle: string | null;
  avatar_url: string | null;
  note: string | null;
  hangout_count: number;
  created_at: string;
}

export interface PostSummary {
  id: string;
  slug: string;
  title: string;
  caption: string;
  location: string | null;
  event_date: string;
  status: "draft" | "published";
  cover_media_id: string | null;
  created_at: string;
  updated_at: string;
  photo_count: number;
  video_count: number;
  total_media_count: number;
  highlights: MediaItem[];
  people: PersonWithCount[];
}

function mapMediaRow(row: Record<string, unknown>): MediaItem {
  const r2Key = String(row.r2_key);
  const thumbKey = String(row.thumb_r2_key);
  return {
    id: String(row.id),
    post_id: String(row.post_id),
    type: row.type === "video" ? "video" : "image",
    r2_key: r2Key,
    thumb_r2_key: thumbKey,
    url: getPublicMediaUrl(r2Key),
    thumb_url: getPublicMediaUrl(thumbKey),
    width: row.width != null ? Number(row.width) : null,
    height: row.height != null ? Number(row.height) : null,
    size_bytes: row.size_bytes != null ? Number(row.size_bytes) : null,
    is_highlight: Number(row.is_highlight) === 1,
    sort_order: Number(row.sort_order ?? 0),
    created_at: String(row.created_at),
  };
}

function mapPersonRow(row: Record<string, unknown>): PersonWithCount {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    handle: row.handle != null ? String(row.handle) : null,
    avatar_url: row.avatar_url != null ? String(row.avatar_url) : null,
    note: row.note != null ? String(row.note) : null,
    hangout_count: Number(row.hangout_count ?? 0),
    created_at: String(row.created_at),
  };
}

export async function getPeopleLeaderboard(publishedOnly = true): Promise<PersonWithCount[]> {
  await ensureSchema();
  const db = getDb();

  const sql = publishedOnly
    ? `SELECT p.*, COUNT(DISTINCT posts.id) AS hangout_count
       FROM people p
       INNER JOIN post_people pp ON pp.person_id = p.id
       INNER JOIN posts ON posts.id = pp.post_id AND posts.status = 'published'
       GROUP BY p.id
       ORDER BY hangout_count DESC, p.name ASC`
    : `SELECT p.*, COUNT(DISTINCT pp.post_id) AS hangout_count
       FROM people p
       LEFT JOIN post_people pp ON pp.person_id = p.id
       GROUP BY p.id
       ORDER BY hangout_count DESC, p.name ASC`;

  const res = await db.execute(sql);
  return res.rows.map((r) => mapPersonRow(r as unknown as Record<string, unknown>));
}

export async function getPersonBySlug(slug: string): Promise<PersonWithCount | null> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT p.*, COUNT(DISTINCT posts.id) AS hangout_count
          FROM people p
          LEFT JOIN post_people pp ON pp.person_id = p.id
          LEFT JOIN posts ON posts.id = pp.post_id AND posts.status = 'published'
          WHERE p.slug = ?
          GROUP BY p.id
          LIMIT 1`,
    args: [slug],
  });
  if (res.rows.length === 0) return null;
  return mapPersonRow(res.rows[0] as unknown as Record<string, unknown>);
}

async function hydratePosts(
  postRows: Record<string, unknown>[],
  publishedOnlyForCounts: boolean,
): Promise<PostSummary[]> {
  if (postRows.length === 0) return [];
  const db = getDb();
  const postIds = postRows.map((r) => String(r.id));
  const placeholders = postIds.map(() => "?").join(",");

  // 1. Media counts per post
  const countsRes = await db.execute({
    sql: `SELECT
            post_id,
            SUM(CASE WHEN type = 'image' THEN 1 ELSE 0 END) AS photo_count,
            SUM(CASE WHEN type = 'video' THEN 1 ELSE 0 END) AS video_count,
            COUNT(*) AS total_media_count
          FROM media
          WHERE post_id IN (${placeholders})
          GROUP BY post_id`,
    args: postIds,
  });

  const countsMap = new Map<string, { photos: number; videos: number; total: number }>();
  for (const row of countsRes.rows) {
    countsMap.set(String(row.post_id), {
      photos: Number(row.photo_count ?? 0),
      videos: Number(row.video_count ?? 0),
      total: Number(row.total_media_count ?? 0),
    });
  }

  // 2. Top 5 highlights (or first 5 media items) per post using window function
  const highlightsRes = await db.execute({
    sql: `SELECT * FROM (
            SELECT m.*,
                   ROW_NUMBER() OVER (
                     PARTITION BY m.post_id
                     ORDER BY m.is_highlight DESC, m.sort_order ASC, m.created_at ASC
                   ) AS rn
            FROM media m
            WHERE m.post_id IN (${placeholders})
          )
          WHERE rn <= 5
          ORDER BY post_id, rn ASC`,
    args: postIds,
  });

  const highlightsMap = new Map<string, MediaItem[]>();
  for (const row of highlightsRes.rows) {
    const item = mapMediaRow(row as unknown as Record<string, unknown>);
    const list = highlightsMap.get(item.post_id) ?? [];
    list.push(item);
    highlightsMap.set(item.post_id, list);
  }

  // 3. Tagged people per post, including each person's total hangout count
  const peopleSql = publishedOnlyForCounts
    ? `SELECT pp.post_id, p.*,
              (SELECT COUNT(DISTINCT pp2.post_id)
               FROM post_people pp2
               INNER JOIN posts p2 ON p2.id = pp2.post_id AND p2.status = 'published'
               WHERE pp2.person_id = p.id) AS hangout_count
       FROM post_people pp
       INNER JOIN people p ON p.id = pp.person_id
       WHERE pp.post_id IN (${placeholders})
       ORDER BY hangout_count DESC, p.name ASC`
    : `SELECT pp.post_id, p.*,
              (SELECT COUNT(DISTINCT pp2.post_id)
               FROM post_people pp2
               WHERE pp2.person_id = p.id) AS hangout_count
       FROM post_people pp
       INNER JOIN people p ON p.id = pp.person_id
       WHERE pp.post_id IN (${placeholders})
       ORDER BY hangout_count DESC, p.name ASC`;

  const peopleRes = await db.execute({ sql: peopleSql, args: postIds });
  const peopleMap = new Map<string, PersonWithCount[]>();
  for (const row of peopleRes.rows) {
    const postId = String(row.post_id);
    const person = mapPersonRow(row as unknown as Record<string, unknown>);
    const list = peopleMap.get(postId) ?? [];
    list.push(person);
    peopleMap.set(postId, list);
  }

  return postRows.map((row) => {
    const id = String(row.id);
    const counts = countsMap.get(id) ?? { photos: 0, videos: 0, total: 0 };
    return {
      id,
      slug: String(row.slug),
      title: String(row.title),
      caption: String(row.caption ?? ""),
      location: row.location != null ? String(row.location) : null,
      event_date: String(row.event_date),
      status: row.status === "published" ? "published" : "draft",
      cover_media_id: row.cover_media_id != null ? String(row.cover_media_id) : null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      photo_count: counts.photos,
      video_count: counts.videos,
      total_media_count: counts.total,
      highlights: highlightsMap.get(id) ?? [],
      people: peopleMap.get(id) ?? [],
    };
  });
}

export async function getPublishedPosts(options?: {
  personSlug?: string;
  limit?: number;
  offset?: number;
}): Promise<PostSummary[]> {
  await ensureSchema();
  const db = getDb();
  const limit = options?.limit ?? 20;
  const offset = options?.offset ?? 0;

  let res;
  if (options?.personSlug) {
    res = await db.execute({
      sql: `SELECT posts.*
            FROM posts
            INNER JOIN post_people pp ON pp.post_id = posts.id
            INNER JOIN people p ON p.id = pp.person_id
            WHERE posts.status = 'published' AND p.slug = ?
            ORDER BY posts.event_date DESC, posts.created_at DESC
            LIMIT ? OFFSET ?`,
      args: [options.personSlug, limit, offset],
    });
  } else {
    res = await db.execute({
      sql: `SELECT * FROM posts
            WHERE status = 'published'
            ORDER BY event_date DESC, created_at DESC
            LIMIT ? OFFSET ?`,
      args: [limit, offset],
    });
  }

  return hydratePosts(res.rows as unknown as Record<string, unknown>[], true);
}

export async function getAllPostsAdmin(): Promise<PostSummary[]> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    `SELECT * FROM posts ORDER BY event_date DESC, created_at DESC`,
  );
  return hydratePosts(res.rows as unknown as Record<string, unknown>[], false);
}

export async function getPostBySlug(
  slug: string,
  includeDraft = false,
): Promise<PostSummary | null> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: includeDraft
      ? `SELECT * FROM posts WHERE slug = ? LIMIT 1`
      : `SELECT * FROM posts WHERE slug = ? AND status = 'published' LIMIT 1`,
    args: [slug],
  });
  if (res.rows.length === 0) return null;
  const hydrated = await hydratePosts(
    res.rows as unknown as Record<string, unknown>[],
    !includeDraft,
  );
  return hydrated[0] ?? null;
}

export async function getPostByIdAdmin(id: string): Promise<PostSummary | null> {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT * FROM posts WHERE id = ? LIMIT 1`,
    args: [id],
  });
  if (res.rows.length === 0) return null;
  const hydrated = await hydratePosts(res.rows as unknown as Record<string, unknown>[], false);
  return hydrated[0] ?? null;
}

export type MediaFilter = "all" | "highlights" | "images" | "videos";

export async function getPostMediaPage(
  postId: string,
  options?: { offset?: number; limit?: number; filter?: MediaFilter },
): Promise<{ items: MediaItem[]; total: number; hasMore: boolean }> {
  await ensureSchema();
  const db = getDb();
  const offset = Math.max(0, options?.offset ?? 0);
  const limit = Math.min(100, Math.max(1, options?.limit ?? 48));
  const filter = options?.filter ?? "all";

  let whereClause = "post_id = ?";
  if (filter === "highlights") whereClause += " AND is_highlight = 1";
  else if (filter === "images") whereClause += " AND type = 'image'";
  else if (filter === "videos") whereClause += " AND type = 'video'";

  const [countRes, rowsRes] = await Promise.all([
    db.execute({
      sql: `SELECT COUNT(*) AS cnt FROM media WHERE ${whereClause}`,
      args: [postId],
    }),
    db.execute({
      sql: `SELECT * FROM media
            WHERE ${whereClause}
            ORDER BY sort_order ASC, created_at ASC
            LIMIT ? OFFSET ?`,
      args: [postId, limit, offset],
    }),
  ]);

  const total = Number(countRes.rows[0]?.cnt ?? 0);
  const items = rowsRes.rows.map((r) => mapMediaRow(r as unknown as Record<string, unknown>));

  return {
    items,
    total,
    hasMore: offset + items.length < total,
  };
}
