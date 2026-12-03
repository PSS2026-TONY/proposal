import { createServerFn } from "@tanstack/react-start";
import { roofFieldsFromInsights, type RoofMeasurement } from "@/lib/roof-quote";

const SOLAR_ENDPOINT = "https://solar.googleapis.com/v1/buildingInsights:findClosest";

function solarKey(): string {
  return (
    process.env.GOOGLE_SOLAR_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
}

function solarReferer(): string {
  return process.env.GOOGLE_SOLAR_API_REFERER?.trim() || "https://www.publicservicesolar.com/";
}

async function geocodeCensus(query: string): Promise<{ lat: number; lon: number } | null> {
  const url = new URL("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress");
  url.searchParams.set("address", query);
  url.searchParams.set("benchmark", "Public_AR_Current");
  url.searchParams.set("format", "json");
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "PublicServiceSolar/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    result?: { addressMatches?: { coordinates?: { x?: number; y?: number } }[] };
  };
  const point = body.result?.addressMatches?.[0]?.coordinates;
  const lat = Number(point?.y);
  const lon = Number(point?.x);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

async function geocodeZip(zip: string): Promise<{ lat: number; lon: number } | null> {
  if (!/^\d{5}/.test(zip)) return null;
  const response = await fetch(`https://api.zippopotam.us/us/${zip.slice(0, 5)}`, {
    headers: { accept: "application/json", "user-agent": "PublicServiceSolar/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { places?: { latitude?: string; longitude?: string }[] };
  const place = body.places?.[0];
  const lat = Number(place?.latitude);
  const lon = Number(place?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

async function buildingInsights(lat: number, lon: number, key: string, withQuality: boolean): Promise<unknown | null> {
  const params = new URLSearchParams({
    "location.latitude": String(lat),
    "location.longitude": String(lon),
    key,
  });
  if (withQuality) params.set("requiredQuality", "MEDIUM");
  const referer = solarReferer();
  const response = await fetch(`${SOLAR_ENDPOINT}?${params}`, {
    headers: {
      accept: "application/json",
      referer,
      origin: referer.replace(/\/$/, ""),
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) return null;
  return response.json();
}

export const measureRoof = createServerFn({ method: "POST" })
  .validator((input: { address: string; zip: string }) => {
    const address = input.address.trim();
    const zip = input.zip.trim();
    if (address.length < 8 && !/^\d{5}/.test(zip)) {
      throw new Error("Enter a street address first.");
    }
    return { address, zip };
  })
  .handler(async ({ data }): Promise<RoofMeasurement> => {
    const key = solarKey();
    if (key.length < 10) {
      throw new Error("Google Solar is not connected on this site.");
    }
    const query = data.zip && !data.address.includes(data.zip.slice(0, 5))
      ? `${data.address} ${data.zip}`.trim()
      : data.address;
    const point = (query.length >= 8 ? await geocodeCensus(query) : null) ?? (await geocodeZip(data.zip));
    if (!point) throw new Error("Could not find that address.");
    const payload =
      (await buildingInsights(point.lat, point.lon, key, true)) ??
      (await buildingInsights(point.lat, point.lon, key, false));
    const roof = payload ? roofFieldsFromInsights(payload) : null;
    if (!roof) throw new Error("No roof imagery for that address.");
    return roof;
  });
