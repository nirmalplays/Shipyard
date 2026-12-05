// Apply over-the-air fixes right away. expo-updates on its own downloads an update during one launch and only runs it
// on the next, so members kept seeing already-fixed bugs. Here: check at launch and whenever the app returns to the
// foreground (at most every 15 minutes); when a new update has downloaded, reload into it.
import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

const EVERY_MS = 15 * 60 * 1000;

export function useAutoUpdate() {
  useEffect(() => {
    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;
    let last = 0;
    let busy = false;
    const run = async () => {
      if (busy || Date.now() - last < EVERY_MS) return;
      busy = true;
      last = Date.now();
      try {
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable) return;
        const got = await Updates.fetchUpdateAsync();
        if (got.isNew) await Updates.reloadAsync();
      } catch {
        // Offline or the update server is down: try again on the next foreground.
      } finally {
        busy = false;
      }
    };
    run();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    return () => sub.remove();
  }, []);
}
