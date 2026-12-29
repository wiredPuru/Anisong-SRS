export interface DeckPatchBody {
  id: number;
  name: string;
}

/** Validates a PATCH /api/decks body, returning an error message when it is unusable. */
export function parseDeckPatchBody(body: unknown): DeckPatchBody | { error: string } {
  const { id, name } = (typeof body === "object" && body !== null ? body : {}) as { id?: unknown; name?: unknown };
  if (typeof id !== "number") return { error: "id is required and must be a number" };
  if (typeof name !== "string") return { error: "name is required and must be a string" };
  return { id, name };
}
