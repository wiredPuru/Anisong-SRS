import { describe, expect, it } from "vitest";
import type { PartyHostState } from "~/composables/usePartyHost";
import type { PartyPlayerState } from "~/composables/usePartyPlayer";
import { hideAnswers, hidePhoneAnswers } from "./partyHideAnswers";

const song = (name: string, video = false) => ({
  video, aniListId: 5, lootOwner: "Mika",
  answer: { animeTitleEnglish: name, animeTitleRomaji: name, animeTitleNative: name, songTitle: name, artistName: name, themeSlot: "OP1", coverImageUrl: name },
});
const game = (phase: string) => ({ phase, index: 1, queue: [song("Past"), song("Now"), song("Later"), song("Quiz video", true)], typed: { 2: { anime: "Now" } } }) as unknown as PartyHostState;

describe("hideAnswers", () => {
  it("hides the song playing, the songs to come and what others typed", () => {
    const shown = hideAnswers(game("guessing"));
    const text = JSON.stringify(shown);
    expect(text).not.toContain("Now");
    expect(text).not.toContain("Later");
    expect(shown.queue[1]!.aniListId).toBeNull();
    expect(shown.queue[1]!.lootOwner).toBeNull();
    expect(shown.queue[0]!.answer.songTitle).toBe("Past");
    expect(shown.queue[3]!.answer.songTitle).toBe("Quiz video");
  });

  it("shows the current song and the typed answers once revealed, never the next one", () => {
    const shown = hideAnswers(game("revealed"));
    expect(shown.queue[1]!.answer.songTitle).toBe("Now");
    expect(shown.typed[2]).toEqual({ anime: "Now" });
    expect(shown.queue[2]!.answer.songTitle).toBe("Hidden");
  });
});

describe("hidePhoneAnswers", () => {
  const phone = (phase: string) => ({ phase, typing: { saved: { anime: "Now" }, ready: true }, choices: { picked: 2 } }) as unknown as PartyPlayerState;

  it("hides what someone answered until the reveal, but not that they are ready", () => {
    expect(hidePhoneAnswers(phone("guessing"))).toMatchObject({ typing: { saved: null, ready: true }, choices: { picked: null } });
    expect(hidePhoneAnswers(phone("revealed"))).toMatchObject({ typing: { saved: { anime: "Now" } }, choices: { picked: 2 } });
  });
});
