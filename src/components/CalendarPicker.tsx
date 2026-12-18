// Month calendar and time grid for 1:1 scheduling. Everything wraps (no sideways scrolling), so it works the same with a
// mouse, a trackpad and a finger. Dates are local "YYYY-MM-DD" keys (see dayKey in data/booking).
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { dayKey } from '../data/booking';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';
import { Icon } from './ui';

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fromKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export interface DayMark {
  /** Small line under the date, e.g. "3 free". */
  note?: string;
  tone?: 'good' | 'bad' | 'muted';
  disabled?: boolean;
}

/**
 * A month grid. Tap a date to pick it (or toggle it with `multi`). Dates before `min` / after `max` and any marked
 * disabled can't be picked. `marks` adds a note under a date; with `onlyMarked` unmarked dates are disabled.
 */
export function CalendarPicker({
  value,
  values,
  onPick,
  min,
  max,
  marks,
  onlyMarked,
}: {
  value?: string | null;
  values?: string[];
  onPick: (key: string) => void;
  min?: string;
  max?: string;
  marks?: Record<string, DayMark>;
  onlyMarked?: boolean;
}) {
  const start = fromKey(value ?? values?.[0] ?? min ?? dayKey(new Date()));
  const [month, setMonth] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1));
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: daysIn }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const minD = min ? fromKey(min) : null;
  const maxD = max ? fromKey(max) : null;
  const canPrev = !minD || new Date(month.getFullYear(), month.getMonth(), 0) >= minD;
  const canNext = !maxD || new Date(month.getFullYear(), month.getMonth() + 1, 1) <= maxD;
  const today = dayKey(new Date());
  const shift = (n: number) => {
    haptic('tick');
    setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  };
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: 20, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => canPrev && shift(-1)} disabled={!canPrev} accessibilityLabel="Previous month" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: canPrev ? 1 : 0.3 }}>
          <Icon as={ChevronLeft} size={20} color={c.tx} />
        </Pressable>
        <Text style={[type.headline, { color: c.tx, flex: 1, textAlign: 'center' }]}>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text>
        <Pressable onPress={() => canNext && shift(1)} disabled={!canNext} accessibilityLabel="Next month" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', opacity: canNext ? 1 : 0.3 }}>
          <Icon as={ChevronRight} size={20} color={c.tx} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WEEK.map((w) => (
          <Text key={w} style={[type.caption, { flex: 1, textAlign: 'center', color: c.sub }]}>
            {w}
          </Text>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row', gap: 4 }}>
          {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, height: 52 }} />;
            const k = dayKey(d);
            const mark = marks?.[k];
            const off = (minD && d < minD) || (maxD && d > maxD) || mark?.disabled || (onlyMarked && !mark);
            const on = value === k || !!values?.includes(k);
            const noteColor = on ? c.bg : mark?.tone === 'good' ? sig.openToWork : mark?.tone === 'bad' ? c.danger : c.sub;
            return (
              <Pressable
                key={k}
                disabled={!!off}
                onPress={() => {
                  haptic('tick');
                  onPick(k);
                }}
                accessibilityRole={values ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: on, disabled: !!off }}
                accessibilityLabel={`${d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}${mark?.note ? `, ${mark.note}` : ''}`}
                style={({ pressed }) => ({
                  flex: 1,
                  height: 52,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 1,
                  backgroundColor: on ? c.tx : pressed ? c.s2 : 'transparent',
                  borderWidth: k === today && !on ? 1 : 0,
                  borderColor: c.ac,
                  opacity: off ? 0.28 : 1,
                })}
              >
                <Text style={{ fontFamily: mono, fontSize: 15, color: on ? c.bg : c.tx, ...weight(on ? 600 : 500) }}>{d.getDate()}</Text>
                {mark?.note && !off ? (
                  <Text style={{ fontSize: 9, lineHeight: 11, color: noteColor, ...weight(600) }} numberOfLines={1}>
                    {mark.note}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const PARTS: { label: string; from: number; to: number }[] = [
  { label: 'Night', from: 0, to: 5 * 60 },
  { label: 'Morning', from: 5 * 60, to: 12 * 60 },
  { label: 'Afternoon', from: 12 * 60, to: 17 * 60 },
  { label: 'Evening', from: 17 * 60, to: 21 * 60 },
  { label: 'Late night', from: 21 * 60, to: 24 * 60 + 1 },
];
export const fmtMinutes = (m: number) =>
  m >= 1440 ? '12:00 AM (midnight)' : new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Times of day (minutes after midnight) as a wrapping grid, grouped Morning / Afternoon / Evening / Late night. */
export function TimeGrid({ options, value, onPick, disabled }: { options: number[]; value: number | null; onPick: (m: number) => void; disabled?: (m: number) => boolean }) {
  return (
    <View style={{ gap: 10 }}>
      {PARTS.map((p) => {
        const list = options.filter((m) => m >= p.from && m < p.to);
        if (!list.length) return null;
        return (
          <View key={p.label} style={{ gap: 6 }}>
            <Text style={[type.caption, weight(600), { color: c.sub }]}>{p.label}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {list.map((m) => {
                const on = value === m;
                const off = disabled?.(m) ?? false;
                return (
                  <Pressable
                    key={m}
                    disabled={off}
                    onPress={() => {
                      haptic('tick');
                      onPick(m);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on, disabled: off }}
                    style={{ width: 92, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ac : c.s2, opacity: off ? 0.3 : 1 }}
                  >
                    <Text style={[type.footnote, weight(on ? 600 : 500), { color: on ? '#FFFFFF' : c.tx }]}>{m >= 1440 ? '12:00 AM' : fmtMinutes(m)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}
