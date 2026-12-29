import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partySettings } from "../db/schema.ts";
import { DEFAULT_LOOT_SETUP, parseLootSetup, type LootSetup } from "./partyLootSetup.ts";
import { isDisplayTheme, parseCensorSettings, parsePartyEffects, type PartyCensorSettings, type PartyDisplayTheme, type PartyEffects } from "./partyGame.ts";
import { parsePartyOptions, upgradeSavedOptions, type PartyOptions } from "./partyOptions.ts";
import { parsePartyPoints, upgradeSavedPoints, type PartyPoints } from "./partyPoints.ts";

const ROW_ID = 1;

/** The saved display theme, or null when none is saved or it is no longer a known theme. */
export function loadSavedDisplayTheme(): PartyDisplayTheme | null {
  try {
    const saved = db.select({ theme: partySettings.displayTheme }).from(partySettings).where(eq(partySettings.id, ROW_ID)).get()?.theme;
    return isDisplayTheme(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function storeSavedDisplayTheme(theme: PartyDisplayTheme): void {
  try {
    db.insert(partySettings)
      .values({ id: ROW_ID, displayTheme: theme })
      .onConflictDoUpdate({ target: partySettings.id, set: { displayTheme: theme } })
      .run();
  } catch {
    // A failed save only means the theme is not remembered next time.
  }
}

export function loadCensorSettings(): PartyCensorSettings | null {
  try {
    const row = db
      .select({ auto: partySettings.censorAuto, blur: partySettings.censorBlur, model: partySettings.censorModel, levels: partySettings.censorLevels })
      .from(partySettings)
      .where(eq(partySettings.id, ROW_ID))
      .get();
    const parsed = parseCensorSettings(row);
    return "error" in parsed ? null : parsed;
  } catch {
    return null;
  }
}

export function storeCensorSettings(settings: PartyCensorSettings): void {
  const set = { censorAuto: settings.auto, censorBlur: settings.blur, censorModel: settings.model, censorLevels: settings.levels };
  try {
    db.insert(partySettings)
      .values({ id: ROW_ID, ...set })
      .onConflictDoUpdate({ target: partySettings.id, set })
      .run();
  } catch {
    // A failed save only means the settings are not remembered next time.
  }
}

/** The saved point values, or null when none are saved. */
export function loadSavedPoints(): PartyPoints | null {
  try {
    const saved = db.select({ points: partySettings.points }).from(partySettings).where(eq(partySettings.id, ROW_ID)).get()?.points;
    const parsed = parsePartyPoints(upgradeSavedPoints(saved));
    return "error" in parsed ? null : parsed;
  } catch {
    return null;
  }
}

export function storeSavedPoints(points: PartyPoints): void {
  try {
    db.insert(partySettings)
      .values({ id: ROW_ID, points })
      .onConflictDoUpdate({ target: partySettings.id, set: { points } })
      .run();
  } catch {
    // A failed save only means the values are not remembered next time.
  }
}

/** The saved options, or null when none are saved. */
export function loadPartyOptions(): PartyOptions | null {
  try {
    const saved = db.select({ options: partySettings.options }).from(partySettings).where(eq(partySettings.id, ROW_ID)).get()?.options;
    const parsed = parsePartyOptions(upgradeSavedOptions(saved));
    return "error" in parsed ? null : parsed;
  } catch {
    return null;
  }
}

export function storePartyOptions(options: PartyOptions): void {
  try {
    db.insert(partySettings)
      .values({ id: ROW_ID, options })
      .onConflictDoUpdate({ target: partySettings.id, set: { options } })
      .run();
  } catch {
    // A failed save only means the options are not remembered next time.
  }
}

export function loadScoresOnReveal(): boolean {
  try {
    return db.select({ on: partySettings.scoresOnReveal }).from(partySettings).where(eq(partySettings.id, ROW_ID)).get()?.on ?? false;
  } catch {
    return false;
  }
}

export function storeScoresOnReveal(enabled: boolean): void {
  try {
    db.insert(partySettings)
      .values({ id: ROW_ID, scoresOnReveal: enabled })
      .onConflictDoUpdate({ target: partySettings.id, set: { scoresOnReveal: enabled } })
      .run();
  } catch {
    // A failed save only means the choice is not remembered next time.
  }
}

/** The effects kept for every song, or null when none are. */
export function loadKeptEffects(): PartyEffects | null {
  try {
    const saved = db.select({ kept: partySettings.keptEffects }).from(partySettings).where(eq(partySettings.id, ROW_ID)).get()?.kept;
    const parsed = parsePartyEffects(saved);
    return "error" in parsed ? null : parsed;
  } catch {
    return null;
  }
}

export function storeKeptEffects(effects: PartyEffects | null): void {
  try {
    db.insert(partySettings)
      .values({ id: ROW_ID, keptEffects: effects })
      .onConflictDoUpdate({ target: partySettings.id, set: { keptEffects: effects } })
      .run();
  } catch {
    // A failed save only means the effects are not remembered next time.
  }
}

/** The last looting setup, or the one everyone starts with. */
export function loadLootSetup(): LootSetup {
  try {
    const saved = db.select({ loot: partySettings.loot }).from(partySettings).where(eq(partySettings.id, ROW_ID)).get()?.loot;
    const parsed = parseLootSetup(saved);
    return "error" in parsed ? DEFAULT_LOOT_SETUP : parsed;
  } catch {
    return DEFAULT_LOOT_SETUP;
  }
}

export function storeLootSetup(setup: LootSetup): void {
  try {
    db.insert(partySettings)
      .values({ id: ROW_ID, loot: setup })
      .onConflictDoUpdate({ target: partySettings.id, set: { loot: setup } })
      .run();
  } catch {
    // A failed save only means the setup is not remembered next time.
  }
}
