import { Bell, CalendarDays, Clock, LifeBuoy, Mail, MessageCircle, UserPlus, type LucideIcon } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import type { AppNotification } from '../../services/notificationsService';

const ICONS: Record<string, LucideIcon> = {
  newApplicant: UserPlus,
  interviewScheduled: CalendarDays,
  interviewReminder: Clock,
  whatsappReply: MessageCircle,
  newEmail: Mail,
  newInquiry: LifeBuoy,
};

function useTimeAgo() {
  const { t, locale } = useLocale();
  return (iso: string) => {
    const ms = Date.now() - new Date(iso).getTime();
    if (Number.isNaN(ms)) return '';
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return t('justNow', 'notifications');
    if (mins < 60) return t('minsAgo', 'notifications', { n: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('hoursAgo', 'notifications', { n: hours });
    const days = Math.floor(hours / 24);
    if (days < 7) return t('daysAgo', 'notifications', { n: days });
    return new Date(iso).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' });
  };
}

export default function NotificationItem({
  item,
  onOpen,
  compact = false,
}: {
  item: AppNotification;
  onOpen: (item: AppNotification) => void;
  compact?: boolean;
}) {
  const { locale } = useLocale();
  const ago = useTimeAgo();
  const unread = !item.readAt;
  const Icon = ICONS[item.kind] ?? Bell;
  const title = item.title?.[locale] || item.title?.en || '';
  const body = item.body?.[locale] || item.body?.en || '';
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={`flex w-full items-start gap-3 rounded-xl px-3 text-start transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 dark:hover:bg-white/5 ${
        compact ? 'py-2.5' : 'py-3'
      } ${unread ? 'bg-brand-50/60 dark:bg-brand-500/10' : ''}`}
    >
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-brand-500 dark:bg-slate-800">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className={`min-w-0 flex-1 truncate text-sm ${unread ? 'font-semibold text-slate-900 dark:text-white' : 'font-medium text-slate-700 dark:text-slate-300'}`}>
            {title}
          </span>
          <span className="shrink-0 text-xs text-slate-400">{ago(item.createdAt)}</span>
          {unread && <span className="size-2 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />}
        </span>
        {body && <span className={`mt-0.5 block text-sm text-slate-500 dark:text-slate-400 ${compact ? 'line-clamp-1' : 'line-clamp-2'}`}>{body}</span>}
      </span>
    </button>
  );
}
