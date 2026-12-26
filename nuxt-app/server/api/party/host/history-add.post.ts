import { resolveHistoryPick } from "../../../utils/partyHistoryAdd.ts";
import { addHistorySong } from "../../../utils/partyStore.ts";

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= 300;
const isId = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

export default defineEventHandler(async (event) => {
  const { aniListId, slot, song, version = null, exactSlot = false, position } = ((await readBody(event).catch(() => null)) ?? {}) as Record<string, unknown>;
  if (!isId(aniListId) || !isText(slot) || !isText(song) || (version !== null && !isId(version))) {
    throw createError({ statusCode: 400, statusMessage: "aniListId, slot and song are required; version must be a number" });
  }
  if (position !== "next" && position !== "end") throw createError({ statusCode: 400, statusMessage: "position must be next or end" });
  const found = await resolveHistoryPick({ aniListId, slot, song, version, exactSlot: exactSlot === true });
  if (!found) throw createError({ statusCode: 404, statusMessage: "No playable clip was found for that song" });
  return addHistorySong(found, position);
});
