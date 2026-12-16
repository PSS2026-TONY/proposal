import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { test } from "node:test";
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import {
  BATTERY_BRANDS,
  BATTERY_EACH_PRICE,
  batteryCountPatch,
  batteryOfferDollars,
  batteryOfferTotal,
  blankDraft,
  type BatteryOffers,
  emptyBatteryOffers,
  priceLines,
  type ProposalDraft,
} from "../proposal-model.ts";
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
        tesla: { selected: true, count: 2, capacityKwh: 27, price: BATTERY_EACH_PRICE, additionalPrice: 10000 },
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
  assert.equal(result.plan.batteryDollars, 23777);
  assert.equal(result.plan.roofDollars, roof);
  assert.equal(result.plan.total, Math.round((27402.2 + 23777 + roof) * 100) / 100);
  assert.equal(result.plan.milestones[1].amount, 22902.2);
  assert.deepEqual(result.plan.milestones.slice(4).map((row) => row.event), [
    "Battery Materials Payment",
    "Battery Installation Payment",
    "Roof Completion Payment",
  ]);
  assert.deepEqual(result.plan.milestones.slice(4).map((row) => row.amount), [
    21777,
    2000,
    roof,
  ]);
  assert.equal(result.plan.fields.Text17, "$ 21,777.00");
  assert.equal(result.plan.fields.Text18, "$ 2,000.00");
  assert.deepEqual(result.plan.warnings, []);
  assert.equal(result.plan.fields.Text43, "Due upon completion of roof installation");
  assert.equal(result.plan.fields.Text41, undefined, "battery description is a placeholder and stays blank");
  const bullets = result.plan.roofModule?.bullets.join("\n") ?? "";
  assert.match(bullets, /up to 4 sheets Included after that \$125\.00 per sheet/);
  assert.match(bullets, /additional \$1,500\.00\./);
  assert.match(bullets, /\$2,200\.00 each installed/);
  assert.match(bullets, /\$14\.00 per linear feet for 5 inch gutters \(with guards additional \$6\.00 per Linear foot\)/);
  assert.match(bullets, /new agreement for \$600\.00 less/);
  assert.match(bullets, /updated specific pricing\.\./, "source double period kept verbatim");
});

test("toggles off leave the upsell sentences out; PSS-managed dumpster omits the dumpster bullet", () => {
  const result = plan(SAMPLES[2]);
  assert.equal(result.ok, true, result.ok ? "" : result.errors.join("; "));
  if (!result.ok) return;
  const bullets = result.plan.roofModule?.bullets ?? [];
  assert.ok(bullets.includes("Replacement plywood as needed up to 4 sheets Included"));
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

const sumRows = (rows: { amount: number }[]) => Math.round(rows.reduce((acc, row) => acc + row.amount, 0) * 100) / 100;

test("page 9 rows add up to TOTAL PRICE in all three samples, NJ and PA", () => {
  for (const sample of SAMPLES) {
    const result = plan(sample);
    assert.equal(result.ok, true, result.ok ? "" : result.errors.join("; "));
    if (!result.ok) continue;
    assert.equal(sumRows(result.plan.milestones), result.plan.total, sample.name);
  }
});

test("battery installation is a flat 2000 for every brand and count; battery materials is the rest", () => {
  for (const brand of ["tesla", "franklin", "enphase"] as const) {
    for (const count of [1, 2, 3]) {
      const base = SAMPLES[0].draft;
      const offers: BatteryOffers = emptyBatteryOffers();
      offers[brand] = { ...offers[brand], selected: true, count, price: BATTERY_EACH_PRICE, additionalPrice: 10000 };
      const draft = { ...base, includeBattery: true, batteryOffers: offers };
      const result = planContract(draft, { ...defaultContractOptions(draft), batteryBrand: brand, batteryCount: count });
      assert.equal(result.ok, true, result.ok ? "" : result.errors.join("; "));
      if (!result.ok) continue;
      const rows = result.plan.milestones;
      const batteryTotal = BATTERY_EACH_PRICE + 10000 * (count - 1);
      assert.equal(result.plan.batteryDollars, batteryTotal, brand + " x" + count);
      assert.equal(rows[4].amount, batteryTotal - 2000);
      assert.equal(rows[5].amount, 2000);
      assert.equal(rows[1].amount, 22902.2);
      assert.equal(sumRows(rows), result.plan.total);
    }
  }
});

test("negative Materials is clamped to 0 with a warning; battery under 2000 clamps battery materials", () => {
  const draft = SAMPLES[0].draft;
  const clamped = planContract(draft, { ...defaultContractOptions(draft), deposit: 30000 });
  assert.equal(clamped.ok, true, clamped.ok ? "" : clamped.errors.join("; "));
  if (clamped.ok) {
    assert.equal(clamped.plan.milestones[1].amount, 0);
    assert.ok(clamped.plan.warnings.some((w) => w.includes("set to $0.00")));
  }
  const small = SAMPLES[1];
  const offers = { ...small.draft.batteryOffers! };
  offers.tesla = { ...offers.tesla, price: 1500, additionalPrice: 0 };
  const result = planContract({ ...small.draft, batteryOffers: offers }, { ...defaultContractOptions(small.draft), batteryCount: 2 });
  assert.equal(result.ok, true, result.ok ? "" : result.errors.join("; "));
  if (result.ok) {
    assert.equal(result.plan.milestones[4].amount, 0);
    assert.equal(result.plan.milestones[5].amount, 2000);
    assert.ok(result.plan.warnings.some((w) => w.includes("under the flat")));
    assert.equal(sumRows(result.plan.milestones), result.plan.total);
  }
});

test("per-battery pricing: Tesla x1 13777, x2 23777, x3 33777; per-battery math", () => {
  const sample = SAMPLES[1];
  const expected: Record<number, [number, number]> = { 1: [13777, 11777], 2: [23777, 21777], 3: [33777, 31777] };
  for (const count of [1, 2, 3]) {
    for (const legacy of [false]) {
      const offers = { ...sample.draft.batteryOffers! };
      offers.tesla = { selected: true, count, capacityKwh: 13.5 * count, price: BATTERY_EACH_PRICE, ...(legacy ? {} : { additionalPrice: 10000 }) };
      const draft = { ...sample.draft, batteryOffers: offers };
      const result = planContract(draft, { ...defaultContractOptions(draft), batteryCount: count });
      assert.equal(result.ok, true, result.ok ? "" : result.errors.join("; "));
      if (!result.ok) continue;
      const [total, materials] = expected[count];
      assert.equal(result.plan.batteryDollars, total);
      assert.equal(result.plan.milestones[4].amount, materials);
      assert.equal(result.plan.milestones[5].amount, 2000);
      assert.equal(result.plan.total, Math.round((27402.2 + total + result.plan.roofDollars) * 100) / 100);
      assert.equal(sumRows(result.plan.milestones), result.plan.total);
    }
  }
});

test("a custom additional battery price is used", () => {
  const sample = SAMPLES[1];
  const offers = { ...sample.draft.batteryOffers! };
  offers.tesla = { ...offers.tesla, count: 3, additionalPrice: 9000 };
  const draft = { ...sample.draft, batteryOffers: offers };
  const result = planContract(draft, { ...defaultContractOptions(draft), batteryCount: 3 });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.plan.batteryDollars, 13777 + 18000);
});

test("changing the battery count never resets the first battery price", () => {
  for (const brand of BATTERY_BRANDS) {
    const offers = emptyBatteryOffers();
    const first = { ...offers[brand.id], selected: true, price: 15000 };
    for (const count of [2, 3, 1, 3]) {
      const patch = batteryCountPatch(brand, first, count);
      assert.equal(patch.price, undefined, "count change must not carry a price");
      assert.equal(patch.count, count);
      Object.assign(first, patch);
    }
    assert.equal(first.price, 15000);
    assert.equal(batteryOfferTotal(brand, first), 15000 + 10000 * 2);
  }
});

test("proposal battery lines use the same total as the contract", () => {
  const sample = SAMPLES[1];
  const lines = priceLines(sample.draft).filter((line) => line.label.startsWith("Tesla"));
  assert.equal(lines.length, 1);
  assert.equal(lines[0].amount, 23777);
  assert.equal(batteryOfferDollars(sample.draft), 23777);
  const contract = planContract(sample.draft, defaultContractOptions(sample.draft));
  assert.equal(contract.ok && contract.plan.batteryDollars, 23777);
});

test("an offer saved with the old single price keeps its stored total on the proposal and contract", () => {
  const sample = SAMPLES[1];
  const legacyOffers = { ...sample.draft.batteryOffers! };
  legacyOffers.tesla = { selected: true, count: 2, capacityKwh: 27, price: 27554 };
  const draft = { ...sample.draft, batteryOffers: legacyOffers };
  assert.equal(batteryOfferDollars(draft), 27554);
  const contract = planContract(draft, defaultContractOptions(draft));
  assert.equal(contract.ok && contract.plan.batteryDollars, 27554);
  // Editing the count switches it to per-battery pricing and returns an auto-priced first price to one battery.
  const brand = BATTERY_BRANDS.find((item) => item.id === "tesla")!;
  const patch = batteryCountPatch(brand, legacyOffers.tesla, 3);
  assert.equal(patch.price, BATTERY_EACH_PRICE);
  assert.equal(patch.additionalPrice, 10000);
});

function pageContentText(doc: PDFDocument, pageIndex: number): string {
  const contents = doc.getPages()[pageIndex].node.Contents();
  const refs = contents && "asArray" in contents ? (contents as any).asArray() : [contents];
  void PDFName;
  return refs
    .map((ref: any) => {
      const stream = doc.context.lookup(ref);
      return stream instanceof PDFRawStream ? new TextDecoder("latin1").decode(decodePDFRawStream(stream).decode()) : "";
    })
    .join("\n");
}

// Template fonts are Identity-H with glyph code = char code - 0x1F.
function glyphHex(text: string): string {
  return [...text].map((c) => (c.charCodeAt(0) - 0x1f).toString(16).padStart(4, "0")).join("");
}

test("the templates carry no Permits, Inspections, Interconnection, PTO, and Third-Party Delay section", async () => {
  for (const state of ["NJ", "PA"] as const) {
    const doc = await PDFDocument.load(templateBytes(state));
    const page7 = pageContentText(doc, 6).toLowerCase();
    const hex = page7.replace(/[^0-9a-f]/g, "");
    for (const word of ["Third-Party", "Interconnection", "permission-to-operate"]) {
      assert.ok(!hex.includes(glyphHex(word.toLowerCase())) && !hex.includes(glyphHex(word)), state + " page 7 still has " + word);
    }
    const kept = hex.includes(glyphHex("Installation Begins"));
    assert.ok(kept, state + " page 7 lost the Installation Begins definition");
  }
});
