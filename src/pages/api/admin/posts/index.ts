import type { APIRoute } from "astro";
import { ensureSchema, getDb, slugify } from "@lib/db";
import { getAllPostsAdmin, getPostByIdAdmin } from "@lib/blog-queries";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const posts = await getAllPostsAdmin();
    return new Response(JSON.stringify({ posts }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts GET] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to load posts" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    await ensureSchema();
    const db = getDb();
    const body = await request.json();

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) {
      return new Response(JSON.stringify({ error: "Title is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const baseSlug = slugify(typeof body.slug === "string" && body.slug.trim() ? body.slug : title) || "event";
    let slug = baseSlug;

    // Ensure unique slug
    const existing = await db.execute({
      sql: `SELECT id FROM posts WHERE slug = ? LIMIT 1`,
      args: [slug],
    });
    if (existing.rows.length > 0) {
      slug = `${baseSlug}-${crypto.randomUUID().slice(0, 6)}`;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const eventDate =
      typeof body.event_date === "string" && body.event_date.trim()
        ? body.event_date.trim()
        : now.slice(0, 10);
    const caption = typeof body.caption === "string" ? body.caption : "";
    const location = typeof body.location === "string" && body.location.trim() ? body.location.trim() : null;
    const status = body.status === "published" ? "published" : "draft";

    await db.execute({
      sql: `INSERT INTO posts (id, slug, title, caption, location, event_date, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, slug, title, caption, location, eventDate, status, now, now],
    });

    if (Array.isArray(body.person_ids) && body.person_ids.length > 0) {
      const uniqueIds: string[] = Array.from(
        new Set(
          body.person_ids.filter(
            (x: unknown): x is string => typeof x === "string" && x.length > 0,
          ),
        ),
      );
      for (const personId of uniqueIds) {
        await db.execute({
          sql: `INSERT OR IGNORE INTO post_people (post_id, person_id) VALUES (?, ?)`,
          args: [id, personId],
        });
      }
    }

    const post = await getPostByIdAdmin(id);
    return new Response(JSON.stringify({ post }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts POST] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to create post" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
