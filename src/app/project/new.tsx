import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Avatar, Button, Card, Chip, Header, Input, Row, Screen, T, Wrap } from '../../components/ui';
import { REP } from '../../data/rep';
import { STACKS } from '../../data/seed';
import { useMe, useStore } from '../../data/store';
import { colors } from '../../theme';

const EMOJIS = ['', '', '', '', '', '', '', '', '', ''];

export default function NewProject() {
  const { squad: squadId } = useLocalSearchParams<{ squad?: string }>();
  const { state, actions } = useStore();
  const me = useMe();
  const squad = squadId ? state.squads.find((s) => s.id === squadId) : undefined;

  const [title, setTitle] = useState(squad?.name ?? '');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState(squad?.description ?? '');
  const [emoji, setEmoji] = useState(squad?.emoji ?? '');
  const [liveUrl, setLiveUrl] = useState('');
  const [repoUrl, setRepoUrl] = useState(squad?.links.find((l) => /repo|github/i.test(l.label + l.url))?.url ?? '');
  const [stack, setStack] = useState<string[]>(squad?.stack ?? me.stack.slice(0, 2));
  const [roles, setRoles] = useState<Record<string, string>>(
    Object.fromEntries((squad?.members ?? [{ userId: me.id, role: me.role }]).map((m) => [m.userId, m.role])),
  );

  const valid = title.trim() && tagline.trim();
  const url = (u: string) => (u.trim() ? (/^https?:\/\//.test(u.trim()) ? u.trim() : `https://${u.trim()}`) : undefined);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      const id = await actions.publishProject({
        squadId: squad?.id,
        title: title.trim(),
        tagline: tagline.trim(),
        description: description.trim(),
        emoji,
        liveUrl: url(liveUrl),
        repoUrl: url(repoUrl),
        stack,
        contributors: Object.entries(roles).map(([userId, role]) => ({ userId, role: role.trim() || 'Contributor' })),
      });
      router.replace(`/project/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={squad ? `Ship ${squad.name}` : 'Publish a project'} back />
      <Card style={{ backgroundColor: colors.greenSoft, borderColor: colors.green }}>
        <T style={{ fontWeight: '500' }}>
          Shipping earns +{REP.shipProject} Rep for every contributor, a ship log in the feed, and a spot on the Got Hired wall.
        </T>
      </Card>
      <Input label="Project name" value={title} onChangeText={setTitle} />
      <Input label="Tagline" value={tagline} onChangeText={setTagline} placeholder="One line: what it does, for whom" />
      <Wrap>
        {EMOJIS.map((e) => (
          <Chip key={e} label={e} selected={emoji === e} onPress={() => setEmoji(e)} />
        ))}
      </Wrap>
      <Input
        label="Description"
        value={description}
        onChangeText={setDescription}
        multiline
        style={{ minHeight: 90, textAlignVertical: 'top' }}
        placeholder="The problem, what you built, and any real users or numbers."
      />
      <Input label="Live link" value={liveUrl} onChangeText={setLiveUrl} autoCapitalize="none" placeholder="https://…" />
      <Input label="Repo" value={repoUrl} onChangeText={setRepoUrl} autoCapitalize="none" placeholder="https://github.com/…" />
      <T variant="label">Stack</T>
      <Wrap>
        {STACKS.map((s) => (
          <Chip
            key={s}
            label={s}
            selected={stack.includes(s)}
            onPress={() => setStack(stack.includes(s) ? stack.filter((x) => x !== s) : [...stack, s])}
          />
        ))}
      </Wrap>
      <T variant="label">Who built what</T>
      {Object.keys(roles).map((uid) => {
        const u = state.users[uid];
        if (!u) return null;
        return (
          <Row key={uid}>
            <Avatar name={u.name} color={u.avatarColor} size={32} />
            <T style={{ width: 110 }} numberOfLines={1}>
              {u.name.split(' ')[0]}
            </T>
            <View style={{ flex: 1 }}>
              <Input value={roles[uid]} onChangeText={(r) => setRoles({ ...roles, [uid]: r })} placeholder="Role" />
            </View>
          </Row>
        );
      })}
      {error ? <T style={{ color: colors.red }}>{error}</T> : null}
      <Button title="Publish project " disabled={!valid} loading={busy} onPress={publish} />
    </Screen>
  );
}
