import { parsePlaysAsAudioBody, setCardsPlayAsAudio } from "../../utils/cardPlaysAsAudio.ts";

export default defineEventHandler(async (event) => {
  const parsed = parsePlaysAsAudioBody(await readBody(event));
  if ("error" in parsed) {
    throw createError({ statusCode: 400, statusMessage: parsed.error });
  }
  return setCardsPlayAsAudio(parsed.ids, parsed.playsAsAudio);
});
