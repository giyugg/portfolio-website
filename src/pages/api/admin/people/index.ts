import type { APIRoute } from "astro";
import { ensureSchema, getDb, slugify } from "@lib/db";
import { getPeopleLeaderboard } from "@lib/blog-queries";

export const prerender = false;

export const GET: APIRoute = async () => {
  try {
    const people = await getPeopleLeaderboard(false);
    return new Response(JSON.stringify({ people }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/people GET] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to load people" }), {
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

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return new Response(JSON.stringify({ error: "Name is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const baseSlug = slugify(name) || "person";
    let slug = baseSlug;
    const existing = await db.execute({
      sql: `SELECT id FROM people WHERE slug = ? LIMIT 1`,
      args: [slug],
    });
    if (existing.rows.length > 0) {
      slug = `${baseSlug}-${crypto.randomUUID().slice(0, 5)}`;
    }

    const id = crypto.randomUUID();
    const handle = typeof body.handle === "string" && body.handle.trim() ? body.handle.trim() : null;
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;
    const avatarUrl =
      typeof body.avatar_url === "string" && body.avatar_url.trim() ? body.avatar_url.trim() : null;
    const now = new Date().toISOString();

    await db.execute({
      sql: `INSERT INTO people (id, slug, name, handle, avatar_url, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [id, slug, name, handle, avatarUrl, note, now],
    });

    return new Response(
      JSON.stringify({
        person: {
          id,
          slug,
          name,
          handle,
          avatar_url: avatarUrl,
          note,
          hangout_count: 0,
          created_at: now,
        },
      }),
      { status: 201, headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[api/admin/people POST] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to create person" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
