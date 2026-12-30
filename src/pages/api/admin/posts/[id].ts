import type { APIRoute } from "astro";
import {
  deletePost,
  getPostByIdAdmin,
  updatePost,
} from "@lib/blog-queries";

export const prerender = false;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export const GET: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return json(400, { error: "Missing post ID." });

  try {
    const post = await getPostByIdAdmin(id);
    if (!post) return json(404, { error: "Post not found." });
    return json(200, { post });
  } catch (err) {
    console.error("[GET /api/admin/posts/[id]]", err);
    return json(500, { error: "Failed to load post." });
  }
};

export const PATCH: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) return json(400, { error: "Missing post ID." });

  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (typeof body.title === "string" && !body.title.trim()) {
      return json(400, { error: "Title cannot be empty." });
    }

    const post = await updatePost(id, {
      title: typeof body.title === "string" ? body.title : undefined,
      slug: typeof body.slug === "string" ? body.slug : undefined,
      description:
        typeof body.description === "string" ? body.description : undefined,
      body_md: typeof body.body_md === "string" ? body.body_md : undefined,
      tags: Array.isArray(body.tags)
        ? body.tags.map(String)
        : typeof body.tags === "string"
          ? body.tags.split(",")
          : undefined,
      status:
        body.status === "published" || body.status === "draft"
          ? body.status
          : undefined,
    });

    if (!post) return json(404, { error: "Post not found." });
    return json(200, { post });
  } catch (err) {
    console.error("[PATCH /api/admin/posts/[id]]", err);
    return json(500, { error: "Failed to update post." });
  }
};

export const DELETE: APIRoute = async ({ params }) => {
  const id = params.id;
  if (!id) return json(400, { error: "Missing post ID." });

  try {
    const deleted = await deletePost(id);
    if (!deleted) return json(404, { error: "Post not found." });
    return json(200, { ok: true });
  } catch (err) {
    console.error("[DELETE /api/admin/posts/[id]]", err);
    return json(500, { error: "Failed to delete post." });
  }
};
