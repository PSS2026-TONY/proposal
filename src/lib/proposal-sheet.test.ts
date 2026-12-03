import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatSheetDate,
  parseServiceAccountKey,
  parseSpreadsheetId,
  proposalSheetRow,
  publicProposalLink,
  recordProposalSend,
  sheetAppendRange,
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
    ]);
    assert.equal(row[1], `https://proposals.publicservicesolutions.com/p/${ID}`);
    assert.match(row[2] ?? "", /^2026-12-03T15:30:00.000Z /);
    assert.match(row[2] ?? "", /ET|EST|EDT/);
    assert.equal(sheetAppendRange(undefined), "A1");
    assert.equal(sheetAppendRange(" Sends "), "'Sends'!A1");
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
