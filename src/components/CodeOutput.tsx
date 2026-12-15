// Output pieces shared by the practice questions and the playground: a result table (SQL) and an HTML preview.
import React from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { NativePreview } from './RunnerHost';
import { c, mono } from '../theme/tokens';

export function Table({ columns, values }: { columns: string[]; values: unknown[][] }) {
  const rows = values.slice(0, 100);
  return (
    <ScrollView horizontal style={{ borderRadius: 10, borderWidth: 0.5, borderColor: c.bd }}>
      <View>
        {columns.length ? (
          <View style={{ flexDirection: 'row', backgroundColor: c.s2 }}>
            {columns.map((h, i) => (
              <Text key={i} style={{ fontFamily: mono, fontSize: 12, color: c.tx, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 6, minWidth: 90 }}>
                {h}
              </Text>
            ))}
          </View>
        ) : null}
        {rows.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', borderTopWidth: i || columns.length ? 0.5 : 0, borderTopColor: c.bd }}>
            {r.map((v, j) => (
              <Text key={j} style={{ fontFamily: mono, fontSize: 12, color: c.tx, paddingHorizontal: 10, paddingVertical: 6, minWidth: 90 }}>
                {v === null ? 'NULL' : String(v)}
              </Text>
            ))}
          </View>
        ))}
        {!rows.length ? <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub, padding: 10 }}>(no rows)</Text> : null}
        {values.length > 100 ? <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub, padding: 10 }}>…{values.length - 100} more rows</Text> : null}
      </View>
    </ScrollView>
  );
}

/** Live preview of an HTML answer (web). Scripts never run: the frame is sandboxed without allow-scripts. */
export function Preview({ html }: { html: string }) {
  return (
    <View style={{ borderRadius: 14, overflow: 'hidden', borderWidth: 0.5, borderColor: c.bd, backgroundColor: '#FFFFFF', height: 280 }}>
      {Platform.OS !== 'web' ? <NativePreview html={html} /> : React.createElement('iframe', { srcDoc: html, sandbox: '', title: 'Preview', style: { border: 0, width: '100%', height: '100%', background: '#FFFFFF' } })}
    </View>
  );
}
