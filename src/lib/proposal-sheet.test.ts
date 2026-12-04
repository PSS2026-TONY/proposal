import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatSheetDate,
  parseServiceAccountKey,
  parseSheetLinkColumn,
  parseSpreadsheetId,
  planSheetWrite,
  proposalSheetRow,
  publicProposalLink,
  recordProposalSend,
  sheetAppendRange,
  sheetLinkColumnRange,
  sheetStatusRange,
} from "./proposal-sheet.ts";

const ID = "abcdefghijklmnopqrstuv";
const PEM = "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n";

describe("google sheet config", () => {
  it("reads a spreadsheet id from a URL or a bare id", () => {
    assert.equal(
      parseSpreadsheetId("https://docs.google.com/spreadsheets/d/1AbC-def_1234567890xyz/edit#gid=0"),
      "1AbC-def_1234567890xyz",
    );
    assert.equal(parseSpreadsheetId("  1AbC-def_1234567890xyz  "), "1AbC-def_1234567890xyz");
    assert.equal(
      parseSpreadsheetId(
        "https://docs.google.com/spreadsheets/d/17ROu71s6CSLXd5zWNpH1I1sSsdjF4XWhJFcT9z58byg/edit?usp=sharing",
      ),
      "17ROu71s6CSLXd5zWNpH1I1sSsdjF4XWhJFcT9z58byg",
    );
    assert.equal(parseSpreadsheetId("https://example.com/not-a-sheet"), undefined);
    assert.equal(parseSpreadsheetId(""), undefined);
  });

  it("parses a JSON key and a base64 key, and turns escaped newlines into real ones", () => {
    const json = JSON.stringify({
      client_email: "sheets@example.iam.gserviceaccount.com",
      private_key: PEM,
    });
    const parsed = parseServiceAccountKey(json);
    assert.equal(parsed?.client_email, "sheets@example.iam.gserviceaccount.com");
    assert.equal(
      parsed?.private_key,
      "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----",
    );
    const encoded = Buffer.from(json, "utf8").toString("base64");
    assert.equal(parseServiceAccountKey(encoded)?.client_email, parsed?.client_email);
    assert.equal(parseServiceAccountKey("not-a-key"), null);
    assert.equal(parseServiceAccountKey(undefined), null);
  });

  it("builds a customer row with an id-only production link", () => {
    const row = proposalSheetRow({
      customerName: " James Davis ",
      id: ID,
      preparedBy: " Tony Lostracco ",
      now: new Date("2026-12-03T15:30:00.000Z"),
    });
    assert.deepEqual(row, [
      "James Davis",
      publicProposalLink(ID),
      formatSheetDate(new Date("2026-12-03T15:30:00.000Z")),
      "Tony Lostracco",
      "link only",
    ]);
    assert.equal(row[1], `https://proposals.publicservicesolutions.com/p/${ID}`);
    assert.match(row[2] ?? "", /^2026-12-03T15:30:00.000Z /);
    assert.match(row[2] ?? "", /ET|EST|EDT/);
    assert.equal(sheetAppendRange(undefined), "A1");
    assert.equal(sheetAppendRange(" Sends "), "'Sends'!A1");
    assert.equal(sheetLinkColumnRange("Sends"), "'Sends'!B:B");
    assert.equal(sheetStatusRange(undefined, 2), "E2");
    assert.equal(sheetStatusRange("O'Brien", 4), "'O''Brien'!E4");
  });

  it("keeps one row per share id when Send is followed by Send email", () => {
    const link = publicProposalLink(ID);
    const column = parseSheetLinkColumn({
      range: "Sheet1!B1:B2",
      values: [["Public link"], [link]],
    });
    assert.equal(column.startRow, 1);
    const first = planSheetWrite({ links: [], startRow: 1 }, { customerName: "Mike Emmons", id: ID, preparedBy: "Andrew" });
    assert.equal(first.type, "append");
    if (first.type === "append") assert.equal(first.row[4], "link only");
    const again = planSheetWrite(column, { customerName: "Mike Emmons", id: ID, preparedBy: "Andrew" });
    assert.equal(again.type, "skip");
    const emailed = planSheetWrite(column, {
      customerName: "Someone Else",
      id: ID,
      preparedBy: "Andrew",
      action: "emailed",
    });
    assert.deepEqual(emailed, { type: "update", rowNumber: 2, status: "emailed" });
    const missed = planSheetWrite({ links: ["Public link"], startRow: 1 }, {
      customerName: "Mike Emmons",
      id: ID,
      preparedBy: "Andrew",
      action: "emailed",
    });
    assert.equal(missed.type, "append");
    if (missed.type === "append") assert.equal(missed.row[4], "emailed");
  });

  it("does not throw when the sheet append fails or the env is missing", async () => {
    const errors: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args.map(String).join(" "));
    };
    try {
      await recordProposalSend(
        { customerName: "James Davis", id: ID, preparedBy: "Tony" },
        {},
        async () => {
          throw new Error("should not be called");
        },
      );
      await recordProposalSend(
        { customerName: "James Davis", id: ID, preparedBy: "Tony" },
        {
          GOOGLE_SHEET_URL: "1AbC-def_1234567890xyz",
          GOOGLE_SERVICE_ACCOUNT_KEY: JSON.stringify({
            client_email: "sheets@example.iam.gserviceaccount.com",
            private_key: "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----\n",
          }),
        },
        async () => {
          throw new Error("-----BEGIN PRIVATE KEY-----\nSECRET\n-----END PRIVATE KEY-----");
        },
      );
      let calls = 0;
      await recordProposalSend(
        { customerName: "James Davis", id: ID, preparedBy: "Tony" },
        {
          GOOGLE_SHEET_URL:
            "https://docs.google.com/spreadsheets/d/17ROu71s6CSLXd5zWNpH1I1sSsdjF4XWhJFcT9z58byg/edit?usp=sharing",
        },
        async () => {
          calls += 1;
        },
      );
      assert.equal(calls, 0);
      assert.equal(errors.length, 1);
    } finally {
      console.error = original;
    }
    assert.match(errors[0] ?? "", /sheet log failed/);
    assert.doesNotMatch(errors[0] ?? "", /SECRET/);
  });
});
