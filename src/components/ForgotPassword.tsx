// Forgot password: we email a reset link (and a 6-digit code once a custom mail template is set up).
// The link signs the member in and the app asks for a new password (NewPasswordSheet); the code works in place.
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';
import { Sheet } from './Sheet';
import { Button, Input, PressableScale } from './ui';

const friendly = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (/rate limit|too many|security purposes/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
  if (/expired|invalid|otp|token/i.test(m)) return 'That code is wrong or has expired. Check the latest email, or send a new code.';
  if (/same.*password|different from the old/i.test(m)) return 'Pick a password you have not used here before.';
  return m;
};

export function ForgotPassword({ initialEmail, onDone, onBack }: { initialEmail: string; onDone: () => void; onBack: () => void }) {
  const { auth } = useStore();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());

  const send = async () => {
    if (!emailOk) return setMsg({ kind: 'error', text: 'Enter the email you signed up with.' });
    setBusy(true);
    setMsg(null);
    try {
      await auth.sendPasswordReset(email);
      haptic('success');
      setStep('code');
      setMsg({ kind: 'info', text: `If ${email.trim()} has an account, a reset email is on its way. Check spam too.` });
    } catch (e) {
      haptic('warning');
      setMsg({ kind: 'error', text: friendly(e) });
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!/^\d{6,10}$/.test(code.trim())) return setMsg({ kind: 'error', text: 'Enter the code from the email.' });
    if (pw.length < 6) return setMsg({ kind: 'error', text: 'Password needs at least 6 characters.' });
    if (pw !== pw2) return setMsg({ kind: 'error', text: 'The two passwords do not match.' });
    setBusy(true);
    setMsg(null);
    try {
      await auth.resetPassword(email, code, pw);
      haptic('success');
      onDone();
    } catch (e) {
      haptic('warning');
      setMsg({ kind: 'error', text: friendly(e) });
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <Text style={[type.title, { color: c.tx }]}>{step === 'email' ? 'Reset your password' : 'Check your email'}</Text>
      <Text style={[type.callout, { color: c.sub }]}>
        {step === 'email' ? 'We will email you a reset link.' : 'Open the reset link on this device. It brings you back here to choose a new password. Got a 6-digit code instead? Enter it below.'}
      </Text>
      {step === 'email' ? (
        <Input label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" onSubmitEditing={send} />
      ) : (
        <>
          <Input label="Code" value={code} onChangeText={(t: string) => setCode(t.replace(/\D/g, '').slice(0, 10))} placeholder="123456" keyboardType="number-pad" autoComplete="one-time-code" />
          <Input label="New password" value={pw} onChangeText={setPw} placeholder="At least 6 characters" secureTextEntry autoComplete="new-password" />
          <Input label="Confirm new password" value={pw2} onChangeText={setPw2} placeholder="Same again" secureTextEntry autoComplete="new-password" onSubmitEditing={reset} />
        </>
      )}
      {msg ? <Text style={[type.footnote, { color: msg.kind === 'error' ? c.danger : sig.openToWork }]}>{msg.text}</Text> : null}
      <PressableScale
        onPress={step === 'email' ? send : reset}
        disabled={busy}
        accessibilityRole="button"
        style={{ height: 54, borderRadius: 27, backgroundColor: c.tx, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.5 : 1, marginTop: 6 }}
      >
        <Text style={[{ fontSize: 16, color: c.bg }, weight(500)]}>{busy ? 'One moment...' : step === 'email' ? 'Send reset email' : 'Save new password'}</Text>
      </PressableScale>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Pressable onPress={onBack} accessibilityRole="button" hitSlop={8}>
          <Text style={[type.footnote, { color: c.sub, textDecorationLine: 'underline' }]}>Back to sign in</Text>
        </Pressable>
        {step === 'code' ? (
          <Pressable onPress={send} disabled={busy} accessibilityRole="button" hitSlop={8}>
            <Text style={[type.footnote, { color: c.sub, textDecorationLine: 'underline' }]}>Send again</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** After opening a reset link the member is signed in: ask for the new password right away. */
export function NewPasswordSheet() {
  const { auth, recovery, endRecovery, mode } = useStore();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const save = async () => {
    if (a.length < 6) return setMsg('Password needs at least 6 characters.');
    if (a !== b) return setMsg('The two passwords do not match.');
    setBusy(true);
    try {
      await auth.changePassword(a);
      haptic('success');
      setA('');
      setB('');
      setMsg('');
      endRecovery();
    } catch (e) {
      setMsg(friendly(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={recovery && mode === 'cloud'} onClose={endRecovery} title="Choose a new password">
      <View style={{ gap: 12 }}>
        <Text style={[type.callout, { color: c.sub }]}>You opened a reset link, so you are signed in. Set a new password to finish.</Text>
        <Input label="New password" value={a} onChangeText={setA} placeholder="At least 6 characters" secureTextEntry autoComplete="new-password" />
        <Input label="Confirm new password" value={b} onChangeText={setB} placeholder="Same again" secureTextEntry autoComplete="new-password" onSubmitEditing={save} />
        {msg ? <Text style={[type.footnote, { color: c.danger }]}>{msg}</Text> : null}
        <Button title="Save new password" loading={busy} onPress={save} />
      </View>
    </Sheet>
  );
}
