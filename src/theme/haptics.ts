// One haptic helper for the whole app (docs/ui-motion-spec.md "Haptics map"). Never call expo-haptics from screens.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { AppState, Platform } from 'react-native';

export type HapticType = 'tick' | 'tap' | 'press' | 'thud' | 'success' | 'warning' | 'error';
export type HapticLevel = 'full' | 'subtle' | 'off';

let level: HapticLevel = 'full';
let last = 0;

/** Settings → Haptics: Full (default), Subtle (only tick, tap and success) or Off. */
export function setHapticLevel(l: HapticLevel) {
  level = l;
  AsyncStorage.setItem(KEY, l).catch(() => {});
}
const KEY = 'shipyard-haptics';
/** Called once at start-up so the Settings choice survives restarts. */
export async function loadHapticLevel() {
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  if (v === 'full' || v === 'subtle' || v === 'off') level = v;
  return level;
}
export function getHapticLevel() {
  return level;
}

const web: Record<HapticType, number[]> = {
  tick: [6],
  tap: [10],
  press: [18],
  thud: [40],
  success: [12, 60, 24],
  warning: [24, 80, 24],
  error: [30, 50, 30, 50, 30],
};

const android: Record<HapticType, Haptics.AndroidHaptics> = {
  tick: Haptics.AndroidHaptics.Clock_Tick,
  tap: Haptics.AndroidHaptics.Virtual_Key,
  press: Haptics.AndroidHaptics.Keyboard_Tap,
  thud: Haptics.AndroidHaptics.Long_Press,
  success: Haptics.AndroidHaptics.Confirm,
  warning: Haptics.AndroidHaptics.Gesture_End, // closest available to the spec's Gesture_Threshold_Activate
  error: Haptics.AndroidHaptics.Reject,
};

export function haptic(t: HapticType) {
  if (level === 'off') return;
  if (level === 'subtle' && t !== 'tick' && t !== 'tap' && t !== 'success') return;
  if (AppState.currentState !== 'active') return;
  const now = Date.now();
  if (now - last < 50) return; // rate limit: drop, don't queue
  last = now;
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(web[t]);
      return;
    }
    if (Platform.OS === 'android') {
      Haptics.performAndroidHapticsAsync(android[t]).catch(() => {});
      return;
    }
    if (t === 'tick') Haptics.selectionAsync();
    else if (t === 'tap') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    else if (t === 'press') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    else if (t === 'thud') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    else if (t === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else if (t === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  } catch {
    // haptics are best-effort
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Win pattern: press, 80 ms, press, 120 ms, success (rank up, game won, badge). */
export async function winPattern() {
  haptic('press');
  await wait(80);
  last = 0;
  haptic('press');
  await wait(120);
  last = 0;
  haptic('success');
}
