// Report a bug: what happened, optional steps, up to 3 screenshots and one screen recording. Device and app version are attached
// automatically. Below the form the member sees their own earlier reports and whether they were fixed.
import { Image } from 'expo-image';
import { Bug, CheckCircle2, ImagePlus, Video, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Button, Empty, Header, MonoLabel, Row, Screen, Tag } from '../components/ui';
import { appVersion, deviceInfo, MAX_SHOTS, MAX_VIDEO_MB, MAX_VIDEO_SEC, myBugReports, pickRecording, sendBugReport, type BugReport } from '../data/bugReports';
import { pickMedia, type Picked } from '../data/social';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, radius, type } from '../theme/tokens';

const STATUS: Record<BugReport['status'], { label: string; tone: 'blue' | 'green' | 'grey' }> = {
  open: { label: 'Open', tone: 'blue' },
  fixed: { label: 'Fixed', tone: 'green' },
  closed: { label: 'Closed', tone: 'grey' },
};

export default function ReportBug() {
  const { mode, showToast } = useStore();
  const me = useMe();
  const [body, setBody] = useState('');
  const [steps, setSteps] = useState('');
  const [shots, setShots] = useState<Picked[]>([]);
  const [video, setVideo] = useState<Picked | null>(null);
  const [step, setStep] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [mine, setMine] = useState<BugReport[] | null>(null);

  const load = useCallback(() => {
    myBugReports().then(setMine).catch(() => setMine([]));
  }, []);
  useEffect(() => {
    if (mode === 'cloud') load();
  }, [mode, load]);

  if (mode !== 'cloud') {
    return (
      <Screen>
        <Header title="Report a bug" back />
        <Empty icon={Bug} title="Needs an account" body="Sign in to send a bug report, or email shipyardcustomersupport@gmail.com." />
      </Screen>
    );
  }

  const addShots = async () => {
    setError(null);
    try {
      const left = MAX_SHOTS - shots.length;
      if (left <= 0) return;
      const picked = await pickMedia({ video: false, multiple: left > 1 });
      if (picked.length) {
        haptic('tick');
        setShots((s) => [...s, ...picked].slice(0, MAX_SHOTS));
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const addVideo = async () => {
    setError(null);
    try {
      const v = await pickRecording();
      if (v) {
        haptic('tick');
        setVideo(v);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await sendBugReport(me.id, body, steps, shots, video, setStep);
      haptic('success');
      showToast('Bug report sent. Thank you!');
      setBody('');
      setSteps('');
      setShots([]);
      setVideo(null);
      setSent(true);
      load();
    } catch (e) {
      haptic('warning');
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setStep('');
    }
  };

  const ok = body.trim().length >= 10;
  const field = [type.body, { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, padding: 12, textAlignVertical: 'top' as const }];

  return (
    <Screen>
      <Header title="Report a bug" subtitle="Tell us what broke" back />

      {sent ? (
        <View style={{ backgroundColor: c.s1, borderRadius: radius.card, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 8 }}>
          <Row gap={8}>
            <CheckCircle2 size={20} color={c.green} />
            <Text style={[type.bodyMedium, { color: c.tx }]}>Got it, thanks!</Text>
          </Row>
          <Text style={[type.callout, { color: c.sub }]}>
            The team reads every report. You will get a notification when it is fixed.
          </Text>
          <Button title="Report another bug" variant="secondary" small onPress={() => setSent(false)} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <View style={{ gap: 6 }}>
            <MonoLabel>What happened?</MonoLabel>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="e.g. The app closes when I open a Pod call from a notification."
              placeholderTextColor={c.faint}
              multiline
              maxLength={4000}
              style={[...field, { minHeight: 110 }]}
            />
          </View>
          <View style={{ gap: 6 }}>
            <MonoLabel>Steps to make it happen (optional)</MonoLabel>
            <TextInput
              value={steps}
              onChangeText={setSteps}
              placeholder={'1. Open Pods\n2. Tap Join call\n3. …'}
              placeholderTextColor={c.faint}
              multiline
              maxLength={2000}
              style={[...field, { minHeight: 80 }]}
            />
          </View>

          <View style={{ gap: 8 }}>
            <MonoLabel>
              Screenshots ({shots.length}/{MAX_SHOTS})
            </MonoLabel>
            <Row gap={10} style={{ flexWrap: 'wrap' }}>
              {shots.map((s, i) => (
                <View key={s.uri} style={{ width: 92, height: 160, borderRadius: 12, overflow: 'hidden', backgroundColor: c.s2 }}>
                  <Image source={{ uri: s.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove screenshot ${i + 1}`}
                    onPress={() => setShots((all) => all.filter((x) => x.uri !== s.uri))}
                    hitSlop={8}
                    style={{ position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <X size={15} color="#fff" />
                  </Pressable>
                </View>
              ))}
              {shots.length < MAX_SHOTS ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add a screenshot"
                  onPress={addShots}
                  style={{ width: 92, height: 160, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.bd, alignItems: 'center', justifyContent: 'center', gap: 6 }}
                >
                  <ImagePlus size={22} color={c.sub} />
                  <Text style={[type.caption, { color: c.sub, textAlign: 'center' }]}>Add</Text>
                </Pressable>
              ) : null}
            </Row>
            {Platform.OS === 'android' ? (
              <Text style={[type.caption, { color: c.faint }]}>Tip: press Power and Volume down together to take a screenshot, then add it here.</Text>
            ) : null}
          </View>

          <View style={{ gap: 8 }}>
            <MonoLabel>Screen recording (optional)</MonoLabel>
            {video ? (
              <Row gap={10} style={{ backgroundColor: c.s2, borderRadius: 12, padding: 10, justifyContent: 'space-between' }}>
                <Row gap={10} style={{ flex: 1 }}>
                  <Video size={20} color={c.tx} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.callout, { color: c.tx }]}>Recording added</Text>
                    <Text style={[type.caption, { color: c.sub }]}>
                      {video.durationMs ? `${Math.round(video.durationMs / 1000)} s` : 'Video'}
                      {video.size ? ` · ${(video.size / 1024 / 1024).toFixed(1)} MB` : ''}
                    </Text>
                  </View>
                </Row>
                <Pressable accessibilityRole="button" accessibilityLabel="Remove recording" onPress={() => setVideo(null)} hitSlop={8}>
                  <X size={18} color={c.sub} />
                </Pressable>
              </Row>
            ) : (
              <Button title="Add a screen recording" variant="secondary" small icon={Video} onPress={addVideo} style={{ alignSelf: 'flex-start' }} />
            )}
            <Text style={[type.caption, { color: c.faint }]}>
              {Platform.OS === 'android' ? 'Record with Screen record in your quick settings (swipe down from the top), then add it here. ' : ''}
              Up to {MAX_VIDEO_SEC / 60} minutes and {MAX_VIDEO_MB} MB.
            </Text>
          </View>

          <Text style={[type.caption, { color: c.faint }]}>
            Sent with your report: {deviceInfo()} · app {appVersion()}. Avoid screenshots that show passwords or codes.
          </Text>
          {error ? <Text style={[type.footnote, { color: c.danger }]}>{error}</Text> : null}
          <Button title={busy ? step || 'Sending…' : 'Send bug report'} icon={Bug} loading={busy} disabled={!ok || busy} onPress={submit} />
          {!ok && body.length > 0 ? <Text style={[type.caption, { color: c.faint }]}>A few more words, please (at least 10 characters).</Text> : null}
        </View>
      )}

      <View style={{ gap: 10, marginTop: 10 }}>
        <MonoLabel>Your reports</MonoLabel>
        {mine === null ? <ActivityIndicator color={c.ac} /> : null}
        {mine && mine.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>You have not reported any bugs yet.</Text> : null}
        {mine?.map((r) => (
          <View key={r.id} style={{ backgroundColor: c.s1, borderRadius: radius.card, borderWidth: 0.5, borderColor: c.bd, padding: 14, gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Tag label={STATUS[r.status].label} tone={STATUS[r.status].tone} />
              <Text style={[type.caption, { color: c.sub }]}>{new Date(r.created_at).toLocaleDateString()}</Text>
            </Row>
            <Text style={[type.callout, { color: c.tx }]} numberOfLines={3}>
              {r.body}
            </Text>
            {r.screenshots.length || r.video ? (
              <Text style={[type.caption, { color: c.sub }]}>
                {[r.screenshots.length ? `${r.screenshots.length} screenshot${r.screenshots.length > 1 ? 's' : ''}` : '', r.video ? '1 recording' : ''].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
            {r.admin_note ? <Text style={[type.footnote, { color: c.tx }]}>Team note: {r.admin_note}</Text> : null}
          </View>
        ))}
      </View>
    </Screen>
  );
}
