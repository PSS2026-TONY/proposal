export type BlobAccessMode = "public" | "private";

/** Read one env value at call time. Bracket access stays runtime if a bundler inlines `process.env.NAME`. */
export function readEnvValue(
  env: Record<string, string | undefined>,
  name: string,
): string | undefined {
  const raw = env[name];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed : undefined;
}

export function blobAccessFromEnv(env: Record<string, string | undefined>): BlobAccessMode {
  const value = readEnvValue(env, "PROPOSAL_BLOB_ACCESS")?.toLowerCase();
  if (value === "public") return "public";
  if (!value || value === "private") return "private";
  throw new Error("PROPOSAL_BLOB_ACCESS must be public or private.");
}

export function oppositeBlobAccess(access: BlobAccessMode): BlobAccessMode {
  return access === "public" ? "private" : "public";
}

/**
 * The SDK reports a store/header mismatch as
 * "Cannot use public access on a private store..." (or the reverse), and
 * rejects any other access string with `access must be "private" or "public"`.
 * A plain "Access denied" token error is not a mode mismatch.
 */
export function isBlobAccessMismatch(error: unknown): boolean {
  const message = error instanceof Error ? error.message : "";
  return (
    /cannot use (public|private) access/i.test(message) ||
    /configured with (public|private) access/i.test(message) ||
    /access must be ["']private["'] or ["']public["']/i.test(message) ||
    /failed to fetch blob: (401|403)\b/i.test(message)
  );
}

/** Pass the read-write token explicitly so the SDK does not prefer OIDC + BLOB_STORE_ID. */
export function blobRequestOptions(
  access: BlobAccessMode,
  env: Record<string, string | undefined>,
): { access: BlobAccessMode; token?: string } {
  const token = readEnvValue(env, "BLOB_READ_WRITE_TOKEN");
  return token ? { access, token } : { access };
}

export async function withBlobAccess<T>(
  env: Record<string, string | undefined>,
  run: (access: BlobAccessMode) => Promise<T>,
): Promise<T> {
  const first = blobAccessFromEnv(env);
  try {
    return await run(first);
  } catch (error) {
    if (!isBlobAccessMismatch(error)) throw error;
    return await run(oppositeBlobAccess(first));
  }
}
