import { createHash } from "node:crypto";
import { closeSync, openSync, readSync, statSync } from "node:fs";
import { desc, eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partyClipCensor } from "../db/schema.ts";
import { CENSOR_SCAN_SECONDS, parseSavedBoxes, type CensorUsage, type PartyCensorBox } from "./partyCensorScan.ts";

const KEY_BYTES = 256 * 1024;

/** Names a clip by its content, so every copy of the same file shares one scan. Null if it cannot be read. */
export function clipKeyOf(path: string): string | null {
  let file: number | null = null;
  try {
    file = openSync(path, "r");
    const head = Buffer.alloc(KEY_BYTES);
    const read = readSync(file, head, 0, KEY_BYTES, 0);
    return createHash("sha256").update(`${statSync(path).size}:`).update(head.subarray(0, read)).digest("hex");
  } catch {
    return null;
  } finally {
    if (file !== null) closeSync(file);
  }
}

/** A clip's saved boxes, or null if it was never scanned or only a shorter part of it was. */
export function loadSavedCensor(key: string): PartyCensorBox[] | null {
  try {
    const row = db.select({ boxes: partyClipCensor.boxes, scannedSeconds: partyClipCensor.scannedSeconds }).from(partyClipCensor).where(eq(partyClipCensor.clipKey, key)).get();
    return row && row.scannedSeconds >= CENSOR_SCAN_SECONDS ? parseSavedBoxes(JSON.parse(row.boxes)) : null;
  } catch {
    return null;
  }
}

/** Saves a scan's boxes. Usage is left out when the host only edited them. */
export function storeSavedCensor(key: string, label: string, boxes: readonly PartyCensorBox[], usage?: CensorUsage): void {
  const set = { boxes: JSON.stringify(boxes), ...(usage ? { label, ...usage, scannedAt: new Date(), scannedSeconds: CENSOR_SCAN_SECONDS } : {}) };
  try {
    db.insert(partyClipCensor)
      .values({ clipKey: key, label, scannedSeconds: CENSOR_SCAN_SECONDS, ...set })
      .onConflictDoUpdate({ target: partyClipCensor.clipKey, set })
      .run();
  } catch {
    // A failed save means the clip is scanned again next time.
  }
}

export function forgetSavedCensor(key: string): void {
  db.delete(partyClipCensor).where(eq(partyClipCensor.clipKey, key)).run();
}

export interface SavedCensorRow {
  key: string;
  label: string;
  boxCount: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  scannedAt: Date;
}

export function listSavedCensors(): SavedCensorRow[] {
  return db
    .select()
    .from(partyClipCensor)
    .orderBy(desc(partyClipCensor.scannedAt))
    .all()
    .map(({ clipKey, boxes, scannedSeconds: _scannedSeconds, ...row }) => ({ key: clipKey, boxCount: countBoxes(boxes), ...row }));
}

function countBoxes(raw: string): number {
  try {
    return parseSavedBoxes(JSON.parse(raw)).length;
  } catch {
    return 0;
  }
}
