// 엔진 파일이 다른 출처(도메인)에 있을 때만 쓰는 중계 워커.
// 브라우저는 다른 출처의 스크립트로 Worker를 만들 수 없으므로, 이 파일이 BusyTeX 원본 워커를 그대로 불러온다.
// BusyTeX 파일은 수정하지 않고, 원본 워커 안의 상대 경로만 엔진 위치(base) 기준으로 풀어 준다.
const BASE = new URL(self.location.href).searchParams.get('base');
const originalImportScripts = self.importScripts.bind(self);
self.importScripts = (...urls) => originalImportScripts(...urls.map((u) => new URL(u, BASE).href));
self.importScripts('busytex_worker.js');
