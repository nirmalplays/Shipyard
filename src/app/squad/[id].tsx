import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Sheet } from '../../components/Sheet';
import { Avatar, Banner, Button, Card, Chip, EmojiTile, Empty, Header, Input, LevelBadge, Row, Screen, Section, T, Tag, Wrap } from '../../components/ui';
import { useStore } from '../../data/store';
import type { Task } from '../../data/types';
import { colors } from '../../theme';

const COLUMNS: { key: Task['status']; label: string; color: string }[] = [
  { key: 'todo', label: 'To do', color: colors.muted },
  { key: 'doing', label: 'Doing', color: colors.amber },
  { key: 'done', label: 'Done', color: colors.green },
];

export default function SquadWorkspace() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, actions } = useStore();
  const meId = state.meId!;
  const squad = state.squads.find((s) => s.id === id);
  const [task, setTask] = useState('');
  const [sheet, setSheet] = useState<null | 'link' | 'endorse' | 'apply' | 'role'>(null);
  const [roleName, setRoleName] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [endorseTo, setEndorseTo] = useState<string | null>(null);
  const [endorseText, setEndorseText] = useState('');
  const [applyOpening, setApplyOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Runs a (possibly server-side) action and shows its error, if any, at the top of the page. */
  const run = (fn: () => Promise<unknown> | unknown) => {
    setError(null);
    Promise.resolve()
      .then(fn)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };

  if (!squad) {
    return (
      <Screen>
        <Header title="Squad" back />
        <Empty emoji="" title="Squad not found" />
      </Screen>
    );
  }
  const isMember = squad.members.some((m) => m.userId === meId);
  const isOwner = squad.ownerId === meId;
  const owner = state.users[squad.ownerId];

  return (
    <Screen>
      <Header title="Squad" back />
      {error ? (
        <Card style={{ borderColor: colors.red, backgroundColor: colors.redSoft }}>
          <T style={{ color: colors.red }}>{error}</T>
        </Card>
      ) : null}
      <Card padded={false}>
        <Banner seed={squad.id} height={90} />
        <View style={{ padding: 16, paddingTop: 0, gap: 10 }}>
          <View style={{ marginTop: -32, alignSelf: 'flex-start', backgroundColor: colors.surface, borderRadius: 12, padding: 3 }}>
            <EmojiTile emoji={squad.emoji} size={60} />
          </View>
          <View style={{ gap: 2 }}>
            <T variant="h2">{squad.name}</T>
            <T variant="muted">
              {squad.ideaType} · by {owner?.name ?? 'someone'} · {squad.members.length} member{squad.members.length === 1 ? '' : 's'}
            </T>
          </View>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            <View
              style={{
                backgroundColor: squad.status === 'shipped' ? colors.greenSoft : squad.status === 'building' ? colors.accentSoft : colors.amberSoft,
                borderRadius: 4,
                paddingHorizontal: 8,
                paddingVertical: 3,
              }}
            >
              <T
                variant="small"
                style={{
                  fontWeight: '500',
                  color: squad.status === 'shipped' ? colors.green : squad.status === 'building' ? colors.accent : colors.amber,
                }}
              >
                {{ forming: 'Forming', building: 'Building', shipped: 'Shipped' }[squad.status]}
              </T>
            </View>
            {squad.stack.map((s) => (
              <Tag key={s} label={s} />
            ))}
          </Row>
          <T>{squad.description}</T>
        </View>
        {isMember && (
          <Row style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
            <Button title="Squad chat" onPress={() => router.push(`/chat/${squad.conversationId}`)} style={{ flex: 1 }} />
            {squad.status !== 'shipped' ? (
              <Button
                title="Ship it"
                variant="secondary"
                onPress={() => router.push({ pathname: '/project/new', params: { squad: squad.id } })}
                style={{ flex: 1 }}
              />
            ) : (
              <Button title="⭐ Endorse" variant="secondary" onPress={() => setSheet('endorse')} style={{ flex: 1 }} />
            )}
          </Row>
        )}
      </Card>

      <Section title={`Members · ${squad.members.length}`}>
        {squad.members.map((m) => {
          const u = state.users[m.userId];
          if (!u) return null;
          return (
            <Pressable key={m.userId} onPress={() => router.push(`/profile/${u.id}`)}>
              <Row>
                <Avatar name={u.name} color={u.avatarColor} size={36} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '500' }}>
                    {u.name} {u.id === meId ? '(you)' : ''}
                  </T>
                  <T variant="small">{m.role}</T>
                </View>
                <LevelBadge rep={u.rep} />
              </Row>
            </Pressable>
          );
        })}
      </Section>

      <Section
        title="Open roles"
        action={isOwner ? <Button title="+ Role" small variant="ghost" onPress={() => setSheet('role')} /> : undefined}
      >
        {squad.openings.length === 0 && <T variant="muted">No roles posted.</T>}
        {squad.openings.map((o) => {
          const mine = o.applications.find((a) => a.userId === meId);
          const pending = o.applications.filter((a) => a.status === 'pending');
          return (
            <Card key={o.id}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T variant="h3">{o.role}</T>
                  <T variant="small">
                    {o.commitment} · {o.skills.join(', ')}
                  </T>
                </View>
                {o.status === 'filled' ? (
                  <Chip label="Filled" color={colors.green} />
                ) : !isMember ? (
                  <Button
                    title={mine ? 'Applied ' : 'Apply'}
                    small
                    disabled={!!mine}
                    onPress={() => {
                      setApplyOpening(o.id);
                      setSheet('apply');
                    }}
                  />
                ) : (
                  <Chip label="Open" />
                )}
              </Row>
              {isOwner &&
                pending.map((a) => {
                  const u = state.users[a.userId];
                  if (!u) return null;
                  return (
                    <Row key={a.userId} style={{ backgroundColor: colors.surface2, padding: 8, borderRadius: 10 }}>
                      <Avatar name={u.name} color={u.avatarColor} size={30} onPress={() => router.push(`/profile/${u.id}`)} />
                      <View style={{ flex: 1 }}>
                        <T style={{ fontWeight: '500' }}>{u.name}</T>
                        <T variant="small" numberOfLines={2}>
                          {a.message || u.role}
                        </T>
                      </View>
                      <Button title="Accept" small onPress={() => run(() => actions.respondToApplication(squad.id, o.id, u.id, true))} />
                      <Button title="" small variant="secondary" onPress={() => run(() => actions.respondToApplication(squad.id, o.id, u.id, false))} />
                    </Row>
                  );
                })}
            </Card>
          );
        })}
      </Section>

      <Section title="Task board">
        <Row style={{ alignItems: 'flex-start' }}>
          {COLUMNS.map((col) => (
            <View key={col.key} style={{ flex: 1, gap: 6 }}>
              <T variant="label" style={{ color: col.color }}>
                {col.label} · {squad.tasks.filter((t) => t.status === col.key).length}
              </T>
              {squad.tasks
                .filter((t) => t.status === col.key)
                .map((t) => {
                  const a = t.assigneeId ? state.users[t.assigneeId] : undefined;
                  return (
                    <Pressable
                      key={t.id}
                      disabled={!isMember}
                      onPress={() => actions.cycleTask(squad.id, t.id)}
                      onLongPress={() => actions.assignTask(squad.id, t.id, t.assigneeId === meId ? undefined : meId)}
                      style={{
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderLeftWidth: 3,
                        borderLeftColor: col.color,
                        borderRadius: 8,
                        padding: 8,
                        gap: 4,
                      }}
                    >
                      <T style={{ fontSize: 13, textDecorationLine: t.status === 'done' ? 'line-through' : 'none' }}>{t.title}</T>
                      {a && <T variant="small">@{a.username}</T>}
                    </Pressable>
                  );
                })}
            </View>
          ))}
        </Row>
        {isMember && (
          <>
            <T variant="small">Tap a task to move it along, long-press to assign it to yourself.</T>
            <Row>
              <View style={{ flex: 1 }}>
                <Input value={task} onChangeText={setTask} placeholder="New task" onSubmitEditing={() => task.trim() && (actions.addTask(squad.id, task.trim()), setTask(''))} />
              </View>
              <Button
                title="Add"
                disabled={!task.trim()}
                onPress={() => {
                  actions.addTask(squad.id, task.trim());
                  setTask('');
                }}
              />
            </Row>
          </>
        )}
      </Section>

      <Section title="Links" action={isMember ? <Button title="+ Link" small variant="ghost" onPress={() => setSheet('link')} /> : undefined}>
        {squad.links.length === 0 && <T variant="muted">Add your repo, Figma or deployed URL.</T>}
        {squad.links.map((l) => (
          <Pressable key={l.url} onPress={() => Linking.openURL(l.url)}>
            <T style={{ color: colors.blue }}>{l.label}</T>
          </Pressable>
        ))}
      </Section>

      {squad.endorsements.length > 0 && (
        <Section title="Endorsements">
          {squad.endorsements.map((e, i) => (
            <Card key={i}>
              <T>“{e.text}”</T>
              <T variant="small">
                {state.users[e.fromId]?.name} → {state.users[e.toId]?.name}
              </T>
            </Card>
          ))}
        </Section>
      )}

      <Sheet visible={sheet === 'link'} onClose={() => setSheet(null)} title="Add a link">
        <View style={{ gap: 10 }}>
          <Input value={linkLabel} onChangeText={setLinkLabel} placeholder="Label (Repo, Figma, Live)" />
          <Input value={linkUrl} onChangeText={setLinkUrl} placeholder="https://…" autoCapitalize="none" />
          <Button
            title="Add link"
            disabled={!linkLabel.trim() || !linkUrl.trim()}
            onPress={() => {
              run(() => actions.addLink(squad.id, linkLabel.trim(), /^https?:\/\//.test(linkUrl) ? linkUrl.trim() : `https://${linkUrl.trim()}`));
              setLinkLabel('');
              setLinkUrl('');
              setSheet(null);
            }}
          />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'endorse'} onClose={() => setSheet(null)} title="Endorse a squadmate (+20 Rep for them)">
        <View style={{ gap: 10 }}>
          <Wrap>
            {squad.members
              .filter((m) => m.userId !== meId)
              .map((m) => (
                <Chip
                  key={m.userId}
                  label={state.users[m.userId]?.name ?? m.userId}
                  selected={endorseTo === m.userId}
                  onPress={() => setEndorseTo(m.userId)}
                />
              ))}
          </Wrap>
          <Input value={endorseText} onChangeText={setEndorseText} placeholder="What did they do well?" multiline />
          <Button
            title="Endorse"
            disabled={!endorseTo || !endorseText.trim()}
            onPress={() => {
              run(() => actions.endorse(squad.id, endorseTo!, endorseText.trim()));
              setEndorseText('');
              setEndorseTo(null);
              setSheet(null);
            }}
          />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'role'} onClose={() => setSheet(null)} title="Post a role">
        <View style={{ gap: 10 }}>
          <Input value={roleName} onChangeText={setRoleName} placeholder="e.g. Backend dev" />
          <Button
            title="Post role"
            disabled={!roleName.trim()}
            onPress={() => {
              run(() => actions.addOpening(squad.id, { role: roleName.trim(), skills: squad.stack, commitment: '5 hrs/week' }));
              setRoleName('');
              setSheet(null);
            }}
          />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'apply'} onClose={() => setSheet(null)} title="Apply in one tap">
        <View style={{ gap: 10 }}>
          <T variant="muted">Your profile is your application.</T>
          <Input value={endorseText} onChangeText={setEndorseText} placeholder="Add a note (optional)" multiline />
          <Button
            title="Send application"
            onPress={() => {
              if (applyOpening) run(() => actions.applyToOpening(squad.id, applyOpening, endorseText.trim()));
              setEndorseText('');
              setSheet(null);
            }}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
