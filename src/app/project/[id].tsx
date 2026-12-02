import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Avatar, Button, Card, Chip, Empty, Header, LevelBadge, Row, Screen, Section, T, Wrap } from '../../components/ui';
import { useStore } from '../../data/store';
import { colors } from '../../theme';

export default function ProjectPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, actions } = useStore();
  const p = state.projects.find((x) => x.id === id);
  if (!p) {
    return (
      <Screen>
        <Header title="Project" back />
        <Empty emoji="" title="Project not found" />
      </Screen>
    );
  }
  const upvoted = p.upvotes.includes(state.meId!);
  const squad = p.squadId ? state.squads.find((s) => s.id === p.squadId) : undefined;
  const logs = state.posts.filter((post) => post.projectId === p.id || (p.squadId && post.squadId === p.squadId));

  return (
    <Screen>
      <Header title={p.title} back />
      <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
        <Text style={{ fontSize: 56 }}>{p.emoji}</Text>
        <T variant="h1" style={{ textAlign: 'center' }}>
          {p.title}
        </T>
        <T variant="muted" style={{ textAlign: 'center' }}>
          {p.tagline}
        </T>
        <Row style={{ marginTop: 8 }}>
          <Button
            title={`▲ ${upvoted ? 'Upvoted' : 'Upvote'} · ${p.upvotes.length}`}
            variant={upvoted ? 'secondary' : 'primary'}
            onPress={() => actions.upvoteProject(p.id)}
          />
          {p.liveUrl && <Button title="Live ↗" variant="secondary" onPress={() => Linking.openURL(p.liveUrl!)} />}
          {p.repoUrl && <Button title="Repo ↗" variant="secondary" onPress={() => Linking.openURL(p.repoUrl!)} />}
        </Row>
      </Card>

      {p.description ? <T>{p.description}</T> : null}
      <Wrap>
        {p.stack.map((s) => (
          <Chip key={s} label={s} />
        ))}
      </Wrap>

      <Section title="Who built what">
        {p.contributors.map((c) => {
          const u = state.users[c.userId];
          if (!u) return null;
          return (
            <Pressable key={c.userId} onPress={() => router.push(`/profile/${u.id}`)}>
              <Row>
                <Avatar name={u.name} color={u.avatarColor} size={38} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '500' }}>{u.name}</T>
                  <T variant="small">{c.role}</T>
                </View>
                <LevelBadge rep={u.rep} />
              </Row>
            </Pressable>
          );
        })}
      </Section>

      {squad && (
        <Card onPress={() => router.push(`/squad/${squad.id}`)}>
          <T>
            Built by squad{' '}
            <T style={{ fontWeight: '500', color: colors.accent }}>
              {squad.emoji} {squad.name}
            </T>
          </T>
        </Card>
      )}

      {logs.length > 0 && (
        <Section title="Devlog">
          {logs.map((l) => (
            <Card key={l.id} onPress={() => router.push(`/post/${l.id}`)}>
              <T>{l.body}</T>
              <T variant="small">{new Date(l.createdAt).toDateString()}</T>
            </Card>
          ))}
        </Section>
      )}
      <T variant="small">Launched {new Date(p.launchedAt).toDateString()}</T>
    </Screen>
  );
}
