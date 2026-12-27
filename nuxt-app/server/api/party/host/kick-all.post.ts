import { partyPlayers } from "../../../utils/partyStore.ts";

export default defineEventHandler(() => ({ removed: partyPlayers.kickAll() }));
