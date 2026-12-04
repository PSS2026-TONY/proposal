import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  decideShareWrite,
  emailMatchesStoredProposal,
  proposalShareIdentity,
  requestedShareId,
} from "./proposal-share-id.ts";

const ART_ID = "YUe3k9tlK0d2lrY-LPUdjQ";

const art = {
  clientName: "Art Van Dale",
  clientEmail: "art@example.com",
  address: "1 Main St",
  solarNexusId: "SN-1",
};

const captain = {
  clientName: "Captain America",
  clientEmail: "art@example.com",
  address: "1 Main St",
  solarNexusId: "SN-1",
};

describe("proposal share ids", () => {
  it("mints a new id when the customer name differs", () => {
    assert.equal(
      decideShareWrite({ requestedId: ART_ID, next: captain, existing: art }).action,
      "mint",
    );
    assert.notEqual(proposalShareIdentity(art), proposalShareIdentity(captain));
  });

  it("mints a new id when the address, email, or Solar Nexus id differs", () => {
    assert.equal(
      decideShareWrite({
        requestedId: ART_ID,
        next: { ...art, address: "2 Other St" },
        existing: art,
      }).action,
      "mint",
    );
    assert.equal(
      decideShareWrite({
        requestedId: ART_ID,
        next: { ...art, clientEmail: "other@example.com" },
        existing: art,
      }).action,
      "mint",
    );
    assert.equal(
      decideShareWrite({
        requestedId: ART_ID,
        next: { ...art, solarNexusId: "SN-2" },
        existing: art,
      }).action,
      "mint",
    );
  });

  it("mints a new id when the identity is incomplete or the blob is missing", () => {
    assert.equal(proposalShareIdentity({ ...art, clientEmail: "" }), null);
    assert.equal(
      decideShareWrite({
        requestedId: ART_ID,
        next: { ...art, clientEmail: " " },
        existing: art,
      }).action,
      "mint",
    );
    assert.equal(
      decideShareWrite({ requestedId: ART_ID, next: art, existing: null }).action,
      "mint",
    );
    assert.equal(
      decideShareWrite({ requestedId: "not-an-id", next: art, existing: art }).action,
      "mint",
    );
  });

  it("reuses an id only for the same customer, ignoring case and spacing", () => {
    assert.equal(
      decideShareWrite({
        requestedId: ART_ID,
        next: { ...art, clientName: "  art   van dale " },
        existing: art,
      }).action,
      "reuse",
    );
  });

  it("does not let a renamed email composer use another customer's link", () => {
    assert.equal(
      emailMatchesStoredProposal(
        { clientName: art.clientName, clientEmail: art.clientEmail },
        { customerName: "Captain America", customerEmail: art.clientEmail },
      ),
      false,
    );
    assert.equal(
      emailMatchesStoredProposal(
        { clientName: art.clientName, clientEmail: art.clientEmail },
        { customerName: "Art Van Dale", customerEmail: "someoneelse@example.com" },
      ),
      false,
    );
    assert.equal(
      emailMatchesStoredProposal(
        { clientName: art.clientName, clientEmail: art.clientEmail },
        { customerName: "Art Van Dale", customerEmail: "ART@example.com" },
      ),
      true,
    );
  });

  it("reads only a real share id from the publish payload", () => {
    assert.equal(requestedShareId({ shareId: ART_ID, clientName: "Art Van Dale" }), ART_ID);
    assert.equal(requestedShareId({ shareId: "draft" }), null);
    assert.equal(requestedShareId({ id: ART_ID }), null);
  });
});
