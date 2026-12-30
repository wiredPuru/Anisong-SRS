/** What Study shows once an answer is out: the details, party mode's card, or only the bar. */
export const AFTER_ANSWERS = ["details", "card", "bar"] as const;
export type AfterAnswer = (typeof AFTER_ANSWERS)[number];

/** The answer card's look: whichever suits the app's own theme, or one of party's.
 *  Spelled out, since importing partyGame's list here makes an import cycle. */
export const ANSWER_CARD_THEMES = ["match", "neutral", "glass", "moe", "christmas"] as const;
export type AnswerCardTheme = (typeof ANSWER_CARD_THEMES)[number];

export function parseAfterAnswer(value: unknown): AfterAnswer | null {
  return AFTER_ANSWERS.find((entry) => entry === value) ?? null;
}

export function parseAnswerCardTheme(value: unknown): AnswerCardTheme | null {
  return ANSWER_CARD_THEMES.find((entry) => entry === value) ?? null;
}
