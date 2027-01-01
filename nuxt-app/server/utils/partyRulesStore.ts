import { RULES_MAX, validColors, type RuleColor } from "../../shared/partyRules.ts";
import { eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { partyRules } from "../db/schema.ts";

const ROW_ID = 1;

// Existing rows contain literal text. Only decorated rules need a versioned envelope.
const PREFIX = "GAQ-RULES-1:";
export function loadSavedRules(): { text: string; colors: RuleColor[] } {
  try {
    const raw = db.select({ text: partyRules.text }).from(partyRules).where(eq(partyRules.id, ROW_ID)).get()?.text ?? "";
    if (raw.startsWith(PREFIX)) {
      try {
        const data = JSON.parse(raw.slice(PREFIX.length));
        if (typeof data.text === "string" && data.text.length <= RULES_MAX && validColors(data.colors, data.text.length)) {
          return { text: data.text, colors: data.colors };
        }
      } catch { /* An old plain-text rule can start with the prefix. */ }
    }
    return { text: raw.slice(0, RULES_MAX), colors: [] };
  } catch {
    return { text: "", colors: [] };
  }
}

export function storeSavedRules(value: string, colors: RuleColor[] = []): void {
  const text = colors.length || value.startsWith(PREFIX) ? PREFIX + JSON.stringify({ text: value, colors }) : value;
  try {
    db.insert(partyRules)
      .values({ id: ROW_ID, text })
      .onConflictDoUpdate({ target: partyRules.id, set: { text } })
      .run();
  } catch {
    // A failed save only means the rules are not remembered next time.
  }
}
