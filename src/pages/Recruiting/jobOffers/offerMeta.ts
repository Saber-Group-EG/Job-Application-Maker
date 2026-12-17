import type { BadgeTone } from '../../../components/ui/kit';
import type { OfferStatus } from '../../../services/jobOffersService';

export const OFFER_STATUSES: OfferStatus[] = ['draft', 'sent', 'accepted', 'rejected', 'expired'];

export const OFFER_STATUS_TONE: Record<OfferStatus, BadgeTone> = {
  draft: 'slate',
  sent: 'blue',
  accepted: 'green',
  rejected: 'red',
  expired: 'amber',
};

export const WORK_TYPE_TONE: Record<string, BadgeTone> = {
  'full-time': 'green',
  'part-time': 'blue',
  contract: 'amber',
  internship: 'slate',
};

export const offerStatusKey = (status: string) => `status${status.charAt(0).toUpperCase()}${status.slice(1)}`;

export const workTypeKey = (workType?: string) =>
  workType === 'full-time' ? 'fullTime' : workType === 'part-time' ? 'partTime' : workType || '';

// The company's own name for an offer status (Company settings), else the
// standard translation. Only the shown name changes: the status is the same.
export const offerStatusName = (
  status: OfferStatus,
  locale: string,
  t: (key: string, ns?: string) => string,
  labels?: Partial<Record<string, { en?: string; ar?: string }>> | null
) => {
  const own = labels?.[status];
  const name = (locale === 'ar' ? own?.ar || own?.en : own?.en || own?.ar)?.trim();
  return name || t(offerStatusKey(status), 'jobOffers');
};
