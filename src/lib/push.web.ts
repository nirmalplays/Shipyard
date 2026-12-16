// Web has no push registration (phones only), so this stays a no-op. Keeping expo-notifications out of the web bundle
// also removes its "push token listeners are not supported on web" console warning.
export function usePushNotifications(_userId: string | null | undefined) {}
export async function unregisterPush() {}
/** Web never asks for phone notification permission: the "turn on notifications" card stays hidden. */
export function usePushPermission(_userId: string | null | undefined) {
  return { off: false, turnOn: async () => {} };
}

export function setActivePath(_path: string) {}
export function takePendingHref(): string | null {
  return null;
}
export function setPushReady(_r: boolean) {}
