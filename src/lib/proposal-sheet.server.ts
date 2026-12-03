import { importPKCS8, SignJWT } from "jose";
import {
  SHEETS_SCOPE,
  recordProposalSend,
  type ProposalSheetEntry,
  type ServiceAccountKey,
} from "@/lib/proposal-sheet";

const TOKEN_URL = "https://oauth2.googleapis.com/token";

let cachedToken: { email: string; token: string; expiresAt: number } | null = null;

export async function logProposalSend(entry: ProposalSheetEntry): Promise<void> {
  await recordProposalSend(entry, process.env, appendProposalRow);
}

async function appendProposalRow(args: {
  spreadsheetId: string;
  range: string;
  account: ServiceAccountKey;
  row: string[];
}): Promise<void> {
  const token = await accessToken(args.account);
  const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(args.spreadsheetId)}/values/${encodeURIComponent(args.range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ values: [args.row] }),
    signal: AbortSignal.timeout(4_000),
  });
  if (!response.ok) {
    throw new Error(`Sheets append failed (${response.status})`);
  }
}

async function accessToken(account: ServiceAccountKey): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.email === account.client_email && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.token;
  }
  const key = await importPKCS8(account.private_key, "RS256");
  const assertion = await new SignJWT({ scope: SHEETS_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience(TOKEN_URL)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    signal: AbortSignal.timeout(4_000),
  });
  if (!response.ok) throw new Error(`Google token request failed (${response.status})`);
  const body = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error("Google token response had no access token");
  cachedToken = {
    email: account.client_email,
    token: body.access_token,
    expiresAt: now + (body.expires_in ?? 3600) * 1000,
  };
  return body.access_token;
}
