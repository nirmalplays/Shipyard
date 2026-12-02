// Interview Experience Vault: real interview rounds and questions by company. Post anonymously if you want
// (the author is hidden from everyone else; admins can trace it). Search by company or role, upvote what helped, report.
import { useFocusEffect } from 'expo-router';
import { Flag, Plus, ThumbsUp, Trash2 } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { ActFn, CareerPage, Choice, EmptyNote, ErrorLine, Field, Hero, HeroButton, Panel, Rating, SectionLabel, Toggle, useAct } from '../../components/CareerCards';
import { Button, Icon, MonoLabel, timeAgo } from '../../components/ui';
import { deleteVaultEntry, errMsg, Outcome, OUTCOME_LABEL, postVaultEntry, reportVaultEntry, searchVault, toggleVaultHelpful, vaultCompanies, VaultEntry } from '../../data/career';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, type, weight } from '../../theme/tokens';

const PAGE = 20;
const DIFFICULTY = ['', 'Easy', 'Fair', 'Medium', 'Hard', 'Very hard'];

export default function Vault() {
  const { mode } = useStore();
  const [entries, setEntries] = useState<VaultEntry[] | null>(null);
  const [companies, setCompanies] = useState<{ company: string; entries: number }[]>([]);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [company, setCompany] = useState<string | null>(null);
  const [sort, setSort] = useState<'helpful' | 'new'>('helpful');
  const [more, setMore] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    Promise.all([searchVault({ q: query, company, sort, limit: PAGE }), vaultCompanies()])
      .then(([e, cs]) => {
        setEntries(e);
        setMore(e.length === PAGE);
        setCompanies(cs);
        setErr(null);
      })
      .catch((e) => setErr(errMsg(e)));
  }, [mode, query, company, sort]);
  useFocusEffect(load);
  const { busy, act } = useAct(load);
  const loadMore = () =>
    act('more', async () => {
      const next = await searchVault({ q: query, company, sort, limit: PAGE, offset: entries?.length ?? 0 });
      setEntries((cur) => [...(cur ?? []), ...next.filter((n) => !(cur ?? []).some((x) => x.id === n.id))]);
      setMore(next.length === PAGE);
    });

  const side = (
    <>
      <Panel>
        <SectionLabel>Companies</SectionLabel>
        {companies.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {companies.map((x) => {
              const on = company?.toLowerCase() === x.company.toLowerCase();
              return (
                <Pressable
                  key={x.company}
                  onPress={() => {
                    haptic('tick');
                    setCompany(on ? null : x.company);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: 'center', backgroundColor: on ? c.tx : 'transparent', borderWidth: on ? 0 : 0.5, borderColor: c.bd }}
                >
                  <Text style={[type.footnote, { color: on ? c.bg : c.tx }]}>
                    {x.company} <Text style={{ color: on ? c.bg : c.sub }}>{x.entries}</Text>
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text style={[type.footnote, { color: c.sub }]}>Companies appear here as members share their interviews.</Text>
        )}
      </Panel>
      <Panel>
        <SectionLabel>House rules</SectionLabel>
        <Text style={[type.footnote, { color: c.sub }]}>Share what was asked and how it went. No confidential test papers, no names of interviewers, no hate. Anonymous posts hide you from members; admins can still trace abuse.</Text>
      </Panel>
    </>
  );

  return (
    <CareerPage title="Interview" accent="Vault." side={side}>
      <ErrorLine text={err} />
      <Hero label="Real interviews, by company">
        <Text style={{ fontSize: 20, lineHeight: 26, letterSpacing: -0.5, color: '#FFFFFF', ...weight(400) }}>Read the rounds and questions people actually got. Then pay it forward with yours.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <HeroButton title={posting ? 'Close the form' : 'Share an interview'} onPress={() => setPosting((v) => !v)} />
        </View>
      </Hero>

      {posting ? <PostForm busy={busy} act={act} onDone={() => setPosting(false)} /> : null}

      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <Field grow label="Search" value={q} onChangeText={setQ} onSubmitEditing={() => setQuery(q)} returnKeyType="search" placeholder="Company, role or a question" />
        <Button title="Search" small variant="secondary" onPress={() => setQuery(q)} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <Choice
          options={[
            { value: 'helpful', label: 'Most helpful' },
            { value: 'new', label: 'Newest' },
          ]}
          value={sort}
          onChange={setSort}
        />
        {company || query ? (
          <Button
            title={`Clear ${[company, query && `"${query}"`].filter(Boolean).join(' · ')}`}
            small
            variant="ghost"
            onPress={() => {
              setCompany(null);
              setQ('');
              setQuery('');
            }}
          />
        ) : null}
      </View>

      {!entries && !err ? <ActivityIndicator color={c.sub} /> : null}
      {entries && !entries.length ? (
        <EmptyNote
          title={query || company ? 'No matches yet' : 'The Vault is empty'}
          body={query || company ? 'Nobody has shared this one yet. If you interviewed there, you could be the first.' : 'Be the first to share an interview. Even one round helps the next person walk in prepared.'}
        >
          <Button title="Share an interview" small icon={Plus} onPress={() => setPosting(true)} />
        </EmptyNote>
      ) : null}
      {(entries ?? []).map((e) => (
        <EntryCard key={e.id} e={e} busy={busy} act={act} />
      ))}
      {more ? <Button title="Load more" small variant="secondary" loading={busy === 'more'} style={{ alignSelf: 'center' }} onPress={loadMore} /> : null}
    </CareerPage>
  );
}

function EntryCard({ e, busy, act }: { e: VaultEntry; busy: string | null; act: ActFn }) {
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const qCount = e.rounds.reduce((n, r) => n + r.questions.length, 0);
  return (
    <Panel>
      <Pressable
        onPress={() => {
          haptic('tick');
          setOpen((v) => !v);
        }}
        accessibilityRole="button"
        style={{ gap: 4 }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={[type.headline, { color: c.tx, flex: 1 }]}>
            {e.company} <Text style={[type.body, { color: c.sub }]}>· {e.role}</Text>
          </Text>
          <MonoLabel>{OUTCOME_LABEL[e.outcome]}</MonoLabel>
        </View>
        <Text style={[type.footnote, { color: c.sub }]}>
          {e.rounds.length} round{e.rounds.length === 1 ? '' : 's'} · {qCount} question{qCount === 1 ? '' : 's'} · {DIFFICULTY[e.difficulty]}
          {e.location ? ` · ${e.location}` : ''} · {e.mine && e.isAnonymous ? 'you, posted anonymously' : e.authorUsername ? `@${e.authorUsername}` : 'anonymous'} · {timeAgo(e.createdAt)}
        </Text>
      </Pressable>
      {open ? (
        <View style={{ gap: 10 }}>
          {e.rounds.map((r, i) => (
            <View key={i} style={{ gap: 4 }}>
              <MonoLabel>
                Round {i + 1}
                {r.name ? ` — ${r.name}` : ''}
              </MonoLabel>
              {r.questions.map((qq, j) => (
                <Text key={j} style={[type.callout, { color: c.tx }]}>
                  {j + 1}. {qq}
                </Text>
              ))}
              {r.notes ? <Text style={[type.footnote, { color: c.sub }]}>{r.notes}</Text> : null}
            </View>
          ))}
          {e.tips ? (
            <View style={{ gap: 4 }}>
              <MonoLabel>Tips</MonoLabel>
              <Text style={[type.callout, { color: c.tx }]}>{e.tips}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Button
          title={`Helpful · ${e.helpful}`}
          small
          variant={e.voted ? 'primary' : 'secondary'}
          icon={ThumbsUp}
          disabled={e.mine}
          loading={busy === 'h' + e.id}
          onPress={() => act('h' + e.id, () => toggleVaultHelpful(e.id))}
        />
        {!open ? <Button title="Read" small variant="ghost" onPress={() => setOpen(true)} /> : null}
        <View style={{ flex: 1 }} />
        {e.mine ? (
          <Pressable onPress={() => act('d' + e.id, () => deleteVaultEntry(e.id), 'Deleted.')} accessibilityRole="button" accessibilityLabel="Delete" hitSlop={8}>
            <Icon as={Trash2} size={18} color={c.sub} />
          </Pressable>
        ) : (
          <Pressable onPress={() => setReporting((v) => !v)} accessibilityRole="button" accessibilityLabel="Report" hitSlop={8}>
            <Icon as={Flag} size={18} color={c.sub} />
          </Pressable>
        )}
      </View>
      {reporting ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {['Fake or made up', 'Confidential test paper', 'Harassment or hate', 'Spam or scam', 'Personal info'].map((reason) => (
            <Button
              key={reason}
              title={reason}
              small
              variant="secondary"
              loading={busy === 'r' + e.id + reason}
              onPress={() => act('r' + e.id + reason, () => reportVaultEntry(e.id, reason), 'Reported. Thanks for keeping the Vault honest.').then((ok) => ok && setReporting(false))}
            />
          ))}
        </View>
      ) : null}
    </Panel>
  );
}

function PostForm({ busy, act, onDone }: { busy: string | null; act: ActFn; onDone: () => void }) {
  const [f, setF] = useState({ company: '', role: '', location: '', difficulty: 3, outcome: 'pending' as Outcome, tips: '', isAnonymous: true });
  const [rounds, setRounds] = useState([{ name: '', questionsText: '', notes: '' }]);
  const upd = (i: number, p: Partial<(typeof rounds)[number]>) => setRounds(rounds.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const payload = rounds
    .map((r) => ({ name: r.name.trim(), questions: r.questionsText.split('\n').map((x) => x.trim()).filter(Boolean), notes: r.notes.trim() }))
    .filter((r) => r.name || r.questions.length || r.notes);
  return (
    <Panel>
      <SectionLabel>Share an interview</SectionLabel>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Field grow label="Company" value={f.company} onChangeText={(v) => setF({ ...f, company: v })} placeholder="TCS, Zoho, a startup..." maxLength={80} />
        <Field grow label="Role" value={f.role} onChangeText={(v) => setF({ ...f, role: v })} placeholder="SDE intern" maxLength={100} />
        <Field grow label="Location (optional)" value={f.location} onChangeText={(v) => setF({ ...f, location: v })} placeholder="Chennai / remote" maxLength={80} />
      </View>
      {rounds.map((r, i) => (
        <View key={i} style={{ gap: 8, borderTopWidth: 0.5, borderTopColor: c.bd, paddingTop: 10 }}>
          <MonoLabel>Round {i + 1}</MonoLabel>
          <Field label="Round name" value={r.name} onChangeText={(v) => upd(i, { name: v })} placeholder="Online test, Technical 1, HR" maxLength={80} />
          <Field label="Questions (one per line)" value={r.questionsText} onChangeText={(v) => upd(i, { questionsText: v })} multiline placeholder={'Find the first non-repeating character\nExplain useEffect cleanup'} />
          <Field label="Notes (optional)" value={r.notes} onChangeText={(v) => upd(i, { notes: v })} multiline maxLength={1000} placeholder="45 minutes on HackerRank, 2 coding + 10 MCQ" />
          {rounds.length > 1 ? <Button title="Remove round" small variant="ghost" icon={Trash2} style={{ alignSelf: 'flex-start' }} onPress={() => setRounds(rounds.filter((_, j) => j !== i))} /> : null}
        </View>
      ))}
      {rounds.length < 8 ? <Button title="Add a round" small variant="secondary" icon={Plus} style={{ alignSelf: 'flex-start' }} onPress={() => setRounds([...rounds, { name: '', questionsText: '', notes: '' }])} /> : null}
      <Rating label="Difficulty" value={f.difficulty} onChange={(v) => setF({ ...f, difficulty: v })} />
      <Choice label="Outcome" options={(Object.keys(OUTCOME_LABEL) as Outcome[]).map((o) => ({ value: o, label: OUTCOME_LABEL[o] }))} value={f.outcome} onChange={(v) => setF({ ...f, outcome: v })} />
      <Field label="Tips for the next person" value={f.tips} onChangeText={(v) => setF({ ...f, tips: v })} multiline maxLength={2000} />
      <Toggle label="Post anonymously" body="Members won't see who posted it. Admins can, if it's reported." value={f.isAnonymous} onChange={(v) => setF({ ...f, isAnonymous: v })} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          title="Post"
          small
          disabled={!f.company.trim() || !f.role.trim() || !payload.length}
          loading={busy === 'post'}
          onPress={() => act('post', () => postVaultEntry({ ...f, rounds: payload }), 'Shared. Thank you for paying it forward.').then((ok) => ok && onDone())}
        />
        <Button title="Cancel" small variant="secondary" onPress={onDone} />
      </View>
    </Panel>
  );
}
