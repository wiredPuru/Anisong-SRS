import { getSetList, listSetLists } from "../../../../utils/partySetLists.ts";

/** Every set list, or one with its songs when `id` is given. */
export default defineEventHandler((event) => {
  const { id } = getQuery(event);
  if (id === undefined) return { setLists: listSetLists() };
  const setList = getSetList(Number(id));
  if (!setList) throw createError({ statusCode: 404, statusMessage: "That set list no longer exists." });
  return { setList };
});
