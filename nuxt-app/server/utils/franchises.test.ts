import { expect, it } from "vitest";
import { franchiseNames } from "./franchises.ts";

const show = (aniListId: number, romaji: string, english = romaji) => ({ aniListId, romaji, english });
/** Names by id, with these ids linked by AniList and the rest never asked about. */
const names = (shows: ReturnType<typeof show>[], ...families: number[][]) =>
  Object.fromEntries(franchiseNames(shows, (id) => families.find((family) => family.includes(id))?.[0] ?? null));

it("calls every season of a series the same, after its first", () => {
  const seasons = [
    show(3, "Mushoku Tensei III: Isekai Ittara Honki Dasu", "Mushoku Tensei: Jobless Reincarnation Season 3"),
    show(1, "Mushoku Tensei: Isekai Ittara Honki Dasu", "Mushoku Tensei: Jobless Reincarnation"),
    show(2, "Mushoku Tensei II: Isekai Ittara Honki Dasu", "Mushoku Tensei: Jobless Reincarnation Season 2"),
  ];
  const name = "Mushoku Tensei: Jobless Reincarnation";
  expect(names(seasons, [1, 2, 3])).toEqual({ 1: name, 2: name, 3: name });
  expect(names(seasons)).toEqual({ 1: name, 2: name, 3: name });
  expect(names([seasons[0]!])).toEqual({ 3: name });
});

it("joins a sequel with its own subtitle, and leaves one with its own title alone", () => {
  const linked = [show(1, "Naruto"), show(2, "Naruto: Shippuuden"), show(3, "Boruto: Naruto Next Generations"), show(4, "BLEACH"), show(5, "BLEACH: Sennen Kessen-hen")];
  expect(names(linked, [1, 2, 3], [4, 5])).toEqual({ 1: "Naruto", 2: "Naruto", 3: "Boruto: Naruto Next Generations", 4: "BLEACH", 5: "BLEACH" });
  expect(names([show(1, "Toaru Majutsu no Index"), show(2, "Toaru Kagaku no Railgun")], [1, 2])).toEqual({ 1: "Toaru Majutsu no Index", 2: "Toaru Kagaku no Railgun" });
});

it("keeps shows apart that AniList does not link, even under one brand", () => {
  const gundam = [show(1, "Kidou Senshi Gundam: Suisei no Majo"), show(2, "Kidou Senshi Gundam: Tekketsu no Orphans")];
  expect(names(gundam, [1], [2])).toEqual({ 1: gundam[0]!.romaji, 2: gundam[1]!.romaji });
});

it("never gives two series one name", () => {
  expect(names([show(1, "Slime"), show(2, "SLIME Season 4")], [1], [2])).toEqual({ 1: "Slime", 2: "Slime" });
});
