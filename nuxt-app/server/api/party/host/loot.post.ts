import { closeLoot, openLoot } from "../../../utils/partyLoot.ts";

/** Opens and closes the looting box. */
export default defineEventHandler(async (event) => {
  const { op } = ((await readBody(event)) ?? {}) as { op?: unknown };
  if (op === "open") openLoot();
  else if (op === "end") closeLoot();
  else throw createError({ statusCode: 400, statusMessage: "op must be open or end" });
  return { ok: true };
});
