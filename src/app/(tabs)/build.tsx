// Build: opportunities (jobs, internships, gigs, hackathons, bounties), squad roles and shipped projects. Same language as
// the design pack: big title with one serif word, underline tabs, chip filters, hairline rows, one violet card, mono labels.
import { router, useFocusEffect } from 'expo-router';
import { Plus, ShieldAlert } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { OpportunityCard } from '../../components/OpportunityCard';
import { Sheet } from '../../components/Sheet';
import { AccentTitle, Avatar, Button, Chip, Empty, Icon, Input, MonoLabel, PressableScale, Tile, timeAgo, useWide } from '../../components/ui';
import { GROUPS, loadOpportunities, saveOpportunity, type FeedFilters, type Opportunity } from '../../data/opportunities';
import { STACKS } from '../../data/seed';
import { useMe, useStore } from '../../data/store';
import type { Opening, Squad } from '../../data/types';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

const IDEA_TYPES = ['Web app', 'Mobile app', 'AI tool', 'Open source', 'Game'];
type Tab = 'opps' | 'roles' | 'projects';
type Scope = NonNullable<FeedFilters['scope']>;

export default function Build() {
  const { state, actions, mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const [tab, setTab] = useState<Tab>('opps');
  const [stack, setStack] = useState<string | null>(null);
  const [idea, setIdea] = useState<string | null>(null);
  const [applying, setApplying] = useState<{ squad: Squad; opening: Opening } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // ---- opportunities
  const [group, setGroup] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>('all');
  const [sort, setSort] = useState<NonNullable<FeedFilters['sort']>>('match');
  const [workMode, setWorkMode] = useState<FeedFilters['mode']>(null);
  const [paid, setPaid] = useState<boolean | null>(null);
  const [closingSoon, setClosingSoon] = useState(false);
  const [matchOnly, setMatchOnly] = useState(false);
  const [nearMe, setNearMe] = useState(false);
  const [opps, setOpps] = useState<Opportunity[] | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [oppErr, setOppErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const filters: FeedFilters = {
    scope,
    types: GROUPS.find((g) => g.key === group)?.types ?? null,
    mode: workMode,
    paid,
    closingSoon,
    matchOnly,
    sort,
    city: nearMe && me.city ? me.city : null,
  };
  const key = JSON.stringify(filters);
  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    const f = JSON.parse(key) as FeedFilters;
    loadOpportunities(f)
      .then((rows) => {
        setOpps(rows);
        setOppErr(null);
        setLoadedKey(key);
        setNow(Date.now());
      })
      .catch((e) => {
        setOppErr(e instanceof Error ? e.message : String(e));
        setLoadedKey(key);
      });
  }, [mode, key]);
  useFocusEffect(load);
  const oppLoading = mode === 'cloud' && loadedKey !== key;

  const toggleSave = async (o: Opportunity) => {
    setOpps((list) => (list ? list.map((x) => (x.id === o.id ? { ...x, saved: !o.saved } : x)) : list));
    try {
      await saveOpportunity(o.id, !o.saved);
      if (scope === 'saved') load();
    } catch (e) {
      setOpps((list) => (list ? list.map((x) => (x.id === o.id ? { ...x, saved: o.saved } : x)) : list));
      showToast(e instanceof Error ? e.message : String(e));
    }
  };

  // ---- squads
  const mySquads = state.squads.filter((s) => s.members.some((m) => m.userId === me.id));
  const match = (o: Opening, s: Squad) => {
    const want = o.skills.length ? o.skills : s.stack;
    const hit = want.filter((x) => me.stack.includes(x)).length;
    return want.length ? Math.round((hit / want.length) * 100) : 0;
  };
  const roles = state.squads
    .filter((s) => !s.members.some((m) => m.userId === me.id) && (!idea || s.ideaType === idea))
    .flatMap((s) => s.openings.filter((o) => o.status === 'open').map((o) => ({ squad: s, opening: o })))
    .filter(({ opening, squad }) => !stack || opening.skills.includes(stack) || squad.stack.includes(stack))
    .sort((a, b) => match(b.opening, b.squad) - match(a.opening, a.squad));
  const projects = [...state.projects].sort((a, b) => b.upvotes.length - a.upvotes.length);

  const hero =
    tab === 'opps' ? (
      <View style={{ borderRadius: 20, padding: 16, backgroundColor: sig.violet, gap: 8 }}>
        <MonoLabel color={sig.onVioletSub}>Stay safe</MonoLabel>
        <Text style={{ fontSize: 22, lineHeight: 27, letterSpacing: -0.5, color: '#FFFFFF', ...weight(400) }}>Never pay to apply.</Text>
        {[
          'Real employers never ask for a registration, training or security fee.',
          'Recruiters who only talk on Telegram or WhatsApp are a red flag.',
          'Check the apply link is on the company’s own domain.',
          'Something off? Report it. 3 reports hide a post until we review it.',
        ].map((t, i) => (
          <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
            <Text style={{ fontFamily: mono, fontSize: 12, color: sig.onVioletSub }}>0{i + 1}</Text>
            <Text style={[type.callout, { color: '#FFFFFF', flex: 1 }]}>{t}</Text>
          </View>
        ))}
      </View>
    ) : (
      <View style={{ borderRadius: 20, padding: 16, backgroundColor: sig.violet, gap: 8 }}>
        <MonoLabel color={sig.onVioletSub}>How it works</MonoLabel>
        {['Apply in one tap. Your builder card is your application.', 'Build with your squad: chat, task board, ship logs.', 'Ship it: +100 Rep each and a project page recruiters see.'].map((t, i) => (
          <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
            <Text style={{ fontFamily: mono, fontSize: 12, color: sig.onVioletSub }}>0{i + 1}</Text>
            <Text style={[type.callout, { color: '#FFFFFF', flex: 1 }]}>{t}</Text>
          </View>
        ))}
      </View>
    );

  const side = (
    <View style={{ gap: 26 }}>
      {hero}
      <View>
        <MonoLabel style={{ marginBottom: 6 }}>Your squads</MonoLabel>
        {mySquads.length === 0 ? <Text style={[type.footnote, { color: c.sub }]}>Not in a squad yet. Apply to a role or start one.</Text> : null}
        {mySquads.map((s) => (
          <Pressable key={s.id} onPress={() => router.push(`/squad/${s.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <Tile seed={s.id} title={s.name} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={[type.bodyMedium, { color: c.tx }]}>{s.name}</Text>
              <Text style={[type.caption, { color: c.sub }]}>
                {s.status === 'shipped' ? 'Shipped' : s.status === 'building' ? 'Building' : 'Forming'} · {s.members.length} members
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );

  const scopes: [Scope, string][] = [
    ['all', 'Open now'],
    ['saved', 'Saved'],
    ['applied', 'Applied'],
    ['mine', 'My posts'],
    ...(me.isAdmin ? ([['review', 'Needs review']] as [Scope, string][]) : []),
  ];

  const oppsView =
    mode !== 'cloud' ? (
      <Empty title="Opportunities need an account" body="Sign up to see real jobs, gigs, hackathons and bounties, and to post your own." />
    ) : (
      <>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14 }} contentContainerStyle={{ gap: 6 }}>
          <Chip label="All types" selected={!group} onPress={() => setGroup(null)} />
          {GROUPS.map((g) => (
            <Chip key={g.key} label={g.label} selected={group === g.key} onPress={() => setGroup(group === g.key ? null : g.key)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
          {scopes.map(([k, label]) => (
            <Chip key={k} label={label} selected={scope === k} onPress={() => setScope(k)} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
          {(
            [
              ['match', 'Best match'],
              ['new', 'Newest'],
              ['closing', 'Closing first'],
            ] as const
          ).map(([k, label]) => (
            <Chip key={k} label={label} selected={sort === k} onPress={() => setSort(k)} />
          ))}
          <View style={{ width: 0.5, backgroundColor: c.bd, marginHorizontal: 4 }} />
          <Chip label="Matches my stack" selected={matchOnly} onPress={() => setMatchOnly(!matchOnly)} />
          {(['remote', 'hybrid', 'onsite'] as const).map((m) => (
            <Chip key={m} label={m === 'onsite' ? 'On-site' : m[0].toUpperCase() + m.slice(1)} selected={workMode === m} onPress={() => setWorkMode(workMode === m ? null : m)} />
          ))}
          {me.city ? <Chip label={`In ${me.city}`} selected={nearMe} onPress={() => setNearMe(!nearMe)} /> : null}
          <Chip label="Paid" selected={paid === true} onPress={() => setPaid(paid === true ? null : true)} />
          <Chip label="Unpaid" selected={paid === false} onPress={() => setPaid(paid === false ? null : false)} />
          <Chip label="Closing in 7 days" selected={closingSoon} onPress={() => setClosingSoon(!closingSoon)} />
        </ScrollView>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, borderRadius: 14, borderWidth: 0.5, borderColor: c.bd }}>
          <Icon as={ShieldAlert} size={18} color={c.danger} />
          <Text style={[type.footnote, { color: c.tx, flex: 1 }]}>
            Shipyard never asks for money, and neither should any employer. Never pay a fee or deposit to apply.
          </Text>
        </View>

        {oppErr ? <Text style={[type.footnote, { color: c.danger, marginTop: 12 }]}>{oppErr}</Text> : null}
        {oppLoading && !opps ? <ActivityIndicator color={c.sub} style={{ marginTop: 30 }} /> : null}
        {opps && opps.length === 0 && !oppLoading ? (
          <Empty
            title={scope === 'saved' ? 'Nothing saved yet' : scope === 'applied' ? 'No applications tracked yet' : scope === 'mine' ? 'You haven’t posted yet' : 'Nothing matches these filters'}
            body={
              scope === 'all'
                ? 'Try fewer filters, or post an opportunity you know about: an internship at your startup, a hackathon your club runs, a paid gig.'
                : scope === 'applied'
                  ? 'Tap “I applied” on a post to track it here.'
                  : 'Post an opportunity, or browse what’s open now.'
            }
          />
        ) : null}
        {opps && opps.length ? (
          <View style={{ marginTop: 8, opacity: oppLoading ? 0.5 : 1, ...(wide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : null) }}>
            {opps.map((o) => (
              <View key={o.id} style={wide ? { width: '48.5%', flexGrow: 1 } : undefined}>
                <OpportunityCard o={o} now={now} onToggleSave={toggleSave} boxed={wide} />
              </View>
            ))}
          </View>
        ) : null}
      </>
    );

  const body = (
    <ScrollView showsVerticalScrollIndicator={!wide} contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingTop: 22, paddingBottom: 60 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <AccentTitle text="Build something" accent="real." />
      </View>
      <Text style={[type.body, { color: c.sub, marginTop: 8 }]}>Find work and hackathons, join a squad, ship a project, get hired for it.</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
        {tab === 'opps' ? (
          <Button
            title="Post an opportunity"
            icon={Plus}
            small
            onPress={() => (mode === 'cloud' ? router.push('/opportunities/new') : showToast('Posting needs an account.'))}
          />
        ) : (
          <>
            <Button title="Start a squad" icon={Plus} small onPress={() => router.push('/squad/new')} />
            <Button title="Publish a project" small variant="secondary" onPress={() => router.push('/project/new')} />
          </>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: 20, marginTop: 22, borderBottomWidth: 0.5, borderBottomColor: c.bd }} accessibilityRole="tablist">
        {(
          [
            ['opps', 'Opportunities'],
            ['roles', `Squad roles ${roles.length}`],
            ['projects', `Projects ${projects.length}`],
          ] as [Tab, string][]
        ).map(([k, label]) => (
          <Pressable
            key={k}
            onPress={() => {
              haptic('tick');
              setTab(k);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === k }}
            style={{ height: 34, justifyContent: 'center', borderBottomWidth: tab === k ? 1.5 : 0, borderBottomColor: c.tx }}
          >
            <Text style={[type.body, tab === k ? weight(500) : null, { color: tab === k ? c.tx : c.sub }]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {!wide ? <View style={{ marginTop: 18 }}>{side}</View> : null}

      {tab === 'opps' ? (
        <>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
            {(
              [
                ['Internships', 'Stipends up front, filter by city and stack', '/internships'],
                ['Hackathons', 'Every hackathon, live and upcoming', '/hackathons'],
                ['Featured', 'Fests, closing soon, top picks', '/featured'],
              ] as const
            ).map(([title, sub, href]) => (
              <PressableScale
                key={href}
                onPress={() => {
                  haptic('tick');
                  router.push(href);
                }}
                accessibilityRole="link"
                accessibilityLabel={title}
                style={{ flex: 1, padding: 12, borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, gap: 2 }}
              >
                <Text style={[type.bodyMedium, { color: c.tx }]}>{title}</Text>
                <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
                  {sub}
                </Text>
              </PressableScale>
            ))}
          </View>
          {oppsView}
        </>
      ) : tab === 'roles' ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14 }} contentContainerStyle={{ gap: 6 }}>
            <Chip label="All stacks" selected={!stack} onPress={() => setStack(null)} />
            {STACKS.map((s) => (
              <Chip key={s} label={s} selected={stack === s} onPress={() => setStack(stack === s ? null : s)} />
            ))}
          </ScrollView>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6 }}>
            <Chip label="Any type" selected={!idea} onPress={() => setIdea(null)} />
            {IDEA_TYPES.map((s) => (
              <Chip key={s} label={s} selected={idea === s} onPress={() => setIdea(idea === s ? null : s)} />
            ))}
          </ScrollView>
          <View style={{ marginTop: 8 }}>
            {roles.length === 0 ? <Empty title="No open roles match" body="Try another filter, or start your own squad." /> : null}
            {roles.map(({ squad, opening }) => {
              const m = match(opening, squad);
              const applied = opening.applications.find((a) => a.userId === me.id)?.status;
              const owner = state.users[squad.ownerId];
              return (
                <View key={opening.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
                  <Pressable onPress={() => router.push(`/squad/${squad.id}`)} style={{ flex: 1, flexDirection: 'row', gap: 12 }} accessibilityRole="link">
                    <Tile seed={squad.id} title={squad.name} size={46} />
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={[type.bodyMedium, { color: c.tx, fontSize: 16 }]}>{opening.role}</Text>
                        {m > 0 ? <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: sig.openToWork }}>{m}% MATCH</Text> : null}
                      </View>
                      <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                        {squad.name} · {squad.ideaType}
                      </Text>
                      <Text style={[type.callout, { color: c.tx }]} numberOfLines={2}>
                        {squad.description}
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        {(opening.skills.length ? opening.skills : squad.stack).map((k) => (
                          <View key={k} style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 2 }}>
                            <Text style={[type.caption, { color: c.tx }]}>{k}</Text>
                          </View>
                        ))}
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                        {owner ? <Avatar name={owner.name} userId={owner.id} size={18} /> : null}
                        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
                          {owner ? `${owner.username} is hiring · ` : ''}
                          {opening.commitment} · {opening.applications.length} applied · {timeAgo(squad.createdAt)}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                  <View style={{ justifyContent: 'center' }}>
                    <Button
                      title={applied ? (applied === 'accepted' ? 'Joined' : 'Applied') : 'Apply'}
                      small
                      variant={applied ? 'secondary' : 'primary'}
                      disabled={!!applied}
                      onPress={() => setApplying({ squad, opening })}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </>
      ) : (
        <View style={{ marginTop: 8 }}>
          {projects.length === 0 ? <Empty title="No projects shipped yet" body="Ship one with your squad and it shows up here." /> : null}
          {projects.map((p) => {
            const up = p.upvotes.includes(me.id);
            return (
              <View key={p.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: c.bd, alignItems: 'center' }}>
                <Pressable onPress={() => router.push(`/project/${p.id}`)} style={{ flex: 1, flexDirection: 'row', gap: 12, alignItems: 'center' }} accessibilityRole="link">
                  <Tile seed={p.id} title={p.title} size={46} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[type.bodyMedium, { color: c.tx, fontSize: 16 }]}>{p.title}</Text>
                    <Text style={[type.callout, { color: c.sub }]} numberOfLines={2}>
                      {p.tagline}
                    </Text>
                    <Text style={[type.caption, { color: c.sub, marginTop: 4 }]}>
                      {p.stack.slice(0, 3).join(', ')} · {p.contributors.length} builders · launched {timeAgo(p.launchedAt)} ago
                    </Text>
                  </View>
                </Pressable>
                <PressableScale
                  onPress={() => {
                    haptic(up ? 'tick' : 'tap');
                    actions.upvoteProject(p.id);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Upvote ${p.title}`}
                  accessibilityState={{ selected: up }}
                  style={{ width: 52, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: up ? c.ac : c.s2 }}
                >
                  <Svg width={16} height={16} viewBox="0 0 24 24">
                    <Path d="M12 4l7 9h-4.5v7h-5v-7H5z" fill={up ? '#FFFFFF' : 'none'} stroke={up ? '#FFFFFF' : c.tx} strokeWidth={1.6} strokeLinejoin="round" />
                  </Svg>
                  <Text style={[type.footnote, weight(500), { color: up ? '#FFFFFF' : c.tx }]}>{p.upvotes.length}</Text>
                </PressableScale>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1, minWidth: 0 }}>{body}</View>
          <View style={{ width: 300, borderLeftWidth: 0.5, borderLeftColor: c.bd, paddingVertical: 22, paddingHorizontal: 20 }}>{side}</View>
        </View>
      ) : (
        body
      )}

      <Sheet visible={!!applying} onClose={() => setApplying(null)} title={applying ? `Apply: ${applying.opening.role}` : ''}>
        {applying ? (
          <View style={{ gap: 10 }}>
            <Text style={[type.callout, { color: c.sub }]}>Your builder card is your application. {applying.squad.name} sees your stack, projects and Rep.</Text>
            <Input value={note} onChangeText={setNote} placeholder="Add a note (optional)" multiline />
            {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
            <Button
              title="Send application"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                setErr(null);
                try {
                  await actions.applyToOpening(applying.squad.id, applying.opening.id, note.trim());
                  haptic('success');
                  setNote('');
                  setApplying(null);
                } catch (e) {
                  setErr(e instanceof Error ? e.message : String(e));
                } finally {
                  setBusy(false);
                }
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}
