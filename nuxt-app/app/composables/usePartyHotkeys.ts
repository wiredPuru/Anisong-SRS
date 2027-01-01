import type { PartyHostCommand, PartyHostState } from "./usePartyHost";
import { buildHostAction, hostActionForKey, type HostActionContext } from "~/utils/partyHostActions";
import { bigViewForKey, type BigViewId } from "~/utils/partyBigViews";
import { nextEffectCommand } from "~/utils/partyNextEffects";

export const PARTY_HOTKEYS: { keys: string; action: string }[] = [
  { keys: "Space", action: "Play / pause" },
  { keys: "R", action: "Reveal (on a YouTube video: next question)" },
  { keys: "N", action: "Next song" },
  { keys: "P", action: "Previous song" },
  { keys: "E", action: "Skip to the last 3 seconds" },
  { keys: "M", action: "Mute / unmute" },
  { keys: "B / X / O / L", action: "This song: blur, pixelate, bubbles, music player. Each replaces the one before; press it again for none" },
  { keys: "→", action: "Stronger blur or pixelate on this song" },
  { keys: "←", action: "Weaker blur or pixelate on this song" },
  { keys: "V", action: "Clear this song's effects" },
  { keys: "Shift+G", action: "Lock all buzzers / reset buzzers" },
  { keys: "Shift+B / X / O / L", action: "The same for the next song" },
  { keys: "Shift+M", action: "Next song: mute on / off" },
  { keys: "Shift+Q / I / S / C / F", action: "Big view: queue, song info, scoreboard, controls and effects, phones" },
  { keys: "C", action: "Find and blur titles in the next song's video" },
  { keys: "S", action: "Show / hide the scoreboard" },
  { keys: "1-6", action: "Settings: Round, Screen, Players, New game, Themes, Layout" },
  { keys: "Shift+P", action: "Command bar" },
  { keys: "?", action: "This list" },
];

export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  // A checkbox, radio, or range keeps focus after a click, and Space on it
  // should still play/pause; only text-like inputs swallow keys.
  return target instanceof HTMLInputElement && !["checkbox", "radio", "range", "button"].includes(target.type);
}

/** Keyboard control of the host panel, ignored while a text field has focus. */
export function usePartyHotkeys(
  state: Ref<PartyHostState | null>,
  send: (command: PartyHostCommand) => void,
  toggleHelp: () => void,
  selectTab: (index: number) => void = () => {},
  toggleBigView: (id: BigViewId) => void = () => {},
) {
  const context: HostActionContext = {};

  /** The context hotkeys build with, shared with the command bar and the pinned controls. */
  function actionContext(): HostActionContext {
    return context;
  }

  function commandFor(event: KeyboardEvent): PartyHostCommand | null {
    if (event.shiftKey && event.key.toLowerCase() === "g") {
      return !event.repeat && state.value?.buzzerEnabled && state.value.phase === "guessing" ? { type: "buzzLock" } : null;
    }
    if (event.shiftKey) return state.value ? nextEffectCommand(state.value, event.key) : null;
    const action = hostActionForKey(event.key);
    return action ? buildHostAction(action, state.value, actionContext()) : null;
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || isTyping(event.target)) return;
    if (event.key === "?") {
      toggleHelp();
      event.preventDefault();
      return;
    }
    if (/^[1-9]$/.test(event.key)) {
      selectTab(Number(event.key) - 1);
      event.preventDefault();
      return;
    }
    const big = event.shiftKey ? bigViewForKey(event.key) : null;
    if (big) {
      if (!event.repeat) toggleBigView(big);
      event.preventDefault();
      return;
    }
    const command = commandFor(event);
    if (!command) return;

    event.preventDefault();
    send(command);
  }

  onMounted(() => window.addEventListener("keydown", onKeydown));
  onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));

  return { actionContext };
}
