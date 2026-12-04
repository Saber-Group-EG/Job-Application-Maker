import { paths } from '../router/Paths';
import type { NotificationTarget } from '../services/notificationsService';

// Where clicking a notification goes. Keep in step with linkFor() in
// public/push-sw.js (desktop notifications open the same pages).
export function notificationLink(data?: NotificationTarget): string | null {
  if (!data) return null;
  if (data.emailId) return `${paths.applicants.mailPreview}?id=${encodeURIComponent(data.emailId)}`;
  if (data.inquiryId) return paths.inquiries.preview(data.inquiryId);
  if (data.interviewId && data.applicantId && data.kind !== 'newApplicant' && data.kind !== 'whatsappReply')
    return paths.applicants.interview(data.applicantId, data.interviewId);
  if (data.applicantId) return paths.applicants.details(data.applicantId);
  return null;
}
