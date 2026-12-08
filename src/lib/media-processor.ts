export interface ProcessedImageResult {
  type: "image";
  displayBlob: Blob;
  thumbBlob: Blob;
  displayContentType: string;
  thumbContentType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface ProcessedVideoResult {
  type: "video";
  displayBlob: Blob;
  thumbBlob: Blob;
  displayContentType: string;
  thumbContentType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export type ProcessedMediaResult = ProcessedImageResult | ProcessedVideoResult;

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas failed to encode blob"));
      },
      mimeType,
      quality,
    );
  });
}

function drawResized(
  source: ImageBitmap | HTMLVideoElement,
  srcW: number,
  srcH: number,
  maxWidth: number,
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const scale = srcW > maxWidth ? maxWidth / srcW : 1;
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas context");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);

  return { canvas, width, height };
}

export async function processImageFile(file: File): Promise<ProcessedImageResult> {
  const bitmap = await createImageBitmap(file);
  try {
    const { canvas: displayCanvas, width, height } = drawResized(
      bitmap,
      bitmap.width,
      bitmap.height,
      2048,
    );
    const { canvas: thumbCanvas } = drawResized(bitmap, bitmap.width, bitmap.height, 480);

    const [displayBlob, thumbBlob] = await Promise.all([
      canvasToBlob(displayCanvas, "image/webp", 0.85),
      canvasToBlob(thumbCanvas, "image/webp", 0.78),
    ]);

    return {
      type: "image",
      displayBlob,
      thumbBlob,
      displayContentType: "image/webp",
      thumbContentType: "image/webp",
      width,
      height,
      sizeBytes: displayBlob.size,
    };
  } finally {
    bitmap.close();
  }
}

export async function extractVideoPoster(file: File): Promise<ProcessedVideoResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("Video metadata timeout")), 15000);
      video.onloadeddata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error("Failed to load video metadata"));
      };
    });

    const targetTime = video.duration && Number.isFinite(video.duration) ? Math.min(0.5, video.duration / 4) : 0;
    if (targetTime > 0) {
      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(() => resolve(), 3000);
        video.onseeked = () => {
          window.clearTimeout(timeout);
          resolve();
        };
        video.currentTime = targetTime;
      });
    }

    const srcW = video.videoWidth || 1280;
    const srcH = video.videoHeight || 720;
    const { canvas: thumbCanvas } = drawResized(video, srcW, srcH, 480);
    const thumbBlob = await canvasToBlob(thumbCanvas, "image/webp", 0.78);

    return {
      type: "video",
      displayBlob: file,
      thumbBlob,
      displayContentType: file.type || "video/mp4",
      thumbContentType: "image/webp",
      width: srcW,
      height: srcH,
      sizeBytes: file.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processMediaFile(file: File): Promise<ProcessedMediaResult> {
  if (file.type.startsWith("video/")) {
    return extractVideoPoster(file);
  }
  return processImageFile(file);
}
