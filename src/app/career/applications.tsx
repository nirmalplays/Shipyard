// Application tracker: a private board (Saved, Applied, OA / Test, Interview, Offer, Not this time) with company, role,
// link, dates, notes, next step and a reminder date (a notification arrives that morning). Imports "I applied"
// opportunities when that feature exists. Rows are private to their owner (RLS).
import { useFocusEffect } from 'expo-router';
import { ChevronLeft, ChevronRight, ExternalLink, Plus } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { CareerPage, Choice, dayLabel, EmptyNote, ErrorLine, Field, Hero, HeroButton, Panel, SectionLabel, Stat, useAct } from '../../components/CareerCards';
import { Button, Icon, MonoLabel, timeAgo, useWide } from '../../components/ui';
import {
  Application,
  deleteApplication,
  errMsg,
  importOpportunityApplies,
  isoDay,
  loadApplications,
  moveApplication,
  saveApplication,
  Stage,
  STAGE_LABEL,
  STAGES,
  weeklyStats,
} from '../../data/career';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, type, weight } from '../../theme/tokens';

interface Form {
  id?: string;
  company: string;
  role: string;
  link: string;
  stage: Stage;
  appliedOn: string;
  nextStep: string;
  remindOn: string;
  notes: string;
}
const blank = (stage: Stage = 'saved'): Form => ({ company: '', role: '', link: '', stage, appliedOn: '', nextStep: '', remindOn: '', notes: '' });

export default function Applications() {
  const { mode, showToast } = useStore();
  const wide = useWide();
  const [apps, setApps] = useState<Application[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [view, setView] = useState<'board' | 'list'>('board');
  const [filter, setFilter] = useState<Stage | 'all'>('all');
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    loadApplications()
      .then((a) => {
        setApps(a);
        setErr(null);
        setNow(Date.now());
      })
      .catch((e) => setErr(errMsg(e)));
  }, [mode]);
  useFocusEffect(load);
  const { busy, act } = useAct(load);

  const stats = weeklyStats(apps ?? [], now);
  const edit = (a: Application) =>
    setForm({ id: a.id, company: a.company, role: a.role, link: a.link, stage: a.stage, appliedOn: a.appliedOn ?? '', nextStep: a.nextStep, remindOn: a.remindOn ?? '', notes: a.notes });
  const move = (a: Application, dir: -1 | 1) => {
    const i = STAGES.indexOf(a.stage) + dir;
    if (i < 0 || i >= STAGES.length) return;
    act('m' + a.id, () => moveApplication(a.id, STAGES[i]));
  };
  const runImport = async () => {
    await act('import', async () => {
      const r = await importOpportunityApplies(apps ?? []);
      showToast(!r.available ? 'Importing from Opportunities isn’t available yet.' : r.added ? `Imported ${r.added} application${r.added === 1 ? '' : 's'}.` : 'Everything you applied to is already here.');
    });
  };

  const formEl = form ? (
    <AppForm form={form} setForm={setForm} busy={busy} onSave={() => act('save', () => saveApplication({ ...form, appliedOn: form.appliedOn || null, remindOn: form.remindOn || null }), form.id ? 'Saved.' : 'Added.').then((ok) => ok && setForm(null))} onDelete={form.id ? () => act('del', () => deleteApplication(form.id!), 'Removed.').then((ok) => ok && setForm(null)) : undefined} />
  ) : null;
  const side = (
    <>
      {formEl && wide ? (
        formEl
      ) : (
        <Panel>
          <SectionLabel>Tips</SectionLabel>
          <Text style={[type.footnote, { color: c.sub }]}>Set a reminder date on anything you&apos;re waiting on. You get a notification that morning, and it shows on your Career overview.</Text>
          <Text style={[type.footnote, { color: c.sub }]}>Most offers come after a lot of &quot;not this time&quot;. Keep the pipeline moving: a few good applications every week beats a burst once a month.</Text>
        </Panel>
      )}
    </>
  );

  const shown = (apps ?? []).filter((a) => filter === 'all' || a.stage === filter);
  return (
    <CareerPage title="Your" accent="pipeline." side={side}>
      <ErrorLine text={err} />
      <Hero label="Last 7 days">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
          <Stat light label="Applied" value={stats.appliedThisWeek} />
          <Stat light label="Moved forward" value={stats.movedThisWeek} />
          <Stat light label="OA + interviews" value={stats.interviews} />
          <Stat light label="Offers" value={stats.offers} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <HeroButton title="Add application" onPress={() => setForm(blank('applied'))} />
          <HeroButton ghost title="Import from Opportunities" loading={busy === 'import'} onPress={runImport} />
        </View>
      </Hero>

      {formEl && !wide ? formEl : null}
      {!apps && !err ? <ActivityIndicator color={c.sub} /> : null}
      {apps && !apps.length ? (
        <EmptyNote title="Nothing tracked yet" body="Add the roles you've applied to (or saved to apply later). Only you can see this board.">
          <Button title="Add application" small icon={Plus} onPress={() => setForm(blank('applied'))} />
        </EmptyNote>
      ) : null}
      {apps && apps.length ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Choice
              options={[
                { value: 'board', label: 'Board' },
                { value: 'list', label: 'List' },
              ]}
              value={view}
              onChange={setView}
            />
            {view === 'list' ? (
              <Choice options={[{ value: 'all' as const, label: 'All' }, ...STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))]} value={filter} onChange={setFilter} />
            ) : null}
          </View>
          {view === 'board' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 10, paddingBottom: 6 }}>
              {STAGES.map((s) => {
                const col = apps.filter((a) => a.stage === s);
                return (
                  <View key={s} style={{ width: wide ? 230 : 260, gap: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <MonoLabel>{STAGE_LABEL[s]}</MonoLabel>
                      <Text style={[type.caption, { color: c.sub }]}>{col.length}</Text>
                    </View>
                    {col.map((a) => (
                      <AppCard key={a.id} a={a} busy={busy === 'm' + a.id} onEdit={() => edit(a)} onMove={(d) => move(a, d)} />
                    ))}
                    <Pressable
                      onPress={() => {
                        haptic('tick');
                        setForm(blank(s));
                      }}
                      accessibilityRole="button"
                      style={{ height: 36, borderRadius: 12, borderWidth: 0.5, borderStyle: 'dashed', borderColor: c.bd, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={[type.footnote, { color: c.sub }]}>+ Add</Text>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          ) : (
            <View style={{ gap: 8 }}>
              {shown.map((a) => (
                <AppCard key={a.id} a={a} busy={busy === 'm' + a.id} onEdit={() => edit(a)} onMove={(d) => move(a, d)} row />
              ))}
              {!shown.length ? <Text style={[type.footnote, { color: c.sub }]}>Nothing in {filter === 'all' ? 'your tracker' : STAGE_LABEL[filter as Stage]}.</Text> : null}
            </View>
          )}
        </>
      ) : null}
    </CareerPage>
  );
}

function AppCard({ a, busy, onEdit, onMove, row }: { a: Application; busy: boolean; onEdit: () => void; onMove: (d: -1 | 1) => void; row?: boolean }) {
  const [today] = useState(() => isoDay(Date.now()));
  const i = STAGES.indexOf(a.stage);
  const due = a.remindOn && a.remindOn <= today && a.stage !== 'offer' && a.stage !== 'rejected';
  return (
    <View style={{ borderRadius: 14, borderWidth: 0.5, borderColor: due ? c.ac : c.bd, backgroundColor: c.s1, padding: 12, gap: 4, opacity: busy ? 0.6 : 1 }}>
      <Pressable
        onPress={() => {
          haptic('tick');
          onEdit();
        }}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${a.company}`}
        style={{ gap: 4 }}
      >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={[type.bodyMedium, { color: c.tx, flex: 1 }]} numberOfLines={1}>
          {a.company}
        </Text>
        {row ? <Text style={[type.caption, { color: c.sub }]}>{STAGE_LABEL[a.stage]}</Text> : null}
      </View>
      {a.role ? (
        <Text style={[type.footnote, { color: c.tx }]} numberOfLines={1}>
          {a.role}
        </Text>
      ) : null}
      <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
        {[a.appliedOn ? `Applied ${dayLabel(a.appliedOn)}` : `Added ${timeAgo(a.createdAt)} ago`, a.source === 'opportunity' ? 'from Opportunities' : ''].filter(Boolean).join(' · ')}
      </Text>
      {a.nextStep || a.remindOn ? (
        <Text style={[type.caption, { color: due ? c.ac : c.sub }]} numberOfLines={2}>
          {a.nextStep || 'Follow up'}
          {a.remindOn ? ` · ${due ? 'due' : 'on'} ${dayLabel(a.remindOn)}` : ''}
        </Text>
      ) : null}
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
        <MoveButton icon={ChevronLeft} label="Move back" disabled={i === 0} onPress={() => onMove(-1)} />
        <MoveButton icon={ChevronRight} label="Move forward" disabled={i === STAGES.length - 1} onPress={() => onMove(1)} />
        <View style={{ flex: 1 }} />
        {a.link ? (
          <Pressable onPress={() => Linking.openURL(a.link)} hitSlop={8} accessibilityRole="link" accessibilityLabel="Open job link">
            <Icon as={ExternalLink} size={16} color={c.sub} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function MoveButton({ icon, label, disabled, onPress }: { icon: typeof ChevronLeft; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic('tap');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 0.5, borderColor: c.bd, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}
    >
      <Icon as={icon} size={16} color={c.tx} />
    </Pressable>
  );
}

function AppForm({ form, setForm, busy, onSave, onDelete }: { form: Form; setForm: (f: Form | null) => void; busy: string | null; onSave: () => void; onDelete?: () => void }) {
  const set = (p: Partial<Form>) => setForm({ ...form, ...p });
  return (
    <Panel>
      <SectionLabel>{form.id ? 'Edit application' : 'New application'}</SectionLabel>
      <Field label="Company" value={form.company} onChangeText={(v) => set({ company: v })} placeholder="Zoho" maxLength={100} />
      <Field label="Role" value={form.role} onChangeText={(v) => set({ role: v })} placeholder="Software Engineer, Fresher" maxLength={120} />
      <Field label="Job link" value={form.link} onChangeText={(v) => set({ link: v })} placeholder="https://..." autoCapitalize="none" keyboardType="url" />
      <Choice label="Stage" options={STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))} value={form.stage} onChange={(v) => set({ stage: v })} />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Field grow label="Applied on" value={form.appliedOn} onChangeText={(v) => set({ appliedOn: v })} placeholder="YYYY-MM-DD" />
        <Field grow label="Remind me on" value={form.remindOn} onChangeText={(v) => set({ remindOn: v })} placeholder="YYYY-MM-DD" />
      </View>
      <Field label="Next step" value={form.nextStep} onChangeText={(v) => set({ nextStep: v })} placeholder="Email the recruiter if no reply" maxLength={200} />
      <Field label="Notes" value={form.notes} onChangeText={(v) => set({ notes: v })} multiline maxLength={2000} placeholder="Who you talked to, what they asked, salary range..." />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Button title={form.id ? 'Save' : 'Add'} small disabled={!form.company.trim()} loading={busy === 'save'} onPress={onSave} />
        <Button title="Cancel" small variant="secondary" onPress={() => setForm(null)} />
        {onDelete ? <Button title="Delete" small variant="danger" loading={busy === 'del'} onPress={onDelete} /> : null}
      </View>
      <Text style={[type.caption, { color: c.sub, ...weight(400) }]}>Only you can see your applications.</Text>
    </Panel>
  );
}

