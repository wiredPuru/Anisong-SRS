import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import { useAnswerSearch } from "./useAnswerSearch";
import { useEnterPicksTop } from "./useEnterPicksTop";

const scopes: ReturnType<typeof effectScope>[] = [];
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { scopes.splice(0).forEach((scope) => scope.stop()); vi.useRealTimers(); });

function setup(found: string[], enabled = true) {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() => {
    const query = ref("");
    const open = ref(true);
    const active = ref(-1);
    const search = vi.fn(async () => found);
    const state = useAnswerSearch<string>({ search, key: (name) => name, errorMessage: "no" });
    const chosen: string[] = [];
    const settled = vi.fn();
    const { holdEnter } = useEnterPicksTop<string>({
      enabled: () => enabled, query, results: state.results, loading: state.loading, open, active,
      names: (name) => [name],
      settled,
      choose: (name) => { chosen.push(name); query.value = name; open.value = false; state.reset(); },
    });
    async function type(text: string) { query.value = text; open.value = true; state.update(text); await nextTick(); }
    return { open, active, chosen, settled, search, holdEnter, type, arrive: () => vi.advanceTimersByTimeAsync(250) };
  })!;
}

describe("useEnterPicksTop", () => {
  it("highlights the top suggestion only when turned on", async () => {
    for (const [enabled, expected] of [[true, 0], [false, -1]] as const) {
      const box = setup(["Madoka", "Mado"], enabled);
      await box.type("mad"); await box.arrive();
      expect(box.active.value).toBe(expected);
    }
  });

  it("holds an early Enter and picks once suggestions arrive", async () => {
    const box = setup(["Madoka"]);
    await box.type("mad");
    expect(box.holdEnter()).toBe(true);
    await box.arrive();
    expect(box.chosen).toEqual(["Madoka"]);
    expect(box.holdEnter()).toBe(false);
    // Picking must not empty the remembered results for the same text.
    await box.type("mad");
    expect(box.active.value).toBe(0);
    expect(box.search).toHaveBeenCalledTimes(1);
  });

  it("prefers a full title over the first one after an early Enter", async () => {
    const box = setup(["Bleach: Sennen", "BLEACH"]);
    await box.type("bleach"); box.holdEnter(); await box.arrive();
    expect(box.chosen).toEqual(["BLEACH"]);
  });

  it("drops an early Enter when the text changes, the list closes, or nothing is found", async () => {
    const edited = setup(["Madoka"]);
    await edited.type("ma"); edited.holdEnter(); await edited.type("mad"); await edited.arrive();
    expect(edited.chosen).toEqual([]);
    const closed = setup(["Madoka"]);
    await closed.type("mad"); closed.holdEnter(); closed.open.value = false; await closed.arrive();
    expect(closed.chosen).toEqual([]);
    const none = setup([]);
    await none.type("mad"); none.holdEnter(); await none.arrive();
    expect(none.chosen).toEqual([]);
  });

  it("says once when a held Enter is answered, even with nothing found, but not after the list closes", async () => {
    for (const found of [["Madoka"], []]) {
      const box = setup(found);
      await box.type("mad"); box.holdEnter(); await box.arrive();
      expect(box.settled).toHaveBeenCalledTimes(1);
    }
    const closed = setup(["Madoka"]);
    await closed.type("mad"); closed.holdEnter(); closed.open.value = false; await closed.arrive();
    expect(closed.settled).not.toHaveBeenCalled();
  });

  it("never holds Enter when turned off", async () => {
    const box = setup(["Madoka"], false);
    await box.type("mad");
    expect(box.holdEnter()).toBe(false);
  });
});
