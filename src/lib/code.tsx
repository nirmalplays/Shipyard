// Code language detection and syntax highlighting (posts, chat code cards, games).
// Small, dependency-free: a keyword set and comment style per language, plus a heuristic detector.
import React from 'react';
import { Text } from 'react-native';

export type Lang =
  | 'python' | 'javascript' | 'typescript' | 'java' | 'c' | 'cpp' | 'csharp' | 'go' | 'rust' | 'kotlin' | 'swift'
  | 'dart' | 'php' | 'ruby' | 'sql' | 'html' | 'css' | 'bash' | 'json' | 'text';

export const LANGS: { key: Lang; label: string }[] = [
  { key: 'python', label: 'Python' },
  { key: 'javascript', label: 'JavaScript' },
  { key: 'typescript', label: 'TypeScript' },
  { key: 'java', label: 'Java' },
  { key: 'c', label: 'C' },
  { key: 'cpp', label: 'C++' },
  { key: 'csharp', label: 'C#' },
  { key: 'go', label: 'Go' },
  { key: 'rust', label: 'Rust' },
  { key: 'kotlin', label: 'Kotlin' },
  { key: 'swift', label: 'Swift' },
  { key: 'dart', label: 'Dart' },
  { key: 'php', label: 'PHP' },
  { key: 'ruby', label: 'Ruby' },
  { key: 'sql', label: 'SQL' },
  { key: 'html', label: 'HTML' },
  { key: 'css', label: 'CSS' },
  { key: 'bash', label: 'Shell' },
  { key: 'json', label: 'JSON' },
  { key: 'text', label: 'Plain text' },
];

const ALIASES: Record<string, Lang> = {
  py: 'python', python: 'python', js: 'javascript', jsx: 'javascript', javascript: 'javascript', ts: 'typescript', tsx: 'typescript',
  typescript: 'typescript', java: 'java', c: 'c', cpp: 'cpp', 'c++': 'cpp', cs: 'csharp', csharp: 'csharp', 'c#': 'csharp', go: 'go',
  golang: 'go', rs: 'rust', rust: 'rust', kt: 'kotlin', kotlin: 'kotlin', swift: 'swift', dart: 'dart', php: 'php', rb: 'ruby',
  ruby: 'ruby', sql: 'sql', html: 'html', css: 'css', sh: 'bash', bash: 'bash', shell: 'bash', json: 'json', text: 'text', txt: 'text',
};

export function normLang(l?: string | null): Lang | null {
  if (!l) return null;
  return ALIASES[l.trim().toLowerCase()] ?? null;
}

export function langLabel(l?: string | null) {
  const k = normLang(l);
  return k ? (LANGS.find((x) => x.key === k)?.label ?? k) : (l ?? '');
}

/** Best guess of the language of a snippet. */
export function detectLang(code: string): Lang {
  const s = code.trim();
  if (!s) return 'text';
  const has = (re: RegExp) => re.test(s);
  if (has(/^<\?php/) || has(/\$\w+\s*=.*;/) && has(/->|echo\s/)) return 'php';
  if (has(/^\s*[{[]/) && has(/[}\]]\s*$/)) {
    try {
      JSON.parse(s);
      return 'json';
    } catch {
      /* not JSON */
    }
  }
  if (has(/<!DOCTYPE|<\/(div|span|p|body|html|head|ul|li|a|button|section)>/i) && !has(/\b(const|let|function|return|import|export)\b|=>/)) return 'html';
  if (has(/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|WITH)\b[\s\S]*\b(FROM|INTO|SET|TABLE|AS)\b/im)) return 'sql';
  if (has(/^#!\/bin\/(ba)?sh/) || has(/^\s*(\$ |sudo |npm |npx |pip |apt |brew |cd |ls |echo |export \w+=|git )/m)) return 'bash';
  if (has(/#include\s*<|std::|cout\s*<<|cin\s*>>|vector<|nullptr/)) return has(/std::|cout|cin|vector<|nullptr|class\s+\w+\s*\{|template\s*</) ? 'cpp' : 'c';
  if (has(/\bprintf\s*\(|\bscanf\s*\(|\bmalloc\s*\(|int\s+main\s*\(/)) return 'c';
  if (has(/^\s*package\s+\w+/m) && has(/\bfunc\s/) || has(/:=/) && has(/\bfunc\s/)) return 'go';
  if (has(/\bfn\s+\w+\s*\(/) || has(/\blet\s+mut\b|println!|impl\s+\w+|&str\b/)) return 'rust';
  if (has(/\busing\s+System|Console\.Write|\bnamespace\s+\w+|public\s+(async\s+)?Task\b/)) return 'csharp';
  if (has(/public\s+static\s+void\s+main|System\.out\.|\bpublic\s+class\s|@Override|import\s+java\./)) return 'java';
  if (has(/\bfun\s+\w+\s*\(/) || has(/\bval\s+\w+\s*[:=]/) && !has(/;\s*$/m)) return 'kotlin';
  if (has(/\bvoid\s+main\s*\(\s*\)|Widget\s+build|\bfinal\s+\w+\s*=|import\s+'package:/)) return 'dart';
  if (has(/import\s+(SwiftUI|UIKit|Foundation)|\bfunc\s+\w+\s*\(.*\)\s*(->|\{)|\bguard\s+let\b/)) return 'swift';
  if (has(/^\s*(def|class)\s+\w+[^\n]*:\s*$/m) || has(/^\s*(elif|except|with)\b.*:\s*$/m) || has(/\bself\b/) && has(/:\s*$/m) || has(/^\s*(from\s+\w+\s+)?import\s+\w+\s*$/m) && !has(/;\s*$/m) || has(/\bprint\s*\(/) && !has(/;\s*$/m) && !has(/[{}]/)) {
    if (has(/\bend\s*$/m) && has(/^\s*def\s+\w+[^:]*$/m)) return 'ruby';
    return 'python';
  }
  if (has(/^\s*def\s+\w+/m) && has(/\bend\s*$/m) || has(/\bputs\s/)) return 'ruby';
  if (has(/^[\s\S]*[.#]?[\w-]+\s*\{[^}]*[\w-]+\s*:\s*[^;{}]+;[^}]*\}/) && !has(/\b(function|const|let|return)\b/)) return 'css';
  if (has(/:\s*(string|number|boolean|any|void)\b|\binterface\s+\w+|\btype\s+\w+\s*=|<\w+>\(|\bas\s+const\b|\bReact\.FC\b/)) return 'typescript';
  if (has(/\b(function|const|let|var)\b|=>|console\.log|require\(|document\.|useState/)) return 'javascript';
  return 'text';
}

/**
 * The language to show for a stored post / message. Older posts were saved as "ts" whatever the code was, so for "ts"
 * (or nothing) the code itself decides; an explicit choice otherwise wins.
 */
export function effectiveLang(code: string, stored?: string | null): Lang {
  const n = normLang(stored);
  if (n && n !== 'typescript') return n;
  const d = detectLang(code);
  if (n === 'typescript') return d === 'javascript' || d === 'text' ? 'typescript' : d;
  return d;
}

// ------------------------------------------------------------------ highlighting
const KW: Partial<Record<Lang, string>> = {
  python: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield self print len range list dict set int str float bool',
  javascript: 'async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield console',
  typescript: 'abstract any as async await boolean break case catch class const continue declare default do else enum export extends false finally for from function if implements import in instanceof interface keyof let never new null number of private protected public readonly return static string super switch this throw true try type typeof undefined unknown var void while',
  java: 'abstract boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new null package private protected public return short static super switch this throw throws try void while true false var String',
  c: 'auto break case char const continue default do double else enum extern float for goto if int long register return short signed sizeof static struct switch typedef union unsigned void volatile while NULL include define printf scanf',
  cpp: 'auto bool break case catch char class const constexpr continue default delete do double else enum explicit false float for friend if inline int long namespace new nullptr operator private protected public return short signed sizeof static struct switch template this throw true try typedef typename using virtual void while std cout cin endl vector string include',
  csharp: 'abstract as async await base bool break case catch class const continue decimal default delegate do double else enum false finally float for foreach if in int interface internal is long namespace new null object out override private protected public readonly return sealed static string struct switch this throw true try using var virtual void while',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil string int bool error make len append fmt',
  rust: 'as async await break const continue crate else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while String Vec Option Some None Ok Err i32 u32 usize str',
  kotlin: 'as break class continue do else false for fun if import in interface is null object package return super this throw true try typealias val var when while data private public override',
  swift: 'as break case class continue default defer do else enum extension false for func guard if import in init let nil protocol return self static struct switch throw true try var where while',
  dart: 'abstract as async await break case catch class const continue default do else enum extends false final finally for if import in is new null return static super switch this throw true try var void while Widget',
  php: 'abstract and array as break case catch class const continue default do echo else elseif extends false final for foreach function if implements include interface namespace new null or private protected public require return static switch this throw true try use var while',
  ruby: 'alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield puts require attr_accessor',
  sql: 'select from where and or not insert into values update set delete create table drop alter index join left right inner outer on group by order having limit offset as distinct count sum avg min max null is in like between union all primary key foreign references default exists case when then else end with',
  bash: 'if then else elif fi for while do done case esac function in echo export cd ls sudo npm npx git pip apt brew cat grep',
};
const kwCache = new Map<Lang, Set<string>>();
function kw(l: Lang) {
  if (!kwCache.has(l)) kwCache.set(l, new Set((KW[l] ?? '').split(' ').filter(Boolean)));
  return kwCache.get(l)!;
}
const HASH_COMMENT: Lang[] = ['python', 'ruby', 'bash'];

export const SYNTAX = { comment: '#8E8E93', string: '#FF9F7A', keyword: '#FF7AB2', number: '#D9C97C', fn: '#7AC8FF', type: '#7EE0C3', tag: '#7AC8FF', attr: '#D9C97C' };

function tokenRe(l: Lang) {
  const comment = l === 'sql' ? '--.*' : HASH_COMMENT.includes(l) ? '#.*' : l === 'html' ? '<!--[\\s\\S]*?-->' : l === 'css' ? '\\/\\*[\\s\\S]*?\\*\\/' : '\\/\\/.*|\\/\\*[\\s\\S]*?\\*\\/' + (l === 'php' ? '|#.*' : '');
  const pre = l === 'c' || l === 'cpp' ? '|#\\s*\\w+' : '';
  return new RegExp(`(${comment}${pre}|"""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`[^\`]*\`|\\b\\d+(?:\\.\\d+)?\\b|\\b[A-Za-z_$][\\w$]*\\b)`, 'g');
}

/** Coloured <Text> spans for a snippet. */
export function highlightCode(code: string, lang: Lang, key = 'h'): React.ReactNode[] {
  if (lang === 'text') return [code];
  if (lang === 'json') lang = 'javascript';
  const words = kw(lang);
  const ci = lang === 'sql';
  const parts = code.split(tokenRe(lang === 'html' ? 'html' : lang));
  return parts.map((tok, i) => {
    if (!tok) return null;
    let color: string | undefined;
    const next = parts[i + 1] ?? '';
    if (/^(\/\/|\/\*|<!--|--|#(?!\w)|#\s)/.test(tok) || (HASH_COMMENT.includes(lang) && tok.startsWith('#'))) color = SYNTAX.comment;
    else if ((lang === 'c' || lang === 'cpp') && /^#\s*\w+/.test(tok)) color = SYNTAX.keyword;
    else if (/^("|'|`)/.test(tok)) color = SYNTAX.string;
    else if (/^\d/.test(tok)) color = SYNTAX.number;
    else if (words.has(ci ? tok.toLowerCase() : tok)) color = SYNTAX.keyword;
    else if (/^[A-Za-z_$]/.test(tok) && /^\s*\(/.test(next)) color = SYNTAX.fn;
    else if (/^[A-Z][a-zA-Z0-9]+$/.test(tok) && lang !== 'sql') color = SYNTAX.type;
    return color ? (
      <Text key={`${key}${i}`} style={{ color }}>
        {tok}
      </Text>
    ) : (
      tok
    );
  });
}
