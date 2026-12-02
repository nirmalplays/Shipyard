// Appeals (docs/ui-motion-spec.md "users see why they were actioned and can appeal once").
// Lists the member's own moderation actions with reasons, strike level and appeal status; one appeal per action.
import { Gavel, ShieldCheck } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { Button, Empty, Header, MonoLabel, Row, Screen, Tag } from '../components/ui';
import { actionLabel, ago, fileAppeal, myModeration, sanctionLabel, type MyAction, type MyModeration } from '../data/moderation';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, radius, sig, type, weight } from '../theme/tokens';

export default function Appeals() {
  const { mode } = useStore();
  const [data, setData] = useState<MyModeration | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (mode !== 'cloud') return;
    let alive = true;
    myModeration()
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
        setNow(Date.now());
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [mode, tick]);

  if (mode !== 'cloud') {
    return (
      <Screen>
        <Header title="Appeals" back />
        <Empty icon={Gavel} title="Needs an account" body="Moderation history and appeals are available when you're signed in." />
      </Screen>
    );
  }

  const p = data?.profile;
  const status = !p
    ? null
    : p.banned
      ? 'Your account is banned.'
      : p.suspended_until && new Date(p.suspended_until).getTime() > now
        ? `Suspended until ${new Date(p.suspended_until).toLocaleString()}.`
        : p.muted_until && new Date(p.muted_until).getTime() > now
          ? `Muted until ${new Date(p.muted_until).toLocaleString()}.`
          : 'Your account is in good standing.';

  return (
    <Screen>
      <Header title="Appeals" subtitle="Your moderation history" back />
      {p ? (
        <View style={{ backgroundColor: sig.violet, borderRadius: radius.hero, padding: 20, gap: 6 }}>
          <MonoLabel color={sig.onVioletSub}>Active strikes</MonoLabel>
          <Text style={{ color: sig.onViolet, fontSize: 40, lineHeight: 44, letterSpacing: -1.4, ...weight(300) }}>{p.active_strikes} of 4</Text>
          <Text style={[type.callout, { color: sig.onViolet }]}>{status}</Text>
          <Text style={[type.footnote, { color: sig.onVioletSub }]}>
            Strikes: 1 warning, 2 = 24 h mute, 3 = 7-day suspension, 4 = ban. They expire after 180 days. You can appeal each action once, within 30 days.
          </Text>
        </View>
      ) : null}
      {error ? <Text style={[type.footnote, { color: c.danger }]}>{error}</Text> : null}
      {!data && !error ? <ActivityIndicator color={c.ac} /> : null}
      {data && data.actions.length === 0 ? (
        <Empty icon={ShieldCheck} title="Nothing here" body="No moderator has acted on your account or content. Keep it kind." />
      ) : null}
      {data?.actions.map((a) => <ActionCard key={a.id} a={a} now={now} onFiled={() => setTick((n) => n + 1)} />)}
    </Screen>
  );
}

function ActionCard({ a, now, onFiled }: { a: MyAction; now: number; onFiled: () => void }) {
  const { showToast } = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sanction = sanctionLabel(a.sanction, a.sanction_until, a.strike_level);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await fileAppeal(a.id, text.trim());
      haptic('success');
      showToast('Appeal sent. An admin will review it and you will get a notification.');
      setOpen(false);
      onFiled();
    } catch (e) {
      haptic('warning');
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ backgroundColor: c.s1, borderRadius: radius.card, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={[type.bodyMedium, { color: c.tx }]}>
          {actionLabel(a.action)} <Text style={{ color: c.sub, ...weight(400) }}>· {a.where}</Text>
        </Text>
        <Text style={[type.caption, { color: c.sub }]}>{ago(a.created_at, now)}</Text>
      </Row>
      <Text style={[type.callout, { color: c.tx }]}>Reason: {a.reason || 'Community guidelines'}</Text>
      {sanction ? <Text style={[type.footnote, { color: c.sub }]}>{sanction}</Text> : null}
      {a.content ? (
        <View style={{ backgroundColor: c.s2, borderRadius: 12, padding: 10 }}>
          <MonoLabel>What was removed</MonoLabel>
          <Text style={[type.footnote, { color: c.tx, marginTop: 4 }]}>{a.content}</Text>
        </View>
      ) : null}
      {a.reversed_at ? (
        <Tag label={`Reversed${a.reverse_note ? `: ${a.reverse_note}` : ''}`} tone="green" />
      ) : null}
      {a.appeal ? (
        <View style={{ gap: 4 }}>
          <Row gap={6}>
            <MonoLabel>Your appeal</MonoLabel>
            <Tag
              label={a.appeal.status === 'open' ? 'In review' : a.appeal.status === 'overturned' ? 'Approved' : 'Rejected'}
              tone={a.appeal.status === 'open' ? 'blue' : a.appeal.status === 'overturned' ? 'green' : 'grey'}
            />
          </Row>
          <Text style={[type.footnote, { color: c.sub }]}>{a.appeal.text}</Text>
          {a.appeal.note ? <Text style={[type.footnote, { color: c.tx }]}>Moderator note: {a.appeal.note}</Text> : null}
        </View>
      ) : a.can_appeal ? (
        open ? (
          <View style={{ gap: 8 }}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Explain why this was a mistake (10-1,000 characters). You can appeal once."
              placeholderTextColor={c.faint}
              multiline
              maxLength={1000}
              style={[type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, padding: 12, minHeight: 90, textAlignVertical: 'top' }]}
            />
            {error ? <Text style={[type.footnote, { color: c.danger }]}>{error}</Text> : null}
            <Row gap={8}>
              <Button title="Cancel" variant="secondary" small onPress={() => setOpen(false)} />
              <Button title="Send appeal" small loading={busy} disabled={text.trim().length < 10} onPress={submit} />
            </Row>
          </View>
        ) : (
          <Button title="Appeal" variant="secondary" small icon={Gavel} onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start' }} />
        )
      ) : !a.reversed_at ? (
        <Text style={[type.caption, { color: c.faint }]}>The 30-day appeal window has closed.</Text>
      ) : null}
    </View>
  );
}
