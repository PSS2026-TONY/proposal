import {
  ADDERS,
  BATTERY_BRANDS,
  BATTERY_EACH_PRICE,
  emptyAdders,
  emptyBatteryOffers,
  type AdderPrices,
  type BatteryOffers,
  type FinanceOffers,
  type PriceMode,
  type Product,
  type ProposalDraft,
} from "./proposal-model.ts";

/** 128 bits, encoded as unpadded base64url (22 characters). */
export const PROPOSAL_ID_BYTES = 16;
export const PROPOSAL_ID_PATTERN = /^[A-Za-z0-9_-]{22,43}$/;

const MAX_DATA_URL_CHARS = 3_500_000;
const MAX_IMAGE_BYTES = 4_000_000;
const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=\r\n]+)$/i;

const PRODUCTS: readonly Product[] = ["propel", "ownership", "cash"];
const PRICE_MODES: readonly PriceMode[] = ["total", "perWatt"];

export type RoofContentType = "image/jpeg" | "image/png" | "image/webp";

export type RoofPayload = {
  bytes: Uint8Array;
  contentType: RoofContentType;
};

/** Customer proposal. Lookup lists, catalog ids, and the raw image are not included. */
export type CustomerProposal = Omit<
  ProposalDraft,
  "id" | "utilityId" | "utilityOptions" | "imageDataUrl"
>;

export type StoredProposal = {
  schemaVersion: 1;
  id: string;
  savedAt: string;
  proposal: CustomerProposal;
  roofImage: { contentType: RoofContentType } | null;
  /** Access mode that accepted the write. Absent on snapshots saved before this field. */
  access?: "public" | "private";
};

export function isProposalId(value: string): boolean {
  return PROPOSAL_ID_PATTERN.test(value);
}

export function newProposalId(
  random: (bytes: Uint8Array) => void = (bytes) => crypto.getRandomValues(bytes),
): string {
  const bytes = new Uint8Array(PROPOSAL_ID_BYTES);
  random(bytes);
  return base64UrlEncode(bytes);
}

export function parseProposalDraft(input: unknown): ProposalDraft {
  const record = asRecord(input);
  if (!record) throw new Error("Could not read this proposal.");
  const product = str(record.product, 32);
  if (!isProduct(product)) throw new Error("Choose a product before sending.");
  const priceMode = str(record.priceMode, 16);
  const imageDataUrl = parseImageField(record.imageDataUrl);
  return {
    id: "draft",
    clientName: str(record.clientName, 160),
    clientPhone: str(record.clientPhone, 40),
    clientEmail: str(record.clientEmail, 320),
    address: str(record.address, 300),
    zip: str(record.zip, 16),
    state: str(record.state, 32),
    projectDescription: str(record.projectDescription, 500),
    solarNexusId: str(record.solarNexusId, 40),
    utilityId: "",
    utilityName: str(record.utilityName, 160),
    utilityRate: optionalRate(record.utilityRate),
    utilityOptions: [],
    annualUsageKwh: finite(record.annualUsageKwh, 0, 10_000_000, 0),
    preparedBy: str(record.preparedBy, 160),
    preparedPhone: str(record.preparedPhone, 40),
    preparedEmail: str(record.preparedEmail, 320),
    date: str(record.date, 40),
    product,
    moduleCount: finite(record.moduleCount, 0, 100_000, 0),
    moduleModel: str(record.moduleModel, 200),
    inverterCount: finite(record.inverterCount, 0, 100_000, 0),
    inverterModel: str(record.inverterModel, 200),
    batteryCount: finite(record.batteryCount, 0, 100_000, 0),
    batteryModel: str(record.batteryModel, 200),
    batteryPrice: finite(record.batteryPrice, 0, 100_000_000, 0),
    evChargerCount: finite(record.evChargerCount, 0, 100_000, 0),
    evChargerModel: str(record.evChargerModel, 200),
    generatorSmartModule: record.generatorSmartModule === true,
    generatorSmartModulePrice: finite(record.generatorSmartModulePrice, 0, 100_000_000, 0),
    teslaExpansionPack: record.teslaExpansionPack === true,
    teslaExpansionPackPrice: finite(record.teslaExpansionPackPrice, 0, 100_000_000, 9000),
    systemKw: finite(record.systemKw, 0, 100_000, 0),
    yearOneKwh: finite(record.yearOneKwh, 0, 100_000_000, 0),
    monthlyBill: finite(record.monthlyBill, 0, 100_000_000, 0),
    remainingBill: finite(record.remainingBill, 0, 100_000_000, 0),
    monthlyRec: finite(record.monthlyRec, 0, 100_000_000, 0),
    offers: parseOffers(record.offers),
    cashLoanPricePerWatt: optionalFinite(record.cashLoanPricePerWatt, 0, 100_000),
    esaPricePerWatt: optionalFinite(record.esaPricePerWatt, 0, 100_000),
    priceMode: isPriceMode(priceMode) ? priceMode : "total",
    pvPrice: finite(record.pvPrice, 0, 100_000_000, 0),
    pricePerWatt: finite(record.pricePerWatt, 0, 100_000, 0),
    adders: parseAdders(record.adders),
    price: finite(record.price, 0, 100_000_000, 0),
    apr: finite(record.apr, 0, 100, 0),
    termYears: finite(record.termYears, 0, 100, 0),
    paymentOverride: str(record.paymentOverride, 40),
    imageDataUrl,
    imageSource:
      record.imageSource === "google" || record.imageSource === "none" || record.imageSource === "aurora"
        ? record.imageSource
        : imageDataUrl
          ? "aurora"
          : "",
    includeSolar: record.includeSolar !== false,
    includeRoof: record.includeRoof === true,
    includeBattery: record.includeBattery === true,
    wholeRoofSqFt: finite(record.wholeRoofSqFt, 0, 10_000_000, 0),
    slopedAreaSqFt: finite(record.slopedAreaSqFt, 0, 10_000_000, 0),
    flatSqFt: finite(record.flatSqFt, 0, 10_000_000, 0),
    segmentCount: finite(record.segmentCount, 0, 10_000, 0),
    roofPricePerSq: finite(record.roofPricePerSq, 0, 100_000, 777),
    roofWastePercent: finite(record.roofWastePercent, 0, 100, 15),
    flatRoofAdderPerSq: finite(record.flatRoofAdderPerSq, 0, 100_000, 1000),
    includeRoofDumpster: record.includeRoofDumpster !== false,
    roofDumpsterPrice: finite(record.roofDumpsterPrice, 0, 100_000_000, 600),
    batteryOffers: parseBatteryOffers(record.batteryOffers),
  };
}

export function snapshotFromDraft(
  draft: ProposalDraft,
  id: string,
  savedAt = new Date().toISOString(),
): { stored: StoredProposal; roof: RoofPayload | null } {
  const roof = decodeRoofImage(draft.imageDataUrl);
  const proposal: CustomerProposal = {
    clientName: draft.clientName,
    clientPhone: draft.clientPhone,
    clientEmail: draft.clientEmail,
    address: draft.address,
    zip: draft.zip,
    state: draft.state,
    projectDescription: draft.projectDescription,
    solarNexusId: draft.solarNexusId,
    utilityName: draft.utilityName,
    utilityRate: draft.utilityRate,
    annualUsageKwh: draft.annualUsageKwh,
    preparedBy: draft.preparedBy,
    preparedPhone: draft.preparedPhone,
    preparedEmail: draft.preparedEmail,
    date: draft.date,
    product: draft.product,
    moduleCount: draft.moduleCount,
    moduleModel: draft.moduleModel,
    inverterCount: draft.inverterCount,
    inverterModel: draft.inverterModel,
    batteryCount: draft.batteryCount,
    batteryModel: draft.batteryModel,
    batteryPrice: draft.batteryPrice,
    evChargerCount: draft.evChargerCount,
    evChargerModel: draft.evChargerModel,
    generatorSmartModule: draft.generatorSmartModule,
    generatorSmartModulePrice: draft.generatorSmartModulePrice,
    teslaExpansionPack: draft.teslaExpansionPack === true,
    teslaExpansionPackPrice: draft.teslaExpansionPackPrice ?? 9000,
    systemKw: draft.systemKw,
    yearOneKwh: draft.yearOneKwh,
    monthlyBill: draft.monthlyBill,
    remainingBill: draft.remainingBill,
    monthlyRec: draft.monthlyRec,
    offers: draft.offers,
    cashLoanPricePerWatt: draft.cashLoanPricePerWatt,
    esaPricePerWatt: draft.esaPricePerWatt,
    priceMode: draft.priceMode,
    pvPrice: draft.pvPrice,
    pricePerWatt: draft.pricePerWatt,
    adders: draft.adders,
    price: draft.price,
    apr: draft.apr,
    termYears: draft.termYears,
    paymentOverride: draft.paymentOverride,
    imageSource: draft.imageSource === "google" || draft.imageSource === "none" ? draft.imageSource : draft.imageDataUrl ? "aurora" : "",
    includeSolar: draft.includeSolar !== false,
    includeRoof: draft.includeRoof === true,
    includeBattery: draft.includeBattery === true,
    wholeRoofSqFt: draft.wholeRoofSqFt,
    slopedAreaSqFt: draft.slopedAreaSqFt,
    flatSqFt: draft.flatSqFt,
    segmentCount: draft.segmentCount,
    roofPricePerSq: draft.roofPricePerSq,
    roofWastePercent: draft.roofWastePercent,
    flatRoofAdderPerSq: draft.flatRoofAdderPerSq,
    includeRoofDumpster: draft.includeRoofDumpster !== false,
    roofDumpsterPrice: draft.roofDumpsterPrice,
    batteryOffers: draft.batteryOffers ?? emptyBatteryOffers(),
  };
  return {
    roof,
    stored: {
      schemaVersion: 1,
      id,
      savedAt,
      proposal,
      roofImage: roof ? { contentType: roof.contentType } : null,
    },
  };
}

export function parseStoredProposal(text: string): StoredProposal | null {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  const record = asRecord(value);
  if (!record || record.schemaVersion !== 1) return null;
  const id = typeof record.id === "string" ? record.id : "";
  if (!isProposalId(id)) return null;
  const savedAt = typeof record.savedAt === "string" ? record.savedAt : "";
  let draft: ProposalDraft;
  try {
    draft = parseProposalDraft(record.proposal);
  } catch {
    return null;
  }
  const roofRecord = asRecord(record.roofImage);
  const contentType = roofRecord ? normalizeContentType(roofRecord.contentType) : null;
  if (record.roofImage != null && !contentType) return null;
  const { stored } = snapshotFromDraft(draft, id, savedAt);
  const access = record.access === "public" || record.access === "private" ? record.access : undefined;
  return {
    ...stored,
    roofImage: contentType ? { contentType } : null,
    ...(access ? { access } : {}),
  };
}

export function toProposalDraft(stored: StoredProposal): ProposalDraft {
  return {
    ...stored.proposal,
    id: stored.id,
    utilityId: "",
    utilityOptions: [],
    imageDataUrl: stored.roofImage ? `/p/${stored.id}/roof` : null,
    adders: { ...stored.proposal.adders },
  };
}

export function customerFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first || "Customer";
}

export function oneLineNote(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 280);
}

export type SendProposalEmailInput = {
  id: string;
  customerName: string;
  customerEmail: string;
  preparerNote: string;
  preparedBy: string;
};

export function parseSendProposalEmail(input: unknown): SendProposalEmailInput {
  const record = asRecord(input);
  if (!record) throw new Error("Could not read the email.");
  const id = typeof record.id === "string" ? record.id : "";
  if (!isProposalId(id)) throw new Error("That proposal link is not valid.");
  const customerEmail = str(record.customerEmail, 320);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    throw new Error("Enter a valid customer email.");
  }
  return {
    id,
    customerName: str(record.customerName, 160),
    customerEmail,
    preparerNote: oneLineNote(typeof record.preparerNote === "string" ? record.preparerNote : ""),
    preparedBy: str(record.preparedBy, 160),
  };
}

function decodeRoofImage(dataUrl: string | null): RoofPayload | null {
  if (!dataUrl) return null;
  const match = DATA_URL.exec(dataUrl);
  if (!match) throw new Error("The roof image must be a JPEG, PNG, or WebP.");
  const contentType = match[1]!.toLowerCase() as RoofContentType;
  const bytes = decodeBase64(match[2]!.replace(/\s/g, ""));
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("The roof image is too large to save. Export a smaller Aurora image.");
  }
  return { bytes, contentType };
}

function parseImageField(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new Error("The roof image must be a JPEG, PNG, or WebP.");
  if (!value.startsWith("data:")) return null;
  if (value.length > MAX_DATA_URL_CHARS) {
    throw new Error("The roof image is too large to save. Export a smaller Aurora image.");
  }
  return value;
}

function parseAdders(value: unknown): AdderPrices {
  const record = asRecord(value);
  const adders = emptyAdders();
  if (!record) return adders;
  for (const adder of ADDERS) {
    adders[adder.id] = finite(record[adder.id], 0, 100_000_000, 0);
  }
  return adders;
}

function parseOffers(value: unknown): FinanceOffers | undefined {
  const record = asRecord(value);
  if (!record) return undefined;
  return {
    cash: record.cash === true,
    ownership: record.ownership === true,
    propel: record.propel === true,
  };
}

function parseBatteryOffers(value: unknown): BatteryOffers {
  const offers = emptyBatteryOffers();
  const record = asRecord(value);
  if (!record) return offers;
  for (const brand of BATTERY_BRANDS) {
    const offer = asRecord(record[brand.id]);
    if (!offer) continue;
    const count = finite(offer.count, 1, 100, 0);
    const savedCount = count >= 1 ? count : Math.max(1, Math.round(finite(offer.capacityKwh, 0, 10_000, brand.defaultKwh) / brand.defaultKwh));
    offers[brand.id] = {
      selected: offer.selected === true,
      count: savedCount,
      capacityKwh: Math.round(savedCount * brand.defaultKwh * 10) / 10,
      price: finite(offer.price, 0, 100_000_000, savedCount * BATTERY_EACH_PRICE),
      // Absent stays absent: an offer saved with the old single price keeps that price as its total.
      ...(optionalFinite(offer.additionalPrice, 0, 100_000_000) !== undefined
        ? { additionalPrice: optionalFinite(offer.additionalPrice, 0, 100_000_000) }
        : {}),
    };
  }
  return offers;
}

function optionalFinite(value: unknown, min: number, max: number): number | undefined {
  if (value == null || value === "") return undefined;
  const number = finite(value, min, max, Number.NaN);
  return Number.isFinite(number) ? number : undefined;
}

function optionalRate(value: unknown): number | null {
  if (value == null || value === "") return null;
  const rate = finite(value, 0, 100, Number.NaN);
  return Number.isFinite(rate) ? rate : null;
}

function finite(value: unknown, min: number, max: number, fallback: number): number {
  const number =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(number) || number < min || number > max) return fallback;
  return number;
}

function str(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function isProduct(value: string): value is Product {
  return (PRODUCTS as readonly string[]).includes(value);
}

function isPriceMode(value: string): value is PriceMode {
  return (PRICE_MODES as readonly string[]).includes(value);
}

function normalizeContentType(value: unknown): RoofContentType | null {
  if (value === "image/jpeg" || value === "image/png" || value === "image/webp") return value;
  return null;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
