import { isProposalId } from "./proposal-snapshot.ts";

export type ShareCustomer = {
  clientName: string;
  clientEmail: string;
  address: string;
  solarNexusId?: string;
};

/** Same person only when name, email, and address are all present and match. */
export function proposalShareIdentity(input: ShareCustomer): string | null {
  const name = normalizeSharePart(input.clientName);
  const email = normalizeSharePart(input.clientEmail);
  const address = normalizeSharePart(input.address);
  if (!name || !email || !address || !email.includes("@")) return null;
  const nexus = normalizeSharePart(input.solarNexusId ?? "");
  return `${email}\n${address}\n${name}\n${nexus}`;
}

export function normalizeSharePart(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** True when a write must not touch the stored proposal. Empty names are not a match. */
export function storedCustomerBlocksWrite(storedName: string, nextName: string): boolean {
  const stored = normalizeSharePart(storedName);
  const next = normalizeSharePart(nextName);
  if (!stored || !next) return true;
  return stored !== next;
}

/**
 * Reuse a share id only when the stored proposal is the same customer.
 * Anything uncertain, including a different name, mints a new id instead.
 */
export function decideShareWrite(input: {
  requestedId: string | null;
  next: ShareCustomer;
  existing: ShareCustomer | null;
}): { action: "reuse" } | { action: "mint" } {
  if (!input.requestedId || !isProposalId(input.requestedId) || !input.existing) {
    return { action: "mint" };
  }
  if (storedCustomerBlocksWrite(input.existing.clientName, input.next.clientName)) {
    return { action: "mint" };
  }
  const nextIdentity = proposalShareIdentity(input.next);
  const existingIdentity = proposalShareIdentity(input.existing);
  if (!nextIdentity || nextIdentity !== existingIdentity) return { action: "mint" };
  return { action: "reuse" };
}

export function requestedShareId(input: unknown): string | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = (input as Record<string, unknown>).shareId;
  return typeof value === "string" && isProposalId(value) ? value : null;
}

/** Send email may use a saved link only when it is still that customer's proposal. */
export function emailMatchesStoredProposal(
  stored: { clientName: string; clientEmail: string },
  input: { customerName: string; customerEmail: string },
): boolean {
  if (storedCustomerBlocksWrite(stored.clientName, input.customerName)) return false;
  const storedEmail = normalizeSharePart(stored.clientEmail);
  const inputEmail = normalizeSharePart(input.customerEmail);
  if (storedEmail && storedEmail !== inputEmail) return false;
  return true;
}
