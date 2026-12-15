import {
  BATTERY_BRANDS,
  batteryCountFor,
  batteryOfferTotal,
  displayModel,
  money,
  optionContractPrice,
  proposalIncludesBattery,
  proposalIncludesRoof,
  proposalIncludesSolar,
  selectedBatteryOffers,
  type BatteryBrandId,
  type Product,
  type ProposalDraft,
} from "../proposal-model.ts";
import { quoteRoof } from "../roof-quote.ts";
import { roofUpsellsFor } from "../roof-upsells.ts";
import { CONTRACT_BLOCKS } from "./contract-blocks.ts";

export type ContractState = "NJ" | "PA";
export type ContractFinance = "cash" | "loan" | "esa";

export type ContractOptions = {
  state: ContractState | "";
  finance: ContractFinance;
  /** One brand per contract. Null means no battery. */
  batteryBrand: BatteryBrandId | null;
  batteryCount: number;
  roof: boolean;
  deposit: number;
  installationPayment: number;
  inspectionPayment: number;
};

export type MilestoneRow = { event: string; description: string; amount: number };

export type RoofModule = {
  heading: string;
  bullets: string[];
  warrantyHeading: string;
  warrantyParagraph: string;
  signatureTags: { buyer1Signature: string; buyer1Date: string; buyer2Signature: string; buyer2Date: string };
};

export type ContractPlan = {
  state: ContractState;
  fields: Record<string, string>;
  milestones: MilestoneRow[];
  solarDollars: number;
  batteryDollars: number;
  roofDollars: number;
  total: number;
  roofModule: RoofModule | null;
  /** Internal notes for the person generating the contract. Never printed. */
  notes: string[];
  /** Visible internal warnings, for example a clamped Materials amount. Never printed. */
  warnings: string[];
};

export type ContractResult = { ok: true; plan: ContractPlan } | { ok: false; errors: string[] };

/**
 * Deposit, installation and inspection amounts are not in the proposal config.
 * These defaults are the amounts on the NJ and PA sample contracts. Edit them per job.
 */
export const MILESTONE_DEFAULTS: Record<ContractState, { deposit: number; installationPayment: number; inspectionPayment: number }> = {
  NJ: { deposit: 500, installationPayment: 3000, inspectionPayment: 1000 },
  PA: { deposit: 500, installationPayment: 2000, inspectionPayment: 500 },
};

/** Battery Installation Payment is always this flat amount (Tony, Dec 15, 2026). */
export const BATTERY_INSTALLATION_FLAT = 2000;

export const CONTRACT_BATTERY_COUNTS = [1, 2, 3] as const;

const MANUFACTURER_WARRANTY = " with 25 year Manufacturer Warranty";

/** Row 1 to 4 labels exactly as printed on the NJ and PA templates. */
const SOLAR_ROWS = {
  deposit: { event: "Deposit", description: "Due at Contract Signing" },
  materials: { event: "Materials Payment", description: "Due when solar materials are ordered & delivered on site the day of installation" },
  installation: { event: "Installation Payment", description: "Due upon Completion of solar panel Installation (live commissioning)" },
  inspection: { event: "Inspection Payment", description: "Due upon passing final AHJ Inspection" },
} as const;

/** Battery descriptions are still PLACEHOLDER in the spec, so the description cell stays blank. */
const EXTRA_ROWS = {
  batteryMaterials: { event: "Battery Materials Payment", description: "" },
  batteryInstallation: { event: "Battery Installation Payment", description: "" },
  roofCompletion: { event: "Roof Completion Payment", description: "Due upon completion of roof installation" },
} as const;

/** Page 9 form fields. Row 1 event and description are printed on the page. */
const ROW_FIELDS: { event: string | null; description: string | null; amount: string }[] = [
  { event: null, description: null, amount: "Text13" },
  { event: "Text7", description: "Text11", amount: "Text14" },
  { event: "Text81", description: "Text12", amount: "Text15" },
  { event: "Text71", description: "Text40", amount: "Text16" },
  { event: "Text8", description: "Text41", amount: "Text17" },
  { event: "Text9", description: "Text42", amount: "Text18" },
  { event: "Text10", description: "Text43", amount: "Text19" },
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** "$ 22,902.20", as the template's amount column shows it. */
export function amountText(value: number): string {
  return "$ " + value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function contractStateFor(state: string | undefined): ContractState | "" {
  const value = (state ?? "").trim().toUpperCase();
  if (value === "NJ" || value === "NEW JERSEY") return "NJ";
  if (value === "PA" || value === "PENNSYLVANIA") return "PA";
  return "";
}

export function contractFinanceFor(product: Product): ContractFinance {
  if (product === "ownership") return "loan";
  if (product === "propel") return "esa";
  return "cash";
}

export function defaultContractOptions(draft: ProposalDraft): ContractOptions {
  const state = contractStateFor(draft.state);
  const first = proposalIncludesBattery(draft) ? selectedBatteryOffers(draft)[0] : undefined;
  const milestones = MILESTONE_DEFAULTS[state || "NJ"];
  return {
    state,
    finance: contractFinanceFor(draft.product),
    batteryBrand: first ? first.brand.id : null,
    batteryCount: first ? Math.min(3, batteryCountFor(first.brand, first.offer)) : 1,
    roof: proposalIncludesRoof(draft),
    ...milestones,
  };
}

/** Battery dollars for one brand, plus that brand's add-on when the proposal has it checked. */
export function contractBatteryDollars(draft: ProposalDraft, brandId: BatteryBrandId, count: number): number {
  const brand = BATTERY_BRANDS.find((item) => item.id === brandId);
  const offer = draft.batteryOffers?.[brandId];
  if (!brand || !offer) return 0;
  const base = batteryOfferTotal(brand, offer, count);
  let addOn = 0;
  if (brandId === "franklin" && draft.generatorSmartModule) addOn += draft.generatorSmartModulePrice || 0;
  if (brandId === "tesla" && draft.teslaExpansionPack) addOn += draft.teslaExpansionPackPrice || 0;
  return round2(base + addOn);
}

export function splitAddress(address: string, state: string, zip: string): { street: string; cityLine: string } {
  const text = address.trim();
  const comma = text.indexOf(",");
  if (comma < 0) {
    return { street: text, cityLine: [state.trim(), zip.trim()].filter(Boolean).join(" ") };
  }
  const street = text.slice(0, comma).trim();
  let cityLine = text.slice(comma + 1).trim();
  if (zip.trim() && !cityLine.includes(zip.trim())) cityLine = (cityLine + " " + zip.trim()).trim();
  return { street, cityLine };
}

function fill(template: string, tokens: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => tokens[name] ?? match);
}

export function buildRoofModule(draft: ProposalDraft): { module: RoofModule; errors: string[] } {
  const roof = CONTRACT_BLOCKS.roof;
  const upsells = roofUpsellsFor(draft);
  const errors: string[] = [];
  const need = (on: boolean, value: number, label: string) => {
    if (on && !(value > 0)) errors.push("Roof upsell " + label + " is on but its price is empty. Enter the price or turn the upsell off.");
  };
  need(upsells.extraPlywood, upsells.plywoodExtraSheetPrice, "extra plywood");
  need(upsells.extraLayer, upsells.extraLayerPrice, "extra tear-off layer");
  need(upsells.velux, upsells.veluxPrice, "Velux skylights");
  need(upsells.gutters, upsells.gutterPricePerLf, "new gutters");
  need(upsells.gutters && upsells.gutterGuards, upsells.gutterGuardPricePerLf, "gutter guards");
  const selfManagedDumpster = draft.includeRoofDumpster === false;
  if (selfManagedDumpster && !((draft.roofDumpsterPrice || 0) > 0)) {
    errors.push("The customer manages the dumpster, so the contract needs the dumpster credit. Enter the dumpster price.");
  }
  const tokens: Record<string, string> = {
    roof_plywood_extra_sheet_price: money(upsells.plywoodExtraSheetPrice),
    roof_extra_layer_price: money(upsells.extraLayerPrice),
    roof_skylight_velux_fixed_price: money(upsells.veluxPrice),
    roof_gutter_price_per_lf: money(upsells.gutterPricePerLf),
    roof_gutter_guard_price_per_lf: money(upsells.gutterGuardPricePerLf),
    roof_dumpster_credit: money(draft.roofDumpsterPrice || 0),
  };
  const [deckArmor, plywood, dripEdge, stormGuard, tearOff, hipRidge, starter, ridgeVent, pipeVent, shingles, pledge, skylights, gutters] =
    roof.baseBullets;
  const bullets: string[] = [
    deckArmor,
    upsells.extraPlywood ? plywood + roof.extraPlywoodSuffix : plywood,
    dripEdge,
    stormGuard,
    upsells.extraLayer ? tearOff + ", " + roof.extraLayerClause : tearOff,
    hipRidge,
    starter,
    ridgeVent,
    pipeVent,
    shingles,
    pledge,
  ];
  // Literal reading (Tony, Dec 15, 2026): the dumpster bullet prints only when the customer manages the dumpster.
  if (selfManagedDumpster) bullets.push(roof.dumpsterSelfManagedBullet);
  bullets.push(
    upsells.velux
      ? skylights + " " + roof.veluxSentence + " " + roof.veluxTrailingSentence.replace(/\.\.$/, ".")
      : skylights,
  );
  bullets.push(
    upsells.gutters
      ? gutters + " " + (upsells.gutterGuards ? roof.guttersWithGuardsSentence : roof.guttersSentence)
      : gutters,
  );
  const tags = roof.signatureTags;
  return {
    errors,
    module: {
      heading: roof.heading,
      bullets: bullets.map((bullet) => fill(bullet, tokens)),
      warrantyHeading: roof.warrantyHeading,
      warrantyParagraph: roof.warrantyParagraph,
      signatureTags: {
        buyer1Signature: tags.buyer_1_signature,
        buyer1Date: tags.buyer_1_date,
        buyer2Signature: tags.buyer_2_signature,
        buyer2Date: tags.buyer_2_date,
      },
    },
  };
}

/** Text that must never reach a live contract. */
export function customerTextProblems(texts: string[]): string[] {
  const problems: string[] = [];
  for (const text of texts) {
    if (/\{\{|\}\}/.test(text)) problems.push("Unfilled token in: " + text.slice(0, 60));
    if (/PLACEHOLDER/i.test(text)) problems.push("Placeholder text in: " + text.slice(0, 60));
    if (/[\u2013\u2014]/.test(text)) problems.push("Dash character not allowed in: " + text.slice(0, 60));
  }
  return problems;
}

export function planContract(draft: ProposalDraft, options: ContractOptions): ContractResult {
  const errors: string[] = [];
  const notes: string[] = [];
  const state = options.state;
  if (state !== "NJ" && state !== "PA") errors.push("Pick NJ or PA. Contracts exist only for New Jersey and Pennsylvania.");
  if (options.finance === "loan") {
    errors.push("Loan (Credit Human) contract language is still a placeholder, so loan contracts are blocked. Generate a cash contract.");
  }
  if (options.finance === "esa") {
    errors.push("Prepaid ESA (PROPEL) contract language is still a placeholder, so ESA contracts are blocked. Generate a cash contract.");
  }
  if (!proposalIncludesSolar(draft)) {
    errors.push("Solar is off. The NJ and PA templates are solar contracts; roof-only and battery-only contracts are not set up yet.");
  }
  if (!proposalIncludesBattery(draft) && draft.batteryModel && (draft.batteryPrice || 0) > 0) {
    errors.push("This proposal uses the old single battery field. Turn on Battery and set the brand in the Battery section, then generate again.");
  }
  if (!draft.clientName.trim()) errors.push("Customer name is empty.");
  if (!draft.address.trim()) errors.push("Site address is empty.");
  if (!(draft.moduleCount > 0) || !draft.moduleModel.trim()) errors.push("Module count or model is missing.");
  if (!(draft.inverterCount > 0) || !draft.inverterModel.trim()) errors.push("Inverter count or model is missing.");
  if (!(draft.systemKw > 0)) errors.push("System size is 0 kW.");

  let batteryDollars = 0;
  if (options.batteryBrand) {
    if (!proposalIncludesBattery(draft)) errors.push("Battery is off in this proposal. Turn it on or set the contract battery to None.");
    if (!CONTRACT_BATTERY_COUNTS.includes(options.batteryCount as 1 | 2 | 3)) errors.push("Contract battery count must be 1, 2 or 3.");
    batteryDollars = contractBatteryDollars(draft, options.batteryBrand, options.batteryCount);
    if (!(batteryDollars > 0)) errors.push("The battery price is $0. Enter the battery price in the Battery section.");
    notes.push("Battery equipment line is not printed: the brand and warranty language is still a placeholder in the spec.");
  }

  let roofDollars = 0;
  let roofModule: RoofModule | null = null;
  if (options.roof) {
    roofDollars = quoteRoof(draft).total;
    if (!(roofDollars > 0)) errors.push("Roof is on but the roof price is $0. Measure the roof or enter the areas first.");
    const built = buildRoofModule(draft);
    errors.push(...built.errors);
    roofModule = built.module;
  }

  const solarDollars = optionContractPrice(draft, "cash");
  const total = round2(solarDollars + batteryDollars + roofDollars);
  const deposit = round2(options.deposit);
  const installation = round2(options.installationPayment);
  const inspection = round2(options.inspectionPayment);
  for (const [label, value] of [["Deposit", deposit], ["Installation payment", installation], ["Inspection payment", inspection]] as const) {
    if (!Number.isFinite(value) || value < 0) errors.push(label + " must be zero or more.");
  }
  const warnings: string[] = [];
  const batteryOn = Boolean(options.batteryBrand) && batteryDollars > 0;
  const roofOn = options.roof && roofDollars > 0;
  // Assumption: Battery Materials = battery price - the flat $2,000 installation, so the full battery price is collected.
  const batteryInstallation = batteryOn ? BATTERY_INSTALLATION_FLAT : 0;
  let batteryMaterials = batteryOn ? round2(batteryDollars - BATTERY_INSTALLATION_FLAT) : 0;
  if (batteryOn && batteryMaterials < 0) {
    warnings.push("The battery price " + money(batteryDollars) + " is under the flat " + money(BATTERY_INSTALLATION_FLAT) + " Battery Installation Payment, so Battery Materials is $0.00 and Materials is reduced by " + money(-batteryMaterials) + ".");
    batteryMaterials = 0;
  }
  const roofCompletion = roofOn ? roofDollars : 0;
  // Materials = TOTAL PRICE - deposit - installation - inspection - battery materials - battery installation - roof completion.
  let materials = round2(total - deposit - installation - inspection - batteryMaterials - batteryInstallation - roofCompletion);
  if (materials < 0) {
    warnings.push("The Materials Payment would be " + money(materials) + ", so it is set to $0.00 and the page 9 rows will not add up to TOTAL PRICE. Lower the deposit, installation or inspection amounts.");
    materials = 0;
  } else if (materials === 0) {
    warnings.push("The Materials Payment is $0.00.");
  }

  const milestones: MilestoneRow[] = [
    { ...SOLAR_ROWS.deposit, amount: deposit },
    { ...SOLAR_ROWS.materials, amount: materials },
    { ...SOLAR_ROWS.installation, amount: installation },
    { ...SOLAR_ROWS.inspection, amount: inspection },
  ];
  if (batteryOn) {
    milestones.push({ ...EXTRA_ROWS.batteryMaterials, amount: batteryMaterials });
    milestones.push({ ...EXTRA_ROWS.batteryInstallation, amount: batteryInstallation });
  }
  if (roofOn) milestones.push({ ...EXTRA_ROWS.roofCompletion, amount: roofCompletion });

  const sum = round2(milestones.reduce((acc, row) => acc + row.amount, 0));
  if (Math.abs(sum - total) > 0.005) {
    warnings.push("Page 9 rows add up to " + money(sum) + " but TOTAL PRICE is " + money(total) + ".");
  }

  const { street, cityLine } = splitAddress(draft.address, state, draft.zip);
  const fields: Record<string, string> = {
    Text1: draft.clientName.trim(),
    Text2: street,
    Text3: cityLine,
    "SALES PERSON": draft.preparedBy.trim(),
    Text5: draft.systemKw.toFixed(3) + " DC kW (STC)",
    "TOTAL PRICE": money(total),
    "Panel Qty": "(" + draft.moduleCount + ")",
    PANEL: draft.moduleModel.trim() + MANUFACTURER_WARRANTY,
    "Inverter Qty": "(" + draft.inverterCount + ")",
    Inverters: displayModel(draft.inverterModel) + MANUFACTURER_WARRANTY,
  };
  milestones.forEach((row, index) => {
    const slot = ROW_FIELDS[index];
    if (!slot) {
      errors.push("Too many payment milestones for the page 9 table.");
      return;
    }
    if (slot.event) fields[slot.event] = row.event;
    if (slot.description && row.description) fields[slot.description] = row.description;
    fields[slot.amount] = amountText(row.amount);
  });
  notes.push("Start and finish dates on page 5 are left blank. Fill them in by hand.");

  const printed = [...Object.values(fields), ...(roofModule ? [roofModule.heading, ...roofModule.bullets, roofModule.warrantyHeading, roofModule.warrantyParagraph] : [])];
  errors.push(...customerTextProblems(printed));

  if (errors.length > 0 || (state !== "NJ" && state !== "PA")) return { ok: false, errors };
  return {
    ok: true,
    plan: { state, fields, milestones, solarDollars, batteryDollars, roofDollars, total, roofModule, notes, warnings },
  };
}
