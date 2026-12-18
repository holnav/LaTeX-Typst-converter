import { latexToTypst } from '../src/latex2typst.js';
import { typstToLatex } from '../src/typst2latex.js';

const frag = { fullDocument: false };
const L = (s) => latexToTypst(s, frag).output.trim();
const T = (s) => typstToLatex(s, frag).output.trim();

// [설명, 실제 값, 기대 값(문자열이면 완전 일치, RegExp면 포함 검사)]
export const cases = [
  // ── LaTeX → Typst: 수식 ──
  ['inline frac', L('$\\frac{a}{b}$'), '$frac(a, b)$'],
  ['greek & sub/sup', L('$\\alpha_i^2 + \\beta^{n+1}$'), '$alpha_i^2 + beta^(n+1)$'],
  ['letters split', L('$xy + 2ab$'), '$x y + 2 a b$'],
  ['sum limits', L('$\\sum_{i=1}^{n} i$'), '$sum_(i=1)^n i$'],
  ['integral dx', L('$\\int_0^\\infty e^{-x^2} dx$'), '$integral_0^infinity e^(-x^2) d x$'],
  ['sqrt / root', L('$\\sqrt{x} + \\sqrt[3]{y}$'), '$sqrt(x) + root(3, y)$'],
  ['mathbb R', L('$x \\in \\mathbb{R}^n$'), '$x in RR^n$'],
  ['text in math', L('$x \\text{ if } y$'), '$x " if " y$'],
  ['slash escaped', L('$a/b$'), '$a\\/b$'],
  ['comma in frac arg', L('$\\frac{a,b}{2}$'), '$frac(a\\,b, 2)$'],
  ['left right parens', L('$\\left( \\frac{1}{2} \\right)$'), '$(frac(1, 2))$'],
  ['abs', L('$\\left| x \\right|$'), '$abs(x)$'],
  ['pmatrix', L('$\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$'), '$mat(1, 2; 3, 4)$'],
  ['bmatrix', L('$\\begin{bmatrix} a & b \\end{bmatrix}$'), '$mat(delim: "[", a, b)$'],
  ['cases', L('$\\begin{cases} 1 & x>0 \\\\ 0 & \\text{else} \\end{cases}$'), '$cases(1 & x>0, 0 & "else")$'],
  ['operators', L('$\\sin x + \\log(y)$'), '$sin x + log(y)$'],
  ['symbol before paren', L('$\\alpha(x)$'), '$alpha (x)$'],
  ['arrows', L('$a \\to b \\Rightarrow c$'), '$a -> b => c$'],
  ['leq neq', L('$a \\leq b \\neq c$'), '$a <= b != c$'],
  ['hat vec', L('$\\hat{x} + \\vec{v}$'), '$hat(x) + arrow(v)$'],
  ['operatorname', L('$\\operatorname{rank}(A)$'), '$op("rank")(A)$'],
  ['mathrm d', L('$\\mathrm{d}x$'), '$upright(d)x$'],
  ['primes', L("$f''(x)$"), "$f''(x)$"],
  ['shorthand guard', L('$a<-b$'), '$a< -b$'],
  ['empty base sub', L('${}^{14}C$'), '$""^14 C$'],
  ['macro expansion', L('\\newcommand{\\R}{\\mathbb{R}}\n$\\R$'), '$RR$'],
  ['macro with args', L('\\newcommand{\\pd}[2]{\\frac{\\partial #1}{\\partial #2}}\n$\\pd{f}{x}$'), '$frac(partial f, partial x)$'],

  // ── LaTeX → Typst: 본문 ──
  ['section', L('\\section{Intro}'), /^#set heading\(numbering: "1.1"\)\n\n= Intro$/],
  ['section*', L('\\section*{Intro}'), '= Intro'],
  ['bold/italic', L('\\textbf{bold} and \\emph{it}'), '*bold* and _it_'],
  ['bold in word', L('a\\textbf{b}c'), 'a#strong[b]c'],
  ['escapes', L('50\\% \\& \\$5 \\#1 a\\_b'), '50% & \\$5 \\#1 a\\_b'],
  ['typst specials', L('a*b and @x <y>'), 'a\\*b and \\@x \\<y>'],
  ['quotes', L("``quoted''"), '"quoted"'],
  ['itemize', L('\\begin{itemize}\n\\item A\n\\item B\n\\end{itemize}'), '- A\n- B'],
  ['enumerate nested', L('\\begin{enumerate}\n\\item A\n\\begin{itemize}\\item x\\end{itemize}\n\\item B\n\\end{enumerate}'), '+ A\n  - x\n+ B'],
  ['description', L('\\begin{description}\\item[Term] Desc\\end{description}'), '/ Term: Desc'],
  ['footnote', L('Text\\footnote{Note}.'), 'Text#footnote[Note].'],
  ['url/href', L('\\url{https://a.b} \\href{https://c.d}{site}'), '#link("https://a.b") #link("https://c.d")[site]'],
  ['cite', L('see \\cite{knuth,lamport}'), 'see @knuth @lamport'],
  ['cite page', L('\\cite[p.~5]{knuth}'), '@knuth[p.~5]'],
  ['ref to section', L('\\section{A}\\label{sec:a}\nSee \\ref{sec:a}.'), /= A <sec:a>\nSee #ref\(<sec:a>, supplement: none\)\./],
  ['equation label', L('\\begin{equation}x=1\\label{eq:1}\\end{equation}'), /\$ x=1 \$ <eq:1>/],
  ['align*', L('\\begin{align*}a &= b \\\\ c &= d\\end{align*}'), '$\n  a &= b \\\n  c &= d\n$'],
  ['verbatim', L('\\begin{verbatim}\nx = {1}\n\\end{verbatim}'), '```\nx = {1}\n```'],
  ['lstlisting lang', L('\\begin{lstlisting}[language=Python]\nprint(1)\n\\end{lstlisting}'), '```python\nprint(1)\n```'],
  ['verb', L('\\verb|a_b|'), '`a_b`'],
  ['texttt', L('\\texttt{a\\_b}'), '`a_b`'],
  ['figure', L('\\begin{figure}\\centering\\includegraphics[width=0.5\\textwidth]{a.png}\\caption{Cap}\\label{fig:a}\\end{figure}'),
    '#figure(\n  image("a.png", width: 50%),\n  caption: [Cap],\n) <fig:a>'],
  ['tabular', L('\\begin{tabular}{|l|c|}\\hline a & b \\\\ \\hline\\end{tabular}'), '#table(\n  columns: 2,\n  align: (left, center),\n  [a], [b],\n)'],
  ['booktabs header', L('\\begin{tabular}{ll}\\toprule A & B \\\\ \\midrule 1 & 2 \\\\ \\bottomrule\\end{tabular}'),
    '#table(\n  columns: 2,\n  stroke: none,\n  table.hline(),\n  table.header([A], [B]),\n  table.hline(),\n  [1], [2],\n  table.hline(),\n)'],
  ['multicolumn', L('\\begin{tabular}{ccc}\\multicolumn{2}{c}{AB} & C \\\\ \\end{tabular}'), /table\.cell\(colspan: 2, align: center\)\[AB\], \[C\]/],
  ['center', L('\\begin{center}Hi\\end{center}'), '#align(center)[\n  Hi\n]'],
  ['line start escape', L('Text\n- not list\n1. no'), 'Text\n\\- not list\n1\\. no'],
  ['comment', L('a % note\nb'), 'a // note\nb'],
  ['accent', L("caf\\'e na\\\"ive"), 'café naïve'],
  ['code after expr', L('\\textbf{a}(b)'), /\*a\*\(b\)|#strong\[a\];\(b\)/],
  ['size switch', L('{\\large Big}'), '#text(size: 1.2em)[Big]'],
  ['full doc', latexToTypst('\\documentclass[12pt]{article}\\title{T}\\author{A}\\begin{document}\\maketitle Hi\\end{document}').output,
    /#set document\(title: \[T\], author: "A"\)[\s\S]*size: 12pt[\s\S]*#align\(center\)/],
  ['korean lang', latexToTypst('\\documentclass{article}\\usepackage{kotex}\\begin{document}안녕\\end{document}').output, /lang: "ko"/],

  // ── Typst → LaTeX: 수식 ──
  ['t: frac', T('$a/b$'), '$\\frac{a}{b}$'],
  ['t: frac paren', T('$(a+b)/(c+d)$'), '$\\frac{a+b}{c+d}$'],
  ['t: attach', T('$x_(i+1)^2$'), '$x_{i+1}^2$'],
  ['t: greek', T('$alpha + beta$'), '$\\alpha + \\beta$'],
  ['t: sum', T('$sum_(i=1)^n i$'), '$\\sum_{i=1}^n i$'],
  ['t: integral', T('$integral_0^infinity f(x) dif x$'), '$\\int_0^\\infty f(x) \\mathrm{d} x$'],
  ['t: shorthands', T('$a -> b <= c != d$'), '$a \\to b \\leq c \\neq d$'],
  ['t: RR', T('$x in RR^n$'), '$x \\in \\mathbb{R}^n$'],
  ['t: string', T('$x "if" y$'), '$x \\text{if} y$'],
  ['t: sqrt root', T('$sqrt(x) + root(3, y)$'), '$\\sqrt{x} + \\sqrt[3]{y}$'],
  ['t: mat', T('$mat(1, 2; 3, 4)$'), '$\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$'],
  ['t: mat delim', T('$mat(delim: "[", a, b)$'), '$\\begin{bmatrix} a & b \\end{bmatrix}$'],
  ['t: cases', T('$cases(1 & x > 0, 0 & "else")$'), '$\\begin{cases} 1 & x > 0 \\\\ 0 & \\text{else} \\end{cases}$'],
  ['t: abs', T('$abs(x)$'), '$\\left| x \\right|$'],
  ['t: dotted sym', T('$a arrow.r.long b$'), '$a \\longrightarrow b$'],
  ['t: bold', T('$bold(v)$'), '$\\mathbf{v}$'],
  ['t: hat', T('$hat(x)$'), '$\\hat{x}$'],
  ['t: op', T('$op("rank") A$'), '$\\operatorname{rank} A$'],
  ['t: unicode', T('$α ≤ β$'), '$\\alpha \\leq \\beta$'],
  ['t: unmatched paren', T('$[0, 1)$'), '$[0, 1)$'],
  ['t: primes', T("$f'(x)$"), "$f'(x)$"],
  ['t: sin call', T('$sin(x)$'), '$\\sin(x)$'],
  ['t: frac with attach', T('$x^2/2$'), '$\\frac{x^2}{2}$'],
  ['t: display', T('$ x = 1 $'), '\\[\n  x = 1\n\\]'],
  ['t: align', T('$ a &= b \\\n c &= d $'), /\\begin\{align\*\}\n {2}a &= b \\\\\n {2}c &= d\n\\end\{align\*\}/],
  ['t: numbered eq', T('#set math.equation(numbering: "(1)")\n$ x $ <eq:a>\nSee @eq:a.'), /\\begin\{equation\}\n  \\label\{eq:a\}\n  x\n\\end\{equation\}[\s\S]*See \\autoref\{eq:a\}\./],

  // ── Typst → LaTeX: 본문 ──
  ['t: heading', T('= Intro'), '\\section*{Intro}'],
  ['t: heading numbered', T('#set heading(numbering: "1.")\n= Intro <sec:i>\n== Sub'), '\\section{Intro}\\label{sec:i}\n\\subsection{Sub}'],
  ['t: strong emph', T('*bold* and _it_'), '\\textbf{bold} and \\emph{it}'],
  ['t: snake_case', T('snake_case word'), 'snake\\_case word'],
  ['t: escapes', T('50% & \\$ \\# a_b'), /50\\% \\& \\\$ \\# a/],
  ['t: list', T('- A\n- B\n  - C'), '\\begin{itemize}\n  \\item A\n  \\item B\n    \\begin{itemize}\n      \\item C\n    \\end{itemize}\n\\end{itemize}'],
  ['t: enum', T('+ A\n+ B'), '\\begin{enumerate}\n  \\item A\n  \\item B\n\\end{enumerate}'],
  ['t: terms', T('/ Term: Desc'), '\\begin{description}\n  \\item[Term] Desc\n\\end{description}'],
  ['t: raw inline', T('`a_b`'), '\\texttt{a\\_b}'],
  ['t: raw block', T('```python\nprint(1)\n```'), '\\begin{lstlisting}[language=Python]\nprint(1)\n\\end{lstlisting}'],
  ['t: link', T('#link("https://a.b")[site] #link("https://c.d")'), '\\href{https://a.b}{site} \\url{https://c.d}'],
  ['t: bare url', T('see https://typst.app.'), 'see \\url{https://typst.app}.'],
  ['t: footnote', T('Text#footnote[Note].'), 'Text\\footnote{Note}.'],
  ['t: cite vs ref', T('= A <sec:a>\nSee @sec:a and @knuth.'), '\\section*{A}\\label{sec:a}\nSee \\autoref{sec:a} and \\cite{knuth}.'],
  ['t: cite merge', T('@a @b'), '\\cite{a,b}'],
  ['t: figure', T('#figure(image("a.png", width: 50%), caption: [Cap]) <fig:a>'),
    '\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.5\\textwidth]{a.png}\n  \\caption{Cap}\n  \\label{fig:a}\n\\end{figure}'],
  ['t: table', T('#table(columns: 2, [a], [b], [c], [d])'), /\\begin\{tabular\}\{\|l\|l\|\}\n\\hline\n  a & b \\\\\n\\hline\n  c & d \\\\\n\\hline\n\\end\{tabular\}/],
  ['t: comment', T('a // note\nb'), 'a % note\nb'],
  ['t: quotes', T('"hi"'), "``hi''"],
  ['t: linebreak', T('a \\\nb'), 'a \\\\\nb'],
  ['t: set ignored', T('#set par(justify: true)\nHi'), 'Hi'],
  ['t: let commented', T('#let x = 1\nHi'), '% [Typst] #let x = 1\n\nHi'],
  ['ref glued to hangul', L('\\section{A}\\label{sec:a}\n\\ref{sec:a}절'), /#ref\(<sec:a>, supplement: none\)절/],
  ['cite glued to hangul', L('\\cite{knuth}와'), '#cite(label("knuth"))와'],
  ['nested list indent', L('\\begin{itemize}\n  \\item A\n  \\begin{enumerate}\n    \\item x\n    \\item y\n  \\end{enumerate}\n\\end{itemize}'), '- A\n  + x\n  + y'],
  ['thin space', L('$f(x)\\,dx$'), '$f(x) thin d x$'],
  ['t: paragraphs in content', T('#align(center)[\n  A\n\n  B\n]'), '\\begin{center}\nA\n\nB\n\\end{center}'],
  ['t: cases not align', T('$ x = cases(1 & a, 2 & b) $'), '\\[\n  x = \\begin{cases} 1 & a \\\\ 2 & b \\end{cases}\n\\]'],
  ['t: full doc', typstToLatex('#set document(title: [T])\n#set text(lang: "ko")\n안녕').output, /\\documentclass\{article\}\n\\usepackage\{kotex\}[\s\S]*\\title\{T\}[\s\S]*\\begin\{document\}\n\n안녕\n\n\\end\{document\}/],
];

// 양방향 왕복 테스트: 의미가 유지되는지(수식) 확인
export const roundTrips = [
  '$\\frac{a}{b} + \\sqrt{x}$',
  '$\\sum_{i=1}^{n} \\alpha_i$',
  '$\\int_0^1 f(x) \\, dx$',
  '$\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$',
];

cases.push(
  ['subfigures grid', L('\\begin{figure}\\begin{subfigure}{0.4\\textwidth}\\includegraphics{a.png}\\caption{A}\\end{subfigure}\\begin{subfigure}{0.4\\textwidth}\\includegraphics{b.png}\\caption{B}\\end{subfigure}\\caption{Both}\\end{figure}'),
    /^#figure\(\n  grid\(\n    columns: 2,\n    gutter: 1em,\n    \[#figure\(\n      image\("a\.png"\),\n      caption: \[A\],[\s\S]*caption: \[Both\],\n\)$/],
  ['t: set builder bar', T('$A := {x in NN | x > 0}$'), '$A := \\{x \\in \\mathbb{N} | x > 0\\}$'],
  ['t: colon', T('$f: A -> B$'), '$f: A \\to B$'],
);

cases.push(
  ['t: math.equation unnumbered', T('#set math.equation(numbering: "(1)")\n#math.equation(block: true, numbering: none, $ x = 1 $)'), '\\[\n  x = 1\n\\]'],
);

// 예제 문서 왕복 변환 시 경고가 없어야 함(#show 주석 제외)
import { LATEX_EXAMPLE } from '../src/examples.js';
{
  const typ = latexToTypst(LATEX_EXAMPLE).output;
  const back = typstToLatex(typ);
  cases.push(['example roundtrip warnings', back.warnings.filter((w) => !w.includes('#show')).join(' | '), '']);
}

cases.push(
  ['autoref keeps name', L('\\section{A}\\label{s}\\autoref{s}'), /@s$/],
  ['ref before paren', L('\\section{A}\\label{s}\\ref{s}(x)'), /#ref\(<s>, supplement: none\);\(x\)/],
  ['t: ref supplement none', T('#set math.equation(numbering: "(1)")\n= A <s>\n$ x $ <e>\n#ref(<s>, supplement: none) #ref(<e>, supplement: none)'), /\\ref\{s\} \\eqref\{e\}/],
);

// 점검에서 찾은 오류 재발 방지
cases.push(
  ['t: bad unicode escape', T('a \\u{zzz} b'), 'a u\\{zzz\\} b'],
  ['t: unicode escape ok', T('\\u{1F600}'), '😀'],
  ['t: table negative columns', T('#table(columns: -1, [a], [b])'), /\\begin\{tabular\}\{\|l\|\}/],
  ['t: huge lorem capped', String(T('#lorem(100000000)').split(' ').length), '10000'],
);
