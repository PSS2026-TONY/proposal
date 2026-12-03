import { get, put, BlobNotFoundError } from "@vercel/blob";
import {
  newProposalId,
  parseStoredProposal,
  snapshotFromDraft,
  toProposalDraft,
  type StoredProposal,
} from "@/lib/proposal-snapshot";
import type { ProposalDraft } from "@/lib/proposal-model";

export type BlobAccess = "public" | "private";

export type PublicProposalResult =
  { status: "missing" } | { status: "unavailable" } | { status: "ok"; draft: ProposalDraft };

const NOT_CONNECTED =
  "Vercel Blob is not connected to this project. Connect a Blob store, then try Send again.";

export function blobConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.BLOB_READ_WRITE_TOKEN?.trim() || env.BLOB_STORE_ID?.trim());
}

export function blobAccess(env: Record<string, string | undefined> = process.env): BlobAccess {
  const value = env.PROPOSAL_BLOB_ACCESS?.trim().toLowerCase();
  if (!value || value === "private") return "private";
  if (value === "public") return "public";
  throw new Error("PROPOSAL_BLOB_ACCESS must be public or private.");
}

export function proposalJsonPath(id: string): string {
  return `proposals/${id}/proposal.json`;
}

export function proposalRoofPath(id: string): string {
  return `proposals/${id}/roof`;
}

export async function saveProposalBlobs(draft: ProposalDraft): Promise<StoredProposal> {
  if (!blobConfigured()) throw new Error(NOT_CONNECTED);
  const id = newProposalId();
  const { stored, roof } = snapshotFromDraft(draft, id);
  const access = blobAccess();
  try {
    if (roof) {
      await put(proposalRoofPath(id), Buffer.from(roof.bytes), {
        access,
        contentType: roof.contentType,
        addRandomSuffix: false,
        allowOverwrite: false,
      });
    }
    await put(proposalJsonPath(id), JSON.stringify(stored), {
      access,
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: false,
    });
  } catch (error) {
    throw blobWriteError(error);
  }
  return stored;
}

export async function readStoredProposal(id: string): Promise<PublicProposalResult> {
  if (!blobConfigured()) return { status: "unavailable" };
  try {
    const result = await get(proposalJsonPath(id), { access: blobAccess(), useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return { status: "missing" };
    const text = await new Response(result.stream).text();
    const stored = parseStoredProposal(text);
    if (!stored || stored.id !== id) return { status: "missing" };
    return { status: "ok", draft: toProposalDraft(stored) };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { status: "missing" };
    console.error("[proposal] blob read failed", error instanceof Error ? error.name : "Error");
    return { status: "unavailable" };
  }
}

export async function readRoofBytes(
  id: string,
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!blobConfigured()) return null;
  try {
    const result = await get(proposalRoofPath(id), { access: blobAccess(), useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());
    const contentType = result.blob.contentType || "application/octet-stream";
    if (!contentType.startsWith("image/")) return null;
    return { bytes, contentType };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    console.error("[proposal] roof read failed", error instanceof Error ? error.name : "Error");
    return null;
  }
}

function blobWriteError(error: unknown): Error {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";
  console.error("[proposal] blob write failed", name || "Error");
  if (
    name === "BlobStoreNotFoundError" ||
    /no token|blob store|not configured|missing token/i.test(message)
  ) {
    return new Error(NOT_CONNECTED);
  }
  if (/private|public/i.test(message) && /access/i.test(message)) {
    return new Error(
      "The Blob store access mode does not match PROPOSAL_BLOB_ACCESS. Set it to public or private to match the store.",
    );
  }
  return new Error("Could not save the proposal to Blob storage.");
}
