// Resume / portfolio builder: structured sections, live preview in a clean resume layout, public share toggle
// (/career/resume?u=<username>), Print / Save as PDF on web, and resume reviews from mentors and peers
// (comments per section; a "helpful" review gives the reviewer capped Rep on the server).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Copy, Eye, Pencil, Plus, Printer, Trash2 } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Share, Text, View } from 'react-native';
import {
  CareerPage,
  Choice,
  EmptyNote,
  ErrorLine,
  Field,
  Hero,
  HeroButton,
  Panel,
  printResume,
  ResumeDoc,
  SectionLabel,
  Toggle,
  useAct,
  type ActFn,
} from '../../components/CareerCards';
import { Button, Icon, MonoLabel, ProgressBar, timeAgo, useWide } from '../../components/ui';
import {
  cancelResumeReview,
  claimResumeReview,
  closeResumeReview,
  commentResumeReview,
  emptyResume,
  errMsg,
  Education,
  Experience,
  findProfileByUsername,
  loadPeople,
  loadResume,
  loadReviewComments,
  loadReviews,
  loadShipyardProjects,
  ManualProject,
  Person,
  requestResumeReview,
  Resume,
  resumeCompleteness,
  ResumeReview,
  ReviewComment,
  saveResume,
  Section,
  SECTION_LABEL,
  SECTIONS,
  setResumePublic,
  ShipyardProject,
  submitResumeReview,
} from '../../data/career';
import { useMe, useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, type, weight } from '../../theme/tokens';

type Reviews = Awaited<ReturnType<typeof loadReviews>>;

export default function ResumeScreen() {
  const params = useLocalSearchParams<{ u?: string; review?: string; preview?: string }>();
  const me = useMe();
  const viewing = params.u && (params.preview || params.u.toLowerCase() !== me.username?.toLowerCase()) ? params.u : null;
  if (viewing) return <PublicResume username={viewing} />;
  return <MyResume reviewParam={params.review ?? null} />;
}

// ================================================================ someone else's resume (share link)
function PublicResume({ username }: { username: string }) {
  const { mode } = useStore();
  const [state, setState] = useState<{ person: Person | null; resume: Resume | null; projects: ShipyardProject[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    (async () => {
      const person = await findProfileByUsername(username);
      if (!person) return { person: null, resume: null, projects: [] };
      const [resume, projects] = await Promise.all([loadResume(person.id), loadShipyardProjects(person.id)]);
      return { person, resume, projects };
    })()
      .then(setState)
      .catch((e) => setErr(errMsg(e)));
  }, [mode, username]);
  useFocusEffect(load);
  return (
    <CareerPage title={`@${username}'s`} accent="resume." tabs={false}>
      <ErrorLine text={err} />
      {!state && !err ? <ActivityIndicator color={c.sub} /> : null}
      {state && !state.person ? <EmptyNote title="No member with that username" body="Check the link, or search for them in Explore." /> : null}
      {state?.person && !state.resume ? (
        <EmptyNote title="This resume is private" body={`@${state.person.username} hasn't made their resume public. You can still see their projects on their profile.`}>
          <Button title="Open profile" small variant="secondary" onPress={() => router.push(`/profile/${state.person!.id}`)} />
        </EmptyNote>
      ) : null}
      {state?.person && state.resume ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button title="Profile" small variant="secondary" onPress={() => router.push(`/profile/${state.person!.id}`)} />
            {Platform.OS === 'web' ? <Button title="Print / Save as PDF" small variant="secondary" icon={Printer} onPress={() => printResume(`${state.person!.name} - Resume`)} /> : null}
          </View>
          <ResumeDoc name={state.person.name} username={state.person.username} resume={state.resume} shipyard={state.projects} />
        </>
      ) : null}
    </CareerPage>
  );
}

// ================================================================ my resume: editor + preview + reviews
interface Draft {
  headline: string;
  summary: string;
  skillsText: string;
  experience: (Omit<Experience, 'bullets'> & { bulletsText: string })[];
  projects: ManualProject[];
  projectIds: string[];
  education: Education[];
  links: { github: string; linkedin: string; portfolio: string; email: string };
  achievementsText: string;
}
const toDraft = (r: Resume): Draft => ({
  headline: r.headline,
  summary: r.summary,
  skillsText: r.skills.join(', '),
  experience: r.experience.map(({ bullets, ...e }) => ({ ...e, bulletsText: bullets.join('\n') })),
  projects: r.projects,
  projectIds: r.projectIds,
  education: r.education,
  links: { github: r.links.github ?? '', linkedin: r.links.linkedin ?? '', portfolio: r.links.portfolio ?? '', email: r.links.email ?? '' },
  achievementsText: r.achievements.join('\n'),
});
const fromDraft = (d: Draft, base: Resume): Resume => ({
  ...base,
  headline: d.headline,
  summary: d.summary,
  skills: d.skillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  experience: d.experience.map(({ bulletsText, ...e }) => ({ ...e, bullets: bulletsText.split('\n').map((b) => b.trim()).filter(Boolean) })),
  projects: d.projects,
  projectIds: d.projectIds,
  education: d.education,
  links: Object.fromEntries(Object.entries(d.links).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()])),
  achievements: d.achievementsText.split('\n').map((a) => a.trim()).filter(Boolean),
});

function MyResume({ reviewParam }: { reviewParam: string | null }) {
  const { mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const [base, setBase] = useState<Resume | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [projects, setProjects] = useState<ShipyardProject[]>([]);
  const [reviews, setReviews] = useState<Reviews | null>(null);
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [openReview, setOpenReview] = useState<string | null>(reviewParam);

  const loadReviewsOnly = useCallback(() => {
    loadReviews(me.id)
      .then(async (r) => {
        setReviews(r);
        setPeople(await loadPeople([...r.mine, ...r.doing, ...r.open].flatMap((x) => [x.userId, x.reviewerId])));
      })
      .catch((e) => setErr(errMsg(e)));
  }, [me.id]);
  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    Promise.all([loadResume(me.id), loadShipyardProjects(me.id)])
      .then(([r, p]) => {
        const res = r ?? emptyResume(me.id);
        setBase(res);
        setProjects(p);
        setDraft((d) => d ?? toDraft(res));
        setErr(null);
      })
      .catch((e) => setErr(errMsg(e)));
    loadReviewsOnly();
  }, [mode, me.id, loadReviewsOnly]);
  useFocusEffect(load);
  const { busy, act } = useAct(loadReviewsOnly);

  const current = useMemo(() => (draft && base ? fromDraft(draft, base) : null), [draft, base]);
  const comp = resumeCompleteness(current);
  const set = (patch: Partial<Draft>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    setDirty(true);
  };

  const save = async () => {
    if (!current) return;
    if (await act('save', () => saveResume(current), 'Resume saved.')) {
      try {
        const fresh = await loadResume(me.id);
        if (fresh) {
          setBase(fresh);
          setDraft(toDraft(fresh));
          setDirty(false);
        }
      } catch (e) {
        showToast(errMsg(e));
      }
    }
  };
  const shareLink = `/career/resume?u=${me.username}`;
  const copyLink = async () => {
    const full = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}${shareLink}` : shareLink;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(full);
        haptic('success');
        showToast('Link copied.');
      } else {
        await Share.share({ message: `My resume on Shipyard: ${full}` });
      }
    } catch (e) {
      showToast(errMsg(e));
    }
  };

  if (mode === 'cloud' && (!draft || !current || !base)) {
    return (
      <CareerPage title="Your" accent="resume.">
        <ErrorLine text={err} />
        {!err ? <ActivityIndicator color={c.sub} /> : null}
      </CareerPage>
    );
  }

  const reviewing = openReview ? [...(reviews?.doing ?? []), ...(reviews?.open ?? [])].find((r) => r.id === openReview) : null;
  if (reviewing) {
    return <ReviewWorkspace review={reviewing} people={people} onBack={() => setOpenReview(null)} reload={loadReviewsOnly} />;
  }

  const editor = draft ? <Editor draft={draft} set={set} projects={projects} /> : null;
  const preview = current ? (
    <ResumeDoc name={me.name} username={me.username} resume={current} shipyard={projects} />
  ) : null;

  const side = (
    <>
      <ReviewsPanel reviews={reviews} people={people} busy={busy} act={act} openReview={setOpenReview} saved={!!base?.updatedAt} />
    </>
  );

  return (
    <CareerPage title="Your" accent="resume." side={side}>
      <ErrorLine text={err} />
      {base ? (
        <Hero label="Resume">
          <Text style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.6, color: '#FFFFFF', ...weight(400) }}>{comp.pct}% complete</Text>
          <ProgressBar value={comp.pct / 100} color="#FFFFFF" />
          <Text style={[type.callout, { color: 'rgba(255,255,255,0.8)' }]}>
            {dirty ? 'You have unsaved changes.' : base.updatedAt ? `Saved ${timeAgo(base.updatedAt)} ago.` : 'Not saved yet.'}
            {base.isPublic ? ' Public: anyone signed in can open your link.' : ' Private: only you, reviewers you ask, and referrers you apply to can see it.'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <HeroButton title={dirty ? 'Save changes' : 'Saved'} loading={busy === 'save'} onPress={save} />
            {Platform.OS === 'web' ? <HeroButton ghost title="Print / Save as PDF" onPress={() => printResume(`${me.name} - Resume`)} /> : null}
          </View>
        </Hero>
      ) : null}

      {base ? (
        <Panel>
          <Toggle
            label="Public resume"
            body={base.updatedAt ? `Share ${shareLink} with anyone on Shipyard.` : 'Save your resume first.'}
            value={base.isPublic}
            disabled={!base.updatedAt || busy === 'public'}
            onChange={(v) =>
              act('public', async () => {
                await setResumePublic(v);
                setBase((b) => (b ? { ...b, isPublic: v } : b));
              }, v ? 'Your resume is public.' : 'Your resume is private.')
            }
          />
          {base.isPublic ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button title={Platform.OS === 'web' ? 'Copy link' : 'Share link'} small variant="secondary" icon={Copy} onPress={copyLink} />
              <Button title="Open public view" small variant="ghost" onPress={() => router.push({ pathname: '/career/resume', params: { u: me.username, preview: '1' } })} />
            </View>
          ) : null}
        </Panel>
      ) : null}

      {wide ? (
        <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, minWidth: 0, gap: 14 }}>{editor}</View>
          <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
            <MonoLabel>Live preview</MonoLabel>
            {preview}
          </View>
        </View>
      ) : (
        <>
          <Choice
            options={[
              { value: 'edit', label: 'Edit' },
              { value: 'preview', label: 'Preview' },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'edit' ? editor : preview}
        </>
      )}
      {dirty ? <Button title="Save changes" loading={busy === 'save'} onPress={save} /> : null}
    </CareerPage>
  );
}

// ---------------------------------------------------------------- editor
function Editor({ draft, set, projects }: { draft: Draft; set: (p: Partial<Draft>) => void; projects: ShipyardProject[] }) {
  const upd = <T,>(list: T[], i: number, patch: Partial<T>) => list.map((x, j) => (j === i ? { ...x, ...patch } : x));
  return (
    <View style={{ gap: 14 }}>
      <SectionLabel n="01">Headline and summary</SectionLabel>
      <Field label="Headline" value={draft.headline} onChangeText={(v) => set({ headline: v })} placeholder="Frontend developer · React, TypeScript" maxLength={140} />
      <Field
        label="Summary"
        value={draft.summary}
        onChangeText={(v) => set({ summary: v })}
        placeholder="Two or three lines: what you build, what you're good at, what you want next."
        multiline
        maxLength={1200}
      />
      <Field label="Skills" hint="Comma separated, most relevant first." value={draft.skillsText} onChangeText={(v) => set({ skillsText: v })} placeholder="React, TypeScript, Node.js, SQL" />

      <SectionLabel
        n="02"
        right={
          draft.experience.length < 12 ? (
            <Button title="Add" small variant="ghost" icon={Plus} onPress={() => set({ experience: [...draft.experience, { title: '', org: '', start: '', end: '', location: '', bulletsText: '' }] })} />
          ) : null
        }
      >
        Experience
      </SectionLabel>
      {!draft.experience.length ? <Text style={[type.footnote, { color: c.sub }]}>Internships, freelance work, squads and open source all count.</Text> : null}
      {draft.experience.map((e, i) => (
        <Panel key={i}>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Field grow label="Title" value={e.title} onChangeText={(v) => set({ experience: upd(draft.experience, i, { title: v }) })} placeholder="Frontend intern" />
            <Field grow label="Organisation" value={e.org} onChangeText={(v) => set({ experience: upd(draft.experience, i, { org: v }) })} placeholder="Company or project" />
          </View>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Field grow label="From" value={e.start ?? ''} onChangeText={(v) => set({ experience: upd(draft.experience, i, { start: v }) })} placeholder="Jun 2025" />
            <Field grow label="To" value={e.end ?? ''} onChangeText={(v) => set({ experience: upd(draft.experience, i, { end: v }) })} placeholder="Present" />
            <Field grow label="Location" value={e.location ?? ''} onChangeText={(v) => set({ experience: upd(draft.experience, i, { location: v }) })} placeholder="Remote" />
          </View>
          <Field
            label="What you did"
            hint="One point per line. Start with a verb, add a number where you can."
            value={e.bulletsText}
            onChangeText={(v) => set({ experience: upd(draft.experience, i, { bulletsText: v }) })}
            multiline
          />
          <RemoveButton onPress={() => set({ experience: draft.experience.filter((_, j) => j !== i) })} />
        </Panel>
      ))}

      <SectionLabel n="03">Projects</SectionLabel>
      {projects.length ? (
        <View style={{ gap: 6 }}>
          <Text style={[type.footnote, { color: c.sub }]}>Shipped on Shipyard. Tap to include.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {projects.map((p) => {
              const on = draft.projectIds.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    haptic('tick');
                    set({ projectIds: on ? draft.projectIds.filter((x) => x !== p.id) : [...draft.projectIds, p.id] });
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  style={{ height: 32, paddingHorizontal: 13, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? c.tx : 'transparent', borderWidth: on ? 0 : 0.5, borderColor: c.bd }}
                >
                  <Text style={[type.footnote, { color: on ? c.bg : c.tx }]}>{p.title}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : (
        <Text style={[type.footnote, { color: c.sub }]}>No Shipyard projects yet. Ship one with a squad from Build and it can go here. Add others below.</Text>
      )}
      {draft.projects.map((p, i) => (
        <Panel key={i}>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Field grow label="Project" value={p.title} onChangeText={(v) => set({ projects: upd(draft.projects, i, { title: v }) })} placeholder="Expense tracker" />
            <Field grow label="Link" value={p.url ?? ''} onChangeText={(v) => set({ projects: upd(draft.projects, i, { url: v }) })} placeholder="https://..." autoCapitalize="none" />
          </View>
          <Field label="Stack" value={p.stack ?? ''} onChangeText={(v) => set({ projects: upd(draft.projects, i, { stack: v }) })} placeholder="React Native, Supabase" />
          <Field label="What it does" value={p.description ?? ''} onChangeText={(v) => set({ projects: upd(draft.projects, i, { description: v }) })} multiline />
          <RemoveButton onPress={() => set({ projects: draft.projects.filter((_, j) => j !== i) })} />
        </Panel>
      ))}
      {draft.projects.length < 10 ? (
        <Button title="Add a project" small variant="secondary" icon={Plus} style={{ alignSelf: 'flex-start' }} onPress={() => set({ projects: [...draft.projects, { title: '', url: '', stack: '', description: '' }] })} />
      ) : null}

      <SectionLabel
        n="04"
        right={draft.education.length < 6 ? <Button title="Add" small variant="ghost" icon={Plus} onPress={() => set({ education: [...draft.education, { school: '', degree: '', start: '', end: '', score: '' }] })} /> : null}
      >
        Education
      </SectionLabel>
      {draft.education.map((e, i) => (
        <Panel key={i}>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Field grow label="College or school" value={e.school} onChangeText={(v) => set({ education: upd(draft.education, i, { school: v }) })} />
            <Field grow label="Degree" value={e.degree ?? ''} onChangeText={(v) => set({ education: upd(draft.education, i, { degree: v }) })} placeholder="B.E. Computer Science" />
          </View>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Field grow label="From" value={e.start ?? ''} onChangeText={(v) => set({ education: upd(draft.education, i, { start: v }) })} placeholder="2022" />
            <Field grow label="To" value={e.end ?? ''} onChangeText={(v) => set({ education: upd(draft.education, i, { end: v }) })} placeholder="2026" />
            <Field grow label="Score (optional)" value={e.score ?? ''} onChangeText={(v) => set({ education: upd(draft.education, i, { score: v }) })} placeholder="8.1 CGPA" />
          </View>
          <RemoveButton onPress={() => set({ education: draft.education.filter((_, j) => j !== i) })} />
        </Panel>
      ))}

      <SectionLabel n="05">Links</SectionLabel>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        {(['github', 'linkedin', 'portfolio', 'email'] as const).map((k) => (
          <View key={k} style={{ flexBasis: 220, flexGrow: 1 }}>
            <Field
              label={k === 'github' ? 'GitHub' : k === 'linkedin' ? 'LinkedIn' : k === 'portfolio' ? 'Portfolio' : 'Email'}
              value={draft.links[k]}
              onChangeText={(v) => set({ links: { ...draft.links, [k]: v } })}
              placeholder={k === 'email' ? 'you@example.com' : 'https://...'}
              autoCapitalize="none"
              keyboardType={k === 'email' ? 'email-address' : 'url'}
            />
          </View>
        ))}
      </View>

      <SectionLabel n="06">Achievements</SectionLabel>
      <Field
        label="One per line"
        value={draft.achievementsText}
        onChangeText={(v) => set({ achievementsText: v })}
        placeholder={'Top 10 in Smart India Hackathon 2025\n500+ DSA problems on LeetCode'}
        multiline
      />
    </View>
  );
}

function RemoveButton({ onPress }: { onPress: () => void }) {
  return <Button title="Remove" small variant="ghost" icon={Trash2} style={{ alignSelf: 'flex-start' }} onPress={onPress} />;
}

// ---------------------------------------------------------------- reviews (side column)
const STATUS_LABEL: Record<ResumeReview['status'], string> = { open: 'Waiting for a reviewer', claimed: 'Being reviewed', submitted: 'Review ready', closed: 'Closed', cancelled: 'Cancelled' };

function ReviewsPanel({
  reviews,
  people,
  busy,
  act,
  openReview,
  saved,
}: {
  reviews: Reviews | null;
  people: Record<string, Person>;
  busy: string | null;
  act: ActFn;
  openReview: (id: string) => void;
  saved: boolean;
}) {
  const [note, setNote] = useState('');
  const [who, setWho] = useState('');
  const live = reviews?.mine.find((r) => ['open', 'claimed', 'submitted'].includes(r.status));
  const past = reviews?.mine.filter((r) => r !== live).slice(0, 3) ?? [];
  return (
    <>
      <Panel>
        <SectionLabel>Get a review</SectionLabel>
        {live ? (
          <MyReview review={live} people={people} busy={busy} act={act} />
        ) : (
          <>
            <Text style={[type.footnote, { color: c.sub }]}>
              A mentor or peer reads your resume and comments section by section. While the request is open, reviewers can read your resume even if it is private.
            </Text>
            <Field label="What should they look at?" value={note} onChangeText={setNote} placeholder="Applying for frontend roles. Is my projects section strong enough?" multiline maxLength={500} />
            <Field label="Ask someone specific (optional)" value={who} onChangeText={setWho} placeholder="@username" autoCapitalize="none" />
            <Button
              title="Request review"
              small
              disabled={!saved}
              loading={busy === 'request'}
              onPress={() =>
                act('request', () => requestResumeReview(note, who), 'Review requested.').then((ok) => {
                  if (ok) {
                    setNote('');
                    setWho('');
                  }
                })
              }
            />
            {!saved ? <Text style={[type.caption, { color: c.sub }]}>Save your resume first.</Text> : null}
          </>
        )}
        {past.map((r) => (
          <MyReview key={r.id} review={r} people={people} busy={busy} act={act} compact />
        ))}
      </Panel>

      <Panel>
        <SectionLabel>Review for others</SectionLabel>
        <Text style={[type.footnote, { color: c.sub }]}>Give honest, specific feedback. If they mark it helpful you earn +15 Rep (up to 3 a day).</Text>
        {(reviews?.doing ?? []).filter((r) => r.status === 'claimed' || r.status === 'submitted').map((r) => (
          <ReviewRow key={r.id} r={r} who={people[r.userId]} label={r.status === 'claimed' ? 'Continue' : 'View'} onPress={() => openReview(r.id)} />
        ))}
        {(reviews?.open ?? []).slice(0, 8).map((r) => (
          <ReviewRow
            key={r.id}
            r={r}
            who={people[r.userId]}
            label="Review"
            loading={busy === 'claim' + r.id}
            onPress={() => act('claim' + r.id, () => claimResumeReview(r.id)).then((ok) => ok && openReview(r.id))}
          />
        ))}
        {reviews && !reviews.open.length && !reviews.doing.some((r) => r.status === 'claimed') ? (
          <Text style={[type.footnote, { color: c.sub }]}>No open review requests right now.</Text>
        ) : null}
      </Panel>
    </>
  );
}

function ReviewRow({ r, who, label, onPress, loading }: { r: ResumeReview; who?: Person; label: string; onPress: () => void; loading?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
          {who ? `@${who.username}` : 'Member'}
        </Text>
        <Text style={[type.footnote, { color: c.sub }]} numberOfLines={2}>
          {r.note || 'General review'} · {timeAgo(r.createdAt)}
        </Text>
      </View>
      <Button title={label} small variant="secondary" loading={loading} onPress={onPress} />
    </View>
  );
}

function MyReview({ review, people, busy, act, compact }: { review: ResumeReview; people: Record<string, Person>; busy: string | null; act: ActFn; compact?: boolean }) {
  const { showToast } = useStore();
  const [comments, setComments] = useState<ReviewComment[] | null>(null);
  const [show, setShow] = useState(!compact);
  const reviewer = review.reviewerId ? people[review.reviewerId] : undefined;
  const fetch = useCallback(() => {
    loadReviewComments(review.id).then(setComments).catch(() => setComments([]));
  }, [review.id]);
  useFocusEffect(useCallback(() => {
    if (show) fetch();
  }, [show, fetch]));
  const grouped = ([...SECTIONS, 'general'] as Section[]).map((s) => ({ s, list: (comments ?? []).filter((x) => x.section === s) })).filter((g) => g.list.length);
  return (
    <View style={{ gap: 8, borderTopWidth: compact ? 0.5 : 0, borderTopColor: c.bd, paddingTop: compact ? 10 : 0 }}>
      <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button">
        <Text style={[type.bodyMedium, { color: c.tx }]}>
          {STATUS_LABEL[review.status]}
          {reviewer ? ` · @${reviewer.username}` : ''}
        </Text>
        <Text style={[type.footnote, { color: c.sub }]} numberOfLines={2}>
          {review.note || 'General review'} · asked {timeAgo(review.createdAt)} ago
          {review.status === 'closed' ? (review.helpful ? ' · marked helpful' : ' · closed') : ''}
        </Text>
      </Pressable>
      {show && comments ? (
        grouped.length ? (
          grouped.map((g) => (
            <View key={g.s} style={{ gap: 4 }}>
              <MonoLabel>{SECTION_LABEL[g.s]}</MonoLabel>
              {g.list.map((x) => (
                <Text key={x.id} style={[type.callout, { color: c.tx }]}>
                  {x.body}
                  <Text style={[type.caption, { color: c.sub }]}>  {people[x.authorId]?.username ? `@${people[x.authorId].username}` : ''}</Text>
                </Text>
              ))}
            </View>
          ))
        ) : (
          <Text style={[type.footnote, { color: c.sub }]}>{review.status === 'open' ? 'Waiting for someone to pick it up.' : 'No comments yet.'}</Text>
        )
      ) : null}
      {!compact && review.status === 'submitted' ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button
            title="Helpful, close"
            small
            loading={busy === 'close'}
            onPress={() =>
              act('close', async () => {
                const rewarded = await closeResumeReview(review.id, true);
                showToast(rewarded ? 'Thanks. Your reviewer earned +15 Rep.' : 'Review closed. Thanks for the feedback.');
              })
            }
          />
          <Button title="Close" small variant="secondary" loading={busy === 'close0'} onPress={() => act('close0', () => closeResumeReview(review.id, false), 'Review closed.')} />
        </View>
      ) : null}
      {!compact && (review.status === 'open' || review.status === 'claimed') ? (
        <Button title="Cancel request" small variant="ghost" loading={busy === 'cancel'} style={{ alignSelf: 'flex-start' }} onPress={() => act('cancel', () => cancelResumeReview(review.id), 'Request cancelled.')} />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- reviewer workspace
function ReviewWorkspace({ review, people, onBack, reload }: { review: ResumeReview; people: Record<string, Person>; onBack: () => void; reload: () => void }) {
  const me = useMe();
  const [resume, setResume] = useState<Resume | null | undefined>(undefined);
  const [projects, setProjects] = useState<ShipyardProject[]>([]);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [section, setSection] = useState<Section>('summary');
  const [body, setBody] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const owner = people[review.userId];
  const fetch = useCallback(() => {
    Promise.all([loadResume(review.userId), loadShipyardProjects(review.userId), loadReviewComments(review.id)])
      .then(([r, p, cm]) => {
        setResume(r);
        setProjects(p);
        setComments(cm);
      })
      .catch((e) => setErr(errMsg(e)));
  }, [review.userId, review.id]);
  useFocusEffect(fetch);
  const { busy, act } = useAct(() => {
    fetch();
    reload();
  });
  const mineReviewing = review.reviewerId === me.id && review.status === 'claimed';
  const counts: Partial<Record<Section, number>> = {};
  for (const x of comments) counts[x.section] = (counts[x.section] ?? 0) + 1;
  const side = (
    <Panel>
      <SectionLabel>Your comments</SectionLabel>
      {comments.length ? (
        comments.map((x) => (
          <View key={x.id} style={{ gap: 2 }}>
            <MonoLabel>{SECTION_LABEL[x.section]}</MonoLabel>
            <Text style={[type.callout, { color: c.tx }]}>{x.body}</Text>
          </View>
        ))
      ) : (
        <Text style={[type.footnote, { color: c.sub }]}>No comments yet. Pick a section, write what to change and why.</Text>
      )}
      {mineReviewing ? (
        <>
          <Choice options={[...SECTIONS, 'general' as const].map((s) => ({ value: s as Section, label: SECTION_LABEL[s as Section] }))} value={section} onChange={setSection} />
          <Field label={`Comment on ${SECTION_LABEL[section]}`} value={body} onChangeText={setBody} multiline maxLength={1500} placeholder="Be specific: what to change, and why it matters to a recruiter." />
          <Button
            title="Add comment"
            small
            disabled={!body.trim()}
            loading={busy === 'comment'}
            onPress={() => act('comment', () => commentResumeReview(review.id, section, body)).then((ok) => ok && setBody(''))}
          />
          <Button title="Submit review" small variant="accent" disabled={!comments.length} loading={busy === 'submit'} onPress={() => act('submit', () => submitResumeReview(review.id), 'Review sent.').then((ok) => ok && onBack())} />
          <Button title="Hand it back" small variant="ghost" loading={busy === 'release'} onPress={() => act('release', () => cancelResumeReview(review.id), 'Handed back to the community.').then((ok) => ok && onBack())} />
        </>
      ) : null}
    </Panel>
  );
  return (
    <CareerPage title="Reviewing" accent={owner ? `@${owner.username}` : 'a resume'} side={side}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Back to my resume" small variant="secondary" icon={Pencil} onPress={onBack} />
      </View>
      {review.note ? (
        <Panel>
          <MonoLabel>They asked</MonoLabel>
          <Text style={[type.body, { color: c.tx }]}>{review.note}</Text>
        </Panel>
      ) : null}
      <ErrorLine text={err} />
      {resume === undefined ? <ActivityIndicator color={c.sub} /> : null}
      {resume === null ? <EmptyNote title="Resume not available" body="This request is no longer open to you." /> : null}
      {resume ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon as={Eye} size={16} color={c.sub} />
            <Text style={[type.footnote, { color: c.sub }]}>Shared with you for this review only.</Text>
          </View>
          <ResumeDoc name={owner?.name ?? 'Member'} username={owner?.username ?? ''} resume={resume} shipyard={projects} comments={counts} />
        </>
      ) : null}
    </CareerPage>
  );
}
