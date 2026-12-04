import { Bell, CalendarDays, Clock, LifeBuoy, Mail, MessageCircle, UserPlus, type LucideIcon } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { useNotificationPreferences, useSetNotificationPreference } from '../../hooks/queries/useNotifications';
import { Switch } from '../ui/kit';
import Swal from '../../utils/swal';

const ICONS: Record<string, LucideIcon> = {
  newApplicant: UserPlus,
  interviewScheduled: CalendarDays,
  interviewReminder: Clock,
  whatsappReply: MessageCircle,
  newEmail: Mail,
  newInquiry: LifeBuoy,
};

// One switch per kind of notification, for the signed-in user. Applies to the
// bell, the mobile app and desktop notifications alike.
export default function NotificationPreferences() {
  const { t } = useLocale();
  const { data, isLoading, isError, refetch } = useNotificationPreferences();
  const setPref = useSetNotificationPreference();

  return (
    <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{t('prefsTitle', 'notifications')}</p>
      <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">{t('prefsText', 'notifications')}</p>
      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      ) : isError || !Array.isArray(data?.kinds) ? (
        <p className="text-sm text-slate-500">
          {t('somethingWentWrong', 'common')}{' '}
          <button type="button" className="font-medium text-brand-600 hover:underline" onClick={() => refetch()}>
            {t('tryAgain', 'common')}
          </button>
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.kinds.map(({ kind, enabled }) => {
            const Icon = ICONS[kind] ?? Bell;
            const label = t(`kind_${kind}`, 'notifications');
            return (
              <li key={kind} className="flex items-center gap-3 py-2.5">
                <Icon className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800 dark:text-slate-200">{label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t(`kindDesc_${kind}`, 'notifications')}</p>
                </div>
                <Switch
                  checked={enabled}
                  label={label}
                  onChange={(next) =>
                    setPref.mutate(
                      { kind, enabled: next },
                      { onError: (e) => Swal.fire({ icon: 'error', title: t('prefsFailed', 'notifications'), text: e.message }) }
                    )
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
