import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import QRCode from "qrcode";

import { network } from "hardhat";

import { buildDataHash, type BatchHashFields } from "./build-data-hash.js";

const VERIFY_BASE_URL = "https://jejakpangan.id/verify";
const OUTPUT_DIR = path.join(import.meta.dirname, "output");

async function main() {
  const { viem } = await network.create();
  const [deployer] = await viem.getWalletClients();

  const registry = await viem.deployContract("BatchRegistry");
  console.log(`BatchRegistry deployed at ${registry.address}`);

  const recorderRole = await registry.read.RECORDER_ROLE();
  await registry.write.grantRole([recorderRole, deployer.account.address]);

  const sampleBatch: BatchHashFields = {
    batchId: randomUUID(),
    farmerName: "Pak Slamet",
    riceVariety: "IR64",
    harvestDate: "2026-09-01",
    weightKg: "250.50",
    ipfsCID: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
    iotAvgTemp: "28.4",
    iotAvgHumidity: "62.1",
  };

  const dataHash = buildDataHash(sampleBatch);
  const timestamp = BigInt(Math.floor(Date.now() / 1000));

  await registry.write.recordBatch([
    sampleBatch.batchId,
    dataHash,
    sampleBatch.ipfsCID,
    timestamp,
  ]);
  console.log(`Batch ${sampleBatch.batchId} recorded with hash ${dataHash}`);

  const [onChainHash, onChainTs, exists] = await registry.read.verifyBatch([
    sampleBatch.batchId,
  ]);
  if (onChainHash !== dataHash || !exists) {
    throw new Error("verifyBatch did not return the data we just recorded");
  }
  console.log(
    `verifyBatch confirms: hash=${onChainHash} ts=${onChainTs} exists=${exists}`,
  );

  const [, onChainIpfsCid] = await registry.read.getBatch([
    sampleBatch.batchId,
  ]);
  console.log(`getBatch confirms ipfsCID: ${onChainIpfsCid}`);

  const verifyUrl = `${VERIFY_BASE_URL}/${sampleBatch.batchId}`;
  await mkdir(OUTPUT_DIR, { recursive: true });
  const outputPath = path.join(OUTPUT_DIR, `${sampleBatch.batchId}.png`);
  await QRCode.toFile(outputPath, verifyUrl);

  console.log(`QR code for ${verifyUrl} written to ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
