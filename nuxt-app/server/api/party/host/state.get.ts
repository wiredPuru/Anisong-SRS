import { getPartyState, partyHostView } from "../../../utils/partyStore.ts";

export default defineEventHandler(() => partyHostView(getPartyState()));
