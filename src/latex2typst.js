// LaTeX → Typst 변환기
import {
  LATEX_TO_TYPST, OPERATORS, MATH_FONTS, ACCENTS, MATH_SPACES, TEXT_SYMBOLS, TEXT_ACCENTS,
} from './symbols.js';

const WORD = /[\p{L}\p{N}]/u;
const isLetter = (c) => c !== undefined && /[A-Za-z]/.test(c);
const isWs = (c) => c !== undefined && /\s/.test(c);
const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;

// ───────────────────────── LaTeX 스캔 도우미 ─────────────────────────

function readCmd(s, i) {
  // s[i] === '\\'
  if (isLetter(s[i + 1])) {
    let j = i + 1;
    while (j < s.length && isLetter(s[j])) j++;
    return { name: s.slice(i + 1, j), end: j };
  }
  if (i + 1 >= s.length) return { name: '', end: i + 1 };
  return { name: s[i + 1], end: i + 2 };
}

function skipSpaces(s, i) {
  let j = i, nl = 0;
  while (j < s.length && isWs(s[j])) { if (s[j] === '\n') nl++; j++; }
  return nl >= 2 ? i : j;
}

// s[i] === '{' 일 때 짝이 되는 '}'의 위치
function findMatching(s, i, open = '{', close = '}') {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') { j++; continue; }
    if (c === '%') { while (j < s.length && s[j] !== '\n') j++; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return j; }
  }
  return -1;
}

function readArg(s, i) {
  const j = skipSpaces(s, i);
  if (j >= s.length) return { value: '', end: j, missing: true };
  const c = s[j];
  if (c === '{') {
    const k = findMatching(s, j);
    if (k < 0) return { value: s.slice(j + 1), end: s.length };
    return { value: s.slice(j + 1, k), end: k + 1 };
  }
  if (c === '\\') { const r = readCmd(s, j); return { value: s.slice(j, r.end), end: r.end }; }
  if (c === '}' || c === '%') return { value: '', end: j, missing: true };
  return { value: c, end: j + 1 };
}

function readOpt(s, i) {
  const j = skipSpaces(s, i);
  if (s[j] !== '[') return null;
  let depth = 0;
  for (let k = j + 1; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') { k++; continue; }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === ']' && depth === 0) return { value: s.slice(j + 1, k), end: k + 1 };
  }
  return null;
}

function findEnvEnd(s, from, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('\\\\(begin|end)\\s*\\{' + esc + '\\}', 'g');
  re.lastIndex = from;
  let depth = 1, m;
  while ((m = re.exec(s))) {
    if (m[1] === 'begin') depth++;
    else if (--depth === 0) return { bodyEnd: m.index, end: m.index + m[0].length };
  }
  return { bodyEnd: s.length, end: s.length };
}

// 최상위(중괄호·환경 밖)에서 구분자로 나누기
function topLevelSplit(s, matcher) {
  const parts = [];
  let depth = 0, env = 0, start = 0, i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '%') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (depth === 0 && env === 0) {
      const L = matcher(s, i);
      if (L) { parts.push(s.slice(start, i)); i += L; start = i; continue; }
    }
    if (c === '\\') {
      if (s.startsWith('\\begin', i) && !isLetter(s[i + 6])) env++;
      else if (s.startsWith('\\end', i) && !isLetter(s[i + 4])) env--;
      if (isLetter(s[i + 1])) { i++; while (i < s.length && isLetter(s[i])) i++; } else i += 2;
      continue;
    }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  parts.push(s.slice(start));
  return parts;
}

const itemMatcher = (s, i) => (s.startsWith('\\item', i) && !isLetter(s[i + 5]) ? 5 : 0);
const rowMatcher = (s, i) => {
  if (s[i] === '\\' && s[i + 1] === '\\') return 2;
  if (s.startsWith('\\tabularnewline', i)) return 15;
  if (s.startsWith('\\cr', i) && !isLetter(s[i + 3])) return 3;
  return 0;
};
const cellMatcher = (s, i) => (s[i] === '&' && s[i - 1] !== '\\' ? 1 : 0);

function stripComments(s) {
  return s.replace(/(^|[^\\])%.*(\n[ \t]*)?/g, '$1');
}

// LaTeX 텍스트 이스케이프 해제 (URL·코드용)
function delatex(s) {
  return s
    .replace(/\\textbackslash\s*(\{\})?/g, '\u0000')
    .replace(/\\textasciitilde\s*(\{\})?/g, '~')
    .replace(/\\textasciicircum\s*(\{\})?/g, '^')
    .replace(/\\textunderscore\s*(\{\})?/g, '_')
    .replace(/\\([#$%&_{}~^])(\{\})?/g, '$1')
    .replace(/\\(?:\s|,)/g, ' ')
    .replace(/~/g, ' ')
    .replace(/\u0000/g, '\\');
}

const typStr = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';

function sanitizeLabel(k) {
  return k.trim().replace(/[^\p{L}\p{N}_\-:.]/gu, '-');
}

function refSyntax(key) {
  const k = sanitizeLabel(key);
  if (/^[\p{L}\p{N}_][\p{L}\p{N}_\-:.]*$/u.test(k) && !/[.:]$/.test(k)) return '@' + k;
  return `#ref(label(${typStr(k)}))`;
}

function indent(s, pad = '  ') {
  return s.split('\n').map((l) => (l.trim() ? pad + l : '')).join('\n');
}

// Typst 코드 표현식이 문자열 전체를 차지하는지(#name(...)) 확인
function isSingleCall(s) {
  const m = /^#?[A-Za-z][\w.-]*\(/.exec(s);
  if (!m) return false;
  let depth = 0, inStr = false;
  for (let i = m[0].length - 1; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '\\') { i++; continue; }
    if (c === '"' && depth > 0) { inStr = true; continue; }
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') { depth--; if (depth === 0) return i === s.length - 1; }
  }
  return false;
}

// Typst 함수 인자에서 최상위 쉼표·세미콜론 및 짝이 없는 괄호를 이스케이프
function escapeArg(s) {
  const chars = [...s];
  const stack = [];
  const unmatched = new Set();
  let inStr = false;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '\\') { i++; continue; }
    if (c === '"') { inStr = true; continue; }
    if (c === '(') stack.push(i);
    else if (c === ')') { if (stack.length) stack.pop(); else unmatched.add(i); }
  }
  for (const i of stack) unmatched.add(i);
  let out = '', depth = 0;
  inStr = false;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (inStr) { out += c; if (c === '\\') { out += chars[++i] ?? ''; } else if (c === '"') inStr = false; continue; }
    if (c === '\\') { out += c + (chars[++i] ?? ''); continue; }
    if (c === '"') { inStr = true; out += c; continue; }
    if (unmatched.has(i)) { out += '\\' + c; continue; }
    if (c === '(') depth++;
    else if (c === ')') depth--;
    if (depth === 0 && (c === ',' || c === ';')) { out += '\\' + c; continue; }
    out += c;
  }
  // 'name: ...' 형태가 이름 있는 인자로 해석되지 않도록
  out = out.replace(/^(\s*[A-Za-z][\w-]*\s*):/, '$1\\:');
  return out;
}

const LATEX_COLORS = {
  red: 'red', blue: 'blue', green: 'green', black: 'black', white: 'white', gray: 'gray', grey: 'gray',
  yellow: 'yellow', orange: 'orange', purple: 'purple', teal: 'teal', lime: 'lime', olive: 'olive',
  cyan: 'aqua', magenta: 'fuchsia', brown: 'rgb("#a52a2a")', pink: 'rgb("#ffc0cb")', violet: 'rgb("#8f00ff")',
  darkgray: 'rgb("#404040")', lightgray: 'rgb("#bfbfbf")', navy: 'navy', maroon: 'maroon',
};

const SIZE_SWITCHES = {
  tiny: '0.5em', scriptsize: '0.7em', footnotesize: '0.8em', small: '0.9em', large: '1.2em',
  Large: '1.44em', LARGE: '1.728em', huge: '2.074em', Huge: '2.488em',
};

const THEOREMS = {
  theorem: 'Theorem', lemma: 'Lemma', corollary: 'Corollary', proposition: 'Proposition',
  definition: 'Definition', example: 'Example', remark: 'Remark', note: 'Note', claim: 'Claim',
  conjecture: 'Conjecture', exercise: 'Exercise', solution: 'Solution', problem: 'Problem',
  assumption: 'Assumption', hypothesis: 'Hypothesis', observation: 'Observation', fact: 'Fact',
  notation: 'Notation', question: 'Question', answer: 'Answer',
};

const IGNORED_CMDS = new Set([
  'noindent', 'indent', 'centering', 'raggedright', 'raggedleft', 'sloppy', 'fussy', 'protect', 'relax',
  'nobreak', 'frenchspacing', 'nonfrenchspacing', 'onehalfspacing', 'doublespacing', 'singlespacing',
  'normalsize', 'selectfont', 'hfil', 'null', 'leavevmode', 'phantomsection', 'maketitlehookA', 'makeatletter',
  'makeatother', 'clearpage@', 'centerline', 'allowbreak', 'break', 'unskip', 'ignorespaces', 'strut',
  'FloatBarrier', 'justifying', 'flushbottom', 'raggedbottom', 'nopagebreak', 'tableofcontents@',
  'bibliographystyle@', 'hline', 'toprule', 'midrule', 'bottomrule', 'endhead', 'endfirsthead', 'endfoot',
  'endlastfoot', 'printindex', 'makeindex', 'noindentafter', 'nonumber', 'notag', 'smallbreak', 'medbreak', 'bigbreak',
]);

// 무시할 명령: 이름 → [선택 인자 수, 필수 인자 수]
const SKIP_ARGS = {
  setlength: [0, 2], addtolength: [0, 2], settowidth: [0, 2], setcounter: [0, 2], addtocounter: [0, 2],
  stepcounter: [0, 1], refstepcounter: [0, 1], pagestyle: [0, 1], thispagestyle: [0, 1], pagenumbering: [0, 1],
  linespread: [0, 1], geometry: [0, 1], hypersetup: [0, 1], graphicspath: [0, 1], captionsetup: [1, 1],
  lstset: [0, 1], newlength: [0, 1], setstretch: [0, 1], usetikzlibrary: [0, 1], tikzset: [0, 1],
  DeclareGraphicsExtensions: [0, 1], newcounter: [1, 1], numberwithin: [0, 2], allowdisplaybreaks: [1, 0],
  sisetup: [0, 1], setcitestyle: [0, 1], pdfbookmark: [1, 2], addcontentsline: [0, 3], markboth: [0, 2],
  markright: [0, 1], enlargethispage: [0, 1], hyphenation: [0, 1], usepackage: [1, 1], RequirePackage: [1, 1],
  documentclass: [1, 1], label: [0, 1], index: [0, 1], vskip: [0, 0], setmainfont: [1, 1], setsansfont: [1, 1],
  setmonofont: [1, 1], setmainhangulfont: [1, 1], setCJKmainfont: [1, 1], fancyhead: [1, 1], fancyfoot: [1, 1],
  fancyhf: [0, 1], rowcolor: [1, 1], arrayrulecolor: [0, 1], titleformat: [1, 5], titlespacing: [0, 4],
  setkeys: [0, 2], restylefloat: [0, 1], floatstyle: [0, 1], crefname: [0, 3], Crefname: [0, 3],
  addbibresource: [1, 1], bibliographystyle: [0, 1], theoremstyle: [0, 1], setlist: [1, 1], newgeometry: [0, 1],
};

// ───────────────────────── 변환기 ─────────────────────────

class LatexToTypst {
  constructor(options = {}) {
    this.opts = { fullDocument: true, ...options };
    this.warnings = [];
    this.warned = new Set();
    this.labels = new Map(); // key → 'ok' | 'unsupported'
    this.meta = { title: null, author: null, date: null };
    this.theorems = { ...THEOREMS };
    this.macros = new Map();
    this.envMacros = new Map();
    this.verbatims = [];
    this.colors = new Map();
    this.bibStyle = null;
    this.bibResources = [];
    this.usesCite = false;
    this.hasBibliography = false;
    this.tableCaptionTop = false;
    this.docClass = { name: 'article', options: [] };
    this.packages = new Set();
    this.lang = null;
  }

  warn(msg) {
    if (!this.warned.has(msg)) { this.warned.add(msg); this.warnings.push(msg); }
  }

  // ── 전처리 ──

  protectVerbatim(src) {
    src = src.replace(/\\begin\s*\{(verbatim\*?|Verbatim|BVerbatim|lstlisting|minted|comment|alltt)\}([\s\S]*?)\\end\s*\{\1\}/g,
      (m, env, body) => {
        if (env === 'comment') return '';
        let lang = '';
        if (env === 'lstlisting') {
          const om = /^\s*\[([^\]]*)\]/.exec(body);
          if (om) { body = body.slice(om[0].length); const lm = /language\s*=\s*(?:\[[^\]]*\])?\{?([\w+#-]+)/i.exec(om[1]); if (lm) lang = lm[1]; }
        } else if (env === 'minted') {
          const om = /^\s*(\[[^\]]*\])?\s*\{([^}]*)\}/.exec(body);
          if (om) { body = body.slice(om[0].length); lang = om[2]; }
        } else if (env === 'Verbatim' || env === 'BVerbatim') {
          const om = /^\s*\[[^\]]*\]/.exec(body);
          if (om) body = body.slice(om[0].length);
        }
        this.verbatims.push({ block: true, lang: lang.toLowerCase(), code: body.replace(/^[ \t]*\n/, '').replace(/\n[ \t]*$/, '') });
        return `\\ZZVERBATIM{${this.verbatims.length - 1}}`;
      });
    src = src.replace(/\\(?:verb\*?|lstinline(?:\[[^\]]*\])?)([^A-Za-z\s{])(.*?)\1/g, (m, d, code) => {
      this.verbatims.push({ block: false, code });
      return `\\ZZVERBATIM{${this.verbatims.length - 1}}`;
    });
    src = src.replace(/\\(?:lstinline(?:\[[^\]]*\])?|mintinline\{[^}]*\})\{([^}]*)\}/g, (m, code) => {
      this.verbatims.push({ block: false, code });
      return `\\ZZVERBATIM{${this.verbatims.length - 1}}`;
    });
    return src;
  }

  processMacros(src) {
    const re = /\\(newcommand|renewcommand|providecommand|DeclareRobustCommand|DeclareMathOperator|def|newtheorem|newenvironment|renewenvironment|definecolor)(\*?)(?![A-Za-z])/g;
    let out = '', last = 0, m;
    while ((m = re.exec(src))) {
      // 주석 안이면 건너뛰기
      const lineStart = src.lastIndexOf('\n', m.index) + 1;
      if (/(^|[^\\])%/.test(src.slice(lineStart, m.index))) continue;
      const kind = m[1], star = m[2] === '*';
      let i = m.index + m[0].length;
      try {
        if (kind === 'def') {
          const c = readCmd(src, skipSpaces(src, i));
          if (!c.name) continue;
          let j = c.end;
          const pStart = j;
          while (j < src.length && src[j] !== '{') j++;
          const params = src.slice(pStart, j);
          const a = readArg(src, j);
          this.macros.set(c.name, { nargs: (params.match(/#\d/g) || []).length, def: null, body: a.value });
          i = a.end;
        } else if (kind === 'DeclareMathOperator') {
          const n = readArg(src, i); const b = readArg(src, n.end);
          this.macros.set(n.value.trim().replace(/^\\/, ''), { nargs: 0, body: `\\operatorname${star ? '*' : ''}{${b.value}}` });
          i = b.end;
        } else if (kind === 'newtheorem') {
          const n = readArg(src, i); let j = n.end;
          const o1 = readOpt(src, j); if (o1) j = o1.end;
          const t = readArg(src, j); j = t.end;
          const o2 = readOpt(src, j); if (o2) j = o2.end;
          this.theorems[n.value.trim()] = t.value.trim();
          i = j;
        } else if (kind === 'newenvironment' || kind === 'renewenvironment') {
          const n = readArg(src, i); let j = n.end;
          const o1 = readOpt(src, j); if (o1) j = o1.end;
          const o2 = readOpt(src, j); if (o2) j = o2.end;
          const b = readArg(src, j); const e = readArg(src, b.end);
          this.envMacros.set(n.value.trim(), { nargs: o1 ? parseInt(o1.value, 10) || 0 : 0, def: o2 ? o2.value : null, begin: b.value, end: e.value });
          i = e.end;
        } else if (kind === 'definecolor') {
          const n = readArg(src, i); const model = readArg(src, n.end); const spec = readArg(src, model.end);
          const col = this.colorFromSpec(model.value.trim(), spec.value.trim());
          if (col) this.colors.set(n.value.trim(), col);
          i = spec.end;
        } else {
          const n = readArg(src, i); let j = n.end;
          const o1 = readOpt(src, j); if (o1) j = o1.end;
          const o2 = readOpt(src, j); if (o2) j = o2.end;
          const b = readArg(src, j);
          const name = n.value.trim().replace(/^\\/, '');
          if (!(kind === 'providecommand' && this.macros.has(name))) {
            this.macros.set(name, { nargs: o1 ? parseInt(o1.value, 10) || 0 : 0, def: o2 ? o2.value : null, body: b.value });
          }
          i = b.end;
        }
      } catch (e) { continue; }
      out += src.slice(last, m.index);
      last = i;
      re.lastIndex = i;
    }
    out += src.slice(last);
    return this.expandMacros(out);
  }

  expandMacros(src) {
    if (!this.macros.size && !this.envMacros.size) return src;
    let budget = 20000;
    for (let pass = 0; pass < 30; pass++) {
      let changed = false;
      if (this.macros.size) {
        const names = [...this.macros.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        const re = new RegExp('\\\\(' + names.join('|') + ')(?![A-Za-z])', 'g');
        let out = '', last = 0, m;
        while ((m = re.exec(src)) && budget-- > 0) {
          const mac = this.macros.get(m[1]);
          let j = m.index + m[0].length;
          const args = [];
          for (let k = 0; k < mac.nargs; k++) {
            if (k === 0 && mac.def !== null) {
              const o = readOpt(src, j);
              if (o) { args.push(o.value); j = o.end; } else args.push(mac.def);
            } else { const a = readArg(src, j); args.push(a.value); j = a.end; }
          }
          let body = mac.body.replace(/#(\d)/g, (x, d) => args[+d - 1] ?? '');
          // 제어 단어 뒤에 글자가 바로 오면 공백 보존
          if (mac.nargs === 0 && /\\[A-Za-z]+$/.test(body) && isLetter(src[j])) body += ' ';
          if (mac.nargs === 0 && isWs(src[j]) && /[A-Za-z]$/.test(body) && /^\\[A-Za-z]+$/.test(body)) body += ' ';
          out += src.slice(last, m.index) + body;
          last = j;
          re.lastIndex = j;
          changed = true;
        }
        src = out + src.slice(last);
      }
      for (const [name, env] of this.envMacros) {
        const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const reB = new RegExp('\\\\begin\\s*\\{' + esc + '\\}', 'g');
        let m;
        while ((m = reB.exec(src))) {
          let j = m.index + m[0].length;
          const args = [];
          for (let k = 0; k < env.nargs; k++) {
            if (k === 0 && env.def !== null) { const o = readOpt(src, j); if (o) { args.push(o.value); j = o.end; } else args.push(env.def); }
            else { const a = readArg(src, j); args.push(a.value); j = a.end; }
          }
          const e = findEnvEnd(src, j, name);
          const begin = env.begin.replace(/#(\d)/g, (x, d) => args[+d - 1] ?? '');
          src = src.slice(0, m.index) + begin + src.slice(j, e.bodyEnd) + env.end + src.slice(e.end);
          reB.lastIndex = m.index;
          changed = true;
        }
      }
      if (!changed || budget <= 0) break;
    }
    return src;
  }

  colorFromSpec(model, spec) {
    const nums = spec.split(',').map((x) => parseFloat(x));
    if (/^HTML$/i.test(model)) return `rgb("#${spec.replace(/[^0-9a-fA-F]/g, '')}")`;
    if (model === 'rgb' && nums.length === 3) return `rgb(${nums.map((x) => Math.round(x * 100) + '%').join(', ')})`;
    if (model === 'RGB' && nums.length === 3) return `rgb(${nums.join(', ')})`;
    if (model === 'cmyk' && nums.length === 4) return `cmyk(${nums.map((x) => Math.round(x * 100) + '%').join(', ')})`;
    if (model === 'gray' && nums.length === 1) return `luma(${Math.round(nums[0] * 100)}%)`;
    return null;
  }

  color(spec) {
    spec = spec.trim();
    const mix = /^([A-Za-z]+)!(\d+)(?:!([A-Za-z]+))?$/.exec(spec);
    if (mix) {
      const base = this.color(mix[1]);
      const p = 100 - parseInt(mix[2], 10);
      if (!mix[3] || mix[3] === 'white') return p > 0 ? `${base}.lighten(${p}%)` : base;
      if (mix[3] === 'black') return p > 0 ? `${base}.darken(${p}%)` : base;
      return base;
    }
    if (this.colors.has(spec)) return spec;
    if (LATEX_COLORS[spec]) return LATEX_COLORS[spec];
    this.warn(`알 수 없는 색상 '${spec}'을(를) 검정으로 바꿨습니다.`);
    return 'black';
  }

  parsePreamble(pre) {
    const dc = /\\documentclass\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/.exec(pre);
    if (dc) this.docClass = { name: dc[2].trim(), options: (dc[1] || '').split(',').map((x) => x.trim()).filter(Boolean) };
    const pkgRe = /\\(?:usepackage|RequirePackage)\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/g;
    let m;
    while ((m = pkgRe.exec(pre))) {
      for (const p of m[2].split(',').map((x) => x.trim())) {
        this.packages.add(p);
        if (p === 'geometry' && m[1]) this.geometry = m[1];
        if (p === 'babel' && m[1]) this.babel = m[1];
      }
    }
    const geo = /\\geometry\s*\{([^}]*)\}/.exec(pre);
    if (geo) this.geometry = (this.geometry ? this.geometry + ',' : '') + geo[1];
    const bib = /\\addbibresource\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g;
    while ((m = bib.exec(pre))) this.bibResources.push(m[1].trim());
    // 프리앰블의 \title 등
    for (const key of ['title', 'author', 'date']) {
      const idx = pre.search(new RegExp('\\\\' + key + '(?![A-Za-z])'));
      if (idx >= 0) {
        let j = idx + key.length + 1;
        const o = readOpt(pre, j); if (o) j = o.end;
        this.meta[key] = readArg(pre, j).value;
      }
    }
  }

  // ── 메인 ──

  run(src) {
    src = src.replace(/\r\n?/g, '\n');
    src = this.protectVerbatim(src);
    src = this.processMacros(src);

    let pre = '', body = src, full = false;
    const b = /\\begin\s*\{document\}/.exec(src);
    if (b) {
      full = true;
      pre = src.slice(0, b.index);
      body = src.slice(b.index + b[0].length);
      const e = /\\end\s*\{document\}/.exec(body);
      if (e) body = body.slice(0, e.index);
    } else {
      // 문서 환경이 없는 조각: 프리앰블 명령만 따로 읽기
      this.parsePreamble(src);
      body = src.replace(/\\(documentclass|usepackage|RequirePackage)\s*(\[[^\]]*\])?\s*\{[^}]*\}[^\n]*\n?/g, '');
    }
    if (full) this.parsePreamble(pre);

    const bodyNoComments = stripComments(body);
    this.chapterMode = /\\chapter\s*\*?\s*[[{]/.test(bodyNoComments) || /book|report/.test(this.docClass.name);
    this.numberedHeadings = /\\(part|chapter|section|subsection|subsubsection)\s*[[{]/.test(bodyNoComments);
    this.numberedEquations = /\\begin\s*\{(equation|align|gather|multline|eqnarray|flalign|alignat)\}/.test(bodyNoComments);
    if (HANGUL.test(src) || this.packages.has('kotex')) this.lang = 'ko';
    else if (this.babel) {
      const langs = { english: 'en', american: 'en', british: 'en', ngerman: 'de', german: 'de', french: 'fr', spanish: 'es', italian: 'it', japanese: 'ja', korean: 'ko', russian: 'ru', portuguese: 'pt', dutch: 'nl', chinese: 'zh' };
      const last = this.babel.split(',').map((x) => x.trim()).pop();
      if (langs[last] && langs[last] !== 'en') this.lang = langs[last];
    }

    let out = this.text(body);
    out = this.resolveRefs(out);
    out = out.replace(/\u0003BIBSTYLE\u0003/g, () => (this.bibStyle ? `, style: ${typStr(this.bibStyle)}` : ''));
    if (this.usesCite && !this.hasBibliography) {
      this.warn('인용(\\cite)이 있지만 참고문헌(\\bibliography)이 없습니다. Typst에서는 #bibliography("파일.bib")가 필요합니다.');
    }

    const header = this.header(full && this.opts.fullDocument);
    out = this.cleanup(out);
    const output = (header ? header + '\n\n' : '') + out.trim() + '\n';
    return { output, warnings: this.warnings };
  }

  cleanup(s) {
    // raw 블록은 보존
    const parts = s.split(/(```[\s\S]*?```)/g);
    return parts.map((p, i) => (i % 2 ? p : p
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
    )).join('');
  }

  header(full) {
    const L = [];
    if (full) {
      const docArgs = [];
      if (this.meta.title) docArgs.push(`title: [${this.inline(this.meta.title)}]`);
      if (this.meta.author) {
        const authors = this.meta.author.split(/\\and(?![A-Za-z])/).map((a) => this.plain(a)).filter(Boolean);
        if (authors.length === 1) docArgs.push(`author: ${typStr(authors[0])}`);
        else if (authors.length) docArgs.push(`author: (${authors.map(typStr).join(', ')})`);
      }
      if (docArgs.length) L.push(`#set document(${docArgs.join(', ')})`);
      const page = [];
      const opts = this.docClass.options;
      if (opts.includes('a4paper') || (this.geometry && /a4paper/.test(this.geometry))) page.push('paper: "a4"');
      else if (opts.includes('letterpaper') || (this.geometry && /letterpaper/.test(this.geometry))) page.push('paper: "us-letter"');
      else if (opts.includes('a5paper')) page.push('paper: "a5"');
      if (this.geometry) {
        const mm = /(?:^|,)\s*margin\s*=\s*([^,]+)/.exec(this.geometry);
        if (mm) { const l = this.length(mm[1]); if (l) page.push(`margin: ${l}`); }
      }
      if (opts.includes('twocolumn')) page.push('columns: 2');
      if (opts.includes('landscape')) page.push('flipped: true');
      if (page.length) L.push(`#set page(${page.join(', ')})`);
      const size = opts.find((o) => /^\d+pt$/.test(o)) || '10pt';
      const textArgs = ['font: "New Computer Modern"', `size: ${size}`];
      if (this.lang) textArgs.push(`lang: "${this.lang}"`);
      L.push(`#set text(${textArgs.join(', ')})`);
      L.push('#set par(justify: true)');
    } else if (this.lang && this.opts.fullDocument) {
      L.push(`#set text(lang: "${this.lang}")`);
    }
    if (this.numberedHeadings) L.push('#set heading(numbering: "1.1")');
    if (this.numberedEquations) L.push('#set math.equation(numbering: "(1)")');
    if (this.tableCaptionTop) L.push('#show figure.where(kind: table): set figure.caption(position: top)');
    for (const [name, col] of this.colors) L.push(`#let ${name.replace(/[^\w-]/g, '-')} = ${col}`);
    return L.join('\n');
  }

  resolveRefs(out) {
    return out.replace(/\u0001R([PA])([^\u0002]*)\u0002/g, (m, mode, key, off, all) => {
      const st = this.labels.get(key);
      if (st === 'unsupported') {
        this.warn(`'${key}' 레이블은 Typst에서 참조할 수 없는 요소(번호 없는 수식, 정리 등)에 붙어 있어 "??"로 표시했습니다.`);
        return '??';
      }
      const after = all.slice(off + m.length, off + m.length + 2);
      const k = sanitizeLabel(key);
      if (mode === 'P') {
        const lab = /^[\p{L}\p{N}_\-:.]+$/u.test(k) ? `<${k}>` : `label(${typStr(k)})`;
        return `#ref(${lab}, supplement: none)` + (/^[[(;]|^\.[\p{L}_]/u.test(after) ? ';' : '');
      }
      if (/^[\p{L}\p{N}_-]|^[.:][\p{L}\p{N}_]/u.test(after)) return `#ref(label(${typStr(k)}))`;
      return refSyntax(key);
    });
  }

  plain(s) {
    // 메타데이터용 일반 텍스트
    return delatex(stripComments(s)
      .replace(/\\(thanks|footnote)\s*\{[^}]*\}/g, '')
      .replace(/\\\\(\[[^\]]*\])?/g, ' ')
      .replace(/\\[A-Za-z]+\*?/g, '')
      .replace(/[{}]/g, ''))
      .replace(/\s+/g, ' ').trim();
  }

  inline(s) {
    return this.text(stripComments(s)).replace(/\s*\n\s*/g, ' ').trim();
  }

  // 길이 변환
  length(v) {
    v = v.trim();
    let m = /^(-?\d*\.?\d*)\s*\\(textwidth|linewidth|columnwidth|hsize|paperwidth|textheight|paperheight)$/.exec(v);
    if (m) { const f = m[1] === '' || m[1] === '-' ? (m[1] === '-' ? -1 : 1) : parseFloat(m[1]); return `${+(f * 100).toFixed(2)}%`; }
    m = /^(-?\d*\.?\d+)\s*(cm|mm|pt|in|em|ex|bp|pc|sp)$/.exec(v);
    if (m) {
      const n = parseFloat(m[1]);
      switch (m[2]) {
        case 'ex': return `${+(n / 2).toFixed(3)}em`;
        case 'bp': return `${n}pt`;
        case 'pc': return `${n * 12}pt`;
        case 'sp': return `${+(n / 65536).toFixed(3)}pt`;
        default: return `${n}${m[2]}`;
      }
    }
    m = /^(-?\d*\.?\d*)\s*\\(baselineskip|normalbaselineskip)$/.exec(v);
    if (m) return `${+((m[1] === '' ? 1 : parseFloat(m[1])) * 1.2).toFixed(2)}em`;
    if (/^\\fill$/.test(v)) return '1fr';
    m = /^\\stretch\s*\{([\d.]+)\}$/.exec(v);
    if (m) return `${m[1]}fr`;
    m = /^\\(smallskipamount|medskipamount|bigskipamount)$/.exec(v);
    if (m) return { smallskipamount: '3pt', medskipamount: '6pt', bigskipamount: '12pt' }[m[1]];
    this.warn(`길이 '${v}'을(를) 변환하지 못했습니다.`);
    return null;
  }

  escapeText(str, out) {
    let r = str.replace(/[*_#@<`[\]$\\]/g, '\\$&').replace(/\/\//g, '/\\/').replace(/\/\*/g, '/\\*');
    const lines = r.split('\n');
    const atStart0 = /(^|\n)[ \t]*$/.test(out);
    for (let k = 0; k < lines.length; k++) {
      if (k === 0 && !atStart0) continue;
      lines[k] = lines[k].replace(/^([ \t]*)([-+=/]|\d+\.)(?=[ \t]|$)/, (m, sp, mk) => sp + (/^\d/.test(mk) ? mk.slice(0, -1) + '\\.' : '\\' + mk));
    }
    return lines.join('\n');
  }

  // ── 텍스트 모드 ──

  text(s) {
    let out = '';
    let afterCode = false;
    const push = (str, isCode = false, isBlock = false) => {
      if (!str) return;
      if (isBlock) {
        // 블록 앞: 줄 끝 공백을 지우고, 이미 줄 시작이면 빈 줄을 더 만들지 않는다
        out = out.replace(/[ \t]+$/, '');
        if (str.startsWith('\n') && (out === '' || out.endsWith('\n'))) str = str.slice(1);
      }
      if (afterCode && (/^[[(;]/.test(str) || /^\.[\p{L}_]/u.test(str))) out += ';';
      out += str;
      afterCode = isCode;
    };
    let i = 0;
    const n = s.length;
    while (i < n) {
      const ch = s[i];
      if (ch === '\\') {
        const c = readCmd(s, i);
        const r = this.command(c.name, s, c.end, out);
        push(r.text, r.code, r.block);
        i = r.end;
        continue;
      }
      if (ch === '$') {
        if (s[i + 1] === '$') {
          const e = s.indexOf('$$', i + 2);
          const end = e < 0 ? n : e;
          push(this.displayMath(s.slice(i + 2, end), false, out));
          i = end + 2;
        } else {
          const end = this.findMathEnd(s, i + 1);
          push(this.inlineMath(s.slice(i + 1, end)));
          i = end + 1;
        }
        continue;
      }
      if (ch === '{') {
        const k = findMatching(s, i);
        const inner = k < 0 ? s.slice(i + 1) : s.slice(i + 1, k);
        const t = this.text(inner);
        push(t, /[\])]$/.test(t) && /^#/.test(t));
        i = k < 0 ? n : k + 1;
        continue;
      }
      if (ch === '}') { i++; continue; }
      if (ch === '%') {
        const e = s.indexOf('\n', i);
        const comment = s.slice(i + 1, e < 0 ? n : e).trim();
        i = e < 0 ? n : e + 1;
        if (comment) {
          const atStart = /(^|\n)[ \t]*$/.test(out);
          push((atStart || /\s$/.test(out) ? '' : ' ') + '// ' + comment + '\n');
        } else {
          // 줄 끝의 %는 줄바꿈(공백)을 없앤다
          while (i < n && (s[i] === ' ' || s[i] === '\t')) i++;
        }
        continue;
      }
      if (ch === '~') { push('~'); i++; continue; }
      if (ch === '`') { if (s[i + 1] === '`') { push('"'); i += 2; } else { push("'"); i++; } continue; }
      if (ch === "'") { if (s[i + 1] === "'") { push('"'); i += 2; } else { push("'"); i++; } continue; }
      if (ch === '&') { push('&'); i++; continue; }
      if (ch === '#') { push('\\#'); i++; continue; }
      if (ch === '_') { push('\\_'); i++; continue; }
      if (ch === '^') { push('^'); i++; continue; }
      let j = i;
      while (j < n && !'\\$%{}~`\'&#^_'.includes(s[j])) j++;
      if (j === i) j = i + 1;
      push(this.escapeText(s.slice(i, j), out));
      i = j;
    }
    return out;
  }

  findMathEnd(s, i) {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (c === '\\') { j++; continue; }
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '$' && depth <= 0) return j;
    }
    return s.length;
  }

  // 강조 계열: 가능하면 *...* / _..._ 마크업, 아니면 함수 형태
  wrapMarkup(delim, fn, content, s, end, out) {
    if (!content.trim()) return { text: content, end };
    const prev = out.slice(-1);
    const next = s[end] ?? '';
    const unsafeNext = WORD.test(next) || (next === '\\' && isLetter(s[end + 1])) || next === delim;
    const simple = content.trim() === content && !content.includes('\n')
      && !WORD.test(prev) && prev !== '\\' && !unsafeNext
      && !new RegExp('(^|[^\\\\])\\' + delim).test(content);
    if (simple) return { text: delim + content + delim, end };
    return { text: `#${fn}[${content}]`, end, code: true };
  }

  argText(s, end) {
    const a = readArg(s, end);
    return { t: this.text(a.value), end: a.end, raw: a.value };
  }

  command(name, s, end, out) {
    const fn = (f, a) => ({ text: `#${f}[${a.t}]`, end: a.end, code: true });
    switch (name) {
      case '': return { text: '', end };
      // ── 구조 ──
      case 'part': case 'chapter': case 'section': case 'subsection': case 'subsubsection':
      case 'paragraph': case 'subparagraph':
        return this.heading(name, s, end, out);
      case 'begin': {
        const a = readArg(s, end);
        const envName = a.value.trim();
        const e = findEnvEnd(s, a.end, envName);
        const body = s.slice(a.end, e.bodyEnd);
        const r = this.environment(envName, body, out);
        return { text: r.text, end: e.end, code: r.code, block: r.text.startsWith('\n') };
      }
      case 'end': { const a = readArg(s, end); return { text: '', end: a.end }; }
      case 'item': {
        const o = readOpt(s, end);
        return { text: '\n- ' + (o ? this.inline(o.value) + ' ' : ''), end: o ? o.end : end };
      }
      case 'ZZVERBATIM': {
        const a = readArg(s, end);
        return { text: this.verbatimOut(this.verbatims[+a.value]), end: a.end, code: false };
      }

      // ── 서식 ──
      case 'textbf': { const a = this.argText(s, end); return this.wrapMarkup('*', 'strong', a.t, s, a.end, out); }
      case 'textit': case 'emph': case 'textsl': { const a = this.argText(s, end); return this.wrapMarkup('_', 'emph', a.t, s, a.end, out); }
      case 'texttt': {
        const a = readArg(s, end);
        const raw = delatex(a.value.replace(/\\(?:\s|,)/g, ' '));
        if (!/\\/.test(a.value.replace(/\\(textbackslash|textasciitilde|textasciicircum|textunderscore|[#$%&_{}~^ ,])/g, ''))) {
          if (raw.includes('`')) return { text: `#raw(${typStr(raw)})`, end: a.end, code: true };
          return { text: '`' + raw + '`', end: a.end };
        }
        return { text: `#text(font: "DejaVu Sans Mono")[${this.text(a.value)}]`, end: a.end, code: true };
      }
      case 'underline': case 'uline': return fn('underline', this.argText(s, end));
      case 'sout': case 'st': case 'xout': return fn('strike', this.argText(s, end));
      case 'textsc': return fn('smallcaps', this.argText(s, end));
      case 'textsuperscript': return fn('super', this.argText(s, end));
      case 'textsubscript': return fn('sub', this.argText(s, end));
      case 'hl': return fn('highlight', this.argText(s, end));
      case 'textrm': case 'textsf': case 'textup': case 'textmd': case 'textnormal': case 'mbox': case 'hbox':
      case 'text': case 'ensuremath': case 'nolinebreak': case 'textlf':
        if (name === 'ensuremath') { const a = readArg(s, end); return { text: this.inlineMath(a.value), end: a.end }; }
        { const a = this.argText(s, end); return { text: a.t, end: a.end }; }
      case 'makebox': case 'framebox': case 'parbox': case 'raisebox': {
        let j = end;
        if (name === 'parbox' || name === 'raisebox') { const o = readOpt(s, j); if (o) j = o.end; j = readArg(s, j).end; }
        let o; while ((o = readOpt(s, j))) j = o.end;
        const a = this.argText(s, j);
        if (name === 'framebox') return { text: `#box(stroke: 0.5pt, inset: 3pt)[${a.t}]`, end: a.end, code: true };
        return { text: a.t, end: a.end };
      }
      case 'fbox': { const a = this.argText(s, end); return { text: `#box(stroke: 0.5pt, inset: 3pt)[${a.t}]`, end: a.end, code: true }; }
      case 'textcolor': {
        const o = readOpt(s, end); let j = o ? o.end : end;
        const c = readArg(s, j); const a = this.argText(s, c.end);
        const col = o ? this.colorFromSpec(o.value, c.value) || 'black' : this.color(c.value);
        return { text: `#text(fill: ${col})[${a.t}]`, end: a.end, code: true };
      }
      case 'colorbox': {
        const o = readOpt(s, end); let j = o ? o.end : end;
        const c = readArg(s, j); const a = this.argText(s, c.end);
        const col = o ? this.colorFromSpec(o.value, c.value) || 'yellow' : this.color(c.value);
        return { text: `#highlight(fill: ${col})[${a.t}]`, end: a.end, code: true };
      }
      case 'color': {
        const o = readOpt(s, end); let j = o ? o.end : end;
        const c = readArg(s, j);
        const col = o ? this.colorFromSpec(o.value, c.value) || 'black' : this.color(c.value);
        const rest = this.text(s.slice(c.end));
        return { text: rest.trim() ? `#text(fill: ${col})[${rest}]` : '', end: s.length, code: true };
      }
      case 'bfseries': case 'bf': case 'itshape': case 'it': case 'em': case 'slshape': case 'sl':
      case 'ttfamily': case 'tt': case 'scshape': case 'sc': case 'rmfamily': case 'sffamily': case 'upshape':
      case 'mdseries': case 'normalfont': case 'rm': case 'sf': {
        const rest = this.text(s.slice(end).replace(/^\s+/, ''));
        if (!rest.trim()) return { text: '', end: s.length };
        const w = {
          bfseries: 'strong', bf: 'strong', itshape: 'emph', it: 'emph', em: 'emph', slshape: 'emph', sl: 'emph',
          scshape: 'smallcaps', sc: 'smallcaps',
        }[name];
        if (w) return { text: `#${w}[${rest}]`, end: s.length, code: true };
        if (name === 'ttfamily' || name === 'tt') return { text: `#text(font: "DejaVu Sans Mono")[${rest}]`, end: s.length, code: true };
        return { text: rest, end: s.length };
      }
      case 'tiny': case 'scriptsize': case 'footnotesize': case 'small': case 'large': case 'Large':
      case 'LARGE': case 'huge': case 'Huge': {
        const rest = this.text(s.slice(end).replace(/^\s+/, ''));
        if (!rest.trim()) return { text: '', end: s.length };
        return { text: `#text(size: ${SIZE_SWITCHES[name]})[${rest}]`, end: s.length, code: true };
      }

      // ── 링크·참조 ──
      case 'footnote': case 'thanks': {
        const o = readOpt(s, end);
        return fn('footnote', this.argText(s, o ? o.end : end));
      }
      case 'footnotetext': { const o = readOpt(s, end); return fn('footnote', this.argText(s, o ? o.end : end)); }
      case 'footnotemark': { const o = readOpt(s, end); this.warn('\\footnotemark는 지원하지 않아 제거했습니다.'); return { text: '', end: o ? o.end : end }; }
      case 'url': case 'nolinkurl': {
        const a = readArg(s, end);
        const u = delatex(a.value.trim());
        return { text: name === 'url' ? `#link(${typStr(u)})` : '`' + u + '`', end: a.end, code: name === 'url' };
      }
      case 'href': {
        const u = readArg(s, end); const a = this.argText(s, u.end);
        return { text: `#link(${typStr(delatex(u.value.trim()))})[${a.t}]`, end: a.end, code: true };
      }
      case 'hyperref': {
        const o = readOpt(s, end);
        const a = this.argText(s, o ? o.end : end);
        if (!o) return { text: a.t, end: a.end };
        return { text: `#link(<${sanitizeLabel(o.value)}>)[${a.t}]`, end: a.end, code: true };
      }
      case 'label': {
        const a = readArg(s, end);
        const key = a.value.trim();
        if (!this.labels.has(key)) this.labels.set(key, 'unsupported');
        return { text: '', end: a.end };
      }
      case 'ref': case 'eqref': case 'autoref': case 'cref': case 'Cref': case 'pageref': case 'nameref':
      case 'vref': case 'Vref': case 'cpageref': case 'Autoref': {
        const st = s[end] === '*' ? end + 1 : end;
        const a = readArg(s, st);
        if (name === 'pageref' || name === 'cpageref') this.warn('\\pageref는 일반 참조(@)로 바꿨습니다.');
        const keys = a.value.split(',').map((k) => k.trim()).filter(Boolean);
        // \ref, \eqref는 번호만(LaTeX와 동일), \autoref, \cref 등은 "Figure 1"처럼 이름 포함
        const plain = ['ref', 'eqref', 'pageref', 'vref', 'cpageref'].includes(name) ? 'P' : 'A';
        return { text: keys.map((k) => `\u0001R${plain}${k}\u0002`).join(', '), end: a.end };
      }
      case 'cite': case 'citep': case 'citet': case 'citealp': case 'citealt': case 'citeauthor': case 'citeyear':
      case 'parencite': case 'textcite': case 'autocite': case 'footcite': case 'nocite': case 'Cite': case 'Citet':
      case 'Citep': case 'Textcite': case 'Parencite': case 'Autocite': case 'citeyearpar': case 'smartcite':
        return this.cite(name, s, end);
      case 'bibliography': {
        const a = readArg(s, end);
        const files = a.value.split(',').map((f) => f.trim()).filter(Boolean).map((f) => (/\.bib$/.test(f) ? f : f + '.bib'));
        this.hasBibliography = true;
        const arg = files.length === 1 ? typStr(files[0]) : `(${files.map(typStr).join(', ')})`;
        return { text: `\n#bibliography(${arg}\u0003BIBSTYLE\u0003)\n`, end: a.end, code: true };
      }
      case 'printbibliography': {
        const o = readOpt(s, end);
        this.hasBibliography = true;
        const files = this.bibResources.length ? this.bibResources : ['refs.bib'];
        if (!this.bibResources.length) this.warn('\\addbibresource를 찾지 못해 refs.bib로 가정했습니다.');
        const arg = files.length === 1 ? typStr(files[0]) : `(${files.map(typStr).join(', ')})`;
        return { text: `\n#bibliography(${arg}\u0003BIBSTYLE\u0003)\n`, end: o ? o.end : end, code: true };
      }
      case 'bibliographystyle': {
        const a = readArg(s, end);
        const map = { plain: 'ieee', unsrt: 'ieee', abbrv: 'ieee', ieeetr: 'ieee', IEEEtran: 'ieee', alpha: 'alphanumeric', apalike: 'apa', apa: 'apa', plainnat: 'apa', unsrtnat: 'ieee', chicago: 'chicago-author-date', acm: 'association-for-computing-machinery', siam: 'ieee' };
        this.bibStyle = map[a.value.trim()] ?? null;
        return { text: '', end: a.end };
      }

      // ── 그림 ──
      case 'includegraphics': {
        const st = s[end] === '*' ? end + 1 : end;
        const o = readOpt(s, st);
        const a = readArg(s, o ? o.end : st);
        return { text: '#' + this.image(a.value.trim(), o ? o.value : ''), end: a.end, code: true };
      }
      case 'caption': {
        const o = readOpt(s, end); const a = this.argText(s, o ? o.end : end);
        return { text: a.t, end: a.end };
      }

      // ── 문서 ──
      case 'title': case 'author': case 'date': {
        const o = readOpt(s, end);
        const a = readArg(s, o ? o.end : end);
        this.meta[name] = a.value;
        return { text: '', end: a.end };
      }
      case 'maketitle': return { text: this.titleBlock(), end, code: false };
      case 'tableofcontents': return { text: '\n#outline()\n', end, code: true };
      case 'listoffigures': return { text: '\n#outline(title: [List of Figures], target: figure.where(kind: image))\n', end, code: true };
      case 'listoftables': return { text: '\n#outline(title: [List of Tables], target: figure.where(kind: table))\n', end, code: true };
      case 'newpage': case 'clearpage': case 'cleardoublepage': case 'pagebreak': case 'newpage*': {
        const o = readOpt(s, end);
        return { text: '\n#pagebreak()\n', end: o ? o.end : end, code: true };
      }
      case 'appendix': return { text: '\n#counter(heading).update(0)\n#set heading(numbering: "A.1")\n', end, code: true };
      case 'input': case 'include': case 'subfile': {
        const a = readArg(s, end);
        const f = a.value.trim().replace(/\.tex$/, '') + '.typ';
        this.warn(`'${a.value.trim()}' 파일 포함은 #include "${f}"로 바꿨습니다. 해당 파일도 따로 변환하세요.`);
        return { text: `\n#include ${typStr(f)}\n`, end: a.end, code: true };
      }
      case 'today': return { text: '#datetime.today().display()', end, code: true };
      case 'LaTeX': return { text: 'LaTeX', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'LaTeXe': return { text: 'LaTeX2e', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'TeX': return { text: 'TeX', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'lipsum': case 'blindtext': case 'Blindtext': {
        const o = readOpt(s, end);
        return { text: '#lorem(120)', end: o ? o.end : end, code: true };
      }

      // ── 간격·줄바꿈 ──
      case '\\': case 'newline': case 'linebreak': case 'break@': {
        let j = end;
        if (name === '\\' && s[j] === '*') j++;
        const o = name === '\\' ? readOpt(s, j) : null;
        if (o && /^\s*-?[\d.]+\s*\w+\s*$/.test(o.value)) j = o.end;
        else if (name === 'linebreak') { const o2 = readOpt(s, j); if (o2) j = o2.end; }
        return { text: ' \\\n', end: skipSpaces(s, j) };
      }
      case 'par': return { text: '\n\n', end };
      case 'vspace': case 'vspace*': case 'hspace': case 'hspace*': case 'vskip': case 'hskip': {
        let j = end;
        if (s[j] === '*') j++;
        const a = readArg(s, j);
        const l = this.length(a.value);
        const f = name.startsWith('v') ? 'v' : 'h';
        if (!l) return { text: '', end: a.end };
        return { text: f === 'v' ? `\n#v(${l})\n` : `#h(${l})`, end: a.end, code: true };
      }
      case 'vfill': return { text: '\n#v(1fr)\n', end, code: true };
      case 'hfill': return { text: '#h(1fr)', end, code: true };
      case 'smallskip': return { text: '\n#v(3pt)\n', end, code: true };
      case 'medskip': return { text: '\n#v(6pt)\n', end, code: true };
      case 'bigskip': return { text: '\n#v(12pt)\n', end, code: true };
      case 'quad': return { text: '#h(1em)', end, code: true };
      case 'qquad': return { text: '#h(2em)', end, code: true };
      case 'enspace': return { text: '#h(0.5em)', end, code: true };
      case 'enskip': return { text: '#h(0.5em)', end, code: true };
      case ',': case 'thinspace': return { text: '\u2009', end };
      case ' ': return { text: ' ', end };
      case '@': case '/': return { text: '', end };
      case '-': return { text: '-?', end };
      case '&': return { text: '&', end };
      case '%': return { text: '%', end };
      case '$': return { text: '\\$', end };
      case '#': return { text: '\\#', end };
      case '_': return { text: '\\_', end };
      case '{': return { text: '{', end };
      case '}': return { text: '}', end };
      case '~': case '^': case '\'': case '`': case '"': case '=': case '.':
        return this.textAccent(name, s, end);
      case 'textbackslash': return { text: '\\\\', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'textasciitilde': return { text: '\\~', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'textasciicircum': return { text: '^', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'textbar': return { text: '|', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'textless': return { text: '\\<', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'textgreater': return { text: '>', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'textunderscore': return { text: '\\_', end: s.startsWith('{}', end) ? end + 2 : end };
      case 'slash': return { text: '/', end };
      case 'nobreakspace': return { text: '~', end };
      case '(': {
        const e = s.indexOf('\\)', end);
        const stop = e < 0 ? s.length : e;
        return { text: this.inlineMath(s.slice(end, stop)), end: stop + 2 };
      }
      case '[': {
        const e = s.indexOf('\\]', end);
        const stop = e < 0 ? s.length : e;
        return { text: this.displayMath(s.slice(end, stop), false, out), end: stop + 2 };
      }
      case ')': case ']': return { text: '', end };
      case 'definecolor': {
        const a = readArg(s, end); const b = readArg(s, a.end); const c = readArg(s, b.end);
        return { text: '', end: c.end };
      }
    }

    if (TEXT_SYMBOLS[name] !== undefined) {
      const t = name === 'ldots' || name === 'dots' || name === 'textellipsis' ? '...' : TEXT_SYMBOLS[name];
      let e = end;
      if (s.startsWith('{}', e)) e += 2;
      else if (/^[A-Za-z]+$/.test(name) && s[e] === ' ' && !['ldots', 'dots'].includes(name)) e++;
      return { text: t, end: e };
    }
    if (TEXT_ACCENTS[name] !== undefined && /^[a-zA-Z]$/.test(name)) return this.textAccent(name, s, end);
    if (IGNORED_CMDS.has(name)) {
      let e = end;
      if (s.startsWith('{}', e)) e += 2;
      return { text: '', end: e };
    }
    if (SKIP_ARGS[name]) {
      const [nOpt, nArg] = SKIP_ARGS[name];
      let j = end;
      if (s[j] === '*') j++;
      for (let k = 0; k < nOpt; k++) { const o = readOpt(s, j); if (o) j = o.end; }
      for (let k = 0; k < nArg; k++) j = readArg(s, j).end;
      return { text: '', end: j };
    }
    if (LATEX_TO_TYPST.has(name) || OPERATORS.includes(name)) {
      // 텍스트 모드에서 쓴 수식 기호
      return { text: this.inlineMath('\\' + name), end };
    }
    this.warn(`알 수 없는 명령 \\${name}은(는) 제거하고 내용만 남겼습니다.`);
    return { text: '', end };
  }

  textAccent(name, s, end) {
    const a = readArg(s, end);
    let base = a.value.trim();
    if (base === '\\i') base = 'i';
    else if (base === '\\j') base = 'j';
    else if (base.startsWith('\\')) base = TEXT_SYMBOLS[base.slice(1)] ?? base.slice(1);
    const comb = TEXT_ACCENTS[name];
    if (!base) return { text: { '^': '^', '~': '\\~', '"': '"', "'": "'", '`': '\\`' }[name] ?? '', end: a.end };
    return { text: this.escapeText((base[0] + comb).normalize('NFC') + base.slice(1), 'x'), end: a.end };
  }

  heading(name, s, end, out) {
    let j = end;
    const star = s[j] === '*';
    if (star) j++;
    const o = readOpt(s, j); if (o) j = o.end;
    const a = readArg(s, j); j = a.end;
    const labels = [];
    let lm;
    while ((lm = /^\s*\\label\s*\{([^}]*)\}/.exec(s.slice(j)))) { labels.push(lm[1].trim()); j += lm[0].length; }
    const levels = this.chapterMode
      ? { part: 1, chapter: 1, section: 2, subsection: 3, subsubsection: 4, paragraph: 5, subparagraph: 6 }
      : { part: 1, chapter: 1, section: 1, subsection: 2, subsubsection: 3, paragraph: 4, subparagraph: 5 };
    const level = levels[name];
    const title = this.inline(a.value);
    let h;
    if (star && this.numberedHeadings) {
      h = `#heading(level: ${level}, numbering: none)[${title}]`;
      labels.forEach((l) => this.labels.set(l, 'unsupported'));
    } else {
      h = '='.repeat(level) + ' ' + title;
      if (star) labels.forEach((l) => this.labels.set(l, 'unsupported'));
      else labels.forEach((l) => this.labels.set(l, 'ok'));
    }
    if (labels.length) h += ' <' + sanitizeLabel(labels[0]) + '>';
    const pre = /(^|\n)[ \t]*$/.test(out) ? '' : '\n';
    return { text: pre + h + '\n', end: skipSpaces(s, j) };
  }

  cite(name, s, end) {
    let j = end;
    if (s[j] === '*') j++;
    const o1 = readOpt(s, j); if (o1) j = o1.end;
    const o2 = readOpt(s, j); if (o2) j = o2.end;
    const a = readArg(s, j);
    const keys = a.value.split(',').map((k) => k.trim()).filter(Boolean);
    this.usesCite = true;
    const post = o2 ? o2.value : o1 ? o1.value : '';
    if (o2 && o1.value.trim()) this.warn('인용의 앞쪽 보충 문구(\\cite[앞][뒤]{...})는 Typst에서 지원하지 않아 생략했습니다.');
    const supp = post.trim() ? `[${this.inline(post)}]` : '';
    const lower = name.toLowerCase();
    if (name === 'nocite') {
      if (keys.includes('*')) return { text: '', end: a.end };
      return { text: keys.map((k) => `#cite(label(${typStr(k)}), form: none)`).join(''), end: a.end, code: true };
    }
    let form = null;
    if (lower === 'citet' || lower === 'textcite') form = 'prose';
    else if (lower === 'citeauthor') form = 'author';
    else if (lower === 'citeyear' || lower === 'citeyearpar') form = 'year';
    const after = s.slice(a.end, a.end + 2);
    const glued = !supp && /^[\p{L}\p{N}_-]|^[.:][\p{L}\p{N}_]/u.test(after);
    const parts = keys.map((k, idx) => {
      const last = idx === keys.length - 1;
      const sk = sanitizeLabel(k);
      const simple = /^[\p{L}\p{N}_][\p{L}\p{N}_\-:.]*$/u.test(sk) && !/[.:]$/.test(sk) && !(last && glued);
      if (form || !simple) {
        const args = [simple ? `<${sk}>` : `label(${typStr(sk)})`];
        if (last && supp) args.push(`supplement: ${supp}`);
        if (form) args.push(`form: "${form}"`);
        return `#cite(${args.join(', ')})`;
      }
      return '@' + sk + (last ? supp : '');
    });
    const text = parts.join(' ');
    if (lower === 'footcite') return { text: `#footnote[${text}]`, end: a.end, code: true };
    return { text, end: a.end, code: /\)$/.test(text) };
  }

  image(file, opts) {
    const args = [typStr(file)];
    for (const kv of opts.split(',')) {
      const m = /^\s*(\w+)\s*=\s*(.+?)\s*$/.exec(kv);
      if (!m) continue;
      if (m[1] === 'width' || m[1] === 'height') {
        const l = this.length(m[2]);
        if (l) args.push(`${m[1]}: ${l}`);
      } else if (m[1] === 'scale') {
        args.push(`width: ${Math.round(parseFloat(m[2]) * 100)}%`);
        this.warn('\\includegraphics의 scale은 width(%)로 근사했습니다.');
      }
    }
    if (!/\.\w{2,4}$/.test(file)) this.warn(`그림 파일 '${file}'에 확장자가 없습니다. Typst는 확장자(.png, .jpg, .svg, .pdf 등)가 필요합니다.`);
    return `image(${args.join(', ')})`;
  }

  titleBlock() {
    const lines = [];
    if (this.meta.title) lines.push(`  #text(size: 1.7em)[${this.inline(this.meta.title)}]`);
    if (this.meta.author) {
      const authors = this.meta.author.split(/\\and(?![A-Za-z])/).map((a) => this.inline(a)).filter(Boolean);
      lines.push('  #v(0.5em)');
      lines.push('  ' + authors.join(' #h(2em) '));
    }
    const date = this.meta.date === null ? '\\today' : this.meta.date;
    if (date.trim()) {
      lines.push('  #v(0.3em)');
      lines.push('  ' + this.inline(date));
    }
    if (!lines.length) return '';
    return '\n#align(center)[\n' + lines.join('\n') + '\n]\n#v(1em)\n';
  }

  verbatimOut(v) {
    if (!v) return '';
    if (!v.block) {
      if (v.code.includes('`')) return `#raw(${typStr(v.code)})`;
      return '`' + v.code + '`';
    }
    let fence = '```';
    while (v.code.includes(fence)) fence += '`';
    const lang = { 'c++': 'cpp', 'tex': 'latex', '[latex]tex': 'latex' }[v.lang] ?? v.lang;
    return `\n${fence}${lang}\n${v.code}\n${fence}\n`;
  }

  // ── 환경 ──

  environment(name, body, out) {
    const base = name.replace(/\*$/, '');
    switch (base) {
      case 'document': return { text: this.text(body) };
      case 'itemize': case 'enumerate': case 'description': case 'compactitem': case 'compactenum':
      case 'asparaenum': case 'inparaenum': case 'asparaitem': case 'enumerate*': case 'itemize*':
        return { text: this.list(base, body) };
      case 'figure': case 'wrapfigure': case 'SCfigure': case 'table': case 'wraptable': case 'sidewaystable': case 'sidewaysfigure':
        return { text: this.figure(base, body), code: true };
      case 'subfigure': case 'subtable':
        return { text: this.figure(base, body), code: true };
      case 'minipage': {
        let j = 0; const o = readOpt(body, j); if (o) j = o.end;
        const w = readArg(body, j);
        return { text: this.text(body.slice(w.end)) };
      }
      case 'tabular': case 'tabularx': case 'tabulary': case 'longtable': case 'tabu': case 'array':
        return { text: '\n' + this.tabular(name, body) + '\n', code: true };
      case 'center': case 'flushleft': case 'flushright': {
        const al = { center: 'center', flushleft: 'left', flushright: 'right' }[base];
        const inner = this.text(body).trim();
        if (!inner) return { text: '' };
        return { text: `\n#align(${al})[\n${indent(inner)}\n]\n`, code: true };
      }
      case 'quote': case 'quotation': case 'verse': case 'displayquote':
        return { text: `\n#quote(block: true)[\n${indent(this.text(body).trim())}\n]\n`, code: true };
      case 'abstract': {
        return { text: `\n#align(center)[*Abstract*]\n#pad(x: 2em)[\n${indent(this.text(body).trim())}\n]\n`, code: true };
      }
      case 'equation': case 'align': case 'gather': case 'multline': case 'eqnarray': case 'flalign':
      case 'alignat': case 'displaymath': case 'math': case 'dmath': {
        let b = body;
        if (base === 'alignat') { const a = readArg(b, 0); b = b.slice(a.end); }
        if (base === 'eqnarray') {
          b = topLevelSplit(b, rowMatcher).map((row) => {
            let k = 0;
            return row.replace(/(^|[^\\])&/g, (m, p) => (++k === 2 ? p : m));
          }).join('\\\\');
        }
        if (base === 'math') return { text: this.inlineMath(b) };
        const numbered = !name.endsWith('*') && base !== 'displaymath';
        return { text: this.displayMath(b, numbered, out) };
      }
      case 'proof': {
        const o = readOpt(body, 0);
        const inner = this.text(o ? body.slice(o.end) : body).trim();
        const title = o ? this.inline(o.value) : 'Proof';
        return { text: `\n_${title}._ ${inner} #h(1fr) $square$\n` };
      }
      case 'thebibliography': {
        const a = readArg(body, 0);
        const items = topLevelSplit(body.slice(a.end), (s, i) => (s.startsWith('\\bibitem', i) && !isLetter(s[i + 8]) ? 8 : 0)).slice(1);
        this.warn('thebibliography 환경은 번호 목록으로 바꿨습니다. Typst에서는 .bib 파일과 #bibliography를 쓰는 것이 좋습니다.');
        const lines = items.map((it) => {
          let j = 0; const o = readOpt(it, j); if (o) j = o.end;
          const k = readArg(it, j);
          return '+ ' + this.inline(it.slice(k.end));
        });
        return { text: '\n= References\n\n' + lines.join('\n') + '\n' };
      }
      case 'multicols': {
        const a = readArg(body, 0);
        return { text: `\n#columns(${parseInt(a.value, 10) || 2})[\n${indent(this.text(body.slice(a.end)).trim())}\n]\n`, code: true };
      }
      case 'titlepage': case 'landscape': case 'small': case 'footnotesize': case 'scriptsize': case 'large':
      case 'spacing': case 'singlespace': case 'onehalfspace': case 'doublespace': case 'adjustbox': case 'samepage':
      case 'flushbottom': case 'sloppypar': case 'frame': case 'otherlanguage': case 'CJK': case 'resizebox': {
        let b = body;
        if (['spacing', 'adjustbox', 'otherlanguage', 'CJK'].includes(base)) { const a = readArg(b, 0); b = b.slice(a.end); }
        return { text: this.text(b) };
      }
      case 'tikzpicture': case 'pgfpicture': case 'picture': case 'forest': case 'circuitikz': case 'axis': case 'tikzcd': {
        this.warn(`${name} 그림은 Typst로 자동 변환할 수 없어 주석으로 남겼습니다. (Typst의 cetz/fletcher 패키지를 참고하세요)`);
        return { text: '\n/* [변환 불가: ' + name + ']\n' + body.replace(/\*\//g, '* /') + '\n*/\n' };
      }
    }
    if (this.theorems[base] || this.theorems[name]) {
      const title = this.theorems[name] || this.theorems[base];
      const o = readOpt(body, 0);
      let b = o ? body.slice(o.end) : body;
      const lm = /\\label\s*\{([^}]*)\}/.exec(b);
      if (lm) { this.labels.set(lm[1].trim(), 'unsupported'); b = b.replace(lm[0], ''); }
      const inner = this.text(b).trim();
      const head = `*${title}*` + (o ? ` (${this.inline(o.value)})` : '') + '.';
      return { text: `\n#block[${head} ${inner}]\n`, code: true };
    }
    this.warn(`알 수 없는 환경 '${name}'은(는) 내용만 남겼습니다.`);
    return { text: this.text(body) };
  }

  list(kind, body) {
    let b = body;
    const o = readOpt(b, 0);
    let numbering = null;
    if (o && kind !== 'description') {
      b = b.slice(o.end);
      const lm = /label\s*=\s*\{?([^,}]*)\}?/.exec(o.value) || { 1: o.value };
      const fmt = lm[1].replace(/\\arabic\*/, '1').replace(/\\alph\*/, 'a').replace(/\\Alph\*/, 'A')
        .replace(/\\roman\*/, 'i').replace(/\\Roman\*/, 'I').replace(/[{}\\]/g, '').trim();
      if (/[1aAiI]/.test(fmt)) numbering = fmt;
    }
    const parts = topLevelSplit(b, itemMatcher);
    const items = parts.slice(1);
    const lines = [];
    for (const it of items) {
      let j = 0;
      const lo = readOpt(it, 0);
      let label = null;
      if (lo) { label = this.inline(lo.value); j = lo.end; }
      const content = this.text(it.slice(j)).trim();
      let marker;
      if (kind === 'description') marker = `/ ${(label ?? '').replace(/:/g, '\\:')}:`;
      else if (label !== null) marker = '-'; // 사용자 지정 라벨은 번호 대신 본문 앞에 붙인다
      else if (/enum/.test(kind)) marker = '+';
      else marker = '-';
      const ls = content.split('\n');
      const first = (label !== null && kind !== 'description') ? `${label} ${ls[0]}`.trim() : ls[0];
      lines.push((marker + ' ' + first).trimEnd());
      for (let k = 1; k < ls.length; k++) lines.push(ls[k].trim() ? '  ' + ls[k] : '');
    }
    let res = lines.join('\n');
    if (numbering && /enum/.test(kind)) res = `#[\n#set enum(numbering: ${typStr(numbering)})\n${res}\n]`;
    return '\n' + res + '\n';
  }

  figure(kind, body) {
    let b = body;
    const o = readOpt(b, 0);
    if (o) b = b.slice(o.end);
    if (kind === 'wrapfigure' || kind === 'wraptable') {
      const o2 = readOpt(b, 0); if (o2) b = b.slice(o2.end);
      const a = readArg(b, 0); b = b.slice(a.end);
      const a2 = readArg(b, 0); b = b.slice(a2.end);
      this.warn('wrapfigure(글 둘러싸기)는 일반 figure로 바꿨습니다.');
    }
    let caption = null, label = null;
    const tabIdx = b.search(/\\begin\s*\{(tabular|tabularx|tabulary|longtable)/);
    // 하위 그림(subfigure) 안이 아닌 최상위 \caption, \label만 사용
    const takeTop = (cmd) => {
      const parts = topLevelSplit(b, (s, i) => (s.startsWith('\\' + cmd, i) && !isLetter(s[i + cmd.length + 1]) ? cmd.length + 1 : 0));
      if (parts.length < 2) return null;
      const rest = parts.slice(1).join('\\' + cmd);
      let j = 0;
      const o = readOpt(rest, j); if (o && cmd === 'caption') j = o.end;
      const a = readArg(rest, j);
      const pos = parts[0].length;
      b = parts[0] + rest.slice(a.end);
      return { value: a.value, pos };
    };
    const cap = takeTop('caption');
    if (cap) {
      caption = cap.value;
      if (kind.includes('table') && tabIdx > cap.pos) this.tableCaptionTop = true;
    }
    const lab = takeTop('label');
    if (lab) label = lab.value.trim();
    b = b.replace(/\\centering(?![A-Za-z])/g, '');
    // 하위 그림들은 grid로 나란히 배치
    const subs = [];
    if (!kind.startsWith('sub')) {
      const re = /\\begin\s*\{(subfigure|subtable)\}/;
      let m;
      while ((m = re.exec(b))) {
        const e = findEnvEnd(b, m.index + m[0].length, m[1]);
        // 코드 인자 안에서는 레이블을 붙일 수 없으므로 내용 블록 [...]으로 감싼다
        subs.push('[' + this.figure(m[1], b.slice(m.index + m[0].length, e.bodyEnd)).trim() + ']');
        b = b.slice(0, m.index) + b.slice(e.end);
      }
    } else {
      // \begin{subfigure}{0.45\textwidth}의 너비 인자 제거
      const w = readArg(b, 0);
      if (!w.missing) b = b.slice(w.end);
    }
    let inner = this.text(b).trim();
    if (subs.length) {
      const grid = `#grid(\n  columns: ${subs.length},\n  gutter: 1em,\n${subs.map((x) => indent(x) + ',').join('\n')}\n)`;
      inner = inner ? grid + '\n' + inner : grid;
    }
    const isTable = kind.includes('table');
    let bodyExpr;
    if (/^#(image|table|grid)\(/.test(inner) && isSingleCall(inner)) bodyExpr = inner.slice(1);
    else bodyExpr = `[\n${indent(inner)}\n]`;
    const lines = ['#figure(', indent(bodyExpr) + ','];
    if (caption !== null) lines.push(`  caption: [${this.inline(caption)}],`);
    if (isTable && !kind.startsWith('sub') && !/^table\(/.test(bodyExpr)) lines.push('  kind: table,');
    if (kind.startsWith('sub')) lines.push('  numbering: "(a)",', '  supplement: none,', `  kind: "${kind}",`);
    lines.push(')');
    let res = lines.join('\n');
    if (label) { res += ` <${sanitizeLabel(label)}>`; this.labels.set(label, 'ok'); }
    return '\n' + res + '\n';
  }

  parseColSpec(spec) {
    let s = spec;
    for (let k = 0; k < 10 && /\*\s*\{/.test(s); k++) {
      s = s.replace(/\*\s*\{(\d+)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/, (m, n, x) => x.repeat(+n));
    }
    const cols = [];
    let vlines = false;
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === '|') { vlines = true; i++; continue; }
      if ('@!><'.includes(c)) { const a = readArg(s, i + 1); i = a.end; continue; }
      if ('lcrLCRSs'.includes(c)) { cols.push({ align: { l: 'left', c: 'center', r: 'right', s: 'center' }[c.toLowerCase()] }); i++; continue; }
      if ('pmbX'.includes(c)) {
        if (c === 'X') { cols.push({ align: 'left', width: '1fr' }); i++; continue; }
        const a = readArg(s, i + 1);
        cols.push({ align: 'left', width: this.length(a.value) || 'auto' });
        i = a.end; continue;
      }
      i++;
    }
    return { cols, vlines };
  }

  tabular(name, body) {
    let b = body;
    let j = 0;
    if (name === 'tabular*' || name === 'tabularx' || name === 'tabulary' || name === 'tabu') {
      if (name === 'tabu') { const m = /^\s*(to|spread)\s*[^{]*/.exec(b); if (m) j = m[0].length; }
      else j = readArg(b, j).end;
    }
    const o = readOpt(b, j); if (o) j = o.end;
    const spec = readArg(b, j); j = spec.end;
    b = b.slice(j);
    const { cols, vlines } = this.parseColSpec(spec.value);
    const ncols = Math.max(cols.length, 1);
    const rows = topLevelSplit(b, rowMatcher);
    const items = [];
    const occupied = new Array(ncols).fill(0);
    let rowIndex = 0;
    let headerEnd = -1;
    const ruleRe = /^\s*(\\(hline|toprule|midrule|bottomrule|cline\s*\{[^}]*\}|cmidrule\s*(\([^)]*\))?\s*\{[^}]*\}|hhline\s*\{[^}]*\}|specialrule\s*\{[^}]*\}\s*\{[^}]*\}\s*\{[^}]*\}|endhead|endfirsthead|endfoot|endlastfoot|noalign\s*\{[^}]*\}|rowcolor\s*(\[[^\]]*\])?\s*\{[^}]*\})|\[[^\]]*\])/;
    for (let r = 0; r < rows.length; r++) {
      let row = rows[r];
      let m;
      let hadRule = false;
      while ((m = ruleRe.exec(row))) {
        const cmd = m[2] || '';
        if (/^(hline|toprule|midrule|bottomrule|specialrule)/.test(cmd)) { items.push({ hline: true }); hadRule = true; }
        else if (/^c(mid)?line/.test(cmd)) {
          const rm = /\{(\d+)-(\d+)\}/.exec(cmd);
          if (rm) items.push({ hline: true, start: +rm[1] - 1, end: +rm[2] });
          hadRule = true;
        }
        row = row.slice(m[0].length);
      }
      if (hadRule && rowIndex === 1 && headerEnd < 0) headerEnd = items.findIndex((x) => x.row === 0);
      if (!row.trim()) continue;
      const cells = topLevelSplit(row, cellMatcher);
      const rowCells = [];
      let col = 0;
      for (const cellSrc of cells) {
        // \multirow가 차지한 칸의 빈 자리표시 셀은 건너뛴다
        if (col < ncols && occupied[col] > 0 && !cellSrc.trim()) {
          occupied[col]--;
          col++;
          continue;
        }
        let content = cellSrc.trim();
        let colspan = 1, rowspan = 1, align = null;
        let mm = /^\\multicolumn\s*\{(\d+)\}/.exec(content);
        if (mm) {
          colspan = +mm[1];
          const sp = readArg(content, mm[0].length);
          const al = this.parseColSpec(sp.value).cols[0];
          if (al) align = al.align;
          content = readArg(content, sp.end).value.trim();
        }
        mm = /^\\multirow\s*(\[[^\]]*\])?\s*\{(\d+)\}/.exec(content);
        if (mm) {
          rowspan = +mm[2];
          const w = readArg(content, mm[0].length);
          content = readArg(content, w.end).value.trim();
          for (let c = col; c < col + colspan && c < ncols; c++) occupied[c] = rowspan - 1;
        }
        const t = this.inline(content);
        const args = [];
        if (colspan > 1) args.push(`colspan: ${colspan}`);
        if (rowspan > 1) args.push(`rowspan: ${rowspan}`);
        if (align && colspan > 1) args.push(`align: ${align}`);
        rowCells.push(args.length ? `table.cell(${args.join(', ')})[${t}]` : `[${t}]`);
        col += colspan;
      }
      items.push({ row: rowIndex, cells: rowCells });
      rowIndex++;
    }
    // 머리 행 판정: 첫 행 바로 뒤에 가로줄이 있고 데이터 행이 더 있으면
    const firstRowIdx = items.findIndex((x) => x.row === 0);
    const header = firstRowIdx >= 0 && items[firstRowIdx + 1]?.hline && rowIndex > 1;

    const lines = ['table('];
    const widths = cols.map((c) => c.width || 'auto');
    if (cols.some((c) => c.width)) lines.push(`  columns: (${widths.join(', ')}),`);
    else lines.push(`  columns: ${ncols},`);
    const aligns = cols.map((c) => c.align);
    if (aligns.length && !aligns.every((a) => a === 'left')) {
      lines.push(aligns.every((a) => a === aligns[0]) ? `  align: ${aligns[0]},` : `  align: (${aligns.join(', ')}),`);
    }
    if (!vlines) lines.push('  stroke: none,');
    for (const it of items) {
      if (it.hline) {
        if (vlines) continue;
        const a = [];
        if (it.start !== undefined) a.push(`start: ${it.start}`, `end: ${it.end}`);
        lines.push(`  table.hline(${a.join(', ')}),`);
      } else if (it.row === 0 && header) {
        lines.push(`  table.header(${it.cells.join(', ')}),`);
      } else {
        lines.push(`  ${it.cells.join(', ')},`);
      }
    }
    lines.push(')');
    return '#' + lines.join('\n');
  }

  // ── 수식 ──

  inlineMath(src) {
    const t = this.math(src).replace(/\s*\n\s*/g, ' ').trim();
    if (!t) return '';
    return '$' + t + '$';
  }

  displayMath(src, numbered, out) {
    const labels = [];
    let b = src.replace(/\\label\s*\{([^}]*)\}/g, (m, l) => { labels.push(l.trim()); return ''; });
    b = b.replace(/\\(nonumber|notag)(?![A-Za-z])/g, '');
    b = b.replace(/\\tag\*?\s*\{([^}]*)\}/g, () => { this.warn('\\tag{...}는 Typst에서 지원하지 않아 제거했습니다.'); return ''; });
    const t = this.math(b).trim();
    const body = t.includes('\n') ? `$\n${indent(t)}\n$` : `$ ${t} $`;
    let res = body;
    if (!numbered && this.numberedEquations) res = `#math.equation(block: true, numbering: none, ${body})`;
    if (labels.length) {
      if (numbered) {
        res += ` <${sanitizeLabel(labels[0])}>`;
        this.labels.set(labels[0], 'ok');
        labels.slice(1).forEach((l) => this.labels.set(l, 'unsupported'));
        if (labels.length > 1) this.warn('한 수식 블록에 레이블이 여러 개 있으면 Typst에서는 첫 번째만 쓸 수 있습니다.');
      } else labels.forEach((l) => this.labels.set(l, 'unsupported'));
    }
    const pre = /(^|\n)[ \t]*$/.test(out) ? '' : '\n';
    return pre + res + '\n';
  }

  math(src) {
    const toks = tokenizeMath(stripComments(src));
    return this.renderMath(toks);
  }

  renderMath(toks) {
    // \over, \choose, \atop (중위 연산자)
    const infix = toks.findIndex((t) => t.t === 'cmd' && ['over', 'choose', 'atop', 'brace', 'brack'].includes(t.v));
    if (infix >= 0) {
      const l = this.renderMath(toks.slice(0, infix));
      const r = this.renderMath(toks.slice(infix + 1));
      const op = toks[infix].v;
      if (op === 'over') return `frac(${escapeArg(l)}, ${escapeArg(r)})`;
      if (op === 'choose') return `binom(${escapeArg(l)}, ${escapeArg(r)})`;
      return `mat(delim: #none, ${escapeArg(l)}; ${escapeArg(r)})`;
    }
    const parts = [];
    let i = 0;
    while (i < toks.length) i = this.mathToken(toks, i, parts);
    return joinMath(parts);
  }

  // 인자 하나(토큰 배열) 읽기
  mathArg(toks, i) {
    while (i < toks.length && toks[i].t === 'ws') i++;
    const t = toks[i];
    if (!t) return { toks: [], end: i, raw: '' };
    if (t.t === 'group') return { toks: t.toks, end: i + 1, raw: t.raw };
    if (t.t === 'cmd') return { toks: [t], end: i + 1, raw: '\\' + t.v };
    return { toks: [t], end: i + 1, raw: t.v ?? '' };
  }

  mathOpt(toks, i) {
    let j = i;
    while (j < toks.length && toks[j].t === 'ws') j++;
    if (!(toks[j] && toks[j].t === 'char' && toks[j].v === '[')) return null;
    let depth = 0;
    for (let k = j; k < toks.length; k++) {
      if (toks[k].t === 'char' && toks[k].v === '[') depth++;
      else if (toks[k].t === 'char' && toks[k].v === ']') { depth--; if (depth === 0) return { toks: toks.slice(j + 1, k), end: k + 1 }; }
    }
    return null;
  }

  renderArg(argToks) { return this.renderMath(argToks).replace(/\s*\n\s*/g, ' ').trim(); }

  mathText(raw, wrap = null) {
    // \text{...} 안의 $...$는 수식으로
    const pieces = [];
    let i = 0;
    while (i < raw.length) {
      const d = raw.indexOf('$', i);
      if (d < 0) { pieces.push({ s: raw.slice(i) }); break; }
      if (d > i) pieces.push({ s: raw.slice(i, d) });
      const e = raw.indexOf('$', d + 1);
      const stop = e < 0 ? raw.length : e;
      pieces.push({ m: raw.slice(d + 1, stop) });
      i = stop + 1;
    }
    const out = pieces.map((p) => {
      if (p.m !== undefined) return this.math(p.m);
      const txt = delatex(p.s.replace(/\\(textbf|textit|emph|textrm|mathrm)\s*\{([^}]*)\}/g, '$2').replace(/\\(quad|qquad)\b/g, ' ')
        .replace(/\\([A-Za-z]+)/g, (m, c) => TEXT_SYMBOLS[c] ?? '')).replace(/[{}]/g, '');
      const q = typStr(txt);
      return wrap ? `${wrap}(${q})` : q;
    });
    return out.join(' ');
  }

  delimiter(tok) {
    if (!tok) return '';
    if (tok.t === 'char') {
      return { '(': '(', ')': ')', '[': '[', ']': ']', '|': '|', '.': '', '<': '⟨', '>': '⟩', '/': '\\/' }[tok.v] ?? tok.v;
    }
    if (tok.t === 'cmd') {
      const m = { '{': '\\{', '}': '\\}', lbrace: '\\{', rbrace: '\\}', '|': '||', Vert: '||', lVert: '||', rVert: '||', vert: '|', lvert: '|', rvert: '|', langle: '⟨', rangle: '⟩', backslash: 'backslash' };
      if (m[tok.v] !== undefined) return m[tok.v];
      if (LATEX_TO_TYPST.has(tok.v)) return LATEX_TO_TYPST.get(tok.v);
    }
    return '';
  }

  mathToken(toks, i, parts) {
    const tok = toks[i];
    const push = (s, extra = {}) => parts.push({ s, ...extra });
    switch (tok.t) {
      case 'ws': parts.push({ ws: true }); return i + 1;
      case 'num': case 'letter': push(tok.v); return i + 1;
      case 'group': {
        const inner = this.renderMath(tok.toks);
        // {}_2 처럼 빈 그룹 뒤 첨자
        if (!inner.trim()) { const nx = toks[i + 1]; if (nx && nx.t === 'char' && (nx.v === '^' || nx.v === '_')) push('""'); return i + 1; }
        push(inner);
        return i + 1;
      }
      case 'env': push(this.mathEnv(tok.name, tok.body)); return i + 1;
      case 'char': {
        const c = tok.v;
        if (c === '^' || c === '_') {
          const a = this.mathArg(toks, i + 1);
          let argToks = a.toks;
          const r = this.renderArg(argToks);
          push(c + wrapAtom(r), { attach: true });
          return a.end;
        }
        if (c === "'") { push("'", { attach: true }); return i + 1; }
        const map = { '/': '\\/', '#': '\\#', '"': '\\"', '~': 'space', '$': '\\$', '@': '@', '`': '`' };
        push(map[c] ?? c);
        return i + 1;
      }
      case 'cmd': return this.mathCommand(toks, i, parts);
    }
    return i + 1;
  }

  mathCommand(toks, i, parts) {
    const tok = toks[i];
    const name = tok.v;
    const push = (s, extra = {}) => parts.push({ s, ...extra });
    const arg = (j) => this.mathArg(toks, j);
    const r = (a) => this.renderArg(a.toks);
    const ea = (a) => escapeArg(r(a));

    if (MATH_SPACES[name] !== undefined) { if (MATH_SPACES[name]) push(MATH_SPACES[name], { sym: true }); return i + 1; }
    switch (name) {
      case 'frac': case 'dfrac': case 'tfrac': case 'cfrac': {
        const a = arg(i + 1); const b = arg(a.end);
        push(`frac(${ea(a)}, ${ea(b)})`);
        return b.end;
      }
      case 'binom': case 'dbinom': case 'tbinom': {
        const a = arg(i + 1); const b = arg(a.end);
        push(`binom(${ea(a)}, ${ea(b)})`);
        return b.end;
      }
      case 'sqrt': {
        const o = this.mathOpt(toks, i + 1);
        const a = arg(o ? o.end : i + 1);
        if (o) push(`root(${escapeArg(this.renderArg(o.toks))}, ${ea(a)})`);
        else push(`sqrt(${ea(a)})`);
        return a.end;
      }
      case 'text': case 'textrm': case 'textnormal': case 'mbox': case 'hbox': case 'textup': case 'mathnormal@':
      case 'textit': case 'textbf': case 'textsf': case 'texttt': case 'textmd': case 'emph': {
        const a = arg(i + 1);
        const wrap = { textit: 'italic', emph: 'italic', textbf: 'bold', textsf: 'sans', texttt: 'mono' }[name] || null;
        push(this.mathText(a.raw, wrap));
        return a.end;
      }
      case 'operatorname': case 'mathop': {
        const a = arg(i + 1);
        const txt = a.raw.replace(/\\[,;:! ]/g, '').replace(/[{}]/g, '').trim();
        if (/^[A-Za-z]+$/.test(txt)) push(tok.star ? `op(${typStr(txt)}, limits: #true)` : `op(${typStr(txt)})`);
        else push(name === 'mathop' ? r(a) : `op(${r(a)})`);
        return a.end;
      }
      case 'mathrm': case 'mathup': case 'rm': {
        if (name === 'rm') return i + 1;
        const a = arg(i + 1);
        const raw = a.raw.trim();
        if (/^[A-Za-z]{2,}$/.test(raw)) push(`upright(${typStr(raw)})`);
        else push(`upright(${ea(a)})`);
        return a.end;
      }
      case 'mathbb': case 'mathbbm': case 'mathds': {
        const a = arg(i + 1);
        const raw = a.raw.trim();
        if (/^[A-Z]$/.test(raw)) push(raw + raw);
        else push(`bb(${ea(a)})`);
        return a.end;
      }
      case 'overbrace': case 'underbrace': case 'overbracket': case 'underbracket': {
        const a = arg(i + 1);
        let j = a.end;
        while (j < toks.length && toks[j].t === 'ws') j++;
        const want = name.startsWith('over') ? '^' : '_';
        if (toks[j] && toks[j].t === 'char' && toks[j].v === want) {
          const b = arg(j + 1);
          push(`${name}(${ea(a)}, ${ea(b)})`);
          return b.end;
        }
        push(`${name}(${ea(a)})`);
        return a.end;
      }
      case 'overset': case 'stackrel': case 'underset': {
        const a = arg(i + 1); const b = arg(a.end);
        const att = name === 'underset' ? '_' : '^';
        push(`limits(${ea(b)})${att}${wrapAtom(r(a))}`);
        return b.end;
      }
      case 'xrightarrow': case 'xleftarrow': case 'xRightarrow': case 'xLeftarrow': case 'xleftrightarrow': case 'xmapsto': {
        const o = this.mathOpt(toks, i + 1);
        const a = arg(o ? o.end : i + 1);
        const arrow = { xrightarrow: '->', xleftarrow: '<-', xRightarrow: '=>', xLeftarrow: 'arrow.l.double', xleftrightarrow: '<->', xmapsto: '|->' }[name];
        let s = `stretch(${arrow})^${wrapAtom(r(a))}`;
        if (o) s += `_${wrapAtom(this.renderArg(o.toks))}`;
        push(s);
        return a.end;
      }
      case 'boxed': { const a = arg(i + 1); push(`#box(stroke: 0.5pt, inset: 4pt, $${r(a)}$)`); return a.end; }
      case 'cancel': { const a = arg(i + 1); push(`cancel(${ea(a)})`); return a.end; }
      case 'bcancel': { const a = arg(i + 1); push(`cancel(inverted: #true, ${ea(a)})`); return a.end; }
      case 'xcancel': { const a = arg(i + 1); push(`cancel(cross: #true, ${ea(a)})`); return a.end; }
      case 'phantom': case 'hphantom': case 'vphantom': { const a = arg(i + 1); push(`#hide($${r(a)}$)`); return a.end; }
      case 'color': { const a = arg(i + 1); this.warn('수식 안의 \\color는 제거했습니다.'); return a.end; }
      case 'textcolor': {
        const c = arg(i + 1); const a = arg(c.end);
        push(`#text(fill: ${this.color(c.raw)}, $${r(a)}$)`);
        return a.end;
      }
      case 'left': {
        let j = i + 1;
        while (j < toks.length && toks[j].t === 'ws') j++;
        const L = this.delimiter(toks[j]);
        // 짝이 되는 \right 찾기
        let depth = 1, k = j + 1;
        for (; k < toks.length; k++) {
          if (toks[k].t === 'cmd' && toks[k].v === 'left') depth++;
          else if (toks[k].t === 'cmd' && toks[k].v === 'right') { depth--; if (depth === 0) break; }
        }
        const inner = this.renderMath(toks.slice(j + 1, k)).trim();
        let R = '', end = toks.length;
        if (k < toks.length) {
          let m = k + 1;
          while (m < toks.length && toks[m].t === 'ws') m++;
          R = this.delimiter(toks[m]);
          end = m + 1;
        }
        push(lrOut(L, inner, R));
        return end;
      }
      case 'right': { let j = i + 1; while (j < toks.length && toks[j].t === 'ws') j++; return j + 1; }
      case 'middle': {
        let j = i + 1; while (j < toks.length && toks[j].t === 'ws') j++;
        push(`mid(${this.delimiter(toks[j])})`);
        return j + 1;
      }
      case 'big': case 'Big': case 'bigg': case 'Bigg': case 'bigl': case 'bigr': case 'Bigl': case 'Bigr':
      case 'biggl': case 'biggr': case 'Biggl': case 'Biggr': case 'bigm': case 'Bigm': case 'biggm': case 'Biggm': {
        let j = i + 1; while (j < toks.length && toks[j].t === 'ws') j++;
        push(this.delimiter(toks[j]));
        return j + 1;
      }
      case 'not': {
        let j = i + 1; while (j < toks.length && toks[j].t === 'ws') j++;
        const nx = toks[j];
        if (nx && nx.t === 'char' && nx.v === '=') { push('!='); return j + 1; }
        if (nx && nx.t === 'char' && nx.v === '<') { push('lt.not'); return j + 1; }
        if (nx && nx.t === 'char' && nx.v === '>') { push('gt.not'); return j + 1; }
        if (nx && nx.t === 'cmd') {
          const neg = { in: 'in.not', subset: 'subset.not', subseteq: 'subset.eq.not', supset: 'supset.not', equiv: 'equiv.not', sim: 'tilde.not', approx: 'approx.not', exists: 'exists.not', leq: 'lt.eq.not', geq: 'gt.eq.not', ni: 'in.rev.not', mid: 'divides.not', parallel: 'parallel.not', cong: 'tilde.equiv.not', simeq: 'tilde.eq.not' }[nx.v];
          if (neg) { push(neg); return j + 1; }
        }
        const a = arg(j);
        push(`cancel(${ea(a)})`);
        return a.end;
      }
      case 'pmod': { const a = arg(i + 1); push(`(mod ${r(a)})`); return a.end; }
      case 'pod': { const a = arg(i + 1); push(`(${r(a)})`); return a.end; }
      case 'bmod': case 'mod': push('mod'); return i + 1;
      case 'substack': { const a = arg(i + 1); push(r(a)); return a.end; }
      case 'ensuremath': case 'mathstrut@': { const a = arg(i + 1); push(r(a)); return a.end; }
      case 'label': { const a = arg(i + 1); return a.end; }
      case 'tag': { const a = arg(i + 1); this.warn('\\tag{...}는 Typst에서 지원하지 않아 제거했습니다.'); return a.end; }
      case 'hspace': case 'hskip': case 'kern': case 'mkern': case 'mspace': {
        const a = arg(i + 1);
        const l = this.length(a.raw.replace(/mu$/, 'pt'));
        if (l) push(`#h(${l})`);
        return a.end;
      }
      case '\\': case 'cr': case 'newline': {
        const o = this.mathOpt(toks, i + 1);
        push('', { linebreak: true });
        return o ? o.end : i + 1;
      }
      case 'dots': case 'ldots': case 'cdots': case 'dotsc': case 'dotsb': case 'vdots': case 'ddots': case 'dotsm': case 'dotsi': case 'dotso':
        push(LATEX_TO_TYPST.get(name) ?? '...', { sym: true }); return i + 1;
      case 'limits': case 'nolimits': case 'displaystyle': case 'textstyle': case 'scriptstyle': case 'scriptscriptstyle':
      case 'nonumber': case 'notag': case 'allowbreak': case 'nobreak': case 'relax': case 'mathstrut': case 'strut':
      case 'left.': case 'protect': case 'quad@':
        return i + 1;
      case 'lbrace': push('\\{'); return i + 1;
      case 'rbrace': push('\\}'); return i + 1;
      case '{': push('\\{'); return i + 1;
      case '}': push('\\}'); return i + 1;
      case '_': push('\\_'); return i + 1;
      case '%': push('%'); return i + 1;
      case '&': push('\\&'); return i + 1;
      case '#': push('\\#'); return i + 1;
      case '$': push('\\$'); return i + 1;
      case 'ZZVERBATIM': { const a = arg(i + 1); const v = this.verbatims[+a.raw]; push(v ? typStr(v.code) : ''); return a.end; }
    }
    if (ACCENTS[name]) {
      const a = arg(i + 1);
      push(`${ACCENTS[name]}(${ea(a)})`);
      return a.end;
    }
    if (MATH_FONTS[name]) {
      const a = arg(i + 1);
      push(`${MATH_FONTS[name]}(${ea(a)})`);
      return a.end;
    }
    if (LATEX_TO_TYPST.has(name)) { push(LATEX_TO_TYPST.get(name), { sym: true }); return i + 1; }
    if (OPERATORS.includes(name)) { push(name, { op: true }); return i + 1; }
    if (TEXT_SYMBOLS[name]) { push(TEXT_SYMBOLS[name]); return i + 1; }
    this.warn(`수식 명령 \\${name}은(는) 알 수 없어 '${name}'(으)로 남겼습니다. 직접 확인하세요.`);
    push(/^[A-Za-z]+$/.test(name) && name.length > 1 ? name : (name.length === 1 ? '\\' + name : name), { sym: true });
    return i + 1;
  }

  mathEnv(name, body) {
    const base = name.replace(/\*$/, '');
    const rows = () => {
      const rs = topLevelSplit(body, rowMatcher).map((r) => r.replace(/^\s*\[[^\]]*\]/, ''));
      while (rs.length && !rs[rs.length - 1].trim().replace(/\\hline/g, '')) rs.pop();
      return rs.map((r) => r.replace(/\\hline(?![A-Za-z])/g, ''));
    };
    const cells = (r) => topLevelSplit(r, cellMatcher);
    const delims = { pmatrix: null, bmatrix: '"["', Bmatrix: '"{"', vmatrix: '"|"', Vmatrix: '"||"', matrix: '#none', smallmatrix: '#none', array: '#none' };
    if (base in delims || /^(p|b|B|v|V)?smallmatrix$/.test(base)) {
      let b = body;
      let d = delims[base] ?? (base.startsWith('p') ? null : delims[base.replace('smallmatrix', 'matrix')] ?? '#none');
      if (base === 'array') { const a = readArg(b, 0); body = b.slice(a.end); }
      const rs = rows().map((r) => cells(r).map((c) => { const t = escapeArg(this.math(c).replace(/\s*\n\s*/g, ' ').trim()); return t || '""'; }).join(', '));
      return `mat(${d ? `delim: ${d}, ` : ''}${rs.join('; ')})`;
    }
    if (base === 'cases' || base === 'dcases' || base === 'rcases' || base === 'numcases') {
      const rs = rows().map((r) => escapeArg(cells(r).map((c) => this.math(c).replace(/\s*\n\s*/g, ' ').trim()).join(' & ')));
      return `cases(${base === 'rcases' ? 'reverse: #true, ' : ''}${rs.join(', ')})`;
    }
    if (['aligned', 'split', 'gathered', 'alignedat', 'align', 'gather', 'multline', 'flalign', 'eqnarray', 'subarray', 'multlined'].includes(base)) {
      let b = body;
      if (base === 'alignedat' || base === 'subarray') { const a = readArg(b, 0); body = b.slice(a.end); }
      const sep = base === 'subarray' ? ' \\ ' : ' \\\n';
      return rows().map((r) => cells(r).map((c) => this.math(c).trim()).join(' & ')).join(sep);
    }
    this.warn(`수식 환경 '${name}'은(는) 알 수 없어 내용만 변환했습니다.`);
    return this.math(body);
  }
}

// 수식 토큰화
function tokenizeMath(s) {
  const toks = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') {
      if (isLetter(s[i + 1])) {
        let j = i + 1;
        while (j < s.length && isLetter(s[j])) j++;
        const name = s.slice(i + 1, j);
        if (name === 'begin') {
          const a = readArg(s, j);
          const envName = a.value.trim();
          const e = findEnvEnd(s, a.end, envName);
          toks.push({ t: 'env', name: envName, body: s.slice(a.end, e.bodyEnd) });
          i = e.end;
          continue;
        }
        if (name === 'end') { i = readArg(s, j).end; continue; }
        const t = { t: 'cmd', v: name };
        if (s[j] === '*' && ['operatorname'].includes(name)) { t.star = true; j++; }
        toks.push(t);
        i = j;
        continue;
      }
      toks.push({ t: 'cmd', v: s[i + 1] ?? '' });
      i += 2;
      continue;
    }
    if (c === '%') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '{') {
      const k = findMatching(s, i);
      const inner = k < 0 ? s.slice(i + 1) : s.slice(i + 1, k);
      toks.push({ t: 'group', raw: inner, toks: tokenizeMath(inner) });
      i = k < 0 ? s.length : k + 1;
      continue;
    }
    if (c === '}') { i++; continue; }
    if (isWs(c)) {
      while (i < s.length && isWs(s[i])) i++;
      toks.push({ t: 'ws' });
      continue;
    }
    if (/[0-9]/.test(c)) { toks.push({ t: 'num', v: c }); i++; continue; }
    if (isLetter(c)) { toks.push({ t: 'letter', v: c }); i++; continue; }
    // 서로게이트 쌍을 포함한 문자 하나
    const cp = s.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    toks.push({ t: 'char', v: ch });
    i += ch.length;
  }
  return toks;
}

const SHORT_CHARS = new Set([...'-<>=!:|.~*+[]/']);
const MATH_WORD = /[\p{L}\p{N}"]/u;

function joinMath(parts) {
  let out = '';
  let pendingWs = false;
  for (const p of parts) {
    if (p.ws) { pendingWs = true; continue; }
    if (p.linebreak) { out = out.trimEnd() + ' \\\n'; pendingWs = false; continue; }
    const s = p.s;
    if (!s) continue;
    if (p.attach) {
      const t = out.trimEnd();
      if (!t || /[\s(,;&\n]$/.test(t) || /\\$/.test(t)) out = out + '""';
      else out = t;
      out += s;
      pendingWs = false;
      continue;
    }
    if (out && !out.endsWith('\n') && !out.endsWith(' ')) {
      const a = out[out.length - 1], b = s[0];
      let need = pendingWs;
      if (MATH_WORD.test(a) && MATH_WORD.test(b) && !(/\d/.test(a) && /\d/.test(b))) need = true;
      if (SHORT_CHARS.has(a) && SHORT_CHARS.has(b)) need = true;
      if (/[A-Za-z]/.test(a) && b === '.') need = true;
      if (/[)\]]/.test(a) && /^[A-Za-z]{2}/.test(s)) need = true;
      if (b === '(') {
        const w = /([A-Za-z][A-Za-z.]*)$/.exec(out);
        if (w && w[1].length > 1 && !OPERATORS.includes(w[1])) need = true;
      }
      if (need) out += ' ';
    }
    out += s;
    pendingWs = false;
  }
  return out;
}

function isAtom(s) {
  if (/^[\p{L}]$/u.test(s)) return true;
  if (/^\d+(\.\d+)?$/.test(s)) return true;
  if (/^[A-Za-z]+(\.[A-Za-z]+)*$/.test(s)) return true;
  if (/^"[^"]*"$/.test(s)) return true;
  if (/^[+\-*'∞′]$/.test(s)) return true;
  if (/^[^\sA-Za-z0-9(),;/&\\"#$_^[\]{}|]$/u.test(s)) return true;
  if (/^[A-Za-z][\w.]*\(/.test(s) && isSingleCall(s)) return true;
  return false;
}

function wrapAtom(s) {
  s = s.trim();
  if (!s) return '""';
  return isAtom(s) ? s : `(${s})`;
}

function lrOut(L, inner, R) {
  if ((L === '(' && R === ')') || (L === '[' && R === ']')) return `${L}${inner}${R}`;
  if (L === '|' && R === '|') return `abs(${escapeArg(inner)})`;
  if (L === '||' && R === '||') return `norm(${escapeArg(inner)})`;
  if (L === 'floor.l' && R === 'floor.r') return `floor(${escapeArg(inner)})`;
  if (L === 'ceil.l' && R === 'ceil.r') return `ceil(${escapeArg(inner)})`;
  return `lr(${escapeArg(`${L} ${inner} ${R}`.trim())})`;
}

export function latexToTypst(src, options) {
  return new LatexToTypst(options).run(src);
}

export { tokenizeMath as _tokenizeLatexMath, escapeArg as _escapeArg };
