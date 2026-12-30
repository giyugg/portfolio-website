import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

let r2ClientInstance: S3Client | null = null;

function getEnv(name: string): string | undefined {
  return (import.meta.env as Record<string, string | undefined>)[name] ?? process.env[name];
}

export function isR2Configured(): boolean {
  return Boolean(
    getEnv("R2_ACCOUNT_ID") &&
      getEnv("R2_ACCESS_KEY_ID") &&
      getEnv("R2_SECRET_ACCESS_KEY") &&
      getEnv("R2_BUCKET_NAME"),
  );
}

export function getR2Client(): S3Client {
  if (r2ClientInstance) return r2ClientInstance;

  const accountId = getEnv("R2_ACCOUNT_ID");
  const accessKeyId = getEnv("R2_ACCESS_KEY_ID");
  const secretAccessKey = getEnv("R2_SECRET_ACCESS_KEY");

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Missing Cloudflare R2 credentials (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY).",
    );
  }

  r2ClientInstance = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return r2ClientInstance;
}

export function getR2BucketName(): string {
  const bucket = getEnv("R2_BUCKET_NAME");
  if (!bucket) {
    throw new Error("Missing R2_BUCKET_NAME environment variable.");
  }
  return bucket;
}

export function getPublicMediaUrl(key: string): string {
  if (!key) return "";
  if (key.startsWith("http://") || key.startsWith("https://") || key.startsWith("/")) {
    return key;
  }
  const baseUrl = (getEnv("PUBLIC_R2_BASE_URL") || "").replace(/\/+$/, "");
  if (!baseUrl) return `/${key.replace(/^\/+/, "")}`;
  return `${baseUrl}/${key.replace(/^\/+/, "")}`;
}

const WEB_IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif|gif)$/i;

export async function listR2Images(
  prefix: string,
  baseUrl?: string,
): Promise<string[]> {
  if (!isR2Configured()) return [];

  const client = getR2Client();
  const bucket = getR2BucketName();
  const normalizedPrefix = prefix.replace(/^\/+/, "");
  const normalizedBaseUrl = baseUrl?.replace(/\/+$/, "");
  const urls: string[] = [];

  let continuationToken: string | undefined;

  do {
    const response = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: normalizedPrefix,
        ContinuationToken: continuationToken,
      }),
    );

    for (const item of response.Contents ?? []) {
      const key = item.Key;
      if (!key || key.endsWith("/")) continue;
      if (!WEB_IMAGE_EXT_RE.test(key)) continue;

      const encodedKey = key
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/");
      urls.push(
        normalizedBaseUrl
          ? `${normalizedBaseUrl}/${encodedKey}`
          : getPublicMediaUrl(encodedKey),
      );
    }

    continuationToken = response.IsTruncated
      ? response.NextContinuationToken
      : undefined;
  } while (continuationToken);

  return urls;
}
