import { toDisplayState } from "../../../utils/partyGame.ts";
import { partyAllTimeNow, partyDisplayJoinInfo } from "../../../utils/partyStore.ts";
import { streamPartyView } from "../../../utils/partyStream.ts";

export default defineEventHandler((event) => streamPartyView(event, (state) => toDisplayState(state, partyDisplayJoinInfo(), partyAllTimeNow())));
