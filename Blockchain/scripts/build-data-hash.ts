import { createHash } from "node:crypto";

/**
 * Delimiter joined between every field before hashing. Without it, two
 * different records can hash identically at a field boundary (e.g.
 * riceVariety="IR6" + harvestDate="42026-09-01" collides with
 * riceVariety="IR64" + harvestDate="2026-09-01").
 *
 * Numeric-format contract (per PRD): `weightKg` is a fixed 2-decimal string
 * (e.g. "250.50"), and `iotAvgTemp` / `iotAvgHumidity` are decimal strings or
 * the literal "N/A" on sensor timeout. A backend author must serialize
 * numbers to these exact string forms before hashing — do not rely on
 * default JS number-to-string coercion (e.g. `(250.5).toString()` yields
 * "250.5", not "250.50", and would produce a different hash).
 */
export const FIELD_DELIMITER = "|";

export interface BatchHashFields {
  batchId: string;
  farmerName: string;
  riceVariety: string;
  harvestDate: string;
  weightKg: string;
  ipfsCID: string;
  iotAvgTemp: string;
  iotAvgHumidity: string;
}

export function buildDataHash(fields: BatchHashFields): `0x${string}` {
  const parts = [
    fields.batchId,
    fields.farmerName.trim().toLowerCase(),
    fields.riceVariety,
    fields.harvestDate,
    fields.weightKg,
    fields.ipfsCID,
    fields.iotAvgTemp,
    fields.iotAvgHumidity,
  ];
  const concatenated = parts.join(FIELD_DELIMITER);
  const hash = createHash("sha256").update(concatenated).digest("hex");
  return `0x${hash}`;
}
