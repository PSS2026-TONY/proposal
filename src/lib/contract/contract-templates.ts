import type { ContractState } from "./contract-plan.ts";
import { base64ToBytes } from "./contract-pdf.ts";

/**
 * Working copies of the NJ and PA AcroForm templates, stored as base64 so they ship
 * in a lazily loaded chunk. Built from the originals by scripts/contracts/prepare-templates.py:
 * sample values cleared, Text6 split into Panel Qty and Inverter Qty, the misplaced
 * Start Date renamed Finish Date, and a new Start Date field on the start blank.
 */
export async function loadContractTemplate(state: ContractState): Promise<Uint8Array> {
  const mod =
    state === "NJ"
      ? await import("./templates/nj-contract-template.ts")
      : await import("./templates/pa-contract-template.ts");
  return base64ToBytes(mod.TEMPLATE_BASE64);
}
