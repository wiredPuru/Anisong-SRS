import { partyHostView } from "../../../utils/partyStore.ts";
import { streamPartyView } from "../../../utils/partyStream.ts";

export default defineEventHandler((event) => streamPartyView(event, partyHostView));
