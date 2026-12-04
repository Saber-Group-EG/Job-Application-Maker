import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsService, type NotificationListParams, type NotificationPreferences } from '../../services/notificationsService';

export const notificationKeys = {
  all: ['notifications'] as const,
  list: (params: NotificationListParams) => ['notifications', 'list', params] as const,
  unread: ['notifications', 'unread'] as const,
  preferences: ['notifications', 'preferences'] as const,
};

// How often the bell checks for new notifications while the dashboard is open
// (also on tab focus and when a desktop notification arrives).
const POLL_MS = 45_000;

// Notification writes don't touch applicants: no applicants-table refetch.
const meta = { skipApplicantsTable: true };

export function useNotificationList(params: NotificationListParams, enabled = true) {
  return useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: () => notificationsService.list(params),
    placeholderData: keepPreviousData,
    // Always current when shown (the app's default keeps data 5 minutes).
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    enabled,
  });
}

export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: notificationKeys.unread,
    queryFn: notificationsService.unreadCount,
    refetchInterval: POLL_MS,
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    // A failed check just waits for the next one.
    retry: false,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationsService.markRead(id),
    meta,
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsService.markAllRead(),
    meta,
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useNotificationPreferences() {
  return useQuery({ queryKey: notificationKeys.preferences, queryFn: notificationsService.preferences, staleTime: 0, refetchOnMount: true });
}

// Flips one kind right away in the screen; puts it back if saving fails.
export function useSetNotificationPreference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, enabled }: { kind: string; enabled: boolean }) => notificationsService.setPreferences({ [kind]: enabled }),
    meta,
    onMutate: async ({ kind, enabled }) => {
      await qc.cancelQueries({ queryKey: notificationKeys.preferences });
      const before = qc.getQueryData<NotificationPreferences>(notificationKeys.preferences);
      if (before)
        qc.setQueryData<NotificationPreferences>(notificationKeys.preferences, {
          kinds: before.kinds.map((k) => (k.kind === kind ? { ...k, enabled } : k)),
        });
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(notificationKeys.preferences, ctx.before);
    },
    onSuccess: (data) => qc.setQueryData(notificationKeys.preferences, data),
  });
}
