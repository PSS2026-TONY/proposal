import type { RoofUpsells } from "./roof-upsells.ts";

export type Product = "propel" | "ownership" | "cash";
export type PriceMode = "total" | "perWatt";

export type FinanceOffers = {
  cash: boolean;
  ownership: boolean;
  propel: boolean;
};

export const ADDERS = [
  { id: "mspUpgrade", label: "MSP upgrade" },
  { id: "mspReplacement", label: "MSP replacement" },
  { id: "overheadWire", label: "Overhead wire" },
  { id: "trench", label: "Trench" },
  { id: "evOutlet", label: "240V EV outlet" },
  { id: "groundMount", label: "Ground mount structure" },
] as const;

export type AdderId = (typeof ADDERS)[number]["id"];
export type AdderPrices = Record<AdderId, number>;

export function emptyAdders(): AdderPrices {
  return {
    mspUpgrade: 0,
    mspReplacement: 0,
    overheadWire: 0,
    trench: 0,
    evOutlet: 0,
    groundMount: 0,
  };
}

export type BatteryBrandId = "franklin" | "tesla" | "enphase";

export type BatteryOffer = {
  selected: boolean;
  count: number;
  capacityKwh: number;
  /** First battery price. */
  price: number;
  /**
   * Each additional battery price. Absent on offers saved before per-battery pricing. For those the
   * stored `price` is the first battery price, unless it equals count x 13,777 (the old count reset), when it is the old total.
   */
  additionalPrice?: number;
};

/** Default price for each battery after the first (Tony, Dec 15, 2026). */
export const BATTERY_ADDITIONAL_PRICE = 10000;

export function batteryAdditionalPrice(offer: Pick<BatteryOffer, "additionalPrice">): number {
  const value = offer.additionalPrice;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : BATTERY_ADDITIONAL_PRICE;
}

/** True for an offer saved before per-battery pricing, where `price` is the stored total. */
export function isLegacyBatteryOffer(offer: Pick<BatteryOffer, "additionalPrice">): boolean {
  return !(typeof offer.additionalPrice === "number" && Number.isFinite(offer.additionalPrice));
}

/**
 * Battery total for a brand: first battery price + each additional battery price x (count - 1).
 * Used by the proposal and the contract so they always match.
 */
export function batteryOfferTotal(brand: (typeof BATTERY_BRANDS)[number], offer: BatteryOffer, count = batteryCountFor(brand, offer)): number {
  const n = Math.max(1, Math.round(count));
  if (isLegacyBatteryOffer(offer)) {
    // Saved before per-battery pricing. A stored price equal to count x 13,777 (the old count reset) is the old total.
    // Any other stored price is the first battery price, so the additional batteries are added.
    const stored = Math.round((offer.price || 0) * 100) / 100;
    if (n > 1 && stored === n * BATTERY_EACH_PRICE) return stored;
    return Math.round((stored + batteryAdditionalPrice(offer) * (n - 1)) * 100) / 100;
  }
  return Math.round(((offer.price || 0) + batteryAdditionalPrice(offer) * (n - 1)) * 100) / 100;
}

export type BatteryOffers = Record<BatteryBrandId, BatteryOffer>;

export const BATTERY_EACH_PRICE = 13777;

export const BATTERY_BRANDS: readonly {
  id: BatteryBrandId;
  label: string;
  model: string;
  defaultKwh: number;
}[] = [
  { id: "franklin", label: "Franklin", model: "FranklinWH aPower 2", defaultKwh: 15 },
  { id: "tesla", label: "Tesla", model: "Tesla Powerwall 3", defaultKwh: 13.5 },
  { id: "enphase", label: "Enphase", model: "Enphase IQ Battery 10C", defaultKwh: 10 },
];

export function batteryCountFor(brand: (typeof BATTERY_BRANDS)[number], offer: BatteryOffer): number {
  const stored = Math.round(offer.count || 0);
  if (stored >= 1) return stored;
  if (brand.defaultKwh <= 0) return 1;
  return Math.max(1, Math.round((offer.capacityKwh || brand.defaultKwh) / brand.defaultKwh));
}

/** Count and capacity only. Changing the count never touches the first battery price. */
export function batterySized(brand: (typeof BATTERY_BRANDS)[number], count: number): Pick<BatteryOffer, "count" | "capacityKwh"> {
  const next = Math.max(1, Math.round(count));
  return {
    count: next,
    capacityKwh: Math.round(next * brand.defaultKwh * 10) / 10,
  };
}

/**
 * A count change on the card. An offer saved with the old single price is switched to per-battery pricing here,
 * because the user is editing it: a price that equals old count x 13,777 goes back to one battery's price,
 * and any other stored price is kept as the first battery price.
 */
export function batteryCountPatch(brand: (typeof BATTERY_BRANDS)[number], offer: BatteryOffer, count: number): Partial<BatteryOffer> {
  const sized = batterySized(brand, count);
  if (!isLegacyBatteryOffer(offer)) return sized;
  const oldCount = batteryCountFor(brand, offer);
  const autoPriced = oldCount > 1 && Math.round(offer.price || 0) === oldCount * BATTERY_EACH_PRICE;
  return { ...sized, additionalPrice: BATTERY_ADDITIONAL_PRICE, ...(autoPriced ? { price: BATTERY_EACH_PRICE } : {}) };
}

export function emptyBatteryOffers(): BatteryOffers {
  return {
    franklin: { selected: false, ...batterySized(BATTERY_BRANDS[0], 1), price: BATTERY_EACH_PRICE, additionalPrice: BATTERY_ADDITIONAL_PRICE },
    tesla: { selected: false, ...batterySized(BATTERY_BRANDS[1], 1), price: BATTERY_EACH_PRICE, additionalPrice: BATTERY_ADDITIONAL_PRICE },
    enphase: { selected: false, ...batterySized(BATTERY_BRANDS[2], 1), price: BATTERY_EACH_PRICE, additionalPrice: BATTERY_ADDITIONAL_PRICE },
  };
}

export type UtilityChoice = {
  id: string;
  name: string;
  ratePerKwh: number | null;
};

export type ProposalDraft = {
  id: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  address: string;
  zip: string;
  state: string;
  projectDescription: string;
  solarNexusId: string;
  utilityId: string;
  utilityName: string;
  utilityRate: number | null;
  utilityOptions: UtilityChoice[];
  annualUsageKwh: number;
  preparedBy: string;
  preparedPhone: string;
  preparedEmail: string;
  date: string;
  product: Product;
  moduleCount: number;
  moduleModel: string;
  inverterCount: number;
  inverterModel: string;
  batteryCount: number;
  batteryModel: string;
  batteryPrice: number;
  evChargerCount: number;
  evChargerModel: string;
  generatorSmartModule: boolean;
  generatorSmartModulePrice: number;
  teslaExpansionPack: boolean;
  teslaExpansionPackPrice: number;
  systemKw: number;
  yearOneKwh: number;
  monthlyBill: number;
  remainingBill: number;
  monthlyRec: number;
  offers?: FinanceOffers;
  cashLoanPricePerWatt?: number;
  esaPricePerWatt?: number;
  priceMode: PriceMode;
  pvPrice: number;
  pricePerWatt: number;
  adders: AdderPrices;
  price: number;
  apr: number;
  termYears: number;
  paymentOverride: string;
  imageDataUrl: string | null;
  imageSource: "" | "aurora" | "google" | "none";
  includeSolar: boolean;
  includeRoof: boolean;
  includeBattery: boolean;
  wholeRoofSqFt: number;
  slopedAreaSqFt: number;
  flatSqFt: number;
  segmentCount: number;
  roofPricePerSq: number;
  roofWastePercent: number;
  flatRoofAdderPerSq: number;
  includeRoofDumpster: boolean;
  roofDumpsterPrice: number;
  batteryOffers: BatteryOffers;
  /** Contract-only roof upsell toggles and prices. Absent on drafts saved before Dec 2026. */
  roofUpsells?: RoofUpsells;
};

export const SAMPLE_DESIGN = "/sample-design.png";

export type Equipment = { manufacturer: string; model: string };
export type Panel = Equipment & { watts: number };

export const PANELS: Panel[] = [
  { manufacturer: "Hyundai Heavy Industries", model: "HiN-T440NF(BK)", watts: 440 },
  { manufacturer: "JA Solar", model: "JAM54D41-440/MB", watts: 440 },
  { manufacturer: "Maxeon Solar Technologies", model: "SPR-MAX3-415-BLK", watts: 415 },
  { manufacturer: "Qcells North America", model: "Q.PEAK DUO XL-G11.3/BFG 580", watts: 580 },
  { manufacturer: "Qcells North America", model: "Q.PEAK DUO XL-G11S 590", watts: 590 },
  { manufacturer: "Qcells North America", model: "Q.TRON BLK M-G2.C+ 435", watts: 435 },
  { manufacturer: "Qcells North America", model: "Q.TRON BLK M-G2+ 430", watts: 430 },
  { manufacturer: "Qcells North America", model: "Q.TRON BLK M-G2+ 440", watts: 440 },
  { manufacturer: "Qcells North America", model: "Q.TRON L-G2.3/BFG 590", watts: 590 },
  { manufacturer: "REC Solar", model: "REC400NP3 Black", watts: 400 },
  { manufacturer: "REC Solar", model: "REC460AA PURE-RX", watts: 460 },
  { manufacturer: "REC Solar", model: "REC460AA PURE-RX-DC", watts: 460 },
  { manufacturer: "REC Solar", model: "REC470AA PURE-RX", watts: 470 },
  { manufacturer: "SEG Solar", model: "SEG-440-BTD-BG", watts: 440 },
];

export const INVERTERS: Equipment[] = [
  { manufacturer: "Enphase Energy", model: "IQ8H-3P-72-E-US" },
  { manufacturer: "Enphase Energy", model: "IQ8HC-72-M-DOM-US" },
  { manufacturer: "Enphase Energy", model: "IQ8MC-72-M-US" },
  { manufacturer: "Enphase Energy", model: "IQ8P-3P-72-E-US" },
  { manufacturer: "Enphase Energy", model: "IQ8X-80-M-DOM-US" },
  { manufacturer: "Enphase Energy", model: "IQ9N-3P-208-A-US" },
  { manufacturer: "Enphase Energy", model: "IQ9N-3P-277-A-US" },
  { manufacturer: "Tesla", model: "Powerwall 3 (internal inverter)" },
];

export const BATTERIES: Equipment[] = [
  { manufacturer: "Enphase Energy", model: "IQBATTERY-10C-1P-NA" },
  { manufacturer: "FranklinWH Energy Storage, Inc.", model: "APR-10K15V2-US (aPower 2)" },
  { manufacturer: "Tesla", model: "Powerwall 3 DC Battery" },
];

export const EV_CHARGERS: Equipment[] = [
  { manufacturer: "ChargePoint", model: "Home Flex" },
  { manufacturer: "Emporia", model: "Classic Level 2" },
  { manufacturer: "Enphase Energy", model: "IQ EV Charger 2" },
  { manufacturer: "Tesla", model: "Wall Connector" },
  { manufacturer: "Wallbox", model: "Pulsar Plus" },
];

export function equipmentLabel(item: Equipment): string {
  return `${item.manufacturer} ${item.model}`;
}

export function panelWatts(moduleModel: string): number | null {
  return PANELS.find((panel) => equipmentLabel(panel) === moduleModel)?.watts ?? null;
}

export function isEnphaseInverter(inverterModel: string): boolean {
  return inverterModel.startsWith("Enphase");
}

export function displayModel(value: string): string {
  return value
    .replace(/\s*@\s*240\s*v(?:ac)?/gi, "")
    .replace(/\s*\[\s*240\s*v\s*\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function isFranklinBattery(batteryModel: string): boolean {
  return batteryModel.startsWith("Franklin");
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function financeOffers(draft: ProposalDraft): FinanceOffers {
  if (draft.offers) return draft.offers;
  return {
    cash: draft.product === "cash",
    ownership: draft.product === "ownership",
    propel: draft.product === "propel",
  };
}

/** Cash, then the loan, then the prepaid ESA. Only the boxes that are checked. */
export function selectedProducts(draft: ProposalDraft): Product[] {
  const offers = financeOffers(draft);
  const products: Product[] = [];
  if (offers.cash) products.push("cash");
  if (offers.ownership) products.push("ownership");
  if (offers.propel) products.push("propel");
  return products;
}

/** Cash and the loan share one price per watt. The prepaid ESA has its own. */
export function pricePerWattFor(draft: ProposalDraft, product: Product): number {
  const chosen = product === "propel" ? draft.esaPricePerWatt : draft.cashLoanPricePerWatt;
  if (typeof chosen === "number" && Number.isFinite(chosen)) return chosen;
  if ((draft.priceMode ?? "total") === "perWatt") return draft.pricePerWatt || 0;
  const watts = (draft.systemKw || 0) * 1000;
  if (watts > 0 && (draft.pvPrice || 0) > 0) {
    return Math.round(((draft.pvPrice || 0) / watts) * 100) / 100;
  }
  return draft.pricePerWatt || 0;
}

export function proposalIncludesSolar(draft: ProposalDraft): boolean {
  return draft.includeSolar !== false;
}

export function proposalIncludesRoof(draft: ProposalDraft): boolean {
  return draft.includeRoof === true;
}

export function proposalIncludesBattery(draft: ProposalDraft): boolean {
  return draft.includeBattery === true;
}

export function selectedBatteryOffers(draft: ProposalDraft): { brand: (typeof BATTERY_BRANDS)[number]; offer: BatteryOffer }[] {
  const offers = draft.batteryOffers ?? emptyBatteryOffers();
  return BATTERY_BRANDS.flatMap((brand) => {
    const offer = offers[brand.id];
    return offer?.selected ? [{ brand, offer }] : [];
  });
}

export function batteryOfferDollars(draft: ProposalDraft): number {
  if (!proposalIncludesBattery(draft)) return 0;
  return roundMoney(selectedBatteryOffers(draft).reduce((sum, item) => sum + batteryOfferTotal(item.brand, item.offer), 0));
}

/** Add-ons for one selected brand: Tesla Expansion Pack, Franklin Generator Smart Module. */
export function batteryAddOnDollars(draft: ProposalDraft, brandId: BatteryBrandId): number {
  if (!proposalIncludesBattery(draft)) return 0;
  if (brandId === "tesla" && draft.batteryOffers?.tesla?.selected === true && draft.teslaExpansionPack) {
    return draft.teslaExpansionPackPrice || 0;
  }
  if (brandId === "franklin" && draft.batteryOffers?.franklin?.selected === true && draft.generatorSmartModule) {
    return draft.generatorSmartModulePrice || 0;
  }
  return 0;
}

/** All selected batteries including their add-ons. Proposal display only. */
export function batteryWithAddOnsDollars(draft: ProposalDraft): number {
  if (!proposalIncludesBattery(draft)) return 0;
  return roundMoney(
    selectedBatteryOffers(draft).reduce(
      (sum, item) => sum + batteryOfferTotal(item.brand, item.offer) + batteryAddOnDollars(draft, item.brand.id),
      0,
    ),
  );
}

export function extrasDollars(draft: ProposalDraft): number {
  const battery = proposalIncludesBattery(draft) ? 0 : draft.batteryModel ? draft.batteryPrice || 0 : 0;
  const franklin = proposalIncludesBattery(draft) ? false : isFranklinBattery(draft.batteryModel ?? "");
  const generator = franklin && draft.generatorSmartModule ? draft.generatorSmartModulePrice || 0 : 0;
  const adders = ADDERS.reduce((sum, adder) => sum + (draft.adders?.[adder.id] || 0), 0);
  return roundMoney(battery + generator + adders);
}

export function optionContractPrice(draft: ProposalDraft, product: Product): number {
  const pv = roundMoney((draft.systemKw || 0) * 1000 * pricePerWattFor(draft, product));
  return roundMoney(pv + extrasDollars(draft));
}

export function pvSystemDollars(draft: ProposalDraft, product: Product = "cash"): number {
  if (
    product === "propel" ||
    typeof draft.cashLoanPricePerWatt === "number" ||
    (draft.priceMode ?? "total") === "perWatt"
  ) {
    return roundMoney((draft.systemKw || 0) * 1000 * pricePerWattFor(draft, product));
  }
  return roundMoney(draft.pvPrice ?? draft.price ?? 0);
}

export function contractPrice(draft: ProposalDraft): number {
  const selected = selectedProducts(draft);
  const pricedAs: Product =
    selected.includes("cash") || selected.includes("ownership") ? "cash" : (selected[0] ?? "cash");
  return optionContractPrice(draft, pricedAs);
}

export function withContractPrice(draft: ProposalDraft): ProposalDraft {
  const price = contractPrice(draft);
  const selected = selectedProducts(draft);
  const product = selected.includes(draft.product) ? draft.product : (selected[0] ?? draft.product);
  if (price === draft.price && product === draft.product) return draft;
  return { ...draft, price, product };
}

export type PriceLine = { label: string; amount: number };

export function priceLines(draft: ProposalDraft): PriceLine[] {
  const lines: PriceLine[] = [
    {
      label:
        (draft.priceMode ?? "total") === "perWatt"
          ? `PV system · $${(draft.pricePerWatt || 0).toFixed(2)}/W`
          : "PV system",
      amount: pvSystemDollars(draft, "cash"),
    },
  ];
  if (!proposalIncludesBattery(draft) && draft.batteryModel && (draft.batteryPrice || 0) > 0) {
    lines.push({ label: "Batteries", amount: draft.batteryPrice });
  }
  if (proposalIncludesBattery(draft)) {
    for (const item of selectedBatteryOffers(draft)) {
      if (batteryOfferTotal(item.brand, item.offer) > 0) {
        lines.push({
          label: `${item.brand.label} · ${item.offer.capacityKwh} kWh`,
          amount: batteryOfferTotal(item.brand, item.offer),
        });
      }
    }
  }
  const franklin = proposalIncludesBattery(draft)
    ? draft.batteryOffers?.franklin?.selected === true
    : isFranklinBattery(draft.batteryModel ?? "");
  if (franklin && draft.generatorSmartModule && (draft.generatorSmartModulePrice || 0) > 0) {
    lines.push({ label: "Generator Smart Module", amount: draft.generatorSmartModulePrice });
  }
  if (
    proposalIncludesBattery(draft) &&
    draft.batteryOffers?.tesla?.selected === true &&
    draft.teslaExpansionPack &&
    (draft.teslaExpansionPackPrice || 0) > 0
  ) {
    lines.push({ label: "Tesla Expansion Pack", amount: draft.teslaExpansionPackPrice });
  }
  for (const adder of ADDERS) {
    const amount = draft.adders?.[adder.id] || 0;
    if (amount > 0) lines.push({ label: adder.label, amount });
  }
  return lines;
}

/** Size comes from panel watts × count. Enphase microinverters match the panel count. */
export function syncEquipment(draft: ProposalDraft): ProposalDraft {
  const watts = panelWatts(draft.moduleModel);
  const systemKw =
    watts == null ? draft.systemKw : Number(((watts * draft.moduleCount) / 1000).toFixed(3));
  const inverterCount = isEnphaseInverter(draft.inverterModel) ? draft.moduleCount : draft.inverterCount;
  const inverterModel = displayModel(draft.inverterModel);
  const next =
    systemKw === draft.systemKw && inverterCount === draft.inverterCount && inverterModel === draft.inverterModel
      ? draft
      : { ...draft, systemKw, inverterCount, inverterModel };
  return withContractPrice(next);
}

export function equipmentGroups(items: Equipment[]): { manufacturer: string; models: string[] }[] {
  const groups: { manufacturer: string; models: string[] }[] = [];
  for (const item of items) {
    const label = equipmentLabel(item);
    const existing = groups.find((group) => group.manufacturer === item.manufacturer);
    if (existing) existing.models.push(label);
    else groups.push({ manufacturer: item.manufacturer, models: [label] });
  }
  return groups;
}

export const PREPARERS = [
  { name: "Andrew Contrino", email: "Andrew@PublicServiceSolar.com" },
  { name: "Bruce Beegal", email: "Bruce@PublicServiceSolar.com" },
  { name: "Charles Lostracco", email: "Charles@PublicServiceSolar.com" },
  { name: "Mark Carrera", email: "Mark@PublicServiceSolar.com" },
  { name: "Michael Emmons", email: "Emmons@PublicServiceSolar.com" },
  { name: "Nick Lostracco", email: "Nick@PublicServiceSolar.com" },
  { name: "Tony Lostracco", email: "Tony@PublicServiceSolar.com" },
] as const;

export function preparerEmail(name: string, fallback = ""): string {
  return PREPARERS.find((person) => person.name === name)?.email ?? fallback;
}

export function todayInputValue(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateInputValue(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const named = /^([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})$/.exec(value.trim());
  if (!named) return "";
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const month = months.indexOf(named[1].slice(0, 3).toLowerCase());
  if (month < 0) return "";
  return `${named[3]}-${String(month + 1).padStart(2, "0")}-${named[2].padStart(2, "0")}`;
}

export function formatProposalDate(value: string): string {
  const iso = dateInputValue(value);
  if (!iso) return value || "—";
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const SEASON = [65, 85, 118, 138, 143, 108, 100, 118, 117, 100, 84, 58];

export function blankDraft(): ProposalDraft {
  return {
    id: "draft",
    clientName: "",
    clientPhone: "",
    clientEmail: "",
    address: "",
    zip: "",
    state: "PA",
    projectDescription: "",
    solarNexusId: "",
    utilityId: "",
    utilityName: "",
    utilityRate: null,
    utilityOptions: [],
    annualUsageKwh: 12000,
    preparedBy: "Tony Lostracco",
    preparedPhone: "(888) 270-2884",
    preparedEmail: "Tony@PublicServiceSolar.com",
    date: todayInputValue(),
    product: "propel",
    moduleCount: 25,
    moduleModel: "REC Solar REC460AA PURE-RX-DC",
    inverterCount: 25,
    inverterModel: "Enphase Energy IQ8X-80-M-DOM-US",
    batteryCount: 0,
    batteryModel: "",
    batteryPrice: 0,
    evChargerCount: 0,
    evChargerModel: "",
    generatorSmartModule: false,
    generatorSmartModulePrice: 0,
    teslaExpansionPack: false,
    teslaExpansionPackPrice: 9000,
    systemKw: 11.5,
    yearOneKwh: 13409,
    monthlyBill: 224.25,
    remainingBill: 15,
    monthlyRec: 27.94,
    offers: { cash: true, ownership: true, propel: true },
    cashLoanPricePerWatt: 2.59,
    esaPricePerWatt: 1.99,
    priceMode: "perWatt",
    pvPrice: 29785,
    pricePerWatt: 2.59,
    adders: emptyAdders(),
    price: 29785,
    apr: 8.99,
    termYears: 25,
    paymentOverride: "",
    imageDataUrl: null,
    imageSource: "",
    includeSolar: true,
    includeRoof: false,
    includeBattery: false,
    wholeRoofSqFt: 0,
    slopedAreaSqFt: 0,
    flatSqFt: 0,
    segmentCount: 0,
    roofPricePerSq: 777,
    roofWastePercent: 15,
    flatRoofAdderPerSq: 1000,
    includeRoofDumpster: true,
    roofDumpsterPrice: 600,
    batteryOffers: emptyBatteryOffers(),
  };
}

/** Residential SREC dollars per 1,000 kWh. PVWatts does not publish these prices. */
export const SREC_PER_1000_KWH: Record<string, number> = {
  NJ: 77,
  PA: 25,
  FL: 0,
};

export function monthlySrec(state: string, yearOneKwh: number): number {
  const rate = SREC_PER_1000_KWH[state.trim().toUpperCase()];
  if (rate == null || rate <= 0 || !Number.isFinite(yearOneKwh) || yearOneKwh <= 0) return 0;
  return Math.round(((yearOneKwh / 1000) * rate) / 12 * 100) / 100;
}

export function srecCaption(state: string): string {
  const code = state.trim().toUpperCase();
  if (code === "NJ") return "New Jersey residential SREC · $77 per 1,000 kWh";
  if (code === "PA") return "Pennsylvania residential SREC · $25 per 1,000 kWh";
  if (code === "FL") return "No residential SREC in Florida";
  if (!code) return "Choose a state to calculate the SREC";
  return `No residential SREC rate for ${code}`;
}

export function utilityRateLabel(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return "";
  return `${(rate * 100).toFixed(2)}¢/kWh`;
}

/** Residential dollars per month from yearly kWh times the utility's $/kWh rate. */
export function monthlyBillFromUsage(
  annualUsageKwh: number,
  ratePerKwh: number | null | undefined,
): number | null {
  if (ratePerKwh == null || !Number.isFinite(ratePerKwh) || ratePerKwh < 0) return null;
  if (!Number.isFinite(annualUsageKwh) || annualUsageKwh < 0) return null;
  return Math.round(((annualUsageKwh * ratePerKwh) / 12) * 100) / 100;
}

export function money(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export const CREDIT_HUMAN_YEARS = 20;

export function monthlyPayment(principal: number, aprPercent: number, years: number): number {
  const n = Math.round(years * 12);
  if (principal <= 0 || n <= 0) return 0;
  const r = aprPercent / 100 / 12;
  if (r === 0) return principal / n;
  const pow = (1 + r) ** n;
  return (principal * r * pow) / (pow - 1);
}

export type ProposalMath = {
  payment: number;
  totalUtility: number;
  totalSolar: number;
  monthlySavings: number;
  lifetimeSavings: number;
  utility25: number;
  solarShare: number;
  yearOneUtility: number;
  yearOneRec: number;
  yearOneReturn: number;
  paybackYears: number | null;
  monthlyKwh: { month: string; kwh: number }[];
};

export function compute(d: ProposalDraft): ProposalMath {
  const override = Number(d.paymentOverride);
  const years = d.product === "ownership" ? CREDIT_HUMAN_YEARS : d.termYears;
  const payment =
    d.product === "cash"
      ? 0
      : d.paymentOverride.trim() !== "" && Number.isFinite(override)
        ? override
        : monthlyPayment(d.price, d.apr, years);
  const totalUtility = d.monthlyBill;
  const totalSolar = d.remainingBill + payment - d.monthlyRec;
  const monthlySavings = totalUtility - totalSolar;
  const yearOneUtility = (d.monthlyBill - d.remainingBill) * 12;
  const yearOneRec = d.monthlyRec * 12;
  const yearOneReturn = yearOneUtility + yearOneRec;
  const paybackYears =
    d.product === "cash" && yearOneReturn > 0 ? d.price / yearOneReturn : null;
  const solarShare =
    d.monthlyBill > 0
      ? Math.max(0, Math.min(100, ((d.monthlyBill - d.remainingBill) / d.monthlyBill) * 100))
      : 0;
  const weight = SEASON.reduce((a, b) => a + b, 0);
  const monthlyKwh = MONTHS.map((month, i) => ({
    month,
    kwh: Math.round((d.yearOneKwh * SEASON[i]!) / weight),
  }));
  return {
    payment,
    totalUtility,
    totalSolar,
    monthlySavings,
    lifetimeSavings: monthlySavings * 12 * 25,
    utility25: d.monthlyBill * 12 * 25,
    solarShare,
    yearOneUtility,
    yearOneRec,
    yearOneReturn,
    paybackYears,
    monthlyKwh,
  };
}

export function computeFor(draft: ProposalDraft, product: Product): ProposalMath {
  return compute({ ...draft, product, price: optionContractPrice(draft, product) });
}

export function productTitle(product: Product): string {
  if (product === "propel") return "PROPEL — Prepaid Energy Service Agreement to Ownership";
  if (product === "ownership") return "Credit Human Credit Union";
  return "Cash purchase";
}

export function designSrc(d: ProposalDraft): string {
  return d.imageDataUrl || SAMPLE_DESIGN;
}

export type SystemComponentRow = { label: string; qty: string; detail: string };

/** Component rows for the customer proposal. Count rows are omitted when the count is zero. */
export function systemComponentRows(draft: ProposalDraft): SystemComponentRow[] {
  const rows: SystemComponentRow[] = [];
  if (draft.moduleCount > 0) {
    rows.push({ label: "Solar modules", qty: `(${draft.moduleCount})`, detail: draft.moduleModel });
  }
  if (draft.inverterCount > 0) {
    rows.push({
      label: "Inverters",
      qty: `(${draft.inverterCount})`,
      detail: displayModel(draft.inverterModel),
    });
  }
  if (!proposalIncludesBattery(draft) && (draft.batteryCount ?? 0) > 0) {
    rows.push({ label: "Batteries", qty: `(${draft.batteryCount})`, detail: draft.batteryModel });
  }
  if (
    !proposalIncludesBattery(draft) &&
    isFranklinBattery(draft.batteryModel ?? "") &&
    draft.generatorSmartModule &&
    (draft.batteryCount ?? 0) > 0
  ) {
    rows.push({ label: "Generator module", qty: "(1)", detail: "Generator Smart Module" });
  }
  if ((draft.evChargerCount ?? 0) > 0) {
    rows.push({
      label: "EV chargers",
      qty: `(${draft.evChargerCount})`,
      detail: draft.evChargerModel,
    });
  }
  rows.push({ label: "System size", qty: "", detail: `${draft.systemKw.toFixed(3)} DC kW` });
  rows.push({
    label: "Year one production",
    qty: "",
    detail: `${draft.yearOneKwh.toLocaleString()} kWh`,
  });
  return rows;
}

export function fileToDesignUrl(file: File, maxWidth = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the image"));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not prepare the image"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.onerror = () => reject(new Error("That file is not a readable image"));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
