import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  File,
  Folder,
  HardDrive,
  Search,
} from "lucide-react";
import type { S3FolderItem, S3ObjectItem } from "@lib/s3-archive";

interface S3ExplorerProps {
  buckets: string[];
}

type SortOption = "size_desc" | "name_asc" | "date_desc";

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1000 && idx < units.length - 1) {
    value /= 1000;
    idx += 1;
  }
  const decimals = idx >= 3 ? 2 : idx >= 2 ? 1 : 0;
  return `${value.toFixed(decimals)} ${units[idx]}`;
}

export default function S3Explorer({ buckets }: S3ExplorerProps) {
  const [bucket, setBucket] = useState(buckets[0] ?? "");
  const [prefix, setPrefix] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("size_desc");
  const [folders, setFolders] = useState<S3FolderItem[]>([]);
  const [objects, setObjects] = useState<S3ObjectItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadPage = useCallback(
    async (nextOffset = 0, append = false) => {
      if (!bucket) return;
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          bucket,
          prefix,
          sort,
          limit: "100",
          offset: String(nextOffset),
        });
        if (debouncedSearch) params.set("search", debouncedSearch);

        const res = await fetch(`/api/admin/s3/objects?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Request failed (${res.status})`);
        }

        if (append) {
          setObjects((prev) => [...prev, ...(data.objects as S3ObjectItem[])]);
        } else {
          setFolders(data.folders as S3FolderItem[]);
          setObjects(data.objects as S3ObjectItem[]);
        }
        setHasMore(Boolean(data.hasMore));
        setOffset(nextOffset);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load S3 objects",
        );
      } finally {
        setLoading(false);
      }
    },
    [bucket, prefix, debouncedSearch, sort],
  );

  useEffect(() => {
    void loadPage(0, false);
  }, [loadPage]);

  const breadcrumbs = prefix
    .split("/")
    .filter(Boolean)
    .map((segment, idx, arr) => ({
      name: segment,
      prefix: `${arr.slice(0, idx + 1).join("/")}/`,
    }));

  const handleBucketChange = (nextBucket: string) => {
    setBucket(nextBucket);
    setPrefix("");
    setSearch("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral/20 pb-5">
        <div className="flex items-center gap-3">
          <a
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral/25 px-3 py-1.5 text-xs font-medium text-neutral transition hover:border-white/40 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Admin</span>
          </a>
          <div>
            <h1 className="font-serif text-2xl font-bold text-white">
              S3 Glacier Archive Explorer
            </h1>
            <p className="text-xs text-neutral">
              Read-only cached index from Turso · Zero S3 API cost while browsing
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {buckets.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => handleBucketChange(b)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                bucket === b
                  ? "border-primary bg-primary text-white"
                  : "border-neutral/25 bg-black/50 text-neutral hover:border-white/40 hover:text-white"
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              <span>{b}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-950/20 px-4 py-3 text-xs text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <p>
          Objects in <span className="font-semibold">DEEP_ARCHIVE</span> are offline
          and cannot be downloaded directly. To restore a file, initiate a restore
          job via AWS CLI or the S3 Console (12–48 hours).
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search object keys in this bucket..."
            className="w-full rounded-xl border border-neutral/25 bg-slate-900/60 py-2 pr-3 pl-9 text-xs text-white placeholder:text-neutral/50 focus:border-primary focus:outline-none"
          />
        </div>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as SortOption)}
          className="rounded-xl border border-neutral/25 bg-black px-3 py-2 text-xs font-medium text-white focus:border-primary focus:outline-none"
        >
          <option value="size_desc">Largest first</option>
          <option value="name_asc">Name (A–Z)</option>
          <option value="date_desc">Newest first</option>
        </select>
      </div>

      {!debouncedSearch && (
        <nav className="flex flex-wrap items-center gap-1 text-xs text-neutral">
          <button
            type="button"
            onClick={() => setPrefix("")}
            className={`rounded px-1.5 py-0.5 font-mono transition hover:text-white ${
              prefix === "" ? "font-semibold text-white" : ""
            }`}
          >
            {bucket}
          </button>
          {breadcrumbs.map((crumb) => (
            <span key={crumb.prefix} className="inline-flex items-center gap-1">
              <ChevronRight className="h-3.5 w-3.5 text-neutral/60" />
              <button
                type="button"
                onClick={() => setPrefix(crumb.prefix)}
                className="rounded px-1.5 py-0.5 font-mono transition hover:text-white"
              >
                {crumb.name}
              </button>
            </span>
          ))}
        </nav>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-neutral/20 bg-slate-900/40">
        {loading && folders.length === 0 && objects.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral">
            Loading archive contents…
          </div>
        ) : folders.length === 0 && objects.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral">
            No cached objects found here. Go back to <a href="/admin" className="text-primary underline">/admin</a> and click Refresh to index your S3 buckets.
          </div>
        ) : (
          <div className="divide-y divide-neutral/15">
            {folders.map((folder) => (
              <button
                key={folder.prefix}
                type="button"
                onClick={() => setPrefix(folder.prefix)}
                className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-white/5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Folder className="h-4 w-4 shrink-0 text-amber-400" />
                  <span className="truncate font-mono text-xs font-medium text-white">
                    {folder.name}/
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-4 text-xs text-neutral">
                  <span>{folder.object_count.toLocaleString("en-US")} items</span>
                  <span className="w-20 text-right font-semibold text-white">
                    {formatBytes(folder.total_bytes)}
                  </span>
                </div>
              </button>
            ))}

            {objects.map((obj) => (
              <div
                key={obj.object_key}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <File className="h-4 w-4 shrink-0 text-neutral" />
                  <span
                    className="truncate font-mono text-xs text-white"
                    title={obj.object_key}
                  >
                    {obj.name}
                  </span>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2.5 text-[11px]">
                  <span className="rounded-full border border-neutral/25 bg-black/50 px-2 py-0.5 font-mono text-neutral">
                    {obj.storage_class}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${
                      obj.restore_status === "RESTORED"
                        ? "bg-emerald-500/15 text-emerald-300"
                        : obj.restore_status === "IN_PROGRESS"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-neutral/15 text-neutral"
                    }`}
                  >
                    {obj.restore_status === "RESTORED"
                      ? `Ready${obj.restore_expiry ? ` until ${new Date(obj.restore_expiry).toLocaleDateString()}` : ""}`
                      : obj.restore_status === "IN_PROGRESS"
                        ? "Restoring"
                        : "Offline"}
                  </span>
                  <span className="w-20 text-right font-semibold text-white">
                    {formatBytes(obj.size_bytes)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadPage(offset + 100, true)}
            className="rounded-full border border-neutral/25 bg-black/60 px-5 py-2 text-xs font-medium text-white transition hover:border-primary/60 disabled:opacity-50"
          >
            {loading ? "Loading…" : "Load more objects"}
          </button>
        </div>
      )}
    </div>
  );
}
