import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildDataHash, FIELD_DELIMITER } from "../scripts/build-data-hash.js";

describe("buildDataHash", function () {
  it("produces a delimiter-joined, farmerName-normalized SHA-256 hash", function () {
    const hash = buildDataHash({
      batchId: "batch-fixture-1",
      farmerName: "  Pak Slamet  ",
      riceVariety: "IR64",
      harvestDate: "2026-09-01",
      weightKg: "250.50",
      ipfsCID: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
      iotAvgTemp: "28.4",
      iotAvgHumidity: "62.1",
    });

    // Pinned expected digest — computed once and asserted here so the
    // Backend team can validate their own implementation against the
    // identical vector. If this ever needs to change, the change is
    // itself the signal that the on-chain hash format changed.
    assert.equal(
      hash,
      "0xd012b93ac51922775fad7324c13b286ec43c3473c07718c929941a5c6d24c689",
    );
    assert.ok(hash.startsWith("0x"));
    assert.equal(hash.length, 66);
  });

  it("uses | as the field delimiter to prevent field-boundary collisions", function () {
    assert.equal(FIELD_DELIMITER, "|");
  });
});
