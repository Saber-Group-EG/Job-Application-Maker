// Desktop notifications for the dashboard (Web Push through the PWA's service
// worker; its push handler is public/push-sw.js).
import { notificationsService } from '../services/notificationsService';

export type WebPushState = 'unsupported' | 'unavailable' | 'denied' | 'off' | 'on';

export const webPushSupported = () =>
  typeof window !== 'undefined' &&
  window.isSecureContext &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

const lang = (): 'en' | 'ar' => (localStorage.getItem('locale') === 'ar' ? 'ar' : 'en');

// Base64url (the VAPID key) to the bytes PushManager wants.
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// The service worker registration, if the PWA registered one (not in `vite dev`).
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!webPushSupported()) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (!existing) return null;
  return navigator.serviceWorker.ready;
}

export async function webPushState(): Promise<WebPushState> {
  if (!webPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  if (!reg) return 'unavailable';
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

// Asks for permission (must run from a click) and subscribes this browser.
export async function enableWebPush(): Promise<WebPushState> {
  if (!webPushSupported()) return 'unsupported';
  const key = await notificationsService.webPushKey();
  const reg = await registration();
  if (!key || !reg) return 'unavailable';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await notificationsService.subscribeWebPush(sub.toJSON(), lang());
  return 'on';
}

export async function disableWebPush(): Promise<WebPushState> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await notificationsService.unsubscribeWebPush(sub.endpoint).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return 'off';
}

// On each visit: tell the server this browser is still subscribed (and in
// which language), so a re-created subscription or a new user is picked up.
export async function refreshWebPush(): Promise<void> {
  if (!webPushSupported() || Notification.permission !== 'granted') return;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub) await notificationsService.subscribeWebPush(sub.toJSON(), lang()).catch(() => {});
}

// Signing out: this browser must stop getting the user's notifications.
// Runs while still signed in (the request needs the token); never throws.
export async function unsubscribeWebPushOnSignOut(): Promise<void> {
  try {
    await Promise.race([disableWebPush(), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    /* signing out anyway */
  }
}
