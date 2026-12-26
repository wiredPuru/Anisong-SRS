import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partySettings } from "../db/schema.ts";
import { isDisplayTheme, parseCensorSettings, type PartyCensorSettings, type PartyDisplayTheme } from "./partyGame.ts";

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
      .select({ auto: partySettings.censorAuto, blur: partySettings.censorBlur, model: partySettings.censorModel })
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
  const set = { censorAuto: settings.auto, censorBlur: settings.blur, censorModel: settings.model };
  try {
    db.insert(partySettings)
      .values({ id: ROW_ID, ...set })
      .onConflictDoUpdate({ target: partySettings.id, set })
      .run();
  } catch {
    // A failed save only means the settings are not remembered next time.
  }
}
