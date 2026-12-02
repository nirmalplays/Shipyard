// Motion tokens from docs/ui-motion-spec.md ("Motion system"). Springs are react-native-reanimated withSpring configs.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export const duration = { instant: 100, fast: 200, base: 300, slow: 450 };

export const spring = {
  default: { damping: 20, stiffness: 220, mass: 1 },
  snappy: { damping: 18, stiffness: 320, mass: 1 },
  bouncy: { damping: 10, stiffness: 180, mass: 1 },
  gentle: { damping: 26, stiffness: 140, mass: 1 },
};

export const easeStandard = [0.2, 0.0, 0.0, 1.0] as const;
export const pressScale = 0.97;
export const stagger = { step: 30, max: 8 };

/** True when the OS "Reduce Motion" setting is on: swap movement for 150 ms cross-fades. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduced(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const on = () => setReduced(mq.matches);
      on();
      mq.addEventListener?.('change', on);
      return () => {
        alive = false;
        sub.remove();
        mq.removeEventListener?.('change', on);
      };
    }
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
