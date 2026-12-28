/** Which open display a position report came from, and whether it can be trusted to tell the time. */
export interface DisplayReporter {
  /** Null for a page loaded before displays named themselves. */
  id: string | null;
  /** Showing on screen and able to play. */
  fit: boolean;
}

export interface DisplayLead extends DisplayReporter {
  at: number;
}

// Displays report once a second, so this is a few missed in a row.
const LEAD_SILENT_MS = 3000;

/**
 * Two open displays never agree on the time, so one leads and the others are ignored.
 * It leads until it goes quiet, or is hidden or stuck while another is not.
 */
export function nextDisplayLead(lead: DisplayLead | null, from: DisplayReporter, now: number): { lead: DisplayLead; accepted: boolean } {
  const leads = !lead || lead.id === from.id || now - lead.at > LEAD_SILENT_MS || (from.fit && !lead.fit);
  return leads ? { lead: { ...from, at: now }, accepted: true } : { lead, accepted: false };
}

const ID_MAX = 64;

export function parseDisplayReporter(input: unknown): DisplayReporter {
  const { display, visible, blocked, failed } = (input ?? {}) as Record<string, unknown>;
  const id = typeof display === "string" && display !== "" && display.length <= ID_MAX ? display : null;
  return { id, fit: id !== null && visible === true && blocked !== true && failed !== true };
}
