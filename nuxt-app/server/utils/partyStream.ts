import type { H3Event } from "h3";
import type { PartyGameState } from "./partyGame.ts";
import type { PartyClock } from "./partyClock.ts";
import { getPartyState, onPartyChange } from "./partyStore.ts";

const HEARTBEAT_MS = 5000;

interface StreamOptions {
  onClosed?: () => void;
  /** Sent as its own small "clock" event, since it changes every second and the view is large. */
  clock?: (state: PartyGameState) => PartyClock | null;
}

/** Streams a view of the game: now, on every change, and a 5s heartbeat. */
export function streamPartyView(event: H3Event, view: (state: PartyGameState) => unknown, { onClosed, clock }: StreamOptions = {}) {
  const stream = createEventStream(event);
  let lastSent = "";
  let lastClock = "null";
  const send = (state: PartyGameState) => {
    const data = JSON.stringify(view(state));
    // Host-only changes (a position report) leave the display view identical.
    if (data !== lastSent) {
      lastSent = data;
      void stream.push(data);
    }
    const time = clock ? JSON.stringify(clock(state)) : lastClock;
    if (time === lastClock) return;
    lastClock = time;
    void stream.push({ event: "clock", data: time });
  };

  const unsubscribe = onPartyChange(send);
  // A named event, so EventSource's onmessage never sees it; it only keeps
  // the front door and any proxy from closing an idle connection.
  const heartbeat = setInterval(() => void stream.push({ event: "ping", data: "" }), HEARTBEAT_MS);
  stream.onClosed(async () => {
    unsubscribe();
    clearInterval(heartbeat);
    onClosed?.();
    await stream.close();
  });

  setTimeout(() => send(getPartyState()), 0);
  return stream.send();
}
