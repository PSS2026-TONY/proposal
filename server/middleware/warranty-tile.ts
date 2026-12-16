import {
  warrantyTileReset,
  warrantyTileResponse,
  warrantyTileStatus,
  warrantyTileUpload,
} from "../../src/lib/warranty-tile.server.ts";

interface TileEvent {
  url: URL;
  req: Request & { method?: string };
}

/** /brand/warranty-tile serves the uploaded tile or redirects to the default. /brand/warranty-tile/manage handles status, upload, reset. */
export default async function warrantyTileMiddleware(
  event: TileEvent,
  next: () => unknown | Promise<unknown>,
): Promise<unknown> {
  const path = event.url.pathname;
  if (path !== "/brand/warranty-tile" && path !== "/brand/warranty-tile/manage") return next();
  const method = (event.req.method ?? "GET").toUpperCase();
  if (path === "/brand/warranty-tile") {
    if (method !== "GET" && method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    return warrantyTileResponse(method);
  }
  if (method === "GET") return warrantyTileStatus();
  if (method === "POST") return warrantyTileUpload(event.req);
  if (method === "DELETE") return warrantyTileReset(event.req);
  return new Response("Method not allowed", { status: 405 });
}
