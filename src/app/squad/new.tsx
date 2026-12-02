import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Chip, Header, Input, Row, Screen, T, Wrap } from '../../components/ui';
import { STACKS } from '../../data/seed';
import { useMe, useStore } from '../../data/store';
import { colors } from '../../theme';

const IDEA_TYPES = ['Web app', 'Mobile app', 'AI tool', 'Open source', 'Game'];
const EMOJIS = ['', '', '', '', '', '', '', '', '', ''];
const COMMITMENTS = ['3 hrs/week', '5 hrs/week', '8 hrs/week', '15+ hrs/week'];

export default function NewSquad() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { state, actions } = useStore();
  const me = useMe();
  const source = from ? state.conversations.find((c) => c.id === from) : undefined;
  const recent = source
    ? state.messages
        .filter((m) => m.conversationId === source.id && m.type === 'text')
        .slice(-3)
        .map((m) => m.body)
    : [];

  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [description, setDescription] = useState(recent.length ? `Started from ${source?.title}: “${recent[recent.length - 1]}”` : '');
  const [ideaType, setIdeaType] = useState('Web app');
  const [stack, setStack] = useState<string[]>(me.stack.slice(0, 2));
  const [openings, setOpenings] = useState([{ role: '', skills: [] as string[], commitment: '5 hrs/week' }]);

  const valid = name.trim().length >= 2 && description.trim().length >= 5 && openings.every((o) => o.role.trim());

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const id = await actions.createSquad({
        name: name.trim(),
        emoji,
        description: description.trim(),
        ideaType,
        stack,
        openings: openings.map((o) => ({ ...o, role: o.role.trim(), skills: o.skills.length ? o.skills : stack })),
        fromConversationId: source?.id,
      });
      router.replace(`/squad/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="Start a squad" back />
      {source && (
        <Card style={{ backgroundColor: colors.accentSoft, borderColor: colors.accent }}>
          <T style={{ fontWeight: '500' }}>
            Turning a {source.title} conversation into a squad. We’ll post a link back in the chat.
          </T>
        </Card>
      )}
      <Input label="Squad name" value={name} onChangeText={setName} placeholder="e.g. BusBuddy" />
      <T variant="label">Icon</T>
      <Wrap>
        {EMOJIS.map((e) => (
          <Chip key={e} label={e} selected={emoji === e} onPress={() => setEmoji(e)} />
        ))}
      </Wrap>
      <Input
        label="What are you building?"
        value={description}
        onChangeText={setDescription}
        placeholder="One or two lines. Who is it for and what does it do?"
        multiline
        style={{ minHeight: 80, textAlignVertical: 'top' }}
      />
      <T variant="label">Idea type</T>
      <Wrap>
        {IDEA_TYPES.map((t) => (
          <Chip key={t} label={t} selected={ideaType === t} onPress={() => setIdeaType(t)} />
        ))}
      </Wrap>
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

      <T variant="label">Roles needed</T>
      {openings.map((o, i) => (
        <Card key={i}>
          <Input
            value={o.role}
            onChangeText={(role) => setOpenings(openings.map((x, j) => (j === i ? { ...x, role } : x)))}
            placeholder="e.g. Flutter dev, Designer"
          />
          <Wrap gap={6}>
            {STACKS.map((s) => (
              <Chip
                key={s}
                label={s}
                selected={o.skills.includes(s)}
                onPress={() =>
                  setOpenings(
                    openings.map((x, j) =>
                      j === i ? { ...x, skills: x.skills.includes(s) ? x.skills.filter((k) => k !== s) : [...x.skills, s] } : x,
                    ),
                  )
                }
              />
            ))}
          </Wrap>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {COMMITMENTS.map((c) => (
              <Chip
                key={c}
                label={c}
                selected={o.commitment === c}
                onPress={() => setOpenings(openings.map((x, j) => (j === i ? { ...x, commitment: c } : x)))}
              />
            ))}
          </Row>
          {openings.length > 1 && (
            <Button title="Remove role" variant="ghost" small onPress={() => setOpenings(openings.filter((_, j) => j !== i))} />
          )}
        </Card>
      ))}
      <Button
        title="+ Add another role"
        variant="secondary"
        onPress={() => setOpenings([...openings, { role: '', skills: [], commitment: '5 hrs/week' }])}
      />
      <View style={{ height: 6 }} />
      {error ? <T style={{ color: colors.red }}>{error}</T> : null}
      <Button title="Create squad" disabled={!valid} loading={busy} onPress={create} />
    </Screen>
  );
}
