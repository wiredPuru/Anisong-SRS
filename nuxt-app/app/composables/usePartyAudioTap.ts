/** An analyser tuned for the music player's bars. */
export function createMusicAnalyser(context: AudioContext): AnalyserNode {
  const node = context.createAnalyser();
  node.fftSize = 4096;
  node.smoothingTimeConstant = 0.4;
  node.minDecibels = -85;
  node.maxDecibels = -15;
  return node;
}

/**
 * Lets the display's music visual hear the clip that is playing. An element's
 * sound goes through Web Audio only once the visual first needs it, and only
 * while the audio context is running, since a stopped one would mute the clip.
 */
export function usePartyAudioTap() {
  let context: AudioContext | null = null;
  const analyser = shallowRef<AnalyserNode | null>(null);
  const tapped = new WeakSet<HTMLMediaElement>();

  function resume() {
    if (context && context.state !== "running" && context.state !== "closed") void context.resume().catch(() => {});
  }

  /** Called from the click that starts the display, when a page may open audio. */
  function unlock() {
    if (context || typeof AudioContext === "undefined") return;
    try {
      context = new AudioContext();
      // Safari interrupts the context when the output device changes.
      context.onstatechange = resume;
      resume();
    } catch {
      context = null;
    }
  }

  function tap(element: HTMLMediaElement) {
    if (!context || tapped.has(element)) return resume();
    if (context.state !== "running") return resume();
    try {
      analyser.value ??= createMusicAnalyser(context);
      const source = context.createMediaElementSource(element);
      tapped.add(element);
      source.connect(context.destination);
      source.connect(analyser.value);
    } catch {
      // The clip keeps its own sound; the bars fall back to a plain animation.
    }
  }

  onBeforeUnmount(() => {
    if (context) {
      context.onstatechange = null;
      void context.close().catch(() => {});
    }
  });

  return { analyser, unlock, tap, resume };
}
