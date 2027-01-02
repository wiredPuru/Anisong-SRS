import { describe, expect, it } from "vitest";
import type { PartyHostState } from "~/composables/usePartyHost";
import { buildHostAction, hostActionById, type HostActionContext } from "./partyHostActions";
import { FULL_PIXELATE } from "./partyEffectOptions";
import { NEEDS_GAME, PARTY_PALETTE_COMMANDS, commandStatus, isPaletteShortcut, paletteCommandById, type PartyPaletteCommand } from "./partyPalette";
import { sampleHostState } from "./testing/partyHostState";

const idle = sampleHostState({ index: -1, queue: [] });
const local = { ambientOn: true, phoneOpen: false };

function command(id: string): PartyPaletteCommand {
  const found = paletteCommandById(id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
}

function context(): HostActionContext {
  return {};
}

describe("PARTY_PALETTE_COMMANDS", () => {
  it("has unique ids and unique jump targets", () => {
    const ids = PARTY_PALETTE_COMMANDS.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    const jumps = PARTY_PALETTE_COMMANDS.filter((entry) => entry.kind === "jump").map((entry) => entry.target);
    expect(new Set(jumps).size).toBe(jumps.length);
  });

  it("gives every jump a target and no run", () => {
    for (const entry of PARTY_PALETTE_COMMANDS.filter((candidate) => candidate.kind === "jump")) {
      expect(entry.target, entry.id).toBeTruthy();
      expect(entry.run, entry.id).toBeUndefined();
    }
  });

  it("gives every toggle a state, and every non-jump a run or a local handler", () => {
    for (const entry of PARTY_PALETTE_COMMANDS.filter((candidate) => candidate.kind !== "jump")) {
      expect(Boolean(entry.run) !== Boolean(entry.local), entry.id).toBe(true);
      if (entry.kind === "toggle") expect(entry.state, entry.id).toBeTypeOf("function");
    }
  });

  it("lists the agreed panels", () => {
    const titles = PARTY_PALETTE_COMMANDS.filter((entry) => entry.group === "Panels").map((entry) => entry.title);
    expect(titles).toEqual([
      "Add songs",
      "Game modes",
      "Song info",
      "Host layout",
      "Queue",
      "Now playing",
      "Scoreboard",
      "Rules",
      "Buzzer lock",
      "Point values",
      "Help this song",
      "Effects",
      "Show on reveal",
      "Title cards",
      "Clip source",
      "Show (timer, banner, music)",
      "Players join at",
      "Connect a display or phone",
      "New game",
      "Endless playlist",
      "Display theme",
    ]);
  });

  it("shows hotkeys taken from the host actions", () => {
    expect(command("pixelate").hotkey).toBe("X");
    expect(command("playPause").hotkey).toBe("Space");
    expect(command("help").hotkey).toBe("?");
    expect(command("buzzer").hotkey).toBeUndefined();
  });
});

describe("toggle state", () => {
  it("reads Off from a fresh game", () => {
    for (const id of ["pixelate", "blur", "mute", "bubbles", "musicPlayer", "scoreboard", "buzzer", "joinInfo", "autoAdvance", "autoScan", "summary", "music"]) {
      expect(command(id).state?.(sampleHostState(), local), id).toBe(false);
    }
  });

  it("reads On once each option is set", () => {
    const base = sampleHostState();
    const on = sampleHostState({
      effects: { ...base.effects, muted: true },
      scoreboard: { ...base.scoreboard, visible: true },
      buzzerEnabled: true,
      joinInfoVisible: true,
      autoAdvance: true,
      censorSettings: { ...base.censorSettings, auto: true },
      summaryVisible: true,
      music: { enabled: true, volume: 0.5 },
    });
    for (const id of ["mute", "scoreboard", "buzzer", "joinInfo", "autoAdvance", "autoScan", "summary", "music"]) {
      expect(command(id).state?.(on, local), id).toBe(true);
    }
  });

  it("reads On for the one effect the song has", () => {
    const shown = { blur: { blur: 14 }, pixelate: { pixelate: 24 }, bubbles: { picture: "bubbles" }, musicPlayer: { picture: "music" } } as const;
    for (const [id, effect] of Object.entries(shown)) {
      const host = sampleHostState({ effects: { ...sampleHostState().effects, ...effect } });
      expect(Object.keys(shown).filter((other) => command(other).state?.(host, local))).toEqual([id]);
    }
  });

  it("reads the ambient glow from the page, not the party", () => {
    expect(command("ambient").state?.(idle, { ambientOn: false, phoneOpen: false })).toBe(false);
    expect(command("ambient").state?.(idle, { ambientOn: true, phoneOpen: false })).toBe(true);
  });
});

describe("availability", () => {
  it("exports a session once there is one, with or without a game", () => {
    const local = { ambientOn: false, phoneOpen: false };
    expect(commandStatus(command("exportSession"), sampleHostState(), local).reason).toBe("Nothing has been played yet");
    expect(commandStatus(command("exportSession"), sampleHostState({ sessionSongs: 3 }), local).reason).toBeNull();
    expect(commandStatus(command("help"), null, local).reason).toBeNull();
  });

  it("offers to reset the buzzers only once someone has buzzed", () => {
    expect(command("buzzReset").available?.(sampleHostState())).toBe("Nobody has buzzed on this song");
  });

  it("clears the queue only while songs are waiting", () => {
    expect(command("queueClear").available?.(sampleHostState())).toBe("No songs are waiting");
  });

  it("says Start a game first only without a game", () => {
    const [song] = sampleHostState().queue;
    const buzz = { playerId: 1, waiting: [], lockedOut: [], winnerId: null };
    for (const entry of PARTY_PALETTE_COMMANDS) {
      if (entry.id === "showList") continue;
      expect(entry.available?.(sampleHostState({ queue: [song!, song!], sessionSongs: 1, phase: "guessing", buzz, displayTheme: "christmas" })) ?? null, entry.id).toBeNull();
    }
    expect(command("pixelate").available?.(idle)).toBe(NEEDS_GAME);
    expect(command("panel-queue").available?.(idle)).toBe(NEEDS_GAME);
    expect(command("summary").available?.(idle)).toBe(NEEDS_GAME);
  });

  it("offers the snow only with the Christmas theme", () => {
    expect(command("snow").available?.(sampleHostState())).toBe("Only with the Christmas theme");
    expect(command("snow").available?.(sampleHostState({ displayTheme: "christmas" }))).toBeNull();
  });

  it("offers the openings and endings on screen only after the reveal", () => {
    expect(command("showList").available?.(idle)).toBe(NEEDS_GAME);
    expect(command("showList").available?.(sampleHostState({ phase: "guessing" }))).toBe("Only after the reveal");
    expect(command("showList").available?.(sampleHostState({ phase: "revealed" }))).toBeNull();
  });

  it("leaves commands that work without a game available", () => {
    for (const id of ["mute", "scoreboard", "buzzer", "joinInfo", "music", "help", "ambient", "panel-add-songs", "panel-new-game"]) {
      expect(command(id).available?.(idle) ?? null, id).toBeNull();
    }
  });
});

describe("run", () => {
  it("sends the same command as the pixelate hotkey", () => {
    const state = sampleHostState();
    expect(command("pixelate").run?.(state, context())).toEqual(buildHostAction(hostActionById("pixelate"), state, context()));
    expect(command("pixelate").run?.(state, context())).toMatchObject({ effects: { pixelate: FULL_PIXELATE } });
  });

  it("keeps the current effects for every song, and stops", () => {
    const effects = { ...sampleHostState().effects, blur: 44 };
    expect(command("keepEffects").run?.(sampleHostState({ effects }), context())).toEqual({ type: "effectsKeep", effects });
    expect(command("keepEffects").run?.(sampleHostState({ keptEffects: effects }), context())).toEqual({ type: "effectsKeep", effects: null });
  });

  it("flips the panel toggles the way their checkboxes do", () => {
    const state = sampleHostState({ music: { enabled: false, volume: 0.3 } });
    expect(command("buzzer").run?.(state, context())).toEqual({ type: "buzzer", enabled: true });
    expect(command("joinInfo").run?.(state, context())).toEqual({ type: "joinInfo", visible: true });
    expect(command("autoAdvance").run?.(state, context())).toEqual({ type: "autoAdvance", enabled: true });
    expect(command("summary").run?.(state, context())).toEqual({ type: "summary", visible: true });
    expect(command("music").run?.(state, context())).toEqual({ type: "music", enabled: true, volume: 0.3 });
  });
});

describe("isPaletteShortcut", () => {
  const press = (key: string, mods: Partial<Record<"shiftKey" | "metaKey" | "ctrlKey" | "altKey", boolean>> = {}) =>
    isPaletteShortcut({ key, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...mods });

  it("opens on Shift+P, whatever case the key reports", () => {
    expect(press("P", { shiftKey: true })).toBe(true);
    expect(press("p", { shiftKey: true })).toBe(true);
  });

  it("leaves plain P to Previous song and Cmd/Ctrl+P to Print", () => {
    expect(press("p")).toBe(false);
    expect(press("P")).toBe(false);
    expect(press("p", { metaKey: true })).toBe(false);
    expect(press("p", { ctrlKey: true })).toBe(false);
    expect(press("P", { shiftKey: true, ctrlKey: true })).toBe(false);
    expect(press("P", { shiftKey: true, altKey: true })).toBe(false);
  });

  it("ignores other shifted keys", () => {
    expect(press("?", { shiftKey: true })).toBe(false);
    expect(press("O", { shiftKey: true })).toBe(false);
  });
});

describe("commandStatus", () => {
  const local = { ambientOn: true, phoneOpen: false };
  const byId = (id: string) => paletteCommandById(id)!;

  it("reads a toggle's state and has no reason when it can run", () => {
    const host = sampleHostState({ effects: { ...sampleHostState().effects, blur: 14 } });
    expect(commandStatus(byId("blur"), host, local)).toEqual({ on: true, reason: null });
    expect(commandStatus(byId("pixelate"), host, local)).toEqual({ on: false, reason: null });
  });

  it("gives no on/off for actions and panels", () => {
    expect(commandStatus(byId("next"), sampleHostState(), local).on).toBeNull();
    expect(commandStatus(byId("panel-effects"), sampleHostState(), local).on).toBeNull();
  });

  it("lets a connected host open Looting before a game starts", () => {
    expect(commandStatus(byId("looting"), idle, local).reason).toBeNull();
    expect(byId("looting").local).toBe("looting");
  });

  it("turns off what a team event decides for itself", () => {
    const event = { phase: "playing" } as PartyHostState["teamEvent"];
    const host = sampleHostState({ teamEvent: event });
    for (const id of ["scoreboard", "buzzer", "typing", "choices", "summary"]) {
      expect(commandStatus(byId(id), host, local).reason).toBe("Off during a team event");
    }
    expect(commandStatus(byId("blur"), host, local).reason).toBeNull();
  });

  it("explains why a game-only command cannot run", () => {
    const idle = sampleHostState({ index: -1, queue: [] });
    expect(commandStatus(byId("next"), idle, local).reason).toBe(NEEDS_GAME);
  });

  it("waits for the connection, except for page-local commands", () => {
    expect(commandStatus(byId("blur"), null, local)).toEqual({ on: null, reason: "Connecting..." });
    expect(commandStatus(byId("ambient"), null, local)).toEqual({ on: true, reason: null });
  });
});
