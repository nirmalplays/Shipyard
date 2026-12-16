// Pod mentor card: who holds the seat (acting or certified), "X of Y verified", the Verified Pod badge,
// a pending mentor-seat offer (Accept / Decline), the Pod's certified leaderboard and the Skill Check nudge.
import { router } from 'expo-router';
import { BadgeCheck } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { podLeaderboard, podMentorState, respondMentorOffer, type PodMentorState, type PodRank } from '../data/growth';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';
import { Button, Icon, MonoLabel } from './ui';

export function PodMentorCard({
  podId,
  topic,
  topicName,
  meId,
  isMember,
  mentorName,
  onChanged,
}: {
  podId: string;
  topic: string;
  topicName: string;
  meId: string;
  isMember: boolean;
  mentorName: string | null;
  onChanged: () => void;
}) {
  const [st, setSt] = useState<PodMentorState | null>(null);
  const [board, setBoard] = useState<PodRank[]>([]);
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    podMentorState(podId).then(setSt).catch(() => setSt(null));
    podLeaderboard(podId).then(setBoard).catch(() => setBoard([]));
  }, [podId]);
  useEffect(load, [load]);

  if (!st) return null;
  const iAmMentor = st.mentor_id === meId;
  const certified = st.my_pct != null && st.my_pct >= 70;
  const half = Math.max(1, Math.ceil(st.members / 2));

  const respond = async (accept: boolean) => {
    setBusy(accept ? 'yes' : 'no');
    setErr(null);
    try {
      await respondMentorOffer(podId, accept);
      haptic('success');
      load();
      onChanged();
    } catch (e) {
      haptic('error');
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  const takeCheck = () => router.push(`/skill-check?mode=skill&topics=${encodeURIComponent(topic)}`);

  return (
    <View style={{ padding: 16, borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, gap: 10, marginBottom: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MonoLabel style={{ flex: 1 }}>Mentor</MonoLabel>
        {st.verified_pod ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 24, borderRadius: 12, backgroundColor: sig.violet }}>
            <Icon as={BadgeCheck} size={13} color="#FFFFFF" />
            <Text style={[type.caption, weight(500), { color: '#FFFFFF' }]}>Verified Pod</Text>
          </View>
        ) : null}
      </View>

      <Text style={[type.bodyMedium, { color: c.tx }]}>
        {st.mentor_id
          ? `${iAmMentor ? 'You' : mentorName ? '@' + mentorName : 'A member'} ${st.acting ? '(acting mentor)' : '(certified mentor)'}${st.mentor_pct != null ? ` · ${st.mentor_pct}%` : ''}`
          : 'Finding a mentor for this Pod…'}
      </Text>
      <Text style={[type.caption, { color: c.sub }]}>
        {st.acting
          ? 'An acting mentor keeps the Pod running until someone passes the Skill Check. The best certified member who wants the role takes over.'
          : 'Certified on the Skill Check. A member who scores 5+ points higher is offered the seat.'}
      </Text>

      {/* Social pull: how much of the Pod is verified. */}
      <View style={{ gap: 6 }}>
        <Text style={[type.callout, { color: c.tx }]}>
          {st.verified} of {st.members} verified
          {!st.verified_pod && st.members >= 2 ? ` · ${Math.max(0, half - st.verified)} more for the Verified Pod badge` : ''}
        </Text>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.s2, overflow: 'hidden' }}>
          <View style={{ width: `${st.members ? Math.min(100, (st.verified / st.members) * 100) : 0}%`, height: 6, backgroundColor: sig.violet }} />
        </View>
      </View>

      {st.offer ? (
        <View style={{ padding: 12, borderRadius: 14, backgroundColor: c.s2, gap: 8 }}>
          <Text style={[type.callout, weight(500), { color: c.tx }]}>You have the top {topicName} score here. Want to be this Pod&apos;s mentor?</Text>
          <Text style={[type.caption, { color: c.sub }]}>Mentors schedule classes and guide the Pod. The offer expires in 48 hours.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Accept" small loading={busy === 'yes'} onPress={() => respond(true)} />
            <Button title="Not now" small variant="secondary" loading={busy === 'no'} onPress={() => respond(false)} />
          </View>
        </View>
      ) : null}

      {isMember && !certified ? (
        <Pressable onPress={takeCheck} style={{ padding: 12, borderRadius: 14, borderWidth: 0.5, borderColor: c.bd, gap: 2 }}>
          <Text style={[type.callout, weight(500), { color: c.tx }]}>
            {iAmMentor ? 'Verify to keep your role' : `Take the ${topicName} Skill Check to compete for the mentor seat`}
          </Text>
          <Text style={[type.caption, { color: c.sub }]}>
            {iAmMentor
              ? 'You are the acting mentor. Pass with 70%+ and the seat is yours for real; a certified member can take it otherwise.'
              : '10 questions + 2 practical, about 20 minutes. Your % stays private unless you choose to show it.'}
          </Text>
        </Pressable>
      ) : null}

      {board.length ? (
        <View style={{ gap: 4, marginTop: 2 }}>
          <MonoLabel>Verified here</MonoLabel>
          {board.slice(0, 5).map((r, i) => (
            <Pressable key={r.id} onPress={() => router.push(`/profile/${r.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 }}>
              <Text style={[type.caption, { color: c.sub, width: 18 }]}>{i + 1}</Text>
              <Text style={[type.callout, { color: c.tx, flex: 1 }]} numberOfLines={1}>
                {r.name}
                {r.id === meId ? ' (you)' : ''}
              </Text>
              <Text style={[type.caption, { color: c.sub }]}>{r.pct != null ? `${r.pct}%` : '✓'}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
    </View>
  );
}
