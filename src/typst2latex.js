// Typst → LaTeX 변환기
import {
  TYPST_TO_LATEX, UNICODE_TO_LATEX, TYPST_FONTS, TYPST_ACCENTS, TYPST_SPACES, UNICODE_TEXT_TO_LATEX,
} from './symbols.js';

const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
const WORD = /[\p{L}\p{N}]/u;
const LABEL_RE = /^<([\p{L}\p{N}_\-:.]+)>/u;
const IDENT_START = /[A-Za-z_]/;
const IDENT = /[A-Za-z0-9_-]/;

// ───────────────────────── Typst 스캔 도우미 ─────────────────────────
// 모두 "끝 다음 위치"를 돌려준다. 짝을 못 찾으면 -1.

function scanString(s, i) {
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '"') return j + 1;
  }
  return -1;
}

function scanRaw(s, i) {
  let n = 0;
  while (s[i + n] === '`') n++;
  if (n === 2) return i + 2;
  if (n >= 3) {
    const fence = '`'.repeat(n);
    const k = s.indexOf(fence, i + n);
    return k < 0 ? -1 : k + n;
  }
  const k = s.indexOf('`', i + 1);
  return k < 0 ? -1 : k + 1;
}

function scanMath(s, i) {
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '"') { const e = scanString(s, j); if (e < 0) return -1; j = e - 1; continue; }
    if (c === '#') { const e = scanHash(s, j); if (e > j + 1) j = e - 1; continue; }
    if (c === '/' && s[j + 1] === '/') { while (j < s.length && s[j] !== '\n') j++; continue; }
    if (c === '$') return j + 1;
  }
  return -1;
}

function skipComment(s, j) {
  if (s[j + 1] === '/') { while (j < s.length && s[j] !== '\n') j++; return j; }
  const k = s.indexOf('*/', j + 2);
  return k < 0 ? s.length : k + 2;
}

function scanCode(s, i, close) {
  // s[i]는 여는 괄호 ( 또는 {
  for (let j = i + 1; j < s.length; j++) {
    const c = s[j];
    if (c === '"') { const e = scanString(s, j); if (e < 0) return -1; j = e - 1; continue; }
    if (c === '[') { const e = scanContent(s, j); if (e < 0) return -1; j = e - 1; continue; }
    if (c === '(') { const e = scanCode(s, j, ')'); if (e < 0) return -1; j = e - 1; continue; }
    if (c === '{') { const e = scanCode(s, j, '}'); if (e < 0) return -1; j = e - 1; continue; }
    if (c === '$') { const e = scanMath(s, j); if (e < 0) return -1; j = e - 1; continue; }
    if (c === '/' && (s[j + 1] === '/' || s[j + 1] === '*')) { j = skipComment(s, j) - 1; continue; }
    if (c === close) return j + 1;
    if (c === ')' || c === '}' || c === ']') return -1;
  }
  return -1;
}

function scanContent(s, i) {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '`') { const e = scanRaw(s, j); if (e < 0) continue; j = e - 1; continue; }
    if (c === '$') { const e = scanMath(s, j); if (e < 0) continue; j = e - 1; continue; }
    if (c === '#') { const e = scanHash(s, j); if (e > j + 1) j = e - 1; continue; }
    if (c === '/' && s[j + 1] === '/' && s[j - 1] !== ':') { j = skipComment(s, j) - 1; continue; }
    if (c === '/' && s[j + 1] === '*') { j = skipComment(s, j) - 1; continue; }
    if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) return j + 1; }
  }
  return -1;
}

const KEYWORDS = new Set(['let', 'set', 'show', 'import', 'include', 'if', 'for', 'while', 'context', 'return', 'break', 'continue']);

// 문장(#set 등)을 줄 끝까지 읽기(괄호 안의 줄바꿈은 포함)
function scanStatement(s, i) {
  let j = i;
  while (j < s.length) {
    const c = s[j];
    if (c === '\n' || c === ';') return j;
    if (c === '"') { const e = scanString(s, j); if (e < 0) return s.length; j = e; continue; }
    if (c === '[') { const e = scanContent(s, j); if (e < 0) return s.length; j = e; continue; }
    if (c === '(') { const e = scanCode(s, j, ')'); if (e < 0) return s.length; j = e; continue; }
    if (c === '{') { const e = scanCode(s, j, '}'); if (e < 0) return s.length; j = e; continue; }
    if (c === '$') { const e = scanMath(s, j); if (e < 0) return s.length; j = e; continue; }
    if (c === '/' && (s[j + 1] === '/' || s[j + 1] === '*')) { if (s[j + 1] === '/') return j; j = skipComment(s, j); continue; }
    j++;
  }
  return j;
}

// s[i] === '#'일 때 임베디드 표현식의 끝
function scanHash(s, i) {
  let j = i + 1;
  const c = s[j];
  if (c === '(') { const e = scanCode(s, j, ')'); return e < 0 ? j : e; }
  if (c === '{') { const e = scanCode(s, j, '}'); return e < 0 ? j : e; }
  if (c === '[') { const e = scanContent(s, j); return e < 0 ? j : e; }
  if (c === '"') { const e = scanString(s, j); return e < 0 ? j : e; }
  if (!c || !IDENT_START.test(c)) return j;
  let k = j;
  while (k < s.length && IDENT.test(s[k])) k++;
  while (k > j + 1 && s[k - 1] === '-') k--; // 끝의 '-'는 식별자에 포함하지 않음
  const word = s.slice(j, k);
  if (KEYWORDS.has(word)) return scanStatement(s, k);
  j = k;
  for (;;) {
    if (s[j] === '.' && s[j + 1] && IDENT_START.test(s[j + 1])) {
      let k2 = j + 1;
      while (k2 < s.length && IDENT.test(s[k2])) k2++;
      while (k2 > j + 2 && s[k2 - 1] === '-') k2--;
      j = k2;
      continue;
    }
    if (s[j] === '(') { const e = scanCode(s, j, ')'); if (e < 0) return j; j = e; continue; }
    if (s[j] === '[') { const e = scanContent(s, j); if (e < 0) return j; j = e; continue; }
    break;
  }
  return j;
}

// 코드 인자를 최상위 쉼표로 나누기
function splitArgs(s) {
  const out = [];
  let start = 0;
  for (let j = 0; j < s.length; j++) {
    const c = s[j];
    if (c === '"') { const e = scanString(s, j); if (e < 0) break; j = e - 1; continue; }
    if (c === '[') { const e = scanContent(s, j); if (e < 0) break; j = e - 1; continue; }
    if (c === '(') { const e = scanCode(s, j, ')'); if (e < 0) break; j = e - 1; continue; }
    if (c === '{') { const e = scanCode(s, j, '}'); if (e < 0) break; j = e - 1; continue; }
    if (c === '$') { const e = scanMath(s, j); if (e < 0) break; j = e - 1; continue; }
    if (c === '/' && (s[j + 1] === '/' || s[j + 1] === '*')) { j = skipComment(s, j) - 1; continue; }
    if (c === ',') { out.push(s.slice(start, j)); start = j + 1; }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter((x, idx, arr) => x !== '' || idx < arr.length - 1).filter((x) => x !== '');
}

// \u{1F600} 형태의 유니코드 이스케이프. 형식이 틀리면 null
function unicodeEscape(s, i) {
  const m = /^\\u\{([0-9a-fA-F]{1,6})\}/.exec(s.slice(i, i + 11));
  if (!m) return null;
  const cp = parseInt(m[1], 16);
  if (cp > 0x10FFFF) return null;
  return { ch: String.fromCodePoint(cp), end: i + m[0].length };
}

function unescapeStr(s) {
  return s.replace(/\\(u\{([0-9a-fA-F]+)\}|.)/g, (m, x, hex) => {
    if (hex) { const cp = parseInt(hex, 16); return cp <= 0x10FFFF ? String.fromCodePoint(cp) : '\uFFFD'; }
    return { n: '\n', t: '\t', r: '' }[x] ?? x;
  });
}

// 간단한 Typst 값 파서
function parseValue(src) {
  const s = src.trim();
  if (!s) return { k: 'none' };
  if (s[0] === '"' && scanString(s, 0) === s.length) return { k: 'str', v: unescapeStr(s.slice(1, -1)) };
  if (s[0] === '[' && scanContent(s, 0) === s.length) return { k: 'content', src: s.slice(1, -1) };
  if (s[0] === '$' && scanMath(s, 0) === s.length) return { k: 'math', src: s.slice(1, -1) };
  if (s[0] === '<') { const m = LABEL_RE.exec(s); if (m && m[0].length === s.length) return { k: 'label', v: m[1] }; }
  if (s[0] === '(' && scanCode(s, 0, ')') === s.length) {
    const inner = s.slice(1, -1);
    const items = splitArgs(inner);
    if (items.length === 1 && !inner.trim().endsWith(',') && !/^[A-Za-z_][\w-]*\s*:/.test(items[0])) return parseValue(items[0]);
    return { k: 'array', items: items.map(parseArg) };
  }
  if (s[0] === '{') return { k: 'block', src: s };
  if (/^-?\d*\.?\d+(pt|mm|cm|in|em|fr|%|deg|rad)?$/.test(s)) {
    const m = /^(-?\d*\.?\d+)(.*)$/.exec(s);
    return { k: 'num', v: parseFloat(m[1]), unit: m[2], raw: s };
  }
  const id = /^[A-Za-z_][\w-]*(\.[A-Za-z_][\w-]*)*/.exec(s);
  if (id) {
    let name = id[0];
    let j = name.length;
    if (j === s.length) return { k: 'ident', v: name };
    const args = [];
    let ok = true;
    while (j < s.length) {
      if (s[j] === '(') {
        const e = scanCode(s, j, ')');
        if (e < 0) { ok = false; break; }
        args.push(...splitArgs(s.slice(j + 1, e - 1)).map(parseArg));
        j = e;
      } else if (s[j] === '[') {
        const e = scanContent(s, j);
        if (e < 0) { ok = false; break; }
        args.push({ value: { k: 'content', src: s.slice(j + 1, e - 1) } });
        j = e;
      } else break;
    }
    if (ok && j === s.length) return { k: 'call', name, args };
    if (ok && /^\.display\(/.test(s.slice(j)) && name === 'datetime.today') return { k: 'today' };
  }
  return { k: 'raw', v: s };
}

function parseArg(str) {
  const m = /^\s*([A-Za-z_][\w-]*)\s*:(?!:)/.exec(str);
  if (m && str.trim()[0] !== '[' && str.trim()[0] !== '"') return { name: m[1], value: parseValue(str.slice(m[0].length)) };
  return { value: parseValue(str) };
}

function argsOf(node) {
  const pos = [], named = {};
  for (const a of node.args || []) {
    if (a.name) named[a.name] = a.value;
    else pos.push(a.value);
  }
  return { pos, named };
}

// LaTeX 본문 이스케이프
function esc(s) {
  return s.replace(/[\\{}$&#%_^~<>|]/g, (c) => ({
    '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', $: '\\$', '&': '\\&', '#': '\\#', '%': '\\%', _: '\\_',
    '^': '\\^{}', '~': '\\textasciitilde{}', '<': '\\textless{}', '>': '\\textgreater{}', '|': '\\textbar{}',
  }[c])).replace(/[…§¶©†‡®™£€°\u00A0\u2009\u00AD]/g, (c) => UNICODE_TEXT_TO_LATEX[c] ?? c);
}

const COLORS = {
  black: 'black', white: 'white', gray: 'gray', silver: 'lightgray', navy: 'blue!50!black', blue: 'blue', aqua: 'cyan',
  teal: 'teal', eastern: 'teal', purple: 'purple', fuchsia: 'magenta', maroon: 'red!50!black', red: 'red',
  orange: 'orange', yellow: 'yellow', olive: 'olive', green: 'green', lime: 'lime',
};

const LST_LANGS = {
  python: 'Python', py: 'Python', c: 'C', cpp: 'C++', 'c++': 'C++', java: 'Java', html: 'HTML', xml: 'XML',
  sql: 'SQL', bash: 'bash', sh: 'sh', shell: 'bash', r: 'R', matlab: 'Matlab', tex: 'TeX', latex: 'TeX',
  haskell: 'Haskell', ruby: 'Ruby', perl: 'Perl', php: 'PHP', fortran: 'Fortran', lisp: 'Lisp', pascal: 'Pascal',
  csharp: '[Sharp]C', 'c#': '[Sharp]C', go: 'Go', scala: 'Scala', lua: 'Lua', octave: 'Octave', make: 'make',
};

const LOREM = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magnam aliquam quaerat voluptatem. Ut enim aeque doleamus animo, cum corpore dolemus, fieri tamen permagna accessio potest, si aliquod aeternum et infinitum impendere malum nobis opinemur. Quod idem licet transferre in voluptatem, ut postea variari voluptas distinguique possit, augeri amplificarique non possit. At etiam Athenis, ut e patre audiebam facete et urbane Stoicos irridente, statua est in quo a nobis philosophia defensa et collaudata est.'.split(' ');

// ───────────────────────── 변환기 ─────────────────────────

class TypstToLatex {
  constructor(options = {}) {
    this.opts = { fullDocument: true, ...options };
    this.warnings = [];
    this.warned = new Set();
    this.pkgs = new Set();
    this.meta = { title: null, author: null, date: null };
    this.labels = new Map(); // key → kind
    this.classOpts = [];
    this.geometry = [];
    this.lang = null;
    this.bibs = [];
  }

  warn(msg) { if (!this.warned.has(msg)) { this.warned.add(msg); this.warnings.push(msg); } }

  run(src) {
    src = src.replace(/\r\n?/g, '\n');
    this.headingNumbered = /#set\s+heading\s*\([^)]*numbering\s*:\s*(?!none)/.test(src);
    this.eqNumbered = /#set\s+math\.equation\s*\([^)]*numbering\s*:\s*(?!none)/.test(src);
    this.collectLabels(src);
    if (HANGUL.test(src)) this.lang = 'ko';
    let body = this.blocks(src);
    body = body.replace(/\\cite\{([^}]*)\}(\s*)\\cite\{/g, (m, a, sp) => `\\cite{${a},`);
    for (let k = 0; k < 5; k++) body = body.replace(/\\cite\{([^}]*)\}\s+\\cite\{/g, '\\cite{$1,');
    body = this.cleanup(body);
    const output = this.opts.fullDocument ? this.wrapDocument(body) : body.trim() + '\n';
    return { output, warnings: this.warnings };
  }

  // 레이블이 어디에 붙어 있는지 미리 조사(참조와 인용을 구분하기 위해)
  collectLabels(src) {
    const re = /<([\p{L}\p{N}_\-:.]+)>/gu;
    let m;
    while ((m = re.exec(src))) {
      const before = src.slice(Math.max(0, m.index - 3), m.index);
      if (/[\p{L}\p{N}]$/u.test(before)) continue;
      // ref(<x>), cite(<x>) 같은 인자 속 레이블은 정의가 아니다
      if (/[(,]\s*$/.test(before) || this.labels.has(m[1])) continue;
      const lineStart = src.lastIndexOf('\n', m.index) + 1;
      const line = src.slice(lineStart, m.index);
      let kind = 'other';
      if (/^\s*=+\s/.test(line)) kind = 'heading';
      else if (/\$\s*$/.test(line)) kind = 'equation';
      else kind = 'figure';
      this.labels.set(m[1], kind);
    }
  }

  cleanup(s) {
    const parts = s.split(/(\\begin\{(?:verbatim|lstlisting)\}[\s\S]*?\\end\{(?:verbatim|lstlisting)\})/g);
    return parts.map((p, i) => (i % 2 ? p : p.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n'))).join('').trim();
  }

  wrapDocument(body) {
    const L = [];
    const opts = [...new Set(this.classOpts)];
    L.push(`\\documentclass${opts.length ? `[${opts.join(',')}]` : ''}{article}`);
    if (this.lang === 'ko') L.push('\\usepackage{kotex}');
    else if (this.lang) L.push(`\\usepackage[${this.lang}]{babel}`);
    L.push('\\usepackage{amsmath,amssymb}');
    L.push('\\usepackage{graphicx}');
    if (this.geometry.length) L.push(`\\usepackage[${this.geometry.join(',')}]{geometry}`);
    const order = ['ulem', 'xcolor', 'listings', 'cancel', 'multicol', 'natbib', 'mathrsfs'];
    for (const p of order) {
      if (!this.pkgs.has(p)) continue;
      if (p === 'ulem') L.push('\\usepackage[normalem]{ulem}');
      else L.push(`\\usepackage{${p}}`);
    }
    L.push('\\usepackage{hyperref}');
    if (this.pkgs.has('listings')) L.push('\\lstset{basicstyle=\\ttfamily\\small, breaklines=true, frame=single}');
    if (this.meta.title !== null || this.meta.author !== null) {
      L.push('');
      if (this.meta.title !== null) L.push(`\\title{${this.meta.title}}`);
      if (this.meta.author !== null) L.push(`\\author{${this.meta.author}}`);
      L.push(`\\date{${this.meta.date ?? ''}}`);
      if (this.meta.title !== null) L.push(`\\hypersetup{pdftitle={${this.meta.title.replace(/\\\\/g, ' ')}}}`);
    }
    L.push('');
    L.push('\\begin{document}');
    L.push('');
    L.push(body);
    L.push('');
    L.push('\\end{document}');
    return L.join('\n') + '\n';
  }

  // ── 블록 구조 ──

  logicalLines(src) {
    const lines = [];
    let start = 0, i = 0;
    const n = src.length;
    while (i < n) {
      const c = src[i];
      if (c === '\n') { lines.push(src.slice(start, i)); start = i + 1; i++; continue; }
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { const e = scanRaw(src, i); i = e < 0 ? i + 1 : e; continue; }
      if (c === '$') { const e = scanMath(src, i); i = e < 0 ? i + 1 : e; continue; }
      if (c === '#') { const e = scanHash(src, i); i = e > i + 1 ? e : i + 1; continue; }
      if (c === '[') { const e = scanContent(src, i); i = e < 0 ? i + 1 : e; continue; }
      if (c === '/' && src[i + 1] === '*') { i = skipComment(src, i); continue; }
      if (c === '/' && src[i + 1] === '/' && src[i - 1] !== ':') { while (i < n && src[i] !== '\n') i++; continue; }
      i++;
    }
    lines.push(src.slice(start));
    return lines.map((l) => {
      const m = /^[ \t]*/.exec(l);
      const ind = m[0].replace(/\t/g, '  ').length;
      return { indent: ind, text: l.slice(m[0].length) };
    });
  }

  listMarker(t) {
    let m;
    if ((m = /^-(?:[ \t]+([\s\S]*))?$/.exec(t)) && !/^--/.test(t)) return { type: 'itemize', rest: m[1] ?? '' };
    if ((m = /^\+(?:[ \t]+([\s\S]*))?$/.exec(t))) return { type: 'enumerate', rest: m[1] ?? '' };
    if ((m = /^(\d+)\.[ \t]+([\s\S]*)$/.exec(t))) return { type: 'enumerate', rest: m[2], num: +m[1] };
    if ((m = /^\/[ \t]+([\s\S]*)$/.exec(t))) {
      const body = m[1];
      let k = -1;
      for (let j = 0; j < body.length; j++) {
        if (body[j] === '\\') { j++; continue; }
        if (body[j] === ':') { k = j; break; }
      }
      if (k >= 0) return { type: 'description', term: body.slice(0, k), rest: body.slice(k + 1).trim() };
    }
    return null;
  }

  isHeading(t) { return /^=+[ \t]+\S/.test(t); }

  blocks(src) {
    return this.parseLines(this.logicalLines(src));
  }

  parseLines(lines) {
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const L = lines[i];
      const t = L.text;
      if (!t.trim()) { out.push(''); i++; continue; }
      let m;
      if ((m = /^(=+)[ \t]+([\s\S]*)$/.exec(t))) { out.push(this.heading(m[1].length, m[2])); i++; continue; }
      if (this.listMarker(t)) { const r = this.parseList(lines, i); out.push(r.latex); i = r.end; continue; }
      const buf = [t];
      i++;
      while (i < lines.length && lines[i].text.trim() && !this.isHeading(lines[i].text) && !this.listMarker(lines[i].text)) {
        buf.push(lines[i].text);
        i++;
      }
      out.push(this.inline(buf.join('\n')));
    }
    // 빈 줄은 문단 구분
    let res = '';
    let blank = false;
    for (const o of out) {
      if (!o.trim()) { blank = true; continue; }
      if (res) res = res.replace(/\n+$/, '') + (blank ? '\n\n' : '\n');
      res += o;
      blank = false;
    }
    return res;
  }

  parseList(lines, i) {
    const first = lines[i];
    const base = first.indent;
    const type = this.listMarker(first.text).type;
    const items = [];
    while (i < lines.length) {
      const L = lines[i];
      if (!L.text.trim()) {
        let k = i + 1;
        while (k < lines.length && !lines[k].text.trim()) k++;
        if (k >= lines.length) break;
        const nx = lines[k];
        const nm = this.listMarker(nx.text);
        if (nx.indent > base && items.length) { items[items.length - 1].children.push({ indent: nx.indent, text: '' }); i = k; continue; }
        if (nx.indent === base && nm && nm.type === type) { i = k; continue; }
        break;
      }
      const mk = this.listMarker(L.text);
      if (L.indent === base && mk && mk.type === type) {
        items.push({ mk, children: [] });
        i++;
        continue;
      }
      if (L.indent > base && items.length) { items[items.length - 1].children.push(L); i++; continue; }
      break;
    }
    const env = type;
    const parts = [`\\begin{${env}}`];
    if (env === 'enumerate' && items[0]?.mk.num && items[0].mk.num !== 1) parts.push(`  \\setcounter{enumi}{${items[0].mk.num - 1}}`);
    for (const it of items) {
      const sub = [{ indent: base + 2, text: it.mk.rest }, ...it.children];
      const body = this.parseLines(sub).trim();
      const head = env === 'description' ? `\\item[${this.inline(it.mk.term.trim())}]` : '\\item';
      const bl = body.split('\n');
      parts.push(`  ${head}${body ? ' ' + bl[0] : ''}`);
      for (let k = 1; k < bl.length; k++) parts.push(bl[k] ? '    ' + bl[k] : '');
    }
    parts.push(`\\end{${env}}`);
    return { latex: parts.join('\n'), end: i };
  }

  heading(level, content) {
    let label = null;
    const lm = /\s*<([\p{L}\p{N}_\-:.]+)>\s*$/u.exec(content);
    if (lm) { label = lm[1]; content = content.slice(0, lm.index); }
    const cmds = ['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'];
    const cmd = cmds[Math.min(level, 5) - 1];
    if (level > 5) this.warn('6단계 이상의 제목은 \\subparagraph로 바꿨습니다.');
    const star = this.headingNumbered ? '' : '*';
    return `\\${cmd}${star}{${this.inline(content.trim())}}` + (label ? `\\label{${label}}` : '');
  }

  // ── 인라인 ──

  findDelim(s, i, d) {
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (c === '\\') { j++; continue; }
      if (c === '\n' && s[j + 1] === '\n') return -1;
      if (c === '`') { const e = scanRaw(s, j); if (e > 0) j = e - 1; continue; }
      if (c === '$') { const e = scanMath(s, j); if (e > 0) j = e - 1; continue; }
      if (c === '#') { const e = scanHash(s, j); if (e > j + 1) j = e - 1; continue; }
      if (c === '[') { const e = scanContent(s, j); if (e > 0) j = e - 1; continue; }
      if (c === d) {
        // 단어 안의 구분자는 무시
        if (WORD.test(s[j - 1] ?? '') && WORD.test(s[j + 1] ?? '')) continue;
        return j;
      }
    }
    return -1;
  }

  peekLabel(s, j) {
    const m = /^[ \t]*<([\p{L}\p{N}_\-:.]+)>/u.exec(s.slice(j));
    return m ? { label: m[1], end: j + m[0].length } : null;
  }

  inline(s) {
    let out = '';
    let i = 0;
    const n = s.length;
    let dq = false;
    while (i < n) {
      const c = s[i];
      const prev = s[i - 1] ?? '';
      if (c === '\\') {
        const nx = s[i + 1];
        if (nx === undefined || nx === ' ' || nx === '\t' || nx === '\n') { out += '\\\\'; i += 1; continue; }
        const ue = nx === 'u' ? unicodeEscape(s, i) : null;
        if (ue) { out += esc(ue.ch); i = ue.end; continue; }
        out += esc(nx);
        i += 2;
        continue;
      }
      if (c === '*' || c === '_') {
        if (!(WORD.test(prev) && WORD.test(s[i + 1] ?? ''))) {
          const e = this.findDelim(s, i + 1, c);
          if (e > i) {
            const inner = this.inline(s.slice(i + 1, e));
            out += c === '*' ? `\\textbf{${inner}}` : `\\emph{${inner}}`;
            i = e + 1;
            continue;
          }
        }
        out += c === '*' ? '*' : '\\_';
        i++;
        continue;
      }
      if (c === '`') {
        const e = scanRaw(s, i);
        if (e < 0) { out += '`'; i++; continue; }
        out += this.raw(s.slice(i, e));
        i = e;
        continue;
      }
      if (c === '$') {
        const e = scanMath(s, i);
        if (e < 0) { out += '\\$'; i++; continue; }
        const inner = s.slice(i + 1, e - 1);
        const display = /^\s/.test(inner) && /\s$/.test(inner) && inner.trim() !== '';
        let end = e, label = null;
        if (display) { const p = this.peekLabel(s, e); if (p) { label = p.label; end = p.end; } }
        out += this.mathOut(inner, display, label);
        i = end;
        continue;
      }
      if (c === '#') {
        const e = scanHash(s, i);
        if (e <= i + 1) { out += '\\#'; i++; continue; }
        let end = e;
        const p = this.peekLabel(s, e);
        let label = null;
        if (p && /^#(figure|table|image|heading|block|align|math\.equation)\b/.test(s.slice(i, e))) { label = p.label; end = p.end; }
        let r = this.code(s.slice(i, e), label);
        if (s[end] === ';') end++;
        out += r;
        i = end;
        continue;
      }
      if (c === '@' && !WORD.test(prev)) {
        const m = /^@([\p{L}\p{N}_][\p{L}\p{N}_\-:.]*)/u.exec(s.slice(i));
        if (m) {
          let key = m[1];
          while (/[.:]$/.test(key)) key = key.slice(0, -1);
          let end = i + 1 + key.length;
          let supp = null;
          if (s[end] === '[') { const e = scanContent(s, end); if (e > 0) { supp = this.inline(s.slice(end + 1, e - 1)); end = e; } }
          out += this.reference(key, supp);
          i = end;
          continue;
        }
      }
      if (c === '<') {
        const m = LABEL_RE.exec(s.slice(i));
        if (m) { out += `\\label{${m[1]}}`; i += m[0].length; continue; }
        out += '\\textless{}';
        i++;
        continue;
      }
      if (c === '/' && s[i + 1] === '/' && prev !== ':') {
        const e = s.indexOf('\n', i);
        const txt = s.slice(i + 2, e < 0 ? n : e).trim();
        out += (out && !/\s$/.test(out) ? ' ' : '') + '% ' + txt + '\n';
        i = e < 0 ? n : e + 1;
        continue;
      }
      if (c === '/' && s[i + 1] === '*') {
        const e = s.indexOf('*/', i + 2);
        const txt = s.slice(i + 2, e < 0 ? n : e);
        out += (out && !out.endsWith('\n') ? '\n' : '') + txt.split('\n').map((l) => '% ' + l.trim()).join('\n') + '\n';
        i = e < 0 ? n : e + 2;
        continue;
      }
      if ((c === 'h') && !WORD.test(prev)) {
        const m = /^https?:\/\/[^\s<>\[\]()"]+/.exec(s.slice(i));
        if (m) {
          let url = m[0].replace(/[.,;:!?]+$/, '');
          out += `\\url{${url.replace(/[%#]/g, '\\$&')}}`;
          i += url.length;
          continue;
        }
      }
      if (c === '-' && s[i + 1] === '?') { out += '\\-'; i += 2; continue; }
      if (c === '.' && s.startsWith('...', i)) { out += '\\ldots{}'; i += 3; continue; }
      if (c === '"') {
        const open = !dq && (!prev || /[\s([{\u2014-]/.test(prev));
        if (open || !dq) { out += '``'; dq = true; } else { out += "''"; dq = false; }
        i++;
        continue;
      }
      if (c === "'" && (!prev || /\s/.test(prev)) && s.indexOf("'", i + 1) > 0) { out += '`'; i++; continue; }
      if (c === '~') { out += '~'; i++; continue; }
      if ('{}$&#%^<>|'.includes(c)) { out += esc(c); i++; continue; }
      if (UNICODE_TEXT_TO_LATEX[c]) { out += UNICODE_TEXT_TO_LATEX[c]; i++; continue; }
      out += c;
      i++;
    }
    return out;
  }

  reference(key, supp) {
    const kind = this.labels.get(key);
    if (kind) {
      if (supp) this.warn('참조의 보충 문구(@label[...])는 무시했습니다.');
      return `\\autoref{${key}}`;
    }
    return supp ? `\\cite[${supp}]{${key}}` : `\\cite{${key}}`;
  }

  raw(src) {
    let n = 0;
    while (src[n] === '`') n++;
    let body = src.slice(n, src.length - n);
    if (n >= 3) {
      const lm = /^([A-Za-z0-9+#-]*)/.exec(body);
      let lang = '';
      if (lm && lm[1] && !/^\s/.test(body)) { lang = lm[1]; body = body.slice(lm[1].length); }
      const blockish = body.includes('\n');
      body = body.replace(/^[ \t]*\n/, '').replace(/\n[ \t]*$/, '');
      if (!blockish) return `\\texttt{${esc(body.trim())}}`;
      // 공통 들여쓰기 제거
      const ls = body.split('\n');
      const ind = Math.min(...ls.filter((l) => l.trim()).map((l) => /^ */.exec(l)[0].length));
      if (Number.isFinite(ind) && ind > 0) body = ls.map((l) => l.slice(ind)).join('\n');
      if (lang) {
        this.pkgs.add('listings');
        const ll = LST_LANGS[lang.toLowerCase()];
        return `\n\\begin{lstlisting}${ll ? `[language=${ll}]` : ''}\n${body}\n\\end{lstlisting}\n`;
      }
      return `\n\\begin{verbatim}\n${body}\n\\end{verbatim}\n`;
    }
    if (n === 2) return '';
    return `\\texttt{${esc(body)}}`;
  }

  mathOut(inner, display, label) {
    const nodes = this.mathNodes(inner);
    const tex = this.mathFromNodes(nodes);
    if (!display) return `$${tex}$`;
    const multi = nodes.some((n) => n.k === 'lb');
    const align = nodes.some((n) => n.k === 'chr' && n.v === '&');
    const numbered = this.eqNumbered;
    const lab = label ? `\\label{${label}}` : '';
    let envOpen, envClose;
    if (!multi && !align) {
      if (numbered) return `\n\\begin{equation}${lab ? '\n  ' + lab : ''}\n  ${tex}\n\\end{equation}\n`;
      return `\n\\[\n  ${tex}\n\\]\n`;
    }
    const inner2 = tex.split('\n').map((l) => '    ' + l.trim()).join('\n');
    const sub = align ? 'aligned' : 'gathered';
    if (numbered) {
      envOpen = `\\begin{equation}${lab ? lab : ''}\n  \\begin{${sub}}`;
      envClose = `  \\end{${sub}}\n\\end{equation}`;
    } else {
      const env = align ? 'align*' : 'gather*';
      return `\n\\begin{${env}}\n${inner2.replace(/^ {2}/gm, '')}\n\\end{${env}}\n`;
    }
    return `\n${envOpen}\n${inner2}\n${envClose}\n`;
  }

  // ── 코드 표현식 ──

  content(v) {
    if (!v) return '';
    switch (v.k) {
      case 'content': return this.blocks(v.src).trim();
      case 'str': return esc(v.v);
      case 'math': return this.mathOut(v.src, /^\s/.test(v.src) && /\s$/.test(v.src), null).trim();
      case 'call': return this.callNode(v, null);
      case 'num': return String(v.raw);
      case 'ident': return v.v === 'none' || v.v === 'auto' ? '' : esc(v.v);
      case 'today': return '\\today';
      default: return '';
    }
  }

  plainText(v) {
    // 메타데이터용
    if (!v) return '';
    if (v.k === 'str') return esc(v.v);
    if (v.k === 'content') return this.inline(v.src.trim()).replace(/\s*\n\s*/g, ' ');
    if (v.k === 'array') return v.items.map((a) => this.plainText(a.value)).join(' \\and ');
    return '';
  }

  length(v, ctx = 'width') {
    if (!v) return null;
    if (v.k === 'num') {
      const { v: x, unit } = v;
      if (unit === '%') return ctx === 'width' ? `${+(x / 100).toFixed(4)}\\textwidth` : `${+(x / 100).toFixed(4)}\\textheight`;
      if (unit === 'fr') return '\\fill';
      if (unit === '') return `${x}pt`;
      return `${x}${unit}`;
    }
    if (v.k === 'raw') {
      const m = /^(-?\d*\.?\d+)(pt|mm|cm|in|em)\s*\+\s*\d+%$/.exec(v.v);
      if (m) return m[1] + m[2];
    }
    this.warn(`길이 값을 변환하지 못했습니다.`);
    return null;
  }

  color(v) {
    if (!v) return null;
    if (v.k === 'ident') {
      if (COLORS[v.v]) return { spec: COLORS[v.v] };
      const m = /^(\w+)\.(lighten|darken)$/.exec(v.v);
      if (m && COLORS[m[1]]) return { spec: COLORS[m[1]] };
    }
    if (v.k === 'call' && v.name === 'rgb') {
      const { pos } = argsOf(v);
      if (pos.length === 1 && pos[0].k === 'str') return { model: 'HTML', spec: pos[0].v.replace('#', '').toUpperCase() };
      if (pos.length >= 3 && pos.every((p) => p.k === 'num')) {
        const vals = pos.slice(0, 3).map((p) => (p.unit === '%' ? Math.round(p.v * 2.55) : Math.round(p.v)));
        return { model: 'RGB', spec: vals.join(',') };
      }
    }
    if (v.k === 'call' && v.name === 'luma') {
      const p = argsOf(v).pos[0];
      if (p && p.k === 'num') return { model: 'gray', spec: String(p.unit === '%' ? p.v / 100 : p.v / 255) };
    }
    if (v.k === 'call' && /\.(lighten|darken|transparentize)$/.test(v.name)) {
      const base = v.name.split('.')[0];
      const m = argsOf(v).pos[0];
      if (COLORS[base] && m && m.k === 'num') {
        const amt = Math.round(m.v);
        if (v.name.endsWith('lighten')) return { spec: `${COLORS[base]}!${100 - amt}` };
        if (v.name.endsWith('darken')) return { spec: `${COLORS[base]}!${100 - amt}!black` };
        return { spec: COLORS[base] };
      }
    }
    this.warn('일부 색상 값을 변환하지 못해 검정으로 바꿨습니다.');
    return { spec: 'black' };
  }

  colorCmd(cmd, col, body) {
    this.pkgs.add('xcolor');
    return col.model ? `\\${cmd}[${col.model}]{${col.spec}}{${body}}` : `\\${cmd}{${col.spec}}{${body}}`;
  }

  code(expr, label) {
    const m = /^#([A-Za-z_][\w-]*)/.exec(expr);
    if (m && KEYWORDS.has(m[1])) return this.statement(m[1], expr.slice(m[0].length).trim(), expr);
    const v = parseValue(expr.slice(1));
    if (v.k === 'call') return this.callNode(v, label);
    if (v.k === 'content') return this.blocks(v.src);
    if (v.k === 'str') return esc(v.v);
    if (v.k === 'today') return '\\today';
    if (v.k === 'ident') {
      if (v.v.startsWith('sym.')) return this.symbolText(v.v.slice(4));
      if (v.v === 'none' || v.v === 'auto') return '';
      if (v.v === 'linebreak') return '\\\\';
    }
    if (v.k === 'math') return this.mathOut(v.src, false, null);
    this.warn(`Typst 코드 '${expr.slice(0, 40)}'은(는) 변환할 수 없어 주석으로 남겼습니다.`);
    return this.commentOut(expr);
  }

  commentOut(expr) {
    return '\n' + expr.split('\n').map((l) => '% [Typst] ' + l).join('\n') + '\n';
  }

  symbolText(name) {
    const tex = TYPST_TO_LATEX.get(name);
    if (tex) return `$${tex}$`;
    this.warn(`기호 sym.${name}을(를) 알 수 없습니다.`);
    return '';
  }

  statement(kw, rest, expr) {
    if (kw === 'set') {
      const v = parseValue(rest.replace(/\s+if\s+[\s\S]*$/, ''));
      if (v.k !== 'call') return this.commentOut(expr);
      const { pos, named } = argsOf(v);
      switch (v.name) {
        case 'document':
          if (named.title) this.meta.title = this.plainText(named.title);
          if (named.author) this.meta.author = this.plainText(named.author);
          return '';
        case 'page': {
          if (named.paper && named.paper.k === 'str') {
            const p = { a4: 'a4paper', 'us-letter': 'letterpaper', a5: 'a5paper', b5: 'b5paper', 'us-legal': 'legalpaper' }[named.paper.v];
            if (p) this.classOpts.push(p);
          }
          if (named.margin) {
            const l = named.margin.k === 'num' ? this.length(named.margin) : null;
            if (l) this.geometry.push(`margin=${l}`);
            else this.warn('page margin 설정 중 일부는 변환하지 못했습니다.');
          }
          if (named.columns && named.columns.k === 'num' && named.columns.v === 2) this.classOpts.push('twocolumn');
          if (named.flipped && named.flipped.k === 'ident' && named.flipped.v === 'true') this.classOpts.push('landscape');
          if (named.numbering && named.numbering.k === 'ident' && named.numbering.v === 'none') return '\\pagestyle{empty}\n';
          return '';
        }
        case 'text': {
          const size = named.size || pos.find((p) => p.k === 'num');
          if (size && size.k === 'num' && size.unit === 'pt' && [10, 11, 12].includes(size.v)) this.classOpts.push(`${size.v}pt`);
          else if (size) this.warn('본문 글자 크기는 10pt/11pt/12pt만 문서 옵션으로 옮길 수 있습니다.');
          if (named.lang && named.lang.k === 'str') {
            const langs = { ko: 'ko', en: null, de: 'ngerman', fr: 'french', es: 'spanish', it: 'italian', ru: 'russian', pt: 'portuguese', nl: 'dutch' };
            if (named.lang.v in langs) this.lang = langs[named.lang.v] ?? this.lang;
          }
          if (named.font && !/Computer Modern/.test(JSON.stringify(named.font))) this.warn('글꼴(font) 설정은 옮기지 않았습니다.');
          return '';
        }
        case 'heading': case 'par': case 'math.equation': case 'enum': case 'list': case 'figure':
        case 'table': case 'block': case 'raw': case 'cite': case 'bibliography': case 'footnote': case 'outline':
          return v.name === 'par' || v.name === 'heading' || v.name === 'math.equation' ? '' : this.commentOut(expr);
      }
      return this.commentOut(expr);
    }
    if (kw === 'include') {
      const v = parseValue(rest);
      if (v.k === 'str') return `\\input{${v.v.replace(/\.typ$/, '')}}`;
    }
    if (kw === 'show') this.warn('#show 규칙은 LaTeX로 옮길 수 없어 주석으로 남겼습니다.');
    else if (kw === 'let') this.warn('#let 정의는 LaTeX로 옮길 수 없어 주석으로 남겼습니다.');
    else if (kw === 'import') this.warn('#import(패키지)는 LaTeX로 옮길 수 없어 주석으로 남겼습니다.');
    else this.warn(`#${kw} 구문은 변환할 수 없어 주석으로 남겼습니다.`);
    return this.commentOut(expr);
  }

  imageCmd(v) {
    const { pos, named } = argsOf(v);
    const path = pos[0] && pos[0].k === 'str' ? pos[0].v : 'image';
    const o = [];
    if (named.width) { const l = this.length(named.width, 'width'); if (l) o.push(`width=${l}`); }
    if (named.height) { const l = this.length(named.height, 'height'); if (l) o.push(`height=${l}`); }
    if (!o.length) o.push('width=\\linewidth');
    if (/\.svg$/i.test(path)) this.warn(`SVG 그림 '${path}'은(는) LaTeX에서 바로 쓸 수 없습니다. PDF/PNG로 바꾸거나 svg 패키지를 쓰세요.`);
    return `\\includegraphics[${o.join(',')}]{${path}}`;
  }

  tableCmd(v, isGrid) {
    const { pos, named } = argsOf(v);
    let ncols = 1;
    let colSpecs = null;
    if (named.columns) {
      if (named.columns.k === 'num') ncols = Math.min(Math.max(Math.floor(named.columns.v) || 1, 1), 100);
      else if (named.columns.k === 'array') {
        ncols = Math.min(Math.max(named.columns.items.length, 1), 100);
        colSpecs = named.columns.items.map((a) => a.value);
      }
    }
    const stroke = isGrid ? false : !(named.stroke && named.stroke.k === 'ident' && named.stroke.v === 'none');
    const alignOf = (a) => {
      if (!a) return 'l';
      const t = a.k === 'ident' ? a.v : a.k === 'raw' ? a.v : '';
      if (/center/.test(t)) return 'c';
      if (/right|end/.test(t)) return 'r';
      return 'l';
    };
    let aligns = new Array(ncols).fill('l');
    if (named.align) {
      if (named.align.k === 'array') aligns = Array.from({ length: ncols }, (_, k) => alignOf(named.align.items[k % named.align.items.length]?.value));
      else aligns = new Array(ncols).fill(alignOf(named.align));
    }
    const colDefs = aligns.map((a, k) => {
      const w = colSpecs && colSpecs[k];
      if (w && w.k === 'num' && w.unit && w.unit !== 'fr' && w.unit !== '%') return `p{${w.v}${w.unit}}`;
      if (w && w.k === 'num' && w.unit === '%') return `p{${+(w.v / 100).toFixed(3)}\\linewidth}`;
      return a;
    });
    const spec = stroke ? `|${colDefs.join('|')}|` : colDefs.join('');
    const rows = [];
    let cur = [];
    let curCols = 0;
    const flush = () => { if (cur.length) { rows.push({ cells: cur }); cur = []; curCols = 0; } };
    const addCell = (v2) => {
      let colspan = 1, txt;
      if (v2.k === 'call' && v2.name === `${isGrid ? 'grid' : 'table'}.cell`) {
        const a = argsOf(v2);
        if (a.named.colspan && a.named.colspan.k === 'num') colspan = a.named.colspan.v;
        if (a.named.rowspan && a.named.rowspan.k === 'num') this.warn('rowspan은 LaTeX(multirow)로 정확히 옮기기 어려워 무시했습니다.');
        txt = this.content(a.pos[a.pos.length - 1]).replace(/\s*\n\s*/g, ' ');
        if (colspan > 1) txt = `\\multicolumn{${colspan}}{${stroke ? '|c|' : 'c'}}{${txt}}`;
      } else txt = this.content(v2).replace(/\n\n+/g, ' \\newline ').replace(/\s*\n\s*/g, ' ');
      cur.push(txt);
      curCols += colspan;
      if (curCols >= ncols) flush();
    };
    const hlines = [];
    let headerRows = 0;
    for (const p of pos) {
      if (p.k === 'call' && /\.(header|footer)$/.test(p.name)) {
        const a = argsOf(p);
        a.pos.forEach(addCell);
        flush();
        if (p.name.endsWith('header')) headerRows = rows.length;
        continue;
      }
      if (p.k === 'call' && /\.hline$/.test(p.name)) { flush(); hlines.push(rows.length); continue; }
      if (p.k === 'call' && /\.vline$/.test(p.name)) continue;
      addCell(p);
    }
    if (cur.length) { while (curCols < ncols) { cur.push(''); curCols++; } flush(); }
    const L = [`\\begin{tabular}{${spec}}`];
    const hl = (k) => { if (stroke || hlines.includes(k)) L.push('\\hline'); };
    hl(0);
    rows.forEach((r, k) => {
      L.push('  ' + r.cells.join(' & ') + ' \\\\');
      if (stroke || hlines.includes(k + 1)) L.push('\\hline');
      else if (headerRows && k + 1 === headerRows && !stroke && !hlines.length) { /* 머리 행: 선 없음 */ }
    });
    L.push('\\end{tabular}');
    return L.join('\n');
  }

  textSize(v) {
    if (!v || v.k !== 'num') return null;
    let rel = null;
    if (v.unit === 'em') rel = v.v;
    else if (v.unit === 'pt') rel = v.v / 11;
    if (rel === null) return null;
    const steps = [[0.6, 'tiny'], [0.75, 'scriptsize'], [0.85, 'footnotesize'], [0.95, 'small'], [1.1, null], [1.3, 'large'], [1.6, 'Large'], [1.9, 'LARGE'], [2.3, 'huge'], [Infinity, 'Huge']];
    for (const [lim, name] of steps) if (rel < lim) return name;
    return null;
  }

  callNode(v, label) {
    const { pos, named } = argsOf(v);
    const last = pos.length ? pos[pos.length - 1] : null;
    const body = () => this.content(last);
    const inl = () => this.content(last).replace(/\n\n+/g, ' ').trim();
    const name = v.name;
    switch (name) {
      case 'strong': return `\\textbf{${inl()}}`;
      case 'emph': return `\\emph{${inl()}}`;
      case 'underline': return `\\underline{${inl()}}`;
      case 'strike': this.pkgs.add('ulem'); return `\\sout{${inl()}}`;
      case 'overline': this.warn('텍스트 윗줄(overline)은 밑줄 없이 내용만 옮겼습니다.'); return inl();
      case 'smallcaps': return `\\textsc{${inl()}}`;
      case 'super': return `\\textsuperscript{${inl()}}`;
      case 'sub': return `\\textsubscript{${inl()}}`;
      case 'upper': return inl().toUpperCase();
      case 'lower': return inl().toLowerCase();
      case 'highlight': {
        const col = named.fill ? this.color(named.fill) : { spec: 'yellow' };
        return this.colorCmd('colorbox', col, inl());
      }
      case 'text': {
        let t = body();
        const fill = named.fill || pos.slice(0, -1).find((p) => p.k === 'ident' && COLORS[p.v] || (p.k === 'call' && /^(rgb|luma)$/.test(p.name)));
        const size = named.size || pos.slice(0, -1).find((p) => p.k === 'num');
        if (named.weight && ((named.weight.k === 'str' && /bold|semibold|black|extrabold/.test(named.weight.v)) || (named.weight.k === 'num' && named.weight.v >= 600))) t = `\\textbf{${t}}`;
        if (named.style && named.style.k === 'str' && /italic|oblique/.test(named.style.v)) t = `\\textit{${t}}`;
        if (fill) t = this.colorCmd('textcolor', this.color(fill), t);
        const sz = this.textSize(size);
        if (sz) t = `{\\${sz} ${t}}`;
        return t;
      }
      case 'raw': {
        const code = pos[0] && pos[0].k === 'str' ? pos[0].v : '';
        const lang = named.lang && named.lang.k === 'str' ? named.lang.v : '';
        const block = named.block && named.block.k === 'ident' && named.block.v === 'true';
        if (block || code.includes('\n')) return this.raw('```' + lang + '\n' + code + '\n```');
        return `\\texttt{${esc(code)}}`;
      }
      case 'link': {
        const dest = pos[0];
        const txt = pos.length > 1 ? inl() : null;
        if (dest && dest.k === 'str') {
          const u = dest.v.replace(/[%#]/g, '\\$&');
          return txt !== null ? `\\href{${u}}{${txt}}` : `\\url{${u}}`;
        }
        if (dest && dest.k === 'label') return `\\hyperref[${dest.v}]{${txt ?? dest.v}}`;
        return txt ?? '';
      }
      case 'footnote': return `\\footnote{${inl()}}`;
      case 'cite': {
        const key = pos[0] && pos[0].k === 'label' ? pos[0].v : pos[0] && pos[0].k === 'call' && pos[0].name === 'label' ? argsOf(pos[0]).pos[0]?.v : null;
        if (!key) return '';
        const supp = named.supplement ? this.content(named.supplement) : null;
        const form = named.form && named.form.k === 'str' ? named.form.v : named.form && named.form.k === 'ident' ? named.form.v : 'normal';
        const opt = supp ? `[${supp}]` : '';
        if (form === 'prose') { this.pkgs.add('natbib'); return `\\citet${opt}{${key}}`; }
        if (form === 'author') { this.pkgs.add('natbib'); return `\\citeauthor{${key}}`; }
        if (form === 'year') { this.pkgs.add('natbib'); return `\\citeyear{${key}}`; }
        if (form === 'none') return `\\nocite{${key}}`;
        return `\\cite${opt}{${key}}`;
      }
      case 'ref': {
        const key = pos[0] && pos[0].k === 'label' ? pos[0].v : pos[0] && pos[0].k === 'call' && pos[0].name === 'label' ? argsOf(pos[0]).pos[0]?.v : null;
        if (!key) return '';
        if (named.supplement && named.supplement.k === 'ident' && named.supplement.v === 'none') {
          return this.labels.get(key) === 'equation' ? `\\eqref{${key}}` : `\\ref{${key}}`;
        }
        return this.reference(key, null);
      }
      case 'label': return pos[0] && pos[0].k === 'str' ? `\\label{${pos[0].v}}` : '';
      case 'image': return this.imageCmd(v) + (label ? `\\label{${label}}` : '');
      case 'figure': {
        const inner = pos[0];
        const isTable = (inner && inner.k === 'call' && inner.name === 'table') || (named.kind && ((named.kind.k === 'ident' && named.kind.v === 'table') || (named.kind.k === 'str' && named.kind.v === 'table')));
        let content;
        if (inner && inner.k === 'call' && inner.name === 'image') content = this.imageCmd(inner);
        else if (inner && inner.k === 'call' && (inner.name === 'table' || inner.name === 'grid')) content = this.tableCmd(inner, inner.name === 'grid');
        else content = this.content(inner);
        const cap = named.caption ? this.content(named.caption.k === 'call' && named.caption.name === 'figure.caption' ? argsOf(named.caption).pos.at(-1) : named.caption).replace(/\s*\n\s*/g, ' ') : null;
        const env = isTable ? 'table' : 'figure';
        const L = [`\\begin{${env}}[htbp]`, '  \\centering'];
        const capLines = cap !== null ? [`  \\caption{${cap}}`] : [];
        if (label) capLines.push(`  \\label{${label}}`);
        if (isTable) L.push(...capLines);
        L.push(...content.split('\n').map((l) => '  ' + l));
        if (!isTable) L.push(...capLines);
        L.push(`\\end{${env}}`);
        return '\n' + L.join('\n') + '\n';
      }
      case 'table': case 'grid': {
        const t = this.tableCmd(v, name === 'grid');
        return `\n\\begin{center}\n${t}${label ? `\n\\label{${label}}` : ''}\n\\end{center}\n`;
      }
      case 'align': {
        const a = pos.find((p) => p.k === 'ident' || p.k === 'raw');
        const t = a ? (a.k === 'ident' ? a.v : a.v) : 'center';
        const env = /center/.test(t) ? 'center' : /right|end/.test(t) ? 'flushright' : 'flushleft';
        return `\n\\begin{${env}}\n${body()}\n\\end{${env}}\n`;
      }
      case 'quote': {
        const isBlock = named.block && named.block.k === 'ident' && named.block.v === 'true';
        const attr = named.attribution ? this.content(named.attribution) : null;
        if (!isBlock) return `\`\`${inl()}''`;
        return `\n\\begin{quote}\n${body()}${attr ? `\n\\par\\hfill--- ${attr}` : ''}\n\\end{quote}\n`;
      }
      case 'heading': {
        const lv = named.level && named.level.k === 'num' ? named.level.v : 1;
        const cmds = ['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'];
        const unnum = (named.numbering && named.numbering.k === 'ident' && named.numbering.v === 'none') || !this.headingNumbered;
        return `\\${cmds[Math.min(lv, 5) - 1]}${unnum ? '*' : ''}{${inl()}}` + (label ? `\\label{${label}}` : '');
      }
      case 'title': {
        this.meta.title = last ? inl() : this.meta.title;
        return '\\maketitle';
      }
      case 'v': case 'h': {
        const l = pos[0];
        if (l && l.k === 'num' && l.unit === 'fr') return name === 'v' ? '\n\\vfill\n' : '\\hfill{}';
        const len = this.length(l, name === 'v' ? 'height' : 'width');
        if (!len) return '';
        return name === 'v' ? `\n\\vspace{${len}}\n` : `\\hspace{${len}}`;
      }
      case 'pagebreak': return '\n\\newpage\n';
      case 'colbreak': this.pkgs.add('multicol'); return '\n\\columnbreak\n';
      case 'linebreak': return '\\\\\n';
      case 'parbreak': return '\n\n';
      case 'outline': {
        const tgt = named.target;
        const src = tgt ? JSON.stringify(tgt) : '';
        if (/image/.test(src)) return '\n\\listoffigures\n';
        if (/table/.test(src)) return '\n\\listoftables\n';
        return '\n\\tableofcontents\n';
      }
      case 'bibliography': {
        const files = pos[0] ? (pos[0].k === 'str' ? [pos[0].v] : pos[0].k === 'array' ? pos[0].items.map((a) => a.value.v) : []) : [];
        const style = named.style && named.style.k === 'str' ? named.style.v : 'ieee';
        const bst = { ieee: 'ieeetr', apa: 'apalike', alphanumeric: 'alpha', 'chicago-author-date': 'plainnat', 'american-psychological-association': 'apalike' }[style] ?? 'plain';
        if (files.some((f) => /\.ya?ml$/.test(f))) this.warn('Hayagriva(.yml) 참고문헌은 LaTeX에서 쓸 수 없습니다. .bib 파일로 바꾸세요.');
        return `\n\\bibliographystyle{${bst}}\n\\bibliography{${files.map((f) => f.replace(/\.bib$/, '')).join(',')}}\n`;
      }
      case 'lorem': {
        // 지나치게 큰 값으로 브라우저가 멈추지 않게 1만 단어로 제한
        const k = pos[0] && pos[0].k === 'num' ? Math.min(Math.max(Math.floor(pos[0].v), 0), 10000) : 50;
        const words = [];
        for (let j = 0; j < k; j++) words.push(LOREM[j % LOREM.length]);
        return words.join(' ').replace(/[,.]?$/, '.');
      }
      case 'columns': {
        this.pkgs.add('multicol');
        const nc = pos[0] && pos[0].k === 'num' ? pos[0].v : 2;
        return `\n\\begin{multicols}{${nc}}\n${body()}\n\\end{multicols}\n`;
      }
      case 'box': case 'rect': case 'block': case 'square': case 'circle': case 'ellipse': {
        const hasStroke = named.stroke && !(named.stroke.k === 'ident' && named.stroke.v === 'none');
        const b = pos.length ? body() : '';
        if ((name === 'rect' || hasStroke) && b) return name === 'block' ? `\n\\noindent\\fbox{\\parbox{\\dimexpr\\linewidth-2\\fboxsep-2\\fboxrule}{${b}}}\n` : `\\fbox{${b}}`;
        if (named.fill && b) return this.colorCmd('colorbox', this.color(named.fill), b);
        return b;
      }
      case 'pad': case 'place': case 'stack': case 'scale': case 'rotate': case 'move': case 'layout': case 'context':
      case 'par': case 'set': case 'repeat': case 'measure':
        if (!pos.length) return '';
        if (name !== 'pad') this.warn(`#${name}(...)는 레이아웃 효과 없이 내용만 옮겼습니다.`);
        return pos.filter((p) => p.k === 'content' || p.k === 'str' || p.k === 'call').map((p) => this.content(p)).join('\n');
      case 'hide': return `\\phantom{${inl()}}`;
      case 'list': case 'enum': {
        const env = name === 'list' ? 'itemize' : 'enumerate';
        return `\n\\begin{${env}}\n${pos.map((p) => `  \\item ${this.content(p)}`).join('\n')}\n\\end{${env}}\n`;
      }
      case 'terms': return pos.map((p) => this.content(p)).join('\n');
      case 'smartquote': return named.double && named.double.v === 'false' ? "'" : '"';
      case 'sym': return '';
      case 'counter': case 'state': case 'query': case 'locate': case 'here':
        this.warn(`#${name}는 LaTeX로 옮길 수 없어 제거했습니다.`);
        return '';
      case 'datetime.today': return '\\today';
      case 'math.equation': {
        const m = pos.find((p) => p.k === 'math');
        if (!m) return '';
        const saved = this.eqNumbered;
        if (named.numbering && named.numbering.k === 'ident' && named.numbering.v === 'none') this.eqNumbered = false;
        const isBlock = named.block && named.block.k === 'ident' && named.block.v === 'true';
        const r = this.mathOut(m.src, isBlock, label);
        this.eqNumbered = saved;
        return r;
      }
    }
    if (name.startsWith('sym.')) return this.symbolText(name.slice(4));
    if (name === 'table.cell' || name === 'grid.cell') return this.content(last);
    // 알 수 없는 함수: 내용 인자가 있으면 내용만 남긴다
    const contentArgs = pos.filter((p) => p.k === 'content');
    this.warn(`함수 #${name}(...)는 알 수 없어 ${contentArgs.length ? '내용만 남겼습니다' : '주석으로 남겼습니다'}.`);
    if (contentArgs.length) return contentArgs.map((p) => this.content(p)).join(' ');
    return this.commentOut('#' + name + '(...)');
  }

  // ── 수식 ──

  mathNodes(src) {
    const toks = tokenizeTypstMath(src);
    return new TypstMathParser(toks, this).parseSeq(0, toks.length);
  }

  mathFromNodes(nodes) {
    return this.renderNodes(nodes).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
  }

  math(src) {
    return this.mathFromNodes(this.mathNodes(src));
  }

  renderNodes(nodes) {
    let out = '';
    for (const nd of nodes) {
      const s = this.renderNode(nd);
      if (!s) continue;
      if (out) {
        if (nd.sp) out += ' ';
        else if (/\\[A-Za-z]+$/.test(out) && /^[A-Za-z0-9]/.test(s)) out += ' ';
      }
      out += s;
    }
    return out;
  }

  // 첨자·분수 인자: 바깥 괄호 그룹은 벗긴다
  renderOperand(nd) {
    if (nd && nd.k === 'group' && nd.open === '(' && nd.close === ')') return this.renderNodes(nd.inner).trim();
    return nd ? this.renderNode(nd).trim() : '';
  }

  script(s) {
    if (s.length === 1 || /^\\[A-Za-z]+$/.test(s)) return s;
    return `{${s}}`;
  }

  renderNode(nd) {
    switch (nd.k) {
      case 'id': return this.mathIdent(nd.v);
      case 'num': return nd.v;
      case 'text': return this.mathString(nd.v);
      case 'esc': return { '{': '\\{', '}': '\\}', '#': '\\#', $: '\\$', '%': '\\%', '&': '\\&', _: '\\_', '^': '\\hat{}', '~': '\\sim', '\\': '\\backslash', ' ': '\\ ' }[nd.v] ?? nd.v;
      case 'chr': return this.mathChar(nd.v);
      case 'sym': return TYPST_TO_LATEX.get(nd.v) ?? nd.v;
      case 'lb': return '\\\\\n';
      case 'code': return this.mathCode(nd.v);
      case 'group': {
        const inner = this.renderNodes(nd.inner);
        if (/\\(frac|sum|int|prod|begin|binom|dfrac|sqrt|oint|iint)/.test(inner)) return `\\left${nd.open === '{' ? '\\{' : nd.open} ${inner} \\right${nd.close === '}' ? '\\}' : nd.close}`;
        return `${nd.open}${inner}${nd.close}`;
      }
      case 'attach': return this.renderAttach(nd);
      case 'frac': return `\\frac{${this.renderOperand(nd.num)}}{${this.renderOperand(nd.den)}}`;
      case 'call': return this.mathCall(nd);
    }
    return '';
  }

  mathIdent(v) {
    if (v.length === 1) return v;
    if (TYPST_SPACES[v]) return TYPST_SPACES[v];
    const t = TYPST_TO_LATEX.get(v);
    if (t) return t;
    if (v === 'dif') return '\\mathrm{d}';
    if (v === 'Dif') return '\\mathrm{D}';
    // 수식어가 붙은 기호: 기본 이름으로 대체
    if (v.includes('.')) {
      const parts = v.split('.');
      for (let k = parts.length - 1; k > 0; k--) {
        const t2 = TYPST_TO_LATEX.get(parts.slice(0, k).join('.'));
        if (t2) { this.warn(`기호 ${v}을(를) 정확히 옮길 수 없어 ${t2}(으)로 근사했습니다.`); return t2; }
      }
    }
    this.warn(`수식 식별자 '${v}'을(를) 알 수 없어 \\mathrm{${v}}(으)로 남겼습니다.`);
    return `\\mathrm{${v}}`;
  }

  mathString(v) {
    return `\\text{${esc(v)}}`;
  }

  mathChar(c) {
    if (c === '{') return '\\{';
    if (c === '}') return '\\}';
    if (c === '%') return '\\%';
    if (c === '#') return '\\#';
    if (c.charCodeAt(0) < 128) return c;
    if (UNICODE_TO_LATEX.has(c)) return UNICODE_TO_LATEX.get(c);
    if (HANGUL.test(c)) return `\\text{${c}}`;
    return c;
  }

  mathCode(v) {
    const val = parseValue(v);
    if (val.k === 'ident') {
      if (val.v === 'none' || val.v === 'auto') return '';
      if (val.v.startsWith('sym.')) return TYPST_TO_LATEX.get(val.v.slice(4)) ?? '';
    }
    if (val.k === 'str') return this.mathString(val.v);
    if (val.k === 'call') {
      const { pos, named } = argsOf(val);
      if (val.name === 'h') { const l = this.length(pos[0]); return l ? (l === '\\fill' ? '\\hfill' : `\\hspace{${l}}`) : ''; }
      if (val.name === 'text') {
        const inner = pos.at(-1);
        const s = inner && inner.k === 'math' ? this.math(inner.src) : inner ? `\\text{${this.content(inner)}}` : '';
        if (named.fill) return this.colorCmd('textcolor', this.color(named.fill), s);
        return s;
      }
      if (val.name === 'hide') { const inner = pos.at(-1); return `\\phantom{${inner && inner.k === 'math' ? this.math(inner.src) : ''}}`; }
      if (val.name === 'box' || val.name === 'rect') {
        const inner = pos.at(-1);
        if (inner && inner.k === 'math') return `\\boxed{${this.math(inner.src)}}`;
      }
    }
    if (val.k === 'math') return this.math(val.src);
    this.warn(`수식 안의 코드 '#${v.slice(0, 30)}'은(는) 변환할 수 없어 제거했습니다.`);
    return '';
  }

  renderAttach(nd) {
    let base = nd.base;
    let b;
    // limits(x)^a → \overset 등
    if (base.k === 'call' && (base.name === 'limits' || base.name === 'stretch' || base.name === 'scripts')) {
      const innerNodes = base.args[0]?.nodes || [];
      const inner = this.renderNodes(innerNodes).trim();
      const isArrow = /\\(to|rightarrow|leftarrow|Rightarrow|Leftarrow|leftrightarrow|mapsto|longrightarrow|longleftarrow|Leftrightarrow)$/.test(inner);
      if (base.name === 'stretch' && isArrow && (nd.sup || nd.sub)) {
        const cmd = { '\\to': 'xrightarrow', '\\rightarrow': 'xrightarrow', '\\longrightarrow': 'xrightarrow', '\\leftarrow': 'xleftarrow', '\\longleftarrow': 'xleftarrow', '\\Rightarrow': 'xRightarrow', '\\Leftarrow': 'xLeftarrow', '\\leftrightarrow': 'xleftrightarrow', '\\Leftrightarrow': 'xLeftrightarrow', '\\mapsto': 'xmapsto' }[inner] ?? 'xrightarrow';
        return `\\${cmd}${nd.sub ? `[${this.renderOperand(nd.sub)}]` : ''}{${nd.sup ? this.renderOperand(nd.sup) : ''}}`;
      }
      const isBigOp = /^\\(sum|prod|int|oint|bigcup|bigcap|lim|max|min|sup|inf|coprod|bigoplus|bigotimes|operatorname\*?\{[^}]*\})$/.test(inner);
      if (!isBigOp && base.name !== 'scripts') {
        let r = inner;
        if (nd.sup) r = `\\overset{${this.renderOperand(nd.sup)}}{${r}}`;
        if (nd.sub) r = `\\underset{${this.renderOperand(nd.sub)}}{${r}}`;
        return r;
      }
      b = inner + (base.name === 'limits' ? '\\limits' : '\\nolimits');
    } else {
      b = this.renderNode(base);
      if (!b.trim() || (base.k === 'text' && base.v === '')) b = '{}';
      else if (base.k === 'attach' || base.k === 'frac') b = `{${b}}`;
    }
    b += "'".repeat(nd.primes || 0);
    if (nd.sub) b += '_' + this.script(this.renderOperand(nd.sub));
    if (nd.sup) b += '^' + this.script(this.renderOperand(nd.sup));
    return b;
  }

  argLatex(arg) { return this.renderNodes(arg.nodes).trim(); }

  mathCall(nd) {
    const name = nd.name;
    const pos = nd.args.filter((a) => !a.name);
    const named = Object.fromEntries(nd.args.filter((a) => a.name).map((a) => [a.name, a.raw.trim()]));
    const A = (k) => (pos[k] ? this.argLatex(pos[k]) : '');
    switch (name) {
      case 'frac': return `\\frac{${A(0)}}{${A(1)}}`;
      case 'binom': return `\\binom{${A(0)}}{${pos.slice(1).map((p) => this.argLatex(p)).join(', ')}}`;
      case 'sqrt': return `\\sqrt{${A(0)}}`;
      case 'root': return `\\sqrt[${A(0)}]{${A(1)}}`;
      case 'abs': return `\\left| ${A(0)} \\right|`;
      case 'norm': return `\\left\\| ${A(0)} \\right\\|`;
      case 'floor': return `\\left\\lfloor ${A(0)} \\right\\rfloor`;
      case 'ceil': return `\\left\\lceil ${A(0)} \\right\\rceil`;
      case 'round': return `\\left\\lfloor ${A(0)} \\right\\rceil`;
      case 'lr': {
        // 쉼표로 나뉜 인자도 하나의 본문으로 합친다
        const nodes = pos.flatMap((p, k) => (k ? [{ k: 'chr', v: ',' }, ...p.nodes] : p.nodes));
        if (nodes.length === 1 && nodes[0].k === 'group') {
          const g = nodes[0];
          const o = g.open === '{' ? '\\{' : g.open, c = g.close === '}' ? '\\}' : g.close;
          return `\\left${o} ${this.renderNodes(g.inner)} \\right${c}`;
        }
        const isDelim = (x) => x && ((x.k === 'chr' && /^[()[\]|{}⟨⟩⌊⌋⌈⌉‖]$/.test(x.v)) || (x.k === 'esc' && /^[{}()|[\]]$/.test(x.v)) || (x.k === 'sym' && x.v === '||') || (x.k === 'id' && /^(angle|chevron|floor|ceil|bracket|paren|brace)\.[lr]/.test(x.v)));
        const d = (x) => {
          if (!x) return '.';
          if (x.k === 'chr' || x.k === 'esc') return { '{': '\\{', '}': '\\}', '⟨': '\\langle', '⟩': '\\rangle', '‖': '\\|', '⌊': '\\lfloor', '⌋': '\\rfloor', '⌈': '\\lceil', '⌉': '\\rceil' }[x.v] ?? x.v;
          if (x.k === 'sym') return '\\|';
          return this.mathIdent(x.v);
        };
        let first = nodes[0], lastN = nodes[nodes.length - 1];
        const L = isDelim(first) ? d(first) : '.';
        const R = nodes.length > 1 && isDelim(lastN) ? d(lastN) : '.';
        const inner = nodes.slice(isDelim(first) ? 1 : 0, R !== '.' ? -1 : undefined);
        return `\\left${L} ${this.renderNodes(inner)} \\right${R}`;
      }
      case 'mid': {
        const x = A(0);
        return x === '|' ? '\\mid' : `\\middle${x}`;
      }
      case 'op': {
        const raw = pos[0] ? pos[0].nodes : [];
        const txt = raw.length === 1 && raw[0].k === 'text' ? esc(raw[0].v) : A(0);
        const lim = named.limits === '#true';
        return `\\operatorname${lim ? '*' : ''}{${txt}}`;
      }
      case 'mat': case 'vec': {
        const delim = (named.delim ?? '').replace(/^#/, '');
        const env = { '': 'pmatrix', '"("': 'pmatrix', '"["': 'bmatrix', '"{"': 'Bmatrix', '"|"': 'vmatrix', '"||"': 'Vmatrix', none: 'matrix' }[delim] ?? 'pmatrix';
        let rows;
        if (name === 'vec') rows = pos.map((p) => this.argLatex(p));
        else {
          rows = [];
          let cur = [];
          for (const a of pos) { cur.push(this.argLatex(a)); if (a.rowEnd) { rows.push(cur.join(' & ')); cur = []; } }
          if (cur.length) rows.push(cur.join(' & '));
        }
        return `\\begin{${env}} ${rows.join(' \\\\ ')} \\end{${env}}`;
      }
      case 'cases': {
        const rows = pos.map((p) => this.argLatex(p));
        const env = named.reverse === '#true' ? 'rcases' : 'cases';
        return `\\begin{${env}} ${rows.join(' \\\\ ')} \\end{${env}}`;
      }
      case 'display': return `{\\displaystyle ${A(0)}}`;
      case 'inline': return `{\\textstyle ${A(0)}}`;
      case 'script': return `{\\scriptstyle ${A(0)}}`;
      case 'sscript': return `{\\scriptscriptstyle ${A(0)}}`;
      case 'cancel': {
        this.pkgs.add('cancel');
        const c = named.cross === '#true' ? 'xcancel' : named.inverted === '#true' ? 'bcancel' : 'cancel';
        return `\\${c}{${A(0)}}`;
      }
      case 'class': return A(1);
      case 'limits': case 'scripts': case 'stretch': return A(0);
      case 'attach': {
        let r = A(0);
        const t = named.t ? this.math(named.t) : null, b = named.b ? this.math(named.b) : null;
        if (b) r += '_' + this.script(b);
        if (t) r += '^' + this.script(t);
        return r;
      }
      case 'overbrace': case 'underbrace': case 'overbracket': case 'underbracket': {
        const ann = pos[1] ? this.argLatex(pos[1]) : null;
        const s = `\\${name}{${A(0)}}`;
        if (!ann) return s;
        return name.startsWith('over') ? `${s}^{${ann}}` : `${s}_{${ann}}`;
      }
      case 'primes': return "'".repeat(parseInt(A(0), 10) || 1);
      case 'accent': return A(0);
    }
    if (TYPST_FONTS[name]) {
      if (name === 'scr') this.pkgs.add('mathrsfs');
      const raw = pos[0] ? pos[0].nodes : [];
      let inner;
      if (raw.length === 1 && raw[0].k === 'text') inner = esc(raw[0].v);
      else inner = A(0);
      if (name === 'bold' && /\\[A-Za-z]/.test(inner)) return `\\boldsymbol{${inner}}`;
      return `\\${TYPST_FONTS[name]}{${inner}}`;
    }
    if (TYPST_ACCENTS[name]) {
      if (/brace|bracket/.test(name)) return `\\${TYPST_ACCENTS[name]}{${A(0)}}`;
      return `\\${TYPST_ACCENTS[name]}{${A(0)}}`;
    }
    // 연산자/기호 뒤에 괄호가 붙은 경우: sin(x) 등
    const sym = TYPST_TO_LATEX.get(name);
    const argsStr = nd.args.map((a) => (a.name ? `${a.name}: ${a.raw}` : this.argLatex(a))).join(', ');
    if (sym) return `${sym}(${argsStr})`;
    this.warn(`수식 함수 ${name}(...)을(를) 알 수 없어 \\operatorname{${name}}(...)(으)로 남겼습니다.`);
    return `\\operatorname{${name}}(${argsStr})`;
  }
}

// ───────────────────────── Typst 수식 토큰화·파싱 ─────────────────────────

const SHORTHANDS = ['<==>', '<-->', '|=>', '|->', '-->', '==>', '<==', '<--', '<=>', '<->', '->', '<-', '=>', '<=', '>=', '!=', '<<<', '>>>', '<<', '>>', '...', '::=', ':=', '=:', '||', '[|', '|]', '~~'];
SHORTHANDS.sort((a, b) => b.length - a.length);

function tokenizeTypstMath(s) {
  const toks = [];
  let i = 0, sp = false;
  const push = (t) => { t.sp = sp; sp = false; toks.push(t); };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { sp = true; i++; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const k = s.indexOf('*/', i + 2); i = k < 0 ? s.length : k + 2; continue; }
    if (c === '"') {
      const e = scanString(s, i);
      const end = e < 0 ? s.length : e;
      push({ t: 'str', v: unescapeStr(s.slice(i + 1, end - 1)) });
      i = end;
      continue;
    }
    if (c === '\\') {
      const nx = s[i + 1];
      if (nx === undefined || /\s/.test(nx)) { push({ t: 'lb' }); i += 1; continue; }
      const ue = nx === 'u' ? unicodeEscape(s, i) : null;
      if (ue) { push({ t: 'chr', v: ue.ch }); i = ue.end; continue; }
      push({ t: 'esc', v: nx });
      i += 2;
      continue;
    }
    if (c === '#') {
      const e = scanHash(s, i);
      push({ t: 'code', v: s.slice(i + 1, e) });
      i = e > i + 1 ? e : i + 1;
      continue;
    }
    const sh = SHORTHANDS.find((x) => s.startsWith(x, i));
    if (sh) { push({ t: 'sym', v: sh }); i += sh.length; continue; }
    if (/[A-Za-z]/.test(c)) {
      let j = i;
      while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
      if (j - i > 1) {
        while (s[j] === '.' && /[A-Za-z]/.test(s[j + 1] ?? '')) {
          j++;
          while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
        }
      }
      push({ t: 'id', v: s.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(c)) {
      const m = /^\d+(\.\d+)?/.exec(s.slice(i));
      push({ t: 'num', v: m[0] });
      i += m[0].length;
      continue;
    }
    const ch = String.fromCodePoint(s.codePointAt(i));
    push({ t: 'chr', v: ch });
    i += ch.length;
  }
  // 괄호 짝 맞추기
  const stack = [];
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.t !== 'chr') continue;
    if (t.v === '(') stack.push(k);
    else if (t.v === ')' && stack.length) { const o = stack.pop(); toks[o].match = k; t.match = o; }
  }
  return toks;
}

const NAMED_ARGS = new Set(['delim', 'augment', 'gap', 'row-gap', 'column-gap', 'size', 'reverse', 'limits', 'cross', 'inverted', 'length', 'angle', 'stroke', 'align', 't', 'b', 'tl', 'bl', 'tr', 'br', 'base']);

class TypstMathParser {
  constructor(toks, conv) { this.toks = toks; this.conv = conv; }

  parseSeq(a, b) {
    const items = [];
    let i = a;
    while (i < b) {
      const sp = this.toks[i].sp;
      let [node, j] = this.primary(i, b);
      // 첨자·프라임
      for (;;) {
        const t = this.toks[j];
        if (j >= b || !t) break;
        if (t.t === 'chr' && t.v === "'" ) {
          if (node.k !== 'attach') node = { k: 'attach', base: node, primes: 0 };
          node.primes = (node.primes || 0) + 1;
          j++;
          continue;
        }
        if (t.t === 'chr' && (t.v === '_' || t.v === '^') && j + 1 < b) {
          const [arg, k] = this.primary(j + 1, b);
          if (node.k !== 'attach' || node[t.v === '_' ? 'sub' : 'sup']) node = { k: 'attach', base: node, primes: 0 };
          node[t.v === '_' ? 'sub' : 'sup'] = arg;
          j = k;
          continue;
        }
        break;
      }
      node.sp = sp;
      items.push(node);
      i = j;
    }
    // 분수
    const res = [];
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      if (it.k === 'chr' && it.v === '/' && res.length && k + 1 < items.length) {
        const num = res.pop();
        const den = items[++k];
        res.push({ k: 'frac', num, den, sp: num.sp });
        continue;
      }
      res.push(it);
    }
    return res;
  }

  primary(i, b) {
    const t = this.toks[i];
    if (!t) return [{ k: 'chr', v: '' }, i + 1];
    if (t.t === 'chr' && t.v === '(' && t.match !== undefined && t.match < b) {
      return [{ k: 'group', open: '(', close: ')', inner: this.parseSeq(i + 1, t.match) }, t.match + 1];
    }
    if (t.t === 'id') {
      const nx = this.toks[i + 1];
      if (t.v.length > 1 && nx && nx.t === 'chr' && nx.v === '(' && !nx.sp && nx.match !== undefined && nx.match < b) {
        return [{ k: 'call', name: t.v, args: this.args(i + 2, nx.match) }, nx.match + 1];
      }
      return [{ k: 'id', v: t.v }, i + 1];
    }
    switch (t.t) {
      case 'num': return [{ k: 'num', v: t.v }, i + 1];
      case 'str': return [{ k: 'text', v: t.v }, i + 1];
      case 'esc': return [{ k: 'esc', v: t.v }, i + 1];
      case 'sym': return [{ k: 'sym', v: t.v }, i + 1];
      case 'code': return [{ k: 'code', v: t.v }, i + 1];
      case 'lb': return [{ k: 'lb' }, i + 1];
    }
    return [{ k: 'chr', v: t.v }, i + 1];
  }

  args(a, b) {
    const args = [];
    let start = a;
    const raw = (x, y) => this.toks.slice(x, y).map((t) => (t.sp ? ' ' : '') + tokText(t)).join('');
    const finish = (x, y, rowEnd) => {
      if (x >= y && !rowEnd) { if (x === y && args.length === 0) return; }
      let nameTok = null;
      let s = x;
      while (s < y && false) s++;
      if (y - x >= 2 && this.toks[x].t === 'id' && this.toks[x + 1].t === 'chr' && this.toks[x + 1].v === ':' && NAMED_ARGS.has(this.toks[x].v)) nameTok = this.toks[x].v;
      if (nameTok) args.push({ name: nameTok, raw: raw(x + 2, y) });
      else args.push({ nodes: this.parseSeq(x, y), raw: raw(x, y), rowEnd });
    };
    for (let k = a; k < b; k++) {
      const t = this.toks[k];
      if (t.t === 'chr' && t.v === '(' && t.match !== undefined && t.match < b) { k = t.match; continue; }
      if (t.t === 'chr' && (t.v === ',' || t.v === ';')) {
        finish(start, k, t.v === ';');
        start = k + 1;
      }
    }
    if (start < b) finish(start, b, false);
    return args;
  }
}

function tokText(t) {
  switch (t.t) {
    case 'str': return '"' + t.v + '"';
    case 'esc': return '\\' + t.v;
    case 'code': return '#' + t.v;
    case 'lb': return '\\ ';
    default: return t.v ?? '';
  }
}

export function typstToLatex(src, options) {
  return new TypstToLatex(options).run(src);
}
