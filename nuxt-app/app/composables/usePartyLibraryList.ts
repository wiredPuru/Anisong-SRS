import type { DeckScopeType } from "~/utils/scopePick";

export type LibraryView = DeckScopeType | "songs";

export interface LibraryGroupRow {
  id: number;
  label: string;
  sublabel: string | null;
  coverUrl: string | null;
  cardCount: number;
}

export interface LibrarySongRow {
  cardId: number;
  animeTitle: string;
  songTitle: string;
  artistName: string;
  themeSlot: string;
  downloaded: boolean;
  coverUrl: string | null;
}

interface LibraryPage {
  groups: LibraryGroupRow[];
  songs: LibrarySongRow[];
  total: number;
  hasMore: boolean;
}

export interface LibraryListQuery {
  view: LibraryView;
  group: { type: DeckScopeType; id: number } | null;
  q: string;
  filters?: string;
}

/** One scrolling list of the party library browser: a tab, or the songs inside an opened row. */
export function usePartyLibraryList(query: () => LibraryListQuery) {
  const groups = ref<LibraryGroupRow[]>([]);
  const songs = ref<LibrarySongRow[]>([]);
  const total = ref(0);
  const hasMore = ref(false);
  const loading = ref(false);
  const failed = ref(false);
  const requests = createLatestRequest();
  let page = 0;

  async function load(next: number) {
    const isCurrent = requests.start();
    loading.value = true;
    failed.value = false;
    try {
      const res = await $fetch<LibraryPage>("/api/party/host/library", { method: "POST", body: { ...query(), page: next } });
      if (!isCurrent()) return;
      groups.value = next === 1 ? res.groups : [...groups.value, ...res.groups];
      songs.value = next === 1 ? res.songs : [...songs.value, ...res.songs];
      total.value = res.total;
      hasMore.value = res.hasMore;
      page = next;
    } catch {
      if (isCurrent()) failed.value = true;
    } finally {
      if (isCurrent()) loading.value = false;
    }
  }

  function reload() {
    return load(1);
  }

  /** Drop the rows at once, so another tab's rows never show under this one. */
  function clear() {
    requests.invalidate();
    groups.value = [];
    songs.value = [];
    total.value = 0;
    hasMore.value = false;
    loading.value = false;
    failed.value = false;
    page = 0;
  }

  async function loadMore() {
    if (loading.value || failed.value || !hasMore.value) return;
    await load(page + 1);
  }

  return reactive({ groups, songs, total, hasMore, loading, failed, reload, clear, loadMore, retry: () => load(page + 1) });
}
