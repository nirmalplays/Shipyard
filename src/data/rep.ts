// Rep values and levels from the PRD ("Reputation, XP, badges and seasons").

export const REP = {
  shipProject: 100,
  sprintWin: 150,
  sprintPlace: 75,
  bestAnswer: 25,
  mentorSession: 30,
  reviewAccepted: 15,
  endorsement: 20,
  dailyChallenge: 5,
  upvote: 1,
  upvoteDailyCap: 20,
  spamRemoved: -50,
} as const;

export const LEVELS = [
  { name: 'Rookie', min: 0, color: '#8B98A5' },
  { name: 'Builder', min: 250, color: '#4DA3FF' },
  { name: 'Shipper', min: 1000, color: '#2ECC71' },
  { name: 'Mentor', min: 3000, color: '#F5A524' },
  { name: 'Legend', min: 10000, color: '#FF5CA8' },
] as const;

export type LevelName = (typeof LEVELS)[number]['name'];

export function levelFor(rep: number) {
  let current: (typeof LEVELS)[number] = LEVELS[0];
  for (const l of LEVELS) if (rep >= l.min) current = l;
  const idx = LEVELS.findIndex((l) => l.name === current.name);
  const next = LEVELS[idx + 1];
  const progress = next ? (rep - current.min) / (next.min - current.min) : 1;
  return { ...current, next, progress: Math.max(0, Math.min(1, progress)) };
}

/** Rank tiers shown as dots and tags (DESIGN.md gold / silver; elite violet). Gold needs 1000 Rep. */
export function rankFor(rep: number): { name: 'Rookie' | 'Silver' | 'Gold' | 'Elite'; color: string | null; next?: { name: string; at: number } } {
  if (rep >= 3000) return { name: 'Elite', color: '#A78BFA' };
  if (rep >= 1000) return { name: 'Gold', color: '#F5C451', next: { name: 'Elite', at: 3000 } };
  if (rep >= 250) return { name: 'Silver', color: '#C0C4CC', next: { name: 'Gold', at: 1000 } };
  return { name: 'Rookie', color: null, next: { name: 'Silver', at: 250 } };
}

/** Anyone above Rookie can create an open group (PRD module 2). */
export function canCreateGroup(rep: number) {
  return rep >= LEVELS[1].min;
}

/** Stable public Builder ID shown on the card (#01482). */
export function builderId(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `#${String(h % 100000).padStart(5, '0')}`;
}
