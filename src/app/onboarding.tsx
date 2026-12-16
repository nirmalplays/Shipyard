import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
// Onboarding (docs/design/screens/Onboarding.dc.html) then "Found your pod" (Matching.dc.html).
// Desktop: form on the left, your builder card assembling live on the right.
import { ChevronLeft } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, Path, Pattern, Rect } from 'react-native-svg';
import { Icon, Input, MonoLabel, PressableScale, useWide } from '../components/ui';
import { VERIFY_AFTER_KEY } from '../components/VerifyCard';
import { goalLabel } from '../data/placement';
import { checkInviteCode } from '../data/rewards';
import { CITIES, STACKS } from '../data/seed';
import { INVITE_KEY, OnboardingProfile, useStore } from '../data/store';
import type { Experience, Goal } from '../data/types';
import { haptic } from '../theme/haptics';
import { useReducedMotion } from '../theme/motion';
import { c, mono, scheme, serifItalic, sig, swatchFor, type, weight } from '../theme/tokens';

const TRACKS = ['Frontend', 'Backend', 'Full stack', 'Mobile', 'AI / ML', 'Data', 'UI/UX', 'DevOps'];
const GOALS: { key: Goal; label: string }[] = [
  { key: 'job', label: 'First job' },
  { key: 'internship', label: 'Internship' },
  { key: 'freelance', label: 'Freelance gigs' },
  { key: 'learning', label: 'Just learning' },
];
/** Graduation years offered at sign-up: last year (already graduated) to five years out. */
const GRAD_YEARS = (() => {
  const y = new Date().getFullYear();
  return [{ label: `Graduated (${y - 1} or before)`, year: y - 1 }, ...[0, 1, 2, 3, 4, 5].map((d) => ({ label: String(y + d), year: y + d }))];
})();
const LEVELS: { key: Experience; label: string; hint: string }[] = [
  { key: 'beginner', label: 'Beginner', hint: 'Still learning the basics' },
  { key: 'intermediate', label: 'Intermediate', hint: 'Built a few projects' },
  { key: 'advanced', label: 'Advanced', hint: 'Can ship on my own' },
];
const GUIDELINES = [
  'Help first. Answer one doubt for every one you ask.',
  'No spam, no selling courses, no referral begging in DMs.',
  'Be kind about rejections, salaries and skill levels.',
  'Credit your squadmates for what they built.',
  'Report anything harmful. Mods act within 24 hours.',
];

function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{ height: 42, paddingHorizontal: 18, borderRadius: 21, justifyContent: 'center', backgroundColor: on ? c.tx : 'transparent', borderWidth: 0.5, borderColor: on ? c.tx : c.bd }}
    >
      <Text style={[{ fontSize: 15, color: on ? c.bg : c.tx }, weight(400)]}>{label}</Text>
    </PressableScale>
  );
}

function Radio({ label, hint, on, onPress, multi }: { label: string; hint?: string; on: boolean; onPress: () => void; multi?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: on }}
      style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 0.5, borderBottomColor: c.bd, paddingVertical: 8 }}
    >
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[{ fontSize: 16, color: c.tx }, weight(400)]}>{label}</Text>
        {hint ? <Text style={[type.footnote, { color: c.sub }]}>{hint}</Text> : null}
      </View>
      {multi ? (
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: on ? c.tx : c.sub, backgroundColor: on ? c.tx : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {on ? <Text style={{ color: c.bg, fontSize: 14, lineHeight: 16 }}>✓</Text> : null}
        </View>
      ) : (
        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 2, borderColor: on ? c.tx : c.sub }} />
      )}
    </Pressable>
  );
}

export default function Onboarding() {
  const { actions, auth, mode } = useStore();
  const wide = useWide();
  const [step, setStep] = useState(0);
  const [matching, setMatching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [invite, setInvite] = useState('');
  // Skill Check step: take it right after setup (default) or later. Home picks the flag up (VerifyCard).
  const [verifyAfter, setVerifyAfter] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(INVITE_KEY).then((v) => v && setInvite(v)).catch(() => {});
  }, []);
  // Invite code checked as it's typed, so a wrong code is caught here and not after sign-up.
  const [inviteCheck, setInviteCheck] = useState<{ code: string; ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (mode !== 'cloud' || invite.length < 5) return;
    let live = true;
    const t = setTimeout(() => {
      checkInviteCode(invite)
        .then((r) => live && setInviteCheck({ code: invite, ok: r.ok, text: r.ok ? `Invited by ${r.name}` : r.error ?? 'That code won\'t work.' }))
        .catch(() => undefined);
    }, 450);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [invite, mode]);
  const inviteState = invite.length >= 5 && inviteCheck?.code === invite ? inviteCheck : null;
  const [p, setP] = useState<OnboardingProfile>({ name: '', username: '', role: '', stack: [], experience: 'beginner', goal: 'job', goals: [], gradYear: null, city: 'Chennai', college: '' });
  const set = (patch: Partial<OnboardingProfile>) => setP((x) => ({ ...x, ...patch }));

  const steps = [
    {
      kicker: 'What should we',
      accent: 'call you?',
      sub: 'Your name and a handle people can @mention.',
      valid: p.name.trim().length >= 2 && /^[a-z0-9._]{3,20}$/.test(p.username),
      body: (
        <View style={{ gap: 14 }}>
          <Input
            label="Name"
            value={p.name}
            onChangeText={(name) => set({ name })}
            onBlur={() => !p.username && set({ username: p.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 20) })}
            placeholder="Your name"
            autoFocus
          />
          <Input label="Username" value={p.username} onChangeText={(u) => set({ username: u.toLowerCase().replace(/[^a-z0-9._]/g, '') })} placeholder="3-20 letters, numbers, . or _" autoCapitalize="none" />
        </View>
      ),
    },
    {
      kicker: 'What do you',
      accent: 'build?',
      sub: "Pick what fits. We'll put you with people on the same path.",
      valid: Boolean(p.role) && p.goals.length > 0,
      body: (
        <View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {TRACKS.map((r) => {
              const picked = p.role ? p.role.split(' + ') : [];
              const on = picked.includes(r);
              return (
                <Pill key={r} label={r} on={on} onPress={() => set({ role: (on ? picked.filter((x) => x !== r) : [...picked, r]).join(' + ') })} />
              );
            })}
          </View>
          <MonoLabel style={{ marginTop: 30, marginBottom: 4 }}>Your goals right now · pick all that apply</MonoLabel>
          {GOALS.map((g) => {
            const on = p.goals.includes(g.key);
            return (
              <Radio
                key={g.key}
                multi
                label={g.label}
                hint={on && p.goals[0] === g.key && p.goals.length > 1 ? 'Main goal: your Pod is built around it' : undefined}
                on={on}
                onPress={() => {
                  const goals = on ? p.goals.filter((x) => x !== g.key) : [...p.goals, g.key];
                  set({ goals, goal: goals[0] ?? 'job' });
                }}
              />
            );
          })}
          <MonoLabel style={{ marginTop: 30, marginBottom: 10 }}>When do you graduate?</MonoLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {GRAD_YEARS.map((y) => (
              <Pill key={y.label} label={y.label} on={p.gradYear === y.year} onPress={() => set({ gradYear: p.gradYear === y.year ? null : y.year })} />
            ))}
          </View>
        </View>
      ),
    },
    {
      kicker: 'Your',
      accent: 'stack.',
      sub: 'Up to four. The first one picks your stack group.',
      valid: p.stack.length > 0,
      body: (
        <View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {STACKS.map((s) => (
              <Pill
                key={s}
                label={p.stack.includes(s) ? `${p.stack.indexOf(s) + 1}  ${s}` : s}
                on={p.stack.includes(s)}
                onPress={() => set({ stack: p.stack.includes(s) ? p.stack.filter((x) => x !== s) : p.stack.length < 4 ? [...p.stack, s] : p.stack })}
              />
            ))}
          </View>
          <MonoLabel style={{ marginTop: 30, marginBottom: 4 }}>Your level</MonoLabel>
          {LEVELS.map((l) => (
            <Radio key={l.key} label={l.label} hint={l.hint} on={p.experience === l.key} onPress={() => set({ experience: l.key })} />
          ))}
        </View>
      ),
    },
    ...(mode === 'cloud'
      ? [
          {
            kicker: 'Show what',
            accent: 'you know.',
            sub: 'One short Skill Check: 10 questions and 2 practical ones in a topic you pick, about 20 minutes.',
            valid: true,
            body: (
              <View style={{ gap: 12 }}>
                {[
                  'Pass with 70% and get a Verified badge on your profile',
                  '+100 Rep and a free streak freeze for your first one',
                  'Unlocks your job fit scores and the chance to mentor your Pod',
                  'Your % stays private unless you choose to show it',
                ].map((t, i) => (
                  <View key={t} style={{ flexDirection: 'row', gap: 12 }}>
                    <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub, width: 18 }}>{String(i + 1).padStart(2, '0')}</Text>
                    <Text style={[type.callout, { color: c.tx, flex: 1 }]}>{t}</Text>
                  </View>
                ))}
                <Radio label="Take it right after setup" on={verifyAfter} onPress={() => setVerifyAfter(!verifyAfter)} />
                <Text
                  style={[type.caption, { color: c.sub, textDecorationLine: 'underline', alignSelf: 'flex-start', paddingVertical: 4 }]}
                  onPress={() => {
                    setVerifyAfter(false);
                    setStep(step + 1);
                  }}
                  accessibilityRole="button"
                >
                  Later
                </Text>
              </View>
            ),
          },
        ]
      : []),
    {
      kicker: 'Where are',
      accent: 'you?',
      sub: 'For your batch and college groups. Then the house rules.',
      valid: Boolean(p.city) && agreed,
      body: (
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {CITIES.map((ct) => (
              <Pill key={ct} label={ct} on={p.city === ct} onPress={() => set({ city: ct })} />
            ))}
          </View>
          <Input
            label="Not listed? Type your city"
            value={CITIES.includes(p.city) ? '' : p.city}
            onChangeText={(t) => set({ city: t.slice(0, 40) })}
            placeholder="e.g. Madurai"
            autoCapitalize="words"
          />
          <Input label="College" value={p.college} onChangeText={(college) => set({ college })} placeholder="e.g. RIT Chennai" />
          <Text style={[type.caption, { color: c.sub, marginTop: -6 }]}>Find classmates, your college&apos;s Pods and its campus ambassador. Skip it if you&apos;re not in college.</Text>
          <Input
            label="Invite code (optional)"
            value={invite}
            onChangeText={(t) => {
              const v = t.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
              setInvite(v);
              if (v.length < 5) setInviteCheck(null);
              if (v.length >= 5) AsyncStorage.setItem(INVITE_KEY, v).catch(() => {});
              else AsyncStorage.removeItem(INVITE_KEY).catch(() => {});
            }}
            placeholder="From the friend who invited you"
            autoCapitalize="characters"
          />
          {inviteState ? (
            <Text style={[type.footnote, weight(500), { color: inviteState.ok ? sig.openToWork : c.danger, marginTop: -6 }]}>
              {inviteState.ok ? '✓ ' : ''}
              {inviteState.text}
            </Text>
          ) : null}
          <MonoLabel style={{ marginTop: 10 }}>House rules</MonoLabel>
          {GUIDELINES.map((g, i) => (
            <View key={g} style={{ flexDirection: 'row', gap: 12 }}>
              <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub, width: 18 }}>{String(i + 1).padStart(2, '0')}</Text>
              <Text style={[type.callout, { color: c.tx, flex: 1 }]}>{g}</Text>
            </View>
          ))}
          <Radio label="I'm 18+ and I'll follow these rules" on={agreed} onPress={() => setAgreed(!agreed)} multi />
          <Text style={[type.caption, { color: c.sub }]}>
            Full rules:{' '}
            <Text style={{ textDecorationLine: 'underline', color: c.tx }} onPress={() => router.push('/guidelines')}>Community Guidelines</Text>,{' '}
            <Text style={{ textDecorationLine: 'underline', color: c.tx }} onPress={() => router.push('/terms')}>Terms</Text> and{' '}
            <Text style={{ textDecorationLine: 'underline', color: c.tx }} onPress={() => router.push('/privacy')}>Privacy Policy</Text>.
          </Text>
        </View>
      ),
    },
  ];

  if (matching)
    return (
      <Matching
        p={p}
        error={error}
        onDone={async () => {
          setError(null);
          try {
            if (verifyAfter && mode === 'cloud') await AsyncStorage.setItem(VERIFY_AFTER_KEY, '1').catch(() => undefined);
            await actions.completeOnboarding({ ...p, name: p.name.trim(), college: p.college.trim() });
            haptic('success');
          } catch (e) {
            const text = e instanceof Error ? e.message : String(e);
            setError(/duplicate|unique/i.test(text) ? 'That username is taken. Go back and pick another.' : text);
          }
        }}
        onBack={() => {
          setMatching(false);
          setStep(0);
        }}
      />
    );

  const cur = steps[step];
  const last = step === steps.length - 1;
  const form = (
    <View style={{ flex: 1, width: '100%', maxWidth: 520 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 }}>
        <Pressable
          onPress={() => (step ? setStep(step - 1) : auth.signOut())}
          accessibilityLabel={step ? 'Back' : mode === 'cloud' ? 'Sign out' : 'Exit demo'}
          style={{ width: 40, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <MonoLabel>
          Step {step + 2} of {steps.length + 1}
        </MonoLabel>
        <Pressable onPress={() => auth.signOut()} style={{ height: 44, justifyContent: 'center' }}>
          <Text style={[type.body, { color: c.sub }]}>{mode === 'cloud' ? 'Sign out' : 'Exit'}</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 4, marginTop: 6, marginBottom: 34 }}>
        {[...steps, null].map((_, i) => (
          <View key={i} style={{ flex: 1, height: 2, backgroundColor: i <= step + 1 ? c.tx : c.bd }} />
        ))}
      </View>
      {/* No entering animation here: on some Android phones a keyed remount's fade never ran and the step stayed invisible. */}
      <View key={step}>
        <Text style={{ fontSize: wide ? 52 : 42, lineHeight: wide ? 54 : 44, letterSpacing: -1.8, color: c.tx, ...weight(400) }} accessibilityRole="header">
          {cur.kicker}
          {'\n'}
          <Text style={[serifItalic, { fontSize: wide ? 62 : 50, letterSpacing: -0.8 }]}>{cur.accent}</Text>
        </Text>
        <Text style={[{ fontSize: 16, lineHeight: 22, color: c.sub, marginTop: 10, marginBottom: 24 }, weight(400)]}>{cur.sub}</Text>
        {cur.body}
      </View>
      <View style={{ flex: 1, minHeight: 28 }} />
      <PressableScale
        onPress={() => {
          if (!cur.valid) {
            haptic('warning');
            return;
          }
          haptic('tap');
          if (last) setMatching(true);
          else setStep(step + 1);
        }}
        accessibilityRole="button"
        accessibilityState={{ disabled: !cur.valid }}
        style={{ height: 54, borderRadius: 27, backgroundColor: c.tx, alignItems: 'center', justifyContent: 'center', opacity: cur.valid ? 1 : 0.35 }}
      >
        <Text style={[{ fontSize: 16, color: c.bg }, weight(500)]}>{last ? 'Find my pod' : 'Continue'}</Text>
      </PressableScale>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: wide ? 48 : 20, paddingTop: 12, paddingBottom: 34 }} keyboardShouldPersistTaps="handled">
        <View style={{ flex: 1, width: '100%', maxWidth: 440, alignSelf: 'center', paddingTop: wide ? 40 : 0 }}>{form}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------- Found your pod
const R = [60, 110, 160];
function Blip({ i, phase, chosen, reduced }: { i: number; phase: number; chosen: number; reduced: boolean }) {
  const r = R[i % 3];
  const a = (i * 137.5 * Math.PI) / 180;
  const bx = 175 + r * Math.cos(a);
  const by = 175 + r * Math.sin(a);
  const isC = chosen >= 0;
  const x = phase >= 2 && isC ? 44 + chosen * 34 : bx;
  const y = phase >= 2 && isC ? 214 : by;
  const s = phase >= 2 && isC ? 1 : phase >= 1 && isC ? 40 / 44 : 26 / 44;
  const op = phase >= 2 && !isC ? 0 : phase >= 1 && !isC ? 0.12 : 1;
  const tx = useSharedValue(bx);
  const ty = useSharedValue(by);
  const sc = useSharedValue(reduced ? s : 0.4);
  const o = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    const ease = { duration: 950, easing: Easing.bezier(0.22, 1, 0.36, 1) };
    tx.value = withDelay(isC ? chosen * 45 : 0, withTiming(x, ease));
    ty.value = withDelay(isC ? chosen * 45 : 0, withTiming(y, ease));
    sc.value = phase === 0 ? withDelay(((a / (Math.PI * 2)) % 1) * 2200, withSpring(s, { damping: 10, stiffness: 180 })) : withTiming(s, ease);
    o.value = phase === 0 ? withDelay(((a / (Math.PI * 2)) % 1) * 2200, withTiming(1, { duration: 300 })) : withTiming(op, { duration: 450 });
  }, [phase, x, y, s, op, isC, chosen, a, tx, ty, sc, o]);
  const st = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ translateX: tx.value - 22 }, { translateY: ty.value - 22 }, { scale: sc.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 44, height: 44, zIndex: 3 }, st]}>
      <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: phase >= 2 && isC ? 3 : phase === 1 && isC ? 2 : 0, borderColor: phase >= 2 ? sig.violet : scheme === 'light' ? sig.violet : sig.lime, overflow: 'hidden' }}>
        <PersonGlyph seed={`match_${i}`} size={44} />
      </View>
    </Animated.View>
  );
}

/** A profile-picture style placeholder (head and shoulders) for the matching animation: no fake names or faces. */
function PersonGlyph({ seed, size }: { seed: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44">
      <Circle cx={22} cy={22} r={22} fill={swatchFor(seed)} />
      <Circle cx={22} cy={17} r={7.5} fill="rgba(255,255,255,0.88)" />
      <Path d="M8 40c1.8-8 7.4-12 14-12s12.2 4 14 12a22 22 0 0 1-28 0z" fill="rgba(255,255,255,0.88)" />
    </Svg>
  );
}

function Matching({ p, onDone, onBack, error }: { p: OnboardingProfile; onDone: () => Promise<void>; onBack: () => void; error: string | null }) {
  const reduced = useReducedMotion();
  const dark = scheme !== 'light';
  const pal = { bg: c.podBg, grid: c.podGrid, ring: c.podRing, sweep: c.podSweep, hi: dark ? sig.lime : sig.violet, tx: dark ? '#F5F3FF' : '#0B0A12', sub: dark ? '#9C98B3' : '#6B6785' };
  const [phase, setPhase] = useState(0);
  const [busy, setBusy] = useState(false);
  const spin = useSharedValue(0);
  const stage = useSharedValue(0);
  useEffect(() => {
    haptic('tick');
    if (!reduced) spin.value = withRepeat(withTiming(360, { duration: 2400, easing: Easing.linear }), -1);
    const ts = [2300, 3400, 4400].map((ms, i) =>
      setTimeout(() => {
        setPhase(i + 1);
        if (i === 0) {
          haptic('press');
          setTimeout(() => haptic('press'), 120);
          if (!reduced) stage.value = withSequence(withTiming(-2, { duration: 50 }), withTiming(2, { duration: 50 }), withTiming(-2, { duration: 50 }), withTiming(0, { duration: 60 }));
        }
        if (i === 1) {
          haptic('thud');
          if (!reduced) stage.value = withDelay(300, withSequence(withTiming(3, { duration: 120 }), withSpring(0)));
        }
        if (i === 2) haptic('success');
      }, ms),
    );
    return () => ts.forEach(clearTimeout);
  }, [reduced, spin, stage]);
  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const stageStyle = useAnimatedStyle(() => ({ transform: [{ translateX: phase === 1 ? stage.value : 0 }, { translateY: phase === 2 ? stage.value : 0 }] }));
  const radarStyle = useAnimatedStyle(() => ({ opacity: withTiming(phase >= 2 ? 0 : 1, { duration: 500 }), transform: [{ scale: withTiming(phase >= 2 ? 0.82 : 1, { duration: 700 }) }] }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: withDelay(200, withTiming(phase >= 2 ? 1 : 0, { duration: 450 })),
    transform: [{ translateY: withDelay(200, withSpring(phase >= 2 ? 0 : 40, { damping: 14, stiffness: 140 })) }, { scale: withDelay(200, withSpring(phase >= 2 ? 1 : 0.94)) }],
  }));
  const chosenIdx = [0, 2, 4, 7, 9, 12, 15, 18];
  const kicker = ['SCANNING THE COMMUNITY', 'MATCHED BY STACK, GOAL AND BATCH', 'MATCHED', 'MATCHED'][phase];
  const title = ['Finding your', 'These ones', 'Found your', 'Found your'][phase];
  const em = ['people.', 'get you.', 'pod.', 'pod.'][phase];
  const podName = goalLabel(p.goal);
  const [first, ...rest] = podName.split(' ');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: pal.bg }}>
      <Svg style={{ position: 'absolute', left: 0, top: 0, opacity: 0.7 }} width="100%" height="100%">
        <Defs>
          <Pattern id="podgrid" width={20} height={20} patternUnits="userSpaceOnUse">
            <Circle cx={10} cy={10} r={1} fill={pal.grid} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#podgrid)" />
      </Svg>
      <Animated.View style={[{ flex: 1, alignItems: 'center', paddingHorizontal: 20, paddingTop: 40, paddingBottom: 34 }, stageStyle]}>
        <View key={phase} style={{ alignItems: 'center' }}>
          <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.4, color: pal.sub }}>{kicker}</Text>
          <Text style={{ marginTop: 8, fontSize: 36, lineHeight: 40, letterSpacing: -1.4, color: pal.tx, textAlign: 'center', ...weight(400) }} accessibilityRole="header">
            {title} <Text style={[serifItalic, { fontSize: 42, color: pal.hi }]}>{em}</Text>
          </Text>
        </View>

        <View style={{ width: 350, height: 400, marginTop: 22 }}>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 350, height: 350 }, radarStyle]}>
            <Svg width={350} height={350}>
              {R.map((r) => (
                <Circle key={r} cx={175} cy={175} r={r} fill="none" stroke={pal.ring} />
              ))}
              <Line x1={15} y1={175} x2={335} y2={175} stroke={pal.ring} strokeDasharray="2 6" />
              <Line x1={175} y1={15} x2={175} y2={335} stroke={pal.ring} strokeDasharray="2 6" />
            </Svg>
            <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 350, height: 350 }, sweepStyle]}>
              <Svg width={350} height={350}>
                <Line x1={175} y1={175} x2={175} y2={15} stroke={pal.sweep} strokeWidth={2} strokeLinecap="round" />
                <Line x1={175} y1={175} x2={161} y2={16} stroke={pal.sweep} strokeWidth={1.5} opacity={0.45} />
                <Line x1={175} y1={175} x2={147} y2={18} stroke={pal.sweep} strokeWidth={1} opacity={0.22} />
              </Svg>
            </Animated.View>
          </Animated.View>

          <Animated.View style={[{ position: 'absolute', zIndex: 1, left: 8, right: 8, top: 28, height: 330, borderRadius: 28, backgroundColor: sig.violet, padding: 22 }, cardStyle]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.2, color: 'rgba(255,255,255,0.8)' }}>YOUR POD</Text>
              <View style={{ backgroundColor: sig.lime, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
                <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.2, color: '#0B0A12' }}>MATCHED</Text>
              </View>
            </View>
            <Text style={{ fontSize: 44, lineHeight: 48, letterSpacing: -1.8, color: '#FFFFFF', marginTop: 18, ...weight(400) }}>
              The {first} <Text style={[serifItalic, { fontSize: 50 }]}>{rest.join(' ')}</Text>
            </Text>
            <View style={{ position: 'absolute', left: 22, right: 22, bottom: 22 }}>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                {/* At most four short tags so they stay on one or two lines, clear of the matched avatars above. */}
                {[p.role.split(' + ')[0], p.stack[0], GOALS.find((g) => g.key === p.goal)?.label, p.gradYear ? `Class of ${p.gradYear}` : null].filter((t): t is string => Boolean(t)).map((t) => (
                  <View key={t} style={{ borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 }}>
                    <Text style={[type.caption, { color: '#FFFFFF' }]}>{t}</Text>
                  </View>
                ))}
              </View>
              <Text style={[type.footnote, { color: 'rgba(255,255,255,0.85)' }]}>Your Captain says hi first · {p.city}</Text>
            </View>
          </Animated.View>

          {Array.from({ length: 22 }).map((_, i) => (
            <Blip key={i} i={i} phase={phase} chosen={chosenIdx.indexOf(i)} reduced={reduced} />
          ))}
          <View style={{ position: 'absolute', zIndex: 4, left: phase >= 2 ? 44 + 8 * 34 - 22 : 145, top: phase >= 2 ? 192 : 145, width: phase >= 2 ? 44 : 60, height: phase >= 2 ? 44 : 60, borderRadius: 30, borderWidth: 2, borderColor: phase >= 2 ? sig.violet : pal.tx, backgroundColor: sig.violet, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#FFFFFF', ...weight(500) }}>{p.name.slice(0, 1).toUpperCase()}</Text>
          </View>
        </View>

        <View style={{ marginTop: 'auto', width: '100%', maxWidth: 420, opacity: phase >= 3 ? 1 : 0 }}>
          <Text style={[type.callout, { color: pal.sub, textAlign: 'center', marginBottom: 16 }]}>Your home base. The Pool, open rooms and DMs are still open to everyone.</Text>
          {error ? <Text style={[type.footnote, { color: c.danger, textAlign: 'center', marginBottom: 10 }]}>{error}</Text> : null}
          <PressableScale
            disabled={phase < 3 || busy}
            onPress={async () => {
              setBusy(true);
              await onDone();
              setBusy(false);
            }}
            accessibilityRole="button"
            style={{ height: 54, borderRadius: 27, backgroundColor: dark ? sig.lime : '#0B0A12', alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={[{ fontSize: 16, color: dark ? '#0B0A12' : '#FFFFFF' }, weight(500)]}>{busy ? 'Setting up...' : 'Say hi to your Pod'}</Text>
          </PressableScale>
          {error ? (
            <Pressable onPress={onBack} style={{ alignSelf: 'center', padding: 12 }}>
              <Text style={[type.footnote, { color: pal.sub }]}>Change username</Text>
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}
