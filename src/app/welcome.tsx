// First screen. Same layout as the design pack's Onboarding screen (docs/design/screens/Onboarding.dc.html):
// mono step label, hairline progress, big title with one Instrument Serif word, quiet sub line,
// content, and the solid tx pill CTA at the bottom. The design pack has no separate marketing page.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Gamepad2, GraduationCap, type LucideIcon, ShieldCheck, Users } from 'lucide-react-native';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { ForgotPassword } from '../components/ForgotPassword';
import { Icon, Input, MonoLabel, PressableScale, useWide, WebForm, Wordmark } from '../components/ui';
import { INVITE_KEY, useStore } from '../data/store';
import { ADMIN_SITE } from '../lib/site';
import { cloudConfigured } from '../lib/supabase';
import { haptic } from '../theme/haptics';
import { c, serifItalic, sig, type, weight } from '../theme/tokens';

export default function Welcome() {
  return ADMIN_SITE ? <StaffSignIn /> : <MemberWelcome />;
}

function MemberWelcome() {
  const { auth, error: loadError } = useStore();
  const wide = useWide();
  const { width } = useWindowDimensions();
  // Computers get a two-column page: brand panel on the left, the form on the right. Phones keep the single column.
  const desk = Platform.OS === 'web' && width >= 1000;
  const [tab, setTab] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'error' | 'info'; text: string } | null>(
    loadError ? { kind: 'error', text: `Couldn't load your data: ${loadError}` } : null,
  );
  const [agreed, setAgreed] = useState(false);
  const [forgot, setForgot] = useState(false);
  // Ambassador invite links (/welcome?invite=SY-XXXXXX): keep the code until the profile exists, then redeem it.
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  useEffect(() => {
    if (invite && /^[A-Z0-9-]{5,20}$/i.test(invite)) AsyncStorage.setItem(INVITE_KEY, invite.toUpperCase()).catch(() => {});
  }, [invite]);
  const valid = /^\S+@\S+\.\S+$/.test(email) && password.length >= 6 && (tab === 'signin' || agreed);

  const submit = async () => {
    if (!valid) {
      haptic('warning');
      setMsg({ kind: 'error', text: !/^\S+@\S+\.\S+$/.test(email) ? 'Enter a valid email.' : password.length < 8 ? 'Password needs at least 8 characters.' : 'Please read and accept the Terms, Privacy Policy and Community Guidelines.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      if (tab === 'signup') {
        const { needsConfirmation } = await auth.signUp(email.trim(), password);
        if (needsConfirmation) {
          setMsg({ kind: 'info', text: `We sent a confirmation link to ${email.trim()}. Open it, then sign in here.` });
          setTab('signin');
        }
      } else {
        await auth.signIn(email.trim(), password);
      }
      haptic('success');
    } catch (e) {
      haptic('error');
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const signup = tab === 'signup';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={desk ? { flexGrow: 1, flexDirection: 'row' } : { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 34 }}
        keyboardShouldPersistTaps="handled"
      >
        {desk ? <BrandPanel /> : null}
        <View style={desk ? { flex: 1, minWidth: 460, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 56, paddingVertical: 48 } : { flex: 1 }}>
        <View style={desk ? { width: '100%', maxWidth: 420 } : { flex: 1, width: '100%', maxWidth: 440, alignSelf: 'center', paddingTop: wide ? 40 : 0 }}>
          <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            {desk ? <View /> : <Wordmark size={22} />}
            <MonoLabel>{signup ? 'Step 1 of 5' : 'Welcome back'}</MonoLabel>
            <Pressable
              onPress={() => {
                haptic('tick');
                setTab(signup ? 'signin' : 'signup');
                setMsg(null);
              }}
              style={{ height: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' }}
              accessibilityRole="button"
            >
              <Text style={[{ fontSize: 15, color: c.sub }, weight(400)]}>{signup ? 'Sign in' : 'Join'}</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 6, marginBottom: 34 }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={{ flex: 1, height: 2, backgroundColor: i === 0 ? c.tx : c.bd }} />
            ))}
          </View>

          {desk ? (
            <Text style={{ fontSize: 34, lineHeight: 40, letterSpacing: -1.2, color: c.tx, marginBottom: 8, ...weight(500) }} accessibilityRole="header">
              {signup ? 'Create your account' : 'Welcome back'}
            </Text>
          ) : (
          <Text style={{ fontSize: 42, lineHeight: 44, letterSpacing: -1.8, color: c.tx, marginBottom: 10, ...weight(400) }} accessibilityRole="header">
            {signup ? 'Jobless together.' : 'Good to see'}
            {'\n'}
            <Text style={[serifItalic, { fontSize: 50, letterSpacing: -0.8 }]}>{signup ? 'Hired together.' : 'you again.'}</Text>
          </Text>
          )}
          <Text style={[{ fontSize: 16, lineHeight: 22, color: c.sub, marginBottom: 24 }, weight(400)]}>
            {signup
              ? 'Your Pod, The Pool, Harbors and daily games. Start with your email.'
              : 'Sign in to your Pod, your chats and your streak.'}
          </Text>

          {cloudConfigured ? (
            <View style={{ gap: 14, marginBottom: 6 }}>
              <PressableScale
                onPress={async () => {
                  if (signup && !agreed) {
                    haptic('warning');
                    setMsg({ kind: 'error', text: 'Please read and accept the Terms, Privacy Policy and Community Guidelines first.' });
                    return;
                  }
                  haptic('tap');
                  setMsg(null);
                  try {
                    await auth.signInWithGoogle();
                  } catch (e) {
                    haptic('error');
                    setMsg({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
                  }
                }}
                accessibilityRole="button"
                style={{ height: 54, borderRadius: 27, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: signup && !agreed ? 0.45 : 1 }}
              >
                <Svg width={18} height={18} viewBox="0 0 48 48">
                  <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z" />
                  <Path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 2.9-2.2 5.4-4.7 7.1l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.5z" />
                  <Path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-2.9-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.9-6.1z" />
                  <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
                </Svg>
                <Text style={[{ fontSize: 16, color: c.tx }, weight(500)]}>Continue with Google</Text>
              </PressableScale>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, height: 0.5, backgroundColor: c.bd }} />
                <MonoLabel>or with email</MonoLabel>
                <View style={{ flex: 1, height: 0.5, backgroundColor: c.bd }} />
              </View>
            </View>
          ) : null}
          {forgot ? (
            <ForgotPassword
              initialEmail={email}
              onBack={() => setForgot(false)}
              onDone={() => {
                setForgot(false);
                setMsg({ kind: 'info', text: 'Password changed. Signing you in...' });
              }}
            />
          ) : (
          <>
          {cloudConfigured ? (
            <WebForm onSubmit={submit}>
            <View style={{ gap: 14 }}>
              <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
              <Input
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="At least 8 characters"
                secureTextEntry
                autoComplete={signup ? 'new-password' : 'current-password'}
                onSubmitEditing={submit}
              />
              {msg ? <Text style={[type.footnote, { color: msg.kind === 'error' ? c.danger : sig.openToWork }]}>{msg.text}</Text> : null}
              {!signup ? (
                <Pressable onPress={() => { setMsg(null); setForgot(true); }} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-end' }}>
                  <Text style={[type.footnote, { color: c.sub, textDecorationLine: 'underline' }]}>Forgot password?</Text>
                </Pressable>
              ) : null}
            </View>
            </WebForm>
          ) : (
            <Text style={[type.callout, { color: c.sub }]}>Accounts are not configured on this build.</Text>
          )}

          <View style={desk ? { height: 24 } : { flex: 1, minHeight: 28 }} />
          <PressableScale
            onPress={submit}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: !valid }}
            style={{ height: 54, borderRadius: 27, backgroundColor: c.tx, alignItems: 'center', justifyContent: 'center', opacity: valid ? 1 : 0.35 }}
          >
            <Text style={[{ fontSize: 16, color: c.bg }, weight(500)]}>{busy ? 'One moment...' : signup ? 'Continue' : 'Sign in'}</Text>
          </PressableScale>
          {signup ? (
            <Pressable
              onPress={() => {
                haptic('tick');
                setAgreed(!agreed);
                setMsg(null);
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreed }}
              style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 16, paddingVertical: 4 }}
            >
              <View style={{ width: 22, height: 22, borderRadius: 6, marginTop: 1, borderWidth: agreed ? 0 : 1.5, borderColor: c.sub, backgroundColor: agreed ? c.ac : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {agreed ? <Text style={{ color: '#FFFFFF', fontSize: 14, lineHeight: 16, ...weight(600) }}>✓</Text> : null}
              </View>
              <Text style={[type.footnote, { color: c.sub, flex: 1, lineHeight: 19 }]}>
                I&apos;m 18 or older, and I have read and agree to the{' '}
                <Text style={{ color: c.tx, textDecorationLine: 'underline' }} onPress={() => router.push('/terms')}>
                  Terms of Service
                </Text>
                ,{' '}
                <Text style={{ color: c.tx, textDecorationLine: 'underline' }} onPress={() => router.push('/privacy')}>
                  Privacy Policy
                </Text>{' '}
                and{' '}
                <Text style={{ color: c.tx, textDecorationLine: 'underline' }} onPress={() => router.push('/guidelines')}>
                  Community Guidelines
                </Text>
                .
              </Text>
            </Pressable>
          ) : (
            <Text style={[type.caption, { color: c.sub, textAlign: 'center', marginTop: 14 }]}>
              <Text style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/terms')}>Terms</Text> ·{' '}
              <Text style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/privacy')}>Privacy</Text> ·{' '}
              <Text style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/guidelines')}>Guidelines</Text>
            </Text>
          )}
          </>
          )}
        </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Admin website only: staff sign in with the work email and password the owner gave them. No Google, no sign-up,
 *  no self-service reset (only the owner changes staff passwords, in the console's Team page). */
function StaffSignIn() {
  const { auth } = useStore();
  const wide = useWide();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /^\S+@\S+\.\S+$/.test(email.trim()) && password.length > 0;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await auth.signIn(email.trim(), password);
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setError(/invalid/i.test(m) ? 'Wrong email or password.' : m);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingVertical: 24, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ width: '100%', maxWidth: 400, alignSelf: 'center', gap: 22, paddingBottom: wide ? 80 : 0 }}>
          <View style={{ gap: 6 }}>
            <Wordmark size={22} />
            <MonoLabel>Admin console · staff only</MonoLabel>
          </View>
          <Text style={{ fontSize: 34, lineHeight: 38, letterSpacing: -1.2, color: c.tx, ...weight(500) }} accessibilityRole="header">
            Staff sign in
          </Text>
          {cloudConfigured ? (
            <WebForm onSubmit={submit}>
              <View style={{ gap: 14 }}>
                <Input label="Work email" value={email} onChangeText={setEmail} placeholder="name@company.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
                <Input label="Password" value={password} onChangeText={setPassword} placeholder="Your staff password" secureTextEntry autoComplete="current-password" onSubmitEditing={submit} />
                {error ? <Text style={[type.footnote, { color: c.danger }]}>{error}</Text> : null}
              </View>
            </WebForm>
          ) : (
            <Text style={[type.callout, { color: c.sub }]}>Accounts are not configured on this build.</Text>
          )}
          <PressableScale
            onPress={submit}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ disabled: !valid }}
            style={{ height: 52, borderRadius: 26, backgroundColor: c.tx, alignItems: 'center', justifyContent: 'center', opacity: valid ? 1 : 0.35 }}
          >
            <Text style={[{ fontSize: 16, color: c.bg }, weight(500)]}>{busy ? 'Signing in...' : 'Sign in'}</Text>
          </PressableScale>
          <Text style={[type.footnote, { color: c.sub, textAlign: 'center' }]}>Forgot your password? Ask the Shipyard owner to set a new one.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const BRAND_POINTS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Users, title: 'Your Pod', body: 'A small crew of students on the same path. Daily check-ins, chats and calls.' },
  { icon: GraduationCap, title: 'Learning Pods and classes', body: 'Join a topic Pod, attend live classes, take Skill Checks.' },
  { icon: ShieldCheck, title: 'Checked listings', body: 'Internships and jobs are reviewed before they reach you. Possible scams go to a moderator first.' },
  { icon: Gamepad2, title: 'Daily games and streaks', body: 'Quick coding games, Rep and badges to keep you showing up.' },
];

/** Left half of the computer sign-in page: the brand, what Shipyard is, and why to join. */
function BrandPanel() {
  return (
    <View style={{ flex: 1.1, minHeight: '100%', backgroundColor: '#0B0A12', overflow: 'hidden', paddingHorizontal: 64, paddingVertical: 48, justifyContent: 'space-between' }}>
      <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="glowA" cx="18%" cy="12%" r="60%">
            <Stop offset="0" stopColor={sig.violet} stopOpacity="0.55" />
            <Stop offset="1" stopColor={sig.violet} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="glowB" cx="92%" cy="96%" r="50%">
            <Stop offset="0" stopColor={sig.openToWork} stopOpacity="0.22" />
            <Stop offset="1" stopColor={sig.openToWork} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#glowA)" />
        <Rect width="100%" height="100%" fill="url(#glowB)" />
      </Svg>
      <Wordmark size={26} color="#FFFFFF" />
      <View style={{ gap: 34, maxWidth: 560, paddingVertical: 40 }}>
        <Text style={{ fontSize: 56, lineHeight: 58, letterSpacing: -2.2, color: '#FFFFFF', ...weight(400) }}>
          Jobless together.{'\n'}
          <Text style={[serifItalic, { fontSize: 66, letterSpacing: -1, color: '#FFFFFF' }]}>Hired together.</Text>
        </Text>
        <View style={{ gap: 20 }}>
          {BRAND_POINTS.map((p) => (
            <View key={p.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
              <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}>
                <Icon as={p.icon} size={18} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.callout, weight(600), { color: '#FFFFFF' }]}>{p.title}</Text>
                <Text style={[type.footnote, { color: 'rgba(255,255,255,0.62)', lineHeight: 19 }]}>{p.body}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      <Text style={[type.caption, { color: 'rgba(255,255,255,0.45)' }]}>Free for students and early-career developers · 18+</Text>
    </View>
  );
}
