import { inArray } from "drizzle-orm";
import { db } from "../db/client.ts";
import { card } from "../db/schema.ts";
import { parseCardIds } from "./cardSuspend.ts";

/** Validates a POST /api/cards/plays-as-audio body, returning an error message when it is unusable. */
export function parsePlaysAsAudioBody(body: unknown): { ids: number[]; playsAsAudio: boolean } | { error: string } {
  if (typeof body !== "object" || body === null) return { error: "ids and playsAsAudio are required" };
  const { ids, playsAsAudio } = body as { ids?: unknown; playsAsAudio?: unknown };
  if (typeof playsAsAudio !== "boolean") return { error: "playsAsAudio must be true or false" };
  const parsedIds = parseCardIds(ids);
  return "error" in parsedIds ? parsedIds : { ids: parsedIds, playsAsAudio };
}

/** Sets whether cards play their audio clip even when they have a video. Touches nothing else on them. */
export function setCardsPlayAsAudio(ids: readonly number[], playsAsAudio: boolean): { updated: number; notFound: number[] } {
  const found = new Set(
    db.update(card).set({ playsAsAudio }).where(inArray(card.id, [...ids])).returning({ id: card.id }).all().map((row) => row.id),
  );
  return { updated: found.size, notFound: ids.filter((id) => !found.has(id)) };
}
