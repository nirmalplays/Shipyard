// The banner the Shipyard team sets on the admin website (Controls page), plus an automatic notice while the
// platform is in read-only mode. Updates live over Realtime. Hidden when there is nothing to say.
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { type, weight } from '../theme/tokens';

type Row = { key: string; value: unknown };

export function PlatformBanner() {
  const insets = useSafeAreaInsets();
  const [banner, setBanner] = useState<{ text: string; tone: 'info' | 'warning' } | null>(null);
  const [readOnly, setReadOnly] = useState(false);

  useEffect(() => {
    let alive = true;
    const apply = (r: Row) => {
      if (r.key === 'banner') {
        const v = (r.value ?? {}) as { text?: string; tone?: 'info' | 'warning' };
        setBanner(v.text ? { text: v.text, tone: v.tone === 'warning' ? 'warning' : 'info' } : null);
      } else if (r.key === 'posting_paused') setReadOnly(r.value === true);
    };
    supabase
      .from('app_settings')
      .select('key, value')
      .in('key', ['banner', 'posting_paused'])
      .then(({ data }) => alive && ((data as Row[]) ?? []).forEach(apply));
    const ch = supabase
      .channel('app-settings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (p) => apply(p.new as Row))
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, []);

  const text = banner?.text ?? (readOnly ? 'Shipyard is read-only for a short maintenance. You can read everything; posting is back soon.' : null);
  if (!text) return null;
  const warn = readOnly || banner?.tone === 'warning';
  return (
    <View
      accessibilityRole="alert"
      style={{ backgroundColor: warn ? '#F59E0B' : '#6D28D9', paddingTop: insets.top ? insets.top + 4 : 6, paddingBottom: 6, paddingHorizontal: 16 }}
    >
      <Text style={[type.footnote, weight(500), { color: warn ? '#1F1300' : '#FFFFFF', textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}
