// A global pause for live illustrations. Screens set it while the user scrolls so the UI thread spends every frame on
// the scroll, not on recomputing animated art; the art freezes on its current frame and resumes where it stopped.
import { makeMutable, useFrameCallback, useSharedValue } from 'react-native-reanimated';

export const fxPaused = makeMutable(false);

/** ScrollView props that pause live art during a drag and its momentum. */
export const pauseWhileScrolling = {
  onScrollBeginDrag: () => fxPaused.set(true),
  onMomentumScrollBegin: () => fxPaused.set(true),
  onScrollEndDrag: (e: { nativeEvent: { velocity?: { x: number; y: number } } }) => {
    const v = e.nativeEvent.velocity;
    if (!v || (Math.abs(v.y) < 0.05 && Math.abs(v.x) < 0.05)) fxPaused.set(false);
  },
  onMomentumScrollEnd: () => fxPaused.set(false),
};

/** Milliseconds of animation time, like Skia's useClock, but it stands still while fxPaused is set. */
export function usePausableClock() {
  const clock = useSharedValue(0);
  useFrameCallback((f) => {
    if (!fxPaused.get()) clock.set(clock.get() + Math.min(f.timeSincePreviousFrame ?? 16, 64));
  });
  return clock;
}
