// Shared building blocks for the Career toolkit screens (src/app/career*.tsx): page shell with the career tab row,
// the violet hero, stats, form fields, choice pills, rating input and the busy/act helper.
import { router, usePathname } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { ChevronLeft } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, TextInputProps, View, ViewStyle, StyleProp } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { errMsg, Resume, Section, ShipyardProject } from '../data/career';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';
import { AccentTitle, Icon, MonoLabel, PressableScale, useWide } from './ui';

export const CAREER_TABS = [
  { href: '/career', label: 'Overview' },
  { href: '/career/resume', label: 'Resume' },
  { href: '/career/applications', label: 'Applications' },
  { href: '/career/interviews', label: 'Mock interviews' },
  { href: '/career/vault', label: 'Vault' },
  { href: '/career/referrals', label: 'Referrals' },
] as const;

/** Horizontal tab row linking the six career pages. */
export function CareerTabs() {
  const path = usePathname();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ flexGrow: 0 }}>
      {CAREER_TABS.map((tab) => {
        const on = path === tab.href;
        return (
          <Pressable
            key={tab.href}
            onPress={() => {
              haptic('tick');
              if (!on) router.replace(tab.href);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? c.tx : 'transparent', borderWidth: on ? 0 : 0.5, borderColor: c.bd }}
          >
            <Text style={[type.footnote, on ? weight(500) : null, { color: on ? c.bg : c.tx }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Page shell: back + title, the career tabs, then content. On desktop the content fills the width with an optional
 * side column (no empty gutters); on phones the side column stacks under the main content.
 */
export function CareerPage({ title, accent, children, side, tabs = true }: { title: string; accent: string; children: React.ReactNode; side?: React.ReactNode; tabs?: boolean }) {
  const wide = useWide();
  const { mode } = useStore();
  const pad = wide ? 32 : 16;
  const head = (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: -6 }}>
        <Pressable
          onPress={() => {
            haptic('tick');
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <MonoLabel>Career</MonoLabel>
      </View>
      <AccentTitle text={title} accent={accent} size={wide ? 38 : 32} />
      {tabs ? <CareerTabs /> : null}
    </View>
  );
  const body =
    mode !== 'cloud' ? (
      <View style={{ borderRadius: 18, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 6 }}>
        <Text style={[type.bodyMedium, { color: c.tx }]}>Needs an account</Text>
        <Text style={[type.callout, { color: c.sub }]}>
          Your resume, applications, mock interviews, the Vault and referrals are saved to your real account. Sign up with email or Google to use them.
        </Text>
      </View>
    ) : wide && side ? (
      <View style={{ flexDirection: 'row', gap: 28, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 0, gap: 18 }}>{children}</View>
        <View style={{ width: 340, gap: 18 }}>{side}</View>
      </View>
    ) : (
      <View style={{ gap: 18 }}>
        {children}
        {side}
      </View>
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 14, paddingBottom: 80, gap: 20 }}>
        {head}
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

/** The one violet hero card per screen. */
export function Hero({ label, children, style }: { label?: string; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ borderRadius: 28, padding: 20, backgroundColor: sig.violet, gap: 10 }, style]}>
      {label ? <MonoLabel color={sig.onVioletSub}>{label}</MonoLabel> : null}
      {children}
    </View>
  );
}

/** White pill button for use on the violet hero. */
export function HeroButton({ title, onPress, ghost, loading }: { title: string; onPress: () => void; ghost?: boolean; loading?: boolean }) {
  return (
    <PressableScale
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      disabled={loading}
      accessibilityRole="button"
      style={{
        height: 36,
        paddingHorizontal: 16,
        borderRadius: 18,
        justifyContent: 'center',
        backgroundColor: ghost ? 'transparent' : '#FFFFFF',
        borderWidth: ghost ? 1 : 0,
        borderColor: 'rgba(255,255,255,0.5)',
        opacity: loading ? 0.6 : 1,
      }}
    >
      <Text style={[type.footnote, weight(500), { color: ghost ? '#FFFFFF' : '#000000' }]}>{loading ? 'Working...' : title}</Text>
    </PressableScale>
  );
}

/** Big thin number with a mono label (stats). */
export function Stat({ label, value, hint, onPress, light }: { label: string; value: string | number; hint?: string; onPress?: () => void; light?: boolean }) {
  const inner = (
    <>
      <MonoLabel color={light ? sig.onVioletSub : c.sub}>{label}</MonoLabel>
      <Text style={{ fontSize: 30, lineHeight: 34, letterSpacing: -1, color: light ? '#FFFFFF' : c.tx, ...weight(300) }}>{value}</Text>
      {hint ? <Text style={[type.caption, { color: light ? sig.onVioletSub : c.sub }]}>{hint}</Text> : null}
    </>
  );
  const style: ViewStyle = { flex: 1, minWidth: 140, gap: 4, padding: light ? 0 : 14, borderRadius: 18, borderWidth: light ? 0 : 0.5, borderColor: c.bd };
  if (!onPress) return <View style={style}>{inner}</View>;
  return (
    <PressableScale
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      style={style}
      accessibilityRole="button"
    >
      {inner}
    </PressableScale>
  );
}

/** Numbered mono section label ("01 — Resume"). */
export function SectionLabel({ n, children, right }: { n?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <MonoLabel>
        {n ? `${n} — ` : ''}
        {children}
      </MonoLabel>
      {right}
    </View>
  );
}

/** Hairline card (no shadow). */
export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ borderRadius: 18, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, padding: 16, gap: 10 }, style]}>{children}</View>;
}

export type ActFn = (key: string, fn: () => Promise<unknown>, success?: string) => Promise<boolean>;

/** Labelled text field. `grow` lets it share a wrapping row with other fields. */
export function Field({ label, hint, multiline, style, grow, ...rest }: TextInputProps & { label: string; hint?: string; grow?: boolean }) {
  return (
    <View style={grow ? { gap: 6, flexGrow: 1, flexBasis: 160, minWidth: 140 } : { gap: 6 }}>
      <MonoLabel>{label}</MonoLabel>
      <TextInput
        placeholderTextColor={c.faint}
        multiline={multiline}
        style={[
          type.body,
          { backgroundColor: c.s2, borderRadius: 12, color: c.tx, paddingHorizontal: 14, paddingVertical: 11, minHeight: multiline ? 84 : undefined, textAlignVertical: multiline ? 'top' : 'center' },
          style,
        ]}
        {...rest}
      />
      {hint ? <Text style={[type.caption, { color: c.sub }]}>{hint}</Text> : null}
    </View>
  );
}

/** Single-choice pills. */
export function Choice<T extends string | number>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <MonoLabel>{label}</MonoLabel> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              onPress={() => {
                haptic('tick');
                onChange(o.value);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={{ height: 32, paddingHorizontal: 13, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? c.tx : 'transparent', borderWidth: on ? 0 : 0.5, borderColor: c.bd }}
            >
              <Text style={[type.footnote, { color: on ? c.bg : c.tx }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** 1-5 rating row (numbered dots, no stars/emoji). */
export function Rating({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <Text style={[type.callout, { color: c.tx, width: 140 }]}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3, 4, 5].map((n) => {
          const on = n <= value;
          return (
            <Pressable
              key={n}
              onPress={() => {
                haptic('tick');
                onChange(n);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${label} ${n} of 5`}
              style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ac : 'transparent', borderWidth: on ? 0 : 0.5, borderColor: c.bd }}
            >
              <Text style={[type.caption, { color: on ? '#FFFFFF' : c.sub }]}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Toggle row (switch drawn with views). */
export function Toggle({ label, body, value, onChange, disabled }: { label: string; body?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic('tap');
        onChange(!value);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.bodyMedium, { color: c.tx }]}>{label}</Text>
        {body ? <Text style={[type.footnote, { color: c.sub }]}>{body}</Text> : null}
      </View>
      <View style={{ width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: value ? c.ac : c.s2, alignItems: value ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' }} />
      </View>
    </Pressable>
  );
}

/** Small icon + text quick action tile. */
export function QuickAction({ icon, title, body, onPress }: { icon: LucideIcon; title: string; body: string; onPress: () => void }) {
  return (
    <PressableScale
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      accessibilityRole="button"
      style={{ flexGrow: 1, flexBasis: 220, borderRadius: 18, borderWidth: 0.5, borderColor: c.bd, padding: 14, gap: 8 }}
    >
      <Icon as={icon} size={20} color={c.ac} />
      <Text style={[type.bodyMedium, { color: c.tx }]}>{title}</Text>
      <Text style={[type.footnote, { color: c.sub }]}>{body}</Text>
    </PressableScale>
  );
}

/** Honest empty state with a next step. */
export function EmptyNote({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <View style={{ borderRadius: 18, borderWidth: 0.5, borderStyle: 'dashed', borderColor: c.bd, padding: 18, gap: 6 }}>
      <Text style={[type.bodyMedium, { color: c.tx }]}>{title}</Text>
      <Text style={[type.callout, { color: c.sub }]}>{body}</Text>
      {children ? <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>{children}</View> : null}
    </View>
  );
}

export function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return <Text style={[type.footnote, { color: c.danger }]}>{text}</Text>;
}

/** Busy-key + run-an-RPC helper: haptics, toast on error, reload on success. */
export function useAct(reload: () => void) {
  const { showToast } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  /** Runs fn; resolves true on success, false on error (already toasted). */
  const act = async (key: string, fn: () => Promise<unknown>, success?: string): Promise<boolean> => {
    setBusy(key);
    try {
      await fn();
      haptic('success');
      if (success) showToast(success);
      reload();
      return true;
    } catch (e) {
      haptic('error');
      showToast(errMsg(e));
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, act };
}

/**
 * The resume as a clean document (always paper-white with ink text, so it reads and prints like a real resume).
 * `nativeID="resume-print"` lets the web print helper copy exactly this block.
 */
export function ResumeDoc({ name, username, resume, shipyard, comments }: { name: string; username: string; resume: Resume; shipyard: ShipyardProject[]; comments?: Partial<Record<Section, number>> }) {
  const included = shipyard.filter((p) => resume.projectIds.includes(p.id));
  const links = Object.entries(resume.links).filter(([, v]) => !!v && String(v).trim());
  const h = (s: Section, label: string) => <DocHeading n={comments?.[s] ?? 0}>{label}</DocHeading>;
  const exp = resume.experience.filter((e) => e.title.trim() || e.org.trim());
  const projects = resume.projects.filter((p) => p.title?.trim());
  const edu = resume.education.filter((e) => e.school?.trim());
  const ach = resume.achievements.filter((a) => a.trim());
  return (
    <View nativeID="resume-print" style={{ backgroundColor: '#FFFFFF', borderRadius: 6, padding: 28, borderWidth: 0.5, borderColor: RULE }}>
      <Text style={{ fontSize: 28, lineHeight: 32, letterSpacing: -0.8, color: INK, ...weight(500) }}>{name}</Text>
      {resume.headline ? <Text style={[type.body, { color: INK, marginTop: 4 }]}>{resume.headline}</Text> : null}
      <Text style={[type.footnote, { color: MUTED, marginTop: 4 }]}>
        @{username}
        {links.map(([k, v]) => `  ·  ${k === 'email' ? '' : k + ': '}${String(v).replace(/^https?:\/\//, '')}`).join('')}
      </Text>
      {resume.summary ? (
        <>
          {h('summary', 'Summary')}
          <Text style={[type.callout, { color: INK }]}>{resume.summary}</Text>
        </>
      ) : null}
      {resume.skills.length ? (
        <>
          {h('skills', 'Skills')}
          <Text style={[type.callout, { color: INK }]}>{resume.skills.join('  ·  ')}</Text>
        </>
      ) : null}
      {exp.length ? (
        <>
          {h('experience', 'Experience')}
          {exp.map((e, i) => (
            <View key={i} style={{ marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={[type.bodyMedium, { color: INK, flex: 1 }]}>
                  {e.title}
                  {e.org ? ` · ${e.org}` : ''}
                </Text>
                <Text style={[type.footnote, { color: MUTED }]}>{[e.start, e.end].filter(Boolean).join(' – ')}</Text>
              </View>
              {e.location ? <Text style={[type.footnote, { color: MUTED }]}>{e.location}</Text> : null}
              {e.bullets.filter((b) => b.trim()).map((b, j) => (
                <Text key={j} style={[type.callout, { color: INK, paddingLeft: 10 }]}>
                  –  {b}
                </Text>
              ))}
            </View>
          ))}
        </>
      ) : null}
      {included.length || projects.length ? (
        <>
          {h('projects', 'Projects')}
          {included.map((p) => (
            <View key={p.id} style={{ marginBottom: 6 }}>
              <Text style={[type.bodyMedium, { color: INK }]}>
                {p.title}
                <Text style={[type.footnote, { color: MUTED }]}>  ·  shipped on Shipyard{p.role ? ` · ${p.role}` : ''}</Text>
              </Text>
              {p.tagline ? <Text style={[type.callout, { color: INK }]}>{p.tagline}</Text> : null}
              <Text style={[type.footnote, { color: MUTED }]}>{[p.stack.join(', '), p.liveUrl, p.repoUrl].filter(Boolean).join('  ·  ')}</Text>
            </View>
          ))}
          {projects.map((p, i) => (
            <View key={i} style={{ marginBottom: 6 }}>
              <Text style={[type.bodyMedium, { color: INK }]}>{p.title}</Text>
              {p.description ? <Text style={[type.callout, { color: INK }]}>{p.description}</Text> : null}
              {p.stack || p.url ? <Text style={[type.footnote, { color: MUTED }]}>{[p.stack, p.url].filter(Boolean).join('  ·  ')}</Text> : null}
            </View>
          ))}
        </>
      ) : null}
      {edu.length ? (
        <>
          {h('education', 'Education')}
          {edu.map((e, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
              <Text style={[type.callout, { color: INK, flex: 1 }]}>
                {e.degree ? `${e.degree}, ` : ''}
                {e.school}
                {e.score ? ` · ${e.score}` : ''}
              </Text>
              <Text style={[type.footnote, { color: MUTED }]}>{[e.start, e.end].filter(Boolean).join(' – ')}</Text>
            </View>
          ))}
        </>
      ) : null}
      {ach.length ? (
        <>
          {h('achievements', 'Achievements')}
          {ach.map((a, i) => (
            <Text key={i} style={[type.callout, { color: INK, paddingLeft: 10 }]}>
              –  {a}
            </Text>
          ))}
        </>
      ) : null}
      {!resume.headline && !resume.summary && !exp.length && !projects.length && !included.length && !edu.length ? (
        <Text style={[type.callout, { color: MUTED, marginTop: 12 }]}>Nothing here yet. Fill in the sections and this preview updates as you type.</Text>
      ) : null}
    </View>
  );
}

const INK = '#0A0A0A';
const MUTED = '#55555C';
const RULE = 'rgba(0,0,0,0.12)';
function DocHeading({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 0.5, borderBottomColor: RULE, paddingBottom: 4, marginTop: 14, marginBottom: 6 }}>
      <Text style={[type.mono, { color: MUTED }]}>{children}</Text>
      {n ? <Text style={[type.monoSmall, { color: sig.violet }]}>{n} comment{n === 1 ? '' : 's'}</Text> : null}
    </View>
  );
}

/** Web: prints only the resume block in a clean window (Save as PDF from the print dialog). */
export function printResume(title: string) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const el = document.getElementById('resume-print');
  if (!el) return false;
  const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map((n) => n.outerHTML)
    .join('');
  const w = window.open('', '_blank');
  if (!w) {
    window.print();
    return true;
  }
  const safe = title.replace(/[<>&]/g, '');
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${safe}</title>${styles}<style>@page{margin:12mm}html,body{margin:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}#resume-print{border:none!important;border-radius:0!important;padding:0!important}</style></head><body>${el.outerHTML}</body></html>`,
  );
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 400);
  return true;
}

/** "5 Dec · 7:30 PM" */
export function dateTimeLabel(ts: number) {
  const d = new Date(ts);
  return `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}
export function dayLabel(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'short' });
}
