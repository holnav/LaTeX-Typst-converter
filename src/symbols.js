// 수식 기호 대응표: [LaTeX 명령, Typst 이름(없으면 null), 유니코드 문자]
// LaTeX → Typst 변환은 Typst 이름이 있으면 이름을, 없으면 유니코드 문자를 사용한다.
// Typst → LaTeX 변환은 이름과 유니코드 문자 양쪽에서 LaTeX 명령을 찾는다(먼저 나온 항목 우선).

export const SYMBOLS = [
  // 그리스 문자 (소문자)
  ['alpha', 'alpha', 'α'], ['beta', 'beta', 'β'], ['gamma', 'gamma', 'γ'], ['delta', 'delta', 'δ'],
  ['varepsilon', 'epsilon', 'ε'], ['epsilon', 'epsilon.alt', 'ϵ'], ['zeta', 'zeta', 'ζ'], ['eta', 'eta', 'η'],
  ['theta', 'theta', 'θ'], ['vartheta', 'theta.alt', 'ϑ'], ['iota', 'iota', 'ι'], ['kappa', 'kappa', 'κ'],
  ['varkappa', 'kappa.alt', 'ϰ'], ['lambda', 'lambda', 'λ'], ['mu', 'mu', 'μ'], ['nu', 'nu', 'ν'],
  ['xi', 'xi', 'ξ'], ['pi', 'pi', 'π'], ['varpi', 'pi.alt', 'ϖ'], ['rho', 'rho', 'ρ'], ['varrho', 'rho.alt', 'ϱ'],
  ['sigma', 'sigma', 'σ'], ['varsigma', 'sigma.alt', 'ς'], ['tau', 'tau', 'τ'], ['upsilon', 'upsilon', 'υ'],
  ['varphi', 'phi', 'φ'], ['phi', 'phi.alt', 'ϕ'], ['chi', 'chi', 'χ'], ['psi', 'psi', 'ψ'], ['omega', 'omega', 'ω'],
  // 그리스 문자 (대문자)
  ['Gamma', 'Gamma', 'Γ'], ['Delta', 'Delta', 'Δ'], ['Theta', 'Theta', 'Θ'], ['Lambda', 'Lambda', 'Λ'],
  ['Xi', 'Xi', 'Ξ'], ['Pi', 'Pi', 'Π'], ['Sigma', 'Sigma', 'Σ'], ['Upsilon', 'Upsilon', 'Υ'],
  ['Phi', 'Phi', 'Φ'], ['Psi', 'Psi', 'Ψ'], ['Omega', 'Omega', 'Ω'],

  // 이항 연산자
  ['pm', 'plus.minus', '±'], ['mp', 'minus.plus', '∓'], ['times', 'times', '×'], ['div', 'div', '÷'],
  ['cdot', 'dot', '⋅'], ['ast', 'ast', '∗'], ['star', 'star', '⋆'], ['circ', 'compose', '∘'],
  ['bullet', 'bullet', '•'], ['oplus', 'plus.circle', '⊕'], ['ominus', 'minus.circle', '⊖'],
  ['otimes', 'times.circle', '⊗'], ['odot', 'dot.circle', '⊙'], ['cup', 'union', '∪'], ['cap', null, '∩'],
  ['sqcup', 'union.sq', '⊔'], ['sqcap', null, '⊓'], ['uplus', 'union.plus', '⊎'],
  ['setminus', 'without', '∖'], ['wedge', 'and', '∧'], ['land', 'and', '∧'], ['vee', 'or', '∨'], ['lor', 'or', '∨'],
  ['neg', 'not', '¬'], ['lnot', 'not', '¬'], ['dagger', 'dagger', '†'], ['ddagger', 'dagger.double', '‡'],
  ['wr', 'wreath', '≀'], ['diamond', 'diamond', '⋄'], ['bigtriangleup', 'triangle.t', '△'],

  // 관계 기호
  ['leq', '<=', '≤'], ['le', '<=', '≤'], ['geq', '>=', '≥'], ['ge', '>=', '≥'], ['neq', '!=', '≠'], ['ne', '!=', '≠'],
  ['leqslant', 'lt.eq.slant', '⩽'], ['geqslant', 'gt.eq.slant', '⩾'],
  ['equiv', 'equiv', '≡'], ['approx', 'approx', '≈'], ['sim', 'tilde.op', '∼'], ['simeq', 'tilde.eq', '≃'],
  ['cong', 'tilde.equiv', '≅'], ['propto', 'prop', '∝'], ['ll', '<<', '≪'], ['gg', '>>', '≫'],
  ['lesssim', 'lt.tilde', '≲'], ['gtrsim', 'gt.tilde', '≳'], ['doteq', 'eq.dot', '≐'], ['triangleq', 'eq.delta', '≜'],
  ['coloneqq', ':=', '≔'], ['coloneq', ':=', '≔'], ['asymp', null, '≍'],
  ['subset', 'subset', '⊂'], ['subseteq', 'subset.eq', '⊆'], ['subsetneq', 'subset.neq', '⊊'],
  ['supset', 'supset', '⊃'], ['supseteq', 'supset.eq', '⊇'], ['supsetneq', 'supset.neq', '⊋'],
  ['nsubseteq', 'subset.eq.not', '⊈'], ['sqsubseteq', 'subset.eq.sq', '⊑'],
  ['in', 'in', '∈'], ['ni', 'in.rev', '∋'], ['notin', 'in.not', '∉'],
  ['perp', 'perp', '⟂'], ['parallel', 'parallel', '∥'], ['nparallel', 'parallel.not', '∦'],
  ['mid', 'mid(|)', '∣'], ['nmid', 'divides.not', '∤'],
  ['models', 'models', '⊨'], ['vdash', 'tack.r', '⊢'], ['dashv', 'tack.l', '⊣'],
  ['prec', 'prec', '≺'], ['succ', 'succ', '≻'], ['preceq', 'prec.eq', '⪯'], ['succeq', 'succ.eq', '⪰'],
  ['nless', 'lt.not', '≮'], ['ngtr', 'gt.not', '≯'], ['nleq', 'lt.eq.not', '≰'], ['ngeq', 'gt.eq.not', '≱'],
  ['nsim', 'tilde.not', '≁'], ['ncong', 'tilde.equiv.not', '≇'], ['nequiv', 'equiv.not', '≢'],

  // 화살표
  ['to', '->', '→'], ['rightarrow', '->', '→'], ['leftarrow', '<-', '←'], ['gets', '<-', '←'],
  ['leftrightarrow', '<->', '↔'], ['Rightarrow', '=>', '⇒'], ['Leftarrow', 'arrow.l.double', '⇐'],
  ['Leftrightarrow', '<=>', '⇔'], ['iff', '<==>', '⟺'], ['implies', '==>', '⟹'], ['impliedby', '<==', '⟸'],
  ['longrightarrow', '-->', '⟶'], ['longleftarrow', '<--', '⟵'], ['longleftrightarrow', '<-->', '⟷'],
  ['Longrightarrow', '==>', '⟹'], ['Longleftarrow', '<==', '⟸'], ['Longleftrightarrow', '<==>', '⟺'],
  ['mapsto', '|->', '↦'], ['longmapsto', 'arrow.r.long.bar', '⟼'],
  ['uparrow', 'arrow.t', '↑'], ['downarrow', 'arrow.b', '↓'], ['updownarrow', 'arrow.t.b', '↕'],
  ['Uparrow', 'arrow.t.double', '⇑'], ['Downarrow', 'arrow.b.double', '⇓'], ['Updownarrow', 'arrow.t.b.double', '⇕'],
  ['nearrow', 'arrow.tr', '↗'], ['searrow', 'arrow.br', '↘'], ['nwarrow', 'arrow.tl', '↖'], ['swarrow', 'arrow.bl', '↙'],
  ['hookrightarrow', 'arrow.r.hook', '↪'], ['hookleftarrow', 'arrow.l.hook', '↩'],
  ['twoheadrightarrow', 'arrow.r.twohead', '↠'], ['rightharpoonup', 'harpoon.rt', '⇀'],
  ['rightleftharpoons', 'harpoons.rtlb', '⇌'], ['leadsto', 'arrow.r.squiggly', '⇝'],
  ['rightsquigarrow', 'arrow.r.squiggly', '⇝'],

  // 큰 연산자
  ['sum', 'sum', '∑'], ['prod', 'product', '∏'], ['coprod', 'product.co', '∐'],
  ['int', 'integral', '∫'], ['iint', 'integral.double', '∬'], ['iiint', 'integral.triple', '∭'],
  ['oint', 'integral.cont', '∮'], ['bigcup', 'union.big', '⋃'], ['bigcap', null, '⋂'],
  ['bigsqcup', 'union.sq.big', '⨆'], ['bigoplus', 'plus.circle.big', '⨁'], ['bigotimes', 'times.circle.big', '⨂'],
  ['bigodot', 'dot.circle.big', '⨀'], ['biguplus', 'union.plus.big', '⨄'],
  ['bigwedge', 'and.big', '⋀'], ['bigvee', 'or.big', '⋁'],

  // 기타 기호
  ['infty', 'infinity', '∞'], ['partial', 'partial', '∂'], ['nabla', 'nabla', '∇'],
  ['forall', 'forall', '∀'], ['exists', 'exists', '∃'], ['nexists', 'exists.not', '∄'],
  ['emptyset', 'emptyset', '∅'], ['varnothing', 'emptyset', '∅'],
  ['ldots', '...', '…'], ['dots', '...', '…'], ['dotsc', '...', '…'], ['cdots', 'dots.c', '⋯'], ['dotsb', 'dots.c', '⋯'],
  ['vdots', 'dots.v', '⋮'], ['ddots', 'dots.down', '⋱'],
  ['prime', 'prime', '′'], ['hbar', null, 'ℏ'], ['ell', 'ell', 'ℓ'], ['wp', null, '℘'],
  ['Re', 'Re', 'ℜ'], ['Im', 'Im', 'ℑ'], ['aleph', 'aleph', 'א'], ['beth', 'beth', 'ב'],
  ['angle', 'angle', '∠'], ['measuredangle', 'angle.arc', '∡'], ['triangle', 'triangle.t', '△'],
  ['degree', 'degree', '°'], ['top', 'top', '⊤'], ['bot', 'bot', '⊥'],
  ['langle', null, '⟨'], ['rangle', null, '⟩'], ['lfloor', 'floor.l', '⌊'], ['rfloor', 'floor.r', '⌋'],
  ['lceil', 'ceil.l', '⌈'], ['rceil', 'ceil.r', '⌉'],
  ['|', '||', '‖'], ['Vert', '||', '‖'], ['lVert', '||', '‖'], ['rVert', '||', '‖'],
  ['vert', '|', '|'], ['lvert', '|', '|'], ['rvert', '|', '|'],
  ['colon', 'colon', ':'], ['square', 'square', '□'], ['Box', 'square', '□'], ['blacksquare', 'square.filled', '■'],
  ['checkmark', 'checkmark', '✓'], ['therefore', 'therefore', '∴'], ['because', 'because', '∵'],
  ['imath', 'dotless.i', 'ı'], ['jmath', 'dotless.j', 'ȷ'], ['complement', 'complement', '∁'],
  ['sharp', 'sharp', '♯'], ['flat', 'flat', '♭'], ['natural', 'natural', '♮'],
  ['clubsuit', 'suit.club', '♣'], ['diamondsuit', 'suit.diamond', '♢'], ['heartsuit', 'suit.heart', '♡'], ['spadesuit', 'suit.spade', '♠'],
  ['lbrace', '\\{', '{'], ['rbrace', '\\}', '}'], ['backslash', 'backslash', '\\'],
  ['S', 'section', '§'], ['P', 'pilcrow', '¶'], ['dag', 'dagger', '†'], ['ddag', 'dagger.double', '‡'],
];

// 수식 연산자 이름(LaTeX와 Typst에서 같은 이름을 씀)
export const OPERATORS = [
  'arccos', 'arcsin', 'arctan', 'arg', 'cos', 'cosh', 'cot', 'coth', 'csc', 'deg', 'det', 'dim',
  'exp', 'gcd', 'hom', 'inf', 'ker', 'lg', 'lim', 'liminf', 'limsup', 'ln', 'log', 'max', 'min',
  'Pr', 'sec', 'sin', 'sinh', 'sup', 'tan', 'tanh',
];
// Typst에만 있는 연산자 이름 → LaTeX에서는 \operatorname{...}
export const TYPST_ONLY_OPERATORS = ['csch', 'ctg', 'id', 'im', 'mod', 'sech', 'sinc', 'tg', 'tr', 'lcm'];

// 수식 글꼴 명령: LaTeX → Typst
export const MATH_FONTS = {
  mathbf: 'bold', boldsymbol: 'bold', bm: 'bold', mathbfit: 'bold',
  mathit: 'italic', mathrm: 'upright', mathup: 'upright', mathnormal: 'italic',
  mathcal: 'cal', mathscr: 'scr', mathfrak: 'frak', mathbb: 'bb', mathsf: 'sans', mathtt: 'mono',
};
// Typst → LaTeX
export const TYPST_FONTS = {
  bold: 'mathbf', italic: 'mathit', upright: 'mathrm', cal: 'mathcal', scr: 'mathscr', frak: 'mathfrak',
  bb: 'mathbb', sans: 'mathsf', mono: 'mathtt', serif: 'mathrm',
};

// 강세 기호: LaTeX → Typst
export const ACCENTS = {
  hat: 'hat', widehat: 'hat', tilde: 'tilde', widetilde: 'tilde', bar: 'macron', overline: 'overline',
  underline: 'underline', vec: 'arrow', overrightarrow: 'arrow', overleftarrow: 'arrow.l',
  dot: 'dot', ddot: 'dot.double', dddot: 'dot.triple', breve: 'breve', check: 'caron', acute: 'acute',
  grave: 'grave', mathring: 'circle', widecheck: 'caron',
};
// Typst → LaTeX
export const TYPST_ACCENTS = {
  hat: 'hat', tilde: 'tilde', macron: 'bar', bar: 'bar', overline: 'overline', underline: 'underline',
  arrow: 'vec', 'arrow.r': 'vec', 'arrow.l': 'overleftarrow', dot: 'dot', 'dot.double': 'ddot', diaer: 'ddot',
  'dot.triple': 'dddot', breve: 'breve', caron: 'check', acute: 'acute', grave: 'grave', circle: 'mathring',
  overbrace: 'overbrace', underbrace: 'underbrace', overbracket: 'overbracket', underbracket: 'underbracket',
};

// 공백 명령
export const MATH_SPACES = { ',': 'thin', ':': 'med', '>': 'med', ';': 'thick', quad: 'quad', qquad: 'wide', ' ': 'space', '!': '' };
export const TYPST_SPACES = { thin: '\\,', med: '\\:', thick: '\\;', quad: '\\quad', wide: '\\qquad', space: '\\ ', 'space.thin': '\\,', 'space.med': '\\:', 'space.quad': '\\quad', 'space.en': '\\enspace', 'space.nobreak': '~' };

// 조회용 맵 생성
export const LATEX_TO_TYPST = new Map();
export const TYPST_TO_LATEX = new Map();
export const UNICODE_TO_LATEX = new Map();
for (const [cmd, typ, uni] of SYMBOLS) {
  if (!LATEX_TO_TYPST.has(cmd)) LATEX_TO_TYPST.set(cmd, typ ?? uni);
  if (typ && !TYPST_TO_LATEX.has(typ)) TYPST_TO_LATEX.set(typ, '\\' + cmd);
  if (uni && !UNICODE_TO_LATEX.has(uni)) UNICODE_TO_LATEX.set(uni, '\\' + cmd);
}
// Typst 쪽 별칭(버전에 따라 이름이 다른 기호 등)
const TYPST_ALIASES = {
  sect: '\\cap', inter: '\\cap', 'sect.big': '\\bigcap', 'inter.big': '\\bigcap', oo: '\\infty',
  'arrow.r': '\\rightarrow', 'arrow.l': '\\leftarrow', 'arrow.l.r': '\\leftrightarrow', 'arrow.r.double': '\\Rightarrow',
  'arrow.l.r.double': '\\Leftrightarrow', 'arrow.r.long': '\\longrightarrow', 'arrow.l.long': '\\longleftarrow',
  'arrow.r.double.long': '\\Longrightarrow', 'arrow.l.double.long': '\\Longleftarrow', 'arrow.r.bar': '\\mapsto',
  'eq.not': '\\neq', 'lt.eq': '\\leq', 'gt.eq': '\\geq', 'lt.double': '\\ll', 'gt.double': '\\gg',
  'dots.h': '\\ldots', 'dots.h.c': '\\cdots', 'dots': '\\ldots', 'dot.op': '\\cdot', 'dot.c': '\\cdot',
  'angle.l': '\\langle', 'angle.r': '\\rangle', 'chevron.l': '\\langle', 'chevron.r': '\\rangle',
  'bar.v': '|', 'bar.v.double': '\\|', divides: '\\mid', nothing: '\\varnothing', 'planck.reduce': '\\hbar', planck: '\\hbar',
  'integral.surf': '\\oiint', 'colon.eq': '\\coloneqq', 'plus.o': '\\oplus', 'times.o': '\\otimes', 'dot.o': '\\odot',
  'minus.o': '\\ominus', 'tilde': '\\sim', 'lt': '<', 'gt': '>', 'eq': '=', 'plus': '+', 'minus': '-',
  'convolve': '\\ast', 'qed': '\\blacksquare', 'emptyset': '\\emptyset', 'diff': '\\partial', 'infinity': '\\infty',
  'brace.l': '\\{', 'brace.r': '\\}', 'paren.l': '(', 'paren.r': ')', 'bracket.l': '[', 'bracket.r': ']',
  'excl': '!', 'quest': '?', 'percent': '\\%', 'amp': '\\&', 'hash': '\\#', 'comma': ',', 'semi': ';',
  'star.op': '\\star', 'ast.op': '\\ast', 'circle.small': '\\circ', 'triangle': '\\triangle',
  'gt.lt': '\\gtrless', ':=': ':=', '=:': '=:', '::=': '::=', 'approx.eq': '\\approxeq', 'arrow.r.squiggly': '\\leadsto',
};
for (const [k, v] of Object.entries(TYPST_ALIASES)) if (!TYPST_TO_LATEX.has(k) || [':=', '=:', '::='].includes(k)) TYPST_TO_LATEX.set(k, v);
// 더블스트럭 단축어(RR, NN, ...)
for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') TYPST_TO_LATEX.set(ch + ch, `\\mathbb{${ch}}`);
// 연산자
for (const op of OPERATORS) TYPST_TO_LATEX.set(op, '\\' + op);
for (const op of TYPST_ONLY_OPERATORS) TYPST_TO_LATEX.set(op, `\\operatorname{${op}}`);
TYPST_TO_LATEX.set('mod', '\\bmod');

// 텍스트 모드 기호
export const TEXT_SYMBOLS = {
  ldots: '…', dots: '…', textellipsis: '…', S: '§', P: '¶', copyright: '©', textcopyright: '©',
  dag: '†', ddag: '‡', textdagger: '†', textdaggerdbl: '‡', textregistered: '®', texttrademark: '™',
  pounds: '£', textsterling: '£', euro: '€', texteuro: '€', textdegree: '°', textbullet: '•',
  textperiodcentered: '·', textendash: '–', textemdash: '—', textquoteleft: '‘', textquoteright: '’',
  textquotedblleft: '“', textquotedblright: '”', guillemotleft: '«', guillemotright: '»',
  ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ',
  textexclamdown: '¡', textquestiondown: '¿', checkmark: '✓', textmu: 'µ', textonehalf: '½',
  textcent: '¢', textyen: '¥', textsection: '§', textparagraph: '¶', textordfeminine: 'ª', textordmasculine: 'º',
};

// 텍스트 강세 → 유니코드 결합 문자
export const TEXT_ACCENTS = {
  "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇',
  u: '̆', v: '̌', H: '̋', c: '̧', r: '̊', k: '̨', d: '̣', b: '̱', t: '͡',
};

// 유니코드 텍스트 문자 → LaTeX (Typst → LaTeX 변환 시 본문용)
export const UNICODE_TEXT_TO_LATEX = {
  '…': '\\ldots{}', '§': '\\S{}', '¶': '\\P{}', '©': '\\copyright{}', '†': '\\dag{}', '‡': '\\ddag{}',
  '®': '\\textregistered{}', '™': '\\texttrademark{}', '£': '\\pounds{}', '€': '\\texteuro{}', '°': '\\textdegree{}',
  ' ': '~', ' ': '\\,', '­': '\\-',
};
