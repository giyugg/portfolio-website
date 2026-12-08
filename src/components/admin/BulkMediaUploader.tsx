import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, UploadCloud } from "lucide-react";
import { processMediaFile } from "@lib/media-processor";

interface BulkMediaUploaderProps {
  postId: string;
  onBatchSaved: () => void;
}

interface UploadTask {
  clientId: string;
  file: File;
  status: "queued" | "processing" | "uploading" | "done" | "error";
  error?: string;
}

interface PresignedEntry {
  clientId: string;
  mediaId: string;
  r2Key: string;
  thumbR2Key: string;
  uploadUrl: string;
  thumbUploadUrl: string;
}

interface SavedMediaPayload {
  id: string;
  type: "image" | "video";
  r2_key: string;
  thumb_r2_key: string;
  width: number;
  height: number;
  size_bytes: number;
}

const CONCURRENCY = 5;
const DB_FLUSH_SIZE = 10;

export default function BulkMediaUploader({ postId, onBatchSaved }: BulkMediaUploaderProps) {
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const doneCount = tasks.filter((t) => t.status === "done").length;
  const errorCount = tasks.filter((t) => t.status === "error").length;
  const totalCount = tasks.length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const updateTask = (clientId: string, patch: Partial<UploadTask>) => {
    setTasks((prev) => prev.map((t) => (t.clientId === clientId ? { ...t, ...patch } : t)));
  };

  const flushDbBuffer = async (buffer: SavedMediaPayload[]) => {
    if (buffer.length === 0) return;
    const batch = buffer.splice(0, buffer.length);
    const res = await fetch(`/api/admin/posts/${encodeURIComponent(postId)}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: batch }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Failed to save uploaded media to database");
    }
    onBatchSaved();
  };

  const runQueue = async (queue: UploadTask[]) => {
    if (queue.length === 0) return;
    setIsRunning(true);
    setGlobalError(null);

    let cursor = 0;
    const dbBuffer: SavedMediaPayload[] = [];
    let flushPromise: Promise<void> = Promise.resolve();

    const enqueueDbRecord = (record: SavedMediaPayload) => {
      dbBuffer.push(record);
      if (dbBuffer.length >= DB_FLUSH_SIZE) {
        flushPromise = flushPromise.then(() => flushDbBuffer(dbBuffer));
      }
    };

    const worker = async () => {
      while (true) {
        const index = cursor++;
        if (index >= queue.length) break;
        const task = queue[index];

        try {
          updateTask(task.clientId, { status: "processing", error: undefined });
          const processed = await processMediaFile(task.file);

          updateTask(task.clientId, { status: "uploading" });
          const presignRes = await fetch("/api/admin/uploads/presign", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              postId,
              files: [
                {
                  clientId: task.clientId,
                  type: processed.type,
                  displayContentType: processed.displayContentType,
                  thumbContentType: processed.thumbContentType,
                },
              ],
            }),
          });

          const presignData = await presignRes.json();
          if (!presignRes.ok) {
            throw new Error(presignData.error || "Presign failed");
          }

          const entry = (presignData.uploads as PresignedEntry[])[0];
          if (!entry) throw new Error("Missing presigned URL response");

          // Upload both display asset and thumbnail directly to Cloudflare R2
          const [displayPut, thumbPut] = await Promise.all([
            fetch(entry.uploadUrl, {
              method: "PUT",
              headers: { "Content-Type": processed.displayContentType },
              body: processed.displayBlob,
            }),
            fetch(entry.thumbUploadUrl, {
              method: "PUT",
              headers: { "Content-Type": processed.thumbContentType },
              body: processed.thumbBlob,
            }),
          ]);

          if (!displayPut.ok) {
            throw new Error(`R2 upload failed (${displayPut.status}) — check bucket CORS`);
          }
          if (!thumbPut.ok) {
            throw new Error(`R2 thumbnail upload failed (${thumbPut.status})`);
          }

          enqueueDbRecord({
            id: entry.mediaId,
            type: processed.type,
            r2_key: entry.r2Key,
            thumb_r2_key: entry.thumbR2Key,
            width: processed.width,
            height: processed.height,
            size_bytes: processed.sizeBytes,
          });

          updateTask(task.clientId, { status: "done" });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Upload failed";
          updateTask(task.clientId, { status: "error", error: message });
          if (message.includes("not configured")) {
            setGlobalError(message);
          }
        }
      }
    };

    try {
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()),
      );
      await flushPromise;
      await flushDbBuffer(dbBuffer);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Failed to save batch");
    } finally {
      setIsRunning(false);
    }
  };

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || isRunning) return;
    const validFiles = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/"),
    );
    if (validFiles.length === 0) return;

    const newTasks: UploadTask[] = validFiles.map((file) => ({
      clientId: crypto.randomUUID(),
      file,
      status: "queued",
    }));

    setTasks(newTasks);
    void runQueue(newTasks);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleRetryFailed = () => {
    if (isRunning) return;
    const failed = tasks.filter((t) => t.status === "error");
    if (failed.length === 0) return;
    setTasks((prev) =>
      prev.map((t) => (t.status === "error" ? { ...t, status: "queued", error: undefined } : t)),
    );
    void runQueue(failed);
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFilesSelected(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
          dragOver
            ? "border-primary bg-primary/10"
            : "border-neutral/30 bg-black/40 hover:border-neutral/50"
        }`}
      >
        <UploadCloud className="mb-3 h-9 w-9 text-blue-400" />
        <p className="text-sm font-semibold text-white">
          Drop up to 500+ photos &amp; videos here
        </p>
        <p className="mt-1 max-w-md text-xs text-neutral">
          Images are automatically converted to crisp 2048px WebP + 480px thumbnails in your
          browser and uploaded directly to Cloudflare R2 in parallel batches.
        </p>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          disabled={isRunning}
          onChange={(e) => handleFilesSelected(e.target.files)}
          className="hidden"
          id="bulk-media-input"
        />
        <label
          htmlFor="bulk-media-input"
          className={`mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-white transition hover:bg-blue-500 ${
            isRunning ? "pointer-events-none opacity-50" : ""
          }`}
        >
          {isRunning ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Uploading...</span>
            </>
          ) : (
            <span>Select Photos &amp; Videos</span>
          )}
        </label>
      </div>

      {globalError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{globalError}</span>
        </div>
      )}

      {totalCount > 0 && (
        <div className="rounded-xl border border-neutral/20 bg-slate-900/60 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-white">
              {isRunning
                ? `Uploading ${doneCount} / ${totalCount} (${progressPct}%)`
                : errorCount > 0
                  ? `Finished with ${errorCount} failed (${doneCount} / ${totalCount} uploaded)`
                  : `All ${doneCount} files uploaded & saved!`}
            </span>

            <div className="flex items-center gap-2">
              {errorCount > 0 && !isRunning && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 font-medium text-amber-300 transition hover:bg-amber-500/30"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Retry {errorCount} failed</span>
                </button>
              )}
              {!isRunning && (
                <button
                  type="button"
                  onClick={() => setTasks([])}
                  className="text-neutral hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-black/70">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {errorCount > 0 && (
            <ul className="mt-3 max-h-32 space-y-1 overflow-y-auto text-xs text-red-300">
              {tasks
                .filter((t) => t.status === "error")
                .slice(0, 10)
                .map((t) => (
                  <li key={t.clientId} className="truncate">
                    {t.file.name}: {t.error}
                  </li>
                ))}
            </ul>
          )}

          {!isRunning && errorCount === 0 && doneCount > 0 && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Saved to Turso &amp; Cloudflare R2.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
