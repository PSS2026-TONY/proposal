export const SHEET_TIMEOUT_MS = 4_000;
export const PUBLIC_PROPOSAL_ORIGIN = "https://proposals.publicservicesolutions.com";
export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

export type ServiceAccountKey = {
  client_email: string;
  private_key: string;
};

export type ProposalSheetAction = "link-only" | "emailed";

export type ProposalSheetEntry = {
  customerName: string;
  id: string;
  preparedBy: string;
  /** Send records "link only". A later email updates that same row to "emailed". */
  action?: ProposalSheetAction;
  now?: Date;
};

export type SheetPlan =
  | { type: "skip" }
  | { type: "append"; row: string[] }
  | { type: "update"; rowNumber: number; status: "emailed" };

export type SheetLinkColumn = {
  links: string[];
  startRow: number;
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

export function sheetLinkColumnRange(tab: string | undefined): string {
  return sheetColumnRange(tab, "B");
}

export function sheetStatusRange(tab: string | undefined, rowNumber: number): string {
  const cell = `E${rowNumber}`;
  const name = tab?.trim();
  if (!name) return cell;
  return `'${name.replaceAll("'", "''")}'!${cell}`;
}

function sheetColumnRange(tab: string | undefined, column: string): string {
  const name = tab?.trim();
  if (!name) return `${column}:${column}`;
  return `'${name.replaceAll("'", "''")}'!${column}:${column}`;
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
  return [
    entry.customerName.trim(),
    publicProposalLink(entry.id),
    formatSheetDate(now),
    entry.preparedBy.trim(),
    entry.action === "emailed" ? "emailed" : "link only",
  ];
}

/** First row of a values.get range. A bare `B:B` range starts at row 1. */
export function sheetStartRow(range: string | undefined): number {
  if (!range) return 1;
  const match = range.match(/[A-Za-z](\d+)/);
  if (!match?.[1]) return 1;
  const row = Number(match[1]);
  return Number.isInteger(row) && row > 0 ? row : 1;
}

export function parseSheetLinkColumn(body: unknown): SheetLinkColumn {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { links: [], startRow: 1 };
  const record = body as { values?: unknown; range?: unknown };
  const values = Array.isArray(record.values) ? record.values : [];
  const links = values.map((row) => (Array.isArray(row) && typeof row[0] === "string" ? row[0] : ""));
  const range = typeof record.range === "string" ? record.range : undefined;
  return { links, startRow: sheetStartRow(range) };
}

/**
 * One row per share id. Send appends "link only" when the link is new and
 * does nothing when that link is already logged. Send email updates the
 * existing row to "emailed", or appends a single emailed row if Send never logged.
 */
export function planSheetWrite(column: SheetLinkColumn, entry: ProposalSheetEntry): SheetPlan {
  const link = publicProposalLink(entry.id);
  const index = column.links.findIndex((cell) => cell.trim() === link);
  if (index === -1) return { type: "append", row: proposalSheetRow(entry) };
  if (entry.action === "emailed") {
    return { type: "update", rowNumber: column.startRow + index, status: "emailed" };
  }
  return { type: "skip" };
}

export function sheetErrorText(error: unknown): string {
  const message = error instanceof Error ? error.message : "unknown error";
  return message.replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g, "[redacted]").slice(0, 300);
}

export type SheetWriterArgs = {
  spreadsheetId: string;
  tab: string | undefined;
  account: ServiceAccountKey;
  entry: ProposalSheetEntry;
};

export async function recordProposalSend(
  entry: ProposalSheetEntry,
  env: Record<string, string | undefined>,
  write: (args: SheetWriterArgs) => Promise<void>,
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
      write({
        spreadsheetId,
        tab: env.GOOGLE_SHEET_TAB,
        account,
        entry,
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
