import { isProposalId } from "@/lib/proposal-snapshot";
import { readRoofBytes } from "@/lib/proposal-blob.server";

export async function roofImageResponse(id: string): Promise<Response> {
  if (!isProposalId(id)) return missing();
  const image = await readRoofBytes(id);
  if (!image) return missing();
  return new Response(Buffer.from(image.bytes), {
    status: 200,
    headers: {
      "content-type": image.contentType,
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
    },
  });
}

function missing(): Response {
  return new Response("Not found", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
