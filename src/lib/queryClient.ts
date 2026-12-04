import { MutationCache, QueryClient } from "@tanstack/react-query";
import { broadcastInvalidate, listenForTabSync, syncTabsOf } from "./tabSync";

export const queryClient: QueryClient = new QueryClient({
  // The applicants table is filtered and paged on the server, so no
  // mutation can patch it in place; refetch it after any change (only runs
  // if the table is on screen, and the server re-reads just what changed).
  mutationCache: new MutationCache({
    onSuccess: (_data, _variables, _context, mutation) => {
      // Mutations that can't change applicants (e.g. marking a notification
      // read) opt out with meta: { skipApplicantsTable: true }.
      if (!mutation.meta?.skipApplicantsTable) queryClient.invalidateQueries({ queryKey: ["applicants", "table"] });
      // Lists edited in another tab (opened from a "Manage" link) reload there.
      broadcastInvalidate(syncTabsOf(mutation.meta));
    },
  }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      retry: 1,
      staleTime: 5 * 60 * 1000, // 5 minutes default
      gcTime: 30 * 60 * 1000, // 30 minutes (previously cacheTime)
    },
    mutations: {
      retry: 0,
    },
  },
});

listenForTabSync(queryClient);
