import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  quoteRoof,
  roofFieldsFromInsights,
  ROOF_DUMPSTER_PRICE,
  ROOF_PRICE_PER_SQ,
} from "./roof-quote.ts";

describe("roof quote", () => {
  it("prices sloped area per square with waste and the dumpster", () => {
    const quote = quoteRoof({
      slopedAreaSqFt: 2000,
      flatSqFt: 0,
      roofPricePerSq: ROOF_PRICE_PER_SQ,
      roofWastePercent: 15,
      flatRoofAdderPerSq: 1000,
      includeRoofDumpster: true,
      roofDumpsterPrice: ROOF_DUMPSTER_PRICE,
    });
    assert.equal(quote.slopedSquares, 23);
    assert.equal(quote.systemAmount, 23 * 777);
    assert.equal(quote.total, 23 * 777 + 600);
  });

  it("adds the flat-roof adder on top of the price per square", () => {
    const quote = quoteRoof({
      slopedAreaSqFt: 0,
      flatSqFt: 1000,
      roofPricePerSq: 777,
      roofWastePercent: 15,
      flatRoofAdderPerSq: 1000,
      includeRoofDumpster: false,
      roofDumpsterPrice: 600,
    });
    assert.equal(quote.flatSquares, 11.5);
    assert.equal(quote.dumpsterAmount, 0);
    assert.equal(quote.systemAmount, Math.round((11.5 * 777 + 11.5 * 1000) * 100) / 100);
  });

  it("reads whole, sloped, flat, and segment count from Solar API insights", () => {
    const roof = roofFieldsFromInsights({
      solarPotential: {
        wholeRoofStats: { areaMeters2: 100 },
        roofSegmentStats: [
          { pitchDegrees: 25, stats: { areaMeters2: 70 } },
          { pitchDegrees: 5, stats: { areaMeters2: 30 } },
        ],
      },
    });
    assert.equal(roof?.wholeRoofSqFt, 1076);
    assert.equal(roof?.slopedAreaSqFt, 753);
    assert.equal(roof?.flatSqFt, 323);
    assert.equal(roof?.segmentCount, 2);
  });
});
