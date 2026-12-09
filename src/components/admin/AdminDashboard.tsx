import { useState } from "react";
import {
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Images,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import type { PersonWithCount, PostSummary } from "@lib/blog-queries";
import R2QuotaCard from "@components/admin/R2QuotaCard";

interface AdminDashboardProps {
  initialPosts: PostSummary[];
  initialPeople: PersonWithCount[];
  adminEmail: string;
  devBypass?: boolean;
}

export default function AdminDashboard({
  initialPosts,
  initialPeople,
  adminEmail,
  devBypass,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<"posts" | "people">("posts");
  const [posts, setPosts] = useState<PostSummary[]>(initialPosts);
  const [people, setPeople] = useState<PersonWithCount[]>(initialPeople);

  // People form state
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personName, setPersonName] = useState("");
  const [personHandle, setPersonHandle] = useState("");
  const [personNote, setPersonNote] = useState("");
  const [personSaving, setPersonSaving] = useState(false);
  const [personError, setPersonError] = useState<string | null>(null);

  const togglePostStatus = async (post: PostSummary) => {
    const nextStatus = post.status === "published" ? "draft" : "published";
    setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, status: nextStatus } : p)));
    await fetch(`/api/admin/posts/${encodeURIComponent(post.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
  };

  const deletePost = async (post: PostSummary) => {
    if (
      !window.confirm(
        `Delete "${post.title}" and all ${post.total_media_count} uploaded media files from R2? This cannot be undone.`,
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/posts/${encodeURIComponent(post.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    }
  };

  const resetPersonForm = () => {
    setEditingPersonId(null);
    setPersonName("");
    setPersonHandle("");
    setPersonNote("");
    setPersonError(null);
  };

  const startEditPerson = (person: PersonWithCount) => {
    setEditingPersonId(person.id);
    setPersonName(person.name);
    setPersonHandle(person.handle ?? "");
    setPersonNote(person.note ?? "");
    setPersonError(null);
  };

  const handleSavePerson = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!personName.trim() || personSaving) return;

    setPersonSaving(true);
    setPersonError(null);
    try {
      const isEdit = Boolean(editingPersonId);
      const res = await fetch(
        isEdit
          ? `/api/admin/people/${encodeURIComponent(editingPersonId!)}`
          : "/api/admin/people",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: personName.trim(),
            handle: personHandle.trim() || null,
            note: personNote.trim() || null,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save person");

      if (isEdit) {
        setPeople((prev) =>
          prev.map((p) =>
            p.id === editingPersonId
              ? {
                  ...p,
                  name: data.person.name,
                  slug: data.person.slug,
                  handle: data.person.handle,
                  note: data.person.note,
                }
              : p,
          ),
        );
      } else {
        setPeople((prev) => [data.person as PersonWithCount, ...prev]);
      }
      resetPersonForm();
    } catch (err) {
      setPersonError(err instanceof Error ? err.message : "Failed to save person");
    } finally {
      setPersonSaving(false);
    }
  };

  const deletePerson = async (person: PersonWithCount) => {
    if (!window.confirm(`Remove "${person.name}"? They will be untagged from all posts.`)) {
      return;
    }
    const res = await fetch(`/api/admin/people/${encodeURIComponent(person.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPeople((prev) => prev.filter((p) => p.id !== person.id));
      if (editingPersonId === person.id) resetPersonForm();
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-neutral/20 bg-slate-900/50 p-5">
        <div>
          <h1 className="font-serif text-3xl font-bold text-white">Archive Admin</h1>
          <p className="mt-1 text-xs text-neutral">
            Signed in as <span className="font-medium text-white">{adminEmail}</span>
            {devBypass && (
              <span className="ml-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                Local Dev Bypass
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/admin/posts/new"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            <span>New Event Post</span>
          </a>
          <a
            href="/blog"
            className="inline-flex items-center gap-1.5 rounded-full border border-neutral/25 bg-black/60 px-3.5 py-2 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
          >
            <span>Public Blog</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          {!devBypass && (
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                window.location.href = "/admin/login";
              }}
              className="rounded-full border border-neutral/25 bg-black/60 px-3.5 py-2 text-xs font-medium text-neutral transition hover:border-red-400/50 hover:text-red-300"
            >
              Sign out
            </button>
          )}
        </div>
      </div>

      {/* R2 Quota Summary */}
      <R2QuotaCard />

      {/* Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("posts")}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
            tab === "posts"
              ? "border-primary bg-primary text-white"
              : "border-neutral/25 bg-slate-900/50 text-neutral hover:text-white"
          }`}
        >
          <Images className="h-4 w-4" />
          <span>Events ({posts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab("people")}
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
            tab === "people"
              ? "border-primary bg-primary text-white"
              : "border-neutral/25 bg-slate-900/50 text-neutral hover:text-white"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>People ({people.length})</span>
        </button>
      </div>

      {/* Posts Tab */}
      {tab === "posts" && (
        <div className="space-y-3">
          {posts.length === 0 ? (
            <div className="rounded-2xl border border-neutral/20 bg-slate-900/40 px-6 py-16 text-center">
              <p className="font-serif text-xl font-semibold text-white">No event posts yet</p>
              <p className="mt-1 text-sm text-neutral">
                Create your first event to start uploading photos, videos, and tagging people.
              </p>
              <a
                href="/admin/posts/new"
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
                <span>Create First Event</span>
              </a>
            </div>
          ) : (
            posts.map((post) => (
              <div
                key={post.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral/20 bg-slate-900/50 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-neutral/20 bg-black/70">
                    {post.highlights[0] ? (
                      <img
                        src={post.highlights[0].thumb_url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-neutral/50">
                        <Images className="h-6 w-6" />
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`/admin/posts/${post.id}`}
                        className="font-serif text-lg font-bold text-white transition hover:text-primary"
                      >
                        {post.title}
                      </a>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          post.status === "published"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-neutral/20 text-neutral"
                        }`}
                      >
                        {post.status}
                      </span>
                    </div>

                    <p className="mt-0.5 text-xs text-neutral">
                      {post.event_date}
                      {post.location ? ` · ${post.location}` : ""} · {post.photo_count} photos
                      {post.video_count > 0 ? ` · ${post.video_count} videos` : ""}
                    </p>

                    {post.people.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {post.people.map((person) => (
                          <span
                            key={person.id}
                            className="rounded-full border border-neutral/20 bg-black/50 px-2 py-0.5 text-[11px] text-neutral"
                          >
                            {person.name} ({person.hangout_count}×)
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void togglePostStatus(post)}
                    title={post.status === "published" ? "Unpublish to Draft" : "Publish to /blog"}
                    className="inline-flex items-center gap-1 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
                  >
                    {post.status === "published" ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Unpublish</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Publish</span>
                      </>
                    )}
                  </button>

                  <a
                    href={`/admin/posts/${post.id}`}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/15 px-3 py-1.5 text-xs font-semibold text-blue-300 transition hover:bg-primary/25"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => void deletePost(post)}
                    className="rounded-full border border-neutral/25 bg-black/60 p-1.5 text-neutral transition hover:border-red-400/50 hover:text-red-300"
                    aria-label={`Delete ${post.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* People Tab */}
      {tab === "people" && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Create / Edit Person Form */}
          <form
            onSubmit={handleSavePerson}
            className="h-fit space-y-4 rounded-2xl border border-neutral/20 bg-slate-900/50 p-5"
          >
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-white">
              <UserPlus className="h-4 w-4 text-blue-400" />
              <span>{editingPersonId ? "Edit Person" : "Add New Person"}</span>
            </h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral uppercase">
                Name *
              </label>
              <input
                type="text"
                required
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder="e.g., Juan Dela Cruz"
                className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3 py-2 text-sm text-white placeholder-neutral/60 focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral uppercase">
                Handle (optional)
              </label>
              <input
                type="text"
                value={personHandle}
                onChange={(e) => setPersonHandle(e.target.value)}
                placeholder="@handle"
                className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3 py-2 text-sm text-white placeholder-neutral/60 focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral uppercase">
                Note / Group (optional)
              </label>
              <input
                type="text"
                value={personNote}
                onChange={(e) => setPersonNote(e.target.value)}
                placeholder="e.g., AWS SBG, CURSOR, oneVRNT"
                className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3 py-2 text-sm text-white placeholder-neutral/60 focus:border-primary focus:outline-none"
              />
            </div>

            {personError && <p className="text-xs text-red-400">{personError}</p>}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={personSaving}
                className="flex-1 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
              >
                {personSaving ? "Saving..." : editingPersonId ? "Update Person" : "Create Person"}
              </button>
              {editingPersonId && (
                <button
                  type="button"
                  onClick={resetPersonForm}
                  className="rounded-full border border-neutral/25 px-3 py-2 text-xs text-neutral hover:text-white"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          {/* People List */}
          <div className="space-y-2.5 lg:col-span-2">
            {people.length === 0 ? (
              <div className="rounded-2xl border border-neutral/20 bg-slate-900/40 px-6 py-12 text-center text-sm text-neutral">
                No people added yet. Create your first person on the left — or inline while editing
                a post.
              </div>
            ) : (
              people.map((person) => (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-neutral/20 bg-slate-900/50 px-4 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-white">{person.name}</span>
                      <span className="rounded-full bg-primary/20 px-2 py-0.5 text-[11px] font-semibold text-blue-300">
                        Met {person.hangout_count}{" "}
                        {person.hangout_count === 1 ? "time" : "times"}
                      </span>
                    </div>
                    {(person.handle || person.note) && (
                      <p className="mt-0.5 text-xs text-neutral">
                        {[person.handle, person.note].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditPerson(person)}
                      className="rounded-full border border-neutral/25 bg-black/60 p-1.5 text-neutral transition hover:border-white/40 hover:text-white"
                      aria-label={`Edit ${person.name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deletePerson(person)}
                      className="rounded-full border border-neutral/25 bg-black/60 p-1.5 text-neutral transition hover:border-red-400/50 hover:text-red-300"
                      aria-label={`Delete ${person.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
