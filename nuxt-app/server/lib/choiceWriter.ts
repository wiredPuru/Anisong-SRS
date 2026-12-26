import { tmpdir } from "node:os";
import { choicePrompt, parseChoiceReply, type ChoiceDecoys } from "../utils/partyChoices.ts";
import type { PartyAnswer } from "../utils/partyGame.ts";
import { askClaudeCode, LocalToolError } from "./localTools.ts";

// The room is waiting while this runs, so a slow answer loses to the library's own names.
const TIMEOUT_MS = 20_000;

/** Believable wrong answers for a song, written by the host's signed-in Claude Code. */
export async function writeChoiceDecoys(answer: PartyAnswer): Promise<ChoiceDecoys> {
  const reply = await askClaudeCode([{ type: "text", text: choicePrompt(answer) }], {
    model: "sonnet",
    // Left to think it over, it takes three times as long for the same names.
    effort: "low",
    system: "You write options for an anime music quiz and answer with JSON only.",
    cwd: tmpdir(),
    timeoutMs: TIMEOUT_MS,
  });
  const decoys = parseChoiceReply(reply.text);
  if (!decoys) throw new LocalToolError("Claude's answer could not be read");
  return decoys;
}
