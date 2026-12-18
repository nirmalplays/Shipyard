// Building blocks for the admin website: tables, filters, pager, confirm dialog, status pills, in-console links.
// Nothing here navigates into the member app: the console opens members and content in its own panes.
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import React, { createContext, useContext, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View, type ViewStyle } from 'react-native';
import { publicUrl } from '../../data/social';
import { supabase } from '../../lib/supabase';
import { c, mono, radius, type, weight } from '../../theme/tokens';
import { Button, Icon } from '../ui';

export type Tab =
  | 'overview'
  | 'members'
  | 'roles'
  | 'mentors'
  | 'bots'
  | 'reports'
  | 'appeals'
  | 'posts'
  | 'comments'
  | 'stories'
  | 'pool'
  | 'threads'
  | 'pods'
  | 'opps'
  | 'announce'
  | 'notify'
  | 'ads'
  | 'controls'
  | 'security'
  | 'log'
  | 'team';

/** Console-wide navigation: any page can open a member's record or jump to another page. */
export const ConsoleNav = createContext<{ go: (t: Tab) => void; openMember: (id: string) => void }>({ go: () => {}, openMember: () => {} });
export const useConsole = () => useContext(ConsoleNav);

export function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return <Text style={[type.footnote, { color: c.danger }]}>{text}</Text>;
}

export function Loading() {
  return <ActivityIndicator color={c.ac} style={{ marginTop: 24 }} />;
}

export function Panel({ title, right, children, style }: { title?: string; right?: React.ReactNode; children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View style={[{ backgroundColor: c.bg, borderRadius: radius.card, borderWidth: 0.5, borderColor: c.bd, padding: 16, gap: 10 }, style]}>
      {title || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {title ? <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1, color: c.sub }}>{title.toUpperCase()}</Text> : <View />}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Field({
  value,
  onChangeText,
  placeholder,
  multiline,
  numeric,
  onSubmit,
  style,
}: {
  value: string;
  onChangeText: (s: string) => void;
  placeholder: string;
  multiline?: boolean;
  numeric?: boolean;
  onSubmit?: () => void;
  style?: ViewStyle;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={(t) => onChangeText(numeric ? t.replace(/[^0-9]/g, '') : t)}
      placeholder={placeholder}
      placeholderTextColor={c.faint}
      multiline={multiline}
      keyboardType={numeric ? 'number-pad' : undefined}
      autoCapitalize="none"
      onSubmitEditing={onSubmit}
      style={[
        type.callout,
        { color: c.tx, backgroundColor: c.s2, borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 9, minHeight: multiline ? 70 : undefined, textAlignVertical: multiline ? 'top' : 'center' },
        style,
      ]}
    />
  );
}

/** Segmented filter: small, dense, desktop-style. */
export function Segments<T extends string>({ value, options, onChange }: { value: T; options: { key: T; label: string; n?: number }[]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: 11, height: 30, borderRadius: 8, justifyContent: 'center', backgroundColor: on ? c.tx : c.bg, borderWidth: 0.5, borderColor: on ? c.tx : c.bd }}
          >
            <Text style={[type.footnote, weight(on ? 600 : 400), { color: on ? c.bg : c.tx }]}>
              {o.label}
              {o.n ? ` · ${o.n}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={c.faint}
      autoCapitalize="none"
      style={[type.callout, { color: c.tx, backgroundColor: c.bg, borderWidth: 0.5, borderColor: c.bd, borderRadius: 8, paddingHorizontal: 12, height: 34, minWidth: 240, flexGrow: 1, maxWidth: 420 }]}
    />
  );
}

export interface Col<R> {
  key: string;
  label: string;
  flex?: number;
  width?: number;
  render: (r: R) => React.ReactNode;
}

/** A plain data table. Rows are clickable when onRow is given. */
export function Table<R>({ cols, rows, rowKey, onRow, selected, empty }: { cols: Col<R>[]; rows: R[]; rowKey: (r: R) => string; onRow?: (r: R) => void; selected?: string | null; empty: string }) {
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: 12, borderWidth: 0.5, borderColor: c.bd, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 9, backgroundColor: c.s1, borderBottomWidth: 0.5, borderBottomColor: c.bd, gap: 12 }}>
        {cols.map((col) => (
          <Text key={col.key} style={[{ fontFamily: mono, fontSize: 10, letterSpacing: 0.8, color: c.sub }, col.width ? { width: col.width } : { flex: col.flex ?? 1 }]} numberOfLines={1}>
            {col.label.toUpperCase()}
          </Text>
        ))}
      </View>
      {rows.length === 0 ? <Text style={[type.footnote, { color: c.sub, padding: 16 }]}>{empty}</Text> : null}
      {rows.map((r) => {
        const k = rowKey(r);
        const on = selected === k;
        return (
          <Pressable
            key={k}
            onPress={onRow ? () => onRow(r) : undefined}
            disabled={!onRow}
            style={(st) => ({
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 14,
              paddingVertical: 10,
              gap: 12,
              borderBottomWidth: 0.5,
              borderBottomColor: c.bd,
              backgroundColor: on ? c.acSoft : (st as { hovered?: boolean }).hovered && onRow ? c.s1 : c.bg,
            })}
          >
            {cols.map((col) => (
              <View key={col.key} style={[{ minWidth: 0 }, col.width ? { width: col.width } : { flex: col.flex ?? 1 }]}>
                {col.render(r)}
              </View>
            ))}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Pager({ total, offset, limit, onChange }: { total: number; offset: number; limit: number; onChange: (o: number) => void }) {
  if (total <= limit) return total ? <Text style={[type.caption, { color: c.sub }]}>{total} total</Text> : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={[type.caption, { color: c.sub }]}>
        {offset + 1}–{Math.min(total, offset + limit)} of {total}
      </Text>
      <Button title="Previous" small variant="secondary" disabled={offset === 0} onPress={() => onChange(Math.max(0, offset - limit))} />
      <Button title="Next" small variant="secondary" disabled={offset + limit >= total} onPress={() => onChange(offset + limit)} />
    </View>
  );
}

export function Cell({ children, sub, strong, color }: { children: React.ReactNode; sub?: React.ReactNode; strong?: boolean; color?: string }) {
  return (
    <View style={{ minWidth: 0 }}>
      <Text style={[type.footnote, weight(strong ? 600 : 400), { color: color ?? c.tx }]} numberOfLines={1}>
        {children}
      </Text>
      {sub ? (
        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

const PILL: Record<string, [string, string]> = {
  red: ['#FEE2E2', '#B91C1C'],
  amber: ['#FEF3C7', '#92400E'],
  green: ['#DCFCE7', '#166534'],
  blue: ['#DBEAFE', '#1E40AF'],
  violet: ['#EDE9FE', '#5B21B6'],
  grey: ['#F1F5F9', '#475569'],
};
export function Pill({ label, tone = 'grey' }: { label: string; tone?: keyof typeof PILL }) {
  const [bg, fg] = PILL[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, alignSelf: 'flex-start' }}>
      <Text style={[type.caption, weight(600), { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function Face({ name, path, color, size = 28 }: { name: string; path?: string | null; color?: string | null; size?: number }) {
  const uri = publicUrl(path ?? null);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color || c.s2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" />
      ) : (
        <Text style={[type.caption, weight(600), { color: color ? '#FFFFFF' : c.tx }]}>{(name || '?').slice(0, 1).toUpperCase()}</Text>
      )}
    </View>
  );
}

/** "@handle" that opens the member's record inside the console. */
export function MemberLink({ id, name, username }: { id?: string | null; name?: string | null; username?: string | null }) {
  const { openMember } = useConsole();
  if (!id) return <Text style={[type.footnote, { color: c.sub }]}>{name ?? 'Deleted account'}</Text>;
  return (
    <Text style={[type.footnote, { color: c.ac }]} onPress={() => openMember(id)} numberOfLines={1}>
      {name ?? 'Member'}
      {username ? ` @${username}` : ''}
    </Text>
  );
}

export function when(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 0) {
    const ahead = -mins;
    if (ahead < 60 * 24) return `in ${Math.max(1, Math.round(ahead / 60))} h`;
    return `in ${Math.round(ahead / 1440)} d`;
  }
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  if (mins < 60 * 24 * 30) return `${Math.round(mins / 1440)} d ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export interface ConfirmSpec {
  title: string;
  body: string;
  confirm: string;
  danger?: boolean;
  needsReason?: boolean;
  reasonPlaceholder?: string;
  run: (reason: string) => Promise<unknown>;
}

/** Hook + dialog for actions that need a reason and a second click. */
export function useConfirm() {
  const [spec, setSpec] = useState<ConfirmSpec | null>(null);
  const dialog = spec ? <ConfirmDialog spec={spec} onClose={() => setSpec(null)} /> : null;
  return { ask: setSpec, dialog };
}

function ConfirmDialog({ spec, onClose }: { spec: ConfirmSpec; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await spec.run(reason.trim());
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(15,15,25,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 460, backgroundColor: c.bg, borderRadius: 16, padding: 20, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[type.headline, { color: c.tx, flex: 1 }]}>{spec.title}</Text>
            <Pressable onPress={onClose} accessibilityLabel="Close">
              <Icon as={X} size={18} color={c.sub} />
            </Pressable>
          </View>
          <Text style={[type.callout, { color: c.sub }]}>{spec.body}</Text>
          {spec.needsReason ? <Field value={reason} onChangeText={setReason} placeholder={spec.reasonPlaceholder ?? 'Reason (shown to the member, kept in the audit log)'} /> : null}
          <ErrorLine text={error} />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Button title="Cancel" small variant="secondary" onPress={onClose} />
            <Button title={spec.confirm} small variant={spec.danger ? 'danger' : 'primary'} loading={busy} disabled={!!spec.needsReason && reason.trim().length < 3} onPress={go} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Right-hand drawer used for a member's record and content details. */
export function Drawer({ open, onClose, title, children, width = 560 }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; width?: number }) {
  if (!open) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(15,15,25,0.35)' }} accessibilityLabel="Close" />
        <View style={{ width, maxWidth: '100%', backgroundColor: c.s1, borderLeftWidth: 0.5, borderLeftColor: c.bd }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 14, backgroundColor: c.bg, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
            <Text style={[type.headline, { color: c.tx }]} numberOfLines={1}>
              {title}
            </Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
              <Icon as={X} size={20} color={c.sub} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** Small action button row used inside tables and drawers. */
export function Actions({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{children}</View>;
}

/** Calls an admin RPC and throws its message so dialogs and toasts can show it. */
export async function rpc<T = unknown>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
