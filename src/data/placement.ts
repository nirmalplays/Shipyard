// Offline developer mode only. Real accounts are placed by the server (place_new_member / match_pod), which puts
// a new member into a Pod and stack/batch/college groups with other real people, or opens a new one for them.
import { DAILY_PROMPTS, time, uid } from './seed';
import type { AppState, Conversation, Message, User } from './types';

const { MIN } = time;

function m(conversationId: string, senderId: string, body: string, extra: Partial<Message> = {}): Message {
  return { id: uid('m'), conversationId, senderId, type: 'text', body, reactions: {}, createdAt: Date.now(), ...extra };
}

export function placeNewMember(state: AppState, me: User): AppState {
  const pod: Conversation = {
    id: uid('g'),
    kind: 'pod',
    title: `Your Pod · ${goalLabel(me.goal)}`,
    emoji: '',
    description: `Your close circle of devs at your level, all aiming for ${goalLabel(me.goal).toLowerCase()}.`,
    memberIds: [me.id],
    captainIds: [me.id],
    streak: 0,
    bestStreak: 0,
    lastReadAt: 0,
  };
  return {
    ...state,
    conversations: [
      pod,
      ...state.conversations.map((cv) => (cv.kind === 'pool' && !cv.memberIds.includes(me.id) ? { ...cv, memberIds: [...cv.memberIds, me.id] } : cv)),
    ],
    messages: [...state.messages, m(pod.id, 'bot', DAILY_PROMPTS[0], { type: 'prompt' })],
    notifications: [{ id: uid('n'), icon: 'users', text: `You're in ${pod.title}.`, href: `/chat/${pod.id}`, read: false, createdAt: Date.now() - MIN }, ...state.notifications],
  };
}

export const stackEmoji = (_stack: string) => '';

export function goalLabel(goal: User['goal']) {
  return { job: 'Job hunters', internship: 'Internship hunters', freelance: 'Freelancers', learning: 'Learners' }[goal];
}
