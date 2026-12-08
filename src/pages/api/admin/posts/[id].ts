import type { APIRoute } from "astro";
import { ensureSchema, getDb, slugify } from "@lib/db";
import { getPostByIdAdmin } from "@lib/blog-queries";
import { deleteR2Objects } from "@lib/r2";

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ error: "Missing post id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const post = await getPostByIdAdmin(id);
    if (!post) {
      return new Response(JSON.stringify({ error: "Post not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ post }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts/[id] GET] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to load post" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ error: "Missing post id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await ensureSchema();
    const db = getDb();
    const existingPost = await getPostByIdAdmin(id);
    if (!existingPost) {
      return new Response(JSON.stringify({ error: "Post not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : existingPost.title;
    if (!title) {
      return new Response(JSON.stringify({ error: "Title cannot be empty" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    let slug = existingPost.slug;
    if (typeof body.slug === "string" && body.slug.trim()) {
      const candidate = slugify(body.slug);
      if (candidate && candidate !== existingPost.slug) {
        const collision = await db.execute({
          sql: `SELECT id FROM posts WHERE slug = ? AND id != ? LIMIT 1`,
          args: [candidate, id],
        });
        if (collision.rows.length > 0) {
          return new Response(JSON.stringify({ error: "Slug is already in use" }), {
            status: 409,
            headers: { "Content-Type": "application/json" },
          });
        }
        slug = candidate;
      }
    }

    const caption = typeof body.caption === "string" ? body.caption : existingPost.caption;
    const location =
      body.location !== undefined
        ? typeof body.location === "string" && body.location.trim()
          ? body.location.trim()
          : null
        : existingPost.location;
    const eventDate =
      typeof body.event_date === "string" && body.event_date.trim()
        ? body.event_date.trim()
        : existingPost.event_date;
    const status =
      body.status === "published" || body.status === "draft" ? body.status : existingPost.status;
    const coverMediaId =
      body.cover_media_id !== undefined ? body.cover_media_id : existingPost.cover_media_id;

    await db.execute({
      sql: `UPDATE posts
            SET title = ?, slug = ?, caption = ?, location = ?, event_date = ?, status = ?, cover_media_id = ?, updated_at = ?
            WHERE id = ?`,
      args: [
        title,
        slug,
        caption,
        location,
        eventDate,
        status,
        coverMediaId,
        new Date().toISOString(),
        id,
      ],
    });

    if (Array.isArray(body.person_ids)) {
      await db.execute({
        sql: `DELETE FROM post_people WHERE post_id = ?`,
        args: [id],
      });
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
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts/[id] PATCH] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to update post" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ error: "Missing post id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await ensureSchema();
    const db = getDb();

    // Collect R2 keys before deleting the post
    const mediaRes = await db.execute({
      sql: `SELECT r2_key, thumb_r2_key FROM media WHERE post_id = ?`,
      args: [id],
    });

    const keysToDelete: string[] = [];
    for (const row of mediaRes.rows) {
      if (row.r2_key) keysToDelete.push(String(row.r2_key));
      if (row.thumb_r2_key) keysToDelete.push(String(row.thumb_r2_key));
    }

    await db.execute({ sql: `DELETE FROM post_people WHERE post_id = ?`, args: [id] });
    await db.execute({ sql: `DELETE FROM media WHERE post_id = ?`, args: [id] });
    await db.execute({ sql: `DELETE FROM posts WHERE id = ?`, args: [id] });

    if (keysToDelete.length > 0) {
      try {
        await deleteR2Objects(keysToDelete);
      } catch (r2Err) {
        console.error("[api/admin/posts/[id] DELETE] R2 cleanup warning:", r2Err);
      }
    }

    return new Response(JSON.stringify({ deleted: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts/[id] DELETE] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to delete post" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
