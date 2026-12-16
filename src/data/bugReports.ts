// In-app bug reports (0074_bug_reports.sql): text, optional steps, up to 3 screenshots, device info.
// Screenshots are shrunk on the phone, then uploaded to the private "bug-reports" bucket under <uid>/.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { routeUrl, supabase } from '../lib/supabase';
import type { Picked } from './social';

const BUCKET = 'bug-reports';
export const MAX_SHOTS = 3;
export const MAX_VIDEO_MB = 50;
export const MAX_VIDEO_SEC = 120;

export interface BugReport {
  id: string;
  user_id: string;
  body: string;
  steps: string | null;
  screenshots: string[];
  video: string | null;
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

export async function sendBugReport(uid: string, body: string, steps: string, shots: Picked[], video?: Picked | null, onStep?: (label: string) => void): Promise<void> {
  const paths: string[] = [];
  const stamp = Date.now();
  for (let i = 0; i < Math.min(shots.length, MAX_SHOTS); i++) {
    onStep?.(`Uploading screenshot ${i + 1} of ${Math.min(shots.length, MAX_SHOTS)}…`);
    const s = await shrink(shots[i]);
    const data = await (await fetch(s.uri)).arrayBuffer();
    if (data.byteLength > 10 * 1024 * 1024) throw new Error('Each screenshot can be up to 10 MB.');
    const path = `${uid}/${stamp}-${i}.${s.ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, data, { contentType: s.mime, upsert: false });
    if (error) throw new Error(error.message);
    paths.push(path);
  }
  let videoPath: string | null = null;
  if (video) {
    onStep?.('Uploading screen recording…');
    if (video.size && video.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`Recordings can be up to ${MAX_VIDEO_MB} MB. Trim it or record a shorter clip.`);
    const data = await (await fetch(video.uri)).arrayBuffer();
    if (data.byteLength > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`Recordings can be up to ${MAX_VIDEO_MB} MB. Trim it or record a shorter clip.`);
    const ext = (video.name.split('.').pop() ?? 'mp4').toLowerCase();
    videoPath = `${uid}/${stamp}-video.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(videoPath, data, { contentType: video.mime || 'video/mp4', upsert: false });
    if (error) {
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
      throw new Error(error.message);
    }
    paths.push(videoPath);
  }
  onStep?.('Sending…');
  const { error } = await supabase.from('bug_reports').insert({
    user_id: uid,
    body: body.trim(),
    steps: steps.trim() || null,
    screenshots: videoPath ? paths.filter((p) => p !== videoPath) : paths,
    video: videoPath,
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
  return (data ?? []).map((d) => routeUrl(d.signedUrl)).filter(Boolean) as string[];
}

/** Picks one screen recording from the gallery (Android saves its built-in screen recordings there). */
export async function pickRecording(): Promise<Picked | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsMultipleSelection: false, quality: 1 });
  if (res.canceled || !res.assets.length) return null;
  const a = res.assets[0];
  if (a.duration && a.duration > MAX_VIDEO_SEC * 1000) throw new Error(`Recordings can be up to ${MAX_VIDEO_SEC / 60} minutes. Trim it first, or record just the part with the bug.`);
  if (a.fileSize && a.fileSize > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`Recordings can be up to ${MAX_VIDEO_MB} MB. Trim it or record a shorter clip.`);
  const mime = a.mimeType ?? 'video/mp4';
  const ext = (a.fileName?.split('.').pop() ?? mime.split('/')[1] ?? 'mp4').toLowerCase();
  return { uri: a.uri, kind: 'video', mime, width: a.width, height: a.height, durationMs: a.duration ?? undefined, size: a.fileSize, name: `${Date.now()}-rec.${ext === 'quicktime' ? 'mov' : ext}` };
}
