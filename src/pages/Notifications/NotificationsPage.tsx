import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Bell, CheckCheck, CheckCircle2 } from 'lucide-react';
import PageMeta from '../../components/common/PageMeta';
import { useLocale } from '../../context/LocaleContext';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationList,
  useUnreadNotificationCount,
} from '../../hooks/queries/useNotifications';
import type { AppNotification } from '../../services/notificationsService';
import { notificationLink } from '../../utils/notificationLink';
import { Button, Card, CardToolbar, EmptyState, ErrorState, PageShell, Pagination, Segmented } from '../../components/ui/kit';
import NotificationItem from '../../components/notifications/NotificationItem';
import DesktopNotificationsToggle from '../../components/notifications/DesktopNotificationsToggle';
import NotificationPreferences from '../../components/notifications/NotificationPreferences';
import Swal from '../../utils/swal';

const PAGE_SIZE = 20;
type Filter = 'all' | 'unread';

export default function NotificationsPage() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const unread = useUnreadNotificationCount().data ?? 0;
  const { data, isLoading, isError, error, refetch, isFetching, isPlaceholderData } = useNotificationList({
    page,
    limit: PAGE_SIZE,
    unread: filter === 'unread',
  });
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const items = data?.data ?? [];

  // /notifications#settings (the bell's gear) scrolls to the settings.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#settings') document.getElementById('settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash]);

  const open = (n: AppNotification) => {
    if (!n.readAt) markRead.mutate(n._id);
    const link = notificationLink(n.data);
    if (link) navigate(link);
  };

  const readAll = () =>
    markAll.mutate(undefined, {
      onSuccess: () => Swal.fire({ icon: 'success', title: t('allRead', 'notifications'), timer: 1500, showConfirmButton: false }),
      onError: (e) => Swal.fire({ icon: 'error', title: e.message }),
    });

  return (
    <PageShell
      title={t('title', 'notifications')}
      subtitle={t('subtitle', 'notifications')}
      actions={
        unread > 0 ? (
          <Button variant="secondary" icon={<CheckCheck className="size-4" />} loading={markAll.isPending} onClick={readAll}>
            {t('markAllRead', 'notifications')}
          </Button>
        ) : undefined
      }
    >
      <PageMeta title={t('pageTitle', 'notifications')} description={t('pageDesc', 'notifications')} />


      <Card>
        <CardToolbar>
          <Segmented<Filter>
            ariaLabel={t('filter', 'notifications')}
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setPage(1);
            }}
            options={[
              { value: 'all', label: t('all', 'notifications') },
              { value: 'unread', label: unread > 0 ? `${t('unread', 'notifications')} (${unread > 99 ? '99+' : unread})` : t('unread', 'notifications') },
            ]}
          />
        </CardToolbar>

        {isLoading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : items.length === 0 ? (
          filter === 'unread' ? (
            <EmptyState icon={<CheckCircle2 className="size-6" />} title={t('emptyUnread', 'notifications')} text={t('emptyUnreadText', 'notifications')} />
          ) : (
            <EmptyState icon={<Bell className="size-6" />} title={t('empty', 'notifications')} text={t('emptyText', 'notifications')} />
          )
        ) : (
          <div className={`divide-y divide-slate-100 p-2 dark:divide-slate-800 ${isFetching && isPlaceholderData ? 'opacity-60' : ''}`}>
            {items.map((n) => (
              <NotificationItem key={n._id} item={n} onOpen={open} />
            ))}
          </div>
        )}

        {data && data.totalPages > 1 && (
          <Pagination page={page} totalPages={data.totalPages} totalCount={data.totalCount} onChange={setPage} busy={isFetching} />
        )}
      </Card>

      <section id="settings" className="mt-6 space-y-3">
        <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{t('settings', 'notifications')}</h2>
        <DesktopNotificationsToggle />
        <NotificationPreferences />
      </section>
    </PageShell>
  );
}
