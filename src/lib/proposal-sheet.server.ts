import { importPKCS8, SignJWT } from "jose";
import {
  SHEETS_SCOPE,
  parseSheetLinkColumn,
  planSheetWrite,
  recordProposalSend,
  sheetAppendRange,
  sheetLinkColumnRange,
  sheetStatusRange,
  type ProposalSheetEntry,
  type ServiceAccountKey,
  type SheetWriterArgs,
} from "@/lib/proposal-sheet";

const TOKEN_URL = "https://oauth2.googleapis.com/token";

let cachedToken: { email: string; token: string; expiresAt: number } | null = null;

export async function logProposalSend(entry: ProposalSheetEntry): Promise<void> {
  await recordProposalSend(entry, process.env, writeProposalRow);
}

async function writeProposalRow(args: SheetWriterArgs): Promise<void> {
  const token = await accessToken(args.account);
  const listed = await sheetsRequest(
    valuesUrl(args.spreadsheetId, sheetLinkColumnRange(args.tab), ""),
    token,
    "GET",
  );
  const plan = planSheetWrite(parseSheetLinkColumn(listed), args.entry);
  if (plan.type === "skip") return;
  if (plan.type === "append") {
    await sheetsRequest(
      valuesUrl(
        args.spreadsheetId,
        sheetAppendRange(args.tab),
        ":append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS",
      ),
      token,
      "POST",
      { values: [plan.row] },
    );
    return;
  }
  await sheetsRequest(
    valuesUrl(
      args.spreadsheetId,
      sheetStatusRange(args.tab, plan.rowNumber),
      "?valueInputOption=USER_ENTERED",
    ),
    token,
    "PUT",
    { values: [[plan.status]] },
  );
}

async function sheetsRequest(
  url: string,
  token: string,
  method: "GET" | "POST" | "PUT",
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(url, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(4_000),
  });
  if (!response.ok) throw new Error(`Sheets request failed (${response.status})`);
  if (method === "GET") return response.json();
  return undefined;
}

function valuesUrl(spreadsheetId: string, range: string, suffix: string): string {
  return `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}${suffix}`;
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
