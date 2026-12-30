import { useMemo, useState } from "react";
import { ArrowLeft, Eye, PenLine, Save } from "lucide-react";
import type { BlogPost, PostStatus } from "@lib/blog-queries";
import { renderMarkdown } from "@lib/markdown";

interface PostEditorProps {
  initialPost?: BlogPost;
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export default function PostEditor({ initialPost }: PostEditorProps) {
  const isEditing = Boolean(initialPost);

  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [slug, setSlug] = useState(initialPost?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(isEditing);
  const [description, setDescription] = useState(
    initialPost?.description ?? "",
  );
  const [tagsInput, setTagsInput] = useState(
    initialPost?.tags.join(", ") ?? "",
  );
  const [status, setStatus] = useState<PostStatus>(
    initialPost?.status ?? "draft",
  );
  const [bodyMd, setBodyMd] = useState(initialPost?.body_md ?? "");
  const [activeTab, setActiveTab] = useState<"write" | "preview">("write");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const parsedTags = useMemo(
    () =>
      [
        ...new Set(
          tagsInput
            .split(",")
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean),
        ),
      ],
    [tagsInput],
  );

  const previewHtml = useMemo(
    () => (activeTab === "preview" ? renderMarkdown(bodyMd) : ""),
    [activeTab, bodyMd],
  );

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(toSlug(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }

    setSaving(true);
    setError(null);
    setSavedMsg(null);

    try {
      const endpoint = isEditing
        ? `/api/admin/posts/${initialPost!.id}`
        : "/api/admin/posts";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          slug: slug.trim() || undefined,
          description: description.trim(),
          tags: parsedTags,
          status,
          body_md: bodyMd,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        post?: BlogPost;
        error?: string;
      };

      if (!res.ok || !data.post) {
        throw new Error(data.error || "Failed to save post.");
      }

      if (!isEditing) {
        window.location.href = `/admin/posts/${data.post.id}`;
        return;
      }

      setSlug(data.post.slug);
      setSavedMsg("Saved!");
      setTimeout(() => setSavedMsg(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save post.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral/20 pb-5">
        <div className="flex items-center gap-3">
          <a
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral/25 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </a>
          <h1 className="font-serif text-2xl font-bold text-white">
            {isEditing ? "Edit Post" : "New Post"}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {savedMsg && (
            <span className="text-xs font-medium text-emerald-400">
              {savedMsg}
            </span>
          )}
          {isEditing && status === "published" && (
            <a
              href={`/blog/${slug}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-neutral/25 px-3 py-2 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
            >
              View Live
            </a>
          )}
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as PostStatus)}
            className="rounded-lg border border-neutral/25 bg-black px-3 py-2 text-xs font-medium text-white focus:border-primary focus:outline-none"
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Saving..." : "Save"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-neutral">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Why I switched to..."
            className="w-full rounded-xl border border-neutral/25 bg-slate-900/60 px-3.5 py-2.5 text-sm text-white placeholder:text-neutral/50 focus:border-primary focus:outline-none"
            required
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-neutral">
            Slug
          </label>
          <input
            type="text"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
            placeholder="why-i-switched-to"
            className="w-full rounded-xl border border-neutral/25 bg-slate-900/60 px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-neutral/50 focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-neutral">
            Description / Excerpt
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short summary shown on the blog feed..."
            className="w-full rounded-xl border border-neutral/25 bg-slate-900/60 px-3.5 py-2.5 text-sm text-white placeholder:text-neutral/50 focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-neutral">
            Tags (comma-separated)
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="aws, astro, rant"
            className="w-full rounded-xl border border-neutral/25 bg-slate-900/60 px-3.5 py-2.5 text-sm text-white placeholder:text-neutral/50 focus:border-primary focus:outline-none"
          />
          {parsedTags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {parsedTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-neutral/20 bg-black/50 px-2 py-0.5 text-[11px] text-blue-300"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-xs font-medium text-neutral">
            Content (Markdown)
          </label>
          <div className="inline-flex rounded-lg border border-neutral/25 bg-black/60 p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab("write")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                activeTab === "write"
                  ? "bg-primary text-white"
                  : "text-neutral hover:text-white"
              }`}
            >
              <PenLine className="h-3 w-3" />
              <span>Write</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${
                activeTab === "preview"
                  ? "bg-primary text-white"
                  : "text-neutral hover:text-white"
              }`}
            >
              <Eye className="h-3 w-3" />
              <span>Preview</span>
            </button>
          </div>
        </div>

        {activeTab === "write" ? (
          <textarea
            value={bodyMd}
            onChange={(e) => setBodyMd(e.target.value)}
            rows={18}
            placeholder="# Start yapping...&#10;&#10;Write Markdown here. Fenced code blocks like ```ts are syntax-highlighted."
            className="w-full rounded-2xl border border-neutral/25 bg-slate-900/60 p-4 font-mono text-sm leading-relaxed text-white placeholder:text-neutral/50 focus:border-primary focus:outline-none"
          />
        ) : (
          <div className="min-h-[26rem] rounded-2xl border border-neutral/25 bg-slate-900/40 p-6">
            {bodyMd.trim() ? (
              <div
                className="prose-blog"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            ) : (
              <p className="text-sm text-neutral">Nothing to preview yet.</p>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
