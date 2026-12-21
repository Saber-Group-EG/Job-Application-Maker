// Employee status as a coloured badge.
import { useLocale } from '../../context/LocaleContext';
import { Badge, type BadgeTone } from '../../pages/promos/components/PromoUI';
import type { EmployeeStatus } from '../../types/hr';

const STATUS_TONE: Record<EmployeeStatus, BadgeTone> = { active: 'green', on_leave: 'amber', terminated: 'slate' };

export function EmployeeStatusBadge({ status }: { status: EmployeeStatus }) {
  const { t } = useLocale();
  return <Badge tone={STATUS_TONE[status] || 'slate'}>{t(`status_${status}`, 'hr')}</Badge>;
}

