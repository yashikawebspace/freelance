// Helpers for surgical TanStack Query cache patches (optimistic updates + realtime prepends).
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import type { Page } from '@fos/shared';

type Infinite<T> = InfiniteData<Page<T>, string | undefined>;
export type Snapshot = Array<[QueryKey, unknown]>;

/** Map every item of every cached infinite list under `[root, 'list', …]`. Return null to remove an item. */
export function patchInfiniteLists<T extends { id: string }>(
  qc: QueryClient,
  root: string,
  fn: (item: T, filters: Record<string, unknown>) => T | null,
): Snapshot {
  const snapshot = qc.getQueriesData({ queryKey: [root, 'list'] });
  for (const [key, data] of snapshot) {
    if (!data) continue;
    const filters = ((key as unknown[])[2] ?? {}) as Record<string, unknown>;
    const d = data as Infinite<T>;
    qc.setQueryData<Infinite<T>>(key, {
      ...d,
      pages: d.pages.map((p) => ({
        ...p,
        items: p.items.map((it) => fn(it, filters)).filter((x): x is T => x !== null),
      })),
    });
  }
  return snapshot;
}

/** Insert an item at the top of the first page of every matching cached list (dedup by id). */
export function prependToInfiniteLists<T extends { id: string }>(
  qc: QueryClient,
  root: string,
  item: T,
  accept: (filters: Record<string, unknown>) => boolean = () => true,
): void {
  for (const [key, data] of qc.getQueriesData({ queryKey: [root, 'list'] })) {
    if (!data) continue;
    const filters = ((key as unknown[])[2] ?? {}) as Record<string, unknown>;
    if (!accept(filters)) continue;
    const d = data as Infinite<T>;
    if (d.pages.some((p) => p.items.some((it) => it.id === item.id))) continue;
    const [first, ...rest] = d.pages;
    if (!first) continue;
    qc.setQueryData<Infinite<T>>(key, { ...d, pages: [{ ...first, items: [item, ...first.items] }, ...rest] });
  }
}

export function restoreSnapshot(qc: QueryClient, snapshot: Snapshot | undefined): void {
  snapshot?.forEach(([key, data]) => qc.setQueryData(key, data));
}
