import type { PartyChoices } from "./partyChoices.ts";
import type { PartyAnswer, PartyGameState, PartyMarks } from "./partyGame.ts";
import type { PartyMark } from "./partyPoints.ts";
import { teamEventEarned } from "./partyTeamEvent.ts";
import { themeSlotType } from "./themeSlot.ts";
import { TYPED_FIELDS, type TypedAnswer } from "./partyTyping.ts";

/** What it takes to play a song again once its card is gone: where its clip was, or which saved video it was. */
export interface PartySongReplay {
  aniListId: number | null;
  kind: "video" | "audio";
  url: string | null;
  videoId: string | null;
}

/** One song of the evening, kept after the queue it was in is gone. */
export interface PartySessionSong {
  /** Goes up when the scores are reset, so a new round of games gets its own stats. */
  game: number;
  token: string;
  cardId: number;
  answer: PartyAnswer;
  /** One question of a video, whose own answer nobody wrote down. */
  video: boolean;
  revealed: boolean;
  /** Who could have scored: everyone on the scoreboard whose phone, if they joined on one, was connected. */
  present: number[];
  /** Net points per player id, with every correction the host made on the song. */
  points: Record<number, number>;
  marks: Record<number, PartyMarks>;
  typed: Record<number, TypedAnswer>;
  question: Pick<PartyChoices, "question" | "options" | "correct"> | null;
  picks: Record<number, number>;
  buzzWinner: number | null;
  wrongBuzzes: number[];
  /** Everyone who buzzed right, and how many seconds of the song each had heard. Absent on sessions saved before they were kept. */
  rightBuzzes?: number[];
  buzzedAt?: Record<number, number>;
  replay: PartySongReplay;
}

/** Every song since the party server started. Never streamed: the host downloads it, and the results screen reads it. */
export interface PartySession {
  game: number;
  songs: PartySessionSong[];
  /** Last known names, so someone who left is still named. */
  names: Record<number, string>;
}

export const EMPTY_SESSION: PartySession = { game: 1, songs: [], names: {} };

const currentItem = (state: PartyGameState) => state.queue[state.index] ?? null;
// Each question of a video is logged like a song of its own.
const songToken = (state: PartyGameState) => {
  const { token, video } = currentItem(state)!;
  return video && state.round > 1 ? `${token}#${state.round}` : token;
};

/** What a player has got on the current song, over every visit to it. */
export function sessionPoints({ session, queue, index }: PartyGameState, id: number): number {
  const token = queue[index]?.token;
  return session.songs.find((song) => song.game === session.game && song.token === token)?.points[id] ?? 0;
}

/** The session under the names players go by now. */
export function currentSession(state: PartyGameState): PartySession {
  return { ...state.session, names: namesOf(state) };
}

function namesOf(state: PartyGameState): Record<number, string> {
  return { ...state.session.names, ...Object.fromEntries(state.scoreboard.players.map((p) => [p.id, p.name])) };
}

/** What a player's points on a song were for; `other` is points given without saying. */
export interface PartySongPart {
  mark: PartyMark | "wrongBuzz" | "other";
  points: number;
}
export interface PartySongScorer {
  id: number;
  name: string;
  points: number;
  parts: PartySongPart[];
}

export function songParts(song: PartySessionSong, id: number): PartySongPart[] {
  const marks = MARK_COLUMNS.flatMap((mark): PartySongPart[] => {
    const points = song.marks[id]?.[mark];
    return points === undefined ? [] : [{ mark, points }];
  });
  const rest = (song.points[id] ?? 0) - marks.reduce((sum, part) => sum + part.points, 0);
  if (!rest) return marks;
  return [...marks, { mark: rest < 0 && song.wrongBuzzes.includes(id) ? "wrongBuzz" : "other", points: rest }];
}

/** Who got what on each song of this game, by queue token, best first; a video's questions are added up. */
export function songScorers({ game, songs, names }: PartySession): Map<string, PartySongScorer[]> {
  const totals = new Map<string, Map<number, Map<PartySongPart["mark"], number>>>();
  for (const song of songs) {
    if (song.game !== game) continue;
    const token = song.token.split("#")[0]!;
    const players = totals.get(token) ?? new Map<number, Map<PartySongPart["mark"], number>>();
    totals.set(token, players);
    for (const id of new Set([...Object.keys(song.points), ...Object.keys(song.marks)].map(Number))) {
      const held = players.get(id) ?? new Map<PartySongPart["mark"], number>();
      for (const { mark, points } of songParts(song, id)) held.set(mark, (held.get(mark) ?? 0) + points);
      players.set(id, held);
    }
  }
  return new Map([...totals].map(([token, players]) => [token, [...players].flatMap(([id, held]): PartySongScorer[] => {
    const parts = [...held].flatMap(([mark, points]): PartySongPart[] => (points ? [{ mark, points }] : []));
    return parts.length ? [{ id, name: names[id] ?? "Player", points: parts.reduce((sum, part) => sum + part.points, 0), parts }] : [];
  }).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))]));
}

function scoreChanges(before: PartyGameState, after: PartyGameState): [number, number][] {
  // Points from a team event count for the song they were given on, not when they are paid out.
  const held = new Map(before.scoreboard.players.map((p) => [p.id, p.score + teamEventEarned(before.teamEvent, p.id)]));
  return after.scoreboard.players.flatMap((p): [number, number][] => {
    const now = p.score + teamEventEarned(after.teamEvent, p.id);
    const change = now - (held.get(p.id) ?? now);
    return change ? [[p.id, change]] : [];
  });
}

function withSong(state: PartyGameState, from: PartyGameState, changes: [number, number][]): PartySession {
  const item = currentItem(from)!;
  const { session } = state;
  const token = songToken(from);
  const index = session.songs.findIndex((song) => song.game === session.game && song.token === token);
  const held = session.songs[index];
  const points = { ...held?.points };
  for (const [id, change] of changes) points[id] = (points[id] ?? 0) + change;
  const marks = from.marks[item.token] ?? {};
  // Coming back to a song clears its buzzes, but not the mark its winner holds.
  const heldWinner = held?.buzzWinner ?? null;
  const song: PartySessionSong = {
    game: session.game,
    token,
    cardId: item.cardId,
    answer: item.video ? { ...item.answer, songTitle: `Question ${from.round}` } : item.answer,
    video: item.video !== undefined,
    revealed: item.video !== undefined || held?.revealed === true || from.phase === "revealed",
    present: [...new Set([...(held?.present ?? []), ...from.scoreboard.players.filter((p) => !p.phone || p.connected).map((p) => p.id)])],
    points,
    marks,
    typed: { ...held?.typed, ...from.typed },
    question: from.choices ? { question: from.choices.question, options: from.choices.options, correct: from.choices.correct } : (held?.question ?? null),
    // Picks belong to the question they answered.
    picks: from.choices && from.choices.question !== held?.question?.question ? from.choicePicks : { ...held?.picks, ...from.choicePicks },
    buzzWinner: from.buzz.winnerId ?? (heldWinner !== null && marks[heldWinner]?.anime !== undefined ? heldWinner : null),
    wrongBuzzes: [...new Set([...(held?.wrongBuzzes ?? []), ...from.buzz.lockedOut])],
    rightBuzzes: [...new Set([...(held?.rightBuzzes ?? []), ...from.buzzedRight, ...(from.buzz.winnerId === null ? [] : [from.buzz.winnerId])])],
    buzzedAt: { ...held?.buzzedAt, ...from.buzzedAt },
    replay: {
      aniListId: item.aniListId ?? null,
      kind: item.clip.kind,
      url: item.clip.source.type === "remote" ? item.clip.source.url : null,
      videoId: item.video?.id ?? null,
    },
  };
  return { ...session, names: namesOf(from), songs: held ? session.songs.map((other, i) => (i === index ? song : other)) : [...session.songs, song] };
}

/**
 * Brings the session up to date after a command. A song goes in once it is
 * revealed or anyone's score changes on it, and when the game moves on from
 * one that had started playing.
 */
export function recordSession(before: PartyGameState, after: PartyGameState): PartyGameState {
  const was = currentItem(before);
  const item = currentItem(after);
  if (was && item?.token !== was.token) {
    // A question nobody scored on may only be the video's outro.
    if (was.video) return after;
    const known = after.session.songs.some((song) => song.game === after.session.game && song.token === was.token);
    return known || (before.position?.elapsed ?? 0) > 0 ? { ...after, session: withSong(after, before, []) } : after;
  }
  if (!item) return after;
  const changes = scoreChanges(before, after);
  if (after.phase !== "revealed" && !changes.length) return after;
  return { ...after, session: withSong(after, after, changes) };
}

/** A song whose clip was replaced plays under a new token but is still the same song. */
export function renameSessionToken(session: PartySession, from: string, to: string): PartySession {
  return { ...session, songs: session.songs.map((song) => (song.token === from ? { ...song, token: to } : song)) };
}

/** Scores went back to 0: what follows counts as a new game. */
export function startSessionGame(session: PartySession): PartySession {
  return session.songs.some((song) => song.game === session.game) ? { ...session, game: session.game + 1 } : session;
}

const HEADER = [
  "Game", "#", "Anime", "Romaji", "OP/ED", "Song", "Artist", "Player", "Points",
  "Anime points", "OP/ED points", "Song points", "Artist points", "Multiple choice points", "Own card points", "Other points",
  "Buzz", "Typed anime", "Typed OP/ED", "Typed song", "Typed artist", "Question", "Answered", "Right answer",
];
export const MARK_COLUMNS: readonly PartyMark[] = ["anime", "slot", "song", "artist", "choice", "own"];

const quote = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
// Players type these, and a spreadsheet would run one that starts like a formula.
const typedCell = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
// A typed insert has no id, only the bare IN.
export const slotLabel = (slot: string) => (slot === "IN" || themeSlotType(slot) === "IN" ? "Insert" : slot);

function playerCells(song: PartySessionSong, id: number, name: string): string[] {
  const marks = song.marks[id] ?? {};
  const total = song.points[id] ?? 0;
  const marked = MARK_COLUMNS.reduce((sum, mark) => sum + (marks[mark] ?? 0), 0);
  const typed = song.typed[id];
  const pick = song.picks[id];
  const buzz = song.buzzWinner === id ? "Right" : song.wrongBuzzes.includes(id) ? "Wrong" : "";
  return [
    typedCell(name),
    String(total),
    ...MARK_COLUMNS.map((mark) => (marks[mark] === undefined ? "" : String(marks[mark]))),
    total === marked ? "" : String(total - marked),
    buzz,
    ...TYPED_FIELDS.map((field) => typedCell(field === "slot" ? slotLabel(typed?.slot ?? "") : (typed?.[field] ?? ""))),
    pick === undefined ? "" : (song.question?.question ?? ""),
    pick === undefined ? "" : (song.question?.options[pick] ?? String(pick)),
    pick === undefined || !song.question ? "" : (song.question.options[song.question.correct] ?? String(song.question.correct)),
  ];
}

/** One line per player who did anything on a song, or a single line when nobody did. */
export function sessionCsv({ songs, names }: PartySession): string {
  const played: Record<number, number> = {};
  const rows = songs.flatMap((song) => {
    const number = (played[song.game] = (played[song.game] ?? 0) + 1);
    const { answer } = song;
    const lead = [String(song.game), String(number), answer.animeTitleEnglish, answer.animeTitleRomaji, slotLabel(answer.themeSlot), answer.songTitle, answer.artistName];
    const involved = [song.points, song.marks, song.typed, song.picks].flatMap((record) => Object.keys(record).map(Number));
    const ids = [...new Set([...involved, ...song.wrongBuzzes, ...(song.buzzWinner === null ? [] : [song.buzzWinner])])]
      .sort((a, b) => (song.points[b] ?? 0) - (song.points[a] ?? 0) || a - b);
    if (!ids.length) return [[...lead, "Nobody", ...HEADER.slice(lead.length + 1).map(() => "")]];
    return ids.map((id) => [...lead, ...playerCells(song, id, names[id] ?? "Player")]);
  });
  return [HEADER, ...rows].map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
}
