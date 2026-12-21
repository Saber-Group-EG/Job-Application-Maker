// Attendance display bits shared by the attendance pages.
import { useLocale } from '../../context/LocaleContext';
import { Badge, type BadgeTone } from '../../pages/promos/components/PromoUI';
import type { DayStatus } from '../../types/hr';

const TONE: Record<DayStatus, BadgeTone> = {
  present: 'green', absent: 'red', leave: 'blue', half_leave: 'blue', holiday: 'slate', off: 'slate', unscheduled: 'slate', upcoming: 'slate',
};

export function DayStatusBadge({ status }: { status: DayStatus }) {
  const { t } = useLocale();
  return <Badge tone={TONE[status] || 'slate'}>{t(`day_${status}`, 'hr')}</Badge>;
}

