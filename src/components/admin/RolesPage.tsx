// Roles & ambassadors: review campus ambassador applications, grant or remove any role (the highest one becomes the
// member's verified mark), and see who holds what. Members with 50 sign-ups from their link become ambassadors on their own.
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { AmbassadorAdmin, loadAmbassadorAdmin, reviewAmbassador } from '../../data/rewards';
import { useStore } from '../../data/store';
import { c, type, weight } from '../../theme/tokens';
import { Button } from '../ui';
import { VerifiedMark } from '../VerifiedMark';
import { Cell, ErrorLine, Field, Loading, MemberLink, Panel, Pill, rpc, Segments, Table, useConfirm, when } from './kit';

export const ROLES = ['ambassador', 'verified', 'team', 'mentor', 'moderator', 'creator', 'partner'] as const;
export type Role = (typeof ROLES)[number];
const ROLE_INFO: Record<Role, { label: string; hint: string; needsLabel?: string }> = {
  ambassador: { label: 'Campus Ambassador', hint: 'Verified mark with their college, 50 invite codes a season, ambassador badge and tiers.', needsLabel: 'College name (required)' },
  verified: { label: 'Verified', hint: 'A verified mark. Use for notable builders, founders, recruiters.', needsLabel: 'Text on the mark, e.g. Founder, Acme (optional)' },
  team: { label: 'Shipyard team', hint: 'Staff mark. Does not give admin powers.' },
  mentor: { label: 'Mentor', hint: 'Mentor mark on their name.', needsLabel: 'Topic, e.g. React (optional)' },
  moderator: { label: 'Moderator', hint: 'Mark plus Pool moderator powers.' },
  creator: { label: 'Creator', hint: 'For people who make content about building.', needsLabel: 'Platform, e.g. YouTube (optional)' },
  partner: { label: 'Partner', hint: 'Companies and communities you work with.', needsLabel: 'Organisation name (optional)' },
};

interface Holder {
  user_id: string;
  name: string;
  username: string;
  role: Role;
  label: string | null;
  granted_at: string;
  granted_by: string | null;
  college: string | null;
  referrals: number;
}
interface Found {
  id: string;
  name: string;
  username: string;
  email?: string;
}

export function RolesPage() {
  const { showToast } = useStore();
  const [amb, setAmb] = useState<AmbassadorAdmin | null>(null);
  const [holders, setHolders] = useState<Holder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  const [pick, setPick] = useState<Found | null>(null);
  const [role, setRole] = useState<Role>('ambassador');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | Role>('all');
  const { ask, dialog } = useConfirm();

  const load = useCallback(
    () =>
      Promise.all([loadAmbassadorAdmin(), rpc<Holder[]>('admin_roles')])
        .then(([a, h]) => {
          setAmb(a);
          setHolders(h);
          setError(null);
        })
        .catch((e) => setError(e instanceof Error ? e.message : String(e))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let alive = true;
    const t = setTimeout(() => {
      rpc<Found[]>('admin_find_users', { p_q: term })
        .then((r) => alive && setFound(r.slice(0, 8)))
        .catch(() => {});
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  const grant = async () => {
    if (!pick) return;
    setBusy('grant');
    try {
      await rpc('admin_set_role', { p_user: pick.id, p_role: role, p_on: true, p_label: label.trim() || null, p_note: null });
      showToast(`${pick.name} is now ${ROLE_INFO[role].label}.`);
      setPick(null);
      setQ('');
      setFound([]);
      setLabel('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const review = async (id: string, ok: boolean, note?: string) => {
    setBusy(id);
    try {
      await reviewAmbassador(id, ok, note);
      showToast(ok ? 'Approved. They have the ambassador role and verified mark now.' : 'Application declined.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const shown = (holders ?? []).filter((h) => filter === 'all' || h.role === filter);
  const info = ROLE_INFO[role];

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60 }}>
      <ErrorLine text={error} />
      <Panel title={`Ambassador applications${amb?.applications.length ? ` · ${amb.applications.length}` : ''}`}>
        {!amb ? (
          <Loading />
        ) : amb.applications.length ? (
          amb.applications.map((a) => (
            <View key={a.id} style={{ borderTopWidth: 0.5, borderTopColor: c.bd, paddingTop: 10, gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <MemberLink id={a.user_id} name={a.name} username={a.username} />
                <Pill label={a.college} tone="violet" />
                <Text style={[type.caption, { color: c.sub }]}>
                  {a.rep} Rep · {a.college_count}/3 ambassadors at this college · applied {when(a.created_at)}
                </Text>
              </View>
              <Text style={[type.footnote, { color: c.tx }]}>{a.why}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Approve" small loading={busy === a.id} onPress={() => review(a.id, true)} />
                <Button
                  title="Decline"
                  small
                  variant="secondary"
                  onPress={() =>
                    ask({ title: 'Decline this application?', body: `${a.name} gets a notification with your note.`, confirm: 'Decline', needsReason: true, reasonPlaceholder: 'Note for them (optional)', run: (r) => review(a.id, false, r) })
                  }
                />
              </View>
            </View>
          ))
        ) : (
          <Text style={[type.footnote, { color: c.sub }]}>No applications waiting. Members apply from Ambassadors in the app. Anyone whose link brings 50 sign-ups becomes an ambassador automatically.</Text>
        )}
      </Panel>

      <Panel title="Grant a role">
        <Segments value={role} options={ROLES.map((r) => ({ key: r, label: ROLE_INFO[r].label }))} onChange={setRole} />
        <Text style={[type.footnote, { color: c.sub }]}>{info.hint}</Text>
        {pick ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[type.callout, weight(600), { color: c.tx }]}>
              {pick.name} @{pick.username}
            </Text>
            <Button title="Change" small variant="secondary" onPress={() => setPick(null)} />
          </View>
        ) : (
          <>
            <Field value={q} onChangeText={setQ} placeholder="Find a member by name, @username or email" />
            {q.trim().length >= 2
              ? found.map((f) => (
                  <Text key={f.id} onPress={() => setPick(f)} style={[type.callout, { color: c.ac, paddingVertical: 4 }]}>
                    {f.name} @{f.username}
                    {f.email ? `  ·  ${f.email}` : ''}
                  </Text>
                ))
              : null}
          </>
        )}
        {info.needsLabel ? <Field value={label} onChangeText={setLabel} placeholder={info.needsLabel} /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Button title={`Grant ${info.label}`} small disabled={!pick} loading={busy === 'grant'} onPress={grant} />
          {pick ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[type.caption, { color: c.sub }]}>Shows as</Text>
              <VerifiedMark kind={role} size={16} />
              <Text style={[type.caption, { color: c.tx }]}>{previewLabel(role, label)}</Text>
            </View>
          ) : null}
        </View>
      </Panel>

      <Panel title={`Role holders${holders ? ` · ${holders.length}` : ''}`} right={<Segments value={filter} options={[{ key: 'all' as const, label: 'All' }, ...ROLES.map((r) => ({ key: r, label: ROLE_INFO[r].label, n: holders?.filter((h) => h.role === r).length }))]} onChange={setFilter} />}>
        {!holders ? (
          <Loading />
        ) : (
          <Table
            rows={shown}
            rowKey={(h) => h.user_id + h.role}
            empty="Nobody holds this role yet."
            cols={[
              { key: 'm', label: 'Member', flex: 2, render: (h) => <MemberLink id={h.user_id} name={h.name} username={h.username} /> },
              {
                key: 'r',
                label: 'Role',
                flex: 2,
                render: (h) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <VerifiedMark kind={h.role} size={14} />
                    <Cell sub={h.label ?? undefined}>{ROLE_INFO[h.role]?.label ?? h.role}</Cell>
                  </View>
                ),
              },
              { key: 'x', label: 'Sign-ups from link', width: 130, render: (h) => <Cell>{String(h.referrals)}</Cell> },
              { key: 'g', label: 'Since', width: 120, render: (h) => <Cell sub={h.granted_by?.startsWith('auto') ? 'auto · 50 sign-ups' : undefined}>{when(h.granted_at)}</Cell> },
              {
                key: 'a',
                label: '',
                width: 100,
                render: (h) => (
                  <Button
                    title="Remove"
                    small
                    variant="secondary"
                    onPress={() =>
                      ask({
                        title: `Remove ${ROLE_INFO[h.role]?.label ?? h.role}?`,
                        body: `${h.name} loses this role${h.role === 'ambassador' ? ', their ambassador codes stop working' : ''} and the mark updates right away.`,
                        confirm: 'Remove role',
                        danger: true,
                        run: async () => {
                          await rpc('admin_set_role', { p_user: h.user_id, p_role: h.role, p_on: false, p_label: null, p_note: null });
                          await load();
                        },
                      })
                    }
                  />
                ),
              },
            ]}
          />
        )}
      </Panel>
      {dialog}
    </ScrollView>
  );
}

function previewLabel(role: Role, label: string) {
  const l = label.trim();
  switch (role) {
    case 'team':
      return 'Shipyard team';
    case 'ambassador':
      return `Campus Ambassador${l ? ` · ${l}` : ''}`;
    case 'verified':
      return l || 'Verified';
    case 'partner':
      return l || 'Partner';
    case 'mentor':
      return `Mentor${l ? ` · ${l}` : ''}`;
    case 'creator':
      return `Creator${l ? ` · ${l}` : ''}`;
    default:
      return 'Moderator';
  }
}
