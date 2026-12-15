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

if (enabled) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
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
  const href = response?.notification.request.content.data?.href;
  if (typeof href === 'string' && href.startsWith('/')) router.push(href as never);
}

/** Registers this phone for notifications while someone is signed in, and routes notification taps. */
export function usePushNotifications(userId: string | null | undefined) {
  useEffect(() => {
    if (!enabled || !userId) return;
    register().catch(() => undefined);
    // Tapped while the app was closed.
    Notifications.getLastNotificationResponseAsync().then(openFrom).catch(() => undefined);
    const tap = Notifications.addNotificationResponseReceivedListener(openFrom);
    const refresh = Notifications.addPushTokenListener(({ data }) => {
      if (typeof data === 'string') supabase.rpc('register_push_token', { p_token: data, p_platform: 'android' });
    });
    return () => {
      tap.remove();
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
