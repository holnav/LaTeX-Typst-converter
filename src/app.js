import { latexToTypst } from './latex2typst.js';
import { typstToLatex } from './typst2latex.js';
import { LATEX_EXAMPLE, TYPST_EXAMPLE } from './examples.js';
import { compileTypst, isCompilerLoaded } from './preview.js';
import { compileLatex, isLatexEngineLoaded, setLatexProgressHandler, LatexSetupError } from './latex-compile.js';

const $ = (id) => document.getElementById(id);
const input = $('input');
const output = $('output');
const full = $('full');
const state = { fileName: null, fileFormat: null, lastDir: null };

// 내용으로 형식 추측
export function detectFormat(text) {
  let latex = 0, typst = 0;
  if (/\\documentclass|\\begin\s*\{document\}/.test(text)) latex += 10;
  latex += (text.match(/\\(begin|end|section|subsection|textbf|emph|frac|usepackage|item|label|ref|cite)\b/g) || []).length;
  if (/^\s*#(set|show|let|import)\b/m.test(text)) typst += 10;
  typst += (text.match(/^=+ \S/gm) || []).length * 2;
  typst += (text.match(/#(figure|image|table|link|footnote|align|text|strong|emph)\(/g) || []).length * 2;
  typst += (text.match(/\$[^$\n]*\b(frac|sqrt|sum|integral|alpha|beta|mat|cases)\(/g) || []).length;
  if (!latex && !typst) return null;
  return latex >= typst ? 'latex' : 'typst';
}

function direction() {
  const v = document.querySelector('input[name="dir"]:checked').value;
  if (v !== 'auto') return v;
  const fmt = state.fileFormat || detectFormat(input.value);
  if (fmt === 'typst') return 't2l';
  if (fmt === 'latex') return 'l2t';
  return null;
}

function convert() {
  const src = input.value;
  const dir = direction();
  $('in-badge').textContent = dir === 'l2t' ? 'LaTeX' : dir === 't2l' ? 'Typst' : '—';
  $('out-badge').textContent = dir === 'l2t' ? 'Typst' : dir === 't2l' ? 'LaTeX' : '—';
  state.lastDir = dir;
  if (!src.trim()) { output.value = ''; showWarnings([]); updateButtons(); return; }
  if (!dir) {
    output.value = '';
    showWarnings(['입력 형식을 알 수 없습니다. 위에서 변환 방향을 직접 골라 주세요.']);
    updateButtons();
    return;
  }
  try {
    const fn = dir === 'l2t' ? latexToTypst : typstToLatex;
    const res = fn(src, { fullDocument: full.checked });
    output.value = res.output;
    showWarnings(res.warnings);
  } catch (err) {
    console.error(err);
    output.value = '';
    showWarnings([`변환 중 오류가 발생했습니다: ${err.message}`]);
  }
  updateButtons();
  previewChanged();
}

function showWarnings(list) {
  const ul = $('warnings');
  ul.replaceChildren(...list.map((w) => { const li = document.createElement('li'); li.textContent = w; return li; }));
  $('notes').hidden = list.length === 0;
  $('note-count').textContent = list.length ? `(${list.length})` : '';
}

function updateButtons() {
  const has = output.value.length > 0;
  $('copy').disabled = !has;
  $('download').disabled = !has;
  $('swap').disabled = !has;
}

let timer = null;
function scheduleConvert() {
  clearTimeout(timer);
  timer = setTimeout(convert, 200);
}

function setInput(text, name = null) {
  input.value = text;
  state.fileName = name;
  state.fileFormat = null;
  if (name) {
    if (/\.(tex|ltx|latex)$/i.test(name)) state.fileFormat = 'latex';
    else if (/\.typ$/i.test(name)) state.fileFormat = 'typst';
  }
  $('in-name').textContent = name || '';
  convert();
}

const MAIN_EXT = /\.(tex|ltx|latex|typ)$/i;

// 여러 파일: 첫 번째 .tex/.typ는 본문, 나머지는 미리보기용 추가 파일
async function loadFiles(files) {
  const list = [...files];
  const main = list.find((f) => MAIN_EXT.test(f.name));
  const others = list.filter((f) => f !== main);
  if (others.length) await addAssets(others);
  if (main) await loadFile(main);
}

async function loadFile(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { toast('파일이 너무 큽니다 (5MB 이하).'); return; }
  const { text, encoding } = decodeText(new Uint8Array(await file.arrayBuffer()));
  // 파일을 열면 방향은 확장자에 맞춰 자동으로
  document.querySelector('input[name="dir"][value="auto"]').checked = true;
  setInput(text, file.name);
  toast(encoding === 'utf-8' ? `${file.name}을(를) 불러왔습니다.` : `${file.name}을(를) ${encoding.toUpperCase()}로 읽었습니다. 저장할 때는 UTF-8로 저장됩니다.`);
}

// UTF-8로 읽고, 깨지면 옛 한글 인코딩(EUC-KR/CP949)으로 다시 읽는다
function decodeText(bytes) {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, ''), encoding: 'utf-8' };
  } catch {
    try {
      return { text: new TextDecoder('euc-kr', { fatal: true }).decode(bytes), encoding: 'euc-kr' };
    } catch {
      return { text: new TextDecoder('utf-8').decode(bytes), encoding: 'utf-8' };
    }
  }
}

function outputName() {
  const ext = state.lastDir === 'l2t' ? '.typ' : '.tex';
  if (state.fileName) return state.fileName.replace(/\.[^.]+$/, '') + ext;
  return 'converted' + ext;
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 1800);
}

// ── 이벤트 ──
input.addEventListener('input', scheduleConvert);
full.addEventListener('change', convert);
document.querySelectorAll('input[name="dir"]').forEach((r) => r.addEventListener('change', () => {
  if (r.value !== 'auto') state.fileFormat = null;
  else if (state.fileName) setInput(input.value, state.fileName);
  convert();
}));
$('file').addEventListener('change', (e) => { loadFiles(e.target.files); e.target.value = ''; });
$('ex-latex').addEventListener('click', () => { document.querySelector('input[name="dir"][value="auto"]').checked = true; setInput(LATEX_EXAMPLE, 'example.tex'); });
$('ex-typst').addEventListener('click', () => { document.querySelector('input[name="dir"][value="auto"]').checked = true; setInput(TYPST_EXAMPLE, 'example.typ'); });
$('clear').addEventListener('click', () => { setInput('', null); input.focus(); });

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    toast('결과를 복사했습니다.');
  } catch {
    output.select();
    document.execCommand('copy');
    toast('결과를 복사했습니다.');
  }
});

$('download').addEventListener('click', () => {
  const name = outputName();
  const blob = new Blob([output.value], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`${name}으로 저장했습니다.`);
});

$('swap').addEventListener('click', () => {
  const newName = state.fileName ? outputName() : (state.lastDir === 'l2t' ? 'converted.typ' : 'converted.tex');
  document.querySelector('input[name="dir"][value="auto"]').checked = true;
  setInput(output.value, newName);
});

// 끌어다 놓기
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
  e.preventDefault();
  dragDepth++;
  $('drop').hidden = false;
});
window.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('drop').hidden = true; });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('drop').hidden = true;
  const fs = e.dataTransfer?.files;
  if (fs && fs.length) loadFiles(fs);
});

// Tab 키로 들여쓰기
input.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || e.shiftKey || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  const { selectionStart: s, selectionEnd: t } = input;
  input.setRangeText('  ', s, t, 'end');
  scheduleConvert();
});

updateButtons();

// ───────────── PDF 미리보기 (Typst / LaTeX) ─────────────
const assets = new Map(); // 파일 이름 → Uint8Array
const pv = {
  target: 'typst',
  enabled: { typst: false, latex: false },
  running: false, queued: false, version: 0, timer: null,
  lastPdf: null, lastPdfVersion: -1, frameUrl: null,
};

function previewSource(target = pv.target) {
  const d = state.lastDir;
  if (target === 'typst') {
    if (d === 'l2t') return { src: output.value, label: '변환된 Typst' };
    if (d === 't2l') return { src: input.value, label: 'Typst 원본' };
  } else {
    if (d === 'l2t') return { src: input.value, label: 'LaTeX 원본' };
    if (d === 't2l') return { src: output.value, label: '변환된 LaTeX' };
  }
  return { src: '', label: '—' };
}

function pvStatus(text, busy = false) {
  const el = $('pv-status');
  el.textContent = text;
  el.classList.toggle('busy', busy);
}

function pvMessages(kind, items) {
  const box = $('pv-msg');
  if (!items.length) { box.hidden = true; box.replaceChildren(); return; }
  box.hidden = false;
  box.className = 'pv-msg' + (kind === 'error' || kind === 'setup' ? ' error' : '');
  const ul = document.createElement('ul');
  // 같은 줄·같은 메시지는 한 번만, 연쇄 오류가 많으면 앞의 5개만
  const seen = new Set();
  const uniq = items.filter((it) => { const k = typeof it === 'string' ? it : `${it.line}|${it.message}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const LIMIT = 5;
  const shown = kind === 'error' ? uniq.slice(0, LIMIT) : uniq;
  if (kind === 'error' && uniq.length > LIMIT) shown.push(`그 밖에 ${uniq.length - LIMIT}개의 오류가 더 있습니다. 대개 맨 위 오류를 고치면 함께 사라집니다.`);
  for (const it of shown) {
    const li = document.createElement('li');
    li.textContent = typeof it === 'string' ? it : (it.line ? `${it.line}번째 줄: ` : it.path ? `${it.path}: ` : '') + it.message;
    if (it.code) {
      const code = document.createElement('code');
      code.className = 'src-line';
      code.textContent = it.code.trim() || '(빈 줄)';
      li.appendChild(document.createElement('br'));
      li.appendChild(code);
    }
    if (it.hints && it.hints.length) {
      const h = document.createElement('div');
      h.className = 'hint';
      h.textContent = '힌트: ' + it.hints.join(' / ');
      li.appendChild(h);
    }
    ul.appendChild(li);
  }
  const head = document.createElement('b');
  head.textContent = kind === 'error' ? `컴파일 오류 (줄 번호는 ${previewSource().label} 기준)` : kind === 'setup' ? 'LaTeX 미리보기 준비가 필요합니다' : '알림';
  box.replaceChildren(head, ul);
}

function showTargetView() {
  const latex = pv.target === 'latex';
  document.querySelector('.latex-only').hidden = !latex;
  const hasTyp = !!$('pv-pages').innerHTML;
  $('pv-empty-typst').hidden = latex || hasTyp;
  $('pv-empty-latex').hidden = !latex || !!pv.frameUrl;
  $('pv-pages').hidden = latex || !hasTyp;
  $('pv-frame').hidden = !latex || !pv.frameUrl;
}

function previewChanged() {
  const { src, label } = previewSource();
  $('pv-which').textContent = label;
  $('pv-run').disabled = !src.trim();
  $('pv-pdf').disabled = !src.trim() || !pv.enabled[pv.target];
  pv.version++;
  if (!pv.enabled[pv.target]) return;
  $('pv-pages').classList.add('stale');
  if ($('pv-auto').checked) {
    clearTimeout(pv.timer);
    pv.timer = setTimeout(runPreview, pv.target === 'latex' ? 1500 : 700);
  } else pvStatus('코드가 바뀌었습니다. 미리보기를 눌러 갱신하세요.');
}

// 컴파일된 SVG를 화면에 넣기 전에 위험한 요소를 걸러 낸다.
// 문서에 javascript: 링크 등을 넣어 이 사이트에서 스크립트를 실행하지 못하게 하기 위함.
const SAFE_LINK = /^(https?:|mailto:|#)/i;
const XLINK = 'http://www.w3.org/1999/xlink';
function safeSvg(svgText) {
  // DOMParser로 만든 문서는 화면에 붙기 전까지 스크립트·이벤트가 실행되지 않는다
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${svgText}</body>`, 'text/html');
  const root = doc.body.querySelector('svg');
  if (!root) throw new Error('미리보기 결과를 읽지 못했습니다.');
  for (const el of [...root.querySelectorAll('script, foreignObject, iframe, object, embed')]) el.remove();
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) { el.removeAttribute(attr.name); continue; }
      if (name === 'href' || name === 'xlink:href') {
        const v = attr.value.trim();
        const isLink = el.nodeName.toLowerCase() === 'a';
        // 링크는 http/https/mailto/문서 내부만, 그 밖의 요소(이미지 등)는 data:image와 문서 내부 참조만 허용
        // <image> 안의 SVG는 브라우저가 스크립트 없이 그림으로만 그린다
        const ok = isLink ? SAFE_LINK.test(v) : /^(#|data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,])/i.test(v);
        if (!ok) el.removeAttributeNS(attr.namespaceURI, attr.localName);
        else if (isLink && /^https?:/i.test(v)) el.setAttribute('rel', 'noopener noreferrer');
      }
    }
  }
  return document.importNode(root, true);
}

function setFramePdf(pdf) {
  if (pv.frameUrl) URL.revokeObjectURL(pv.frameUrl);
  pv.frameUrl = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  $('pv-frame').src = pv.frameUrl + '#view=FitH';
}

function latexProgress(p) {
  if (pv.target !== 'latex') return;
  if (p.kind === 'download') pvStatus(`TeX Live 엔진 내려받는 중… ${(p.bytes / 1e6).toFixed(0)}MB (처음 한 번만)`, true);
  else if (p.kind === 'downloaded') pvStatus('엔진 준비 중…', true);
}
setLatexProgressHandler(latexProgress);

async function runPreview() {
  if (pv.running) { pv.queued = true; return; }
  const target = pv.target;
  const { src } = previewSource(target);
  if (!src.trim()) return;
  pv.enabled[target] = true;
  pv.running = true;
  const version = pv.version;
  const t0 = performance.now();
  $('pv-pdf').disabled = false;
  try {
    if (target === 'typst') {
      pvStatus(isCompilerLoaded() ? '컴파일 중…' : 'Typst 컴파일러를 내려받는 중… (처음 한 번만)', true);
      const { data, notes } = await compileTypst(src, assets, 'svg');
      const pages = $('pv-pages');
      pages.replaceChildren(safeSvg(data));
      pages.classList.remove('stale');
      pvMessages('note', notes);
    } else {
      pvStatus(isLatexEngineLoaded() ? '컴파일 중…' : 'TeX Live 엔진을 준비하는 중… (처음 한 번만)', true);
      const res = await compileLatex(src, assets, { engine: $('pv-engine').value, remote: $('pv-remote').checked });
      setFramePdf(res.pdf);
      pv.lastPdf = res.pdf;
      pv.lastPdfVersion = version;
      pvMessages('note', res.notes);
      pvStatus(`완료 · ${{ pdflatex: 'pdfLaTeX', xelatex: 'XeLaTeX', lualatex: 'LuaLaTeX' }[res.engine]} · ${((performance.now() - t0) / 1000).toFixed(1)}초`);
    }
    if (target === 'typst') pvStatus(`완료 · ${Math.round(performance.now() - t0)}ms`);
    if (target === pv.target) showTargetView();
  } catch (err) {
    if (!err.items) console.error(err); // 문서 컴파일 오류는 화면에만 표시
    if (target === pv.target) {
      pvMessages(err instanceof LatexSetupError ? 'setup' : 'error', err.items || [{ message: String(err.message || err), hints: [] }]);
      if (err instanceof LatexSetupError) { pv.enabled.latex = false; pvStatus('LaTeX 엔진을 쓸 수 없습니다.'); }
      else if (target === 'typst' && !err.items) pvStatus('컴파일러를 불러오지 못했습니다. 인터넷 연결을 확인하세요.');
      else pvStatus('오류 — 이전 미리보기를 표시 중');
    }
  } finally {
    pv.running = false;
    if (pv.queued || (pv.version !== version && pv.enabled[pv.target])) {
      pv.queued = false;
      if ($('pv-auto').checked) runPreview();
    }
  }
}

async function downloadPdf() {
  const target = pv.target;
  const { src } = previewSource(target);
  if (!src.trim()) return;
  const btn = $('pv-pdf');
  btn.disabled = true;
  pvStatus('PDF 만드는 중…', true);
  try {
    let data;
    if (target === 'typst') data = (await compileTypst(src, assets, 'pdf')).data;
    else if (pv.lastPdf && pv.lastPdfVersion === pv.version) data = pv.lastPdf;
    else data = (await compileLatex(src, assets, { engine: $('pv-engine').value, remote: $('pv-remote').checked })).pdf;
    const name = (state.fileName ? state.fileName.replace(/\.[^.]+$/, '') : 'document') + '.pdf';
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    pvStatus(`${name} 저장`);
  } catch (err) {
    pvMessages('error', err.items || [{ message: String(err.message || err), hints: [] }]);
    pvStatus('PDF를 만들지 못했습니다.');
  } finally {
    btn.disabled = false;
  }
}

async function addAssets(files) {
  let added = 0;
  for (const f of files) {
    if (f.size > 30 * 1024 * 1024) { toast(`${f.name}: 30MB를 넘는 파일은 올릴 수 없습니다.`); continue; }
    assets.set(f.name, new Uint8Array(await f.arrayBuffer()));
    added++;
  }
  renderAssets();
  if (added) toast(`추가 파일 ${added}개를 올렸습니다.`);
  previewChanged();
}

function renderAssets() {
  const box = $('asset-list');
  box.hidden = assets.size === 0;
  box.replaceChildren(...[...assets.keys()].map((name) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = name;
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = '×';
    x.title = `${name} 제거`;
    x.setAttribute('aria-label', `${name} 제거`);
    x.addEventListener('click', () => { assets.delete(name); renderAssets(); previewChanged(); });
    chip.appendChild(x);
    return chip;
  }));
}

function setTarget(t) {
  pv.target = t;
  document.querySelector(`input[name="pv-target"][value="${t}"]`).checked = true;
  pvMessages('note', []);
  pvStatus('');
  showTargetView();
  previewChanged();
}

document.querySelectorAll('input[name="pv-target"]').forEach((r) => r.addEventListener('change', () => setTarget(r.value)));
$('pv-run').addEventListener('click', () => { pv.enabled[pv.target] = true; runPreview(); });
$('pv-pdf').addEventListener('click', downloadPdf);
$('pv-auto').addEventListener('change', () => { if ($('pv-auto').checked && pv.enabled[pv.target]) runPreview(); });
$('pv-engine').addEventListener('change', () => { if (pv.enabled.latex) previewChanged(); });
$('pv-remote').addEventListener('change', () => { if (pv.enabled.latex) previewChanged(); });
$('assets').addEventListener('change', (e) => { addAssets(e.target.files); e.target.value = ''; });
showTargetView();
previewChanged();
