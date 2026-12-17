import { latexToTypst } from './latex2typst.js';
import { typstToLatex } from './typst2latex.js';
import { LATEX_EXAMPLE, TYPST_EXAMPLE } from './examples.js';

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

async function loadFile(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { toast('파일이 너무 큽니다 (5MB 이하).'); return; }
  const text = await file.text();
  // 파일을 열면 방향은 확장자에 맞춰 자동으로
  document.querySelector('input[name="dir"][value="auto"]').checked = true;
  setInput(text, file.name);
  toast(`${file.name}을(를) 불러왔습니다.`);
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
$('file').addEventListener('change', (e) => { loadFile(e.target.files[0]); e.target.value = ''; });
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
  const f = e.dataTransfer?.files?.[0];
  if (f) loadFile(f);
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
