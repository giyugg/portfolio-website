import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Film, Loader2, Play, Sparkles, X } from "lucide-react";
import type { MediaFilter, MediaItem } from "@lib/blog-queries";

interface GalleryViewerProps {
  slug: string;
  postTitle: string;
  initialItems: MediaItem[];
  initialTotal: number;
  initialHasMore: boolean;
  photoCount: number;
  videoCount: number;
}

const PAGE_SIZE = 48;

export default function GalleryViewer({
  slug,
  postTitle,
  initialItems,
  initialTotal,
  initialHasMore,
  photoCount,
  videoCount,
}: GalleryViewerProps) {
  const [filter, setFilter] = useState<MediaFilter>("all");
  const [items, setItems] = useState<MediaItem[]>(initialItems);
  const [total, setTotal] = useState<number>(initialTotal);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [loading, setLoading] = useState<boolean>(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const fetchPage = useCallback(
    async (nextOffset: number, targetFilter: MediaFilter, replace: boolean) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/posts/${encodeURIComponent(slug)}/media?offset=${nextOffset}&limit=${PAGE_SIZE}&filter=${targetFilter}`,
        );
        if (!res.ok) throw new Error("Failed to fetch media");
        const data = (await res.json()) as {
          items: MediaItem[];
          total: number;
          hasMore: boolean;
        };
        setItems((prev) => (replace ? data.items : [...prev, ...data.items]));
        setTotal(data.total);
        setHasMore(data.hasMore);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    },
    [slug],
  );

  const handleFilterChange = (nextFilter: MediaFilter) => {
    if (nextFilter === filter) return;
    setFilter(nextFilter);
    setLightboxIndex(null);
    void fetchPage(0, nextFilter, true);
  };

  // Infinite scroll sentinel for 500+ photo galleries
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore && !loading) {
          void fetchPage(items.length, filter, false);
        }
      },
      { rootMargin: "400px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, items.length, filter, fetchPage]);

  // Lightbox keyboard navigation & adjacent image preloading
  useEffect(() => {
    if (lightboxIndex === null) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxIndex(null);
      } else if (e.key === "ArrowRight") {
        setLightboxIndex((prev) => {
          if (prev === null) return null;
          if (prev + 1 < items.length) return prev + 1;
          return prev;
        });
      } else if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) => {
          if (prev === null) return null;
          if (prev - 1 >= 0) return prev - 1;
          return prev;
        });
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    // Preload next & previous images for snappy browsing
    const preloadIndices = [lightboxIndex + 1, lightboxIndex - 1];
    preloadIndices.forEach((idx) => {
      const target = items[idx];
      if (target && target.type === "image") {
        const img = new Image();
        img.src = target.url;
      }
    });

    // Auto-fetch next chunk when approaching the end inside lightbox
    if (lightboxIndex >= items.length - 6 && hasMore && !loading) {
      void fetchPage(items.length, filter, false);
    }

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxIndex, items, hasMore, loading, filter, fetchPage]);

  const activeItem = lightboxIndex !== null ? items[lightboxIndex] : null;

  const tabs: { key: MediaFilter; label: string; count?: number }[] = [
    { key: "all", label: "All", count: photoCount + videoCount },
    { key: "highlights", label: "Highlights" },
    { key: "images", label: "Photos", count: photoCount },
    { key: "videos", label: "Videos", count: videoCount },
  ];

  return (
    <div>
      {/* Filter Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((tab) => {
            if (tab.key === "videos" && videoCount === 0) return null;
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleFilterChange(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-neutral/25 bg-slate-900/60 text-neutral hover:border-neutral/50 hover:text-white"
                }`}
              >
                {tab.key === "highlights" && <Sparkles className="h-3.5 w-3.5" />}
                {tab.key === "videos" && <Film className="h-3.5 w-3.5" />}
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className={active ? "text-white/80" : "text-neutral/70"}>({tab.count})</span>
                )}
              </button>
            );
          })}
        </div>

        <span className="text-xs text-neutral">
          Showing {items.length} of {total}
        </span>
      </div>

      {/* Thumbnail Grid */}
      {items.length === 0 && !loading ? (
        <div className="rounded-2xl border border-neutral/20 bg-slate-900/40 px-6 py-16 text-center text-sm text-neutral">
          No media found for this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className="group relative aspect-square overflow-hidden rounded-lg border border-neutral/15 bg-slate-950 focus:outline-none focus:ring-2 focus:ring-primary"
              aria-label={`View ${item.type} ${idx + 1} of ${total}`}
            >
              <img
                src={item.thumb_url}
                alt={`${postTitle} — item ${idx + 1}`}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              {item.is_highlight && (
                <span
                  title="Highlight"
                  className="absolute top-2 left-2 rounded-full bg-black/70 p-1 text-amber-400 backdrop-blur"
                >
                  <Sparkles className="h-3 w-3" />
                </span>
              )}
              {item.type === "video" && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/25 transition group-hover:bg-black/40">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur">
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </span>
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Infinite Scroll Sentinel & Load More Button */}
      <div ref={sentinelRef} className="mt-8 flex justify-center">
        {loading && (
          <div className="inline-flex items-center gap-2 text-sm text-neutral">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading more...</span>
          </div>
        )}
        {!loading && hasMore && (
          <button
            type="button"
            onClick={() => void fetchPage(items.length, filter, false)}
            className="rounded-full border border-neutral/30 bg-slate-900/70 px-5 py-2 text-xs font-semibold text-white transition hover:border-primary hover:bg-primary/20"
          >
            Load more ({total - items.length} remaining)
          </button>
        )}
      </div>

      {/* Full-Screen Lightbox */}
      {activeItem && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100] flex flex-col bg-black/95 backdrop-blur-sm"
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const delta = endX - touchStartX.current;
            touchStartX.current = null;
            if (delta < -50 && lightboxIndex + 1 < items.length) {
              setLightboxIndex(lightboxIndex + 1);
            } else if (delta > 50 && lightboxIndex > 0) {
              setLightboxIndex(lightboxIndex - 1);
            }
          }}
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between px-4 py-3 text-white sm:px-6">
            <span className="text-xs font-medium text-neutral">
              {lightboxIndex + 1} / {total}
            </span>
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20"
              aria-label="Close lightbox"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Center Media Stage */}
          <div className="relative flex flex-1 items-center justify-center px-4 pb-6 sm:px-14">
            {lightboxIndex > 0 && (
              <button
                type="button"
                onClick={() => setLightboxIndex(lightboxIndex - 1)}
                className="absolute left-2 z-10 rounded-full bg-black/70 p-2.5 text-white transition hover:bg-white/20 sm:left-4"
                aria-label="Previous item"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            {activeItem.type === "video" ? (
              <video
                key={activeItem.id}
                src={activeItem.url}
                poster={activeItem.thumb_url}
                controls
                autoPlay
                playsInline
                className="max-h-[82vh] max-w-full rounded-lg bg-black"
              />
            ) : (
              <img
                key={activeItem.id}
                src={activeItem.url}
                alt={`${postTitle} — photo ${lightboxIndex + 1}`}
                className="max-h-[82vh] max-w-full rounded-lg object-contain select-none"
              />
            )}

            {lightboxIndex + 1 < items.length && (
              <button
                type="button"
                onClick={() => setLightboxIndex(lightboxIndex + 1)}
                className="absolute right-2 z-10 rounded-full bg-black/70 p-2.5 text-white transition hover:bg-white/20 sm:right-4"
                aria-label="Next item"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
