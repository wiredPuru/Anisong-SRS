import { partyPlayers } from "../../../utils/partyStore.ts";

/** The players the host plays from Phone view. */
export default defineEventHandler(() => ({ seats: partyPlayers.seats() }));
