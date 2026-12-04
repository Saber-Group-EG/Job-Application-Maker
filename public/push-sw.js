/* Desktop notifications for the SG HIRING dashboard.
 * Loaded into the PWA's service worker (vite.config.ts, workbox.importScripts).
 * The server sends { title, body, badge, data } (application-maker,
 * services/push/webPush.js). */

// Keep in step with src/utils/notificationLink.ts.
function linkFor(data) {
  data = data || {};
  var enc = encodeURIComponent;
  var path = '/notifications';
  if (data.emailId) path = '/applicants/mail-preview?id=' + enc(data.emailId);
  else if (data.inquiryId) path = '/inquiries/' + enc(data.inquiryId);
  else if (data.interviewId && data.applicantId && data.kind !== 'newApplicant' && data.kind !== 'whatsappReply')
    path = '/applicant-details/' + enc(data.applicantId) + '/interview/' + enc(data.interviewId);
  else if (data.applicantId) path = '/applicant-details/' + enc(data.applicantId);
  // The page marks the notification read when it opens with this.
  if (data.notificationId) path += (path.indexOf('?') === -1 ? '?' : '&') + 'notification=' + enc(data.notificationId);
  return path;
}

self.addEventListener('push', function (event) {
  var msg = {};
  try {
    msg = event.data ? event.data.json() : {};
  } catch (e) {
    msg = { title: event.data ? event.data.text() : 'SG HIRING' };
  }
  var data = msg.data || {};
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(msg.title || 'SG HIRING', {
        body: msg.body || '',
        icon: '/pwa/icon-192.png',
        badge: '/pwa/icon-192.png',
        tag: data.notificationId || undefined,
        data: { url: linkFor(data) },
      }),
      // Open dashboard tabs refresh their bell right away.
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
        list.forEach(function (c) {
          c.postMessage({ type: 'sg-notification' });
        });
      }),
      self.navigator && self.navigator.setAppBadge && typeof msg.badge === 'number'
        ? (msg.badge > 0 ? self.navigator.setAppBadge(msg.badge) : self.navigator.clearAppBadge()).catch(function () {})
        : null,
    ])
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || '/notifications';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      // An open dashboard tab: bring it forward and let the app go there
      // (in-app navigation, no reload). Otherwise open a new tab.
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (new URL(c.url).origin === self.location.origin && 'focus' in c) {
          c.postMessage({ type: 'sg-open', url: url });
          return c.focus();
        }
      }
      return self.clients.openWindow(new URL(url, self.location.origin).href);
    })
  );
});
