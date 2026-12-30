/**
 * Gives up on a transfer once nothing has arrived for `ms`, however long the
 * whole of it takes. Call `alive` for every piece that arrives and `done` at the end.
 */
export function stallLimit(ms: number): { signal: AbortSignal; alive(): void; done(): void } {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(new DOMException("The transfer stalled", "TimeoutError")), ms);
  };
  alive();
  return { signal: controller.signal, alive, done: () => clearTimeout(timer) };
}
