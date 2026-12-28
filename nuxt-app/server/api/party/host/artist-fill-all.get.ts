import { countMissingArtists } from "../../../utils/artistFillAll.ts";

export default defineEventHandler(() => ({ missing: countMissingArtists() }));
