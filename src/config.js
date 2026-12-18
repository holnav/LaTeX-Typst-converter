// 외부 자원 위치 설정

// LaTeX 컴파일 엔진(BusyTeX) 파일이 있는 곳.
// 엔진 전용 저장소 busytex-assets를 같은 GitHub 계정의 Pages로 공개하면
// https://<사용자이름>.github.io/busytex-assets/busytex/ 가 되므로, 같은 주소 아래의 경로로 충분하다.
// 사용자 도메인을 쓰거나 저장소 이름이 다르면 전체 주소로 바꾼다.
export const BUSYTEX_BASE = '/busytex-assets/busytex/';

// 기본 데이터(texlive-basic)에 없는 TeX 패키지·글꼴을 받아 오는 TeX Live 서버(TeXlyre 운영).
// 문서 내용은 보내지 않고, 필요한 파일 이름만 요청한다. 화면에서 끌 수 있다.
export const TEXLIVE_REMOTE_ENDPOINT = 'https://texlive2026.texlyre.org';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

// 개발용: 내 컴퓨터(localhost)에서만 ?busytex=<주소>로 엔진 위치를 바꿀 수 있다.
// 공개 사이트에서는 받지 않는다(남이 만든 링크로 다른 스크립트를 불러오지 않도록).
export function busytexBase() {
  if (LOCAL_HOSTS.has(location.hostname)) {
    const q = new URLSearchParams(location.search).get('busytex');
    if (q) sessionStorage.setItem('busytexBase', q);
    const saved = sessionStorage.getItem('busytexBase');
    if (saved) return new URL(saved.endsWith('/') ? saved : saved + '/', location.href).href;
  }
  return new URL(BUSYTEX_BASE, location.href).href;
}
