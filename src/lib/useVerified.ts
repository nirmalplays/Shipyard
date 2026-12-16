// How many verified skills (Skill Check certificates, 70%+) the signed-in member holds.
// null while loading or when signed out. Used for the gentle "verify" nudges.
import { useEffect, useState } from 'react';
import { verifiedSkills } from '../data/growth';
import { useStore } from '../data/store';

let cache: { uid: string; n: number; at: number } | null = null;

export function useMyVerifiedCount(): number | null {
  const { state, mode } = useStore();
  const uid = mode === 'cloud' ? state.meId : null;
  const [n, setN] = useState<number | null>(() => (cache && cache.uid === uid ? cache.n : null));
  useEffect(() => {
    if (!uid) return;
    let live = true;
    verifiedSkills(uid)
      .then((v) => {
        cache = { uid, n: v.length, at: Date.now() };
        if (live) setN(v.length);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [uid]);
  return uid ? n : null;
}
