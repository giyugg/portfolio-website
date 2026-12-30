import type { APIRoute } from "astro";
import { createPost, getAllPostsAdmin } from "@lib/blog-queries";

export const prerender = false;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const GET: APIRoute = async () => {
  try {
    const posts = await getAllPostsAdmin();
    return json(200, { posts });
  } catch (err) {
    console.error("[GET /api/admin/posts]", err);
    return json(500, { error: "Failed to load posts." });
  }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const title = String(body.title ?? "").trim();
    if (!title) {
      return json(400, { error: "Title is required." });
    }

    const post = await createPost({
      title,
      slug: typeof body.slug === "string" ? body.slug : undefined,
      description:
        typeof body.description === "string" ? body.description : "",
      body_md: typeof body.body_md === "string" ? body.body_md : "",
      tags: Array.isArray(body.tags)
        ? body.tags.map(String)
        : typeof body.tags === "string"
          ? body.tags.split(",")
          : [],
      status: body.status === "published" ? "published" : "draft",
    });

    return json(201, { post });
  } catch (err) {
    console.error("[POST /api/admin/posts]", err);
    return json(500, { error: "Failed to create post." });
  }
};
