// LaTeX 컴파일 (BusyTeX: TeX Live 2026의 WebAssembly 빌드)
// BusyTeX 원본 워커와 메시지로만 주고받는다(BusyTeX 코드를 이 앱에 섞지 않는다).
import { busytexBase, TEXLIVE_REMOTE_ENDPOINT } from './config.js';

const HANGUL = /[ㄱ-ㆎ가-힣]/;
const DATA_PACKAGES = ['texlive-basic.js'];
const DRIVERS = { pdflatex: 'pdftex_bibtex8', xelatex: 'xetex_bibtex8_dvipdfmx', lualatex: 'luahbtex_bibtex8' };

let worker = null;
let ready = null;
let queue = Promise.resolve();
let onProgress = () => {};
const COMPILE_TIMEOUT_MS = 3 * 60 * 1000;

function resetEngine() {
  worker?.terminate();
  worker = null;
  ready = null;
}

export function setLatexProgressHandler(fn) { onProgress = fn || (() => {}); }
export function isLatexEngineLoaded() { return ready !== null; }

// 문서 내용으로 엔진 고르기
export function pickEngine(tex) {
  if (/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\b(?:fontspec|xeCJK|unicode-math|polyglossia)\b/.test(tex)) return 'xelatex';
  if (/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\b(?:luacode|luatexja|luaotfload)\b/.test(tex)) return 'lualatex';
  // 한글은 XeLaTeX가 훨씬 빠르다(kotex가 OpenType 글꼴을 씀)
  if (HANGUL.test(tex)) return 'xelatex';
  return 'pdflatex';
}

async function checkAssets(base) {
  let res;
  try {
    res = await fetch(base + 'busytex_worker.js', { method: 'HEAD', cache: 'no-cache' });
  } catch {
    throw new LatexSetupError('LaTeX 엔진 파일에 연결하지 못했습니다. 인터넷 연결을 확인하세요.');
  }
  if (!res.ok) {
    throw new LatexSetupError(`LaTeX 엔진 파일을 찾지 못했습니다(${base}). 엔진 전용 저장소(busytex-assets)가 아직 공개되지 않았거나 주소가 다릅니다. README의 "LaTeX PDF 미리보기 준비"를 참고하세요.`);
  }
}

function init() {
  if (ready) return ready;
  const base = busytexBase();
  ready = (async () => {
    await checkAssets(base);
    const sameOrigin = new URL(base).origin === location.origin;
    if (sameOrigin) worker = new Worker(base + 'busytex_worker.js');
    else {
      const url = new URL('./busytex-relay-worker.js', import.meta.url);
      url.searchParams.set('base', base);
      worker = new Worker(url);
    }
    const pkgs = DATA_PACKAGES.map((p) => base + p);
    await new Promise((resolve, reject) => {
      worker.onerror = (e) => { e.preventDefault?.(); reject(new LatexSetupError('LaTeX 엔진을 시작하지 못했습니다.')); };
      worker.onmessage = ({ data }) => {
        if (data.print) progress(data.print);
        else if (data.initialized) resolve();
        else if (data.exception) reject(new LatexSetupError('LaTeX 엔진 초기화 오류: ' + data.exception.split('\n')[0]));
      };
      worker.postMessage({
        busytex_js: base + 'busytex.js',
        busytex_wasm: base + 'busytex.wasm',
        biber_js: base + 'biber.js',
        biber_wasm: base + 'biber.wasm',
        biber_data: base + 'biber.data',
        preload_data_packages_js: pkgs,
        data_packages_js: pkgs,
        texmf_local: [],
        preload: true,
      });
    });
    return { base, pkgs };
  })();
  ready.catch(() => resetEngine());
  return ready;
}

function progress(msg) {
  const m = /Downloading data\.\.\. \((\d+)\//.exec(msg);
  if (m) onProgress({ kind: 'download', bytes: +m[1] });
  else if (/All downloads complete/.test(msg)) onProgress({ kind: 'downloaded' });
}

export class LatexSetupError extends Error {}
export class LatexCompileError extends Error {
  constructor(items, log) { super(items.map((x) => x.message).join('\n')); this.items = items; this.log = log; }
}

// ── 미리보기용 보조: 빠진 그림·참고문헌 대신 넣기 ──

function placeholderPng(name) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 360;
  const g = c.getContext('2d');
  g.fillStyle = '#f1f3f5'; g.fillRect(0, 0, 640, 360);
  g.strokeStyle = '#dee2e6'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(640, 360); g.moveTo(640, 0); g.lineTo(0, 360); g.stroke();
  g.strokeStyle = '#adb5bd'; g.setLineDash([10, 8]); g.strokeRect(2, 2, 636, 356);
  g.setLineDash([]); g.fillStyle = '#fff'; g.fillRect(120, 150, 400, 60); g.strokeStyle = '#ced4da'; g.strokeRect(120, 150, 400, 60);
  g.fillStyle = '#495057'; g.font = '22px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name.length > 30 ? name.slice(0, 29) + '…' : name, 320, 180);
  const b64 = c.toDataURL('image/png').split(',')[1];
  return Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
}

const baseName = (p) => p.split('/').pop();
function findAsset(assets, path) {
  const p = path.replace(/^\.?\//, '');
  if (assets.has(p)) return assets.get(p);
  const candidates = /\.\w{2,4}$/.test(p) ? [p] : ['.png', '.pdf', '.jpg', '.jpeg'].map((e) => p + e);
  for (const [name, bytes] of assets) if (candidates.some((c) => baseName(name) === baseName(c))) return { name, bytes };
  return null;
}

function prepare(tex, assets) {
  const files = [];
  const notes = [];
  const added = new Set();
  const add = (path, contents) => { if (!added.has(path)) { added.add(path); files.push({ path, contents }); } };

  // 그림
  const missing = [];
  let n = 0;
  tex = tex.replace(/(\\includegraphics\s*\*?\s*(?:\[[^\]]*\])?\s*\{)([^}]+)\}/g, (all, head, path) => {
    const p = path.trim();
    const hit = findAsset(assets, p);
    if (hit) {
      const bytes = hit.bytes ?? hit;
      const name = hit.name ? (/\.\w{2,4}$/.test(p) ? p : p + hit.name.slice(hit.name.lastIndexOf('.'))) : p;
      add(name.replace(/^\.?\//, ''), bytes);
      return all;
    }
    missing.push(p);
    const ph = `zz-preview-missing-${n++}.png`;
    add(ph, placeholderPng(baseName(p)));
    return `${head}${ph}}`;
  });
  if (missing.length) notes.push(`그림 파일이 없어 자리표시로 보여 줍니다: ${[...new Set(missing)].join(', ')}`);

  // 참고문헌(BibTeX/BibLaTeX)
  const bibs = [];
  for (const m of tex.matchAll(/\\bibliography\s*\{([^}]*)\}/g)) for (const b of m[1].split(',')) bibs.push(b.trim().replace(/\.bib$/, '') + '.bib');
  for (const m of tex.matchAll(/\\addbibresource\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) bibs.push(m[1].trim());
  const missingBibs = [];
  for (const b of bibs) {
    const hit = findAsset(assets, b);
    if (hit) add(b, hit.bytes ?? hit);
    else missingBibs.push(b);
  }
  if (missingBibs.length) {
    const keys = new Set();
    for (const m of tex.matchAll(/\\(?:[A-Za-z]*cite[a-z]*|nocite)\*?\s*(?:\[[^\]]*\]\s*){0,2}\{([^}]*)\}/g)) for (const k of m[1].split(',')) if (k.trim() && k.trim() !== '*') keys.add(k.trim());
    const stub = [...keys].map((k) => `@misc{${k},\n  title = {${k}},\n  note = {Preview placeholder}\n}`).join('\n\n') || '@misc{placeholder, title = {(empty)}}';
    for (const b of missingBibs) add(b, stub);
    notes.push(`참고문헌 파일이 없어 임시 항목으로 보여 줍니다: ${missingBibs.join(', ')}`);
  }

  // \input / \include 로 불러오는 .tex 파일, 기타 올린 파일(.sty, .cls 등)은 그대로 넣어 준다
  for (const [name, bytes] of assets) {
    if (/\.(tex|sty|cls|bst|bbx|cbx|def|cfg|clo)$/i.test(name)) add(name, bytes);
  }
  return { tex, files, notes };
}

// 로그에서 오류 뽑기
function extractErrors(log) {
  const lines = (log || '').split('\n');
  const items = [];
  const seen = new Set();
  for (let i = 0; i < lines.length; i++) {
    if (!/^! /.test(lines[i])) continue;
    const msg = lines[i].slice(2).trim();
    const block = lines.slice(i, i + 15).join('\n');
    const lm = /^l\.(\d+) ?(.*)$/m.exec(block);
    const key = msg + (lm ? lm[1] : '');
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ message: translate(msg), line: lm ? +lm[1] : undefined, code: lm ? lm[2] : undefined, hints: [] });
  }
  const missingFile = /! LaTeX Error: File `([^']+)' not found/.exec(log || '');
  if (missingFile && !items.some((x) => x.message.includes(missingFile[1]))) items.push({ message: `파일을 찾을 수 없습니다: ${missingFile[1]}`, hints: [] });
  return items;
}

function translate(msg) {
  let m;
  if ((m = /^LaTeX Error: File `([^']+)' not found/.exec(msg))) {
    return /\.(sty|cls)$/.test(m[1])
      ? `${msg} — 패키지를 찾지 못했습니다. "외부 TeX Live 서버 사용"을 켜 두었는지 확인하세요.`
      : `${msg} — 필요한 파일이 없습니다. "그림·참고문헌 추가"로 올려 주세요.`;
  }
  if (/^Undefined control sequence/.test(msg)) return `${msg} — 정의되지 않은 명령입니다.`;
  return msg;
}

/**
 * @param {string} tex
 * @param {Map<string, Uint8Array>} assets
 * @param {{engine?: 'auto'|'pdflatex'|'xelatex'|'lualatex', remote?: boolean}} opts
 */
export function compileLatex(tex, assets, opts = {}) {
  const run = async () => {
    const { pkgs } = await init();
    const engine = !opts.engine || opts.engine === 'auto' ? pickEngine(tex) : opts.engine;
    const { tex: src, files, notes } = prepare(tex, assets);
    const res = await new Promise((resolve, reject) => {
      // 엔진이 응답하지 않으면 3분 뒤 멈추고 엔진을 다시 시작한다
      const timer = setTimeout(() => {
        resetEngine();
        reject(new LatexCompileError([{ message: 'LaTeX 컴파일이 3분 안에 끝나지 않아 중단했습니다. 다시 누르면 엔진을 새로 시작합니다.', hints: [] }], ''));
      }, COMPILE_TIMEOUT_MS);
      worker.onerror = (e) => {
        e.preventDefault?.();
        clearTimeout(timer);
        resetEngine();
        reject(new LatexCompileError([{ message: 'LaTeX 엔진이 비정상적으로 멈췄습니다. 다시 누르면 엔진을 새로 시작합니다.', hints: [] }], ''));
      };
      worker.onmessage = ({ data }) => {
        if (data.print) progress(data.print);
        else if (data.pdf !== undefined) { clearTimeout(timer); resolve(data); }
        else if (data.exception) {
          clearTimeout(timer);
          // 내부 예외 뒤에는 엔진 상태를 믿을 수 없으므로 새로 시작
          resetEngine();
          reject(new LatexCompileError([{ message: 'LaTeX 엔진 오류: ' + data.exception.split('\n')[0], hints: [] }], data.exception));
        }
      };
      worker.postMessage({
        files: [{ path: 'main.tex', contents: src }, ...files],
        main_tex_path: 'main.tex',
        bibtex: null,
        biber: null,
        makeindex: null,
        rerun: true,
        verbose: 'silent',
        driver: DRIVERS[engine],
        data_packages_js: pkgs,
        remote_endpoint: opts.remote === false ? '' : TEXLIVE_REMOTE_ENDPOINT,
        shell_escape: false,
      });
    });
    if (res.exit_code !== 0 || !res.pdf || !res.pdf.length) {
      const items = extractErrors(res.log);
      if (!items.length) items.push({ message: `컴파일하지 못했습니다(종료 코드 ${res.exit_code}).`, hints: [] });
      throw new LatexCompileError(items, res.log);
    }
    return { pdf: res.pdf, engine, notes, log: res.log };
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
