import { createEndlessPreset, listEndlessPresets } from "../../../utils/partyEndlessPresets.ts";

export default defineEventHandler(async (event) => {
  const result = createEndlessPreset((await readBody(event)) ?? {});
  if ("error" in result) throw createError({ statusCode: result.status, statusMessage: result.error });
  return { id: result.id, presets: listEndlessPresets() };
});
