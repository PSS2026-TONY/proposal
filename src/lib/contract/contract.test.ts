import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { blankDraft, BATTERY_EACH_PRICE, type ProposalDraft } from "../proposal-model.ts";
import { quoteRoof } from "../roof-quote.ts";
import { ROOF_UPSELL_DEFAULTS } from "../roof-upsells.ts";
import { defaultContractOptions, planContract, type ContractOptions } from "./contract-plan.ts";
import { base64ToBytes, renderContractPdf } from "./contract-pdf.ts";

function templateBytes(state: "NJ" | "PA"): Uint8Array {
  const file = new URL("./templates/" + state.toLowerCase() + "-contract-template.ts", import.meta.url);
  const match = /"([A-Za-z0-9+/=]+)"/.exec(readFileSync(file, "utf8"));
  assert.ok(match);
  return base64ToBytes(match[1]);
}

function solarDraft(overrides: Partial<ProposalDraft> = {}): ProposalDraft {
  return {
    ...blankDraft(),
    clientName: "Sample Customer",
    address: "14 Example Lane, Hopewell Township, NJ 08560",
    zip: "08560",
    state: "NJ",
    preparedBy: "Tony Lostracco",
    product: "cash",
    offers: { cash: true, ownership: false, propel: false },
    moduleCount: 23,
    moduleModel: "REC Solar REC460AA PURE-RX",
    inverterCount: 23,
    inverterModel: "Enphase Energy IQ8X-80-M-DOM-US",
    systemKw: 10.58,
    cashLoanPricePerWatt: 2.59,
    includeSolar: true,
    includeBattery: false,
    includeRoof: false,
    batteryModel: "",
    batteryPrice: 0,
    batteryCount: 0,
    ...overrides,
  };
}

export const SAMPLES: { name: string; draft: ProposalDraft; options?: Partial<ContractOptions> }[] = [
  { name: "nj-cash-no-battery-no-roof", draft: solarDraft() },
  {
    name: "nj-cash-tesla-x2-roof-all-toggles",
    draft: solarDraft({
      includeBattery: true,
      batteryOffers: {
        franklin: { selected: false, count: 1, capacityKwh: 15, price: BATTERY_EACH_PRICE },
        tesla: { selected: true, count: 2, capacityKwh: 27, price: 2 * BATTERY_EACH_PRICE },
        enphase: { selected: false, count: 1, capacityKwh: 10, price: BATTERY_EACH_PRICE },
      },
      includeRoof: true,
      slopedAreaSqFt: 2400,
      flatSqFt: 0,
      roofPricePerSq: 777,
      roofWastePercent: 15,
      flatRoofAdderPerSq: 1000,
      includeRoofDumpster: false,
      roofDumpsterPrice: 600,
      roofUpsells: { ...ROOF_UPSELL_DEFAULTS, extraPlywood: true, extraLayer: true, velux: true, gutters: true, gutterGuards: true },
    }),
  },
  {
    name: "pa-cash-roof-no-battery",
    draft: solarDraft({
      clientName: "Sample Customer PA",
      address: "112 Example Road, Wayne, PA 19087",
      zip: "19087",
      state: "PA",
      moduleCount: 15,
      inverterCount: 15,
      systemKw: 6.9,
      cashLoanPricePerWatt: 2.49,
      includeRoof: true,
      slopedAreaSqFt: 1800,
      flatSqFt: 120,
      roofPricePerSq: 777,
      roofWastePercent: 15,
      flatRoofAdderPerSq: 1000,
      includeRoofDumpster: true,
      roofDumpsterPrice: 600,
    }),
  },
];

function plan(sample: (typeof SAMPLES)[number]) {
  return planContract(sample.draft, { ...defaultContractOptions(sample.draft), ...sample.options });
}

test("NJ cash, no battery, no roof: total and milestones match the solar price", () => {
  const result = plan(SAMPLES[0]);
  assert.equal(result.ok, true, result.ok ? "" : result.errors.join("; "));
  if (!result.ok) return;
  assert.equal(result.plan.total, 27402.2);
  assert.deepEqual(result.plan.milestones.map((row) => row.amount), [500, 22902.2, 3000, 1000]);
  assert.equal(result.plan.fields["TOTAL PRICE"], "$27,402.20");
  assert.equal(result.plan.fields.Inverters, "Enphase Energy IQ8X-80-M-DOM-US with 25 year Manufacturer Warranty");
  assert.equal(result.plan.fields["Panel Qty"], "(23)");
  assert.equal(result.plan.fields.Text2, "14 Example Lane");
  assert.equal(result.plan.fields.Text3, "Hopewell Township, NJ 08560");
  assert.equal(result.plan.roofModule, null);
  assert.equal(result.plan.fields.Text17, undefined);
});

test("battery and roof go into the total and rows 5 to 7, with no double count", () => {
  const sample = SAMPLES[1];
  const result = plan(sample);
  assert.equal(result.ok, true, result.ok ? "" : result.errors.join("; "));
  if (!result.ok) return;
  const roof = quoteRoof(sample.draft).total;
  assert.equal(result.plan.batteryDollars, 27554);
  assert.equal(result.plan.roofDollars, roof);
  assert.equal(result.plan.total, Math.round((27402.2 + 27554 + roof) * 100) / 100);
  assert.equal(result.plan.milestones[1].amount, 22902.2);
  assert.deepEqual(result.plan.milestones.slice(4).map((row) => row.event), [
    "Battery Materials Payment",
    "Battery Installation Payment",
    "Roof Completion Payment",
  ]);
  assert.equal(result.plan.fields.Text17, "$ 13,777.00");
  assert.equal(result.plan.fields.Text18, "$ 13,777.00");
  assert.equal(result.plan.fields.Text43, "Due upon completion of roof installation");
  assert.equal(result.plan.fields.Text41, undefined, "battery description is a placeholder and stays blank");
  const bullets = result.plan.roofModule?.bullets.join("\n") ?? "";
  assert.match(bullets, /up to 4 sheets included, after 4 sheets each additional sheet is \$125\.00 per sheet/);
  assert.match(bullets, /additional \$1,500\.00\./);
  assert.match(bullets, /\$2,200\.00 each installed/);
  assert.match(bullets, /\$14\.00 per linear feet for 5 inch gutters \(with guards additional \$6\.00 per Linear foot\)/);
  assert.match(bullets, /new agreement for \$600\.00 less/);
  assert.doesNotMatch(bullets, /\.\./);
});

test("toggles off leave the upsell sentences out; PSS-managed dumpster omits the dumpster bullet", () => {
  const result = plan(SAMPLES[2]);
  assert.equal(result.ok, true, result.ok ? "" : result.errors.join("; "));
  if (!result.ok) return;
  const bullets = result.plan.roofModule?.bullets ?? [];
  assert.ok(bullets.includes("Replacement plywood as needed up to 4 sheets included"));
  assert.ok(bullets.includes("Includes removal and disposal of one layer of shingles"));
  assert.ok(bullets.includes("Existing Gutters will be left as-is the day of the installation."));
  assert.ok(!bullets.some((bullet) => /dumpster|Velux|\$/.test(bullet)));
  assert.equal(result.plan.milestones.length, 5);
  assert.equal(result.plan.fields.Text8, "Roof Completion Payment");
});

test("loan, ESA and missing states are blocked", () => {
  const draft = SAMPLES[0].draft;
  const base = defaultContractOptions(draft);
  for (const finance of ["loan", "esa"] as const) {
    const result = planContract(draft, { ...base, finance });
    assert.equal(result.ok, false);
  }
  assert.equal(planContract({ ...draft, state: "FL" }, defaultContractOptions({ ...draft, state: "FL" })).ok, false);
  const upsellNoPrice = planContract(
    { ...SAMPLES[2].draft, roofUpsells: { ...ROOF_UPSELL_DEFAULTS, velux: true, veluxPrice: 0 } },
    defaultContractOptions(SAMPLES[2].draft),
  );
  assert.equal(upsellNoPrice.ok, false);
});

test("renders filled PDFs; roof pages slide in after page 2", async () => {
  const outDir = process.env.CONTRACT_SAMPLES_DIR;
  if (outDir) mkdirSync(outDir, { recursive: true });
  for (const sample of SAMPLES) {
    const result = plan(sample);
    assert.equal(result.ok, true);
    if (!result.ok) continue;
    const bytes = await renderContractPdf(result.plan, templateBytes(result.plan.state));
    const doc = await PDFDocument.load(bytes);
    const fieldNames = doc.getForm().getFields().map((field) => field.getName());
    assert.ok(fieldNames.includes("Panel Qty") && fieldNames.includes("Inverter Qty") && !fieldNames.includes("Text6"));
    assert.ok(fieldNames.includes("Start Date") && fieldNames.includes("Finish Date"));
    assert.equal(doc.getForm().getTextField("Text1").getText(), sample.draft.clientName);
    assert.equal(doc.getPageCount() > 10, result.plan.roofModule !== null);
    if (outDir) writeFileSync(outDir + "/" + sample.name + ".pdf", bytes);
  }
});
