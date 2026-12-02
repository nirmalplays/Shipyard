import { router } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { AccentTitle, Button, Chip, Header, Input, MonoLabel, Screen, T } from '../../components/ui';
import { CATEGORIES, setThreadCategory, type ThreadCategory } from '../../data/explore';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, type } from '../../theme/tokens';

export default function NewThread() {
  const { actions, mode, showToast } = useStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('Be kind. Stay on topic. No spam.');
  const [category, setCategory] = useState<ThreadCategory | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const slug = name.replace(/^t\//i, '').replace(/[^a-zA-Z0-9_]/g, '');

  const create = async () => {
    setErr(null);
    setBusy(true);
    try {
      const id = await actions.createThread(name, description.trim(), rules.trim());
      if (mode === 'cloud' && category && category !== 'general') {
        // The Thread exists either way; a failed category update is only a warning.
        await setThreadCategory(id, category).catch((e: unknown) => showToast(`Created, but the category wasn't saved: ${e instanceof Error ? e.message : e}`));
      }
      haptic('success');
      router.replace(`/thread/${id}`);
    } catch (e) {
      haptic('error');
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="New Thread" back />
      <AccentTitle text="Start a" accent="thread." />
      <T variant="muted">A home for one topic. You&apos;ll be its owner and can pin posts and set the rules.</T>
      <Input label="Name" value={name} onChangeText={setName} placeholder="FlutterIndia" autoCapitalize="none" maxLength={24} />
      <Text style={[type.caption, { color: c.sub, marginTop: -6 }]}>{slug ? `t/${slug}` : '3 to 21 letters, numbers or underscores'}</Text>
      <Input label="What's it about?" value={description} onChangeText={setDescription} placeholder="One line people see before joining" maxLength={140} />
      <View style={{ gap: 8 }}>
        <MonoLabel>Category</MonoLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORIES.map((k) => (
            <Chip key={k.id} label={k.label} selected={category === k.id} onPress={() => setCategory(k.id)} />
          ))}
        </View>
        <Text style={[type.caption, { color: c.sub }]}>Helps people find it under Explore → Discover Threads.</Text>
      </View>
      <Input label="Rules" value={rules} onChangeText={setRules} multiline style={{ minHeight: 90, textAlignVertical: 'top' }} />
      {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
      <View style={{ marginTop: 6 }}>
        <Button title="Create Thread" onPress={create} loading={busy} disabled={slug.length < 3 || !description.trim() || !category} />
      </View>
      <Text style={[type.caption, { color: c.sub }]}>Accounts older than a day can create up to 3 Threads a day.</Text>
    </Screen>
  );
}
