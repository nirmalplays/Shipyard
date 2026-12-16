// A global pause for live illustrations. Screens set it while the user scrolls so the UI thread spends every frame on
// the scroll, not on recomputing animated art; the art freezes on its current frame and resumes where it stopped.
import React, { createContext, useContext, useEffect } from 'react';
import { makeMutable, useFrameCallback, useSharedValue, type SharedValue } from 'react-native-reanimated';

export const fxPaused = makeMutable(false);

// Safety net: if an end event never arrives (web, interrupted flings), resume anyway once scrolling has been quiet.
let resume: ReturnType<typeof setTimeout> | undefined;
const pause = () => {
  fxPaused.set(true);
  clearTimeout(resume);
  resume = setTimeout(() => fxPaused.set(false), 600);
};

/** ScrollView props that pause live art during a drag and its momentum. */
export const pauseWhileScrolling = {
  onScroll: pause,
  scrollEventThrottle: 100,
  onScrollBeginDrag: pause,
  onMomentumScrollBegin: pause,
  onScrollEndDrag: (e: { nativeEvent: { velocity?: { x: number; y: number } } }) => {
    const v = e.nativeEvent.velocity;
    if (!v || (Math.abs(v.y) < 0.05 && Math.abs(v.x) < 0.05)) fxPaused.set(false);
  },
  onMomentumScrollEnd: () => fxPaused.set(false),
};

/**
 * A local pause for one part of a screen, e.g. the Customize preview once it has scrolled out of view: everything
 * animated inside <FxPauseScope paused={sv}> freezes while sv is true.
 */
const ScopeCtx = createContext<SharedValue<boolean> | null>(null);
export function FxPauseScope({ paused, children }: { paused: SharedValue<boolean>; children: React.ReactNode }) {
  return React.createElement(ScopeCtx.Provider, { value: paused }, children);
}

/** Cosmetic animations tick at 30 fps: slow ambient motion looks the same and costs half the frame work. */
const STEP = 1000 / 30;

/**
 * Milliseconds of animation time, like Skia's useClock, but it stands still while fxPaused (scrolling) or the
 * enclosing FxPauseScope is set, and it advances in 30 fps steps so drawings recompute half as often.
 */
export function usePausableClock(active = true) {
  const scope = useContext(ScopeCtx);
  const clock = useSharedValue(0);
  const acc = useSharedValue(0);
  const cb = useFrameCallback((f) => {
    if (fxPaused.get() || (scope && scope.get())) return;
    const next = acc.get() + Math.min(f.timeSincePreviousFrame ?? 16, 64);
    acc.set(next);
    if (next - clock.get() >= STEP) clock.set(next);
  }, active);
  // Still art (lists, tiles) runs no per-frame callback at all.
  useEffect(() => {
    cb.setActive(active);
  }, [active, cb]);
  return clock;
}
