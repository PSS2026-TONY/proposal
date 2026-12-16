import { put, BlobNotFoundError } from "@vercel/blob";
import {
  blobRequestOptions,
  blobAccessFromEnv,
  oppositeBlobAccess,
  withBlobAccess,
} from "@/lib/proposal-blob-access";
import { get } from "@vercel/blob";
import { blobConfigured } from "@/lib/proposal-blob.server";
import { TILE_DEFAULT_PNG_BASE64 } from "@/lib/tile-default-image";

/** Company-wide Lifetime Warranties tile image. One object, overwritten on each upload. */
export const WARRANTY_TILE_PATH = "settings/warranty-tile";
/** Reset marker. Reset writes it after the image upload time, so the default shows without deleting the image. */
export const WARRANTY_TILE_STATE_PATH = "settings/warranty-tile-state.json";
export const WARRANTY_TILE_DEFAULT = "/brand/tile-default.png";
export const WARRANTY_TILE_MAX_BYTES = 10 * 1024 * 1024;

export type WarrantyTileType = "image/jpeg" | "image/png" | "image/webp";

/** Detect the type from the file's own bytes, not from the browser's claim. */
export function sniffImageType(bytes: Uint8Array): WarrantyTileType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return null;
}

async function readPath(pathname: string): Promise<{ bytes: Uint8Array; contentType: string; uploadedAt: number } | null> {
  if (!blobConfigured(process.env)) return null;
  const first = blobAccessFromEnv(process.env);
  for (const access of [first, oppositeBlobAccess(first)]) {
    try {
      const result = await get(pathname, { ...blobRequestOptions(access, process.env), useCache: false });
      if (result && result.statusCode === 200 && result.stream) {
        const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());
        const contentType = result.blob.contentType || "application/octet-stream";
        const uploadedAt = new Date(result.blob.uploadedAt ?? 0).getTime() || 0;
        return { bytes, contentType, uploadedAt };
      }
    } catch (error) {
      if (error instanceof BlobNotFoundError) continue;
      // Try the other access mode, then fall back to the default image.
    }
  }
  return null;
}

async function readTile(): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const tile = await readPath(WARRANTY_TILE_PATH);
  if (!tile || !tile.contentType.startsWith("image/")) return null;
  const state = await readPath(WARRANTY_TILE_STATE_PATH);
  if (state) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(state.bytes)) as { resetAt?: number; uploadedAt?: number };
      // Prefer the upload time this app recorded; the blob's own time may not change on overwrite.
      if (typeof parsed.uploadedAt === "number") {
        if (typeof parsed.resetAt === "number" && parsed.resetAt >= parsed.uploadedAt) return null;
      } else if (typeof parsed.resetAt === "number" && parsed.resetAt >= tile.uploadedAt) return null;
    } catch {
      // Ignore a bad marker.
    }
  }
  return { bytes: tile.bytes, contentType: tile.contentType };
}

export async function warrantyTileResponse(method: string): Promise<Response> {
  const tile = await readTile().catch(() => null);
  if (!tile) {
    return new Response(method === "HEAD" ? null : Buffer.from(TILE_DEFAULT_PNG_BASE64, "base64"), {
      status: 200,
      headers: {
        "content-type": "image/png",
        "cache-control": "no-cache, max-age=0, must-revalidate",
        "x-content-type-options": "nosniff",
        "x-warranty-tile": "default",
      },
    });
  }
  return new Response(method === "HEAD" ? null : Buffer.from(tile.bytes), {
    status: 200,
    headers: {
      "content-type": tile.contentType,
      "cache-control": "no-cache, max-age=0, must-revalidate",
      "x-content-type-options": "nosniff",
      "x-warranty-tile": "uploaded",
    },
  });
}

export async function warrantyTileStatus(): Promise<Response> {
  const tile = await readTile().catch(() => null);
  return Response.json(
    { uploaded: Boolean(tile), configured: blobConfigured(process.env) },
    { headers: { "cache-control": "no-store" } },
  );
}

function json(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** Same gate as the other writes (publish, send): scripted cross-site requests are refused. */
function crossSite(headers: Headers, method: string): boolean {
  const site = headers.get("sec-fetch-site");
  if (!site || site === "same-origin" || site === "none") return false;
  void method;
  return true;
}

export async function warrantyTileUpload(request: Request): Promise<Response> {
  if (crossSite(request.headers, "POST")) return json(403, { error: "Forbidden" });
  if (!blobConfigured(process.env)) return json(503, { error: "Image storage is not connected." });
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > WARRANTY_TILE_MAX_BYTES) return json(413, { error: "The image is over 10 MB. Use a smaller file." });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength === 0) return json(400, { error: "Choose an image file first." });
  if (bytes.byteLength > WARRANTY_TILE_MAX_BYTES) return json(413, { error: "The image is over 10 MB. Use a smaller file." });
  const type = sniffImageType(bytes);
  if (!type) return json(415, { error: "Use a JPG, PNG, or WebP image." });
  try {
    await withBlobAccess(process.env, (access) =>
      put(WARRANTY_TILE_PATH, Buffer.from(bytes), {
        ...blobRequestOptions(access, process.env),
        contentType: type,
        addRandomSuffix: false,
        allowOverwrite: true,
      }),
    );
    await withBlobAccess(process.env, (access) =>
      put(WARRANTY_TILE_STATE_PATH, JSON.stringify({ uploadedAt: Date.now() }), {
        ...blobRequestOptions(access, process.env),
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: true,
      }),
    );
  } catch (error) {
    console.error("[warranty-tile] upload failed", error instanceof Error ? error.name : "Error");
    return json(500, { error: "The image could not be saved. Try again." });
  }
  return json(200, { uploaded: true });
}

export async function warrantyTileReset(request: Request): Promise<Response> {
  if (crossSite(request.headers, "DELETE")) return json(403, { error: "Forbidden" });
  if (!blobConfigured(process.env)) return json(503, { error: "Image storage is not connected." });
  try {
    await withBlobAccess(process.env, (access) =>
      put(WARRANTY_TILE_STATE_PATH, JSON.stringify({ resetAt: Date.now() }), {
        ...blobRequestOptions(access, process.env),
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: true,
      }),
    );
  } catch (error) {
    console.error("[warranty-tile] reset failed", error instanceof Error ? error.name : "Error");
    return json(500, { error: "The image could not be reset. Try again." });
  }
  return json(200, { uploaded: false });
}
