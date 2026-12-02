// Fixed lists the app needs (stacks, cities, roles, the Shipyard bot, daily prompts) and the empty starting state.
// There is deliberately no made-up community here: every person, post, group and Thread is created by real members.
import type { AppState } from './types';

export const STATE_VERSION = 3;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

let counter = 0;
export const uid = (prefix = 'id') =>
  `${prefix}_${Date.now().toString(36)}_${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const STACKS = [
  'React',
  'React Native',
  'Flutter',
  'Node.js',
  'Python',
  'Java',
  'Go',
  'Django',
  'Next.js',
  'ML / AI',
  'DevOps',
  'UI/UX',
  'DSA',
  'JavaScript',
  'TypeScript',
  'C',
  'C++',
  'HTML/CSS',
  'Rust',
  'C#',
  'PHP',
  'Kotlin',
  'Android',
  'Swift',
  'iOS',
  'Web3',
  'Cloud',
  'Cybersecurity',
  'Data Science',
];

export const CITIES = ['Chennai', 'Bengaluru', 'Coimbatore', 'Hyderabad', 'Pune', 'Mumbai', 'Delhi', 'Remote'];

export const ROLES = ['Frontend dev', 'Backend dev', 'Full-stack dev', 'Mobile dev', 'ML engineer', 'Designer', 'DevOps'];

export const BOT = {
  id: 'bot',
  name: 'Shipyard Bot',
  username: 'shipyardbot',
  avatarColor: '#7C5CFF',
};

/** Conversation starters the bot posts into quiet Pods (one per day at most, server-side). */
export const DAILY_PROMPTS = [
  'What are you building today?',
  'Drop one thing you learned yesterday.',
  'Rate your week out of 10 and say why.',
  "What's one bug that wasted your time this week?",
  'Show your screen: what tab is open right now?',
  'Rejection, interview or offer this week? No judgement here.',
];

/** Empty state: only The Pool (the one chat everyone is in). Used before sign-in and by the offline developer mode. */
export function createSeedState(): AppState {
  return {
    version: STATE_VERSION,
    meId: null,
    onboarded: false,
    users: {},
    conversations: [
      {
        id: 'pool',
        kind: 'pool',
        title: 'The Pool',
        emoji: '',
        description: 'Everyone, one chat. Help, wins, memes, jobs and collabs.',
        memberIds: [],
        captainIds: [],
        streak: 0,
        bestStreak: 0,
        lastReadAt: 0,
      },
    ],
    messages: [],
    posts: [],
    squads: [],
    projects: [],
    wins: [],
    notifications: [],
    reports: [],
    repEvents: [],
    blocked: [],
    waitlists: [],
    celebrate: 0,
    threads: [],
    friendships: [],
    gamePlays: [],
  };
}

export const time = { MIN, HOUR, DAY };
