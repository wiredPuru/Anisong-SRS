const NOTE_MS = 4000;

/** "Save session", and a short word on how it went. */
export function usePartySessionSave() {
  const note = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;
  onBeforeUnmount(() => {
    if (timer) clearTimeout(timer);
  });

  async function save(): Promise<void> {
    try {
      await $fetch("/api/party/host/sessions", { method: "POST" });
      note.value = "Session saved";
    } catch (err) {
      note.value = extractErrorMessage(err, "Couldn't save the session.");
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => (note.value = null), NOTE_MS);
  }

  return { note, save };
}
