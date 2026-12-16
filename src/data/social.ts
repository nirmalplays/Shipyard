// Media and the core social actions (0018_social_core.sql): uploads to the public "social-media" bucket
// (<user id>/<file>), post edit/delete, unsend, stories and profile photos.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { routeUrl, supabase } from '../lib/supabase';
import type { PostMedia } from './types';

const BUCKET = 'social-media';
export const MAX_MB = 50;

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

/** Public URL for a stored file (posts, stories and profile photos are public content). */
export function publicUrl(path?: string | null) {
  if (!path) return null;
  return routeUrl(supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
}

export interface Picked {
  uri: string;
  kind: 'image' | 'video';
  mime: string;
  width?: number;
  height?: number;
  durationMs?: number;
  size?: number;
  name: string;
}

/** Upload limits, modelled on Instagram: photos are stored 1080 px wide, a post holds up to 10 photos or one video. */
export const LIMITS = { photoWidth: 1080, photosPerPost: 10, postVideoSec: 90, storyVideoSec: 60, chatVideoSec: 120, fileMB: MAX_MB } as const;

/** Resizes a photo to at most 1080 px wide as a JPEG (what Instagram stores). GIFs and failures keep the original. */
export async function fitPhoto(uri: string, width?: number, height?: number, mime = 'image/jpeg'): Promise<{ uri: string; mime: string; width?: number; height?: number; resized: boolean }> {
  if (mime === 'image/gif' || !width || !height) return { uri, mime, width, height, resized: false };
  try {
    const ctx = ImageManipulator.manipulate(uri);
    if (width > LIMITS.photoWidth) ctx.resize({ width: LIMITS.photoWidth });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    return { uri: out.uri, mime: 'image/jpeg', width: out.width, height: out.height, resized: true };
  } catch {
    return { uri, mime, width, height, resized: false };
  }
}

/** Throws a friendly error when a video is too long or too big. */
export function checkVideo(durationMs: number | null | undefined, size: number | null | undefined, maxSec: number) {
  if (durationMs && durationMs > (maxSec + 1) * 1000) {
    throw new Error(`Videos can be up to ${maxSec >= 60 && maxSec % 60 === 0 ? `${maxSec / 60} minute${maxSec > 60 ? 's' : ''}` : `${maxSec} seconds`}. Trim it and try again.`);
  }
  if (size && size > LIMITS.fileMB * 1024 * 1024) throw new Error(`Videos can be up to ${LIMITS.fileMB} MB. Trim it or pick a shorter clip.`);
}

/** Opens the gallery (or camera) and returns the chosen photos / video, with photos resized and videos checked. */
export async function pickMedia(opts: { video?: boolean; multiple?: boolean; camera?: boolean; square?: boolean; maxVideoSec?: number } = {}): Promise<Picked[]> {
  const maxSec = opts.maxVideoSec ?? LIMITS.postVideoSec;
  const mediaTypes: ImagePicker.MediaType[] = opts.video === false ? ['images'] : ['images', 'videos'];
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes,
    quality: 0.8,
    videoMaxDuration: maxSec,
    allowsMultipleSelection: !!opts.multiple,
    selectionLimit: opts.multiple ? LIMITS.photosPerPost : 1,
    allowsEditing: !!opts.square,
    aspect: opts.square ? [1, 1] : undefined,
  };
  if (opts.camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Allow camera access in Settings to take a photo.');
  }
  const res = opts.camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (res.canceled) return [];
  const out: Picked[] = [];
  for (const [i, a] of res.assets.entries()) {
    const kind: 'image' | 'video' = a.type === 'video' ? 'video' : 'image';
    let mime = a.mimeType ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg');
    let uri = a.uri;
    let width = a.width;
    let height = a.height;
    let size = a.fileSize;
    if (kind === 'video') checkVideo(a.duration, a.fileSize, maxSec);
    else {
      const fit = await fitPhoto(a.uri, a.width, a.height, mime);
      if (fit.resized) {
        uri = fit.uri;
        mime = fit.mime;
        width = fit.width ?? width;
        height = fit.height ?? height;
        size = undefined;
      }
    }
    const ext = mime === 'image/jpeg' && kind === 'image' ? 'jpg' : (a.fileName?.split('.').pop() ?? mime.split('/')[1] ?? 'bin').toLowerCase();
    out.push({ uri, kind, mime, width, height, durationMs: a.duration ?? undefined, size, name: `${Date.now()}-${i}.${ext === 'quicktime' ? 'mov' : ext}` });
  }
  return out;
}

/** Uploads one picked file into <uid>/<folder>/ and returns its storage path. */
export async function upload(uid: string, folder: 'posts' | 'stories' | 'avatar', f: Picked): Promise<string> {
  if (f.size && f.size > MAX_MB * 1024 * 1024) throw new Error(`Files can be up to ${MAX_MB} MB.`);
  const path = `${uid}/${folder}/${f.name}`;
  const body = await (await fetch(f.uri)).arrayBuffer();
  if (body.byteLength > MAX_MB * 1024 * 1024) throw new Error(`Files can be up to ${MAX_MB} MB.`);
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: f.mime, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export async function uploadPostMedia(uid: string, files: Picked[]): Promise<PostMedia[]> {
  const out: PostMedia[] = [];
  for (const f of files) {
    const path = await upload(uid, 'posts', f);
    out.push({ kind: f.kind, path, width: f.width, height: f.height, duration_ms: f.durationMs });
  }
  return out;
}

export const editPost = (id: string, title: string | undefined, body: string) => rpc<void>('edit_post', { p_id: id, p_title: title ?? null, p_body: body });
export const deletePost = (id: string) => rpc<void>('delete_post', { p_id: id });
export const unsendMessage = (id: string) => rpc<void>('unsend_message', { p_id: id });
export const editMessage = (id: string, body: string) => rpc<void>('edit_message', { p_id: id, p_body: body });
/** Delete for me: hides the message only for the signed-in member. */
export const hideMessage = (id: string) => rpc<void>('hide_message', { p_id: id });
export async function loadHiddenMessages(): Promise<string[]> {
  const { data } = await supabase.from('message_hidden').select('message_id');
  return (data ?? []).map((r: { message_id: string }) => r.message_id);
}

// ---------------------------------------------------------------- stories
export interface Story {
  id: string;
  userId: string;
  path: string;
  kind: 'image' | 'video';
  caption: string;
  durationMs: number | null;
  createdAt: number;
  expiresAt: number;
}

export async function loadStories(): Promise<Story[]> {
  const { data, error } = await supabase
    .from('stories')
    .select('*')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: true })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    path: r.media_path,
    kind: r.kind,
    caption: r.caption ?? '',
    durationMs: r.duration_ms ?? null,
    createdAt: new Date(r.created_at).getTime(),
    expiresAt: new Date(r.expires_at).getTime(),
  }));
}

export async function postStory(uid: string, f: Picked, caption: string) {
  const path = await upload(uid, 'stories', f);
  return rpc<string>('post_story', { p_path: path, p_kind: f.kind, p_caption: caption, p_duration_ms: f.durationMs ?? null });
}
export const viewStory = (id: string) => rpc<void>('view_story', { p_id: id });
export const storyViewers = (id: string) => rpc<{ user_id: string; name: string; username: string; viewed_at: string; liked?: boolean }[]>('story_viewers', { p_id: id });
export const likeStory = (id: string, on = true) => rpc<void>('like_story', { p_id: id, p_on: on });
/** Which of these stories the signed-in member has liked (RLS: members read their own story_views rows). */
export async function myStoryLikes(uid: string, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { data, error } = await supabase.from('story_views').select('story_id').eq('viewer_id', uid).in('story_id', ids).not('liked_at', 'is', null);
  if (error) return new Set();
  return new Set((data ?? []).map((r: { story_id: string }) => r.story_id));
}
export async function deleteStory(id: string) {
  const { error } = await supabase.from('stories').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------- followers / following
export interface FollowPerson {
  id: string;
  name: string;
  username: string;
  role?: string;
}
/** People who follow `uid` (followers) or whom `uid` follows (following), newest first. */
export async function followList(uid: string, kind: 'followers' | 'following'): Promise<FollowPerson[]> {
  const mineCol = kind === 'followers' ? 'following_id' : 'follower_id';
  const otherCol = kind === 'followers' ? 'follower_id' : 'following_id';
  const { data, error } = await supabase.from('follows').select(otherCol).eq(mineCol, uid).order('created_at', { ascending: false }).limit(500);
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((r) => (r as Record<string, string>)[otherCol]);
  if (!ids.length) return [];
  const { data: ps, error: e2 } = await supabase.from('profiles').select('id, name, username, role').in('id', ids);
  if (e2) throw new Error(e2.message);
  const byId = new Map((ps ?? []).map((p) => [p.id as string, p as FollowPerson]));
  return ids.map((x) => byId.get(x)).filter((x): x is FollowPerson => !!x);
}
export async function followCounts(uid: string): Promise<{ followers: number; following: number }> {
  const [a, b] = await Promise.all([
    supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', uid),
    supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', uid),
  ]);
  return { followers: a.count ?? 0, following: b.count ?? 0 };
}

// ---------------------------------------------------------------- Clips growth (0068_clips_growth.sql)
export interface ClipStat {
  post_id: string;
  shares: number;
  joins: number;
}
/** Shares and "joined a group from this clip" counts, for ranking the Clips feed. */
export function clipStats(ids: string[]) {
  return rpc<ClipStat[]>('clip_stats', { p_ids: ids.slice(0, 200) });
}
/** Count a share of this clip (once per person). Failures are ignored: it only affects ranking. */
export function logClipShare(postId: string) {
  return rpc<void>('log_clip_share', { p_post: postId }).catch(() => {});
}
export interface ClipJoinTarget {
  id: string;
  title: string;
  kind: string;
  members: number;
}
/** The creator's public group I can join from their clip, or null. */
export async function clipJoinTarget(postId: string) {
  const rows = await rpc<ClipJoinTarget[]>('clip_join_target', { p_post: postId });
  return rows?.[0] ?? null;
}
/** Join that group from the clip: counts for the clip and notifies the creator. */
export function joinFromClip(postId: string, conversationId: string) {
  return rpc<void>('join_from_clip', { p_post: postId, p_conv: conversationId });
}
