// Referrals board: members at companies offer referrals (company, roles, rules, monthly limit); seekers ask with a
// resume link and a short note; the offerer accepts or declines. No spam: 5 requests a day, one request per offer,
// one active offer per company. Status is visible to both sides.
import { router, useFocusEffect } from 'expo-router';
import { Plus } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';
import { ActFn, CareerPage, Choice, EmptyNote, ErrorLine, Field, Hero, HeroButton, Panel, SectionLabel, useAct } from '../../components/CareerCards';
import { Button, MonoLabel, timeAgo } from '../../components/ui';
import {
  closeReferralOffer,
  errMsg,
  loadPeople,
  loadReferralBoard,
  loadReferralRequests,
  Person,
  ReferralOffer,
  ReferralRequest,
  ReferralStatus,
  requestReferral,
  respondReferral,
  resumePath,
  saveReferralOffer,
  withdrawReferral,
} from '../../data/career';
import { useMe, useStore } from '../../data/store';
import { c, type, weight } from '../../theme/tokens';

const STATUS: Record<ReferralStatus, string> = { pending: 'Waiting for a reply', accepted: 'Accepted', declined: 'Not this time', withdrawn: 'Withdrawn' };

export default function Referrals() {
  const { mode } = useStore();
  const me = useMe();
  const [offers, setOffers] = useState<ReferralOffer[] | null>(null);
  const [requests, setRequests] = useState<ReferralRequest[]>([]);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id?: string; company: string; roles: string; rules: string; limit: number } | null>(null);

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    Promise.all([loadReferralBoard(query), loadReferralRequests()])
      .then(async ([o, r]) => {
        setOffers(o);
        setRequests(r);
        setPeople(await loadPeople(r.map((x) => x.seekerId)));
        setErr(null);
      })
      .catch((e) => setErr(errMsg(e)));
  }, [mode, query]);
  useFocusEffect(load);
  const { busy, act } = useAct(load);

  const mine = (offers ?? []).filter((o) => o.userId === me.id);
  const others = (offers ?? []).filter((o) => o.userId !== me.id && o.active);
  const myRequests = requests.filter((r) => r.seekerId === me.id);

  const side = (
    <>
      <Panel>
        <SectionLabel>Your requests</SectionLabel>
        {myRequests.length ? (
          myRequests.map((r) => {
            const o = offers?.find((x) => x.id === r.offerId);
            return (
              <View key={r.id} style={{ gap: 2 }}>
                <Text style={[type.bodyMedium, { color: c.tx }]}>{o ? `${o.company} · @${o.username}` : 'Referral'}</Text>
                <Text style={[type.footnote, { color: r.status === 'accepted' ? c.ac : c.sub }]}>
                  {STATUS[r.status]} · {timeAgo(r.decidedAt ?? r.createdAt)} ago
                </Text>
                {r.response ? <Text style={[type.footnote, { color: c.tx }]}>“{r.response}”</Text> : null}
                {r.status === 'pending' ? (
                  <Button title="Withdraw" small variant="ghost" style={{ alignSelf: 'flex-start' }} loading={busy === 'w' + r.id} onPress={() => act('w' + r.id, () => withdrawReferral(r.id), 'Withdrawn.')} />
                ) : null}
              </View>
            );
          })
        ) : (
          <Text style={[type.footnote, { color: c.sub }]}>You haven&apos;t asked for a referral yet. Pick offers that match your skills: you can send 5 requests a day.</Text>
        )}
      </Panel>
      <Panel>
        <SectionLabel>How it works</SectionLabel>
        <Text style={[type.footnote, { color: c.sub }]}>
          Referrers set their own rules and a monthly limit. One request per offer. While your request is open, the referrer can read your Shipyard resume even if it&apos;s private.
        </Text>
      </Panel>
    </>
  );

  return (
    <CareerPage title="Get" accent="referred." side={side}>
      <ErrorLine text={err} />
      <Hero label="Referrals board">
        <Text style={{ fontSize: 20, lineHeight: 26, letterSpacing: -0.5, color: '#FFFFFF', ...weight(400) }}>A referral is the fastest way past the resume pile. Members who got hired refer people they can vouch for.</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <HeroButton title="I can refer at my company" onPress={() => setEditing({ company: '', roles: '', rules: '', limit: 5 })} />
        </View>
      </Hero>

      {editing ? (
        <Panel>
          <SectionLabel>{editing.id ? 'Edit offer' : 'New referral offer'}</SectionLabel>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Field grow label="Company" value={editing.company} onChangeText={(v) => setEditing({ ...editing, company: v })} placeholder="Where you work" maxLength={80} />
            <Field grow label="Roles" value={editing.roles} onChangeText={(v) => setEditing({ ...editing, roles: v })} placeholder="SDE 1, QA, Data analyst" maxLength={300} />
          </View>
          <Field label="Rules" value={editing.rules} onChangeText={(v) => setEditing({ ...editing, rules: v })} multiline maxLength={1000} placeholder="2026 grads only. Must have 2 shipped projects. Link your resume." />
          <Choice label="Referrals per month" options={[1, 2, 3, 5, 8, 10, 15, 20].map((n) => ({ value: n, label: String(n) }))} value={editing.limit} onChange={(v) => setEditing({ ...editing, limit: v })} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              title={editing.id ? 'Save' : 'Post offer'}
              small
              disabled={!editing.company.trim()}
              loading={busy === 'offer'}
              onPress={() => act('offer', () => saveReferralOffer({ ...editing, monthlyLimit: editing.limit }), editing.id ? 'Saved.' : 'Your offer is live.').then((ok) => ok && setEditing(null))}
            />
            <Button title="Cancel" small variant="secondary" onPress={() => setEditing(null)} />
          </View>
        </Panel>
      ) : null}

      {mine.length ? (
        <>
          <SectionLabel n="01">Your offers</SectionLabel>
          {mine.map((o) => (
            <MyOffer
              key={o.id}
              o={o}
              requests={requests.filter((r) => r.offerId === o.id)}
              people={people}
              busy={busy}
              act={act}
              onEdit={() => setEditing({ id: o.id, company: o.company, roles: o.roles, rules: o.rules, limit: o.monthlyLimit })}
            />
          ))}
        </>
      ) : null}

      <SectionLabel n={mine.length ? '02' : '01'}>Open offers</SectionLabel>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <Field grow label="Search" value={q} onChangeText={setQ} onSubmitEditing={() => setQuery(q)} returnKeyType="search" placeholder="Company or role" />
        <Button title="Search" small variant="secondary" onPress={() => setQuery(q)} />
      </View>
      {!offers && !err ? <ActivityIndicator color={c.sub} /> : null}
      {offers && !others.length ? (
        <EmptyNote title={query ? 'No offers match' : 'No referral offers yet'} body={query ? 'Try another company or role.' : 'When members who got hired post what they can refer for, it shows up here. Already working somewhere? Post the first offer.'}>
          <Button title="Offer a referral" small icon={Plus} onPress={() => setEditing({ company: '', roles: '', rules: '', limit: 5 })} />
        </EmptyNote>
      ) : null}
      {others.map((o) => (
        <OfferCard key={o.id} o={o} myUsername={me.username} busy={busy} act={act} />
      ))}
    </CareerPage>
  );
}

function OfferCard({ o, myUsername, busy, act }: { o: ReferralOffer; myUsername: string; busy: string | null; act: ActFn }) {
  const [asking, setAsking] = useState(false);
  const [link, setLink] = useState(resumePath(myUsername));
  const [note, setNote] = useState('');
  const full = o.usedThisMonth >= o.monthlyLimit;
  return (
    <Panel>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[type.headline, { color: c.tx, flex: 1 }]}>{o.company}</Text>
        <MonoLabel>
          {o.usedThisMonth}/{o.monthlyLimit} this month
        </MonoLabel>
      </View>
      <Pressable onPress={() => router.push(`/profile/${o.userId}`)} accessibilityRole="link">
        <Text style={[type.footnote, { color: c.sub }]}>
          @{o.username} · posted {timeAgo(o.createdAt)} ago
        </Text>
      </Pressable>
      {o.roles ? <Text style={[type.callout, { color: c.tx }]}>Roles: {o.roles}</Text> : null}
      {o.rules ? <Text style={[type.callout, { color: c.sub }]}>{o.rules}</Text> : null}
      {o.myStatus ? (
        <Text style={[type.footnote, { color: o.myStatus === 'accepted' ? c.ac : c.sub }]}>You asked · {STATUS[o.myStatus]}</Text>
      ) : asking ? (
        <View style={{ gap: 8 }}>
          <Field label="Resume link" value={link} onChangeText={setLink} autoCapitalize="none" hint="Your Shipyard resume, or any https:// link (Drive, portfolio)." />
          <Field label="Short note" value={note} onChangeText={setNote} multiline maxLength={600} placeholder="Which role, why you fit, one project they should look at." />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              title="Send request"
              small
              disabled={!link.trim() || !note.trim()}
              loading={busy === 'ask' + o.id}
              onPress={() => act('ask' + o.id, () => requestReferral(o.id, link, note), 'Request sent.').then((ok) => ok && setAsking(false))}
            />
            <Button title="Cancel" small variant="secondary" onPress={() => setAsking(false)} />
          </View>
        </View>
      ) : (
        <Button title={full ? 'Limit reached this month' : 'Ask for a referral'} small disabled={full} style={{ alignSelf: 'flex-start' }} onPress={() => setAsking(true)} />
      )}
    </Panel>
  );
}

function MyOffer({ o, requests, people, busy, act, onEdit }: { o: ReferralOffer; requests: ReferralRequest[]; people: Record<string, Person>; busy: string | null; act: ActFn; onEdit: () => void }) {
  const pending = requests.filter((r) => r.status === 'pending');
  const decided = requests.filter((r) => r.status !== 'pending').slice(0, 5);
  return (
    <Panel>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[type.headline, { color: c.tx, flex: 1 }]}>{o.company}</Text>
        <MonoLabel>{o.active ? `${o.usedThisMonth}/${o.monthlyLimit} used` : 'Closed'}</MonoLabel>
      </View>
      {o.roles ? <Text style={[type.footnote, { color: c.sub }]}>Roles: {o.roles}</Text> : null}
      {o.active ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Edit" small variant="secondary" onPress={onEdit} />
          <Button title="Close offer" small variant="ghost" loading={busy === 'close' + o.id} onPress={() => act('close' + o.id, () => closeReferralOffer(o.id), 'Offer closed.')} />
        </View>
      ) : null}
      {pending.length ? pending.map((r) => <IncomingRequest key={r.id} r={r} who={people[r.seekerId]} busy={busy} act={act} />) : <Text style={[type.footnote, { color: c.sub }]}>No pending requests.</Text>}
      {decided.map((r) => (
        <Text key={r.id} style={[type.caption, { color: c.sub }]}>
          {people[r.seekerId] ? `@${people[r.seekerId].username}` : 'Member'} · {STATUS[r.status]}
        </Text>
      ))}
    </Panel>
  );
}

function IncomingRequest({ r, who, busy, act }: { r: ReferralRequest; who?: Person; busy: string | null; act: ActFn }) {
  const [reply, setReply] = useState('');
  const openLink = () => {
    if (r.resumeLink.startsWith('/career/resume')) router.push(r.resumeLink as never);
    else Linking.openURL(r.resumeLink);
  };
  return (
    <View style={{ gap: 6, borderTopWidth: 0.5, borderTopColor: c.bd, paddingTop: 10 }}>
      <Text style={[type.bodyMedium, { color: c.tx }]}>
        {who ? `${who.name} · @${who.username}` : 'Member'} <Text style={[type.caption, { color: c.sub }]}>{timeAgo(r.createdAt)} ago</Text>
      </Text>
      {r.note ? <Text style={[type.callout, { color: c.tx }]}>{r.note}</Text> : null}
      <Pressable onPress={openLink} accessibilityRole="link">
        <Text style={[type.footnote, { color: c.ac }]} numberOfLines={1}>
          Resume: {r.resumeLink}
        </Text>
      </Pressable>
      <Field label="Reply (optional)" value={reply} onChangeText={setReply} maxLength={500} placeholder="Referred you for SDE 1, watch your email" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Accept" small loading={busy === 'acc' + r.id} onPress={() => act('acc' + r.id, () => respondReferral(r.id, true, reply), 'Accepted. They were notified.')} />
        <Button title="Decline" small variant="secondary" loading={busy === 'dec' + r.id} onPress={() => act('dec' + r.id, () => respondReferral(r.id, false, reply), 'Declined politely.')} />
      </View>
    </View>
  );
}
