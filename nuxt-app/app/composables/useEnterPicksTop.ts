import { ref, watch, type Ref } from "vue";
import { exactSuggestion, topSuggestion } from "../utils/topSuggestion";

interface EnterPicksTopOptions<T> {
  enabled: () => boolean;
  query: Ref<string>;
  results: Ref<T[]>;
  loading: Ref<boolean>;
  open: Ref<boolean>;
  active: Ref<number>;
  names: (option: T) => (string | null)[];
  choose: (option: T) => void;
  /** After a held Enter is answered, whether or not it found anything to pick. */
  settled?: () => void;
}

/** Keeps the top suggestion highlighted, so Enter picks it with no arrow key. */
export function useEnterPicksTop<T>({ enabled, query, results, loading, open, active, names, choose, settled }: EnterPicksTopOptions<T>) {
  const waiting = ref(false);

  watch(results, (options) => {
    active.value = enabled() ? topSuggestion(query.value, options.map(names)) : -1;
  }, { flush: "sync" });

  watch(query, () => (waiting.value = false));

  watch(loading, (busy) => {
    if (busy || !waiting.value) return;
    waiting.value = false;
    if (!open.value) return;
    if (results.value.length) choose(results.value[Math.max(0, exactSuggestion(query.value, results.value.map(names)))]!);
    settled?.();
  });

  /** Enter while suggestions are still loading: true when it will pick the top one once they arrive. */
  function holdEnter(): boolean {
    if (!enabled() || !open.value || !loading.value) return false;
    waiting.value = true;
    return true;
  }

  return { holdEnter };
}
