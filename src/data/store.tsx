// App store. Two modes behind one API:
//  - demo:  everything local (AsyncStorage) with simulated community replies.
//  - cloud: Supabase auth + data + realtime for every module (see data/cloud.ts).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { LEGAL_VERSION } from './legal';
import type { RealtimeChannel } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as RNAppState, Platform } from 'react-native';
import { cloudConfigured, supabase } from '../lib/supabase';
import { unregisterPush } from '../lib/push';
import { cloud, fetchConversation, fetchMessagesSince, fetchUserPosts, loadBuild, loadCloud, subscribe } from './cloud';
import { eraseMemberFiles } from './privacy';
import { placeNewMember } from './placement';
import { REP } from './rep';
import { createSeedState, STATE_VERSION, uid } from './seed';
import { Ranked, rankForYou } from './feed';
import { pointsFor, scoreStackle, todaysPuzzles } from './games';
import { inAppBrowser, openInRealBrowser } from './inAppBrowser';
import type {
  AppState,
  Conversation,
  Friendship,
  GamePlay,
  MediaInfo,
  Message,
  MessageTag,
  Thread,
  Opening,
  Post,
  PostReaction,
  Project,
  Report,
  Squad,
  User,
  WinType,
} from './types';

/** 'mfa': signed in with a password but the account has 2FA, so the 6-digit code is still needed (see TwoFactorPrompt). */
export type Mode = 'loading' | 'signedOut' | 'demo' | 'cloud' | 'mfa';

/** True when this session must still pass the authenticator-app check (the account has a verified 2FA factor). */
async function needsSecondFactor() {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
}

const DEMO_KEY = 'shipyard-state';
const MODE_KEY = 'shipyard-mode';
const AUTH_LINKS_KEY = 'shipyard-auth-links-done';
/** Ambassador invite code from a /welcome?invite= link, redeemed right after the new profile is created. */
export const INVITE_KEY = 'shipyard-invite';
const cloudKey = (id: string) => `shipyard-cloud-${id}`;
const today = () => new Date().toISOString().slice(0, 10);


type Updater = (s: AppState) => AppState;

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** True when a fresh profile row differs from what we have only in presence / login-streak fields. */
/** A picture/voice note whose upload finished after we first saw the message. */
function mediaArrived(have: Message, fresh: Message): boolean {
  return !!fresh.media?.path && !have.media?.path && !have.media?.uri;
}

function presenceOnly(cur: User, next: User): boolean {
  const skip = new Set(['lastSeenAt', 'loginStreak', 'streak', 'following', 'college']);
  for (const k of Object.keys(next) as (keyof User)[]) {
    if (skip.has(k)) continue;
    if (JSON.stringify(cur[k]) !== JSON.stringify(next[k])) return false;
  }
  return true;
}

function upsertById<T extends { id: string }>(list: T[], item: T, atStart = false): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i === -1) return atStart ? [item, ...list] : [...list, item];
  const copy = list.slice();
  copy[i] = { ...copy[i], ...item };
  return copy;
}

function addRep(s: AppState, userId: string, action: string, points: number): AppState {
  const u = s.users[userId];
  if (!u) return s;
  return {
    ...s,
    users: { ...s.users, [userId]: { ...u, rep: Math.max(0, u.rep + points) } },
    repEvents: [{ id: uid('rep'), userId, action, points, createdAt: Date.now() }, ...s.repEvents],
  };
}

function notify(s: AppState, icon: string, text: string, href?: string): AppState {
  return {
    ...s,
    notifications: [{ id: uid('n'), icon, text, href, read: false, createdAt: Date.now() }, ...s.notifications],
  };
}

export interface NewMessage {
  type?: Message['type'];
  body: string;
  code?: string;
  lang?: string;
  poll?: Message['poll'];
  replyToId?: string;
  tag?: MessageTag;
  parentId?: string;
  media?: MediaInfo;
}

export type GameType = GamePlay['type'];
export interface GameSession {
  /** The right answer, sent by the server only after the game is finished. */
  answer?: string;
  gameId: string;
  type: GameType;
  puzzle: { lang?: string; code?: string; options?: string[]; lines?: string[]; hint?: string; length?: number };
  play: GamePlay;
}
export interface GameResult {
  solved: boolean;
  points: number;
  seconds: number;
  answer?: string;
  beatPct?: number | null;
  marks?: string;
  done?: boolean;
}
export interface LeaderRow {
  userId: string;
  name: string;
  college: string;
  points: number;
  rank: number;
}

const istDate = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export interface OnboardingProfile {
  name: string;
  username: string;
  role: string;
  stack: string[];
  experience: User['experience'];
  goal: User['goal'];
  /** All goals picked at sign-up, main goal first. */
  goals: User['goal'][];
  gradYear: number | null;
  city: string;
  college: string;
}

async function readJSON(key: string): Promise<AppState | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as AppState) : null;
    return parsed && parsed.version === STATE_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

function useStoreValue() {
  const [state, setState] = useState<AppState | null>(null);
  const [mode, setMode] = useState<Mode>('loading');
  const [error, setError] = useState<string | null>(null);
  /** Signed in from a password-reset link: ask for a new password. */
  const [recovery, setRecovery] = useState(false);
  // True while the code-based reset runs: its verifyOtp fires PASSWORD_RECOVERY, but that flow already sets the new
  // password itself, so the "Choose a new password" sheet must not open a second time.
  const resettingByCode = useRef(false);
  const modeRef = useRef<Mode>('loading');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const channel = useRef<RealtimeChannel | null>(null);
  const buildRefresh = useRef<() => void>(() => {});
  const catchUpRef = useRef<() => void>(() => {});
  const reconnectRef = useRef<() => void>(() => {});
  const heartbeatTimer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  // Short-lived message for server refusals (content filter, rate limits).
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);
  const stateRef = useRef<AppState | null>(null);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const go = useCallback((m: Mode) => {
    modeRef.current = m;
    setMode(m);
  }, []);
  const update = useCallback((fn: Updater) => setState((s) => (s ? fn(s) : s)), []);
  const isCloud = () => modeRef.current === 'cloud';

  // ---------------------------------------------------------------- cloud session
  const startCloud = useCallback(
    async (userId: string) => {
      setError(null);
      try {
        const [slices, buildSlice] = await Promise.all([loadCloud(userId), loadBuild()]);
        const { hasProfile, ...rest } = slices;
        setState({
          ...createSeedState(),
          ...rest,
          ...buildSlice,
          reports: [],
          repEvents: [],
          meId: userId,
          onboarded: hasProfile,
        });
        go('cloud');
        // Presence + daily login streak (server computes the streak in IST).
        const beat = () =>
          cloud
            .heartbeat()
            .then(({ data }) => {
              const d = data as { login_streak?: number } | null;
              if (d?.login_streak)
                update((s) => ({
                  ...s,
                  users: { ...s.users, [userId]: { ...s.users[userId], loginStreak: d.login_streak, streak: d.login_streak!, lastSeenAt: Date.now() } },
                }));
            })
            .then(undefined, () => {});
        clearInterval(heartbeatTimer.current);
        beat();
        heartbeatTimer.current = setInterval(beat, 60_000);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        go('signedOut');
        return;
      }

      let buildTimer: ReturnType<typeof setTimeout> | undefined;
      const refreshBuild = () => {
        clearTimeout(buildTimer);
        buildTimer = setTimeout(() => {
          loadBuild()
            .then((b) => update((s) => ({ ...s, ...b })))
            .catch((e) => console.warn('[cloud] loadBuild', e));
        }, 250);
      };
      buildRefresh.current = refreshBuild;

      // Catch-up: phones drop the live connection when backgrounded or on flaky networks, and messages sent meanwhile
      // never arrive live. Fetch anything newer than what we have (minus a margin) and merge in what's missing.
      const catchUp = () => {
        const s = stateRef.current;
        if (!s || modeRef.current !== 'cloud') return;
        let latest = 0;
        for (const m of s.messages) if (!m.failed && m.createdAt > latest) latest = m.createdAt;
        const since = Math.max(latest - 5 * 60_000, Date.now() - 3 * 86_400_000);
        fetchMessagesSince(s.conversations.map((c) => c.id), since)
          .then((fresh) =>
            update((st) => {
              const have = new Map(st.messages.map((m) => [m.id, m]));
              const add = fresh.filter((m) => !st.blocked.includes(m.senderId) && (!have.has(m.id) || mediaArrived(have.get(m.id)!, m)));
              if (!add.length) return st;
              return { ...st, messages: add.reduce((acc, m) => upsertById(acc, m), st.messages) };
            }),
          )
          .catch(() => {});
      };
      catchUpRef.current = catchUp;

      let retry = 0;
      let joinedOnce = false;
      const connect = () => {
        channel.current?.unsubscribe();
        const ch = subscribe(userId, handlers, (status) => {
          if (channel.current !== ch || modeRef.current !== 'cloud') return;
          if (status === 'SUBSCRIBED') {
            retry = 0;
            if (joinedOnce) catchUp();
            joinedOnce = true;
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            const wait = Math.min(30_000, 1000 * 2 ** retry++);
            timers.current.push(
              setTimeout(() => {
                if (channel.current === ch && modeRef.current === 'cloud') connect();
              }, wait),
            );
          }
        });
        channel.current = ch;
      };
      reconnectRef.current = () => {
        if (channel.current?.state !== 'joined') connect();
      };

      const handlers: Parameters<typeof subscribe>[1] = {
        build: refreshBuild,
        message: (m) => update((s) => (s.blocked.includes(m.senderId) ? s : { ...s, messages: upsertById(s.messages, m) })),
        conversation: (id, patch) =>
          update((s) => ({ ...s, conversations: s.conversations.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),
        member: (convId, memberId) => {
          const s = stateRef.current;
          const known = s?.conversations.find((c) => c.id === convId);
          if (known) {
            update((st) => ({
              ...st,
              conversations: st.conversations.map((c) =>
                c.id === convId && !c.memberIds.includes(memberId) ? { ...c, memberIds: [...c.memberIds, memberId] } : c,
              ),
            }));
          } else if (memberId === userId && s) {
            fetchConversation(convId, userId, s.users).then((res) => {
              if (!res) return;
              update((st) => ({
                ...st,
                conversations: upsertById(st.conversations, res.conversation, true),
                messages: res.messages.reduce((acc, m) => upsertById(acc, m), st.messages),
              }));
            });
          }
        },
        postRemoved: (id) => update((s) => ({ ...s, posts: s.posts.filter((x) => x.id !== id) })),
        post: (p) =>
          update((s) => {
            const existing = s.posts.find((x) => x.id === p.id);
            return {
              ...s,
              posts: upsertById(
                s.posts,
                { ...p, comments: existing?.comments ?? [], myVote: existing?.myVote ?? 0, saved: existing?.saved ?? false },
                true,
              ),
            };
          }),
        friendship: (f, removed) =>
          update((s) => {
            const same = (x: Friendship) =>
              (x.requesterId === f.requesterId && x.addresseeId === f.addresseeId) ||
              (x.requesterId === f.addresseeId && x.addresseeId === f.requesterId);
            const rest = s.friendships.filter((x) => !same(x));
            return { ...s, friendships: removed ? rest : [f, ...rest] };
          }),
        comment: (postId, c) =>
          update((s) => ({
            ...s,
            posts: s.posts.map((p) => (p.id === postId ? { ...p, comments: upsertById(p.comments, c) } : p)),
          })),
        win: (w) => update((s) => ({ ...s, wins: upsertById(s.wins, w, true) })),
        notification: (n) => update((s) => ({ ...s, notifications: upsertById(s.notifications, n, true) })),
        profile: (u) =>
          update((s) => {
            // Every member's app pings last_seen_at once a minute. A ping that changes nothing else would redraw
            // the whole app for everyone, so only apply it when "active" status could flip (over 4 minutes old).
            const cur = s.users[u.id];
            if (cur && presenceOnly(cur, u) && (u.lastSeenAt ?? 0) - (cur.lastSeenAt ?? 0) < 4 * 60_000) return s;
            return {
            ...s,
            users: {
              ...s.users,
              [u.id]: {
                ...u,
                following: s.users[u.id]?.following ?? [],
                // Your own row arrives with college blanked when it's hidden from others: keep your real value.
                college: u.id === s.meId && u.showCollege === false ? (s.users[u.id]?.college ?? '') : u.college,
              },
            },
            };
          }),
      };
      connect();
    },
    [go, update],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await AsyncStorage.getItem(MODE_KEY).catch(() => null);
      // Demo mode (made-up community, local only) is a developer fallback for builds without Supabase keys.
      // Live builds always use real accounts, even on a device that used demo mode before.
      if (saved === 'demo' && cloudConfigured) await AsyncStorage.removeItem(MODE_KEY).catch(() => {});
      if (!cloudConfigured) {
        if (saved === 'demo') {
          setState((await readJSON(DEMO_KEY)) ?? createSeedState());
          go('demo');
        } else go('signedOut');
        return;
      }
      // Google/Supabase sends failures back in the URL (#error_description=...). Show them instead of spinning forever.
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const q = new URLSearchParams((window.location.hash || '').replace(/^#/, '') + '&' + (window.location.search || '').replace(/^\?/, ''));
        const why = q.get('error_description') || q.get('error');
        if (why) {
          setError(`Google sign-in failed: ${why}`);
          window.history.replaceState(null, '', window.location.pathname);
        }
      }
      // Watchdog: if the session check hangs (bad network, blocked storage), fall back to the sign-in screen.
      const watchdog = setTimeout(() => {
        if (modeRef.current === 'loading') go('signedOut');
      }, 15000);
      const { data } = await supabase.auth.getSession();
      clearTimeout(watchdog);
      if (cancelled) return;
      if (data.session) {
        if (await needsSecondFactor()) go('mfa');
        else await startCloud(data.session.user.id);
      } else go('signedOut');
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if ((event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY') && session && modeRef.current !== 'cloud' && modeRef.current !== 'mfa') {
        const uid = session.user.id;
        // Defer: Supabase forbids awaiting its own calls inside this callback.
        setTimeout(() => {
          needsSecondFactor()
            .then((need) => (need ? go('mfa') : startCloud(uid)))
            .catch(() => startCloud(uid));
        }, 0);
      }
      if (event === 'MFA_CHALLENGE_VERIFIED' && session && modeRef.current === 'mfa') startCloud(session.user.id);
      if (event === 'PASSWORD_RECOVERY' && !resettingByCode.current) setRecovery(true);
      if (event === 'SIGNED_OUT' && (modeRef.current === 'cloud' || modeRef.current === 'mfa')) {
        channel.current?.unsubscribe();
        clearInterval(heartbeatTimer.current);
        setState(null);
        go('signedOut');
      }
    });
    // Phone Google sign-in returns here as shipyard://auth-callback#access_token=...&refresh_token=... (or ?code=...).
    const handleAuthUrl = async (url: string | null) => {
      if (!url || Platform.OS === 'web' || !/auth-callback/.test(url)) return;
      const params = new URLSearchParams((url.split('#')[1] ?? '') + '&' + (url.split('?')[1]?.split('#')[0] ?? ''));
      const access = params.get('access_token');
      const refresh = params.get('refresh_token');
      const code = params.get('code');
      const isRecovery = params.get('type') === 'recovery';
      // Android hands the launch link back on every restart (update reload, reopening from Recents). Handle each link
      // once, or an old reset link signs you in again and asks for a new password a second time.
      const fp = (access ?? code ?? url).slice(-48);
      const done: string[] = JSON.parse((await AsyncStorage.getItem(AUTH_LINKS_KEY).catch(() => null)) ?? '[]');
      if (done.includes(fp)) return;
      await AsyncStorage.setItem(AUTH_LINKS_KEY, JSON.stringify([...done, fp].slice(-10))).catch(() => undefined);
      try {
        if (access && refresh) {
          const { error: e } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
          if (e) throw e;
          if (isRecovery) setRecovery(true);
        } else if (code) {
          const { error: e } = await supabase.auth.exchangeCodeForSession(code);
          if (e) throw e;
          if (isRecovery) setRecovery(true);
        } else if (params.get('error_description') || params.get('error')) {
          setError(`Google sign-in failed: ${params.get('error_description') || params.get('error')}`);
        }
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        setError(isRecovery ? 'That reset link has expired or was already used. Send a new one from "Forgot password?".' : `Google sign-in failed: ${why}`);
      }
    };
    const linkSub = Linking.addEventListener('url', (e) => handleAuthUrl(e.url));
    Linking.getInitialURL().then(handleAuthUrl).catch(() => {});
    const t = timers.current;
    return () => {
      cancelled = true;
      linkSub.remove();
      sub.subscription.unsubscribe();
      channel.current?.unsubscribe();
      clearInterval(heartbeatTimer.current);
      t.forEach(clearTimeout);
    };
  }, [go, startCloud]);

  // Safety net for dropped live updates: a light catch-up every 10 seconds while the app is open.
  useEffect(() => {
    if (mode !== 'cloud') return;
    const id = setInterval(() => {
      if (RNAppState.currentState === 'active') catchUpRef.current();
    }, 10_000);
    return () => clearInterval(id);
  }, [mode]);

  // 2FA turned on from another device: this session is still password-only, so the server now refuses it. Re-check
  // whenever the app comes back to the foreground and ask for the code instead of showing empty screens.
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (s) => {
      if (s !== 'active' || modeRef.current !== 'cloud') return;
      reconnectRef.current();
      catchUpRef.current();
      needsSecondFactor()
        .then((need) => {
          if (need && modeRef.current === 'cloud') {
            channel.current?.unsubscribe();
            clearInterval(heartbeatTimer.current);
            go('mfa');
          }
        })
        .catch(() => {});
    });
    return () => sub.remove();
  }, [go]);

  // Demo mode persists to the device (cloud mode lives in Supabase).
  // Debounced, and flushed when the page unloads or the app is backgrounded so nothing is lost.
  const pending = useRef<null | (() => void)>(null);
  useEffect(() => {
    if (!state || mode !== 'demo') return;
    const write = () => {
      pending.current = null;
      AsyncStorage.setItem(DEMO_KEY, JSON.stringify(state)).catch(() => {});
    };
    pending.current = write;
    const t = setTimeout(write, 400);
    return () => clearTimeout(t);
  }, [state, mode]);
  useEffect(() => {
    const flush = () => pending.current?.();
    const sub = RNAppState.addEventListener('change', (s) => s !== 'active' && flush());
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.addEventListener('pagehide', flush);
    return () => {
      sub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.removeEventListener('pagehide', flush);
    };
  }, []);

  const meId = state?.meId ?? 'me';

  // ---------------------------------------------------------------- auth
  const auth = useMemo(
    () => ({
      async signUp(email: string, password: string) {
        setError(null);
        const { data, error: e } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: typeof window !== 'undefined' && window.location ? window.location.origin : undefined },
        });
        if (e) throw e;
        await AsyncStorage.setItem(MODE_KEY, 'cloud');
        return { needsConfirmation: !data.session };
      },
      async signIn(email: string, password: string) {
        setError(null);
        const { error: e } = await supabase.auth.signInWithPassword({ email, password });
        if (e) throw e;
        await AsyncStorage.setItem(MODE_KEY, 'cloud');
      },
      /** Forgot password, step 1: email a 6-digit reset code. */
      async sendPasswordReset(email: string) {
        const redirectTo = Platform.OS === 'web' ? (typeof window !== 'undefined' ? window.location.origin : undefined) : Linking.createURL('auth-callback');
        const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        if (e) throw e;
      },
      /** Forgot password, step 2: the code signs the member in, then the new password is saved. */
      async resetPassword(email: string, code: string, password: string) {
        setError(null);
        resettingByCode.current = true;
        try {
          const { error: e } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
          if (e) throw e;
          await AsyncStorage.setItem(MODE_KEY, 'cloud');
          const { error: u } = await supabase.auth.updateUser({ password });
          if (u) throw u;
          setRecovery(false);
        } finally {
          resettingByCode.current = false;
        }
      },
      /** Signed in: change the password. */
      async changePassword(password: string) {
        const { error: e } = await supabase.auth.updateUser({ password });
        if (e) throw e;
      },
      /** Google sign-in. Web: full-page redirect back to this site. Phone: system browser, then back via shipyard://auth-callback. */
      async signInWithGoogle() {
        setError(null);
        await AsyncStorage.setItem(MODE_KEY, 'cloud');
        if (Platform.OS === 'web') {
          // Google blocks sign-in inside Instagram/WhatsApp/LinkedIn/Gmail browsers. Move to the real browser first.
          if (inAppBrowser()) {
            if (openInRealBrowser()) return;
            throw new Error('Google sign-in does not work inside this app\'s browser. Tap ⋯ and choose "Open in Safari" (or your browser), then sign in.');
          }
          const { error: e } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined },
          });
          if (e) throw e;
          return;
        }
        const { data, error: e } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: Linking.createURL('auth-callback'), skipBrowserRedirect: true },
        });
        if (e) throw e;
        if (data?.url) await Linking.openURL(data.url);
      },
      async startDemo() {
        await AsyncStorage.setItem(MODE_KEY, 'demo');
        setState((await readJSON(DEMO_KEY)) ?? createSeedState());
        go('demo');
      },
      /** localOnly: the server session is already gone (e.g. after account deletion). */
      async signOut(localOnly = false) {
        await AsyncStorage.removeItem(MODE_KEY);
        if (modeRef.current === 'cloud') {
          channel.current?.unsubscribe();
          clearInterval(heartbeatTimer.current);
          await supabase.auth.signOut(localOnly ? { scope: 'local' } : undefined);
        }
        setState(null);
        go('signedOut');
      },
    }),
    [go],
  );

  // ---------------------------------------------------------------- actions
  const actions = useMemo(() => {
    const build = (conversationId: string, senderId: string, m: NewMessage): Message => ({
      id: uid('m'),
      conversationId,
      senderId,
      type: m.type ?? 'text',
      body: m.body,
      code: m.code,
      lang: m.lang,
      poll: m.poll,
      replyToId: m.replyToId,
      tag: m.tag,
      parentId: m.parentId,
      media: m.media,
      reactions: {},
      createdAt: Date.now(),
    });
    const bumpReplies = (s: AppState, parentId: string | undefined, by: number): AppState =>
      parentId
        ? { ...s, messages: s.messages.map((x) => (x.id === parentId ? { ...x, replyCount: Math.max(0, (x.replyCount ?? 0) + by) } : x)) }
        : s;
    const patchMessage = (id: string, patch: Partial<Message>) =>
      update((s) => ({ ...s, messages: s.messages.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
    /** Cloud send: uploads media first (if any), then inserts. Failures stay in the list as "failed" so they can be retried. */
    const deliver = async (message: Message) => {
      let row = message;
      if (message.media?.uri && !message.media.path && !message.media.gif) {
        try {
          const path = await cloud.uploadMedia(
            message.conversationId,
            meId,
            message.media.uri,
            message.media.name ?? `${message.media.kind}`,
            message.media.mime ?? 'application/octet-stream',
            !!message.media.once,
          );
          row = { ...message, media: { ...message.media, path, uploading: false } };
          patchMessage(message.id, { media: row.media, failed: false });
        } catch (e) {
          patchMessage(message.id, { failed: true, media: { ...message.media, uploading: false, failed: true } });
          showToast(e instanceof Error ? `Upload failed: ${e.message}` : 'Upload failed');
          return;
        }
      }
      const err = await cloud.run('sendMessage', cloud.sendMessage(row));
      if (!err) {
        patchMessage(message.id, { failed: false });
        return;
      }
      // Keep it on screen marked "Not sent" (rate limit, flaky network...) so it never silently vanishes; the member can
      // tap to retry or delete it.
      patchMessage(message.id, { failed: true });
      showToast(err);
    };
    const pushMessage = (s: AppState, conversationId: string, senderId: string, m: NewMessage): AppState => ({
      ...s,
      messages: [...s.messages, build(conversationId, senderId, m)],
    });
    // Every conversation (including squad chats) is server-backed in cloud mode.
    const cloudConv = (_id: string) => isCloud();
    /** Runs a cloud RPC, throws its error message, and refreshes the build slice. */
    const buildCall = async <T,>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>) => {
      const { data, error: e } = await p;
      if (e) throw new Error(e.message);
      buildRefresh.current();
      return data as T;
    };

    const savePlay = (play: GamePlay) =>
      update((s) => ({
        ...s,
        gamePlays: s.gamePlays.some((g) => g.key === play.key)
          ? s.gamePlays.map((g) => (g.key === play.key ? play : g))
          : [play, ...s.gamePlays],
      }));
    const bumpGamePoints = (points: number) =>
      update((s) => {
        const me = s.users[meId];
        return me ? { ...s, users: { ...s.users, [meId]: { ...me, gamePoints: (me.gamePoints ?? 0) + points } } } : s;
      });


    return {
      async completeOnboarding(p: OnboardingProfile) {
        const me: User = {
          id: meId,
          username: p.username,
          name: p.name,
          avatarColor: '#7C5CFF',
          bio: '',
          role: p.role,
          stack: p.stack,
          experience: p.experience,
          goal: p.goals[0] ?? p.goal,
          goals: p.goals.length ? p.goals : [p.goal],
          gradYear: p.gradYear,
          city: p.city,
          college: p.college,
          statusTag: p.goal === 'learning' ? 'Grinding' : 'Open to work',
          rep: 0,
          streak: 1,
          links: {},
          badges: [],
          following: [],
        };
        if (isCloud()) {
          const created = await cloud.createProfile(me);
          // A retry after a dropped connection finds the profile already created: carry on (bug B-14).
          if (created.error && !/duplicate|already exists|23505/i.test(created.error.message + (created.error as { code?: string }).code)) {
            throw new Error(created.error.message);
          }
          // Consent to the Terms / Privacy Policy / Guidelines (checked on the welcome screen and at the end of onboarding).
          const consent = await supabase.rpc('accept_terms', { p_version: LEGAL_VERSION });
          if (consent.error) throw new Error(consent.error.message);
          const placed = await cloud.placeNewMember();
          if (placed.error) throw new Error(placed.error.message);
          // Joined through an ambassador's invite link: credit them now that the profile exists.
          const invite = await AsyncStorage.getItem(INVITE_KEY).catch(() => null);
          if (invite) {
            const r = await supabase.rpc('redeem_invite_code', { p_code: invite });
            if (r.error) showToast(`Invite code: ${r.error.message}`);
            await AsyncStorage.removeItem(INVITE_KEY).catch(() => {});
          }
          await startCloud(meId);
          return;
        }
        update((s) => placeNewMember({ ...s, meId: 'me', onboarded: true, users: { ...s.users, me: { ...me, id: 'me' } } }, { ...me, id: 'me' }));
      },
      updateMe(patch: Partial<User>) {
        const before = stateRef.current?.users[meId];
        update((s) => ({ ...s, users: { ...s.users, [meId]: { ...s.users[meId], ...patch } } }));
        if (isCloud() && before) {
          cloud.run('updateProfile', cloud.updateProfile({ ...before, ...patch })).then((err) => {
            if (!err) return;
            update((s) => ({ ...s, users: { ...s.users, [meId]: before } }));
            showToast(err);
          });
        }
      },

      // ---- chat ----
      sendMessage(conversationId: string, m: NewMessage) {
        const message = build(conversationId, meId, {
          ...m,
          media: m.media ? { ...m.media, uploading: isCloud() && !m.media.path && !m.media.gif } : undefined,
        });
        update((s0) => {
          const s = bumpReplies(s0, m.parentId, 1);
          return {
          ...s,
          messages: [...s.messages, message],
          conversations: s.conversations.map((c) => {
            if (c.id !== conversationId) return c;
            const active = c.lastActiveDate === today() || c.kind === 'dm';
            const streak = active ? c.streak : c.streak + 1;
            return { ...c, lastReadAt: Date.now(), lastActiveDate: today(), streak, bestStreak: Math.max(c.bestStreak, streak) };
          }),
          };
        });
        if (cloudConv(conversationId)) deliver(message);
      },
      /** Re-sends a message that failed (upload or insert). */
      retryMessage(messageId: string) {
        const msg = stateRef.current?.messages.find((x) => x.id === messageId);
        if (!msg || !isCloud()) return;
        patchMessage(messageId, { failed: false, media: msg.media ? { ...msg.media, uploading: !msg.media.path && !msg.media.gif, failed: false } : undefined });
        deliver(msg);
      },
      discardMessage(messageId: string) {
        const msg = stateRef.current?.messages.find((x) => x.id === messageId);
        update((s) => bumpReplies({ ...s, messages: s.messages.filter((x) => x.id !== messageId) }, msg?.parentId, -1));
      },
      /** View once: open it (one time only) and get a short-lived URL. Marks it opened locally too. */
      async openViewOnce(message: Message): Promise<string | null> {
        const media = message.media;
        if (!media) return null;
        const mark = () => patchMessage(message.id, { media: { ...media, openedBy: [...(media.openedBy ?? []), meId] } });
        if (!isCloud() || !media.path) {
          mark();
          return media.uri ?? null;
        }
        const url = await cloud.openViewOnce(message.id, media.path);
        mark();
        return url;
      },
      /** Signed URL for a private chat-media file (cloud), or the local URI (demo). */
      /** Pulls in any messages the live connection missed (opening a chat, a notification tap). */
      syncMessages() {
        catchUpRef.current();
      },
      /** Loads a chat's messages from a point in time onwards (opening an older search result). */
      async loadChatFrom(conversationId: string, fromMs: number) {
        if (!isCloud()) return;
        const fresh = await fetchMessagesSince([conversationId], fromMs - 1000);
        update((st) => {
          const have = new Set(st.messages.map((m) => m.id));
          const add = fresh.filter((m) => !have.has(m.id) && !st.blocked.includes(m.senderId));
          if (!add.length) return st;
          return { ...st, messages: [...add, ...st.messages].sort((x, y) => x.createdAt - y.createdAt) };
        });
      },
      /** Fast catch-up for the chat that's open: new messages in this one conversation since its latest. */
      syncChat(conversationId: string) {
        const s = stateRef.current;
        if (!s || !isCloud()) return;
        let latest = 0;
        for (const m of s.messages) if (m.conversationId === conversationId && !m.failed && m.createdAt > latest) latest = m.createdAt;
        fetchMessagesSince([conversationId], Math.max(latest - 30_000, Date.now() - 3 * 86_400_000))
          .then((fresh) =>
            update((st) => {
              const have = new Map(st.messages.map((m) => [m.id, m]));
              const add = fresh.filter((m) => !st.blocked.includes(m.senderId) && (!have.has(m.id) || mediaArrived(have.get(m.id)!, m)));
              if (!add.length) return st;
              return { ...st, messages: add.reduce((acc, m) => upsertById(acc, m), st.messages) };
            }),
          )
          .catch(() => {});
      },
      async mediaUrl(media: MediaInfo): Promise<string | null> {
        if (media.uri) return media.uri;
        if (media.path && isCloud()) return cloud.mediaUrl(media.path);
        return null;
      },
      async onlineCount(conversationId?: string): Promise<number> {
        if (isCloud()) {
          const { data } = await cloud.onlineCount(conversationId);
          return typeof data === 'number' ? data : 0;
        }
        const s = stateRef.current;
        const c = conversationId ? s?.conversations.find((x) => x.id === conversationId) : undefined;
        const n = c ? c.memberIds.length : Object.keys(s?.users ?? {}).length;
        return Math.max(1, Math.round(n * 0.4));
      },
      reactMessage(messageId: string, emoji: string) {
        update((s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === messageId ? { ...m, reactions: { ...m.reactions, [emoji]: toggle(m.reactions[emoji] ?? [], meId) } } : m,
          ),
        }));
        const msg = stateRef.current?.messages.find((m) => m.id === messageId);
        if (msg && cloudConv(msg.conversationId)) cloud.run('react', cloud.reactMessage(messageId, emoji));
      },
      votePoll(messageId: string, optionIndex: number) {
        update((s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === messageId && m.poll
              ? {
                  ...m,
                  poll: {
                    ...m.poll,
                    options: m.poll.options.map((o, i) => ({
                      ...o,
                      votes: i === optionIndex ? toggle(o.votes, meId) : o.votes.filter((v) => v !== meId),
                    })),
                  },
                }
              : m,
          ),
        }));
        const msg = stateRef.current?.messages.find((m) => m.id === messageId);
        if (msg && cloudConv(msg.conversationId)) cloud.run('vote', cloud.votePoll(messageId, optionIndex));
      },
      markRead(conversationId: string) {
        update((s) => ({
          ...s,
          conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, lastReadAt: Date.now() } : c)),
        }));
        if (cloudConv(conversationId)) cloud.run('markRead', cloud.markRead(conversationId));
      },
      joinGroup(conversationId: string) {
        update((s) => {
          const next = {
            ...s,
            conversations: s.conversations.map((c) =>
              c.id === conversationId && !c.memberIds.includes(meId) ? { ...c, memberIds: [...c.memberIds, meId] } : c,
            ),
          };
          // In cloud mode the server posts the "joined" message.
          return isCloud() ? next : pushMessage(next, conversationId, 'system', { type: 'system', body: `${s.users[meId]?.name} joined` });
        });
        if (cloudConv(conversationId)) cloud.run('joinGroup', cloud.joinGroup(conversationId));
      },
      leaveGroup(conversationId: string) {
        const wasCloud = cloudConv(conversationId);
        update((s) => ({
          ...s,
          conversations: s.conversations.map((c) =>
            c.id === conversationId ? { ...c, memberIds: c.memberIds.filter((id) => id !== meId) } : c,
          ),
        }));
        if (wasCloud) cloud.run('leaveGroup', cloud.leaveGroup(conversationId, meId));
      },
      async createGroup(title: string, emoji: string, description: string): Promise<string> {
        if (isCloud()) {
          const { data, error: e } = await cloud.createGroup(title, emoji, description);
          if (e) throw new Error(e.message);
          const id = data as string;
          const res = await fetchConversation(id, meId, stateRef.current!.users);
          if (res)
            update((s) => ({
              ...s,
              conversations: upsertById(s.conversations, { ...res.conversation, lastReadAt: Date.now() }, true),
              messages: res.messages.reduce((acc, m) => upsertById(acc, m), s.messages),
            }));
          return id;
        }
        const id = uid('g');
        update((s) => {
          const c: Conversation = {
            id,
            kind: 'open',
            title,
            emoji: emoji || '',
            description,
            memberIds: [meId],
            captainIds: [meId],
            streak: 0,
            bestStreak: 0,
            lastReadAt: Date.now(),
          };
          return pushMessage({ ...s, conversations: [c, ...s.conversations] }, id, 'system', {
            type: 'system',
            body: `${s.users[meId]?.name} created the group. You’re the Captain`,
          });
        });
        return id;
      },
      async openDM(userId: string): Promise<string> {
        const s = stateRef.current!;
        const existing = s.conversations.find(
          (c) => c.kind === 'dm' && c.memberIds.includes(userId) && c.memberIds.includes(meId),
        );
        if (existing) return existing.id;
        let id = uid('dm');
        if (isCloud()) {
          const { data, error: e } = await cloud.openDM(userId);
          if (e) throw new Error(e.message);
          id = data as string;
        }
        update((st) => ({
          ...st,
          conversations: upsertById(
            st.conversations,
            {
              id,
              kind: 'dm',
              title: st.users[userId]?.name ?? 'DM',
              emoji: '',
              description: '',
              memberIds: [meId, userId],
              captainIds: [],
              streak: 0,
              bestStreak: 0,
              lastReadAt: Date.now(),
            },
            true,
          ),
        }));
        return id;
      },
      postWin(type: WinType, text: string, conversationId?: string) {
        const win = { id: uid('w'), userId: meId, type, text, cheers: [] as string[], createdAt: Date.now() };
        const message = conversationId ? build(conversationId, meId, { type: 'win', body: text }) : null;
        update((s) => {
          const next: AppState = {
            ...s,
            wins: [win, ...s.wins],
            messages: message ? [...s.messages, message] : s.messages,
            celebrate: s.celebrate + 1,
          };
          if (type === 'job') next.users = { ...next.users, [meId]: { ...next.users[meId], statusTag: 'Just got hired' } };
          return next;
        });
        if (isCloud()) {
          cloud.run('postWin', cloud.postWin(win)).then((err) => {
            if (!err) return;
            update((s) => ({
              ...s,
              wins: s.wins.filter((w) => w.id !== win.id),
              messages: message ? s.messages.filter((x) => x.id !== message.id) : s.messages,
            }));
            showToast(err);
          });
          if (message && cloudConv(message.conversationId)) cloud.run('winMessage', cloud.sendMessage(message));
          if (type === 'job') cloud.run('status', cloud.updateProfile({ ...stateRef.current!.users[meId], statusTag: 'Just got hired' }));
          return;
        }
      },
      cheerWin(winId: string) {
        update((s) => ({ ...s, wins: s.wins.map((w) => (w.id === winId ? { ...w, cheers: toggle(w.cheers, meId) } : w)) }));
        if (isCloud()) cloud.run('cheer', cloud.cheerWin(winId));
      },

      // ---- feed ----
      createPost(
        p: Pick<Post, 'type' | 'body'> &
          Partial<Pick<Post, 'code' | 'lang' | 'link' | 'squadId' | 'projectId' | 'title' | 'threadId' | 'flair' | 'media'>>,
      ) {
        const post: Post = {
          id: uid('post'),
          authorId: meId,
          reactions: { fire: [], ship: [], mind: [], helpful: [] },
          comments: [],
          createdAt: Date.now(),
          score: 0,
          myVote: 0,
          saved: false,
          ...p,
        };
        update((s) => ({ ...s, posts: [post, ...s.posts] }));
        if (isCloud()) {
          // Posting into a Harbor requires membership on the server: join it first (no-op if already a member).
          const thread = post.threadId ? stateRef.current?.threads.find((t) => t.id === post.threadId) : undefined;
          const ready = thread && !thread.joined
            ? cloud.run('joinThread', cloud.joinThread(thread.id, meId)).then(() =>
                update((s) => ({ ...s, threads: s.threads.map((t) => (t.id === thread.id ? { ...t, joined: true, memberCount: t.memberCount + 1 } : t)) })),
              )
            : Promise.resolve();
          ready.then(() => cloud.run('createPost', cloud.createPost(post))).then((err) => {
            if (!err) return;
            update((s) => ({ ...s, posts: s.posts.filter((x) => x.id !== post.id) }));
            showToast(err);
          });
          return;
        }
      },
      /** Loads a member's posts into the store (profile Posts tab shows everything they posted, not just the feed's latest). */
      async loadUserPosts(authorId: string) {
        if (!isCloud()) return;
        try {
          const list = await fetchUserPosts(authorId, meId);
          update((s) => {
            const have = new Map(s.posts.map((p) => [p.id, p]));
            for (const p of list) have.set(p.id, { ...have.get(p.id), ...p });
            return { ...s, posts: [...have.values()].sort((a, b) => b.createdAt - a.createdAt) };
          });
        } catch (e) {
          showToast(e instanceof Error ? e.message : String(e));
        }
      },
      /** Delete your own post (with its comments, votes and saves). */
      async deletePost(postId: string) {
        const before = stateRef.current?.posts.find((p) => p.id === postId);
        update((s) => ({ ...s, posts: s.posts.filter((p) => p.id !== postId) }));
        if (!isCloud()) return;
        const err = await cloud.run('deletePost', supabase.rpc('delete_post', { p_id: postId }));
        if (err && before) {
          update((s) => ({ ...s, posts: [before, ...s.posts] }));
          showToast(err);
        }
      },
      /** Edit your own post's title and text (shown as "edited"). */
      async editPost(postId: string, title: string | undefined, body: string) {
        const before = stateRef.current?.posts.find((p) => p.id === postId);
        update((s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId ? { ...p, title: p.title ? title || p.title : p.title, body, editedAt: Date.now() } : p)) }));
        if (!isCloud()) return;
        const err = await cloud.run('editPost', supabase.rpc('edit_post', { p_id: postId, p_title: title ?? null, p_body: body }));
        if (err && before) {
          update((s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId ? before : p)) }));
          showToast(err);
          throw new Error(err);
        }
      },
      reactPost(postId: string, r: PostReaction) {
        update((s) => {
          const post = s.posts.find((p) => p.id === postId);
          if (!post) return s;
          const adding = !post.reactions[r].includes(meId);
          let next: AppState = {
            ...s,
            posts: s.posts.map((p) =>
              p.id === postId ? { ...p, reactions: { ...p.reactions, [r]: toggle(p.reactions[r], meId) } } : p,
            ),
          };
          // Demo mode computes Rep locally; in cloud mode the server does it (capped, no self-votes).
          if (!isCloud() && adding && post.authorId !== meId) {
            const startOfDay = new Date().setHours(0, 0, 0, 0);
            const earned = s.repEvents
              .filter((e) => e.userId === post.authorId && e.action === 'Post upvoted' && e.createdAt >= startOfDay)
              .reduce((a, e) => a + e.points, 0);
            if (earned < REP.upvoteDailyCap) next = addRep(next, post.authorId, 'Post upvoted', REP.upvote);
          }
          return next;
        });
        if (isCloud()) cloud.run('reactPost', cloud.reactPost(postId, r));
      },
      commentPost(postId: string, body: string) {
        const id = uid('c');
        update((s) => ({
          ...s,
          posts: s.posts.map((p) =>
            p.id === postId ? { ...p, comments: [...p.comments, { id, authorId: meId, body, createdAt: Date.now() }] } : p,
          ),
        }));
        if (isCloud()) {
          cloud.run('comment', cloud.comment(id, postId, meId, body)).then((err) => {
            if (!err) return;
            update((s) => ({
              ...s,
              posts: s.posts.map((p) => (p.id === postId ? { ...p, comments: p.comments.filter((c) => c.id !== id) } : p)),
            }));
            showToast(err);
          });
        }
      },
      /** Deletes a comment: its author, the post's author or an admin. */
      deleteComment(postId: string, commentId: string) {
        const before = stateRef.current?.posts.find((p) => p.id === postId)?.comments;
        update((s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId ? { ...p, comments: p.comments.filter((x) => x.id !== commentId) } : p)) }));
        if (isCloud()) {
          cloud.deleteComment(commentId).then(({ data, error }) => {
            if (!error && data?.length) return;
            if (before) update((s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId ? { ...p, comments: before } : p)) }));
            showToast(error?.message ?? "You can't delete that comment.");
          });
        }
      },
      follow(userId: string) {
        const on = !stateRef.current?.users[meId]?.following.includes(userId);
        update((s) => ({
          ...s,
          users: { ...s.users, [meId]: { ...s.users[meId], following: toggle(s.users[meId].following, userId) } },
        }));
        if (isCloud()) cloud.run('follow', cloud.follow(meId, userId, on));
      },
      /** Accept the current Terms / Privacy / Guidelines (existing accounts, or when they change). */
      async acceptTerms() {
        if (isCloud()) {
          const { error: e } = await supabase.rpc('accept_terms', { p_version: LEGAL_VERSION });
          if (e) throw new Error(e.message);
        }
        update((s) => ({ ...s, users: { ...s.users, [meId]: { ...s.users[meId], termsVersion: LEGAL_VERSION } } }));
      },
      /** Re-reads everything from the server (after the server changes memberships, e.g. Skill Check / Learning Pods). */
      async reloadCloud() {
        if (isCloud()) await startCloud(meId);
      },
      /** The For you ranking: server-side when signed in (feed_for_you), same formula locally in demo mode. */
      async feedForYou(): Promise<Ranked[]> {
        if (isCloud()) {
          const { data, error: e } = await cloud.feedForYou(80);
          if (!e && data) return (data as { post_id: string; rank_score: number; reason: string }[]).map((r) => ({ id: r.post_id, score: Number(r.rank_score), reason: r.reason }));
        }
        return rankForYou(stateRef.current!, meId, Date.now());
      },
      /** "Not interested" (hide this post) or "Show less like this" (a Harbor or an author). */
      feedFeedback(kind: 'hide_post' | 'less_thread' | 'less_author', target: string) {
        update((s) => ({ ...s, feedFeedback: [...(s.feedFeedback ?? []).filter((f) => !(f.kind === kind && f.target === target)), { kind, target }] }));
        if (isCloud()) cloud.run('feedFeedback', cloud.feedFeedback(kind, target));
        showToast(kind === 'hide_post' ? 'Got it. You won’t see this post again.' : 'Got it. You’ll see less like this.');
      },
      /** Reddit-style vote: 1, -1, or 0 to clear. */
      votePost(postId: string, value: -1 | 0 | 1) {
        const before = stateRef.current?.posts.find((p) => p.id === postId);
        if (!before) return;
        const old = before.myVote ?? 0;
        const setVote = (v: -1 | 0 | 1, score: number) =>
          update((s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId ? { ...p, myVote: v, score } : p)) }));
        setVote(value, (before.score ?? 0) + value - old);
        if (isCloud()) {
          cloud.votePost(postId, value).then(({ data, error: e }) => {
            if (e) {
              setVote(old, before.score ?? 0);
              showToast(e.message);
            } else if (typeof data === 'number') setVote(value, data);
          });
        } else if (value === 1 && old !== 1 && before.authorId !== meId) {
          update((s) => addRep(s, before.authorId, 'Post upvoted', REP.upvote));
        }
      },
      savePost(postId: string) {
        const on = !stateRef.current?.posts.find((p) => p.id === postId)?.saved;
        const set = (v: boolean) => update((s) => ({ ...s, posts: s.posts.map((p) => (p.id === postId ? { ...p, saved: v } : p)) }));
        set(on);
        if (isCloud())
          cloud.run('savePost', cloud.savePost(postId, on)).then((err) => {
            if (err) {
              set(!on);
              showToast(err);
            }
          });
      },

      // ---- threads ----
      joinThread(threadId: string) {
        const set = (joined: boolean, by: number) =>
          update((s) => ({
            ...s,
            threads: s.threads.map((t) =>
              t.id === threadId ? { ...t, joined, memberCount: Math.max(0, t.memberCount + by), myRole: joined ? t.myRole ?? 'member' : undefined } : t,
            ),
          }));
        set(true, 1);
        if (isCloud())
          cloud.run('joinThread', cloud.joinThread(threadId, meId)).then((err) => {
            if (err && !/duplicate/i.test(err)) {
              set(false, -1);
              showToast(err);
            }
          });
      },
      leaveThread(threadId: string) {
        update((s) => ({
          ...s,
          threads: s.threads.map((t) => (t.id === threadId ? { ...t, joined: false, myRole: undefined, memberCount: Math.max(0, t.memberCount - 1) } : t)),
        }));
        if (isCloud()) cloud.run('leaveThread', cloud.leaveThread(threadId, meId));
      },
      async createThread(name: string, description: string, rules: string): Promise<string> {
        const slug = name.trim().replace(/^t\//i, '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 21);
        if (slug.length < 3) throw new Error('Names are 3 to 21 letters, numbers or underscores.');
        const s = stateRef.current!;
        if (s.threads.some((t) => t.slug.toLowerCase() === slug.toLowerCase())) throw new Error(`t/${slug} already exists.`);
        let id = uid('t');
        if (isCloud()) {
          const { data, error: e } = await cloud.createThread(slug, slug, description, rules);
          if (e) throw new Error(e.message);
          id = data as string;
        }
        const thread: Thread = {
          id,
          slug,
          name: slug,
          description,
          rules,
          createdBy: meId,
          memberCount: 1,
          joined: true,
          myRole: 'owner',
          createdAt: Date.now(),
        };
        update((st) => ({ ...st, threads: upsertById(st.threads, thread, true) }));
        return id;
      },

      // ---- friends & requests ----
      sendFriendRequest(userId: string) {
        const f: Friendship = { requesterId: meId, addresseeId: userId, status: 'pending', createdAt: Date.now() };
        update((s) => ({ ...s, friendships: [f, ...s.friendships.filter((x) => !pair(x, meId, userId))] }));
        if (isCloud()) {
          cloud.sendFriendRequest(userId).then(({ data, error: e }) => {
            if (e) {
              update((s) => ({ ...s, friendships: s.friendships.filter((x) => !pair(x, meId, userId)) }));
              showToast(e.message);
            } else if (data === 'accepted') {
              update((s) => ({ ...s, friendships: s.friendships.map((x) => (pair(x, meId, userId) ? { ...x, status: 'accepted' } : x)) }));
            }
          });
          return;
        }
      },
      respondFriendRequest(fromId: string, accept: boolean) {
        update((s) => ({
          ...s,
          friendships: accept
            ? s.friendships.map((x) => (pair(x, meId, fromId) ? { ...x, status: 'accepted' } : x))
            : s.friendships.filter((x) => !pair(x, meId, fromId)),
        }));
        if (isCloud()) cloud.run('respondFriend', cloud.respondFriendRequest(fromId, accept)).then((err) => err && showToast(err));
      },
      removeFriend(userId: string) {
        update((s) => ({ ...s, friendships: s.friendships.filter((x) => !pair(x, meId, userId)) }));
        if (isCloud()) cloud.run('removeFriend', cloud.removeFriend(userId));
      },
      respondMessageRequest(conversationId: string, accept: boolean) {
        update((s) =>
          accept
            ? { ...s, conversations: s.conversations.map((c) => (c.id === conversationId ? { ...c, accepted: true } : c)) }
            : { ...s, conversations: s.conversations.filter((c) => c.id !== conversationId) },
        );
        if (isCloud()) cloud.run('messageRequest', cloud.respondMessageRequest(conversationId, accept));
      },

      // ---- daily games (answers are checked on the server in cloud mode) ----
      async startGame(type: GameType): Promise<GameSession> {
        if (isCloud()) {
          const { data, error: e } = await cloud.startGame(type);
          if (e) throw new Error(e.message);
          const d = data as Record<string, any>;
          return {
            gameId: d.game_id,
            type,
            answer: d.answer ?? undefined,
            puzzle: d.puzzle ?? {},
            play: {
              key: d.game_id,
              type,
              guesses: (d.guesses ?? []).map((g: unknown) => (typeof g === 'string' ? { answer: g } : g)),
              solved: !!d.solved,
              finished: !!d.finished,
              points: d.points ?? 0,
              seconds: d.seconds ?? undefined,
              startedAt: Date.now(),
            },
          };
        }
        const date = istDate();
        const key = `${type}:${date}`;
        const p = todaysPuzzles();
        const puzzle =
          type === 'output'
            ? { lang: p.output.lang, code: p.output.code, options: p.output.options }
            : type === 'bug'
              ? { lang: p.bug.lang, lines: p.bug.lines, hint: p.bug.hint }
              : { length: 5 };
        let play = stateRef.current?.gamePlays.find((g) => g.key === key);
        if (!play) {
          play = { key, type, guesses: [], solved: false, finished: false, points: 0, startedAt: Date.now() };
          const fresh = play;
          update((s) => ({ ...s, gamePlays: [fresh, ...s.gamePlays] }));
        }
        return { gameId: `${type}-${date}`, type, puzzle, play };
      },
      /** Output / Spot the Bug: one attempt. */
      async answerGame(session: GameSession, answer: string): Promise<GameResult> {
        if (isCloud()) {
          const { data, error: e } = await cloud.answerGame(session.gameId, answer);
          if (e) throw new Error(e.message);
          const d = data as Record<string, any>;
          if (d.points > 0) bumpGamePoints(d.points);
          return { solved: !!d.solved, points: d.points ?? 0, seconds: d.seconds ?? 0, answer: d.answer, beatPct: d.beat_pct };
        }
        const play = stateRef.current?.gamePlays.find((g) => g.key === session.play.key) ?? session.play;
        if (play.finished) throw new Error('One attempt per game per day. Come back tomorrow.');
        const p = todaysPuzzles();
        const correct = (session.type === 'output' ? p.output.answer : p.bug.answer) === answer;
        const seconds = Math.max(1, Math.round((Date.now() - play.startedAt) / 1000));
        const points = pointsFor(correct, seconds);
        savePlay({ ...play, guesses: [{ answer }], solved: correct, finished: true, points, seconds });
        if (points > 0) bumpGamePoints(points);
        return {
          solved: correct,
          points,
          seconds,
          answer: session.type === 'output' ? p.output.answer : p.bug.answer,
          beatPct: correct ? Math.min(99, Math.max(5, 100 - seconds * 2)) : null,
        };
      },
      /** Stackle: one five-letter guess, up to six. */
      async stackleGuess(session: GameSession, guess: string): Promise<GameResult> {
        const word = guess.toUpperCase();
        if (!/^[A-Z]{5}$/.test(word)) throw new Error('Guesses are 5 letters.');
        if (isCloud()) {
          const { data, error: e } = await cloud.stackleGuess(session.gameId, word);
          if (e) throw new Error(e.message);
          const d = data as Record<string, any>;
          if (d.points > 0) bumpGamePoints(d.points);
          return { marks: d.marks, done: !!d.done, solved: !!d.solved, points: d.points ?? 0, seconds: d.seconds ?? 0, answer: d.answer, beatPct: d.beat_pct };
        }
        const play = stateRef.current?.gamePlays.find((g) => g.key === session.play.key) ?? session.play;
        if (play.finished) throw new Error('You’ve finished today’s Stackle.');
        const answer = todaysPuzzles().stackle;
        const marks = scoreStackle(word, answer);
        const guesses = [...play.guesses, { word, marks }];
        const solved = word === answer;
        const done = solved || guesses.length >= 6;
        const seconds = Math.max(1, Math.round((Date.now() - play.startedAt) / 1000));
        const points = done ? pointsFor(solved, seconds) : 0;
        savePlay({ ...play, guesses, solved, finished: done, points, seconds: done ? seconds : undefined });
        if (points > 0) bumpGamePoints(points);
        return { marks, done, solved, points, seconds, answer: done ? answer : undefined, beatPct: solved ? Math.min(99, Math.max(5, 100 - seconds)) : null };
      },
      async leaderboard(period: 'today' | 'week' | 'season', scope: 'pod' | 'college' | 'friends' | 'everyone'): Promise<LeaderRow[]> {
        if (isCloud()) {
          const { data, error: e } = await cloud.leaderboard(period, scope);
          if (e) throw new Error(e.message);
          return ((data ?? []) as Record<string, any>[]).map((r) => ({
            userId: r.user_id,
            name: r.name,
            college: r.college ?? '',
            points: Number(r.points),
            rank: Number(r.rank),
          }));
        }
        const s = stateRef.current!;
        const me = s.users[meId];
        const mult = period === 'today' ? 1 : period === 'week' ? 5 : 40;
        const mine = s.gamePlays
          .filter((g) => period !== 'today' || g.key.endsWith(istDate()))
          .reduce((a, g) => a + g.points, 0);
        const pod = s.conversations.find((c) => c.kind === 'pod' && c.memberIds.includes(meId));
        const friends = new Set(
          s.friendships
            .filter((f) => f.status === 'accepted' && (f.requesterId === meId || f.addresseeId === meId))
            .map((f) => (f.requesterId === meId ? f.addresseeId : f.requesterId)),
        );
        const rows = Object.values(s.users)
          .filter((u) => {
            if (u.id === meId) return true;
            if (scope === 'pod') return pod?.memberIds.includes(u.id);
            if (scope === 'college') return !!me?.college && u.college === me.college;
            if (scope === 'friends') return friends.has(u.id);
            return true;
          })
          .map((u) => ({
            userId: u.id,
            name: u.name,
            college: u.college,
            points: u.id === meId ? mine : ((u.rep * 7 + u.name.length * 13) % 19 + 6) * mult,
          }))
          .filter((r) => r.points > 0 || r.userId === meId)
          .sort((a, b) => b.points - a.points);
        return rows.map((r, i) => ({ ...r, rank: i + 1 }));
      },

      // ---- build ----
      async createSquad(input: {
        name: string;
        emoji: string;
        description: string;
        ideaType: string;
        stack: string[];
        openings: Pick<Opening, 'role' | 'skills' | 'commitment'>[];
        fromConversationId?: string;
      }): Promise<string> {
        if (isCloud()) {
          const id = await buildCall<string>(cloud.createSquad(input));
          const [b, s] = [await loadBuild(), stateRef.current!];
          const squad = b.squads.find((q) => q.id === id);
          const res = squad ? await fetchConversation(squad.conversationId, meId, s.users) : null;
          update((st) => ({
            ...st,
            ...b,
            conversations: res ? upsertById(st.conversations, { ...res.conversation, lastReadAt: Date.now() }, true) : st.conversations,
            messages: res ? res.messages.reduce((acc, m) => upsertById(acc, m), st.messages) : st.messages,
          }));
          if (input.fromConversationId) {
            const note = build(input.fromConversationId, meId, {
              body: ` I turned this chat into a squad: ${input.emoji || ''} ${input.name}. Find it in Build → Squad Finder and apply!`,
            });
            update((st) => ({ ...st, messages: [...st.messages, note] }));
            cloud.run('squadNote', cloud.sendMessage(note));
          }
          return id;
        }
        const squadId = uid('s');
        const conversationId = uid('c_s');
        const fromNote = input.fromConversationId
          ? build(input.fromConversationId, 'system', {
              type: 'system',
              body: ` I turned this chat into a squad: ${input.emoji || ''} ${input.name}. Find it in Build → Squad Finder and apply!`,
            })
          : null;
        update((s) => {
          const squad: Squad = {
            id: squadId,
            name: input.name,
            emoji: input.emoji || '',
            description: input.description,
            ideaType: input.ideaType,
            ownerId: meId,
            members: [{ userId: meId, role: 'Founder' }],
            status: 'forming',
            conversationId,
            stack: input.stack,
            tasks: [
              { id: uid('t'), title: 'Write a one-page brief', status: 'todo', assigneeId: meId },
              { id: uid('t'), title: 'Pick the stack and set up the repo', status: 'todo' },
            ],
            openings: input.openings.map((o) => ({ ...o, id: uid('o'), status: 'open', applications: [] })),
            links: [],
            endorsements: [],
            createdAt: Date.now(),
          };
          const c: Conversation = {
            id: conversationId,
            kind: 'squad',
            title: squad.name,
            emoji: squad.emoji,
            description: squad.description,
            memberIds: [meId],
            captainIds: [meId],
            streak: 0,
            bestStreak: 0,
            lastReadAt: Date.now(),
            squadId,
          };
          let next: AppState = { ...s, squads: [squad, ...s.squads], conversations: [c, ...s.conversations] };
          next = pushMessage(next, conversationId, 'system', { type: 'system', body: `Squad ${squad.name} created` });
          if (fromNote) next = { ...next, messages: [...next.messages, fromNote] };
          return next;
        });
        return squadId;
      },
      async applyToOpening(squadId: string, openingId: string, message: string) {
        if (isCloud()) {
          await buildCall(cloud.applyToOpening(openingId, message));
          return;
        }
        update((s) => ({
          ...s,
          squads: s.squads.map((q) =>
            q.id === squadId
              ? {
                  ...q,
                  openings: q.openings.map((o) =>
                    o.id === openingId ? { ...o, applications: [...o.applications, { userId: meId, message, status: 'pending' }] } : o,
                  ),
                }
              : q,
          ),
        }));
      },
      async respondToApplication(squadId: string, openingId: string, userId: string, accept: boolean) {
        if (isCloud()) {
          await buildCall(cloud.respondToApplication(openingId, userId, accept));
          return;
        }
        update((s) => {
          if (accept) return acceptApplication(s, squadId, openingId, userId);
          return updateSquadIn(s, squadId, (q) => ({
            ...q,
            openings: q.openings.map((o) =>
              o.id === openingId
                ? { ...o, applications: o.applications.map((a) => (a.userId === userId ? { ...a, status: 'declined' } : a)) }
                : o,
            ),
          }));
        });
      },
      async addOpening(squadId: string, o: Pick<Opening, 'role' | 'skills' | 'commitment'>) {
        if (isCloud()) {
          await buildCall(cloud.addOpening(squadId, o.role, o.skills, o.commitment));
          return;
        }
        update((s) =>
          updateSquadIn(s, squadId, (q) => ({ ...q, openings: [...q.openings, { ...o, id: uid('o'), status: 'open', applications: [] }] })),
        );
      },
      addTask(squadId: string, title: string) {
        const id = uid('t');
        update((s) => updateSquadIn(s, squadId, (q) => ({ ...q, tasks: [...q.tasks, { id, title, status: 'todo' }] })));
        if (isCloud()) cloud.run('addTask', cloud.addTask(id, squadId, title));
      },
      cycleTask(squadId: string, taskId: string) {
        const order = { todo: 'doing', doing: 'done', done: 'todo' } as const;
        const current = stateRef.current?.squads.find((q) => q.id === squadId)?.tasks.find((t) => t.id === taskId);
        update((s) =>
          updateSquadIn(s, squadId, (q) => ({
            ...q,
            status: q.status === 'forming' ? 'building' : q.status,
            tasks: q.tasks.map((t) => (t.id === taskId ? { ...t, status: order[t.status] } : t)),
          })),
        );
        if (isCloud() && current) cloud.run('cycleTask', cloud.updateTask(taskId, { status: order[current.status] }));
      },
      assignTask(squadId: string, taskId: string, assigneeId: string | undefined) {
        update((s) =>
          updateSquadIn(s, squadId, (q) => ({ ...q, tasks: q.tasks.map((t) => (t.id === taskId ? { ...t, assigneeId } : t)) })),
        );
        if (isCloud()) cloud.run('assignTask', cloud.updateTask(taskId, { assignee_id: assigneeId ?? null }));
      },
      async addLink(squadId: string, label: string, url: string) {
        if (isCloud()) {
          await buildCall(cloud.addLink(squadId, label, url));
          return;
        }
        update((s) => updateSquadIn(s, squadId, (q) => ({ ...q, links: [...q.links, { label, url }] })));
      },
      async endorse(squadId: string, toId: string, text: string) {
        if (isCloud()) {
          await buildCall(cloud.endorse(squadId, toId, text));
          return;
        }
        update((s) =>
          addRep(
            updateSquadIn(s, squadId, (q) => ({ ...q, endorsements: [...q.endorsements, { fromId: meId, toId, text }] })),
            toId,
            'Peer endorsement',
            REP.endorsement,
          ),
        );
      },
      async publishProject(input: Omit<Project, 'id' | 'upvotes' | 'launchedAt'>): Promise<string> {
        if (isCloud()) {
          const pid = await buildCall<string>(cloud.publishProject(input));
          update((s) => ({ ...s, celebrate: s.celebrate + 1 }));
          const b = await loadBuild();
          update((s) => ({ ...s, ...b }));
          return pid;
        }
        const id = uid('p');
        const project: Project = { ...input, id, upvotes: [], launchedAt: Date.now() };
        const post: Post = {
          id: uid('post'),
          authorId: meId,
          type: 'shiplog',
          body: ` Shipped ${project.emoji} ${project.title}: ${project.tagline}`,
          projectId: id,
          squadId: input.squadId,
          reactions: { fire: [], ship: [], mind: [], helpful: [] },
          comments: [],
          createdAt: Date.now(),
        };
        const win = { id: uid('w'), userId: meId, type: 'shipped' as const, text: `Shipped ${project.title}`, cheers: [], createdAt: Date.now() };
        update((s) => {
          let next: AppState = {
            ...s,
            projects: [project, ...s.projects],
            squads: s.squads.map((q) => (q.id === input.squadId ? { ...q, status: 'shipped' } : q)),
            posts: [post, ...s.posts],
            wins: [win, ...s.wins],
            celebrate: s.celebrate + 1,
          };
          for (const c of input.contributors) next = addRep(next, c.userId, 'Shipped a squad project', REP.shipProject);
          return notify(next, '', `${project.title} is live. +${REP.shipProject} Rep to every contributor`, `/project/${id}`);
        });
        return id;
      },
      upvoteProject(projectId: string) {
        update((s) => ({
          ...s,
          projects: s.projects.map((p) => (p.id === projectId ? { ...p, upvotes: toggle(p.upvotes, meId) } : p)),
        }));
        if (isCloud()) cloud.run('upvote', cloud.upvoteProject(projectId));
      },

      // ---- trust & safety ----
      report(targetType: Report['targetType'], targetId: string, reason: string) {
        update((s) =>
          notify(
            { ...s, reports: [{ id: uid('r'), targetType, targetId, reason, createdAt: Date.now() }, ...s.reports] },
            '',
            'Thanks for reporting. Moderators review every report within 24 hours.',
          ),
        );
        if (isCloud()) cloud.run('report', cloud.report(meId, targetType, targetId, reason));
      },
      toggleBlock(userId: string) {
        const on = !stateRef.current?.blocked.includes(userId);
        update((s) => ({ ...s, blocked: toggle(s.blocked, userId) }));
        if (isCloud() && s_isProfile(userId)) cloud.run('block', cloud.block(meId, userId, on));
      },

      // ---- misc ----
      joinWaitlist(key: string) {
        update((s) => ({ ...s, waitlists: s.waitlists.includes(key) ? s.waitlists : [...s.waitlists, key] }));
        if (isCloud()) cloud.run('waitlist', cloud.joinWaitlist(meId, key));
      },
      markNotificationsRead() {
        update((s) => ({ ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) }));
        if (isCloud()) cloud.run('notifRead', cloud.markNotificationsRead(meId));
      },
      async deleteAccount() {
        if (isCloud()) {
          await eraseMemberFiles(meId); // DPDP erasure: uploaded photos, videos and files go too
          const { error: e } = await cloud.deleteAccount();
          if (e) throw new Error(e.message);
          await AsyncStorage.removeItem(cloudKey(meId));
          await unregisterPush();
          await auth.signOut(true);
          return;
        }
        await AsyncStorage.removeItem(DEMO_KEY);
        await auth.signOut();
      },
    };

    function s_isProfile(id: string) {
      return Boolean(stateRef.current?.users[id]);
    }
  }, [update, meId, startCloud, auth, showToast]);

  return { state, mode, error, auth, actions, toast, showToast, dismissToast: () => setToast(null), recovery, endRecovery: () => setRecovery(false) };
}

/** Same two people, either direction. */
function pair(f: Friendship, a: string, b: string) {
  return (f.requesterId === a && f.addresseeId === b) || (f.requesterId === b && f.addresseeId === a);
}

function updateSquadIn(s: AppState, squadId: string, fn: (q: Squad) => Squad): AppState {
  return { ...s, squads: s.squads.map((q) => (q.id === squadId ? fn(q) : q)) };
}

function acceptApplication(s: AppState, squadId: string, openingId: string, userId: string): AppState {
  const q = s.squads.find((x) => x.id === squadId);
  const o = q?.openings.find((x) => x.id === openingId);
  if (!q || !o) return s;
  return {
    ...updateSquadIn(s, squadId, (x) => ({
      ...x,
      members: x.members.some((m) => m.userId === userId) ? x.members : [...x.members, { userId, role: o.role }],
      openings: x.openings.map((op) =>
        op.id === openingId
          ? {
              ...op,
              status: 'filled',
              applications: op.applications.map((a) => (a.userId === userId ? { ...a, status: 'accepted' } : a)),
            }
          : op,
      ),
    })),
    conversations: s.conversations.map((c) =>
      c.id === q.conversationId && !c.memberIds.includes(userId) ? { ...c, memberIds: [...c.memberIds, userId] } : c,
    ),
  };
}

type Store = ReturnType<typeof useStoreValue>;
const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const value = useStoreValue();
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Screens under the auth gate can assume state is loaded. */
/** A member's profile photo path (safe outside the provider: returns null). */
export function useAvatarPath(userId?: string): string | null {
  const ctx = useContext(StoreContext);
  if (!userId || !ctx?.state) return null;
  return ctx.state.users[userId]?.avatarPath ?? null;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return { ...ctx, state: ctx.state as AppState };
}

export function useMe() {
  const { state } = useStore();
  // state is null while signed out / loading (root components like ConsentGate render then too).
  return state?.users[state.meId ?? 'me'];
}
