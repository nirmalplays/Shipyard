// One opportunity in a list or grid: org tile, title, pay, place, deadline, skills, real match score and applicant count.
import { router } from 'expo-router';
import { BadgeCheck, Bookmark } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { closingLabel, modeLabel, payLabel, TYPE_LABEL, type Opportunity } from '../data/opportunities';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';
import { Icon, PressableScale, Tile } from './ui';

const STATUS_TAG: Partial<Record<Opportunity['status'], { label: string; color: string }>> = {
  review: { label: 'IN REVIEW', color: c.orangeText },
  hidden: { label: 'HIDDEN', color: c.danger },
  removed: { label: 'REMOVED', color: c.danger },
  closed: { label: 'CLOSED', color: c.sub },
};

export function OpportunityCard({
  o,
  now,
  onToggleSave,
  boxed,
}: {
  o: Opportunity;
  /** Current time from state (render must not call Date.now()). */
  now: number;
  onToggleSave?: (o: Opportunity) => void;
  /** Grid cell with a hairline box (desktop) instead of a hairline row (phone). */
  boxed?: boolean;
}) {
  const tag = STATUS_TAG[o.status];
  const closing = closingLabel(o, now);
  const soon = o.status === 'open' && (o.deadline ?? o.expiresAt) - now < 3 * 86_400_000;
  return (
    <View
      style={
        boxed
          ? { flex: 1, borderWidth: 0.5, borderColor: c.bd, borderRadius: 18, padding: 14, backgroundColor: c.s1 }
          : { paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: c.bd }
      }
    >
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Pressable
          onPress={() => {
            haptic('tick');
            router.push(`/opportunities/${o.id}`);
          }}
          style={{ flex: 1, flexDirection: 'row', gap: 12, minWidth: 0 }}
          accessibilityRole="link"
          accessibilityLabel={`${o.title} at ${o.orgName}`}
        >
          <Tile seed={o.orgName} title={o.orgName} size={46} />
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: c.sub }}>{TYPE_LABEL[o.type].toUpperCase()}</Text>
              {o.match != null && o.match > 0 ? (
                <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: sig.openToWork }}>{o.match}% MATCH</Text>
              ) : null}
              {tag ? <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: tag.color }}>{tag.label}</Text> : null}
            </View>
            <Text style={[type.bodyMedium, { color: c.tx, fontSize: 16 }]} numberOfLines={2}>
              {o.title}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={[type.footnote, { color: c.sub, flexShrink: 1 }]} numberOfLines={1}>
                {o.orgName}
              </Text>
              {o.verifiedOrg ? <Icon as={BadgeCheck} size={14} color={c.ac} /> : null}
              <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                {' · '}
                {modeLabel(o)}
              </Text>
            </View>
            <Text style={[type.callout, weight(500), { color: c.tx }]}>{payLabel(o)}</Text>
            {o.skills.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {o.skills.slice(0, 5).map((k) => (
                  <View key={k} style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 2 }}>
                    <Text style={[type.caption, { color: c.tx }]}>{k}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={[type.caption, { color: soon ? c.danger : c.sub, marginTop: 6 }]} numberOfLines={1}>
              {closing} · {o.applicants} applied{o.comments ? ` · ${o.comments} questions` : ''}
              {o.verifiedOrg ? '' : ' · Community post'}
            </Text>
          </View>
        </Pressable>
        {onToggleSave ? (
          <PressableScale
            onPress={() => {
              haptic(o.saved ? 'tick' : 'tap');
              onToggleSave(o);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={o.saved ? 'Remove from saved' : 'Save'}
            accessibilityState={{ selected: o.saved }}
            style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon as={Bookmark} size={20} color={o.saved ? c.ac : c.sub} fill={o.saved ? c.ac : 'none'} />
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}
