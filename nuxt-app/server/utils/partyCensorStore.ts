import { createHash } from "node:crypto";
import { closeSync, openSync, readSync, statSync } from "node:fs";
import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partyClipCensor } from "../db/schema.ts";
import { CENSOR_SCAN_VERSION, parseSavedBoxes, type CensorUsage, type PartyCensorBox } from "./partyCensorScan.ts";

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

export interface SavedCensor {
  boxes: PartyCensorBox[];
  scannedAt: number;
}

/** A clip's saved scan, or null when it has no scan or only one from an older scanner. */
export function loadSavedCensor(key: string): SavedCensor | null {
  try {
    const row = db.select({ boxes: partyClipCensor.boxes, scannedAt: partyClipCensor.scannedAt }).from(partyClipCensor).where(and(eq(partyClipCensor.clipKey, key), gte(partyClipCensor.scanVersion, CENSOR_SCAN_VERSION))).get();
    return row ? { boxes: parseSavedBoxes(JSON.parse(row.boxes)), scannedAt: row.scannedAt.getTime() } : null;
  } catch {
    return null;
  }
}

/** Saves a scan's boxes. Usage is left out when the host only edited them. */
export function storeSavedCensor(key: string, label: string, boxes: readonly PartyCensorBox[], usage?: CensorUsage): void {
  const set = { boxes: JSON.stringify(boxes), ...(usage ? { label, ...usage, scannedAt: new Date(), scanVersion: CENSOR_SCAN_VERSION } : {}) };
  try {
    db.insert(partyClipCensor)
      .values({ clipKey: key, label, scanVersion: CENSOR_SCAN_VERSION, ...set })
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
    .map(({ clipKey, boxes, ...row }) => ({ key: clipKey, boxCount: countBoxes(boxes), ...row }));
}

function countBoxes(raw: string): number {
  try {
    return parseSavedBoxes(JSON.parse(raw)).length;
  } catch {
    return 0;
  }
}
