import { get, put, BlobNotFoundError } from "@vercel/blob";
import {
  isSafeProposalStem,
  legacyProposalJsonPath,
  legacyProposalRoofPath,
  proposalIndexPath,
  proposalJsonPath,
  proposalRoofPath,
  proposalStem,
} from "@/lib/proposal-blob-path";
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

export async function saveProposalBlobs(draft: ProposalDraft): Promise<StoredProposal> {
  if (!blobConfigured()) throw new Error(NOT_CONNECTED);
  const id = newProposalId();
  const stem = proposalStem(draft.clientName, id);
  const { stored, roof } = snapshotFromDraft(draft, id);
  const access = blobAccess();
  try {
    if (roof) {
      await put(proposalRoofPath(stem), Buffer.from(roof.bytes), {
        access,
        contentType: roof.contentType,
        addRandomSuffix: false,
        allowOverwrite: false,
      });
    }
    await put(proposalJsonPath(stem), JSON.stringify(stored), {
      access,
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: false,
    });
    await put(proposalIndexPath(id), stem, {
      access,
      contentType: "text/plain",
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
    const stem = await readStem(id);
    const path = stem ? proposalJsonPath(stem) : legacyProposalJsonPath(id);
    const result = await get(path, { access: blobAccess(), useCache: false });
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
    const stem = await readStem(id);
    const path = stem ? proposalRoofPath(stem) : legacyProposalRoofPath(id);
    const result = await get(path, { access: blobAccess(), useCache: false });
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

async function readStem(id: string): Promise<string | null> {
  try {
    const result = await get(proposalIndexPath(id), { access: blobAccess(), useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const stem = (await new Response(result.stream).text()).trim();
    return isSafeProposalStem(stem, id) ? stem : null;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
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
