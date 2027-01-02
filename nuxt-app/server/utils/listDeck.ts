import { count, eq } from "drizzle-orm";
import { db } from "../db/client.ts";
import { deck, deckCard } from "../db/schema.ts";
import { addMyDeck } from "./myDecks.ts";

/** Whose lists an import came from; at least one of them. */
export interface ListOwner {
  aniList: string | null;
  mal: string | null;
}

/** The deck of a list: the one it made before, or the name a new one would get. */
export interface ListDeck {
  deckId: number | null;
  name: string;
  cardCount: number;
}

const MAX_USERNAME = 64;

export function parseListOwner(input: unknown): ListOwner | { error: string } {
  const { aniList, mal } = (typeof input === "object" && input !== null ? input : {}) as { aniList?: unknown; mal?: unknown };
  const owner = { aniList: username(aniList), mal: username(mal) };
  return owner.aniList || owner.mal ? owner : { error: `aniList or mal must be a username of up to ${MAX_USERNAME} characters` };
}

function username(value: unknown): string | null {
  const name = typeof value === "string" ? value.trim() : "";
  return name && name.length <= MAX_USERNAME ? name : null;
}

const listKey = ({ aniList, mal }: ListOwner) =>
  [aniList && `anilist:${aniList.toLowerCase()}`, mal && `mal:${mal.toLowerCase()}`].filter(Boolean).join("+");

function freeName({ aniList, mal }: ListOwner): string {
  const base = [aniList && `${aniList}'s AniList`, mal && `${mal}'s MyAnimeList`].filter(Boolean).join(" + ");
  const taken = (name: string) => db.select({ id: deck.id }).from(deck).where(eq(deck.name, name)).get() !== undefined;
  let name = base;
  for (let n = 2; taken(name); n++) name = `${base} ${n}`;
  return name;
}

export function findListDeck(owner: ListOwner): ListDeck {
  const found = db.select({ deckId: deck.id, name: deck.name }).from(deck).where(eq(deck.listKey, listKey(owner))).get();
  if (!found) return { deckId: null, name: freeName(owner), cardCount: 0 };
  return { ...found, cardCount: db.select({ n: count() }).from(deckCard).where(eq(deckCard.deckId, found.deckId)).get()!.n };
}

/**
 * The deck an import of these lists goes into. A new one joins My decks; one made
 * earlier is left as the user has it since, renamed or taken out of My decks.
 */
export function openListDeck(owner: ListOwner): { deckId: number; name: string; created: boolean } {
  const { deckId, name } = findListDeck(owner);
  if (deckId !== null) return { deckId, name, created: false };
  return db.transaction(() => {
    const { id } = db.insert(deck).values({ name, listKey: listKey(owner) }).returning({ id: deck.id }).get();
    addMyDeck({ type: "created", id });
    return { deckId: id, name, created: true };
  });
}
