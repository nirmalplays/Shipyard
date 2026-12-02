// Platform controls (switches enforced by the database, see 0025) and member notifications.
import React, { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { STACKS, CITIES } from '../../data/seed';
import type { Picked } from '../../data/social';
import { useMe, useStore } from '../../data/store';
import { supabase } from '../../lib/supabase';
import { c, type, weight } from '../../theme/tokens';
import { Button, Chip } from '../ui';
import { MediaPicker, uploadAdminMedia } from './MediaPicker';
import { ErrorLine, Field, Loading, Panel, rpc, Segments, useConfirm, when } from './kit';

type Settings = Record<string, { value: unknown; updated_at: string; updated_by: string | null }>;

const SWITCHES: { key: string; label: string; on: string; off: string; invert?: boolean }[] = [
  { key: 'signups_open', label: 'New sign-ups', on: 'Anyone can create an account.', off: 'Nobody new can finish sign-up. Existing members are unaffected.' },
  {
    key: 'posting_paused',
    label: 'Read-only mode',
    invert: true,
    on: 'Members can post, comment, message, call and upload stories.',
    off: 'Members can read but not post, comment, message, call or upload. Use during incidents or maintenance. Admins can still post.',
  },
  { key: 'stories_enabled', label: 'Stories', on: 'Members can post stories.', off: 'New stories are blocked. Existing ones expire normally.' },
  { key: 'calls_enabled', label: 'Voice and video calls', on: 'Members can call each other.', off: 'New calls are blocked.' },
  { key: 'ads_enabled', label: 'Sponsored ads in the feed', on: 'Active campaigns show in Home.', off: 'No ads show anywhere, whatever the campaign status.' },
];

export function ControlsPage() {
  const { showToast } = useStore();
  const [s, setS] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [banner, setBanner] = useState('');
  const [tone, setTone] = useState<'info' | 'warning'>('info');
  const { ask, dialog } = useConfirm();

  useEffect(() => {
    let alive = true;
    supabase
      .from('app_settings')
      .select('key, value, updated_at, updated_by')
      .then(({ data, error: e }) => {
        if (!alive) return;
        if (e) return setError(e.message);
        const map: Settings = {};
        for (const r of (data as { key: string; value: unknown; updated_at: string; updated_by: string | null }[]) ?? []) map[r.key] = { value: r.value, updated_at: r.updated_at, updated_by: r.updated_by };
        setS(map);
        const b = (map.banner?.value ?? {}) as { text?: string; tone?: 'info' | 'warning' };
        setBanner(b.text ?? '');
        setTone(b.tone ?? 'info');
      });
    return () => {
      alive = false;
    };
  }, [tick]);

  if (!s) return error ? <ErrorLine text={error} /> : <Loading />;

  const set = async (key: string, value: unknown, done: string) => {
    try {
      await rpc('admin_set_setting', { p_key: key, p_value: value });
      showToast(done);
      setTick((n) => n + 1);
    } catch (e) {
      showToast((e as Error).message);
    }
  };
  const flip = (sw: (typeof SWITCHES)[number], next: boolean) => {
    const enabling = sw.invert ? !next : next; // "healthy" direction
    if (enabling) return set(sw.key, next, `${sw.label}: ${sw.invert ? 'off' : 'on'}.`);
    ask({
      title: `${sw.invert ? 'Turn on' : 'Turn off'} ${sw.label.toLowerCase()}?`,
      body: sw.off + ' This takes effect for every member immediately.',
      confirm: sw.invert ? 'Turn on' : 'Turn off',
      danger: true,
      run: async () => set(sw.key, next, `${sw.label}: ${sw.invert ? 'on' : 'off'}.`),
    });
  };

  const live = (s.banner?.value as { text?: string } | undefined)?.text;
  return (
    <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 40, maxWidth: 860 }} keyboardShouldPersistTaps="handled">
      {dialog}
      <Panel title="Switches">
        <Text style={[type.footnote, { color: c.sub }]}>Enforced by the database, so they apply to the Android app, the website and any old app version at once. Every change is in the audit log.</Text>
        {SWITCHES.map((sw) => {
          const v = s[sw.key]?.value === true;
          const healthy = sw.invert ? !v : v;
          return (
            <View key={sw.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, borderTopWidth: 0.5, borderTopColor: c.bd }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.callout, weight(600), { color: c.tx }]}>
                  {sw.label}{' '}
                  <Text style={[type.caption, weight(600), { color: healthy ? '#16A34A' : c.danger }]}>{sw.invert ? (v ? 'ON' : 'OFF') : v ? 'ON' : 'OFF'}</Text>
                </Text>
                <Text style={[type.caption, { color: c.sub }]}>
                  {healthy ? sw.on : sw.off}
                  {s[sw.key]?.updated_by ? ` · changed ${when(s[sw.key].updated_at)}` : ''}
                </Text>
              </View>
              <Switch value={v} onValueChange={(n) => flip(sw, n)} />
            </View>
          );
        })}
      </Panel>

      <Panel title="Banner in the app">
        <Text style={[type.footnote, { color: c.sub }]}>A strip at the top of the app for every member: maintenance windows, outages, big launches. Leave empty to hide it.</Text>
        <Field value={banner} onChangeText={setBanner} placeholder="e.g. Scheduled maintenance tonight 11 pm – 11:30 pm IST" />
        <Segments<'info' | 'warning'>
          value={tone}
          onChange={setTone}
          options={[
            { key: 'info', label: 'Info (violet)' },
            { key: 'warning', label: 'Warning (amber)' },
          ]}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title={banner.trim() ? 'Show banner' : 'Hide banner'} small disabled={!banner.trim() && !live} onPress={() => set('banner', { text: banner.trim(), tone }, banner.trim() ? 'Banner is live.' : 'Banner hidden.')} />
          {live ? (
            <Button
              title="Clear"
              small
              variant="secondary"
              onPress={() => {
                setBanner('');
                set('banner', { text: '', tone }, 'Banner hidden.');
              }}
            />
          ) : null}
        </View>
        <Text style={[type.caption, { color: c.sub }]}>{live ? `Live now: "${live}"` : 'No banner showing.'}</Text>
      </Panel>
    </ScrollView>
  );
}

type Audience = 'everyone' | 'stack' | 'city' | 'user' | 'admins';

export function NotifyPage() {
  const { showToast } = useStore();
  const [aud, setAud] = useState<Audience>('everyone');
  const [value, setValue] = useState('');
  const [text, setText] = useState('');
  const [href, setHref] = useState('');
  const [files, setFiles] = useState<Picked[]>([]);
  const me = useMe();
  const [error, setError] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();
  const ready = text.trim().length >= 5 && (aud === 'everyone' || aud === 'admins' || value.trim().length > 0);
  const who = aud === 'everyone' ? 'every member' : aud === 'admins' ? 'all admins' : aud === 'user' ? `@${value.replace(/^@/, '')}` : aud === 'stack' ? `${value} developers` : `members in ${value}`;
  const send = () =>
    ask({
      title: `Send to ${who}?`,
      body: `"${text.trim()}"${files.length ? ` with ${files.length === 1 && files[0].kind === 'video' ? 'a video' : `${files.length} photo${files.length === 1 ? '' : 's'}`}` : ''}`,
      confirm: 'Send',
      run: async () => {
        setError(null);
        try {
          const media = await uploadAdminMedia(me.id, files);
          const n = await rpc<number>('admin_notify', { p_audience: aud, p_value: value.trim() || null, p_text: text.trim(), p_href: href.trim() || null, p_media: media });
          showToast(`Sent to ${n.toLocaleString()} member${n === 1 ? '' : 's'}.`);
          setText('');
          setFiles([]);
        } catch (e) {
          setError((e as Error).message);
          throw e;
        }
      },
    });
  return (
    <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 40, maxWidth: 860 }} keyboardShouldPersistTaps="handled">
      {dialog}
      <Panel title="Send a notification">
        <Text style={[type.footnote, { color: c.sub }]}>
          Lands in members&apos; Notifications (no feed post). For something everyone should see on Home, use Announcements instead.
        </Text>
        <Segments<Audience>
          value={aud}
          onChange={(a) => {
            setAud(a);
            setValue('');
          }}
          options={[
            { key: 'everyone', label: 'Everyone' },
            { key: 'stack', label: 'By stack' },
            { key: 'city', label: 'By city' },
            { key: 'user', label: 'One member' },
            { key: 'admins', label: 'Admins only' },
          ]}
        />
        {aud === 'stack' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {STACKS.map((x) => (
              <Chip key={x} label={x} selected={value === x} onPress={() => setValue(x)} />
            ))}
          </View>
        ) : null}
        {aud === 'city' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {CITIES.map((x) => (
              <Chip key={x} label={x} selected={value === x} onPress={() => setValue(x)} />
            ))}
          </View>
        ) : null}
        {aud === 'user' ? <Field value={value} onChangeText={setValue} placeholder="@username" /> : null}
        <Field value={text} onChangeText={setText} placeholder="Message (max 300 characters)" multiline />
        <Field value={href} onChangeText={setHref} placeholder="Opens when tapped (optional): /learn, /opportunities, or https://…" />
        <MediaPicker files={files} onChange={setFiles} onError={setError} />
        <ErrorLine text={error} />
        <Button title={`Send to ${who}`} disabled={!ready} onPress={send} style={{ alignSelf: 'flex-start' }} />
      </Panel>
    </ScrollView>
  );
}
