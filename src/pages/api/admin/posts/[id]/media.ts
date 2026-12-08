import type { APIRoute } from "astro";
import { ensureSchema, getDb } from "@lib/db";
import { getPostMediaPage } from "@lib/blog-queries";
import { deleteR2Objects } from "@lib/r2";

export const prerender = false;

export const GET: APIRoute = async ({ params, url }) => {
  const postId = params.id;
  if (!postId) {
    return new Response(JSON.stringify({ error: "Missing post id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const offset = Number(url.searchParams.get("offset") ?? "0") || 0;
    const limit = Number(url.searchParams.get("limit") ?? "100") || 100;
    const page = await getPostMediaPage(postId, { offset, limit, filter: "all" });
    return new Response(JSON.stringify(page), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts/[id]/media GET] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to load media" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const POST: APIRoute = async ({ params, request }) => {
  const postId = params.id;
  if (!postId) {
    return new Response(JSON.stringify({ error: "Missing post id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await ensureSchema();
    const db = getDb();
    const body = await request.json();
    const items = Array.isArray(body.items) ? body.items : [];

    if (items.length === 0) {
      return new Response(JSON.stringify({ error: "No media items provided" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const maxOrderRes = await db.execute({
      sql: `SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM media WHERE post_id = ?`,
      args: [postId],
    });
    let nextOrder = Number(maxOrderRes.rows[0]?.max_order ?? -1) + 1;
    const now = new Date().toISOString();

    const insertedIds: string[] = [];
    for (const item of items) {
      if (!item || typeof item.r2_key !== "string" || typeof item.thumb_r2_key !== "string") {
        continue;
      }
      const id = typeof item.id === "string" && item.id ? item.id : crypto.randomUUID();
      const type = item.type === "video" ? "video" : "image";
      const width = typeof item.width === "number" ? item.width : null;
      const height = typeof item.height === "number" ? item.height : null;
      const sizeBytes = typeof item.size_bytes === "number" ? item.size_bytes : null;
      const isHighlight = item.is_highlight ? 1 : 0;

      await db.execute({
        sql: `INSERT INTO media (id, post_id, type, r2_key, thumb_r2_key, width, height, size_bytes, is_highlight, sort_order, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          postId,
          type,
          item.r2_key,
          item.thumb_r2_key,
          width,
          height,
          sizeBytes,
          isHighlight,
          nextOrder++,
          now,
        ],
      });
      insertedIds.push(id);
    }

    await db.execute({
      sql: `UPDATE posts SET updated_at = ? WHERE id = ?`,
      args: [now, postId],
    });

    return new Response(JSON.stringify({ inserted: insertedIds.length, ids: insertedIds }), {
      status: 201,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts/[id]/media POST] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to save media records" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const PATCH: APIRoute = async ({ params, request }) => {
  const postId = params.id;
  if (!postId) {
    return new Response(JSON.stringify({ error: "Missing post id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await ensureSchema();
    const db = getDb();
    const body = await request.json();

    if (typeof body.media_id === "string" && typeof body.is_highlight === "boolean") {
      await db.execute({
        sql: `UPDATE media SET is_highlight = ? WHERE id = ? AND post_id = ?`,
        args: [body.is_highlight ? 1 : 0, body.media_id, postId],
      });
    }

    if (Array.isArray(body.ordered_ids)) {
      for (let i = 0; i < body.ordered_ids.length; i++) {
        const mediaId = body.ordered_ids[i];
        if (typeof mediaId === "string") {
          await db.execute({
            sql: `UPDATE media SET sort_order = ? WHERE id = ? AND post_id = ?`,
            args: [i, mediaId, postId],
          });
        }
      }
    }

    return new Response(JSON.stringify({ updated: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts/[id]/media PATCH] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to update media" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const DELETE: APIRoute = async ({ params, request }) => {
  const postId = params.id;
  if (!postId) {
    return new Response(JSON.stringify({ error: "Missing post id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await ensureSchema();
    const db = getDb();
    const body = await request.json();
    const ids = Array.isArray(body.media_ids)
      ? body.media_ids.filter((x: unknown): x is string => typeof x === "string" && x.length > 0)
      : [];

    if (ids.length === 0) {
      return new Response(JSON.stringify({ error: "No media_ids provided" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const placeholders = ids.map(() => "?").join(",");
    const existing = await db.execute({
      sql: `SELECT id, r2_key, thumb_r2_key FROM media WHERE post_id = ? AND id IN (${placeholders})`,
      args: [postId, ...ids],
    });

    const keys: string[] = [];
    for (const row of existing.rows) {
      if (row.r2_key) keys.push(String(row.r2_key));
      if (row.thumb_r2_key) keys.push(String(row.thumb_r2_key));
    }

    await db.execute({
      sql: `DELETE FROM media WHERE post_id = ? AND id IN (${placeholders})`,
      args: [postId, ...ids],
    });

    if (keys.length > 0) {
      try {
        await deleteR2Objects(keys);
      } catch (r2Err) {
        console.error("[api/admin/posts/[id]/media DELETE] R2 cleanup warning:", r2Err);
      }
    }

    return new Response(JSON.stringify({ deleted: existing.rows.length }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/posts/[id]/media DELETE] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to delete media" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
