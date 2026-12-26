import type { PartyRoundPoint, PartyScoreRow } from "~/composables/usePartyDisplay";

export const signedPoints = (points: number) => (points < 0 ? `\u2212${-points}` : `+${points}`);

/** This song's points by scoreboard row id, a team's being its members' together. */
export function roundPointsByRow(rows: readonly PartyScoreRow[], points: readonly PartyRoundPoint[]): Map<number, number> {
  const byId = new Map(points.map((point) => [point.id, point.points]));
  for (const { id, memberRows } of rows) {
    if (memberRows) byId.set(id, memberRows.reduce((sum, member) => sum + (byId.get(member.id) ?? 0), 0));
  }
  return byId;
}
