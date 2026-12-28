import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "../db/client.ts";
import { deck, deckCard, partyEndlessPreset } from "../db/schema.ts";
import { parseDifficulties, type DifficultyWeights } from "./difficultyMix.ts";
import { parseSongPopularity, type SongPopularity } from "./songPopularity.ts";
import { parseStudyFilters, type StudyFilters } from "./studyFilters.ts";

export interface EndlessPresetSettings {
  difficulties: DifficultyWeights | null;
  downloadedOnly: boolean;
  outsideLibrary: boolean;
  popularity: SongPopularity;
  /** Null draws from all cards. */
  deckId: number | null;
  filters: StudyFilters | null;
}

export interface EndlessPreset {
  id: number;
  name: string;
  settings: EndlessPresetSettings;
  /** The setup's deck as it is now; null when it uses none or the deck was deleted. */
  deck: { id: number; label: string; cardCount: number } | null;
}

export const PRESET_NAME_MAX = 40;

export type EndlessPresetError = { error: string; status: 400 | 404 | 409 };

export function parsePresetName(value: unknown): { name: string } | EndlessPresetError {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) return { error: "Give this setup a name.", status: 400 };
  if (name.length > PRESET_NAME_MAX) return { error: `Names can be up to ${PRESET_NAME_MAX} characters.`, status: 400 };
  return { name };
}

/** Settings that do nothing outside the library (deck, downloaded only) are stored as unset. */
export function parsePresetSettings(value: unknown): { settings: EndlessPresetSettings } | EndlessPresetError {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { error: "settings must be an object", status: 400 };
  const { difficulties, downloadedOnly, outsideLibrary, popularity, deckId, filters } = value as Record<string, unknown>;
  if (typeof downloadedOnly !== "boolean" || typeof outsideLibrary !== "boolean") {
    return { error: "downloadedOnly and outsideLibrary must be booleans", status: 400 };
  }
  if (deckId !== null && (!Number.isSafeInteger(deckId) || (deckId as number) <= 0)) {
    return { error: "deckId must be a positive integer or null", status: 400 };
  }
  const parsedPopularity = parseSongPopularity(popularity);
  if (!parsedPopularity) return { error: "popularity must be any, liked or favorites", status: 400 };
  const parsedDifficulties = parseDifficulties(difficulties, outsideLibrary);
  if ("error" in parsedDifficulties) return { error: parsedDifficulties.error, status: 400 };
  const parsedFilters = parseStudyFilters(filters == null ? undefined : JSON.stringify(filters));
  if ("error" in parsedFilters) return { error: parsedFilters.error, status: 400 };
  return {
    settings: {
      difficulties: parsedDifficulties.difficulties,
      downloadedOnly: !outsideLibrary && downloadedOnly,
      outsideLibrary,
      popularity: parsedPopularity,
      deckId: outsideLibrary ? null : (deckId as number | null),
      filters: parsedFilters.filters,
    },
  };
}

/** The decks setups name, as they are now; a deleted one is missing. */
export function presetDecks(deckIds: number[]): NonNullable<EndlessPreset["deck"]>[] {
  return deckIds.length
    ? db
        .select({ id: deck.id, label: deck.name, cardCount: count(deckCard.id) })
        .from(deck)
        .leftJoin(deckCard, eq(deckCard.deckId, deck.id))
        .where(inArray(deck.id, deckIds))
        .groupBy(deck.id)
        .all()
    : [];
}

export function listEndlessPresets(): EndlessPreset[] {
  const rows = db.select().from(partyEndlessPreset).orderBy(partyEndlessPreset.id).all();
  const decks = presetDecks(rows.flatMap((row) => row.settings.deckId ?? []));
  // Setups saved before the popularity choice have none stored.
  return rows.map((row) => ({ ...row, settings: { ...row.settings, popularity: row.settings.popularity ?? "any" }, deck: decks.find((entry) => entry.id === row.settings.deckId) ?? null }));
}

function nameTaken(name: string, exceptId = 0): boolean {
  return Boolean(
    db
      .select({ id: partyEndlessPreset.id })
      .from(partyEndlessPreset)
      .where(and(sql`lower(${partyEndlessPreset.name}) = lower(${name})`, ne(partyEndlessPreset.id, exceptId)))
      .get(),
  );
}

const NAME_TAKEN: EndlessPresetError = { error: "You already have a setup with that name.", status: 409 };

export function createEndlessPreset(body: { name?: unknown; settings?: unknown }): { id: number } | EndlessPresetError {
  const name = parsePresetName(body.name);
  if ("error" in name) return name;
  const settings = parsePresetSettings(body.settings);
  if ("error" in settings) return settings;
  if (nameTaken(name.name)) return NAME_TAKEN;
  return db.insert(partyEndlessPreset).values({ ...name, ...settings }).returning({ id: partyEndlessPreset.id }).get();
}

/** Changes the name, the settings, or both. */
export function updateEndlessPreset(id: number, body: { name?: unknown; settings?: unknown }): { id: number } | EndlessPresetError {
  if (body.name === undefined && body.settings === undefined) return { error: "Send a name or settings to change.", status: 400 };
  const name = body.name === undefined ? {} : parsePresetName(body.name);
  if ("error" in name) return name;
  const settings = body.settings === undefined ? {} : parsePresetSettings(body.settings);
  if ("error" in settings) return settings;
  if ("name" in name && nameTaken(name.name, id)) return NAME_TAKEN;
  const updated = db
    .update(partyEndlessPreset)
    .set({ ...name, ...settings })
    .where(eq(partyEndlessPreset.id, id))
    .returning({ id: partyEndlessPreset.id })
    .get();
  return updated ?? { error: "That setup no longer exists.", status: 404 };
}

export function deleteEndlessPreset(id: number): void {
  db.delete(partyEndlessPreset).where(eq(partyEndlessPreset.id, id)).run();
}
