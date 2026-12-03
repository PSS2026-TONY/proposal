import { roofImageResponse } from "../../src/lib/proposal-roof.server.ts";

interface RoofEvent {
  url: URL;
  req: { method?: string };
}

const ROOF_PATH = /^\/p\/([A-Za-z0-9_-]{22,43})\/roof$/;

export default async function proposalRoofMiddleware(
  event: RoofEvent,
  next: () => unknown | Promise<unknown>,
): Promise<unknown> {
  const method = (event.req.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return next();
  const match = ROOF_PATH.exec(event.url.pathname);
  if (!match?.[1]) return next();
  return roofImageResponse(match[1]);
}
