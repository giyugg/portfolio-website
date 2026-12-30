import { useState } from "react";
import {
  ExternalLink,
  FileText,
  LogOut,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { BlogPost } from "@lib/blog-queries";
import R2QuotaCard from "./R2QuotaCard";
import S3ArchiveCard from "./S3ArchiveCard";

interface AdminDashboardProps {
  initialPosts: BlogPost[];
  adminEmail: string;
}

export default function AdminDashboard({
  initialPosts,
  adminEmail,
}: AdminDashboardProps) {
  const [posts, setPosts] = useState<BlogPost[]>(initialPosts);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const publishedCount = posts.filter((p) => p.status === "published").length;
  const draftCount = posts.length - publishedCount;

  const handleDelete = async (post: BlogPost) => {
    if (!confirm(`Delete "${post.title}"? This cannot be undone.`)) return;
    setDeletingId(post.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/posts/${post.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Failed to delete post.");
      }
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/admin/login";
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral/20 pb-6">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-white">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-xs text-neutral">
            Signed in as <span className="text-white">{adminEmail}</span>
            {" · "}
            {publishedCount} published, {draftCount} drafts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/blog"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral/25 px-3 py-2 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Public Blog</span>
          </a>
          <a
            href="/admin/posts/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Post</span>
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral/25 px-3 py-2 text-xs font-medium text-neutral transition hover:border-red-500/40 hover:text-red-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <R2QuotaCard />
      <S3ArchiveCard />

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-xs font-semibold tracking-wider text-neutral uppercase">
          All Posts ({posts.length})
        </h2>

        {posts.length === 0 ? (
          <div className="rounded-2xl border border-neutral/20 bg-slate-900/40 p-10 text-center">
            <FileText className="mx-auto mb-3 h-8 w-8 text-neutral/60" />
            <p className="text-sm text-neutral">No posts yet.</p>
            <a
              href="/admin/posts/new"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Write your first post</span>
            </a>
          </div>
        ) : (
          <div className="divide-y divide-neutral/15 overflow-hidden rounded-2xl border border-neutral/20 bg-slate-900/40">
            {posts.map((post) => (
              <div
                key={post.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                        post.status === "published"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {post.status}
                    </span>
                    <a
                      href={`/admin/posts/${post.id}`}
                      className="truncate font-serif text-base font-bold text-white hover:text-primary"
                    >
                      {post.title}
                    </a>
                  </div>

                  {post.description && (
                    <p className="mt-1 truncate text-xs text-neutral">
                      {post.description}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-neutral">
                    <span className="font-mono text-neutral/80">
                      /{post.slug}
                    </span>
                    <span>&middot;</span>
                    <span>
                      Updated{" "}
                      {new Date(post.updated_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                    {post.tags.length > 0 && (
                      <>
                        <span>&middot;</span>
                        <span className="text-blue-300">
                          {post.tags.map((t) => `#${t}`).join(" ")}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {post.status === "published" && (
                    <a
                      href={`/blog/${post.slug}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral/25 px-2.5 py-1.5 text-xs text-neutral transition hover:border-white/40 hover:text-white"
                      title="View public post"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>View</span>
                    </a>
                  )}
                  <a
                    href={`/admin/posts/${post.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral/25 px-2.5 py-1.5 text-xs text-white transition hover:border-primary/60 hover:bg-primary/10"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </a>
                  <button
                    type="button"
                    disabled={deletingId === post.id}
                    onClick={() => handleDelete(post)}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral/25 px-2.5 py-1.5 text-xs text-red-300 transition hover:border-red-500/50 hover:bg-red-950/40 disabled:opacity-50"
                    title="Delete post"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
