// Connects runCode / checkWeb to the hidden WebView that runs code on phones (components/RunnerHost). The phone runner
// exists from app version 1.1.0 (it needs the react-native-webview native module); older installs that receive this
// JavaScript over the air keep NATIVE_RUNNER false and never touch the module.
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

const newer = (a: string, b: string) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return true;
};

/** The installed app binary's version (not the JS update's). */
export const BINARY_VERSION = Platform.OS === 'web' ? null : (Updates.runtimeVersion ?? null);
export const NATIVE_RUNNER = Platform.OS !== 'web' && (BINARY_VERSION === null ? __DEV__ : newer(BINARY_VERSION, '1.1.0'));
export const isNewer = (a: string, b: string) => a !== b && newer(a, b);

type Msg = Record<string, unknown> & { id: number };
type Host = { send: (msg: Msg) => void; reset: () => void };

let host: Host | null = null;
let wantHost: (() => void) | null = null;
let readyWaiters: (() => void)[] = [];
const pending = new Map<number, (v: unknown) => void>();
let seq = 0;

export const bridge = {
  /** Called by RunnerHost when its page is ready. */
  attach(h: Host) {
    host = h;
    readyWaiters.forEach((f) => f());
    readyWaiters = [];
  },
  detach() {
    host = null;
  },
  /** RunnerHost registers how to mount itself (it renders nothing until code is first run). */
  onWant(f: () => void) {
    wantHost = f;
  },
  /** A reply from the page. */
  receive(id: number, data: unknown) {
    const f = pending.get(id);
    if (f) {
      pending.delete(id);
      f(data);
    }
  },
};

function ready(): Promise<void> {
  if (host) return Promise.resolve();
  wantHost?.();
  return new Promise((r) => readyWaiters.push(r));
}

/** Sends a request to the page and waits for the reply, or for the time limit (then the page's worker is reset). */
export async function call<T>(msg: Record<string, unknown>, limitMs: number, onTimeout: T): Promise<T> {
  await Promise.race([ready(), new Promise((r) => setTimeout(r, 20000))]);
  if (!host) return onTimeout;
  const id = ++seq;
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      host?.reset();
      resolve(onTimeout);
    }, limitMs);
    pending.set(id, (v) => {
      clearTimeout(timer);
      resolve(v as T);
    });
    host!.send({ ...msg, id });
  });
}
