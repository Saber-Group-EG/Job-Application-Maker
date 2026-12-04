import axios from '../config/axios';
import { getErrorMessage } from '../utils/errorHandler';

// Where a notification leads (the same data the mobile app's pushes carry).
export interface NotificationTarget {
  kind?: string;
  applicantId?: string;
  interviewId?: string;
  tab?: string;
  emailId?: string;
  inquiryId?: string;
  notificationId?: string;
}

export interface AppNotification {
  _id: string;
  kind: string;
  title: { en?: string; ar?: string };
  body: { en?: string; ar?: string };
  data?: NotificationTarget;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  data: AppNotification[];
  page: number;
  totalPages: number;
  totalCount: number;
  unreadCount: number;
}

export interface NotificationListParams {
  page?: number;
  limit?: number;
  unread?: boolean;
}

async function call<T>(fn: () => Promise<{ data: T }>): Promise<T> {
  try {
    return (await fn()).data;
  } catch (error) {
    throw new Error(getErrorMessage(error));
  }
}

export const notificationsService = {
  list: (params: NotificationListParams) =>
    call<NotificationPage>(() =>
      axios.get('/notifications', { params: { page: params.page ?? 1, limit: params.limit ?? 20, ...(params.unread && { unread: true }) } })
    ),
  unreadCount: () => call<{ count: number }>(() => axios.get('/notifications/unread-count')).then((r) => r.count ?? 0),
  markRead: (id: string) => call<{ count: number }>(() => axios.post(`/notifications/${encodeURIComponent(id)}/read`)),
  markAllRead: () => call<{ count: number }>(() => axios.post('/notifications/read-all')),

  // Desktop notifications (Web Push).
  webPushKey: () => call<{ key: string | null }>(() => axios.get('/notifications/web-push/key')).then((r) => r.key),
  subscribeWebPush: (subscription: PushSubscriptionJSON, lang: 'en' | 'ar') =>
    call(() => axios.post('/notifications/web-push', { subscription, lang })),
  unsubscribeWebPush: (endpoint: string) => call(() => axios.delete('/notifications/web-push', { data: { endpoint } })),
};
