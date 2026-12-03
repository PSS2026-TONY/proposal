import { isProposalId } from "./proposal-snapshot.ts";

/** Dashboard name: "James Davis" + "_" + the proposal id. */
export function blobCustomerLabel(name: string): string {
  const cleaned = name
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/[\\/]+/g, " ")
    .replace(/\.\./g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || "Customer";
}

export function proposalStem(customerName: string, id: string): string {
  return `${blobCustomerLabel(customerName)}_${id}`;
}

export function proposalJsonPath(stem: string): string {
  return `${stem}.json`;
}

export function proposalRoofPath(stem: string): string {
  return `${stem}.roof`;
}

export function proposalIndexPath(id: string): string {
  return `proposal-index/${id}`;
}

export function legacyProposalJsonPath(id: string): string {
  return `proposals/${id}/proposal.json`;
}

export function legacyProposalRoofPath(id: string): string {
  return `proposals/${id}/roof`;
}

export function isSafeProposalStem(stem: string, id: string): boolean {
  if (!isProposalId(id) || stem.length > 140) return false;
  if (/[\\/\u0000]/.test(stem) || stem.includes("..")) return false;
  return stem.endsWith(`_${id}`);
}
