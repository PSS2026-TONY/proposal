/** NREL's published demo key. Used only when NREL_API_KEY is not set. */
export function nrelApiKey(env: Record<string, string | undefined> = process.env): string {
  return env.NREL_API_KEY?.trim() || "DEMO_KEY";
}
