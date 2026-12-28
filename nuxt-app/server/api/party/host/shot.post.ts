import { shotDesk } from "../../../utils/partyShot.ts";
import { askForShot } from "../../../utils/partyStore.ts";

/** A picture of the display as it looks right now, taken by the display itself. */
export default defineEventHandler(async (event) => {
  const png = await shotDesk.wait(askForShot());
  setHeader(event, "content-type", "image/png");
  setHeader(event, "cache-control", "no-store");
  return png;
});
