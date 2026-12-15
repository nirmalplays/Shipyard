// A plain code editor for the coding sheets and playground: monospace, line numbers, no autocorrect. On the web,
// Tab indents by two spaces and Enter keeps the current indentation (one level deeper after ':' '{' '(' '[').
import React, { useEffect, useRef } from 'react';
import { Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { c, mono } from '../theme/tokens';

const LINE = 20;

export function CodeEditor({ value, onChange, minLines = 14, placeholder, label = 'Code editor' }: { value: string; onChange: (v: string) => void; minLines?: number; placeholder?: string; label?: string }) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as unknown as HTMLTextAreaElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;
    const put = (text: string, s: number, e: number) => {
      const v = el.value.slice(0, s) + text + el.value.slice(e);
      latest.current(v);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = s + text.length;
      });
    };
    const onKey = (ev: KeyboardEvent) => {
      const s = el.selectionStart;
      const e = el.selectionEnd;
      if (ev.key === 'Tab' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault();
        put('  ', s, e);
      } else if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
        const lineStart = el.value.lastIndexOf('\n', s - 1) + 1;
        const line = el.value.slice(lineStart, s);
        const indent = line.match(/^\s*/)?.[0] ?? '';
        const deeper = /[:{([]\s*$/.test(line) ? '  ' : '';
        ev.preventDefault();
        put('\n' + indent + deeper, s, e);
      }
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, []);

  const lines = Math.max(minLines, value.split('\n').length + 1);
  const height = lines * LINE + 24;
  return (
    <View style={{ borderRadius: 14, backgroundColor: c.codeBg, borderWidth: 0.5, borderColor: c.bd, overflow: 'hidden' }}>
      <ScrollView horizontal={Platform.OS !== 'web'} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', flex: 1 }}>
          <View style={{ paddingTop: 12, paddingHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.03)' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {Array.from({ length: lines }, (_, i) => (
              <Text key={i} style={{ fontFamily: mono, fontSize: 12, lineHeight: LINE, color: 'rgba(228,228,231,0.35)', textAlign: 'right', minWidth: 18 }}>
                {i + 1}
              </Text>
            ))}
          </View>
          <TextInput
            ref={ref}
            value={value}
            onChangeText={onChange}
            multiline
            scrollEnabled={false}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            placeholder={placeholder}
            placeholderTextColor="rgba(228,228,231,0.35)"
            accessibilityLabel={label}
            textAlignVertical="top"
            style={[
              { flex: 1, minWidth: 0, height, paddingTop: 12, paddingBottom: 12, paddingHorizontal: 12, fontFamily: mono, fontSize: 13, lineHeight: LINE, color: c.codeText },
              Platform.OS === 'web' ? ({ outlineStyle: 'none', whiteSpace: 'pre', overflowX: 'auto', resize: 'none', tabSize: 2 } as object) : null,
            ]}
          />
        </View>
      </ScrollView>
    </View>
  );
}
