// Phone notifications (Android, Firebase Cloud Messaging). After sign-in the device's FCM token is stored in
// push_tokens; the database then pushes new notifications and chat messages through the `push` Edge Function.
// Tapping a notification opens the screen in its data.href.
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { supabase } from './supabase';

const enabled = Platform.OS === 'android';

/** The screen on top right now (e.g. "/chat/pool"), kept by the root layout. */
let activePath = '';
/**
 * Where a notification should open. Android hands FCM data over in different places depending on whether the app
 * was open, in the background or closed, so look in all of them.
 */
const hrefOf = (n: Notifications.Notification) => {
  const content = n.request.content as { data?: Record<string, unknown>; dataString?: string };
  const trigger = n.request.trigger as { remoteMessage?: { data?: Record<string, unknown> }; payload?: Record<string, unknown> } | null;
  let fromString: unknown;
  try {
    fromString = content.dataString ? (JSON.parse(content.dataString) as Record<string, unknown>).href : undefined;
  } catch {
    fromString = undefined;
  }
  for (const h of [content.data?.href, trigger?.remoteMessage?.data?.href, trigger?.payload?.href, fromString]) {
    if (typeof h === 'string' && h.startsWith('/')) return h;
  }
  return '';
};

// A tap that arrives before the app has finished signing in (cold start) waits here; the root layout opens it once
// the member is in, after its own "go to Home" redirect, so the tap isn't overridden.
let pendingHref: string | null = null;
let ready = false;
const handled = new Set<string>();
/** The root layout calls this once the signed-in app is showing; returns a tapped notification's screen, if any. */
export function takePendingHref(): string | null {
  ready = true;
  const h = pendingHref;
  pendingHref = null;
  return h;
}
export function setPushReady(r: boolean) {
  ready = r;
}

if (enabled) {
  Notifications.setNotificationHandler({
    // Like WhatsApp: no banner or sound for the chat you're already reading.
    handleNotification: async (n) => {
      const here = !!activePath && hrefOf(n) === activePath && AppState.currentState === 'active';
      return { shouldShowBanner: !here, shouldShowList: !here, shouldPlaySound: !here, shouldSetBadge: false };
    },
  });
}

/** Called on every navigation: remembers the open screen and clears its notifications from the tray. */
export function setActivePath(path: string) {
  activePath = path;
  if (!enabled || !path.startsWith('/chat/')) return;
  Notifications.getPresentedNotificationsAsync()
    .then((list) => Promise.all(list.filter((n) => hrefOf(n) === path).map((n) => Notifications.dismissNotificationAsync(n.request.identifier))))
    .catch(() => undefined);
}

async function register(): Promise<string | null> {
  if (!Device.isDevice) return null;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Messages and activity',
    // eslint-disable-next-line import/namespace -- re-exported enum the lint resolver misses
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 180, 120, 180],
    lightColor: '#7C5CFF',
  });
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return null;
  const { data } = await Notifications.getDevicePushTokenAsync();
  const token = typeof data === 'string' ? data : null;
  if (!token) return null;
  await supabase.rpc('register_push_token', { p_token: token, p_platform: 'android' });
  return token;
}

function openFrom(response: Notifications.NotificationResponse | null) {
  if (!response) return;
  // getLastNotificationResponseAsync returns the same tap on every launch: open it only once.
  const key = response.notification.request.identifier + ':' + response.notification.date;
  if (handled.has(key)) return;
  handled.add(key);
  try {
    Notifications.clearLastNotificationResponse();
  } catch {
    // older native builds
  }
  const href = hrefOf(response.notification) || '/notifications';
  if (!ready) {
    pendingHref = href;
    return;
  }
  router.push(href as never);
}

// Registered at load (not after sign-in) so a tap that launched the app is never missed.
if (enabled) {
  Notifications.addNotificationResponseReceivedListener(openFrom);
  Notifications.getLastNotificationResponseAsync().then(openFrom).catch(() => undefined);
}

/** Registers this phone for notifications while someone is signed in, and routes notification taps. */
export function usePushNotifications(userId: string | null | undefined) {
  useEffect(() => {
    if (!enabled || !userId) return;
    register().catch(() => undefined);
    const refresh = Notifications.addPushTokenListener(({ data }) => {
      if (typeof data === 'string') supabase.rpc('register_push_token', { p_token: data, p_platform: 'android' });
    });
    return () => {
      refresh.remove();
    };
  }, [userId]);
}

/** Call before signing out so this phone stops getting the old account's notifications. */
export async function unregisterPush() {
  if (!enabled || !Device.isDevice) return;
  try {
    const { data } = await Notifications.getDevicePushTokenAsync();
    if (typeof data === 'string') await supabase.rpc('unregister_push_token', { p_token: data });
  } catch {
    // ignore
  }
}

/**
 * Whether phone notifications are off for this app, plus a way to turn them on: asks again when Android still
 * allows it, otherwise opens the app's system settings. Re-checked whenever the app comes back to the front.
 */
export function usePushPermission(userId: string | null | undefined) {
  const [off, setOff] = useState(false);
  useEffect(() => {
    if (!enabled || !Device.isDevice) return;
    const check = () => Notifications.getPermissionsAsync().then((p) => setOff(p.status !== 'granted')).catch(() => undefined);
    check();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => sub.remove();
  }, []);
  const turnOn = async () => {
    const p = await Notifications.getPermissionsAsync();
    if (p.canAskAgain) {
      const r = await Notifications.requestPermissionsAsync();
      if (r.status === 'granted') {
        setOff(false);
        if (userId) register().catch(() => undefined);
        return;
      }
    }
    Linking.openSettings();
  };
  return { off, turnOn };
}
