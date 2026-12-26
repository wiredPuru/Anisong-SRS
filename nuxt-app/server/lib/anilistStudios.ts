import { requestAniList } from "./anilist.ts";
import { isRecord, ProviderUnavailableError } from "./graphql.ts";

// AniList gives a studio's shows 25 at a time and allows 8 aliased pages per request.
const PAGES_PER_REQUEST = 8;
const MAX_REQUESTS = 8;

function buildQuery(firstPage: number): string {
  const pages = Array.from({ length: PAGES_PER_REQUEST }, (_, i) =>
    `p${i}: media(isMain: true, sort: POPULARITY_DESC, page: ${firstPage + i}, perPage: 25) { pageInfo { hasNextPage } nodes { id } }`,
  );
  return `query ($search: String) { Page(perPage: 10) { studios(search: $search) { name ${pages.join(" ")} } } }`;
}

/** Show ids in one answer for the studio with exactly this name, and whether more follow. */
export function parseStudioPages(data: Record<string, unknown> | null, name: string): { ids: number[]; hasMore: boolean } {
  if (!isRecord(data?.Page) || !Array.isArray(data.Page.studios)) throw new ProviderUnavailableError("AniList");
  const wanted = name.trim().toLowerCase();
  const ids: number[] = [];
  let hasMore = false;
  for (const studio of data.Page.studios) {
    if (!isRecord(studio) || typeof studio.name !== "string" || studio.name.trim().toLowerCase() !== wanted) continue;
    for (let i = 0; i < PAGES_PER_REQUEST; i++) {
      const page = studio[`p${i}`];
      if (!isRecord(page) || !Array.isArray(page.nodes)) throw new ProviderUnavailableError("AniList");
      ids.push(...page.nodes.flatMap((node) => (isRecord(node) && typeof node.id === "number" ? [node.id] : [])));
      if (i === PAGES_PER_REQUEST - 1 && isRecord(page.pageInfo) && page.pageInfo.hasNextPage === true) hasMore = true;
    }
  }
  return { ids, hasMore };
}

/** AniList ids of every show the studio is a main studio of; empty when AniList has no such studio. */
export async function fetchStudioShowIds(name: string): Promise<number[]> {
  const found = new Set<number>();
  for (let request = 0; request < MAX_REQUESTS; request++) {
    const { ids, hasMore } = await requestAniList(buildQuery(request * PAGES_PER_REQUEST + 1), { search: name }, (data) => parseStudioPages(data, name));
    for (const id of ids) found.add(id);
    if (!hasMore) break;
  }
  return [...found];
}
