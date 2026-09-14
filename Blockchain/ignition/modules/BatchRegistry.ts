import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("BatchRegistryModule", (m) => {
  const registry = m.contract("BatchRegistry");

  return { registry };
});
