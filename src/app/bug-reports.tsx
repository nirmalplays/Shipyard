// Admin inbox for in-app bug reports: read the report and screenshots, then mark it fixed or closed
// (the reporter gets a notification either way). Admins only; RLS also blocks everyone else.
import { Image } from 'expo-image';
import { Bug, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Empty, Header, MonoLabel, Row, Screen } from '../components/ui';
import { allBugReports, setBugStatus, shotUrls, type BugReport } from '../data/bugReports';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, radius, type } from '../theme/tokens';

type Tab = BugReport['status'];

export default function BugReports() {
  const me = useMe();
  const { mode } = useStore();
  const [tab, setTab] = useState<Tab>('open');
  const [list, setList] = useState<BugReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [zoom, setZoom] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'cloud' || !me.isAdmin) return;
    let alive = true;
    allBugReports(tab)
      .then((d) => alive && (setList(d), setError(null)))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [tab, tick, mode, me.isAdmin]);

  if (mode !== 'cloud' || !me.isAdmin) {
    return (
      <Screen>
        <Header title="Bug reports" back />
        <Empty icon={Bug} title="Admins only" body="This inbox is for the Shipyard team." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="Bug reports" subtitle="From members, newest first" back />
      <Row gap={8}>
        {(['open', 'fixed', 'closed'] as Tab[]).map((t) => (
          <Button key={t} small title={t[0].toUpperCase() + t.slice(1)} variant={tab === t ? 'primary' : 'secondary'} onPress={() => { if (t !== tab) { setList(null); setTab(t); } }} />
        ))}
      </Row>
      {error ? <Text style={[type.footnote, { color: c.danger }]}>{error}</Text> : null}
      {!list && !error ? <ActivityIndicator color={c.ac} /> : null}
      {list && list.length === 0 ? <Empty icon={Bug} title="Nothing here" body={`No ${tab} bug reports.`} /> : null}
      {list?.map((r) => <Card key={r.id} r={r} onZoom={setZoom} onDone={() => { setList(null); setTick((n) => n + 1); }} />)}

      <Modal visible={!!zoom} transparent animationType="fade" onRequestClose={() => setZoom(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setZoom(null)} style={{ alignSelf: 'flex-end', padding: 16 }}>
            <X size={26} color="#fff" />
          </Pressable>
          {zoom ? <Image source={{ uri: zoom }} style={{ flex: 1 }} contentFit="contain" /> : null}
        </SafeAreaView>
      </Modal>
    </Screen>
  );
}

function Card({ r, onZoom, onDone }: { r: BugReport; onZoom: (u: string) => void; onDone: () => void }) {
  const { showToast } = useStore();
  const [urls, setUrls] = useState<string[]>([]);
  const [note, setNote] = useState(r.admin_note ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    shotUrls(r.screenshots).then(setUrls);
  }, [r.screenshots]);

  const act = async (status: Tab) => {
    setBusy(true);
    try {
      await setBugStatus(r.id, status, note);
      haptic('success');
      showToast(status === 'open' ? 'Reopened.' : status === 'fixed' ? 'Marked fixed. The reporter was notified.' : 'Closed. The reporter was notified.');
      onDone();
    } catch (e) {
      showToast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ backgroundColor: c.s1, borderRadius: radius.card, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={[type.bodyMedium, { color: c.tx }]}>
          {r.reporter?.name ?? 'Member'} <Text style={{ color: c.sub }}>@{r.reporter?.username ?? '?'}</Text>
        </Text>
        <Text style={[type.caption, { color: c.sub }]}>{new Date(r.created_at).toLocaleString()}</Text>
      </Row>
      <Text style={[type.callout, { color: c.tx }]}>{r.body}</Text>
      {r.steps ? (
        <View style={{ backgroundColor: c.s2, borderRadius: 12, padding: 10, gap: 4 }}>
          <MonoLabel>Steps</MonoLabel>
          <Text style={[type.footnote, { color: c.tx }]}>{r.steps}</Text>
        </View>
      ) : null}
      {urls.length ? (
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {urls.map((u, i) => (
            <Pressable key={u} accessibilityRole="imagebutton" accessibilityLabel={`Open screenshot ${i + 1}`} onPress={() => onZoom(u)}>
              <Image source={{ uri: u }} style={{ width: 84, height: 150, borderRadius: 10, backgroundColor: c.s2 }} contentFit="cover" />
            </Pressable>
          ))}
        </Row>
      ) : null}
      <Text style={[type.caption, { color: c.faint }]}>
        {r.device ?? 'Unknown device'} · app {r.app_version ?? '?'}
      </Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Note to the reporter (optional)"
        placeholderTextColor={c.faint}
        maxLength={1000}
        style={[type.footnote, { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, padding: 10 }]}
      />
      <Row gap={8}>
        {r.status !== 'fixed' ? <Button small title="Mark fixed" variant="lime" loading={busy} onPress={() => act('fixed')} /> : null}
        {r.status !== 'closed' ? <Button small title="Close" variant="secondary" disabled={busy} onPress={() => act('closed')} /> : null}
        {r.status !== 'open' ? <Button small title="Reopen" variant="secondary" disabled={busy} onPress={() => act('open')} /> : null}
      </Row>
    </View>
  );
}
