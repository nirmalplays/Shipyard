// Profile extras: verified skill badges (certified Skill Check), mentor rating + "Book 1:1", and GitHub / LeetCode cards.
import { router } from 'expo-router';
import { BadgeCheck, Code2, ExternalLink, Star } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { handleFrom, verifiedSkills, loadGitHub, loadLeetCode, mentorRanking, ratingSummary, type GitHubCard, type LeetCodeCard, type RatingSummary } from '../data/growth';
import { useStore } from '../data/store';
import { c, mono, sig, type, weight } from '../theme/tokens';
import { fmtWhen } from '../data/booking';
import { Stars } from './MentorSheets';
import { Button, Icon, MonoLabel } from './ui';

const box = { marginTop: 10, marginHorizontal: 16, borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, padding: 14, gap: 10 } as const;

/** Verified skills (certified Skill Check, 70%+). The % shows only if the member chooses to show scores. */
export function VerifiedSkills({ userId, isMe }: { userId: string; isMe: boolean }) {
  const [certs, setCerts] = useState<{ topic: string; name: string; pct: number | null }[] | null>(null);
  const showing = !!useStore().state.users[userId]?.showCertScores;
  useEffect(() => {
    let live = true;
    verifiedSkills(userId)
      .then((x) => live && setCerts(x))
      .catch(() => live && setCerts([]));
    return () => {
      live = false;
    };
  }, [userId]);
  if (!certs) return null;
  if (!certs.length) {
    // Only you see the nudge; nobody else sees "not verified".
    return isMe ? (
      <Pressable onPress={() => router.push('/skill-check')} accessibilityRole="button" style={({ pressed }) => [box, { backgroundColor: pressed ? c.s2 : 'transparent' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon as={BadgeCheck} size={16} color={c.faint} />
          <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>Not verified yet</Text>
          <Text style={[type.caption, weight(600), { color: c.ac }]}>Take the Skill Check</Text>
        </View>
        <Text style={[type.caption, { color: c.sub }]}>About 20 minutes for one topic. 70%+ puts a Verified badge here, unlocks your real fit score on jobs and a shot at your Pod&apos;s mentor seat.</Text>
      </Pressable>
    ) : null;
  }
  return (
    <View style={box}>
      <MonoLabel>Verified skills</MonoLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {certs.map((k) => (
          <View
            key={k.topic}
            accessibilityLabel={`${k.name}: verified${k.pct != null ? ` ${k.pct}%` : ''}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: sig.openToWork + '22' }}
          >
            <Icon as={BadgeCheck} size={14} color={sig.openToWork} />
            <Text style={[type.caption, weight(500), { color: c.tx }]}>{k.name}</Text>
            {k.pct != null ? <Text style={{ fontFamily: mono, fontSize: 11, color: c.sub }}>{k.pct}%</Text> : null}
          </View>
        ))}
      </View>
      <Text style={[type.caption, { color: c.sub }]}>
        {isMe
          ? showing
            ? 'Others see your scores. Hide them in Settings → Privacy.'
            : 'Only you see your %. Others see the badge. Show scores in Settings → Privacy.'
          : 'From the certified Skill Check: the same fair question sets for everyone.'}
      </Text>
    </View>
  );
}

/** Students' ratings for a mentor / sub-mentor, with "Book 1:1" when they have open times. Hidden for non-mentors. */
export function MentorCard({ userId, name, isMe }: { userId: string; name: string; isMe: boolean }) {
  const [sum, setSum] = useState<RatingSummary | null>(null);
  const [rank, setRank] = useState<{ place: number; role: string | null; bookable: boolean; next: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([ratingSummary(userId), mentorRanking()])
      .then(([s, r]) => {
        if (!live) return;
        setSum(s);
        const i = r.findIndex((m) => m.id === userId);
        setRank(i >= 0 ? { place: i + 1, role: r[i].role, bookable: !!r[i].bookable, next: r[i].next_free ?? null } : null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [userId]);
  if (!rank && !sum?.count) return null;
  const roleLabel = rank?.role === 'mentor' ? 'Mentor' : rank?.role === 'submentor' ? 'Sub-mentor' : 'Certified';
  return (
    <View style={box}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon as={Star} size={16} color={sig.gold} fill={sig.gold} />
        <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>
          {roleLabel}
          {rank ? <Text style={{ color: c.sub, ...weight(400) }}> · #{rank.place} in the ranking</Text> : null}
        </Text>
        <Pressable onPress={() => router.push('/mentors')} hitSlop={6} accessibilityRole="link">
          <Text style={[type.caption, weight(600), { color: c.ac }]}>Ranking</Text>
        </Pressable>
      </View>
      {sum && sum.count ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontFamily: mono, fontSize: 24, color: c.tx, ...weight(600) }}>{Number(sum.avg).toFixed(1)}</Text>
          <View style={{ gap: 2 }}>
            <Stars value={Number(sum.avg)} size={13} />
            <Text style={[type.caption, { color: c.sub }]}>
              {sum.count} {sum.count === 1 ? 'rating' : 'ratings'} · {sum.classes} classes · {sum.sessions} 1:1s
            </Text>
          </View>
        </View>
      ) : (
        <Text style={[type.caption, { color: c.sub }]}>No ratings yet. Students rate after each class and 1:1.</Text>
      )}
      {sum?.recent?.slice(0, 2).map((r, i) =>
        r.comment ? (
          <Text key={i} style={[type.footnote, { color: c.sub }]} numberOfLines={2}>
            {'★'.repeat(r.stars)} “{r.comment}”
          </Text>
        ) : null,
      )}
      {!isMe && rank?.bookable ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Button title={`Book a 1:1 with ${name.split(' ')[0]}`} small onPress={() => router.push(`/book/${userId}`)} />
          {rank.next ? <Text style={[type.caption, { color: sig.openToWork }]}>Next free {fmtWhen(rank.next)}</Text> : null}
        </View>
      ) : null}
      {isMe ? <Button title="Your 1:1 hours" small variant="secondary" onPress={() => router.push('/mentor-settings')} style={{ alignSelf: 'flex-start' }} /> : null}
    </View>
  );
}

/** GitHub + LeetCode stats from the links on the profile. Each card hides itself if its lookup fails. */
export function CodingCards({ github, leetcode }: { github?: string; leetcode?: string }) {
  const gh = handleFrom(github, 'github.com');
  const lc = handleFrom(leetcode, 'leetcode.com');
  const [g, setG] = useState<GitHubCard | null>(null);
  const [l, setL] = useState<LeetCodeCard | null>(null);
  useEffect(() => {
    let live = true;
    if (gh) loadGitHub(gh).then((x) => live && setG(x));
    if (lc) loadLeetCode(lc).then((x) => live && setL(x));
    return () => {
      live = false;
    };
  }, [gh, lc]);
  if (!g && !l) return null;
  return (
    <View style={{ marginTop: 10, marginHorizontal: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {g ? (
        <Pressable
          onPress={() => Linking.openURL(`https://github.com/${g.login}`)}
          accessibilityRole="link"
          accessibilityLabel={`GitHub ${g.login}: ${g.repos} repositories`}
          style={({ pressed }) => ({ flexGrow: 1, flexBasis: 260, borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, padding: 14, gap: 8, backgroundColor: pressed ? c.s2 : 'transparent' })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon as={Code2} size={16} color={c.tx} />
            <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]} numberOfLines={1}>
              GitHub · {g.login}
            </Text>
            <Icon as={ExternalLink} size={14} color={c.sub} />
          </View>
          <Text style={[type.caption, { color: c.sub }]}>
            {g.repos} repos · {g.followers} followers{g.langs.length ? ` · ${g.langs.join(', ')}` : ''}
          </Text>
          {g.top.map((r) => (
            <View key={r.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[type.footnote, weight(500), { color: c.tx, flex: 1 }]} numberOfLines={1}>
                {r.name}
              </Text>
              {r.lang ? <Text style={[type.caption, { color: c.sub }]}>{r.lang}</Text> : null}
              <Text style={{ fontFamily: mono, fontSize: 11, color: c.sub }}>★ {r.stars}</Text>
            </View>
          ))}
        </Pressable>
      ) : null}
      {l ? (
        <Pressable
          onPress={() => Linking.openURL(`https://leetcode.com/u/${l.username}/`)}
          accessibilityRole="link"
          accessibilityLabel={`LeetCode ${l.username}: ${l.solved} solved`}
          style={({ pressed }) => ({ flexGrow: 1, flexBasis: 260, borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, padding: 14, gap: 8, backgroundColor: pressed ? c.s2 : 'transparent' })}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontFamily: mono, fontSize: 13, color: sig.gold, ...weight(600) }}>LC</Text>
            <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]} numberOfLines={1}>
              LeetCode · {l.username}
            </Text>
            <Icon as={ExternalLink} size={14} color={c.sub} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={{ fontFamily: mono, fontSize: 24, color: c.tx, ...weight(600) }}>{l.solved}</Text>
            <Text style={[type.caption, { color: c.sub }]}>solved{l.ranking ? ` · rank ${l.ranking.toLocaleString()}` : ''}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {(
              [
                ['Easy', l.easy, sig.openToWork],
                ['Medium', l.medium, sig.gold],
                ['Hard', l.hard, c.danger],
              ] as const
            ).map(([k, n, col]) => (
              <Text key={k} style={[type.caption, { color: c.sub }]}>
                <Text style={{ color: col, ...weight(600) }}>{n}</Text> {k}
              </Text>
            ))}
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
