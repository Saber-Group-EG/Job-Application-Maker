import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { notificationKeys, useMarkNotificationRead, useUnreadNotificationCount } from './queries/useNotifications';
import { refreshWebPush } from '../lib/webPush';

const PREFIX = /^\(\d+\+?\) /;

/**
 * Mounted once in the dashboard layout. Keeps the unread count visible
 * outside the bell (tab title "(3) …", installed app's icon badge), handles
 * desktop notifications (refresh on arrival, in-app navigation on click), and
 * marks a notification read when a page opens with ?notification=<id>.
 */
export function useNotificationSignals() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const unread = useUnreadNotificationCount().data ?? 0;
  const markRead = useMarkNotificationRead();

  // A new count from the poll: lists shown or cached are refreshed too.
  useEffect(() => {
    qc.invalidateQueries({ queryKey: ['notifications', 'list'] });
  }, [unread, qc]);

  // "(3) Page title": re-applied whenever a page sets its own title.
  useEffect(() => {
    const label = unread > 99 ? '99+' : String(unread);
    const apply = () => {
      const base = document.title.replace(PREFIX, '');
      const next = unread > 0 ? `(${label}) ${base}` : base;
      if (document.title !== next) document.title = next;
    };
    apply();
    const titleEl = document.querySelector('title');
    const observer = titleEl ? new MutationObserver(apply) : null;
    if (titleEl) observer?.observe(titleEl, { childList: true, characterData: true, subtree: true });
    return () => {
      observer?.disconnect();
      document.title = document.title.replace(PREFIX, '');
    };
  }, [unread]);

  // Icon badge when the dashboard is installed as an app.
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (!nav.setAppBadge) return;
    (unread > 0 ? nav.setAppBadge(unread) : nav.clearAppBadge?.())?.catch(() => {});
  }, [unread]);

  // Messages from the service worker (public/push-sw.js).
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      const msg = e.data as { type?: string; url?: string } | null;
      if (msg?.type === 'sg-notification') qc.invalidateQueries({ queryKey: notificationKeys.all });
      if (msg?.type === 'sg-open' && typeof msg.url === 'string' && msg.url.startsWith('/')) navigate(msg.url);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [qc, navigate]);

  // Opened from a desktop notification: mark it read, tidy the address.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const id = params.get('notification');
    if (!id) return;
    markRead.mutate(id);
    params.delete('notification');
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  // Keep this browser's desktop-notification subscription current.
  useEffect(() => {
    refreshWebPush();
  }, []);
}
