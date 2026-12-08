import type { APIRoute } from "astro";
import { ensureSchema, getDb, slugify } from "@lib/db";

export const prerender = false;

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ error: "Missing person id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await ensureSchema();
    const db = getDb();
    const existingRes = await db.execute({
      sql: `SELECT * FROM people WHERE id = ? LIMIT 1`,
      args: [id],
    });
    if (existingRes.rows.length === 0) {
      return new Response(JSON.stringify({ error: "Person not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const row = existingRes.rows[0];
    const body = await request.json();

    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : String(row.name);
    let slug = String(row.slug);
    if (name !== String(row.name)) {
      const candidate = slugify(name);
      if (candidate) {
        const collision = await db.execute({
          sql: `SELECT id FROM people WHERE slug = ? AND id != ? LIMIT 1`,
          args: [candidate, id],
        });
        slug = collision.rows.length === 0 ? candidate : `${candidate}-${id.slice(0, 5)}`;
      }
    }

    const handle =
      body.handle !== undefined
        ? typeof body.handle === "string" && body.handle.trim()
          ? body.handle.trim()
          : null
        : row.handle != null
          ? String(row.handle)
          : null;
    const note =
      body.note !== undefined
        ? typeof body.note === "string" && body.note.trim()
          ? body.note.trim()
          : null
        : row.note != null
          ? String(row.note)
          : null;
    const avatarUrl =
      body.avatar_url !== undefined
        ? typeof body.avatar_url === "string" && body.avatar_url.trim()
          ? body.avatar_url.trim()
          : null
        : row.avatar_url != null
          ? String(row.avatar_url)
          : null;

    await db.execute({
      sql: `UPDATE people SET name = ?, slug = ?, handle = ?, note = ?, avatar_url = ? WHERE id = ?`,
      args: [name, slug, handle, note, avatarUrl, id],
    });

    return new Response(
      JSON.stringify({
        person: { id, slug, name, handle, note, avatar_url: avatarUrl },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[api/admin/people/[id] PATCH] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to update person" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ error: "Missing person id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await ensureSchema();
    const db = getDb();
    await db.execute({ sql: `DELETE FROM post_people WHERE person_id = ?`, args: [id] });
    await db.execute({ sql: `DELETE FROM people WHERE id = ?`, args: [id] });

    return new Response(JSON.stringify({ deleted: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/people/[id] DELETE] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to delete person" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
