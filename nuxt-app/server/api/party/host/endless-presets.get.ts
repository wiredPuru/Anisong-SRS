import { listEndlessPresets } from "../../../utils/partyEndlessPresets.ts";

export default defineEventHandler(() => ({ presets: listEndlessPresets() }));
