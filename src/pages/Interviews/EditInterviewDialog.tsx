import { useState } from 'react';
import { useLocale } from '../../context/LocaleContext';
import { Button, Dialog, Field, inputClass, selectClass } from '../../components/ui/kit';
import {
  INTERVIEW_STATUSES,
  INTERVIEW_TYPES,
  type InterviewItem,
  fromLocalInput,
  personId,
  statusLabel,
  toLocalInput,
  typeLabel,
} from './interviewUtils';

export interface InterviewEdit {
  scheduledAt?: string;
  conductedBy?: string;
  type?: string;
  location?: string;
  videoLink?: string;
  status?: string;
}

// Reschedule / reassign / update one interview. Times are in the viewer's
// local time and saved as an ISO instant, like the schedule dialog.
export default function EditInterviewDialog({
  interview,
  users,
  saving,
  onClose,
  onSave,
}: {
  interview: InterviewItem;
  users: { _id: string; fullName?: string; email?: string }[];
  saving: boolean;
  onClose: () => void;
  onSave: (changes: InterviewEdit) => void;
}) {
  const { t } = useLocale();
  const [when, setWhen] = useState(toLocalInput(interview.scheduledAt));
  const [conductedBy, setConductedBy] = useState(personId(interview.conductedBy));
  const [type, setType] = useState(interview.type ?? '');
  const [location, setLocation] = useState(interview.location ?? '');
  const [videoLink, setVideoLink] = useState(interview.videoLink ?? '');
  const [status, setStatus] = useState(interview.status ?? 'scheduled');
  const [linkError, setLinkError] = useState(false);

  const submit = () => {
    const link = videoLink.trim();
    if (link && !/^https?:\/\/\S+$/i.test(link)) {
      setLinkError(true);
      return;
    }
    // Only what changed, so an untouched field is never overwritten.
    const changes: InterviewEdit = {};
    const scheduledAt = fromLocalInput(when);
    if (scheduledAt && when !== toLocalInput(interview.scheduledAt)) changes.scheduledAt = scheduledAt;
    if (conductedBy && conductedBy !== personId(interview.conductedBy)) changes.conductedBy = conductedBy;
    if (type !== (interview.type ?? '')) changes.type = type;
    if (location.trim() !== (interview.location ?? '')) changes.location = location.trim();
    if (link !== (interview.videoLink ?? '')) changes.videoLink = link;
    if (status !== (interview.status ?? 'scheduled')) changes.status = status;
    if (Object.keys(changes).length === 0) return onClose();
    onSave(changes);
  };

  // The current interviewer stays selectable even if they're not in the list.
  const currentId = personId(interview.conductedBy);
  const options = users.some((u) => u._id === currentId) || !currentId ? users : [{ _id: currentId, fullName: (interview.conductedBy as { fullName?: string })?.fullName }, ...users];

  return (
    <Dialog
      open
      onClose={onClose}
      title={t('editTitle', 'interview')}
      description={t('editWith', 'interview', { name: interview.applicant?.fullName ?? '—' })}
      footer={
        <>
          <Button onClick={onClose}>{t('cancel', 'interview')}</Button>
          <Button variant="primary" loading={saving} onClick={submit}>
            {t('save', 'interview')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('dateTime', 'interview')} htmlFor="iv-when">
          <input id="iv-when" type="datetime-local" className={inputClass} value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
        <Field label={t('status', 'interview')} htmlFor="iv-status">
          <select id="iv-status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value)}>
            {INTERVIEW_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s, t)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('interviewer', 'interview')} htmlFor="iv-by">
          <select id="iv-by" className={selectClass} value={conductedBy} onChange={(e) => setConductedBy(e.target.value)}>
            {!conductedBy && <option value="">{t('unassigned', 'interview')}</option>}
            {options.map((u) => (
              <option key={u._id} value={u._id}>
                {u.fullName || u.email || u._id}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('type', 'interview')} htmlFor="iv-type">
          <select id="iv-type" className={selectClass} value={type} onChange={(e) => setType(e.target.value)}>
            {!type && <option value="">—</option>}
            {INTERVIEW_TYPES.map((v) => (
              <option key={v} value={v}>
                {typeLabel(v, t)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('location', 'interview')} htmlFor="iv-loc" optional>
          <input id="iv-loc" className={inputClass} value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
        <Field label={t('videoLink', 'interview')} htmlFor="iv-link" optional hint={linkError ? 'https://…' : undefined}>
          <input
            id="iv-link"
            type="url"
            inputMode="url"
            className={`${inputClass} ${linkError ? 'border-rose-400' : ''}`}
            value={videoLink}
            onChange={(e) => {
              setVideoLink(e.target.value);
              setLinkError(false);
            }}
            placeholder="https://"
          />
        </Field>
      </div>
    </Dialog>
  );
}
