// Web has no push registration (phones only), so this stays a no-op. Keeping expo-notifications out of the web bundle
// also removes its "push token listeners are not supported on web" console warning.
export function usePushNotifications(_userId: string | null | undefined) {}
export async function unregisterPush() {}
