// The party server pings every 5 seconds, so this much quiet is a dead line.
export const STREAM_QUIET_MS = 15000;

type StreamEvents = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/** Calls onQuiet once when nothing at all has arrived for a while; a dead connection raises no error by itself. */
export function watchStream(source: StreamEvents, onQuiet: () => void, quietMs = STREAM_QUIET_MS): () => void {
  const events = ["open", "message", "ping"];
  let timer = setTimeout(quiet, quietMs);
  function quiet() {
    stop();
    onQuiet();
  }
  function heard() {
    clearTimeout(timer);
    timer = setTimeout(quiet, quietMs);
  }
  function stop() {
    clearTimeout(timer);
    for (const name of events) source.removeEventListener(name, heard);
  }
  for (const name of events) source.addEventListener(name, heard);
  return stop;
}
