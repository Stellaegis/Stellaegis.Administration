export const PAGE_SIZE = 50;

/** What a search takes: that of the accounts, and those of the registry. */
export const SEARCH_LENGTH = 200;

/** A page of a list, as every search answers it: how many there are in all, whatever is looked for. */
export type Page<T> = { items: T[]; totalCount: number; continuationToken: string | null };

/** What is looked for, and where the page starts, as the last one said. */
export type Wanted = { search: string; after: string };

/** The same, in the address of a route. */
export function queryOf({ search, after }: Wanted): string {
  const query = new URLSearchParams({ take: String(PAGE_SIZE) });
  if (search) {
    query.set('search', search);
  }
  if (after) {
    query.set('continuationToken', after);
  }
  return query.toString();
}
