# LaTeX ⇄ Typst 변환기

`.tex`(LaTeX) 파일을 넣으면 `.typ`(Typst)로, `.typ` 파일을 넣으면 `.tex`로 바꿔 주는 웹 페이지입니다.
설치나 서버가 필요 없는 정적 사이트라 **GitHub Pages**에 그대로 올려 쓸 수 있고, 변환은 모두 브라우저 안에서 이루어집니다(파일이 외부로 전송되지 않음).

## 사용법

1. 페이지에서 **파일 열기**를 누르거나 `.tex` / `.typ` 파일을 창에 끌어다 놓습니다.
   - 확장자를 보고 변환 방향을 자동으로 정합니다. 코드를 직접 붙여 넣으면 내용을 보고 추측합니다.
   - 위쪽 버튼으로 방향을 직접 고를 수도 있습니다.
2. 오른쪽에 결과가 바로 나타납니다. **다운로드**를 누르면 확장자가 바뀐 파일(`논문.tex` → `논문.typ`)로 저장됩니다.
3. 자동으로 옮기지 못한 부분은 아래 **확인이 필요한 부분** 목록에 표시됩니다.
4. **⇄ 되돌려 변환**은 결과를 입력으로 옮겨 반대 방향으로 다시 변환합니다.

### PDF 미리보기 (Typst)

- 아래 **PDF 미리보기**에서 **미리보기**를 누르면 Typst 문서를 브라우저 안에서 바로 컴파일해 보여 줍니다. **PDF 다운로드**로 PDF 파일을 받을 수 있습니다.
  - LaTeX → Typst일 때는 변환된 결과를, Typst → LaTeX일 때는 입력한 Typst 원본을 컴파일합니다.
  - **자동 갱신**을 켜 두면 코드를 고칠 때마다 다시 컴파일합니다.
- 컴파일러는 [typst.ts](https://github.com/Myriad-Dreamin/typst.ts) 0.7.0(Typst 0.14)을 씁니다. 처음 누를 때 jsDelivr CDN에서 약 10MB를 내려받고, 한글이 있으면 나눔명조 글꼴(약 6MB)도 함께 받습니다. 이후에는 브라우저 캐시를 씁니다.
- 문서가 쓰는 그림·참고문헌(`.bib`) 파일은 **그림·참고문헌 추가**로 올리거나, 본문 파일과 함께 끌어다 놓으면 됩니다. 올리지 않은 그림은 자리표시 그림으로, 없는 참고문헌은 인용 키로 만든 임시 항목으로 대신 보여 줍니다.
- 컴파일 오류는 줄 번호와 해당 줄을 함께 보여 줍니다.
- 컴파일러와 글꼴만 외부(CDN)에서 받고, 문서 내용은 브라우저 밖으로 나가지 않습니다. 단, 문서가 `#import "@preview/..."` 패키지를 쓰면 그 패키지를 Typst 패키지 저장소에서 내려받습니다.

### PDF 미리보기 (LaTeX)

- 미리보기 위쪽에서 **LaTeX**를 고르면 LaTeX 문서를 컴파일합니다. LaTeX → Typst일 때는 입력한 원본을, Typst → LaTeX일 때는 변환된 결과를 보여 줍니다.
- 엔진은 [TeXlyre BusyTeX](https://github.com/TeXlyre/texlyre-busytex)(TeX Live 2026의 WebAssembly 빌드)이고, pdfLaTeX·XeLaTeX·LuaLaTeX와 BibTeX를 지원합니다. **자동**으로 두면 한글이나 `fontspec`이 있는 문서는 XeLaTeX를, 나머지는 pdfLaTeX를 씁니다.
- 처음 한 번 엔진과 TeX Live 기본 데이터(약 160MB)를 내려받고, 이후에는 브라우저 저장소에 남은 사본을 씁니다.
- 기본 데이터에 없는 패키지·글꼴(예: `kotex`의 한글 글꼴)은 TeXlyre의 TeX Live 서버에서 파일 이름으로 받아 옵니다. 화면의 **외부 TeX Live 서버 사용**으로 끌 수 있습니다.
- 엔진 파일은 이 저장소가 아니라 **엔진 전용 저장소(`busytex-assets`)** 에서 불러옵니다. 아래 "LaTeX PDF 미리보기 준비"를 먼저 해 두어야 합니다.

## 지원 범위

| 항목 | LaTeX → Typst | Typst → LaTeX |
|---|---|---|
| 제목·저자·날짜, `\maketitle` | `#set document`, 제목 블록 | `\title`, `\author`, `\maketitle` |
| 장·절 (번호 유무, 레이블) | `= 제목 <label>` | `\section{...}\label{...}` |
| 굵게·기울임·밑줄·취소선·작은 대문자·위/아래 첨자 | `*…*`, `_…_`, `#underline` 등 | `\textbf`, `\emph` 등 |
| 목록 (itemize / enumerate / description, 중첩) | `-`, `+`, `/ 용어:` | 각 환경 |
| 각주·링크·URL | `#footnote`, `#link` | `\footnote`, `\href`, `\url` |
| 참조·인용 | `@label`, `@key[p. 5]` | `\autoref`, `\cite` (레이블 여부로 구분) |
| 그림·하위 그림·표 (`multicolumn`, `multirow`, booktabs) | `#figure`, `#image`, `#table`, `#grid` | `figure`, `table`, `tabular` |
| 코드 (`verbatim`, `lstlisting`, `minted`, `\verb`) | 원시 블록 ```` ``` ```` | `verbatim`, `lstlisting` |
| 수식: 분수, 근호, 첨자, 그리스 문자, 연산자, 화살표, 강세, 글꼴(`\mathbb` 등), `\left…\right`, 행렬, `cases`, `align`, 번호·레이블 | ✔ | ✔ |
| `\newcommand`, `\DeclareMathOperator`, `\def`, `\newenvironment` | 전개해서 변환 | — |
| 정리·증명 환경, `abstract`, `center`, `quote`, 색상 | ✔ | ✔ (`#align`, `#quote`, `#text(fill:)` 등) |

**자동 변환이 어려운 것**: TikZ 그림, 복잡한 사용자 패키지·매크로, Typst의 `#show`/`#let` 규칙과 스크립트. 이런 부분은 결과에 주석으로 남기고 경고를 띄웁니다. 변환 결과는 출발점으로 쓰고, 컴파일해 보면서 다듬는 것을 권장합니다.

## GitHub Pages에 올리기 (웹페이지만 사용)

1. <https://github.com/new> 에서 새 저장소를 **Public**으로 만듭니다(예: `latex-typst-converter`).
2. **uploading an existing file**을 누르고 `assets`, `src`, `tests` 폴더와 `index.html`, `notices.html`, `LICENSE`, `README.md`를 끌어다 놓은 뒤 **Commit changes**를 누릅니다.
   `busytex-assets` 폴더는 올리지 마세요(따로 만드는 엔진 저장소용).
3. **Add file → Create new file**에서 이름을 `.nojekyll`로 하고 내용 없이 커밋합니다(GitHub Pages가 파일을 가공하지 않게 함).
4. **Settings → Pages**에서 *Source*를 **Deploy from a branch**, 브랜치를 **main**, 폴더를 **/(root)** 로 저장합니다.
5. 1–2분 뒤 `https://<사용자이름>.github.io/latex-typst-converter/` 에서 사용할 수 있습니다.

빌드 과정이 없는 순수 HTML/CSS/JavaScript라 별도 설정이 필요 없습니다. 파일을 고칠 때도 웹에서 해당 파일의 연필 아이콘으로 편집하거나 같은 이름으로 다시 올리면 됩니다.

## LaTeX PDF 미리보기 준비 (엔진 전용 저장소)

LaTeX 엔진 파일(약 160MB)은 **별도 저장소 `busytex-assets`** 로 공개합니다. 큰 파일은 저장소에 넣지 않고, GitHub Actions가 배포할 때마다 TeXlyre 공식 릴리스를 내려받아 체크섬을 확인한 뒤 수정 없이 올립니다. 그래서 이 작업도 웹페이지만으로 할 수 있습니다.

필요한 파일(배포 설정, 라이선스, 고지문)은 작업 폴더의 `busytex-assets/`에 있고, 자세한 순서는 그 안의 `README.md`에 있습니다. 요약하면:

1. TeXlyre의 원본 소스 저장소 두 개를 포크합니다(AGPL-3.0 대응 소스 보존).
2. 같은 계정에 `busytex-assets` 저장소를 만들고 파일을 올린 뒤, 배포 작업(`.github/workflows/deploy.yml`)을 만듭니다.
3. **Settings → Pages**에서 *Source*를 **GitHub Actions**로 고르고, **Actions** 탭에서 배포를 실행합니다.

두 사이트가 같은 `<사용자이름>.github.io` 아래에 있으면 추가 설정은 필요 없습니다. 주소가 다르면 [`src/config.js`](src/config.js)의 `BUSYTEX_BASE`를 바꿉니다.

## 라이선스

- 이 저장소의 코드: [MIT](LICENSE)
- 실행 중에 내려받는 제3자 구성 요소(typst.ts·Typst: Apache-2.0, 글꼴: OFL·GUST 등, BusyTeX: AGPL-3.0, TeX Live: 패키지별 자유 라이선스)와 개인정보·상표 고지는 [notices.html](notices.html)에 있습니다.
- BusyTeX(AGPL-3.0)는 별도 저장소에서 수정 없이 배포하고, 변환기는 Web Worker 메시지로만 주고받는 별개의 프로그램으로 사용합니다. 대응 소스 위치는 `busytex-assets/NOTICE.md`에 있습니다.
- 이 도구는 Typst GmbH, LaTeX Project, TeXlyre와 관계없는 비공식 도구입니다.


## 내 컴퓨터에서 실행

ES 모듈을 쓰기 때문에 `index.html`을 파일로 바로 열면 동작하지 않습니다. 간단한 웹 서버로 여세요.

```bash
python3 -m http.server 8000
```

그다음 브라우저에서 `http://localhost:8000` 을 엽니다. 테스트는 `http://localhost:8000/tests/` 에서 실행됩니다. 테스트 페이지는 변환 결과를 실제 Typst 컴파일러로도 컴파일해 봅니다(인터넷 필요).

내 컴퓨터에서 LaTeX 미리보기를 쓰려면 `busytex-assets/setup.sh`를 한 번 실행해 두면 됩니다. 이 폴더가 `http://localhost:8000/busytex-assets/busytex/` 로 제공되어 따로 설정할 필요가 없습니다. 다른 위치의 엔진을 시험하려면 내 컴퓨터에서만 `?busytex=<주소>`를 붙여 바꿀 수 있습니다.

## 파일 구성

```
index.html          화면
assets/style.css    스타일 (라이트/다크 모드)
src/app.js          화면 동작 (파일 열기, 끌어다 놓기, 다운로드, 미리보기 화면)
src/preview.js      Typst 컴파일·PDF 생성 (typst.ts, WebAssembly)
src/latex-compile.js  LaTeX 컴파일 (BusyTeX 워커와 메시지로 통신)
src/busytex-relay-worker.js  엔진이 다른 도메인에 있을 때만 쓰는 중계 워커
src/config.js       엔진 위치 등 외부 자원 설정
notices.html        오픈소스·개인정보·상표 고지
busytex-assets/     엔진 전용 저장소로 따로 올릴 폴더 (이 저장소에는 올리지 않음)
src/latex2typst.js  LaTeX → Typst 변환기
src/typst2latex.js  Typst → LaTeX 변환기
src/symbols.js      수식 기호 대응표
src/examples.js     예제 문서
tests/              브라우저에서 실행하는 테스트
```
