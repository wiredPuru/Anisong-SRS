const DEFAULT_DAY_START_HOUR = 4;

/** The hour a new study day begins (Settings > Study pacing), read once and shared. */
export function useDayStartHour() {
  const hour = useState<number>("dayStartHour", () => DEFAULT_DAY_START_HOUR);
  const isLoaded = useState<boolean>("dayStartHourLoaded", () => false);

  function set(next: number): void {
    hour.value = next;
    isLoaded.value = true;
  }

  async function load(): Promise<void> {
    if (isLoaded.value) return;
    try {
      const settings = await $fetch<{ dayStartHour: number }>("/api/media-library");
      set(settings.dayStartHour);
    } catch {
      // Keep the default; it only words a due date.
    }
  }

  return { hour, load, set };
}
