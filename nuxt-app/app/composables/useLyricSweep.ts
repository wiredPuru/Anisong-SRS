import type { Ref } from "vue";
import { activeLyricIndex, type LyricsReply, type SyllableEdge } from "~/utils/listenLyrics";

export interface LyricSweepOptions {
  el: Ref<HTMLElement | null>;
  // Seconds into the song on screen, or null while it has no clock.
  clock: () => number | null;
  // A synced reply, or null to stop the loop.
  reply: Ref<LyricsReply | null>;
  activeIndex: () => number;
  fraction: (reply: LyricsReply, index: number, timeMs: number) => number;
}

// Writes --sweep straight to the element so the fill moves every frame without
// a re-render.
export function useLyricSweep(options: LyricSweepOptions) {
  function write(): boolean {
    const el = options.el.value;
    const reply = options.reply.value;
    const seconds = options.clock();
    if (!el || !reply || seconds === null) return false;
    const timeMs = seconds * 1000;
    const index = options.activeIndex();
    // The page's index lags a frame behind the clock; writing the old line's
    // fraction then would flash a full fill on the incoming line.
    if (activeLyricIndex(reply.lines, timeMs, reply.offsetMs) !== index) return false;
    el.style.setProperty("--sweep", options.fraction(reply, index, timeMs).toFixed(4));
    return true;
  }

  // Runs before the new line renders, so it never shows the last line's fill.
  watch(options.activeIndex, () => {
    if (!write()) options.el.value?.style.setProperty("--sweep", "0");
  }, { flush: "pre" });

  let frame: number | null = null;
  function tick() {
    frame = null;
    write();
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  }
  function sync() {
    const run = options.reply.value !== null && !document.hidden;
    if (run && frame === null) frame = requestAnimationFrame(tick);
    if (!run) stop();
  }
  watch(options.reply, sync);

  onMounted(() => {
    sync();
    document.addEventListener("visibilitychange", sync);
  });
  onUnmounted(() => {
    stop();
    document.removeEventListener("visibilitychange", sync);
  });

  return { write };
}

// offsetLeft/offsetWidth ignore transforms, so a scaled line measures the same;
// the line must be the spans' offset parent (position: relative).
export function measureSyllableEdges(line: HTMLElement | null): SyllableEdge[] {
  const width = line?.offsetWidth ?? 0;
  if (!line || width <= 0) return [];
  return Array.from(line.querySelectorAll<HTMLElement>(".karaoke-syl"), (span) => ({
    start: span.offsetLeft / width,
    end: (span.offsetLeft + span.offsetWidth) / width,
  }));
}
