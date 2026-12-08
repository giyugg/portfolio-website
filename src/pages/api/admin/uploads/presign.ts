import type { APIRoute } from "astro";
import { createPresignedUploadUrl, isR2Configured } from "@lib/r2";

export const prerender = false;

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

interface PresignRequestItem {
  clientId: string;
  type: "image" | "video";
  displayContentType: string;
  thumbContentType: string;
}

export const POST: APIRoute = async ({ request }) => {
  if (!isR2Configured()) {
    return new Response(
      JSON.stringify({
        error:
          "Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME.",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  }

  try {
    const body = await request.json();
    const postId = typeof body.postId === "string" ? body.postId.trim() : "";
    const files: PresignRequestItem[] = Array.isArray(body.files) ? body.files : [];

    if (!postId || files.length === 0) {
      return new Response(JSON.stringify({ error: "postId and files are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (files.length > 25) {
      return new Response(JSON.stringify({ error: "Maximum 25 files per presign batch" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const uploads = await Promise.all(
      files.map(async (f) => {
        const mediaId = crypto.randomUUID();
        const displayMime = f.displayContentType || (f.type === "video" ? "video/mp4" : "image/webp");
        const thumbMime = f.thumbContentType || "image/webp";
        const displayExt = EXTENSION_BY_MIME[displayMime] || (f.type === "video" ? "mp4" : "webp");
        const thumbExt = EXTENSION_BY_MIME[thumbMime] || "webp";

        const r2Key = `events/${postId}/${mediaId}.${displayExt}`;
        const thumbR2Key = `events/${postId}/thumbs/${mediaId}.${thumbExt}`;

        const [uploadUrl, thumbUploadUrl] = await Promise.all([
          createPresignedUploadUrl(r2Key, displayMime),
          createPresignedUploadUrl(thumbR2Key, thumbMime),
        ]);

        return {
          clientId: f.clientId,
          mediaId,
          r2Key,
          thumbR2Key,
          uploadUrl,
          thumbUploadUrl,
        };
      }),
    );

    return new Response(JSON.stringify({ uploads }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[api/admin/uploads/presign] Error:", err);
    return new Response(JSON.stringify({ error: "Failed to generate presigned URLs" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
