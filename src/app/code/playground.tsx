// Playground: run Python, JavaScript, TypeScript, Java, C++ or C, query a sample SQL database, or preview HTML. Runs on the member's
// own device; nothing is saved to the server. The last code per language is kept for this visit.
import { router } from 'expo-router';
import { ChevronLeft, Play, RotateCcw } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CodeEditor } from '../../components/CodeEditor';
import { Preview, Table } from '../../components/CodeOutput';
import { Button, Chip, Icon, MonoLabel, useWide } from '../../components/ui';
import { SAMPLE_DB } from '../../data/sampleDb';
import { Lang, LANG_LABEL, RunResult, runCode, RUNNABLE_HERE } from '../../lib/runner';
import { WEB_CHECKS_HERE } from '../../lib/webcheck';
import { c, mono, type, weight } from '../../theme/tokens';

type PLang = Lang | 'html';
const SAMPLES: Record<PLang, string> = {
  python: `# Python 3 runs right here in your browser.
nums = [4, 8, 15, 16, 23, 42]
print("sum:", sum(nums))
print("evens:", [n for n in nums if n % 2 == 0])

def greet(name):
    return f"Hello, {name}!"

print(greet("Shipyard"))
`,
  javascript: `// JavaScript. console.log prints below. Top-level await works.
const nums = [4, 8, 15, 16, 23, 42];
console.log('sum:', nums.reduce((a, b) => a + b, 0));
console.log('evens:', nums.filter((n) => n % 2 === 0));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(100);
console.log('done after 100 ms');
`,
  typescript: `// TypeScript: types are checked by you, stripped, then the code runs.
type User = { name: string; stack: string[] };
const users: User[] = [
  { name: 'Asha', stack: ['react', 'node'] },
  { name: 'Ravi', stack: ['python'] },
];
const names: string[] = users.filter((u) => u.stack.includes('react')).map((u) => u.name);
console.log(names);
`,
  java: `// Java, compiled on your device. The class with main() runs.
import java.util.*;

public class Main {
    public static void main(String[] args) {
        int[] nums = {4, 8, 15, 16, 23, 42};
        int sum = 0;
        for (int n : nums) sum += n;
        System.out.println("sum: " + sum);

        List<String> names = new ArrayList<>(List.of("Ravi", "Asha", "Meera"));
        Collections.sort(names);
        System.out.println("sorted: " + names);
    }
}
`,
  cpp: `// C++20, compiled on your device.
#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> nums = {4, 8, 15, 16, 23, 42};
    cout << "sum: " << accumulate(nums.begin(), nums.end(), 0) << "\n";

    map<string, int> count;
    for (string w : {"ship", "yard", "ship"}) count[w]++;
    for (auto& [word, n] : count) cout << word << " x" << n << "\n";
}
`,
  c: `// C17, compiled on your device.
#include <stdio.h>

int main(void) {
    int nums[] = {4, 8, 15, 16, 23, 42};
    int sum = 0;
    for (int i = 0; i < 6; i++) sum += nums[i];
    printf("sum: %d\n", sum);
    return 0;
}
`,
  sql: `-- A sample database: departments, employees, customers, products, orders, order_items.
SELECT d.name AS department, COUNT(e.id) AS people, ROUND(AVG(e.salary)) AS avg_salary
FROM departments d
LEFT JOIN employees e ON e.dept_id = d.id
GROUP BY d.id
ORDER BY people DESC;
`,
  html: `<!doctype html>
<html>
<head>
<style>
  body { font-family: system-ui, sans-serif; padding: 24px; }
  .card { border: 1px solid #ddd; border-radius: 12px; padding: 16px; max-width: 280px; }
  .card h2 { margin: 0 0 8px; }
</style>
</head>
<body>
  <div class="card">
    <h2>Hello, Shipyard</h2>
    <p>Edit the HTML and CSS. The preview updates as you type.</p>
  </div>
</body>
</html>
`,
};
const ORDER: PLang[] = ['python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'sql', 'html'];

const loadingText = (l: Lang) =>
  l === 'cpp' || l === 'c'
    ? 'Compiling… The first run downloads the C/C++ compiler (about 25 MB), so it can take a minute.'
    : l === 'java'
      ? 'Compiling… The first run downloads the Java compiler (about 4 MB).'
      : `Loading ${LANG_LABEL[l]}… the first run takes a few seconds.`;

export default function Playground() {
  const wide = useWide();
  const [lang, setLang] = useState<PLang>('python');
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [res, setRes] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const code = codes[lang] ?? SAMPLES[lang];
  const setCode = (v: string) => setCodes((m) => ({ ...m, [lang]: v }));

  const run = async () => {
    if (lang === 'html') return;
    setBusy(true);
    setRes(null);
    try {
      setRes(await runCode({ lang, code, mode: 'free', setup: lang === 'sql' ? SAMPLE_DB : undefined }));
    } finally {
      setBusy(false);
    }
  };

  const pad = wide ? 28 : 16;
  const canRun = lang === 'html' ? WEB_CHECKS_HERE : RUNNABLE_HERE;
  const output =
    lang === 'html' ? (
      WEB_CHECKS_HERE ? (
        <Preview html={code} />
      ) : null
    ) : res ? (
      <View style={{ gap: 8 }}>
        <MonoLabel>
          {res.error ? 'Error' : 'Output'} · {res.ms} ms
        </MonoLabel>
        {res.stdout ? <Text style={{ fontFamily: mono, fontSize: 13, lineHeight: 19, color: c.tx, backgroundColor: c.s1, padding: 12, borderRadius: 12 }}>{res.stdout}</Text> : null}
        {res.error ? <Text style={{ fontFamily: mono, fontSize: 13, color: c.danger }}>{res.error}</Text> : null}
        {res.table ? <Table columns={res.table.columns} values={res.table.values} /> : null}
        {!res.stdout && !res.error && !res.table ? <Text style={[type.footnote, { color: c.sub }]}>Ran with no output. Print something to see it here.</Text> : null}
      </View>
    ) : (
      <Text style={[type.footnote, { color: c.sub }]}>{busy ? loadingText(lang) : 'Press Run to see the output here.'}</Text>
    );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: 60, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/code'))} style={{ width: 44, height: 44, justifyContent: 'center', marginTop: 8 }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <MonoLabel>Playground</MonoLabel>
        <Text style={[{ fontSize: 30, letterSpacing: -0.9, color: c.tx }, weight(600)]}>Run anything.</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {ORDER.map((l) => (
            <Chip
              key={l}
              label={l === 'html' ? 'HTML/CSS' : LANG_LABEL[l]}
              selected={lang === l}
              onPress={() => {
                setLang(l);
                setRes(null);
              }}
            />
          ))}
        </View>
        {!canRun ? <Text style={[type.footnote, { color: c.sub }]}>Running code needs the latest Shipyard app (get it at shipyardapp.vercel.app) or the web app at shipyard-orcin.vercel.app.</Text> : null}
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
          <View style={{ flex: wide ? 1.2 : undefined, gap: 10 }}>
            <CodeEditor value={code} onChange={setCode} minLines={16} label={`${lang === 'html' ? 'HTML' : LANG_LABEL[lang]} code`} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {lang !== 'html' ? <Button title="Run" icon={Play} onPress={run} loading={busy} disabled={!canRun || busy} /> : null}
              <Button
                title="Reset"
                variant="secondary"
                icon={RotateCcw}
                onPress={() => {
                  setCode(SAMPLES[lang]);
                  setRes(null);
                }}
              />
            </View>
          </View>
          <View style={{ flex: wide ? 1 : undefined, gap: 10 }}>{output}</View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
