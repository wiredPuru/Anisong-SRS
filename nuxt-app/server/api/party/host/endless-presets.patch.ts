import { listEndlessPresets, updateEndlessPreset } from "../../../utils/partyEndlessPresets.ts";

export default defineEventHandler(async (event) => {
  const body = (await readBody(event)) ?? {};
  if (!Number.isSafeInteger(body.id)) throw createError({ statusCode: 400, statusMessage: "id must be an integer" });
  const result = updateEndlessPreset(body.id, body);
  if ("error" in result) throw createError({ statusCode: result.status, statusMessage: result.error });
  return { id: result.id, presets: listEndlessPresets() };
});
