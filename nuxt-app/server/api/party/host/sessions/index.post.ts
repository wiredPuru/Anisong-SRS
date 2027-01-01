import { savePartySession } from "../../../../utils/partyStore.ts";

/** Saves the game being scored, or updates its save. */
export default defineEventHandler(() => {
  if (!savePartySession()) throw createError({ statusCode: 409, statusMessage: "Nothing has been played in this game yet." });
  return { saved: true };
});
