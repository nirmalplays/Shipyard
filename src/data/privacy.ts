// DPDP Act rights in the app: a copy of my data (access) and erasing every uploaded file (erasure).
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';

/** Deletes every file a member uploaded (posts, stories, chat media, voice notes, bug-report attachments).
 *  Runs before the account rows are deleted, for the member themself or an admin deleting the account. */
export async function eraseMemberFiles(uid: string): Promise<void> {
  const { data, error } = await supabase.rpc('member_files', { p_uid: uid });
  if (error) throw new Error(error.message);
  const byBucket = new Map<string, string[]>();
  for (const f of (data as { bucket: string; name: string }[]) ?? []) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.name]);
  for (const [bucket, names] of byBucket) {
    for (let i = 0; i < names.length; i += 100) {
      const { error: e } = await supabase.storage.from(bucket).remove(names.slice(i, i + 100));
      if (e) throw new Error(`Couldn't delete uploaded files: ${e.message}`);
    }
  }
}

/** Builds the member's data export and saves it (web: downloads a .json file; phone: opens the share sheet). */
export async function downloadMyData(): Promise<void> {
  const { data, error } = await supabase.rpc('export_my_data');
  if (error) throw new Error(error.message);
  const json = JSON.stringify(data, null, 2);
  const name = `shipyard-my-data-${new Date().toISOString().slice(0, 10)}.json`;
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(json);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Your Shipyard data' });
  else throw new Error('Sharing is not available on this device.');
}
