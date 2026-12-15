/**
 * Optional roof upsells offered in the contract's roof module. They are offers
 * the customer may take later, so they do not change the roof price. When a
 * toggle is off its sentence is left out of the contract entirely.
 */
export type RoofUpsells = {
  extraPlywood: boolean;
  plywoodExtraSheetPrice: number;
  extraLayer: boolean;
  extraLayerPrice: number;
  velux: boolean;
  veluxPrice: number;
  gutters: boolean;
  gutterPricePerLf: number;
  gutterGuards: boolean;
  gutterGuardPricePerLf: number;
};

/** Defaults set Dec 15, 2026. Gutters and guards were $17 and $9 per LF in ROOF_ONLY.pdf. */
export const ROOF_UPSELL_DEFAULTS: RoofUpsells = {
  extraPlywood: false,
  plywoodExtraSheetPrice: 125,
  extraLayer: false,
  extraLayerPrice: 1500,
  velux: false,
  veluxPrice: 2200,
  gutters: false,
  gutterPricePerLf: 14,
  gutterGuards: false,
  gutterGuardPricePerLf: 6,
};

function price(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** Saved drafts from before this field get the defaults. */
export function roofUpsellsFor(draft: { roofUpsells?: Partial<RoofUpsells> | null }): RoofUpsells {
  const saved = draft.roofUpsells ?? {};
  const d = ROOF_UPSELL_DEFAULTS;
  return {
    extraPlywood: saved.extraPlywood === true,
    plywoodExtraSheetPrice: price(saved.plywoodExtraSheetPrice, d.plywoodExtraSheetPrice),
    extraLayer: saved.extraLayer === true,
    extraLayerPrice: price(saved.extraLayerPrice, d.extraLayerPrice),
    velux: saved.velux === true,
    veluxPrice: price(saved.veluxPrice, d.veluxPrice),
    gutters: saved.gutters === true,
    gutterPricePerLf: price(saved.gutterPricePerLf, d.gutterPricePerLf),
    gutterGuards: saved.gutters === true && saved.gutterGuards === true,
    gutterGuardPricePerLf: price(saved.gutterGuardPricePerLf, d.gutterGuardPricePerLf),
  };
}
