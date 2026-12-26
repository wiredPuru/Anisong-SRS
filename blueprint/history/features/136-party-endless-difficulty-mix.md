# Feature: Party endless difficulty mix

**From build-plan:** feature 136
**Status:** verified

## Goal

The host ticks several endless difficulties at once and sets how much of the
playlist each one makes up, such as mostly Medium with some Easy and Hard.

## In scope

- Very easy, Easy, Medium and Hard can be ticked together, each with an amount.
  Shares are the amounts normalised to 100%. A newly ticked one starts even.
- Random stays its own choice. One ticked difficulty picks as it does today.
- Each song rolls its difficulty, then its theme type among that difficulty's songs.
- A difficulty with no unqueued songs gives its share to the others, and the host
  panel names it. If every ticked one is empty in the library, any song fills in,
  as today.
- In a library mix the bands are separate: Easy top 500, Medium 500-1000, Hard
  the rest (unknown popularity included). No random sprinkle.
- Outside the library: one shared AniList pool for every ticked difficulty when
  show filters are on, and per-song tier rolls over the 128 grid otherwise.
- Changing difficulties or amounts keeps the songs already queued.

## Out of scope

- Very easy in the library (cards store no guess rate).
- Saving the mix across reloads when endless is off.

## Build steps

- [x] **Step 1 - Weights and library picker** - `weightedPick.ts`,
  `difficultyMix.ts`, `pickEndlessSongs`. *Done when:* tests show the shares, the
  separate bands, and an empty band's share moving on.
- [x] **Step 2 - Catalog picker** - shared pool and grid by weights. *Done when:*
  tests show shares in both, one pool per ticked set, and empty tiers reported.
- [x] **Step 3 - Party state** - `difficulties` and `dryTiers` replace
  `difficulty`; a difficulty change keeps the queue. *Done when:* parse tests pass
  and a live change leaves the queue in place.
- [x] **Step 4 - Host panel** - ticks, amounts, shares, notes. *Done when:* a
  browser run ticks three, sets amounts, starts endless, and the queue follows.

## Data / contracts

```ts
type EndlessTier = "veryEasy" | "easy" | "medium" | "hard";
type DifficultyWeights = Partial<Record<EndlessTier, number>>; // 1-100 each
interface PartyEndless {
  difficulties: DifficultyWeights | null; // null is Random
  dryTiers?: EndlessTier[]; // set by the server
}
```

## Testing

- Vitest for the rolls, bands, pool, parsing and the panel's tick rules.
- Live check on a scratch party server, `bun run test`, and a build.

## Notes for the AI

- AniList allows about 30 requests a minute: a thin tier refills only its own bands.
- No em dashes; comments only for the non-obvious why.

## Result

- Live on a scratch party server: a 20/60/20 library mix, an unfiltered catalog
  mix (first songs in 1.0s) and a filtered one (1.5s, 365 matching songs).
- In the browser: amounts, shares, an invalid amount reverting, a change mid-game
  keeping the 14 queued songs, dropping Very easy for the library, and no
  sideways scroll at 390px. The dry-difficulty note is covered by tests only.
- `bun run test`: 1461 + 1687 passed in two shards. Build passed.
