import type { PartyHostCommand, PartyHostState } from "./usePartyHost";
import type { PartyOptions } from "~/utils/partyOptions";

const SEND_THROTTLE_MS = 150;

/** The host's options as a draft a slider can drag, sent on at most every 150ms. */
export function usePartyOptions(state: () => PartyHostState, send: (command: PartyHostCommand) => void) {
  const draft = ref<PartyOptions>(state().options);
  let timer: ReturnType<typeof setTimeout> | null = null;
  // Only what changed here, so another panel's change in the meantime is kept.
  let pending: Partial<PartyOptions> = {};

  // The server's copy wins unless a change of the host's own is on its way there.
  watch(() => state().options, (options) => {
    draft.value = { ...options, ...pending };
  });

  function flush() {
    timer = null;
    const changed = pending;
    pending = {};
    send({ type: "options", options: { ...state().options, ...changed } });
  }

  function update(patch: Partial<PartyOptions>) {
    pending = { ...pending, ...patch };
    draft.value = { ...draft.value, ...patch };
    timer ??= setTimeout(flush, SEND_THROTTLE_MS);
  }

  onBeforeUnmount(() => {
    if (!timer) return;
    clearTimeout(timer);
    flush();
  });

  return { draft, update };
}
