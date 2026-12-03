export const SHEET_TIMEOUT_MS = 4_000;
export const PUBLIC_PROPOSAL_ORIGIN = "https://proposals.publicservicesolutions.com";
export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

export type ServiceAccountKey = {
  client_email: string;
  private_key: string;
};

export type ProposalSheetEntry = {
  customerName: string;
  id: string;
  preparedBy: string;
  now?: Date;
};

const SPREADSHEET_ID = /^[a-zA-Z0-9-_]{20,}$/;

export function parseSpreadsheetId(input: string | undefined): string | undefined {
  const trimmed = input?.trim();
  if (!trimmed) return undefined;
  const fromUrl = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (fromUrl?.[1]) return fromUrl[1];
  if (!trimmed.includes("/") && !trimmed.includes(" ") && SPREADSHEET_ID.test(trimmed)) return trimmed;
  return undefined;
}

export function parseServiceAccountKey(raw: string | undefined): ServiceAccountKey | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const jsonText = trimmed.startsWith("{") ? trimmed : decodeKeyText(trimmed);
  if (!jsonText?.trim().startsWith("{")) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText) as unknown;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  const clientEmail = typeof record.client_email === "string" ? record.client_email.trim() : "";
  const privateKey = normalizePrivateKey(typeof record.private_key === "string" ? record.private_key : "");
  if (!clientEmail || !privateKey.includes("BEGIN")) return null;
  return { client_email: clientEmail, private_key: privateKey };
}

export function sheetAppendRange(tab: string | undefined): string {
  const name = tab?.trim();
  if (!name) return "A1";
  return `'${name.replaceAll("'", "''")}'!A1`;
}

export function publicProposalLink(id: string): string {
  return `${PUBLIC_PROPOSAL_ORIGIN}/p/${id}`;
}

export function formatSheetDate(now: Date): string {
  const readable = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(now);
  return `${now.toISOString()} (${readable})`;
}

export function proposalSheetRow(entry: ProposalSheetEntry): string[] {
  const now = entry.now ?? new Date();
  return [entry.customerName.trim(), publicProposalLink(entry.id), formatSheetDate(now), entry.preparedBy.trim()];
}

export function sheetErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : "unknown error";
  return message.replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g, "[redacted]").slice(0, 300);
}

export async function recordProposalSend(
  entry: ProposalSheetEntry,
  env: Record<string, string | undefined>,
  append: (args: {
    spreadsheetId: string;
    range: string;
    account: ServiceAccountKey;
    row: string[];
  }) => Promise<void>,
): Promise<void> {
  const url = env.GOOGLE_SHEET_URL?.trim();
  const key = env.GOOGLE_SERVICE_ACCOUNT_KEY?.trim();
  if (!url || !key) return;
  const spreadsheetId = parseSpreadsheetId(url);
  const account = parseServiceAccountKey(key);
  if (!spreadsheetId || !account) {
    console.error("[proposal] sheet log skipped: GOOGLE_SHEET_URL or GOOGLE_SERVICE_ACCOUNT_KEY could not be parsed");
    return;
  }
  try {
    await withTimeout(
      append({
        spreadsheetId,
        range: sheetAppendRange(env.GOOGLE_SHEET_TAB),
        account,
        row: proposalSheetRow(entry),
      }),
      SHEET_TIMEOUT_MS,
    );
  } catch (error) {
    console.error("[proposal] sheet log failed", sheetErrorText(error));
  }
}

function normalizePrivateKey(value: string): string {
  return value.replace(/\\n/g, "\n").trim();
}

function decodeKeyText(value: string): string | null {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    return Buffer.from(normalized, "base64").toString("utf8");
  } catch {
    return null;
  }
}

function withTimeout(work: Promise<void>, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("sheet log timed out")), ms);
    work.then(
      () => {
        clearTimeout(timer);
        resolve();
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
