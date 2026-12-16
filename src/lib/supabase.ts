import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

/** True when the app was built with Supabase config; otherwise only demo mode is offered. */
export const cloudConfigured = Boolean(url && key);

// ---- Routing around ISP blocks of *.supabase.co (seen on Jio / Airtel / ACT in India since Feb 2026).
// The download site proxies /sb/* to the Supabase project (website/vercel.json), so when the direct host can't be
// reached we send every request (database, auth, storage, functions) and every media URL through our own domain.
// The choice is remembered for a day, then the direct route is tried again. Realtime sockets can't be proxied there;
// the store's catch-up polling keeps chats fresh in that case.
const PROXY = 'https://shipyardapp.vercel.app/sb';
const ROUTE_KEY = 'sy-route';
let viaProxy = false;

const netError = (e: unknown) =>
  e instanceof TypeError || /network request failed|unknownhost|unable to resolve|failed to fetch|fetch failed|timed? ?out|abort/i.test(String((e as Error)?.message ?? e));

async function reachable(base: string, ms: number) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`${base}/auth/v1/health`, { headers: { apikey: key ?? '' }, signal: ctl.signal });
    return r.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/** Decides the route once per launch (or reuses a recent decision). Requests wait for it. */
const routeReady: Promise<void> = (async () => {
  if (!url || !key) return;
  try {
    const saved = await AsyncStorage.getItem(ROUTE_KEY);
    if (saved && Date.now() - Number(saved) < 86_400_000) {
      viaProxy = true;
      return;
    }
  } catch {
    // ignore
  }
  if (await reachable(url, 5000)) return;
  if (await reachable(PROXY, 8000)) {
    viaProxy = true;
    AsyncStorage.setItem(ROUTE_KEY, String(Date.now())).catch(() => undefined);
  }
})();

/** A Supabase URL (storage, signed media) rewritten to the proxy when the direct host is blocked. */
export function routeUrl<T extends string | null | undefined>(u: T): T {
  if (!viaProxy || !u || !url || !u.startsWith(url)) return u;
  return (PROXY + u.slice(url.length)) as T;
}

/** True when requests go through our proxy (direct Supabase host unreachable on this network). */
export const usingProxy = () => viaProxy;

const routedFetch: typeof fetch = async (input, init) => {
  const u = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
  if (!url || !u.startsWith(url)) return fetch(input, init);
  await routeReady;
  if (viaProxy) return fetch(PROXY + u.slice(url.length), init);
  try {
    return await fetch(input, init);
  } catch (e) {
    if (!netError(e) || init?.signal?.aborted || typeof input !== 'string') throw e;
    // The network changed under us (or the block started): switch over and retry once.
    const r = await fetch(PROXY + u.slice(url.length), init);
    viaProxy = true;
    AsyncStorage.setItem(ROUTE_KEY, String(Date.now())).catch(() => undefined);
    return r;
  }
};

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
  global: { fetch: routedFetch },
});
