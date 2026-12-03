import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  blobAccessFromEnv,
  blobRequestOptions,
  isBlobAccessMismatch,
  oppositeBlobAccess,
  withBlobAccess,
} from "./proposal-blob-access.ts";

describe("blob access mode", () => {
  it("reads public at runtime, trimmed and lowercased", () => {
    assert.equal(blobAccessFromEnv({ PROPOSAL_BLOB_ACCESS: "public" }), "public");
    assert.equal(blobAccessFromEnv({ PROPOSAL_BLOB_ACCESS: " PUBLIC " }), "public");
    assert.equal(blobAccessFromEnv({ PROPOSAL_BLOB_ACCESS: "Public" }), "public");
    assert.equal(blobAccessFromEnv({}), "private");
    assert.equal(blobAccessFromEnv({ PROPOSAL_BLOB_ACCESS: "private" }), "private");
    assert.throws(() => blobAccessFromEnv({ PROPOSAL_BLOB_ACCESS: "secret" }), /public or private/);
  });

  it("passes the read-write token so OIDC cannot replace the store", () => {
    const options = blobRequestOptions("public", {
      BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_example",
      BLOB_STORE_ID: "store_other",
    });
    assert.deepEqual(options, { access: "public", token: "vercel_blob_rw_example" });
    assert.deepEqual(blobRequestOptions("public", {}), { access: "public" });
  });

  it("recognizes the SDK mismatch and not a plain token denial", () => {
    assert.equal(
      isBlobAccessMismatch(
        new Error(
          'Vercel Blob: Cannot use public access on a private store. The store is configured with private access.',
        ),
      ),
      true,
    );
    assert.equal(
      isBlobAccessMismatch(
        new Error('Vercel Blob: access must be "private" or "public", see https://vercel.com/docs/vercel-blob'),
      ),
      true,
    );
    assert.equal(
      isBlobAccessMismatch(new Error("Vercel Blob: Access denied, please provide a valid token for this resource.")),
      false,
    );
  });

  it("retries the other access mode after a mismatch", async () => {
    const tried: string[] = [];
    const saved = await withBlobAccess({ PROPOSAL_BLOB_ACCESS: "public" }, async (access) => {
      tried.push(access);
      if (access === "public") {
        throw new Error("Cannot use public access on a private store. The store is configured with private access.");
      }
      return "saved";
    });
    assert.equal(saved, "saved");
    assert.deepEqual(tried, ["public", "private"]);
    assert.equal(oppositeBlobAccess("public"), "private");
  });
});
