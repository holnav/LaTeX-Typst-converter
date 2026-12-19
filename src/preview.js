// Typst 컴파일 및 PDF 미리보기 (typst.ts, WebAssembly)
// 컴파일러는 처음 미리보기를 켤 때 CDN에서 내려받는다.

const TYPST_TS = '0.7.0'; // Typst 0.14 컴파일러 포함
const CDN = 'https://cdn.jsdelivr.net/npm/@myriaddreamin';
const FONT_COMMIT = 'ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9'; // google/fonts
const NANUM = `https://cdn.jsdelivr.net/gh/google/fonts@${FONT_COMMIT}/ofl/nanummyeongjo`;
// 외부 파일은 [주소, SHA-384]로 적는다. 내용이 해시와 다르면 브라우저가 거부한다.
// 버전을 올릴 때는 해시도 함께 바꾼다: openssl dgst -sha384 -binary <파일> | base64
const BUNDLE = [`${CDN}/typst.ts@${TYPST_TS}/dist/esm/contrib/all-in-one-lite.bundle.js`,
  'sha384-EJFFdZPsds9hPomUuylsX218dPBLIlif5DzJW4aFW5ofF0hjMPPlFljqBDthNql+'];
const COMPILER_WASM = [`${CDN}/typst-ts-web-compiler@${TYPST_TS}/pkg/typst_ts_web_compiler_bg.wasm`,
  'sha384-YB32Rpk4pOvEGytOZweRBgdbuwNueLVpzJUQojjit/A8AveMWxDW8eT9ROz98jDo'];
const RENDERER_WASM = [`${CDN}/typst-ts-renderer@${TYPST_TS}/pkg/typst_ts_renderer_bg.wasm`,
  'sha384-CzkxPOxmvXv3wZAsrB/ZV/lw8m9w9NohEyqndIq5XObyNOjMikeQSZoHi6t4PJKa'];
// 한글 글꼴(나눔명조) — 문서에 한글이 있을 때만 불러온다
const KOREAN_FONTS = [
  [`${NANUM}/NanumMyeongjo-Regular.ttf`, 'sha384-Waf9k2TK9sdvieQkQUd5gPUcwHLfAB77sZTyxpt1hWzqqPA+lfkyc7slh5S7hj4E'],
  [`${NANUM}/NanumMyeongjo-Bold.ttf`, 'sha384-DT5TQBL5Z0h+Oa5CM1T0fFU+oJd/2vb7HBSLJvZuO/WjZQNwMZsLYU1ZoM9NobYk'],
];
const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
const MAIN = '/main.typ';

let snippetPromise = null;
let snippetHasKorean = false;

async function fetchVerified([url, integrity]) {
  const res = await fetch(url, { integrity });
  if (!res.ok) throw new Error(`파일을 내려받지 못했습니다(${res.status}): ${url}`);
  return res;
}

async function importVerified(file) {
  const url = URL.createObjectURL(await (await fetchVerified(file)).blob());
  try { return await import(url); } finally { URL.revokeObjectURL(url); }
}

async function getTypst(needKorean) {
  if (snippetPromise && (!needKorean || snippetHasKorean)) return snippetPromise;
  snippetHasKorean = needKorean || snippetHasKorean;
  const withKorean = snippetHasKorean;
  snippetPromise = (async () => {
    const { TypstSnippet } = await importVerified(BUNDLE);
    const t = new TypstSnippet();
    t.setCompilerInitOptions({ getModule: () => fetchVerified(COMPILER_WASM) });
    t.setRendererInitOptions({ getModule: () => fetchVerified(RENDERER_WASM) });
    // 기본 글꼴(New Computer Modern, Libertinus 등)에 한글 글꼴을 더한다
    const fonts = withKorean
      ? await Promise.all(KOREAN_FONTS.map(async (f) => new Uint8Array(await (await fetchVerified(f)).arrayBuffer())))
      : [];
    t.use(TypstSnippet.preloadFonts(fonts));
    t.use(TypstSnippet.fetchPackageRegistry());
    return t;
  })();
  snippetPromise.catch(() => { snippetPromise = null; });
  return snippetPromise;
}

const enc = new TextEncoder();
const baseName = (p) => p.split('/').pop();
const norm = (p) => p.replace(/^\.?\//, '');

function placeholderSvg(name) {
  const esc = name.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  return enc.encode(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270">
<rect x="1" y="1" width="478" height="268" fill="#f1f3f5" stroke="#adb5bd" stroke-width="2" stroke-dasharray="8 6"/>
<path d="M40 40 L440 230 M440 40 L40 230" stroke="#dee2e6" stroke-width="2"/>
<rect x="90" y="112" width="300" height="46" rx="6" fill="#ffffff" stroke="#ced4da"/>
<text x="240" y="142" font-family="DejaVu Sans Mono" font-size="16" text-anchor="middle" fill="#495057">${esc}</text>
</svg>`);
}

// 문서에서 인용한 키(@key, cite(<key>))
function citedKeys(src) {
  const keys = new Set();
  const defined = new Set([...src.matchAll(/<([\p{L}\p{N}_\-:.]+)>/gu)].map((m) => m[1]));
  for (const m of src.matchAll(/(?<![\p{L}\p{N}_\\])@([\p{L}\p{N}_][\p{L}\p{N}_\-:.]*)/gu)) keys.add(m[1].replace(/[.:]+$/, ''));
  for (const m of src.matchAll(/cite\(\s*(?:<([^>]+)>|label\("([^"]+)"\))/g)) keys.add(m[1] || m[2]);
  return [...keys].filter((k) => k && !defined.has(k));
}

/**
 * Typst 소스를 컴파일한다.
 * @param {string} src Typst 소스
 * @param {Map<string, Uint8Array>} assets 사용자가 올린 추가 파일(파일 이름 → 내용)
 * @param {'svg'|'pdf'} format
 */
export async function compileTypst(src, assets, format) {
  const notes = [];
  const t = await getTypst(HANGUL.test(src));
  await t.resetShadow();

  const findAsset = (path) => {
    const p = norm(path);
    if (assets.has(p)) return assets.get(p);
    for (const [name, bytes] of assets) if (baseName(name) === baseName(p)) return bytes;
    return null;
  };
  const mapped = new Set();
  const pending = [];
  const map = async (path, bytes) => {
    const p = '/' + norm(path);
    if (mapped.has(p)) return;
    mapped.add(p);
    await t.mapShadow(p, bytes);
  };

  // 그림: 없으면 자리표시 그림으로 바꿔서 컴파일
  let n = 0;
  const imageRe = /(\bimage\(\s*)"([^"]+)"/g;
  const missingImages = [];
  for (const m of src.matchAll(imageRe)) {
    const bytes = findAsset(m[2]);
    if (bytes) await map(m[2], bytes);
    else missingImages.push(m[2]);
  }
  if (missingImages.length) {
    src = src.replace(imageRe, (all, head, path) => {
      if (!missingImages.includes(path)) return all;
      const ph = `/__preview__/missing-${n++}.svg`;
      pending.push(t.mapShadow(ph, placeholderSvg(baseName(path))));
      return `${head}"${ph}"`;
    });
    notes.push(`그림 파일이 없어 자리표시로 보여 줍니다: ${[...new Set(missingImages)].join(', ')}`);
  }

  // 참고문헌: 없으면 인용 키로 임시 항목을 만든다
  const bibPaths = [];
  for (const m of src.matchAll(/\bbibliography\(\s*(\([^)]*\)|"[^"]+")/g)) {
    for (const p of m[1].matchAll(/"([^"]+)"/g)) bibPaths.push(p[1]);
  }
  const missingBibs = [];
  for (const p of bibPaths) {
    const bytes = findAsset(p);
    if (bytes) await map(p, bytes);
    else missingBibs.push(p);
  }
  if (missingBibs.length) {
    const keys = citedKeys(src);
    const stub = keys.length
      ? keys.map((k) => `@misc{${k},\n  title = {${k}},\n  note = {미리보기용 임시 항목}\n}`).join('\n\n')
      : '@misc{preview-placeholder, title = {(empty)}}';
    for (const p of missingBibs) {
      if (/\.ya?ml$/i.test(p)) await map(p, enc.encode(keys.map((k) => `${k}:\n  type: misc\n  title: ${k}`).join('\n') || 'x:\n  type: misc\n  title: x'));
      else await map(p, enc.encode(stub));
    }
    notes.push(`참고문헌 파일이 없어 임시 항목으로 보여 줍니다: ${missingBibs.join(', ')}`);
  }

  // 다른 파일 포함(#include, read 등)
  src = src.replace(/#include\s+"([^"]+)"/g, (all, path) => {
    const bytes = findAsset(path);
    if (bytes) { pending.push(map(path, bytes)); return all; }
    notes.push(`포함 파일이 없어 건너뛰었습니다: ${path}`);
    return `[_(${path.replace(/[\]\\_*#@$`<]/g, '\\$&')} 생략)_]`;
  });
  for (const m of src.matchAll(/\b(?:read|json|csv|yaml|toml|xml|cbor)\(\s*"([^"]+)"/g)) {
    const bytes = findAsset(m[1]);
    if (bytes) await map(m[1], bytes);
  }

  await Promise.all(pending);
  await t.addSource(MAIN, src);
  try {
    if (format === 'pdf') return { data: await t.pdf({ mainFilePath: MAIN }), notes };
    return { data: await t.svg({ mainFilePath: MAIN }), notes };
  } catch (err) {
    const e = new TypstCompileError(err);
    // 위치 정보가 담긴 진단을 다시 받아 줄 번호를 붙인다
    try {
      const c = await t.getCompiler();
      const r = await c.compile({ mainFilePath: MAIN, format: 0, diagnostics: 'full' });
      const lines = src.split('\n');
      const diags = (r?.diagnostics || []).filter((d) => d.severity === 'error');
      if (diags.length) {
        e.items = diags.map((d) => {
          const m = /^(\d+):(\d+)/.exec(d.range || '');
          const hint = e.items.find((x) => x.message.startsWith(d.message))?.hints || [];
          const item = { message: translate(d.message), hints: hint };
          if (m && d.path === MAIN) {
            item.line = +m[1] + 1;
            item.col = +m[2] + 1;
            item.code = (lines[+m[1]] ?? '').slice(0, 200);
          } else if (d.path) item.path = d.path;
          return item;
        });
      }
    } catch { /* 진단 정보 없이 원래 오류 사용 */ }
    throw e;
  }
}

export class TypstCompileError extends Error {
  constructor(raw) {
    const text = String(raw?.message ?? raw);
    const items = [];
    for (const m of text.matchAll(/severity: (\w+), span: [^,]*, message: "((?:[^"\\]|\\.)*)"(?:, trace: \[[^\]]*\])?, hints: \[((?:"(?:[^"\\]|\\.)*",? ?)*)\]/g)) {
      if (m[1] !== 'Error') continue;
      const hints = [...m[3].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((h) => unq(h[1]));
      items.push({ message: translate(unq(m[2])), hints });
    }
    if (!items.length) items.push({ message: text.slice(0, 500), hints: [] });
    super(items.map((x) => x.message).join('\n'));
    this.items = items;
  }
}

function unq(s) { return s.replace(/\\"/g, '"').replace(/\\\\/g, '\\').replace(/\\n/g, '\n'); }

function translate(msg) {
  if (/failed to load file \(access denied\)|file not found/.test(msg)) return `${msg} — 필요한 파일이 없습니다. "그림·참고문헌 추가"로 올려 주세요.`;
  if (/failed to download package|package not found/.test(msg)) return `${msg} — Typst 패키지를 내려받지 못했습니다.`;
  return msg;
}

export function isCompilerLoaded() { return snippetPromise !== null; }
