export const CUSTOMER_NAME_LIMIT = 60;

export type ProposalLocations = {
  jsonPath: string;
  roofPath: string;
};

export type ProposalPointer = ProposalLocations & { id: string };

/** Letters, numbers, and spaces only. Slashes and control characters are removed. */
export function sanitizeCustomerName(name: string): string {
  const withoutControls = name.replace(/[\u0000-\u001F\u007F]/g, "");
  const withoutSlashes = withoutControls.replace(/[\\/]/g, "");
  const kept = withoutSlashes.replace(/[^\p{L}\p{N} ]+/gu, "");
  return kept.replace(/ +/g, " ").trim().slice(0, CUSTOMER_NAME_LIMIT).trim();
}

/** Folder segment for a new save. An empty name is the id alone, which matches the old layout. */
export function proposalStorageKey(clientName: string, id: string): string {
  const name = sanitizeCustomerName(clientName);
  return name ? `${name}_${id}` : id;
}

export function proposalPointerPath(id: string): string {
  return `proposals/by-id/${id}`;
}

export function proposalLocations(clientName: string, id: string): ProposalPointer {
  const key = proposalStorageKey(clientName, id);
  return {
    id,
    jsonPath: `proposals/${key}/proposal.json`,
    roofPath: `proposals/${key}/roof`,
  };
}

export function legacyProposalLocations(id: string): ProposalLocations {
  return {
    jsonPath: `proposals/${id}/proposal.json`,
    roofPath: `proposals/${id}/roof`,
  };
}

export function parseProposalPointer(text: string, id: string): ProposalLocations | null {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.id !== id) return null;
  if (typeof record.jsonPath !== "string" || typeof record.roofPath !== "string") return null;
  if (!isSafeObjectPath(record.jsonPath, "proposal.json")) return null;
  if (!isSafeObjectPath(record.roofPath, "roof")) return null;
  return { jsonPath: record.jsonPath, roofPath: record.roofPath };
}

function isSafeObjectPath(path: string, fileName: string): boolean {
  if (path.includes("..") || path.includes("\\") || path.includes("\0")) return false;
  const parts = path.split("/");
  if (parts.length !== 3) return false;
  const [root, key, file] = parts;
  if (root !== "proposals" || file !== fileName) return false;
  if (!key || key === "." || key === ".." || key === "by-id") return false;
  return true;
}
