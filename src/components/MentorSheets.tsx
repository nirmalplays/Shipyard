// Mentor pieces shared by the Mentors screen, bookings and profiles: star ratings and the rating sheet.
import { Star } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { PendingRating, rateMentor } from '../data/growth';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, sig, type } from '../theme/tokens';
import { Sheet } from './Sheet';
import { Button, Icon } from './ui';

export const slotTime = (iso: string) =>
  new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Read-only stars (with a half star), e.g. 4.5 → ★★★★⯪. */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }} accessibilityLabel={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} as={Star} size={size} color={value >= i - 0.25 ? sig.gold : c.bd} fill={value >= i - 0.25 ? sig.gold : 'transparent'} />
      ))}
    </View>
  );
}

/** Rate one class or 1:1 session. */
export function RateSheet({ item, onClose, onDone }: { item: PendingRating | null; onClose: () => void; onDone: () => void }) {
  const { showToast } = useStore();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  // A different class / session: start fresh (reset during render, not in an effect).
  const [forRef, setForRef] = useState(item?.ref_id);
  if (item?.ref_id !== forRef) {
    setForRef(item?.ref_id);
    setStars(0);
    setComment('');
  }
  return (
    <Sheet visible={!!item} onClose={onClose} title={item ? `Rate ${item.mentor_name}` : ''}>
      {item ? (
        <View style={{ paddingHorizontal: 20, paddingBottom: 20, gap: 14 }}>
          <Text style={[type.callout, { color: c.sub }]}>
            {item.role} · {item.title}. Your name isn&apos;t shown to them.
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Pressable
                key={i}
                onPress={() => {
                  haptic('tick');
                  setStars(i);
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`${i} star${i > 1 ? 's' : ''}`}
                accessibilityState={{ selected: stars === i }}
              >
                <Icon as={Star} size={38} color={stars >= i ? sig.gold : c.bd} fill={stars >= i ? sig.gold : 'transparent'} />
              </Pressable>
            ))}
          </View>
          <Text style={[type.footnote, { color: c.sub, textAlign: 'center' }]}>
            {['Tap a star', 'Not helpful', 'Could be better', 'Good', 'Great', 'Excellent'][stars]}
          </Text>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="What was good, or what could be better? (optional)"
            placeholderTextColor={c.faint}
            multiline
            maxLength={500}
            style={[type.body, { minHeight: 80, color: c.tx, backgroundColor: c.s2, borderRadius: 14, padding: 12, textAlignVertical: 'top' }]}
          />
          <Button
            title="Submit rating"
            disabled={!stars}
            loading={busy}
            onPress={async () => {
              setBusy(true);
              try {
                await rateMentor(item.kind, item.ref_id, stars, comment);
                haptic('success');
                showToast('Thanks. Your rating helps others pick a mentor.');
                onDone();
              } catch (e) {
                showToast(e instanceof Error ? e.message : String(e));
              } finally {
                setBusy(false);
              }
            }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}
