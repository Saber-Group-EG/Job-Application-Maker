import type { QueryClient, QueryKey } from '@tanstack/react-query';

// Some lists (statuses, rejection reasons, question libraries) are edited in a
// new tab opened from a "Manage" link. When a mutation that changes one of them
// succeeds, the other open tabs of the app are told which queries to reload,
// so the change shows up there without a refresh. A mutation opts in with
// `meta: { syncTabs: [queryKey, ...] }`.

const channel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ats-query-sync') : null;

type SyncMessage = { type: 'invalidate'; queryKey: QueryKey };

export function broadcastInvalidate(queryKeys: readonly QueryKey[]) {
  if (!channel) return;
  queryKeys.forEach((queryKey) => {
    try {
      channel.postMessage({ type: 'invalidate', queryKey } satisfies SyncMessage);
    } catch {
      // A key that can't be cloned is skipped; the tab still reloads on return.
    }
  });
}

/** Reloads, in this tab, the queries another tab says have changed. */
export function listenForTabSync(queryClient: QueryClient) {
  if (!channel) return;
  channel.addEventListener('message', (event: MessageEvent<SyncMessage>) => {
    const data = event.data;
    if (data?.type === 'invalidate' && Array.isArray(data.queryKey)) {
      queryClient.invalidateQueries({ queryKey: data.queryKey });
    }
  });
}

/** Query keys a mutation asked to reload in the other tabs. */
export function syncTabsOf(meta: Record<string, unknown> | undefined): QueryKey[] {
  const keys = meta?.syncTabs;
  return Array.isArray(keys) ? (keys as QueryKey[]) : [];
}
