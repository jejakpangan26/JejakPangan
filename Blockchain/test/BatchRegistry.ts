import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { keccak256, toBytes } from "viem";

import { network } from "hardhat";

describe("BatchRegistry", async function () {
  const { viem } = await network.create();
  const [, backend, distributor] = await viem.getWalletClients();

  async function deployRegistry() {
    const registry = await viem.deployContract("BatchRegistry");
    const recorderRole = await registry.read.RECORDER_ROLE();
    await registry.write.grantRole([recorderRole, backend.account.address]);
    return registry;
  }

  it("records a batch, adds a handoff and a rejection, then verifies the batch", async function () {
    const registry = await deployRegistry();

    const batchId = "batch-e2e-1";
    const dataHash = keccak256(toBytes("sample batch payload"));

    await viem.assertions.emit(
      registry.write.recordBatch([batchId, dataHash, "cid-1", 1_000n], {
        account: backend.account,
      }),
      registry,
      "BatchRecorded",
    );

    await viem.assertions.emit(
      registry.write.addHandoff(
        [batchId, distributor.account.address, 2_000n],
        { account: backend.account },
      ),
      registry,
      "HandoffRecorded",
    );

    await viem.assertions.emit(
      registry.write.addRejection(
        [batchId, distributor.account.address, "Kemasan rusak", "evidence-cid", 3_000n],
        { account: backend.account },
      ),
      registry,
      "RejectionRecorded",
    );

    const [hash, ts, exists] = await registry.read.verifyBatch([batchId]);
    assert.equal(hash, dataHash);
    assert.equal(ts, 1_000n);
    assert.equal(exists, true);

    const handoffs = await registry.read.getHandoffs([batchId]);
    assert.equal(handoffs.length, 1);
    assert.equal(
      handoffs[0].distributor.toLowerCase(),
      distributor.account.address.toLowerCase(),
    );

    const rejections = await registry.read.getRejections([batchId]);
    assert.equal(rejections.length, 1);
    assert.equal(rejections[0].reason, "Kemasan rusak");
    assert.equal(rejections[0].evidenceCID, "evidence-cid");
  });

  it("rejects recordBatch from an account without RECORDER_ROLE", async function () {
    const registry = await deployRegistry();

    await viem.assertions.revertWithCustomError(
      registry.write.recordBatch(
        ["batch-unauthorized", keccak256(toBytes("x")), "cid", 1_000n],
        { account: distributor.account },
      ),
      registry,
      "AccessControlUnauthorizedAccount",
    );
  });
});
