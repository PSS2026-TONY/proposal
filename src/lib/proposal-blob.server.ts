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
  newProposalId,
  parseStoredProposal,
  snapshotFromDraft,
  toProposalDraft,
  type RoofPayload,
  type StoredProposal,
} from "@/lib/proposal-snapshot";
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
  return `proposals/${id}/proposal.json`;
}

export function proposalRoofPath(id: string): string {
  return `proposals/${id}/roof`;
}

export async function saveProposalBlobs(draft: ProposalDraft): Promise<StoredProposal> {
  if (!blobConfigured(process.env)) throw new Error(NOT_CONNECTED);
  const id = newProposalId();
  const { stored, roof } = snapshotFromDraft(draft, id);
  try {
    await withBlobAccess(process.env, (access) => writeProposal(stored, roof, access));
  } catch (error) {
    throw blobWriteError(error);
  }
  return stored;
}

export async function readStoredProposal(id: string): Promise<PublicProposalResult> {
  if (!blobConfigured(process.env)) return { status: "unavailable" };
  try {
    const result = await readBlob(proposalJsonPath(id));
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
    const result = await readBlob(proposalRoofPath(id));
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
): Promise<void> {
  const options = blobRequestOptions(access, process.env);
  if (roof) {
    await put(proposalRoofPath(stored.id), Buffer.from(roof.bytes), {
      ...options,
      contentType: roof.contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
    });
  }
  await put(proposalJsonPath(stored.id), JSON.stringify({ ...stored, access }), {
    ...options,
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: false,
  });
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
