import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { useLocale } from '../../context/LocaleContext';
import { disableWebPush, enableWebPush, webPushState, type WebPushState } from '../../lib/webPush';
import { Button } from '../ui/kit';
import Swal from '../../utils/swal';

// Turns desktop notifications (Web Push) on or off for this browser.
// hideWhenOn: render nothing once notifications are on (the header dropdown only
// prompts to turn them on; turning off lives in settings).
export default function DesktopNotificationsToggle({ compact = false, hideWhenOn = false }: { compact?: boolean; hideWhenOn?: boolean }) {
  const { t } = useLocale();
  const [state, setState] = useState<WebPushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    webPushState().then((s) => alive && setState(s)).catch(() => alive && setState('unavailable'));
    return () => {
      alive = false;
    };
  }, []);

  if (!state) return null;
  if (hideWhenOn && state === 'on') return null;

  const toggle = async () => {
    setBusy(true);
    try {
      const next = state === 'on' ? await disableWebPush() : await enableWebPush();
      setState(next);
      if (next === 'on' || state === 'on')
        Swal.fire({ icon: 'success', title: t(next === 'on' ? 'turnedOn' : 'turnedOff', 'notifications'), timer: 1500, showConfirmButton: false });
    } catch {
      Swal.fire({ icon: 'error', title: t('failed', 'notifications') });
    } finally {
      setBusy(false);
    }
  };

  const text = {
    on: t('desktopOn', 'notifications'),
    off: t('desktopOff', 'notifications'),
    denied: t('desktopDenied', 'notifications'),
    unsupported: t('desktopUnsupported', 'notifications'),
    unavailable: t('desktopUnavailable', 'notifications'),
  }[state];
  const canToggle = state === 'on' || state === 'off';

  return (
    <div className={`flex items-start gap-3 ${compact ? '' : 'rounded-xl border border-slate-200 p-4 dark:border-slate-800'}`}>
      <BellRing className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{t('desktopTitle', 'notifications')}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{text}</p>
      </div>
      {canToggle && (
        <Button size="sm" variant={state === 'on' ? 'secondary' : 'primary'} loading={busy} onClick={toggle}>
          {state === 'on' ? t('turnOff', 'notifications') : t('turnOn', 'notifications')}
        </Button>
      )}
    </div>
  );
}
