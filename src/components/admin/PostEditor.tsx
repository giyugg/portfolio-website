import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  Film,
  Loader2,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import PeopleTagger from "./PeopleTagger";
import BulkMediaUploader from "./BulkMediaUploader";
import type { MediaItem, PersonWithCount, PostSummary } from "@lib/blog-queries";

interface PostEditorProps {
  initialPost?: PostSummary | null;
  initialPeople: PersonWithCount[];
}

export default function PostEditor({ initialPost, initialPeople }: PostEditorProps) {
  const [post, setPost] = useState<PostSummary | null>(initialPost ?? null);
  const [allPeople, setAllPeople] = useState<PersonWithCount[]>(initialPeople);

  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [slug, setSlug] = useState(initialPost?.slug ?? "");
  const [eventDate, setEventDate] = useState(
    initialPost?.event_date ?? new Date().toISOString().slice(0, 10),
  );
  const [location, setLocation] = useState(initialPost?.location ?? "");
  const [caption, setCaption] = useState(initialPost?.caption ?? "");
  const [status, setStatus] = useState<"draft" | "published">(initialPost?.status ?? "draft");
  const [selectedPersonIds, setSelectedPersonIds] = useState<string[]>(
    initialPost?.people.map((p) => p.id) ?? [],
  );

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Media manager state
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [mediaTotal, setMediaTotal] = useState(0);
  const [mediaHasMore, setMediaHasMore] = useState(false);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [selectedMediaIds, setSelectedMediaIds] = useState<Set<string>>(new Set());
  const [deletingMedia, setDeletingMedia] = useState(false);

  const loadMedia = useCallback(
    async (postId: string, offset = 0, replace = true) => {
      setLoadingMedia(true);
      try {
        const res = await fetch(
          `/api/admin/posts/${encodeURIComponent(postId)}/media?offset=${offset}&limit=60`,
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          items: MediaItem[];
          total: number;
          hasMore: boolean;
        };
        setMediaItems((prev) => (replace ? data.items : [...prev, ...data.items]));
        setMediaTotal(data.total);
        setMediaHasMore(data.hasMore);
      } finally {
        setLoadingMedia(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (post?.id) {
      void loadMedia(post.id, 0, true);
    }
  }, [post?.id, loadMedia]);

  const handleSave = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Event title is required.");
      return;
    }

    setSaving(true);
    setError(null);
    setSaveMessage(null);

    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || undefined,
        event_date: eventDate,
        location: location.trim() || null,
        caption,
        status,
        person_ids: selectedPersonIds,
      };

      const isNew = !post;
      const res = await fetch(
        isNew ? "/api/admin/posts" : `/api/admin/posts/${encodeURIComponent(post.id)}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save post");

      const savedPost = data.post as PostSummary;
      setPost(savedPost);
      setSlug(savedPost.slug);
      setSaveMessage(isNew ? "Post created! You can now upload photos & videos below." : "Changes saved.");

      if (isNew) {
        window.history.replaceState({}, "", `/admin/posts/${savedPost.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save post");
    } finally {
      setSaving(false);
    }
  };

  const toggleHighlight = async (item: MediaItem) => {
    if (!post) return;
    const nextVal = !item.is_highlight;
    setMediaItems((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, is_highlight: nextVal } : m)),
    );
    await fetch(`/api/admin/posts/${encodeURIComponent(post.id)}/media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ media_id: item.id, is_highlight: nextVal }),
    });
  };

  const toggleSelectMedia = (id: string) => {
    setSelectedMediaIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDeleteSelectedMedia = async () => {
    if (!post || selectedMediaIds.size === 0 || deletingMedia) return;
    if (!window.confirm(`Delete ${selectedMediaIds.size} selected item(s) from Turso & R2?`)) {
      return;
    }
    setDeletingMedia(true);
    try {
      const ids = Array.from(selectedMediaIds);
      const res = await fetch(`/api/admin/posts/${encodeURIComponent(post.id)}/media`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ media_ids: ids }),
      });
      if (res.ok) {
        setSelectedMediaIds(new Set());
        await loadMedia(post.id, 0, true);
      }
    } finally {
      setDeletingMedia(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Event Metadata Form */}
      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-2xl border border-neutral/20 bg-slate-900/50 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-2xl font-bold text-white">
            {post ? "Edit Event Post" : "New Event Post"}
          </h2>

          <div className="flex items-center gap-2">
            {post && post.status === "published" && (
              <a
                href={`/blog/${post.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-neutral/25 bg-black/60 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
              >
                <span>View live</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{post ? "Save Changes" : "Create Event"}</span>
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold tracking-wider text-neutral uppercase">
              Event Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., AWS Community Day Manila 2026"
              className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3.5 py-2.5 text-sm text-white placeholder-neutral/60 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold tracking-wider text-neutral uppercase">
              Event Date
            </label>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3.5 py-2.5 text-sm text-white focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold tracking-wider text-neutral uppercase">
              Location
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., SMX Convention Center, Pasay"
              className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3.5 py-2.5 text-sm text-white placeholder-neutral/60 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold tracking-wider text-neutral uppercase">
              URL Slug (auto-generated if blank)
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="aws-community-day-2026"
              className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3.5 py-2.5 text-sm text-white placeholder-neutral/60 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold tracking-wider text-neutral uppercase">
              Visibility
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value === "published" ? "published" : "draft")}
              className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3.5 py-2.5 text-sm text-white focus:border-primary focus:outline-none"
            >
              <option value="draft">Draft (Admin only)</option>
              <option value="published">Published (Visible on /blog)</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold tracking-wider text-neutral uppercase">
              Caption / Story
            </label>
            <textarea
              rows={4}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write your IG/FB-style recap of what happened at this event..."
              className="w-full rounded-xl border border-neutral/25 bg-black/60 px-3.5 py-2.5 text-sm text-white placeholder-neutral/60 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* People Tagger Combobox */}
        <PeopleTagger
          allPeople={allPeople}
          selectedIds={selectedPersonIds}
          onChangeSelected={setSelectedPersonIds}
          onPersonCreated={(person) => setAllPeople((prev) => [person, ...prev])}
        />

        {error && <p className="text-xs text-red-400">{error}</p>}
        {saveMessage && <p className="text-xs text-emerald-400">{saveMessage}</p>}
      </form>

      {/* Media Upload & Manager Section */}
      {post ? (
        <section className="space-y-5 rounded-2xl border border-neutral/20 bg-slate-900/50 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl font-bold text-white">
                Event Gallery ({mediaTotal})
              </h3>
              <p className="text-xs text-neutral">
                Star up to 5 Highlights to feature them on the /blog feed mosaic.
              </p>
            </div>

            {selectedMediaIds.size > 0 && (
              <button
                type="button"
                disabled={deletingMedia}
                onClick={() => void handleDeleteSelectedMedia()}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600/20 px-3.5 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-600/35"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>
                  {deletingMedia ? "Deleting..." : `Delete ${selectedMediaIds.size} selected`}
                </span>
              </button>
            )}
          </div>

          <BulkMediaUploader
            postId={post.id}
            onBatchSaved={() => void loadMedia(post.id, 0, true)}
          />

          {mediaItems.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
              {mediaItems.map((item) => {
                const isSelected = selectedMediaIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`group relative aspect-square overflow-hidden rounded-lg border bg-slate-950 ${
                      isSelected ? "border-red-400 ring-2 ring-red-400/50" : "border-neutral/20"
                    }`}
                  >
                    <img
                      src={item.thumb_url}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />

                    {item.type === "video" && (
                      <span className="absolute bottom-2 left-2 rounded-full bg-black/75 p-1 text-white">
                        <Film className="h-3 w-3" />
                      </span>
                    )}

                    {/* Select checkbox */}
                    <button
                      type="button"
                      onClick={() => toggleSelectMedia(item.id)}
                      title="Select for deletion"
                      className={`absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full border transition ${
                        isSelected
                          ? "border-red-400 bg-red-500 text-white"
                          : "border-white/40 bg-black/60 text-transparent hover:border-white"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>

                    {/* Highlight star toggle */}
                    <button
                      type="button"
                      onClick={() => void toggleHighlight(item)}
                      title={item.is_highlight ? "Remove from highlights" : "Pin as highlight"}
                      className={`absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full transition ${
                        item.is_highlight
                          ? "bg-amber-400 text-black"
                          : "bg-black/60 text-white/70 hover:bg-black/80 hover:text-amber-300"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {mediaHasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMedia}
                onClick={() => void loadMedia(post.id, mediaItems.length, false)}
                className="rounded-full border border-neutral/30 bg-black/60 px-4 py-1.5 text-xs font-semibold text-white transition hover:border-primary"
              >
                {loadingMedia ? "Loading..." : `Load more (${mediaTotal - mediaItems.length} left)`}
              </button>
            </div>
          )}
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed border-neutral/25 bg-slate-900/30 p-6 text-center text-xs text-neutral">
          Save the event details above first to unlock the 500-photo &amp; video bulk uploader.
        </div>
      )}
    </div>
  );
}
