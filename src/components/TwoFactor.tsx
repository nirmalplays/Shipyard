// Two-factor authentication (authenticator app, TOTP) on Supabase Auth MFA.
// - TwoFactorPrompt: shown by the root Gate when a signed-in account with 2FA still needs its 6-digit code.
// - TwoFactorSettings: turn 2FA on (QR code + secret + confirm code) or off (needs a fresh code).
// The server enforces it too: migration 0067 adds restrictive RLS so a password-only session of a 2FA account reads nothing.
import * as Clipboard from 'expo-clipboard';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { supabase } from '../lib/supabase';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';
import { KAV } from './KAV';
import { Button } from './ui';

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

function CodeInput({ value, onChange, onDone }: { value: string; onChange: (v: string) => void; onDone?: () => void }) {
  return (
    <TextInput
      value={value}
      onChangeText={(v) => onChange(v.replace(/\D/g, '').slice(0, 6))}
      onSubmitEditing={onDone}
      placeholder="000000"
      placeholderTextColor={c.faint}
      keyboardType="number-pad"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={6}
      autoFocus
      accessibilityLabel="6-digit code"
      style={{ fontFamily: MONO, fontSize: 30, letterSpacing: 10, textAlign: 'center', color: c.tx, borderWidth: 1, borderColor: c.bd, borderRadius: 14, paddingVertical: 14, backgroundColor: c.s1 }}
    />
  );
}

const nice = (m?: string) => (m && /invalid|expired|code/i.test(m) ? 'That code is wrong or expired. Try the newest one.' : m || 'Something went wrong. Try again.');

async function verifiedTotp() {
  const { data } = await supabase.auth.mfa.listFactors();
  return data?.totp?.find((f) => f.status === 'verified') ?? null;
}

/** Full-screen code prompt at sign-in. On success Supabase emits MFA_CHALLENGE_VERIFIED and the store loads the app. */
export function TwoFactorPrompt() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const submit = useCallback(async (typed?: string) => {
    const code6 = typed ?? code;
    if (code6.length !== 6 || busy) return;
    setBusy(true);
    setMsg('');
    try {
      const f = await verifiedTotp();
      if (!f) return setMsg('No authenticator is set up on this account.');
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code: code6 });
      if (error) {
        haptic('error');
        setCode('');
        setMsg(nice(error.message));
      } else haptic('success');
    } catch (e) {
      // Offline or a network error: without this the Verify button stayed spinning forever.
      setMsg(nice(e instanceof Error ? e.message : undefined));
    } finally {
      setBusy(false);
    }
  }, [code, busy]);
  // Submit as soon as the sixth digit is typed (or pasted / autofilled).
  const onChange = (v: string) => {
    setCode(v);
    if (v.length === 6) submit(v);
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KAV style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24, gap: 18, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
        <Text style={[type.title2, weight(600), { color: c.tx }]}>Two-factor check</Text>
        <Text style={[type.body, { color: c.sub }]}>Open your authenticator app and type the 6-digit code for Shipyard.</Text>
        <CodeInput value={code} onChange={onChange} onDone={() => submit()} />
        {msg ? <Text style={[type.footnote, { color: c.danger }]}>{msg}</Text> : null}
        <Button title="Verify" onPress={() => submit()} loading={busy} disabled={code.length !== 6} />
        <Button title="Use a different account" variant="secondary" onPress={() => supabase.auth.signOut()} />
      </KAV>
    </SafeAreaView>
  );
}

type Step = { kind: 'loading' } | { kind: 'off' } | { kind: 'on'; factorId: string } | { kind: 'enroll'; factorId: string; qr: string; secret: string; uri: string };

/** Settings body: shows the current state and walks through turning 2FA on or off. */
export function TwoFactorSettings() {
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    const f = await verifiedTotp();
    setStep(f ? { kind: 'on', factorId: f.id } : { kind: 'off' });
  }, []);
  useEffect(() => {
    verifiedTotp()
      .then((f) => setStep(f ? { kind: 'on', factorId: f.id } : { kind: 'off' }))
      .catch(() => {
        setStep({ kind: 'off' });
        setMsg("Couldn't check your two-factor status. Check your connection and reopen this page.");
      });
  }, []);

  const start = async () => {
    setBusy(true);
    setMsg('');
    let data, error;
    try {
      // Drop half-finished set-ups first, or a second enroll fails on the duplicate name.
      const { data: all } = await supabase.auth.mfa.listFactors();
      for (const f of all?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      ({ data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${Date.now().toString(36)}` }));
    } catch (e) {
      error = e instanceof Error ? e : null;
    } finally {
      setBusy(false);
    }
    if (error || !data) return setMsg(nice(error?.message));
    const raw = data.totp.qr_code;
    const qr = raw.startsWith('data:') ? decodeURIComponent(raw.slice(raw.indexOf(',') + 1)) : raw;
    setCode('');
    setStep({ kind: 'enroll', factorId: data.id, qr, secret: data.totp.secret, uri: data.totp.uri });
  };

  const confirm = async () => {
    if (step.kind !== 'enroll' && step.kind !== 'on') return;
    if (code.length !== 6) return;
    setBusy(true);
    setMsg('');
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: step.factorId, code });
      if (error) {
        haptic('error');
        setCode('');
        return setMsg(nice(error.message));
      }
      if (step.kind === 'on') {
        // Turning off: the fresh code raised this session to aal2, which Supabase requires to remove a factor.
        const { error: e2 } = await supabase.auth.mfa.unenroll({ factorId: step.factorId });
        if (e2) return setMsg(nice(e2.message));
      }
      haptic('success');
      setCode('');
      await refresh();
    } catch (e) {
      setMsg(nice(e instanceof Error ? e.message : undefined));
    } finally {
      setBusy(false);
    }
  };

  if (step.kind === 'loading') return <ActivityIndicator color={c.sub} style={{ marginTop: 40 }} />;

  return (
    <View style={{ gap: 16 }}>
      {step.kind === 'off' ? (
        <>
          <Text style={[type.body, { color: c.sub }]}>
            Two-factor authentication is off. Turn it on and, after your password, Shipyard will also ask for a 6-digit code from an authenticator app (Google
            Authenticator, Microsoft Authenticator, 2FAS, Authy...). A stolen password alone won&apos;t get anyone in.
          </Text>
          <Button title="Turn on two-factor" onPress={start} loading={busy} />
        </>
      ) : step.kind === 'enroll' ? (
        <>
          <Text style={[type.callout, weight(500), { color: c.tx }]}>1. Add Shipyard to your authenticator app</Text>
          <View style={{ alignSelf: 'center', backgroundColor: '#FFFFFF', padding: 12, borderRadius: 16 }}>
            <SvgXml xml={step.qr} width={188} height={188} />
          </View>
          {Platform.OS !== 'web' ? <Button title="Open in authenticator app" variant="secondary" small onPress={() => Linking.openURL(step.uri).catch(() => setMsg('No authenticator app found. Scan the code or type the key below.'))} /> : null}
          <Text style={[type.footnote, { color: c.sub }]}>Or type this key into the app:</Text>
          <Text
            selectable
            onPress={async () => {
              await Clipboard.setStringAsync(step.secret);
              setCopied(true);
            }}
            style={{ fontFamily: MONO, fontSize: 15, color: c.tx, backgroundColor: c.s1, borderRadius: 10, padding: 12, textAlign: 'center', letterSpacing: 1 }}
            accessibilityHint="Copies the key"
          >
            {step.secret.replace(/(.{4})/g, '$1 ').trim()}
          </Text>
          {copied ? <Text style={[type.caption, { color: c.green, textAlign: 'center' }]}>Key copied</Text> : null}
          <Text style={[type.callout, weight(500), { color: c.tx }]}>2. Type the 6-digit code it shows</Text>
          <CodeInput value={code} onChange={setCode} onDone={confirm} />
          <Button title="Confirm and turn on" onPress={confirm} loading={busy} disabled={code.length !== 6} />
          <Button title="Cancel" variant="secondary" onPress={async () => { await supabase.auth.mfa.unenroll({ factorId: step.factorId }).catch(() => {}); refresh().catch(() => setStep({ kind: 'off' })); }} />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.green }} />
            <Text style={[type.body, weight(500), { color: c.tx }]}>Two-factor authentication is on</Text>
          </View>
          <Text style={[type.body, { color: c.sub }]}>Signing in on a new device asks for a code from your authenticator app. To turn it off, type a current code.</Text>
          <CodeInput value={code} onChange={setCode} onDone={confirm} />
          <Button title="Turn off two-factor" variant="secondary" onPress={confirm} loading={busy} disabled={code.length !== 6} />
        </>
      )}
      {msg ? <Text style={[type.footnote, { color: c.danger }]}>{msg}</Text> : null}
    </View>
  );
}
