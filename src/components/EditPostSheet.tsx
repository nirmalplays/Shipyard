// Edit your own post: title (if it has one) and text. Saved through edit_post (content filter + "edited" mark).
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useStore } from '../data/store';
import type { Post } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, type } from '../theme/tokens';
import { Sheet } from './Sheet';
import { Button, Input } from './ui';

export function EditPostSheet({ post, visible, onClose }: { post: Post; visible: boolean; onClose: () => void }) {
  return visible ? <EditForm post={post} onClose={onClose} /> : null;
}

function EditForm({ post, onClose }: { post: Post; onClose: () => void }) {
  const { actions } = useStore();
  const [title, setTitle] = useState(post.title ?? '');
  const [body, setBody] = useState(post.body);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const changed = title !== (post.title ?? '') || body !== post.body;
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await actions.editPost(post.id, post.title ? title.trim() : undefined, body.trim());
      haptic('success');
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Edit post">
      <View style={{ gap: 10, paddingBottom: 8 }}>
        {post.title ? <Input label="Title" value={title} onChangeText={setTitle} maxLength={300} /> : null}
        <Input label="Text" value={body} onChangeText={setBody} multiline maxLength={10000} style={{ minHeight: 120, textAlignVertical: 'top' }} />
        {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
        <Button title="Save changes" loading={busy} disabled={!changed || (!body.trim() && !post.media?.length)} onPress={save} />
      </View>
    </Sheet>
  );
}
