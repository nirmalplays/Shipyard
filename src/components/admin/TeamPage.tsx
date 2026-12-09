// Team (owner only): create staff logins for employees (work email + password + role), change any staff password,
// change roles and take access away. Staff can't change or reset their own password; only the owner can, here.
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button } from '../ui';
import { c, sig, type, weight } from '../../theme/tokens';
import { Actions, ErrorLine, Field, Loading, Panel, Pill, Segments, rpc, useConfirm, when } from './kit';

export type StaffRole = 'owner' | 'admin' | 'moderator';
interface StaffRow {
  user_id: string;
  email: string;
  name: string;
  role: StaffRole;
  created_at: string;
  last_sign_in_at: string | null;
  is_me: boolean;
}

const ROLE_TEXT: Record<StaffRole, string> = {
  owner: 'Everything, plus this Team page.',
  admin: 'Everything except the Team page.',
  moderator: 'Reports, appeals, members and content only.',
};

export function TeamPage() {
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { ask, dialog } = useConfirm();

  const load = useCallback(() => {
    rpc<StaffRow[]>('staff_list')
      .then((r) => {
        setRows(r);
        setError(null);
      })
      .catch((e) => setError((e as Error).message));
  }, []);
  useEffect(load, [load]);

  return (
    <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 60, maxWidth: 900 }}>
      <AddStaff onAdded={load} />
      <Panel title={`Staff · ${rows?.length ?? 0}`}>
        <ErrorLine text={error} />
        {!rows ? <Loading /> : rows.map((s) => <StaffItem key={s.user_id} s={s} onChanged={load} ask={ask} />)}
      </Panel>
      {dialog}
    </ScrollView>
  );
}

function AddStaff({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'moderator' | 'admin'>('moderator');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ready = name.trim().length >= 2 && /^\S+@\S+\.\S+$/.test(email.trim()) && password.length >= 8;

  const add = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await rpc('staff_create', { p_email: email.trim(), p_password: password, p_name: name.trim(), p_role: role });
      setMsg({ ok: true, text: `${name.trim()} can now sign in at this website with ${email.trim().toLowerCase()} and the password you set.` });
      setName('');
      setEmail('');
      setPassword('');
      onAdded();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Add a staff member">
      <Text style={[type.footnote, { color: c.sub }]}>
        Give them their work email and a password. They sign in here with exactly those. They can&apos;t change or reset the password themselves: only you can, on this page.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Field value={name} onChangeText={setName} placeholder="Name" style={{ flexGrow: 1, flexBasis: 180 }} />
        <Field value={email} onChangeText={setEmail} placeholder="Work email" style={{ flexGrow: 1, flexBasis: 220 }} />
        <Field value={password} onChangeText={setPassword} placeholder="Password (8+ characters)" style={{ flexGrow: 1, flexBasis: 200 }} />
      </View>
      <Segments
        value={role}
        onChange={setRole}
        options={[
          { key: 'moderator', label: 'Moderator' },
          { key: 'admin', label: 'Admin' },
        ]}
      />
      <Text style={[type.caption, { color: c.sub }]}>{ROLE_TEXT[role]}</Text>
      {msg ? <Text style={[type.footnote, { color: msg.ok ? sig.openToWork : c.danger }]}>{msg.text}</Text> : null}
      <View style={{ alignItems: 'flex-start' }}>
        <Button title="Create login" small disabled={!ready} loading={busy} onPress={add} />
      </View>
    </Panel>
  );
}

function StaffItem({ s, onChanged, ask }: { s: StaffRow; onChanged: () => void; ask: ReturnType<typeof useConfirm>['ask'] }) {
  const [pw, setPw] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const savePw = async () => {
    if (!pw) return;
    setBusy(true);
    setMsg(null);
    try {
      await rpc('staff_set_password', { p_user: s.user_id, p_password: pw });
      setMsg({ ok: true, text: s.is_me ? 'Your password is changed.' : 'Password changed. They were signed out and must use the new one.' });
      setPw(null);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ borderTopWidth: 0.5, borderTopColor: c.bd, paddingTop: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text style={[type.callout, weight(600), { color: c.tx }]}>
            {s.name}
            {s.is_me ? ' (you)' : ''}
          </Text>
          <Text style={[type.footnote, { color: c.sub }]}>{s.email}</Text>
          <Text style={[type.caption, { color: c.faint }]}>{s.last_sign_in_at ? `Last signed in ${when(s.last_sign_in_at)}` : 'Has not signed in yet'}</Text>
        </View>
        <Pill label={s.role === 'owner' ? 'Owner' : s.role === 'admin' ? 'Admin' : 'Moderator'} tone={s.role === 'owner' ? 'violet' : s.role === 'admin' ? 'blue' : 'grey'} />
      </View>
      <Actions>
        <Button title={pw === null ? 'Change password' : 'Cancel'} small variant="secondary" onPress={() => { setPw(pw === null ? '' : null); setMsg(null); }} />
        {s.role !== 'owner' ? (
          <>
            <Button
              title={s.role === 'admin' ? 'Make moderator' : 'Make admin'}
              small
              variant="secondary"
              onPress={() =>
                ask({
                  title: s.role === 'admin' ? `Make ${s.name} a moderator?` : `Make ${s.name} an admin?`,
                  body: s.role === 'admin' ? ROLE_TEXT.moderator : ROLE_TEXT.admin,
                  confirm: 'Change role',
                  run: async () => {
                    await rpc('staff_set_role', { p_user: s.user_id, p_role: s.role === 'admin' ? 'moderator' : 'admin' });
                    onChanged();
                  },
                })
              }
            />
            <Button
              title="Remove access"
              small
              variant="danger"
              onPress={() =>
                ask({
                  title: `Remove ${s.name}?`,
                  body: `${s.email} is signed out now and can never sign in again. Their past actions stay in the audit log.`,
                  confirm: 'Remove access',
                  danger: true,
                  run: async () => {
                    await rpc('staff_remove', { p_user: s.user_id });
                    onChanged();
                  },
                })
              }
            />
          </>
        ) : null}
      </Actions>
      {pw !== null ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Field value={pw} onChangeText={setPw} placeholder="New password (8+ characters)" onSubmit={savePw} style={{ flexGrow: 1, flexBasis: 240 }} />
          <Button title="Save password" small disabled={pw.length < 8} loading={busy} onPress={savePw} />
        </View>
      ) : null}
      {msg ? <Text style={[type.footnote, { color: msg.ok ? sig.openToWork : c.danger }]}>{msg.text}</Text> : null}
    </View>
  );
}
