import { useState } from 'react';
import { Bell, CheckCheck, Settings } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Dropdown } from '../ui/dropdown/Dropdown';
import { useLocale } from '../../context/LocaleContext';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationList,
  useUnreadNotificationCount,
} from '../../hooks/queries/useNotifications';
import type { AppNotification } from '../../services/notificationsService';
import { notificationLink } from '../../utils/notificationLink';
import { paths } from '../../router/Paths';
import NotificationItem from '../notifications/NotificationItem';
import DesktopNotificationsToggle from '../notifications/DesktopNotificationsToggle';

const LATEST = { page: 1, limit: 10 };

// The header bell: unread count, the latest notifications, mark read, and a
// link to the full list. Same notifications as the mobile app.
export default function NotificationDropdown() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const unread = useUnreadNotificationCount().data ?? 0;
  const { data, isLoading, isError, refetch } = useNotificationList(LATEST, isOpen);
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const items = data?.data ?? [];
  const close = () => setIsOpen(false);

  const open = (n: AppNotification) => {
    if (!n.readAt) markRead.mutate(n._id);
    close();
    navigate(notificationLink(n.data) ?? paths.notifications);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={unread > 0 ? `${t('open', 'notifications')} (${t('unreadCount', 'notifications', { count: unread })})` : t('open', 'notifications')}
        aria-expanded={isOpen}
        className="dropdown-toggle relative flex h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-white dark:ring-gray-900">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <Dropdown
        isOpen={isOpen}
        onClose={close}
        className="fixed inset-x-3 top-16 flex max-w-none max-h-[min(560px,calc(100vh-6rem))] flex-col p-2 sm:absolute sm:inset-x-auto sm:top-full sm:end-0 sm:w-[380px]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-2 pb-2 pt-1 dark:border-gray-800">
          <div>
            <h5 className="text-base font-semibold text-gray-800 dark:text-gray-100">{t('title', 'notifications')}</h5>
            {unread > 0 && <p className="text-xs text-gray-500">{t('unreadCount', 'notifications', { count: unread })}</p>}
          </div>
          {unread > 0 && (
            <button
              type="button"
              onClick={() => markAll.mutate()}
              disabled={markAll.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-brand-600 hover:bg-brand-50 disabled:opacity-50 dark:text-brand-400 dark:hover:bg-brand-500/10"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              {t('markAllRead', 'notifications')}
            </button>
          )}
        </div>

        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto py-1">
          {isLoading ? (
            <div className="space-y-2 p-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : isError ? (
            <div className="p-6 text-center text-sm text-gray-500">
              <p>{t('somethingWentWrong', 'common')}</p>
              <button type="button" className="mt-1 font-medium text-brand-600 hover:underline" onClick={() => refetch()}>
                {t('tryAgain', 'common')}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <Bell className="size-6 text-gray-300" aria-hidden="true" />
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('empty', 'notifications')}</p>
              <p className="text-xs text-gray-500">{t('emptyText', 'notifications')}</p>
            </div>
          ) : (
            items.map((n) => <NotificationItem key={n._id} item={n} onOpen={open} compact />)
          )}
        </div>

        <div className="space-y-2 border-t border-gray-100 px-2 pt-2 dark:border-gray-800">
          <DesktopNotificationsToggle compact hideWhenOn />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                close();
                navigate(paths.notifications);
              }}
              className="flex-1 rounded-lg px-3 py-2 text-center text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5"
            >
              {t('viewAll', 'notifications')}
            </button>
            <button
              type="button"
              onClick={() => {
                close();
                navigate(paths.misc.accountSettingsTab('notifications'));
              }}
              aria-label={t('settings', 'notifications')}
              title={t('settings', 'notifications')}
              className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/5"
            >
              <Settings className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Dropdown>
    </div>
  );
}
