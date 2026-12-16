/** Roof measurements and GAF pricing, matching the Public Service calculator. */

export const M2_TO_SQFT = 10.76391041671;
/** Pitch under this (degrees) counts as flat / low-slope. */
export const FLAT_ROOF_PITCH_DEG = 15;
export const ROOF_PRICE_PER_SQ = 777;
export const ROOF_WASTE_PERCENT = 15;
export const FLAT_ROOF_ADDER_PER_SQ = 1000;
export const ROOF_DUMPSTER_PRICE = 600;

export const GAF_ROOF_MATERIALS = [
  "GAF Timberline HDZ Shingle",
  "GAF Deck Armor – Underlayment",
  "GAF StormGuard Ice and Water Shield",
  "GAF Weather Blocker Starter Strip",
  "GAF Seal-A-Ridge Hip and Ridge Cap Shingles",
  "GAF Snow Country Ridge Vent",
  "Step flashing, drip edge, and vent pipe flashing",
] as const;

export type RoofMeasurement = {
  wholeRoofSqFt: number;
  slopedAreaSqFt: number;
  flatSqFt: number;
  segmentCount: number;
};

export type RoofQuoteInput = {
  slopedAreaSqFt: number;
  flatSqFt: number;
  roofPricePerSq: number;
  roofWastePercent: number;
  flatRoofAdderPerSq: number;
  includeRoofDumpster: boolean;
  roofDumpsterPrice: number;
};

export type RoofQuote = {
  slopedSquares: number;
  flatSquares: number;
  systemAmount: number;
  dumpsterAmount: number;
  total: number;
};

function money(value: number): number {
  return Math.round(value * 100) / 100;
}

function sqFt(meters: number): number {
  return Math.round(meters * M2_TO_SQFT);
}

export function roofFieldsFromInsights(data: unknown): RoofMeasurement | null {
  if (!data || typeof data !== "object") return null;
  const solar = (data as { solarPotential?: unknown }).solarPotential;
  if (!solar || typeof solar !== "object") return null;
  const potential = solar as {
    wholeRoofStats?: { areaMeters2?: unknown };
    roofSegmentStats?: unknown;
  };
  const wholeMeters = Number(potential.wholeRoofStats?.areaMeters2);
  const rawSegments = Array.isArray(potential.roofSegmentStats) ? potential.roofSegmentStats : [];
  let slopedMeters = 0;
  let flatMeters = 0;
  let segmentCount = 0;
  for (const raw of rawSegments) {
    if (!raw || typeof raw !== "object") continue;
    const segment = raw as { pitchDegrees?: unknown; stats?: { areaMeters2?: unknown } };
    const area = Number(segment.stats?.areaMeters2);
    if (!Number.isFinite(area) || area <= 0) continue;
    const pitch = Number(segment.pitchDegrees ?? 0);
    segmentCount += 1;
    if (!Number.isFinite(pitch) || pitch < FLAT_ROOF_PITCH_DEG) flatMeters += area;
    else slopedMeters += area;
  }
  if (!(Number.isFinite(wholeMeters) && wholeMeters > 0) && segmentCount === 0) return null;
  return {
    wholeRoofSqFt: Number.isFinite(wholeMeters) && wholeMeters > 0 ? sqFt(wholeMeters) : 0,
    slopedAreaSqFt: segmentCount ? sqFt(slopedMeters) : 0,
    flatSqFt: segmentCount ? sqFt(flatMeters) : 0,
    segmentCount,
  };
}

/** Squares include waste. A square is 100 sq ft. Flat roofs add the calculator's per-square adder. */
export function quoteRoof(input: RoofQuoteInput): RoofQuote {
  const waste = 1 + (Number.isFinite(input.roofWastePercent) ? input.roofWastePercent : ROOF_WASTE_PERCENT) / 100;
  const price = Number.isFinite(input.roofPricePerSq) ? input.roofPricePerSq : ROOF_PRICE_PER_SQ;
  const adder = Number.isFinite(input.flatRoofAdderPerSq) ? input.flatRoofAdderPerSq : FLAT_ROOF_ADDER_PER_SQ;
  const slopedSquares = (Math.max(0, input.slopedAreaSqFt) * waste) / 100;
  const flatSquares = (Math.max(0, input.flatSqFt) * waste) / 100;
  const systemAmount = money(slopedSquares * price + flatSquares * price + flatSquares * adder);
  const dumpsterAmount = input.includeRoofDumpster
    ? money(Number.isFinite(input.roofDumpsterPrice) ? input.roofDumpsterPrice : ROOF_DUMPSTER_PRICE)
    : 0;
  return {
    slopedSquares,
    flatSquares,
    systemAmount,
    dumpsterAmount,
    total: money(systemAmount + dumpsterAmount),
  };
}

/** Whole roof shown on the proposal and in the calculator: sloped + flat. Old saves that only stored a whole roof keep it. */
export function wholeRoofSqFt(draft: { wholeRoofSqFt: number; slopedAreaSqFt: number; flatSqFt: number }): number {
  const parts = Math.max(0, draft.slopedAreaSqFt || 0) + Math.max(0, draft.flatSqFt || 0);
  return parts > 0 ? parts : draft.wholeRoofSqFt || 0;
}
