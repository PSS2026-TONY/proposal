import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  legacyProposalLocations,
  parseProposalPointer,
  proposalLocations,
  proposalPointerPath,
  proposalStorageKey,
  sanitizeCustomerName,
} from "./proposal-blob-paths.ts";

const ID = "abcdefghijklmnopqrstuv";

describe("proposal blob pathnames", () => {
  it("names new saves with the customer and the id", () => {
    const locations = proposalLocations("James Davis", ID);
    assert.equal(locations.jsonPath, `proposals/James Davis_${ID}/proposal.json`);
    assert.equal(locations.roofPath, `proposals/James Davis_${ID}/roof`);
    assert.equal(proposalPointerPath(ID), `proposals/by-id/${ID}`);
  });

  it("keeps the old id-only paths for blobs saved before named folders", () => {
    assert.deepEqual(legacyProposalLocations(ID), {
      jsonPath: `proposals/${ID}/proposal.json`,
      roofPath: `proposals/${ID}/roof`,
    });
  });

  it("strips slashes and control characters and falls back when the name is empty", () => {
    assert.equal(sanitizeCustomerName("Jane/Doe\\Smith"), "JaneDoeSmith");
    assert.equal(sanitizeCustomerName("Ann\u0000 Lee"), "Ann Lee");
    assert.equal(sanitizeCustomerName("  "), "");
    assert.equal(proposalStorageKey("  ../etc/passwd  ", ID), `etcpasswd_${ID}`);
    assert.equal(proposalStorageKey("***", ID), ID);
    assert.equal(proposalLocations("", ID).jsonPath, `proposals/${ID}/proposal.json`);
  });

  it("limits the name length and accepts a stored pointer only for that id", () => {
    const long = "A".repeat(80);
    const key = proposalStorageKey(long, ID);
    assert.equal(key.startsWith(`${"A".repeat(60)}_${ID}`), true);
    assert.equal(key.includes("A".repeat(61)), false);
    const locations = proposalLocations("James Davis", ID);
    const raw = JSON.stringify(locations);
    assert.deepEqual(parseProposalPointer(raw, ID), {
      jsonPath: locations.jsonPath,
      roofPath: locations.roofPath,
    });
    assert.equal(parseProposalPointer(raw, "zzzzzzzzzzzzzzzzzzzzzz"), null);
    assert.equal(
      parseProposalPointer(
        JSON.stringify({ id: ID, jsonPath: "proposals/../x/proposal.json", roofPath: locations.roofPath }),
        ID,
      ),
      null,
    );
  });
});
