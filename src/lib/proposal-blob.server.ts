import { get, put, BlobNotFoundError } from "@vercel/blob";
import {
  blobAccessFromEnv,
  blobRequestOptions,
  isBlobAccessMismatch,
  oppositeBlobAccess,
  readEnvValue,
  withBlobAccess,
  type BlobAccessMode,
} from "@/lib/proposal-blob-access";
import {
  legacyProposalLocations,
  parseProposalPointer,
  proposalLocations,
  proposalPointerPath,
  type ProposalLocations,
} from "@/lib/proposal-blob-paths";
import {
  isProposalId,
  newProposalId,
  parseStoredProposal,
  snapshotFromDraft,
  toProposalDraft,
  type RoofPayload,
  type StoredProposal,
} from "@/lib/proposal-snapshot";
import { decideShareWrite } from "@/lib/proposal-share-id";
import type { ProposalDraft } from "@/lib/proposal-model";

export type { BlobAccessMode as BlobAccess };

export type PublicProposalResult =
  { status: "missing" } | { status: "unavailable" } | { status: "ok"; draft: ProposalDraft };

const NOT_CONNECTED =
  "Vercel Blob is not connected to this project. Connect a Blob store, then try Send again.";

export function blobConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(readEnvValue(env, "BLOB_READ_WRITE_TOKEN") || readEnvValue(env, "BLOB_STORE_ID"));
}

export function blobAccess(env: Record<string, string | undefined> = process.env): BlobAccessMode {
  return blobAccessFromEnv(env);
}

export function proposalJsonPath(id: string): string {
  return legacyProposalLocations(id).jsonPath;
}

export function proposalRoofPath(id: string): string {
  return legacyProposalLocations(id).roofPath;
}

export async function saveProposalBlobs(
  draft: ProposalDraft,
  requestedId?: string | null,
): Promise<StoredProposal> {
  if (!blobConfigured(process.env)) throw new Error(NOT_CONNECTED);
  const reuseId = await reusableShareId(draft, requestedId ?? null);
  const id = reuseId ?? newProposalId();
  const { stored, roof } = snapshotFromDraft(draft, id);
  try {
    await withBlobAccess(process.env, (access) => writeProposal(stored, roof, access, reuseId !== null));
  } catch (error) {
    throw blobWriteError(error);
  }
  const { logProposalSend } = await import("@/lib/proposal-sheet.server");
  await logProposalSend({
    customerName: stored.proposal.clientName,
    id: stored.id,
    preparedBy: stored.proposal.preparedBy,
    action: "link-only",
  });
  return stored;
}

/**
 * A caller may ask to reuse a share id. That request is honored only when
 * the stored proposal is the same customer. A different name, email, address,
 * or Solar Nexus id is ignored, a new id is minted, and the other customer's
 * proposal and by-id pointer are not written.
 */
async function reusableShareId(draft: ProposalDraft, requestedId: string | null): Promise<string | null> {
  if (!requestedId || !isProposalId(requestedId)) return null;
  const existing = await readStoredProposal(requestedId);
  if (existing.status !== "ok") return null;
  const decision = decideShareWrite({
    requestedId,
    next: draft,
    existing: existing.draft,
  });
  return decision.action === "reuse" ? requestedId : null;
}

export async function readStoredProposal(id: string): Promise<PublicProposalResult> {
  if (!blobConfigured(process.env)) return { status: "unavailable" };
  try {
    const locations = await resolveLocations(id);
    const result = await readBlob(locations.jsonPath);
    if (!result) return { status: "missing" };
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
  if (!blobConfigured(process.env)) return null;
  try {
    const locations = await resolveLocations(id);
    const result = await readBlob(locations.roofPath);
    if (!result) return null;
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

async function writeProposal(
  stored: StoredProposal,
  roof: RoofPayload | null,
  access: BlobAccessMode,
  allowOverwrite: boolean,
): Promise<void> {
  const locations = proposalLocations(stored.proposal.clientName, stored.id);
  const options = blobRequestOptions(access, process.env);
  if (roof) {
    await put(locations.roofPath, Buffer.from(roof.bytes), {
      ...options,
      contentType: roof.contentType,
      addRandomSuffix: false,
      allowOverwrite,
    });
  }
  await put(locations.jsonPath, JSON.stringify({ ...stored, access }), {
    ...options,
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite,
  });
  await put(proposalPointerPath(stored.id), JSON.stringify(locations), {
    ...options,
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite,
  });
}

async function resolveLocations(id: string): Promise<ProposalLocations> {
  const pointer = await readBlob(proposalPointerPath(id));
  if (pointer?.stream) {
    const text = await new Response(pointer.stream).text();
    const parsed = parseProposalPointer(text, id);
    if (parsed) return parsed;
  }
  return legacyProposalLocations(id);
}

async function readBlob(pathname: string) {
  const first = blobAccessFromEnv(process.env);
  const modes = [first, oppositeBlobAccess(first)] as const;
  let misses = 0;
  let lastMismatch: unknown;
  for (const access of modes) {
    try {
      const result = await get(pathname, {
        ...blobRequestOptions(access, process.env),
        useCache: false,
      });
      if (result && result.statusCode === 200 && result.stream) return result;
      misses += 1;
    } catch (error) {
      if (error instanceof BlobNotFoundError) {
        misses += 1;
        continue;
      }
      if (!isBlobAccessMismatch(error)) throw error;
      lastMismatch = error;
    }
  }
  if (misses > 0 || !lastMismatch) return null;
  throw lastMismatch;
}

function blobWriteError(error: unknown): Error {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";
  console.error("[proposal] blob write failed", name || "Error");
  if (isBlobAccessMismatch(error)) {
    return new Error("Blob rejected both public and private access for this store.");
  }
  if (
    name === "BlobStoreNotFoundError" ||
    /no token|no blob credentials|no read-write token|blob store|not configured|missing token/i.test(
      message,
    )
  ) {
    return new Error(NOT_CONNECTED);
  }
  return new Error("Could not save the proposal to Blob storage.");
}
