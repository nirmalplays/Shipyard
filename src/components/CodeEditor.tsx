// A plain code editor for the coding sheets and playground: monospace, line numbers, no autocorrect.
// Like a real IDE on every platform: Enter keeps the current indentation, goes one level deeper after ':' '{' '(' '['
// (Python blocks, JS braces) and one level out after return/break/continue/pass/raise. Phones get a Tab / Untab row,
// since their keyboards have no Tab key. The indent unit follows the code (2 or 4 spaces; 4 when unsure).
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { c, mono } from '../theme/tokens';

const LINE = 20;

/** The indent unit the code already uses: the smallest non-zero leading indent (2 or 4), else 4. */
function indentUnit(code: string): string {
  let min = 0;
  for (const l of code.split('\n')) {
    const n = l.match(/^ */)![0].length;
    if (n && l.trim() && (!min || n < min)) min = n;
  }
  return min === 2 ? '  ' : '    ';
}

/** What to put after a newline typed at the end of `line`: same indent, deeper after an opener, shallower after a block exit. */
export function nextIndent(line: string, unit: string): string {
  const indent = line.match(/^[ \t]*/)![0];
  const code = line.replace(/(^|\s)(#|\/\/).*$/, '').trimEnd();
  if (/[:{([]$/.test(code)) return indent + unit;
  if (/^\s*(return\b|break$|continue$|pass$|raise\b)/.test(code)) return indent.slice(0, Math.max(0, indent.length - unit.length));
  return indent;
}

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
        put(indentUnit(el.value), s, e);
      } else if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
        const lineStart = el.value.lastIndexOf('\n', s - 1) + 1;
        const line = el.value.slice(lineStart, s);
        ev.preventDefault();
        put('\n' + nextIndent(line, indentUnit(el.value)), s, e);
      }
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, []);

  // Native: auto-indent by watching for a single typed newline, then move the caret past the inserted spaces.
  const sel = useRef({ start: 0, end: 0 });
  const [forced, setForced] = useState<{ start: number; end: number } | undefined>(undefined);
  const onText = (next: string) => {
    if (Platform.OS !== 'web' && next.length === value.length + 1) {
      const at = sel.current.start;
      if (next[at] === '\n' && next.slice(0, at) === value.slice(0, at) && next.slice(at + 1) === value.slice(at)) {
        const lineStart = value.lastIndexOf('\n', at - 1) + 1;
        const ind = nextIndent(value.slice(lineStart, at), indentUnit(value));
        if (ind) {
          const caret = at + 1 + ind.length;
          onChange(next.slice(0, at + 1) + ind + next.slice(at + 1));
          sel.current = { start: caret, end: caret };
          setForced({ start: caret, end: caret });
          return;
        }
      }
    }
    onChange(next);
  };
  /** Tab / Untab for phones: indents or outdents the caret's line. */
  const shift = (dir: 1 | -1) => {
    const at = sel.current.start;
    const lineStart = value.lastIndexOf('\n', at - 1) + 1;
    const unit = indentUnit(value);
    if (dir === 1) {
      const caret = at + unit.length;
      onChange(value.slice(0, lineStart) + unit + value.slice(lineStart));
      sel.current = { start: caret, end: caret };
      setForced({ start: caret, end: caret });
    } else {
      const lead = value.slice(lineStart).match(/^ */)![0].length;
      const cut = Math.min(lead, unit.length);
      if (!cut) return;
      const caret = Math.max(lineStart, at - cut);
      onChange(value.slice(0, lineStart) + value.slice(lineStart + cut));
      sel.current = { start: caret, end: caret };
      setForced({ start: caret, end: caret });
    }
    ref.current?.focus();
  };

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
            onChangeText={onText}
            selection={forced}
            onSelectionChange={(e) => {
              sel.current = e.nativeEvent.selection;
              if (forced) setForced(undefined);
            }}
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
      {Platform.OS !== 'web' ? (
        <View style={{ flexDirection: 'row', gap: 6, padding: 6, borderTopWidth: 0.5, borderTopColor: 'rgba(255,255,255,0.08)' }}>
          <Pressable onPress={() => shift(1)} accessibilityRole="button" accessibilityLabel="Indent line" style={({ pressed }) => ({ height: 30, paddingHorizontal: 12, borderRadius: 8, justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.07)' })}>
            <Text style={{ fontFamily: mono, fontSize: 12, color: c.codeText }}>Tab ⇥</Text>
          </Pressable>
          <Pressable onPress={() => shift(-1)} accessibilityRole="button" accessibilityLabel="Outdent line" style={({ pressed }) => ({ height: 30, paddingHorizontal: 12, borderRadius: 8, justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.07)' })}>
            <Text style={{ fontFamily: mono, fontSize: 12, color: c.codeText }}>⇤ Untab</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
