// AI Interviewer: pick a role, level, interview type and coding language, then start. Lists past interviews.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Mic, Trash2 } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Chip, Icon, MonoLabel } from '../../components/ui';
import { deleteInterview, INTERVIEW_LANGS, KINDS, LEVELS, myInterviews, startInterview, type InterviewKind } from '../../data/interview';
import { ROLES, roleById } from '../../data/roles';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

type Past = Awaited<ReturnType<typeof myInterviews>>[number];

export default function InterviewHome() {
  const { mode } = useStore();
  const params = useLocalSearchParams<{ role?: string; title?: string }>();
  const [roleId, setRoleId] = useState<string>(() => roleById(params.role)?.id ?? 'sde');
  const [custom, setCustom] = useState(params.title && !roleById(params.role) ? String(params.title) : '');
  const [q, setQ] = useState('');
  const [level, setLevel] = useState<string>('Fresher');
  const [kind, setKind] = useState<InterviewKind>('full');
  const [lang, setLang] = useState('python');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [past, setPast] = useState<Past[]>([]);

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    myInterviews().then(setPast).catch(() => setPast([]));
  }, [mode]);
  useFocusEffect(load);

  const roles = useMemo(() => {
    const f = q.trim().toLowerCase();
    return f ? ROLES.filter((r) => `${r.title} ${r.aliases.join(' ')}`.toLowerCase().includes(f)) : ROLES;
  }, [q]);
  const role = roleById(roleId);
  const title = custom.trim() || role?.title || 'Software Engineer';

  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await startInterview({
        role: custom.trim() ? 'custom' : roleId,
        roleTitle: title,
        blurb: custom.trim() ? '' : role?.blurb,
        topics: custom.trim() ? [] : role?.tiers.flatMap((t) => t.topics).slice(0, 12),
        level,
        kind,
        lang,
      });
      haptic('success');
      router.push({ pathname: '/interview/[id]', params: { id: r.id } });
    } catch (e) {
      haptic('error');
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (mode !== 'cloud')
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 20 }}>
        <Text style={[type.body, { color: c.tx }]}>Sign in to practise interviews.</Text>
      </SafeAreaView>
    );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={{ backgroundColor: sig.violet, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24, gap: 8 }}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/learn'))}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}
            accessibilityLabel="Back"
          >
            <Icon as={ChevronLeft} size={20} color="#FFFFFF" />
          </Pressable>
          <MonoLabel color="rgba(255,255,255,0.75)">AI Interviewer</MonoLabel>
          <Text style={{ fontSize: 30, lineHeight: 34, letterSpacing: -1, color: '#FFFFFF', ...weight(400) }}>A real interview, any time.</Text>
          <Text style={[type.callout, { color: sig.onVioletSub }]}>
            It reads your profile, asks about your projects, follows up on what you say, gives you a live coding problem, reviews your code, and ends with an honest scorecard. Type or
            speak your answers.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 12, marginTop: 18, width: '100%', maxWidth: 820, alignSelf: 'center' }}>
          <MonoLabel>Role</MonoLabel>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search roles"
            placeholderTextColor={c.sub}
            accessibilityLabel="Search roles"
            style={[type.body, { height: 42, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 14, color: c.tx }]}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {roles.slice(0, q ? 20 : 10).map((r) => (
              <Chip
                key={r.id}
                label={r.title}
                selected={!custom.trim() && roleId === r.id}
                onPress={() => {
                  setRoleId(r.id);
                  setCustom('');
                }}
              />
            ))}
          </View>
          <TextInput
            value={custom}
            onChangeText={setCustom}
            placeholder="Or type any job title, e.g. Flutter Developer at a startup"
            placeholderTextColor={c.sub}
            maxLength={80}
            accessibilityLabel="Custom job title"
            style={[type.body, { height: 42, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 14, color: c.tx }]}
          />

          <MonoLabel style={{ marginTop: 6 }}>Your level</MonoLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {LEVELS.map((l) => (
              <Chip key={l} label={l} selected={level === l} onPress={() => setLevel(l)} />
            ))}
          </View>

          <MonoLabel style={{ marginTop: 6 }}>Interview type</MonoLabel>
          {KINDS.map((k) => {
            const on = kind === k.key;
            return (
              <Pressable
                key={k.key}
                onPress={() => {
                  haptic('tick');
                  setKind(k.key);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={{ padding: 14, borderRadius: 16, borderWidth: on ? 1.5 : 0.5, borderColor: on ? c.ac : c.bd, backgroundColor: on ? c.ac + '14' : c.s1, gap: 2 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                  <Text style={[type.bodyMedium, { color: c.tx, flex: 1 }]}>{k.label}</Text>
                  <Text style={{ fontFamily: mono, fontSize: 11, color: c.sub }}>{k.minutes}</Text>
                </View>
                <Text style={[type.caption, { color: c.sub }]}>{k.blurb}</Text>
              </Pressable>
            );
          })}

          {kind === 'full' || kind === 'coding' ? (
            <>
              <MonoLabel style={{ marginTop: 6 }}>Coding language</MonoLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {INTERVIEW_LANGS.map((l) => (
                  <Chip key={l.key} label={l.label} selected={lang === l.key} onPress={() => setLang(l.key)} />
                ))}
              </View>
            </>
          ) : null}

          {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
          <Button title={busy ? 'Your interviewer is joining…' : `Start ${title} interview`} loading={busy} onPress={start} style={{ marginTop: 8 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' }}>
            <Icon as={Mic} size={13} color={c.sub} />
            <Text style={[type.caption, { color: c.sub }]}>Find a quiet spot if you want to answer by voice. 3 interviews a day.</Text>
          </View>

          {past.length ? (
            <View style={{ marginTop: 18, gap: 8 }}>
              <MonoLabel>Your interviews</MonoLabel>
              {past.map((p) => (
                <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1 }}>
                  <Pressable onPress={() => router.push({ pathname: '/interview/[id]', params: { id: p.id } })} style={{ flex: 1, gap: 2 }} accessibilityRole="link">
                    <Text style={[type.callout, weight(500), { color: c.tx }]} numberOfLines={1}>
                      {p.role_title}
                    </Text>
                    <Text style={[type.caption, { color: c.sub }]}>
                      {KINDS.find((k) => k.key === p.kind)?.label} · {p.level} · {new Date(p.created_at).toLocaleDateString()}
                      {p.status === 'live' ? ' · in progress' : p.status === 'abandoned' ? ' · not finished' : ''}
                    </Text>
                  </Pressable>
                  {p.score != null ? (
                    <Text style={{ fontFamily: mono, fontSize: 18, color: p.score >= 70 ? sig.openToWork : p.score >= 45 ? sig.gold : c.tx, ...weight(600) }}>{p.score}</Text>
                  ) : null}
                  <Pressable
                    onPress={() => deleteInterview(p.id).then(load).catch(() => undefined)}
                    hitSlop={8}
                    accessibilityLabel="Delete this interview"
                    style={{ padding: 4 }}
                  >
                    <Icon as={Trash2} size={16} color={c.sub} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
