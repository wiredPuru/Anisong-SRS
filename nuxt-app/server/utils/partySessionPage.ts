import { funStats } from "./partyFunStats.ts";
import type { PartyMark } from "./partyPoints.ts";
import type { SavedSessionData, SavedSessionPlayer } from "./partySavedSessions.ts";
import { MARK_COLUMNS, slotLabel, songParts, type PartySessionSong, type PartySongPart } from "./partySessionLog.ts";
import { TYPED_FIELDS } from "./partyTyping.ts";

const LABELS: Record<PartySongPart["mark"], string> = {
  anime: "Anime", slot: "OP/ED", song: "Song", artist: "Artist", choice: "Multiple choice", own: "Own card", wrongBuzz: "Wrong buzz", other: "Points",
};

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
// Players choose their names and type their answers, so nothing goes in the page without this.
const text = (value: string | number) => String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]!);
const signed = (points: number) => (points < 0 ? `\u2212${-points}` : `+${points}`);
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

const STYLE = `
:root{color-scheme:light dark;--bg:#f4f5f8;--panel:#fff;--line:#d9dce4;--text:#1b1e26;--muted:#5a6070;--accent:#a8326e;--good:#1c6b3c;--good-bg:#dcf2e4;--bad:#a12a2a;--bad-bg:#fbe0e0}
@media (prefers-color-scheme:dark){:root{--bg:#121419;--panel:#1d2029;--line:#333846;--text:#eef0f5;--muted:#a5acbc;--accent:#ff9cc8;--good:#8fe3ae;--good-bg:#1e3a2a;--bad:#ffaaaa;--bad-bg:#43262a}}
*{box-sizing:border-box}
body{margin:0;padding:32px 20px 64px;background:var(--bg);color:var(--text);font:16px/1.45 system-ui,-apple-system,"Segoe UI","Hiragino Sans","Noto Sans JP",sans-serif}
main{max-width:1080px;margin:0 auto}
h1{margin:0;font-size:30px;line-height:1.2}
h2{margin:40px 0 12px;font-size:22px}
h3{margin:28px 0 10px;font-size:18px}
p{margin:4px 0}
.muted,small{color:var(--muted);font-size:14px}
.scroll{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--panel)}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:10px 14px;text-align:right;white-space:nowrap}
th{color:var(--muted);font-size:13px;font-weight:600}
th:nth-child(-n+2),td:nth-child(-n+2){text-align:left}
tbody tr{border-top:1px solid var(--line)}
td.who{width:40%;min-width:180px;font-weight:700;white-space:normal;overflow-wrap:anywhere}
td.total{font-size:20px;font-weight:800}
.bar{display:block;height:6px;margin-top:5px;border-radius:3px;background:var(--accent)}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:16px 24px;margin:0}
.facts dt{color:var(--muted);font-size:14px}
.facts dd{margin:0;overflow-wrap:anywhere}
.facts dd b{display:block;font-size:17px}
ol.songs{margin:0;padding:0;border:1px solid var(--line);border-radius:12px;background:var(--panel);list-style:none}
.songs>li{display:grid;grid-template-columns:34px 46px minmax(0,1fr) minmax(0,300px);gap:4px 14px;align-items:start;padding:12px 14px;break-inside:avoid}
.songs>li+li{border-top:1px solid var(--line)}
.n{color:var(--muted);text-align:right;font-variant-numeric:tabular-nums}
.cover{width:46px;height:64px;border-radius:6px;background:var(--line);object-fit:cover}
.show{font-weight:700;overflow-wrap:anywhere}
.show a{color:inherit;text-decoration-color:var(--muted)}
.what{overflow-wrap:anywhere}
.scorers{margin:0;padding:0;list-style:none}
.scorers li{margin-bottom:6px;overflow-wrap:anywhere}
.tag{display:inline-block;margin:0 0 2px 4px;padding:1px 8px;border-radius:99px;background:var(--good-bg);color:var(--good);font-size:13px;font-weight:700;white-space:nowrap}
.tag.minus{background:var(--bad-bg);color:var(--bad)}
details{margin-top:6px;font-size:14px}
summary{color:var(--muted);cursor:pointer}
details ul{margin:6px 0 0;padding-left:18px;overflow-wrap:anywhere}
@media (max-width:720px){body{padding:20px 12px 48px}.songs>li{grid-template-columns:24px 46px minmax(0,1fr)}.scorers,.nobody{grid-column:3}}
`;

interface PlayerLine extends SavedSessionPlayer {
  place: number;
  scored: number;
  marks: Record<PartyMark, number>;
  wrong: number;
}

/** What each player did over a game, best first; equal scores share a place. */
export function playerLines({ songs, players }: SavedSessionData): PlayerLine[] {
  return players.map((player) => ({
    ...player,
    place: players.findIndex(({ score }) => score === player.score) + 1,
    scored: songs.filter((song) => (song.points[player.id] ?? 0) > 0).length,
    marks: Object.fromEntries(MARK_COLUMNS.map((mark) => [mark, songs.filter((song) => song.marks[player.id]?.[mark] !== undefined).length])) as Record<PartyMark, number>,
    wrong: songs.filter((song) => song.wrongBuzzes.includes(player.id)).length,
  }));
}

function scoreTable(game: SavedSessionData): string {
  const lines = playerLines(game);
  if (!lines.length) return `<p class="muted">Nobody was playing.</p>`;
  const marks = MARK_COLUMNS.filter((mark) => lines.some((line) => line.marks[mark]));
  const wrong = lines.some((line) => line.wrong);
  const best = Math.max(1, ...lines.map((line) => line.score));
  const heads = ["#", "Player", "Points", "Songs scored", ...marks.map((mark) => (mark === "own" ? "Own cards" : `${LABELS[mark]} right`)), ...(wrong ? ["Wrong buzzes"] : [])];
  const rows = lines.map((line) => `<tr><td>${line.place}</td><td class="who">${text(line.name)}<span class="bar" style="width:${Math.round((Math.max(0, line.score) / best) * 100)}%"></span></td><td class="total">${line.score}</td><td>${line.scored}</td>${marks.map((mark) => `<td>${line.marks[mark]}</td>`).join("")}${wrong ? `<td>${line.wrong}</td>` : ""}</tr>`);
  return `<div class="scroll"><table><thead><tr>${heads.map((head) => `<th scope="col">${text(head)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function highlights({ songs, players }: SavedSessionData, names: Record<number, string>): string {
  const stats = funStats({ game: songs[0]?.game ?? 1, songs, names }, { anime: true, artist: true, song: true }, players);
  return stats.length ? `<h3>Highlights</h3><dl class="facts">${stats.map(({ title, winner, detail }) => `<div><dt>${text(title)}</dt><dd><b>${text(winner)}</b>${text(detail)}</dd></div>`).join("")}</dl>` : "";
}

/** What players answered on a song, one line each, for those who typed, picked or buzzed. */
function answerLines(song: PartySessionSong, names: Record<number, string>): string[] {
  const ids = new Set([...Object.keys(song.typed), ...Object.keys(song.picks)].map(Number).concat(song.wrongBuzzes, song.buzzWinner ?? []));
  return [...ids].flatMap((id) => {
    const typed = song.typed[id];
    const pick = song.picks[id];
    const parts = [
      ...TYPED_FIELDS.flatMap((field) => {
        const value = field === "slot" ? slotLabel(typed?.slot ?? "") : typed?.[field];
        return value ? [`${LABELS[field]}: ${value}`] : [];
      }),
      ...(pick === undefined ? [] : [`picked ${song.question?.options[pick] ?? pick}`]),
      ...(song.buzzWinner === id ? ["buzzed, right"] : song.wrongBuzzes.includes(id) ? ["buzzed, wrong"] : []),
    ];
    return parts.length ? [`<li><b>${text(names[id] ?? "Player")}</b> ${text(parts.join(", "))}</li>`] : [];
  });
}

function songRow(song: PartySessionSong, number: number, names: Record<number, string>, covers: boolean): string {
  const { answer, points, marks, question, replay } = song;
  const scorers = [...new Set([...Object.keys(points), ...Object.keys(marks)].map(Number))]
    .map((id) => ({ id, name: names[id] ?? "Player", total: points[id] ?? 0, parts: songParts(song, id).filter((part) => part.points) }))
    .filter(({ parts }) => parts.length)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const title = answer.animeTitleEnglish || answer.animeTitleRomaji || "Unknown show";
  const answers = answerLines(song, names);
  const right = question && (question.options[question.correct] ?? question.correct);
  const cover = covers && answer.coverImageUrl?.startsWith("https://") ? `<img class="cover" src="${text(answer.coverImageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="cover"></span>`;
  const show = replay?.aniListId ? `<a href="https://anilist.co/anime/${Number(replay.aniListId)}" target="_blank" rel="noopener noreferrer">${text(title)}</a>` : text(title);
  return `<li><span class="n">${number}</span>${cover}<div><div class="show">${show}</div>${
    answer.animeTitleRomaji && answer.animeTitleRomaji !== title ? `<small>${text(answer.animeTitleRomaji)}</small>` : ""
  }<div class="what">${text([slotLabel(answer.themeSlot), answer.songTitle, answer.artistName].filter(Boolean).join(" \u00b7 "))}</div>${
    answers.length || question ? `<details><summary>${answers.length ? "Buzzes and answers" : "Question"}</summary>${question ? `<p>${text(question.question)} <b>${text(right!)}</b></p>` : ""}${answers.length ? `<ul>${answers.join("")}</ul>` : ""}</details>` : ""
  }</div>${
    scorers.length
      ? `<ul class="scorers">${scorers.map(({ name, parts }) => `<li><b>${text(name)}</b> ${parts.map((part) => `<span class="tag${part.points < 0 ? " minus" : ""}">${signed(part.points)} ${LABELS[part.mark]}</span>`).join("")}</li>`).join("")}</ul>`
      : `<p class="nobody muted">Nobody scored</p>`
  }</li>`;
}

/** A whole session as one web page that opens anywhere: no scripts, and nothing to load but the covers. */
export function sessionPage(games: SavedSessionData[], { at, covers }: { at: Date; covers: boolean }): string {
  const total = games.reduce((sum, { songs }) => sum + songs.length, 0);
  const date = at.toLocaleDateString("en", { dateStyle: "long" });
  const title = `Party session, ${date}`;
  const sections = games.map((game, i) => {
    const names = Object.fromEntries(game.players.map(({ id, name }) => [id, name]));
    const heading = games.length > 1 ? `<h2>Game ${i + 1} <small>${count(game.songs.length, "song")}</small></h2>` : "";
    return `<section>${heading}<h3>Scores</h3>${scoreTable(game)}${highlights(game, names)}<h3>Songs</h3><ol class="songs">${game.songs.map((song, n) => songRow(song, n + 1, names, covers)).join("")}</ol></section>`;
  });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${text(title)}</title><style>${STYLE}</style></head>
<body><main><h1>${text(title)}</h1><p class="muted">${[count(total, "song"), ...(games.length > 1 ? [count(games.length, "game")] : [])].join(", ")}</p>${sections.join("") || "<p>Nothing has been played yet.</p>"}</main></body></html>
`;
}
