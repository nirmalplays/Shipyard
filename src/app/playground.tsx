// Career Playground: pick the role you're aiming for (e.g. Forward Deployed Engineer), take a role check, then follow a
// roadmap and skill tree. Every test (role check, practice, Skill Check) updates your mastery per topic, and the coach
// card always says what to do next. Data: role_paths, topic_mastery, skill_certs (migration 0093); roles in data/roles.ts.
import { router, useFocusEffect } from 'expo-router';
import { Award, BookOpen, Check, ChevronRight, Code2, Compass, Map as MapIcon, RefreshCw, Search, Target } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Sheet } from '../components/Sheet';
import { AccentTitle, Button, Header, Icon, MonoLabel, ProgressBar } from '../components/ui';
import { loadCerts, loadMyMastery, loadRolePath, loadTopicCatalogue, setRolePath, type SkillCert } from '../data/learning';
import { CODE_SHEET, MASTERED, nodeState, roleById, roleCheckTopics, ROLES, searchRoles, type NodeState, type Role } from '../data/roles';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';

const STATE_LABEL: Record<NodeState, string> = { new: 'Not started', weak: 'Needs work', growing: 'Getting there', mastered: 'Mastered' };
const STATE_COLOR: Record<NodeState, string> = { new: c.faint, weak: c.danger, growing: sig.gold, mastered: sig.openToWork };

const practice = (topic: string) =>
  router.push({ pathname: '/skill-check', params: { mode: 'practice', topics: topic, auto: '1', from: 'playground' } });
const roleCheck = (r: Role) =>
  router.push({ pathname: '/skill-check', params: { mode: 'role', topics: roleCheckTopics(r).join(','), auto: '1', from: 'playground' } });

interface Coach {
  title: string;
  body: string;
  cta: string;
  go: () => void;
}

export default function Playground() {
  const { state, mode } = useStore();
  const [roleId, setRoleId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [mastery, setMastery] = useState<Record<string, number>>({});
  const [certs, setCerts] = useState<Record<string, SkillCert>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    if (mode !== 'cloud' || !state.meId) return;
    Promise.all([loadRolePath(), loadMyMastery(), loadCerts(state.meId), loadTopicCatalogue()])
      .then(([path, m, cs, topics]) => {
        setRoleId(path?.role_id ?? null);
        setMastery(Object.fromEntries(m.map((x) => [x.topic, x.pct])));
        setCerts(Object.fromEntries(cs.map((x) => [x.topic, x])));
        setNames(Object.fromEntries(topics.map((t) => [t.id, t.name])));
        setErr(null);
      })
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoaded(true));
  }, [mode, state.meId]);
  // Reload whenever you come back from a test.
  useFocusEffect(load);

  const role = roleById(roleId);
  const name = (t: string) => names[t] ?? t;

  const pick = async (r: Role) => {
    haptic('tap');
    setRoleId(r.id);
    setPicking(false);
    setQ('');
    try {
      await setRolePath(r.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };

  const stats = useMemo(() => {
    if (!role) return null;
    const all = role.tiers.flatMap((t) => t.topics);
    const mastered = all.filter((t) => (mastery[t] ?? -1) >= MASTERED).length;
    const tested = all.filter((t) => mastery[t] !== undefined).length;
    return { all, mastered, tested };
  }, [role, mastery]);

  const coach: Coach | null = useMemo(() => {
    if (!role || !stats) return null;
    if (stats.tested === 0) {
      const n = roleCheckTopics(role).length;
      return {
        title: 'Map your skills first',
        body: `A short role check: ${n * 3} questions across ${n} ${role.title} topics, about ${Math.round((n * 3 * 75) / 60)} minutes. It shows what you already know and where to start.`,
        cta: 'Start role check',
        go: () => roleCheck(role),
      };
    }
    for (const tier of role.tiers) {
      const open = tier.topics.filter((t) => (mastery[t] ?? -1) < MASTERED);
      if (!open.length) continue;
      // Weakest tested topic first; untested ones after.
      const target = [...open].sort((a, b) => (mastery[a] ?? 101) - (mastery[b] ?? 101))[0];
      const pct = mastery[target];
      const sheet = CODE_SHEET[target];
      if (pct === undefined)
        return {
          title: `Next: ${name(target)}`,
          body: `Part of your ${tier.name.toLowerCase()}. Take a practice test to see where you stand. Every answer comes back explained.`,
          cta: 'Practice this topic',
          go: () => practice(target),
        };
      return {
        title: pct < 50 ? `Work on ${name(target)}` : `Almost there: ${name(target)}`,
        body:
          pct < 50
            ? `It's your weakest ${tier.name.toLowerCase()} skill at ${pct}%. Read the explanations, ${sheet ? 'do a few hands-on problems, ' : ''}then practise again. ${MASTERED}% marks it mastered.`
            : `You're at ${pct}%. One or two more practice tests should get you past ${MASTERED}%.`,
        cta: 'Practice now',
        go: () => practice(target),
      };
    }
    return {
      title: `You've cleared the ${role.title} tree`,
      body: 'Get certified with a Skill Check (85%+ on a topic can make you a mentor), book a mock interview, then start applying.',
      cta: 'Take the Skill Check',
      go: () => router.push('/skill-check'),
    };
  }, [role, stats, mastery, names]); // eslint-disable-line react-hooks/exhaustive-deps

  if (mode !== 'cloud') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Header title="Career Playground" back />
        <Text style={[type.body, { color: c.sub, padding: 20 }]}>Sign in to use the Career Playground.</Text>
      </SafeAreaView>
    );
  }
  if (!loaded) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Header title="Career Playground" back />
        <ActivityIndicator color={c.sub} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------- role picker
  if (!role || picking) {
    const list = searchRoles(q);
    const groups = [...new Set(list.map((r) => r.group))];
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
        <Header title="Career Playground" back />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48, gap: 14 }} keyboardShouldPersistTaps="handled">
          <AccentTitle text="What role are you" accent="aiming for?" />
          <Text style={[type.body, { color: c.sub }]}>
            Pick a role and you get a roadmap, a skill tree and a coach that tells you what to practise next. You can switch any time.
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 23, paddingHorizontal: 14, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
            <Icon as={Search} size={18} color={c.sub} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Try “forward deployed engineer” or “data analyst”"
              placeholderTextColor={c.faint}
              accessibilityLabel="Search roles"
              autoCorrect={false}
              style={[type.body, { flex: 1, color: c.tx }]}
            />
          </View>
          {err ? <Text style={[type.callout, { color: c.danger }]}>{err}</Text> : null}
          {!list.length ? (
            <Text style={[type.callout, { color: c.sub }]}>
              No role matches “{q}” yet. Try a broader word (backend, data, cloud), or pick the closest role below.
            </Text>
          ) : null}
          {(list.length ? groups : [...new Set(ROLES.map((r) => r.group))]).map((g) => (
            <View key={g} style={{ gap: 8 }}>
              <MonoLabel>{g}</MonoLabel>
              {(list.length ? list : ROLES)
                .filter((r) => r.group === g)
                .map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => pick(r)}
                    accessibilityRole="button"
                    accessibilityLabel={`Train for ${r.title}`}
                    style={({ pressed }) => ({
                      flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18,
                      backgroundColor: pressed ? c.s2 : c.s1, borderWidth: r.id === roleId ? 1.5 : 0.5, borderColor: r.id === roleId ? c.ac : c.bd,
                    })}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[type.callout, weight(600), { color: c.tx }]}>{r.title}</Text>
                      <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
                        {r.blurb}
                      </Text>
                    </View>
                    <Icon as={ChevronRight} size={18} color={c.sub} />
                  </Pressable>
                ))}
            </View>
          ))}
          {role ? <Button title="Keep my current role" variant="secondary" onPress={() => setPicking(false)} /> : null}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------- roadmap + skill tree
  const tierDone = (i: number) => role.tiers[i].topics.every((t) => (mastery[t] ?? -1) >= MASTERED);
  const certified = Object.values(certs).some((x) => x.pct >= 70);
  const steps: { title: string; body: string; done: boolean; icon: typeof Check; go?: () => void }[] = [
    { title: 'Role check', body: 'Find out where you stand today.', done: (stats?.tested ?? 0) > 0, icon: Compass, go: () => roleCheck(role) },
    ...role.tiers.map((t, i) => ({
      title: t.name,
      body: `${t.topics.filter((x) => (mastery[x] ?? -1) >= MASTERED).length} of ${t.topics.length} mastered`,
      done: tierDone(i),
      icon: MapIcon,
    })),
    { title: 'Get certified', body: 'Skill Check certificates show on your profile. 70%+ can make you a sub-mentor.', done: certified, icon: Award, go: () => router.push('/skill-check') },
    { title: 'Mock interview', body: 'Practise the real thing with a volunteer.', done: false, icon: Target, go: () => router.push('/career/interviews') },
    { title: 'Apply', body: 'Internships and jobs that fit.', done: false, icon: BookOpen, go: () => router.push('/internships') },
  ];
  const current = steps.findIndex((s) => !s.done);
  const openTopic = open ? { id: open, pct: mastery[open], cert: certs[open] } : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <Header title="Career Playground" back />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 56, gap: 16 }}>
        {/* Hero */}
        <View style={{ borderRadius: 26, padding: 18, gap: 10, backgroundColor: sig.violet }}>
          <MonoLabel color={sig.onVioletSub}>Training for</MonoLabel>
          <Text style={{ fontSize: 26, lineHeight: 30, letterSpacing: -0.8, color: sig.onViolet, ...weight(600) }}>{role.title}</Text>
          <Text style={[type.callout, { color: sig.onVioletSub }]}>
            {stats!.mastered} of {stats!.all.length} skills mastered
          </Text>
          <ProgressBar value={stats!.all.length ? stats!.mastered / stats!.all.length : 0} color="#FFFFFF" />
          <Pressable onPress={() => setPicking(true)} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginTop: 2 }}>
            <Text style={[type.caption, weight(600), { color: sig.onViolet, textDecorationLine: 'underline' }]}>Change role</Text>
          </Pressable>
        </View>

        {/* Coach */}
        {coach ? (
          <View style={{ borderRadius: 22, padding: 16, gap: 8, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
            <MonoLabel color={c.ac}>Your next step</MonoLabel>
            <Text style={[type.headline, { color: c.tx }]}>{coach.title}</Text>
            <Text style={[type.callout, { color: c.sub }]}>{coach.body}</Text>
            <Button title={coach.cta} onPress={coach.go} style={{ marginTop: 4 }} />
          </View>
        ) : null}

        {/* Roadmap */}
        <View style={{ gap: 4 }}>
          <MonoLabel>Roadmap</MonoLabel>
          {steps.map((s, i) => {
            const isNow = i === current;
            return (
              <Pressable
                key={s.title}
                disabled={!s.go}
                onPress={s.go}
                accessibilityRole={s.go ? 'button' : undefined}
                style={{ flexDirection: 'row', gap: 12, paddingVertical: 8 }}
              >
                <View style={{ alignItems: 'center', width: 28 }}>
                  <View
                    style={{
                      width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: s.done ? sig.openToWork : isNow ? c.ac : c.s2,
                    }}
                  >
                    <Icon as={s.done ? Check : s.icon} size={15} color={s.done || isNow ? '#FFFFFF' : c.sub} />
                  </View>
                  {i < steps.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 14, backgroundColor: s.done ? sig.openToWork : c.s2, marginTop: 2 }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: 6 }}>
                  <Text style={[type.callout, weight(600), { color: isNow || s.done ? c.tx : c.sub }]}>{s.title}</Text>
                  <Text style={[type.caption, { color: c.sub }]}>{s.body}</Text>
                </View>
                {s.go ? <Icon as={ChevronRight} size={16} color={c.faint} /> : null}
              </Pressable>
            );
          })}
        </View>

        {/* Skill tree */}
        <View style={{ gap: 12 }}>
          <MonoLabel>Skill tree</MonoLabel>
          {role.tiers.map((tier, ti) => {
            const ready = ti === 0 || tierDone(ti - 1) || tier.topics.some((t) => mastery[t] !== undefined);
            return (
              <View key={tier.name} style={{ gap: 8, opacity: ready ? 1 : 0.6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[type.callout, weight(600), { color: c.tx }]}>{tier.name}</Text>
                  {tierDone(ti) ? <Icon as={Check} size={15} color={sig.openToWork} /> : null}
                  {!ready ? <Text style={[type.caption, { color: c.faint }]}>after {role.tiers[ti - 1].name}</Text> : null}
                </View>
                {tier.topics.map((t) => {
                  const st = nodeState(mastery[t]);
                  return (
                    <Pressable
                      key={t}
                      onPress={() => {
                        haptic('tick');
                        setOpen(t);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${name(t)}: ${STATE_LABEL[st]}`}
                      style={({ pressed }) => ({ padding: 12, borderRadius: 16, gap: 8, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: c.bd })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: STATE_COLOR[st] }} />
                        <Text style={[type.callout, { color: c.tx, flex: 1 }]} numberOfLines={1}>
                          {name(t)}
                        </Text>
                        {certs[t] ? <Icon as={Award} size={14} color={sig.gold} /> : null}
                        <Text style={[type.caption, { color: STATE_COLOR[st] }]}>{mastery[t] !== undefined ? `${mastery[t]}%` : STATE_LABEL[st]}</Text>
                      </View>
                      {mastery[t] !== undefined ? <ProgressBar value={(mastery[t] ?? 0) / 100} color={STATE_COLOR[st]} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </View>
        {err ? <Text style={[type.callout, { color: c.danger }]}>{err}</Text> : null}
      </ScrollView>

      <Sheet
        visible={!!openTopic}
        onClose={() => setOpen(null)}
        title={openTopic ? name(openTopic.id) : undefined}
        options={
          openTopic
            ? [
                { label: openTopic.pct === undefined ? 'Take a practice test' : 'Practise again', icon: RefreshCw, onPress: () => { setOpen(null); practice(openTopic.id); } },
                ...(CODE_SHEET[openTopic.id]
                  ? [{ label: 'Hands-on problems', icon: Code2, onPress: () => { setOpen(null); router.push({ pathname: '/code/[sheet]', params: { sheet: CODE_SHEET[openTopic.id] } }); } }]
                  : []),
                { label: 'Certify in the Skill Check', icon: Award, onPress: () => { setOpen(null); router.push('/skill-check'); } },
              ]
            : []
        }
      >
        {openTopic ? (
          <Text style={[type.callout, { color: c.sub, paddingHorizontal: 20, paddingBottom: 8 }]}>
            {openTopic.pct === undefined
              ? 'Not tested yet.'
              : `Mastery ${openTopic.pct}% (${STATE_LABEL[nodeState(openTopic.pct)].toLowerCase()}). ${MASTERED}% marks it mastered.`}
            {openTopic.cert ? ` Certified: ${openTopic.cert.pct}% in the Skill Check.` : ''}
          </Text>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}
