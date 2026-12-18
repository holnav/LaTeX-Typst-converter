export const LATEX_EXAMPLE = String.raw`\documentclass[11pt,a4paper]{article}
\usepackage{kotex}
\usepackage{amsmath,amssymb}
\usepackage{graphicx}
\usepackage{hyperref}

\newcommand{\R}{\mathbb{R}}
\DeclareMathOperator{\Var}{Var}

\title{LaTeX에서 Typst로}
\author{홍길동 \and Jane Doe}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
이 문서는 \textbf{변환기}의 예제입니다. \emph{강조}, 수식, 표, 그림을 포함합니다.
\end{abstract}

\section{소개}\label{sec:intro}
Typst는 \LaTeX{}보다 문법이 간결합니다.\footnote{자세한 내용은 \url{https://typst.app/docs}를 참고하세요.}
자세한 내용은 \cite{knuth1984}와 \ref{sec:math}절을 보세요.

\subsection{목록}
\begin{itemize}
  \item 첫 번째 항목
  \item 두 번째 항목
  \begin{enumerate}
    \item 중첩된 번호 목록
    \item \texttt{코드} 글꼴
  \end{enumerate}
\end{itemize}

\section{수식}\label{sec:math}
인라인 수식 $E = mc^2$와 $\alpha + \beta \leq \gamma$, 그리고 $x \in \R^n$.

\begin{equation}
  \int_0^\infty e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
  \label{eq:gauss}
\end{equation}

식~\eqref{eq:gauss}는 가우스 적분입니다.

\begin{align*}
  f(x) &= \sum_{k=0}^{n} \binom{n}{k} x^k \\
  \Var(X) &= \mathbb{E}\left[(X - \mu)^2\right]
\end{align*}

\[
  A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}, \quad
  |x| = \begin{cases} x & \text{if } x \geq 0 \\ -x & \text{otherwise} \end{cases}
\]

\section{표와 그림}
\begin{table}[h]
  \centering
  \caption{결과 요약}
  \label{tab:results}
  \begin{tabular}{lcr}
    \hline
    방법 & 정확도 & 시간 \\
    \hline
    A & 0.91 & 12s \\
    B & 0.95 & 30s \\
    \hline
  \end{tabular}
\end{table}

\begin{figure}[htbp]
  \centering
  \includegraphics[width=0.6\textwidth]{figure.png}
  \caption{예시 그림}
  \label{fig:example}
\end{figure}

\begin{verbatim}
def hello():
    print("Hello, Typst!")
\end{verbatim}

\bibliographystyle{plain}
\bibliography{refs}
\end{document}
`;

export const TYPST_EXAMPLE = String.raw`#set document(title: [Typst에서 LaTeX로], author: "홍길동")
#set page(paper: "a4", margin: 2.5cm)
#set text(size: 11pt, lang: "ko")
#set heading(numbering: "1.1")
#set math.equation(numbering: "(1)")

#align(center)[
  #text(size: 1.7em)[*Typst에서 LaTeX로*]

  홍길동
]

= 소개 <sec:intro>
Typst는 *간결한* 마크업과 _강력한_ 스크립트를 제공합니다.#footnote[https://typst.app 참고.]
@sec:math 에서 수식을 다루고, 인용은 @knuth1984 처럼 씁니다.

== 목록
- 첫 번째 항목
- 두 번째 항목
  + 중첩된 번호 목록
  + ${"`"}인라인 코드${"`"}

/ 용어: 설명 목록의 정의

= 수식 <sec:math>
인라인 수식 $E = m c^2$ 와 $alpha + beta <= gamma$, 그리고 $x in RR^n$.

$ integral_0^infinity e^(-x^2) dif x = sqrt(pi) / 2 $ <eq:gauss>

@eq:gauss 는 가우스 적분입니다.

$
  f(x) &= sum_(k=0)^n binom(n, k) x^k \
  "Var"(X) &= EE[(X - mu)^2]
$

$ A = mat(1, 2; 3, 4), quad abs(x) = cases(x & "if" x >= 0, -x & "otherwise") $

= 표와 그림
#figure(
  table(
    columns: 3,
    align: (left, center, right),
    table.header([방법], [정확도], [시간]),
    [A], [0.91], [12s],
    [B], [0.95], [30s],
  ),
  caption: [결과 요약],
) <tab:results>

#figure(
  image("figure.png", width: 60%),
  caption: [예시 그림],
) <fig:example>

${"```"}python
def hello():
    print("Hello, LaTeX!")
${"```"}

#bibliography("refs.bib")
`;
