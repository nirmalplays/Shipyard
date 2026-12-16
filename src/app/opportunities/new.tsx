// Post (or edit, with ?edit=<id>) an opportunity. Anyone can post; the server validates, rate-limits (5 a day, accounts
// 24 h+ old) and runs the scam rules. Risky posts are held for review and only the poster and admins can see them.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, Chip, Columns, Empty, Header, Input, MonoLabel, Screen, useWide, Wrap } from '../../components/ui';
import {
  loadOpportunity,
  postOpportunity,
  TYPE_LABEL,
  type CompUnit,
  type Experience,
  type OppType,
  type WorkMode,
} from '../../data/opportunities';
import { STACKS } from '../../data/seed';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

const TYPES: OppType[] = ['job', 'internship', 'gig', 'hackathon', 'hiring_hackathon', 'bounty'];
const UNITS: CompUnit[] = ['month', 'year', 'hour', 'project', 'prize'];
const EXPERIENCE: [Experience, string][] = [
  ['any', 'Any'],
  ['fresher', 'Fresher'],
  ['junior', '0-2 yrs'],
  ['mid', '2-5 yrs'],
  ['senior', '5+ yrs'],
];

/** "2026-12-24" → ISO at 23:59 IST; "" → null; anything else → undefined (invalid). */
function dateToIso(s: string, endOfDay = true): string | null | undefined {
  const v = s.trim();
  if (!v) return null;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!m) return undefined;
  const time = m[4] ? `${m[4]}:${m[5]}:00` : endOfDay ? '23:59:00' : '09:00:00';
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${time}+05:30`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
const isoToDate = (ts: number | null) => {
  if (!ts) return '';
  const d = new Date(ts + 5.5 * 3600_000);
  return d.toISOString().slice(0, 10);
};
const num = (s: string) => {
  const v = s.replace(/[,\s₹$€]/g, '');
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : NaN;
};

export default function NewOpportunity() {
  const { edit, type: preType } = useLocalSearchParams<{ edit?: string; type?: string }>();
  const { mode } = useStore();
  const wide = useWide();
  const [kind, setKind] = useState<OppType>(preType === 'hackathon' || preType === 'hiring_hackathon' ? preType : 'internship');
  const [title, setTitle] = useState('');
  const [org, setOrg] = useState('');
  const [site, setSite] = useState('');
  const [desc, setDesc] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [extraSkill, setExtraSkill] = useState('');
  const [workMode, setWorkMode] = useState<WorkMode>('remote');
  const [city, setCity] = useState('');
  const [exp, setExp] = useState<Experience>('fresher');
  const [unpaid, setUnpaid] = useState(false);
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [currency, setCurrency] = useState<'INR' | 'USD' | 'EUR'>('INR');
  const [unit, setUnit] = useState<CompUnit>('month');
  const [applyUrl, setApplyUrl] = useState('');
  const [applyEmail, setApplyEmail] = useState('');
  const [deadline, setDeadline] = useState('');
  const [starts, setStarts] = useState('');
  const [ends, setEnds] = useState('');
  const [teamMin, setTeamMin] = useState('1');
  const [teamMax, setTeamMax] = useState('4');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(!!edit);

  useEffect(() => {
    if (!edit || mode !== 'cloud') return;
    loadOpportunity(edit)
      .then((o) => {
        if (o) {
          setKind(o.type);
          setTitle(o.title);
          setOrg(o.orgName);
          setSite(o.orgWebsite ?? '');
          setDesc(o.description);
          setSkills(o.skills);
          setWorkMode(o.workMode);
          setCity(o.city);
          setExp(o.experience);
          setUnpaid(!o.isPaid);
          setMin(o.compMin != null ? String(o.compMin) : '');
          setMax(o.compMax != null ? String(o.compMax) : '');
          setCurrency(o.currency);
          setUnit(o.compUnit ?? 'month');
          setApplyUrl(o.applyUrl ?? '');
          setApplyEmail(o.applyEmail ?? '');
          setDeadline(isoToDate(o.deadline));
          setStarts(isoToDate(o.startsAt));
          setEnds(isoToDate(o.endsAt));
          setTeamMin(o.teamMin != null ? String(o.teamMin) : '1');
          setTeamMax(o.teamMax != null ? String(o.teamMax) : '4');
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingEdit(false));
  }, [edit, mode]);

  const hack = kind === 'hackathon' || kind === 'hiring_hackathon';
  const toggleSkill = (s: string) => {
    haptic('tick');
    setSkills(skills.includes(s) ? skills.filter((x) => x !== s) : skills.length >= 12 ? skills : [...skills, s]);
  };
  const addExtra = () => {
    const parts = extraSkill
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    setSkills([...new Set([...skills, ...parts])].slice(0, 12));
    setExtraSkill('');
  };

  const submit = async () => {
    setError(null);
    const lo = unpaid ? null : num(min);
    const hi = unpaid ? null : num(max);
    if (Number.isNaN(lo) || Number.isNaN(hi)) return setError('Pay must be a number, like 15000.');
    const dl = dateToIso(deadline);
    const st = hack ? dateToIso(starts, false) : null;
    const en = hack ? dateToIso(ends) : null;
    if (dl === undefined || st === undefined || en === undefined) return setError('Dates look like 2026-12-24 (year-month-day).');
    const url = applyUrl.trim() ? (/^https?:\/\//i.test(applyUrl.trim()) ? applyUrl.trim() : `https://${applyUrl.trim()}`) : null;
    const web = site.trim() ? (/^https?:\/\//i.test(site.trim()) ? site.trim() : `https://${site.trim()}`) : null;
    setBusy(true);
    try {
      const r = await postOpportunity(
        {
          type: kind,
          title: title.trim(),
          org_name: org.trim(),
          org_website: web,
          description: desc.trim(),
          skills,
          city: city.trim(),
          work_mode: workMode,
          comp_min: lo,
          comp_max: hi,
          currency,
          comp_unit: lo != null || hi != null ? (hack ? 'prize' : unit) : null,
          unpaid,
          experience: exp,
          apply_url: url,
          apply_email: applyEmail.trim() || null,
          deadline: dl,
          starts_at: st,
          ends_at: en,
          team_min: hack ? num(teamMin) : null,
          team_max: hack ? num(teamMax) : null,
        },
        edit,
      );
      haptic(r.status === 'review' ? 'warning' : 'success');
      router.replace(`/opportunities/${r.id}`);
    } catch (e) {
      haptic('error');
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  if (mode !== 'cloud') {
    return (
      <Screen>
        <Header title="Post an opportunity" back />
        <Empty title="Posting needs an account" body="Sign up to post jobs, gigs, hackathons and bounties." />
      </Screen>
    );
  }

  const label = (t: string) => <MonoLabel style={{ marginTop: 6 }}>{t}</MonoLabel>;

  const form = (
    <View style={{ gap: 12 }}>
      {label('Type')}
      <Wrap gap={6}>
        {TYPES.map((t) => (
          <Chip key={t} label={TYPE_LABEL[t]} selected={kind === t} onPress={() => setKind(t)} />
        ))}
      </Wrap>
      <Input label="Title" value={title} onChangeText={setTitle} maxLength={120} placeholder={hack ? 'e.g. Build for Bharat: 48 h AI hackathon' : 'e.g. Frontend intern (React)'} />
      <Input label="Company, college or club" value={org} onChangeText={setOrg} maxLength={80} placeholder="Who is offering this" />
      <Input label="Website (optional)" value={site} onChangeText={setSite} autoCapitalize="none" keyboardType="url" placeholder="https://yourcompany.com" />
      <Input
        label="Description"
        value={desc}
        onChangeText={setDesc}
        multiline
        maxLength={5000}
        style={{ minHeight: 140, textAlignVertical: 'top' }}
        placeholder={hack ? 'Theme, rules, prizes, judging, who can join.' : 'What they will do, who you want, the selection process.'}
      />

      {label('Skills')}
      <Wrap gap={6}>
        {[...new Set([...STACKS, ...skills])].map((s) => (
          <Chip key={s} label={s} selected={skills.includes(s)} onPress={() => toggleSkill(s)} />
        ))}
      </Wrap>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Input value={extraSkill} onChangeText={setExtraSkill} onSubmitEditing={addExtra} placeholder="Other skills, comma separated" />
        </View>
        <Button title="Add" small variant="secondary" onPress={addExtra} />
      </View>

      {label('Where')}
      <Wrap gap={6}>
        {(['remote', 'hybrid', 'onsite'] as const).map((m) => (
          <Chip key={m} label={m === 'onsite' ? 'On-site' : m[0].toUpperCase() + m.slice(1)} selected={workMode === m} onPress={() => setWorkMode(m)} />
        ))}
      </Wrap>
      <Input value={city} onChangeText={setCity} maxLength={60} placeholder={workMode === 'remote' ? 'City (optional)' : 'City'} />

      {!hack ? (
        <>
          {label('Experience')}
          <Wrap gap={6}>
            {EXPERIENCE.map(([k, l]) => (
              <Chip key={k} label={l} selected={exp === k} onPress={() => setExp(k)} />
            ))}
          </Wrap>
        </>
      ) : null}

      {label(hack ? 'Prizes (optional)' : kind === 'internship' ? 'Stipend' : 'Pay')}
      {!hack ? (
        <Wrap gap={6}>
          <Chip label="Paid" selected={!unpaid} onPress={() => setUnpaid(false)} />
          <Chip label="Unpaid" selected={unpaid} onPress={() => setUnpaid(true)} />
        </Wrap>
      ) : null}
      {!unpaid ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input value={min} onChangeText={setMin} keyboardType="numeric" placeholder={hack ? 'Total prize' : 'From'} />
            </View>
            {!hack ? (
              <View style={{ flex: 1 }}>
                <Input value={max} onChangeText={setMax} keyboardType="numeric" placeholder="To" />
              </View>
            ) : null}
          </View>
          <Wrap gap={6}>
            {(['INR', 'USD', 'EUR'] as const).map((cur) => (
              <Chip key={cur} label={cur} selected={currency === cur} onPress={() => setCurrency(cur)} />
            ))}
            <View style={{ width: 8 }} />
            {(hack ? (['prize'] as CompUnit[]) : UNITS.filter((u) => u !== 'prize' || kind === 'bounty')).map((u) => (
              <Chip key={u} label={u === 'prize' ? 'Prize' : `per ${u}`} selected={(hack ? 'prize' : unit) === u} onPress={() => setUnit(u)} />
            ))}
          </Wrap>
        </>
      ) : null}

      {hack ? (
        <>
          {label('Dates (IST)')}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input label="Starts" value={starts} onChangeText={setStarts} placeholder="2026-12-20" autoCapitalize="none" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label="Ends" value={ends} onChangeText={setEnds} placeholder="2026-12-22" autoCapitalize="none" />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input label="Min team" value={teamMin} onChangeText={setTeamMin} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label="Max team" value={teamMax} onChangeText={setTeamMax} keyboardType="numeric" />
            </View>
          </View>
        </>
      ) : null}
      <Input
        label={hack ? 'Registration closes (optional)' : 'Apply by (optional, max 30 days live)'}
        value={deadline}
        onChangeText={setDeadline}
        placeholder="2026-12-24"
        autoCapitalize="none"
      />

      {label('How to apply')}
      <Input value={applyUrl} onChangeText={setApplyUrl} autoCapitalize="none" keyboardType="url" placeholder="Apply link: https://…" />
      <Input value={applyEmail} onChangeText={setApplyEmail} autoCapitalize="none" keyboardType="email-address" placeholder="or apply email: jobs@yourcompany.com" />

      {error ? <Text style={[type.footnote, { color: c.danger }]}>{error}</Text> : null}
      <Button title={edit ? 'Save changes' : 'Post opportunity'} loading={busy} disabled={loadingEdit} onPress={submit} />
      <Pressable onPress={() => router.push('/guidelines' as never)} accessibilityRole="link">
        <Text style={[type.caption, { color: c.sub, textAlign: 'center' }]}>By posting you agree to the community guidelines. Posts that ask applicants for money are removed and the poster is banned.</Text>
      </Pressable>
    </View>
  );

  const rules = (
    <View style={{ borderRadius: 22, padding: 18, backgroundColor: sig.violet, gap: 10 }}>
      <MonoLabel color={sig.onVioletSub}>Posting rules</MonoLabel>
      <Text style={{ fontSize: 22, lineHeight: 27, letterSpacing: -0.5, color: '#FFFFFF', ...weight(400) }}>Free to post. Free to apply. Always.</Text>
      {[
        'Never ask applicants for a fee, deposit or payment of any kind.',
        'Keep contact on a real link or a company email, not Telegram or WhatsApp.',
        'Show the real pay or stipend range, or say it is unpaid.',
        'Posts that trip our safety checks wait for a moderator before anyone else sees them.',
        '5 posts a day. Posts close after 30 days or at the deadline.',
      ].map((t, i) => (
        <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
          <Text style={{ fontFamily: mono, fontSize: 12, color: sig.onVioletSub }}>0{i + 1}</Text>
          <Text style={[type.callout, { color: '#FFFFFF', flex: 1 }]}>{t}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <Screen width={1200}>
      <Header title={edit ? 'Edit opportunity' : 'Post an opportunity'} back />
      {wide ? <Columns main={form} right={rules} /> : (
        <>
          {rules}
          {form}
        </>
      )}
    </Screen>
  );
}
