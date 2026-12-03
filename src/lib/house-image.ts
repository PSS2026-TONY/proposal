import { createServerFn } from "@tanstack/react-start";

function mapsKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_SOLAR_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
}

function mapsReferer(): string {
  return process.env.GOOGLE_SOLAR_API_REFERER?.trim() || "https://www.publicservicesolar.com/";
}

export const houseImage = createServerFn({ method: "POST" })
  .validator((input: { address: string; zip: string }) => {
    const address = input.address.trim();
    const zip = input.zip.trim();
    if (address.length < 8) throw new Error("Enter a street address first.");
    return { address, zip };
  })
  .handler(async ({ data }): Promise<{ dataUrl: string }> => {
    const key = mapsKey();
    if (key.length < 10) throw new Error("Google Maps is not connected on this site.");
    const query = data.zip && !data.address.includes(data.zip.slice(0, 5))
      ? `${data.address}, ${data.zip}`
      : data.address;
    const params = new URLSearchParams({
      center: query,
      zoom: "20",
      size: "640x400",
      scale: "2",
      maptype: "satellite",
      key,
    });
    const referer = mapsReferer();
    const response = await fetch(`https://maps.googleapis.com/maps/api/staticmap?${params}`, {
      headers: { accept: "image/*", referer, origin: referer.replace(/\/$/, "") },
      signal: AbortSignal.timeout(12_000),
    });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.startsWith("image/")) {
      throw new Error("Google could not show that address.");
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength < 32 || bytes.byteLength > 4_000_000) {
      throw new Error("Google could not show that address.");
    }
    const contentType = type.includes("jpeg") ? "image/jpeg" : type.includes("webp") ? "image/webp" : "image/png";
    return { dataUrl: `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}` };
  });
