import type { PartyAnswer, PartyHints, PartyHistoryShow, PartyJoinInfo, PartyRoundPoint, PartyScoreRow, PartySummary } from "~/composables/usePartyDisplay";

// Stand-ins shown only while arranging the display (feature 91b), so a piece
// with nothing to show yet can still be placed.
export const SAMPLE_ANSWER: PartyAnswer = {
  animeTitleEnglish: "Sample Anime Title",
  animeTitleRomaji: "Sample Anime Title",
  animeTitleNative: "サンプル",
  songTitle: "Sample Song",
  artistName: "Sample Artist",
  themeSlot: "OP1",
  coverImageUrl: null,
  facts: {
    year: 2020,
    season: "SPRING",
    format: "TV",
    studios: ["Sample Studio"],
    averageScore: 82,
    tags: ["Music", "School Club", "Female Protagonist"],
  },
};
const sampleTheme = (slot: string, song: string, episodes: string, match: "playing" | null = null) => ({
  slot, song, artist: "Sample Artist", versions: [{ version: null, episodes }], match, slotMatters: false,
});
export const SAMPLE_SHOWS: PartyHistoryShow[] = [
  {
    aniListId: null,
    title: "Sample Anime Title",
    year: 2020,
    current: true,
    themes: [sampleTheme("OP1", "Sample Song", "1-12", "playing"), sampleTheme("OP2", "Another Song", "13-24"), sampleTheme("ED1", "A Slow Song", "1-24")],
  },
];
export const SAMPLE_PLAYERS: PartyScoreRow[] = [
  { id: -1, name: "Player one", score: 5 },
  { id: -2, name: "Player two", score: 3 },
  { id: -3, name: "Player three", score: 1 },
];
export const SAMPLE_CHOICES = {
  question: "Which anime is this?",
  options: ["Sample Anime Title", "Another Show", "A Third Show", "The Fourth Show"],
};
export const SAMPLE_STAKE = { multiplier: 3, risk: true, player: "Player one" };
export const SAMPLE_BUZZER = "Player one";
export const SAMPLE_BANNER = "Next round!";
export const SAMPLE_SUMMARY: PartySummary = {
  standings: [
    { id: -1, rank: 1, name: "Player one", score: 5, allTime: { sessions: 4, points: 32 } },
    { id: -2, rank: 2, name: "Player two", score: 3 },
    { id: -3, rank: 3, name: "Player three", score: 2 },
    { id: -4, rank: 4, name: "Player four", score: 1 },
    { id: -5, rank: 5, name: "Player five", score: 0 },
  ],
  stats: [
    { id: "streak", title: "Longest streak", winner: "Player one", detail: "Scored 4 songs in a row" },
    { id: "voice", title: "Voice detective", winner: "Player two", detail: "3 artists right" },
    { id: "artist", title: "Most played artist", winner: "Sample Artist", detail: "3 songs" },
    { id: "anime", title: "Most played anime", winner: "Sample Anime Title", detail: "2 songs" },
    { id: "drought", title: "Longest drought", winner: "Player five", detail: "6 songs in a row without a point" },
  ],
  played: 10,
};
export const SAMPLE_ROUND: PartyRoundPoint[] = [
  { id: -1, name: "Player one", points: 2, marks: ["anime"] },
  { id: -2, name: "Player two", points: 1, marks: ["song"] },
];
export const SAMPLE_JOIN: PartyJoinInfo = { code: "ABCD", urls: [] };
export const SAMPLE_HINTS: NonNullable<PartyHints> = {
  kind: "clues",
  items: [
    { label: "Aired", value: "Spring 2020" },
    { label: "Format", value: "TV" },
  ],
};
export const SAMPLE_RULES = "Buzz in before you answer.\nA wrong answer locks you out for the song.\nFirst to 10 points wins.";
