// In-app bug reports (0074_bug_reports.sql): text, optional steps, up to 3 screenshots, device info.
// Screenshots are shrunk on the phone, then uploaded to the private "bug-reports" bucket under <uid>/.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import type { Picked } from './social';

const BUCKET = 'bug-reports';
export const MAX_SHOTS = 3;

export interface BugReport {
  id: string;
  user_id: string;
  body: string;
  steps: string | null;
  screenshots: string[];
  app_version: string | null;
  device: string | null;
  status: 'open' | 'fixed' | 'closed';
  admin_note: string | null;
  created_at: string;
  reporter?: { name: string | null; username: string | null } | null;
}

/** App version plus the OTA update id, so a report can be tied to the exact build. */
export function appVersion() {
  const v = Constants.expoConfig?.version ?? '?';
  const u = Updates.updateId ? ` · update ${Updates.updateId.slice(0, 8)}` : '';
  return `${v}${u}`;
}

export function deviceInfo() {
  const model = [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || 'Unknown device';
  const os = Platform.OS === 'web' ? 'Web' : `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Device.osVersion ?? Platform.Version}`;
  return `${model} · ${os}`;
}

/** Shrinks a screenshot to at most 1440 px on the long side as JPEG, so uploads stay small. */
async function shrink(f: Picked): Promise<{ uri: string; mime: string; ext: string }> {
  if (Platform.OS === 'web' || !f.width || !f.height) return { uri: f.uri, mime: f.mime, ext: (f.name.split('.').pop() ?? 'jpg').toLowerCase() };
  const long = Math.max(f.width, f.height);
  const ctx = ImageManipulator.manipulate(f.uri);
  if (long > 1440) ctx.resize(f.width >= f.height ? { width: 1440 } : { height: 1440 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  return { uri: out.uri, mime: 'image/jpeg', ext: 'jpg' };
}

export async function sendBugReport(uid: string, body: string, steps: string, shots: Picked[]): Promise<void> {
  const paths: string[] = [];
  const stamp = Date.now();
  for (let i = 0; i < Math.min(shots.length, MAX_SHOTS); i++) {
    const s = await shrink(shots[i]);
    const data = await (await fetch(s.uri)).arrayBuffer();
    if (data.byteLength > 10 * 1024 * 1024) throw new Error('Each screenshot can be up to 10 MB.');
    const path = `${uid}/${stamp}-${i}.${s.ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, data, { contentType: s.mime, upsert: false });
    if (error) throw new Error(error.message);
    paths.push(path);
  }
  const { error } = await supabase.from('bug_reports').insert({
    user_id: uid,
    body: body.trim(),
    steps: steps.trim() || null,
    screenshots: paths,
    app_version: appVersion(),
    device: deviceInfo(),
  });
  if (error) {
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
    throw new Error(error.message);
  }
}

export async function myBugReports(): Promise<BugReport[]> {
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('bug_reports')
    .select('*')
    .eq('user_id', u.user?.id ?? '')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []) as BugReport[];
}

/** Admin inbox: every report, newest first, with the reporter's name. */
export async function allBugReports(status: 'open' | 'fixed' | 'closed'): Promise<BugReport[]> {
  const { data, error } = await supabase
    .from('bug_reports')
    .select('*, reporter:profiles!bug_reports_user_id_fkey(name, username)')
    .eq('status', status)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as BugReport[];
}

export async function setBugStatus(id: string, status: BugReport['status'], note?: string) {
  const { error } = await supabase.from('bug_reports').update({ status, admin_note: note?.trim() || null }).eq('id', id);
  if (error) throw new Error(error.message);
}

/** Signed links (1 hour) for private screenshots. */
export async function shotUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
  if (error) return [];
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}
