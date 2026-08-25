/* ===================================================================
 * 강남 4국지 - 정적 파일 서버 (서울판 포크 · 포트 8124)
 * 2026-08-23 — 정적 제출본에 쓰지 않는 채팅 WebSocket 서버를 제거했다.
 * 실행: node server.js  →  http://localhost:8124  (서울판 8123과 동시 구동 가능)
 * 외부 접속: 같은 공유기(LAN)면 http://<내PC IP>:8124
 *           인터넷 공개는 공유기 포트포워딩(8124) 필요
 * =================================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

/* 기본 8124(서울판 8123과 동시 구동). PORT 환경변수가 있으면 그걸 쓴다 —
 * 같은 판을 두 개 띄워야 할 때(세션 두 개·미리보기 충돌)와 대부분의 호스팅이
 * PORT 를 주입하는 방식에 맞추기 위한 것. 안 주면 동작은 전과 똑같다. */
const PORT = Number(process.env.PORT) || 8124;
const ROOT = __dirname;
/* 개발 모드 — `npm run dev`(= node server.js --dev)로만 켜진다.
 * 이때만 admin.html·test.html을 서빙한다. 공개 실행(`npm start`)에서는 항상 404. */
const DEV_MODE = process.argv.includes('--dev') || process.env.GAME_DEV === '1';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',   // 프리텐드 글꼴 — 미등록 확장자는 404라 반드시 필요
  '.pbf': 'application/vnd.mapbox-vector-tile',   // 대체지도 벡터 타일 — 같은 이유
  '.mp3': 'audio/mpeg',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
const INTERNAL_ROOTS = ['bak', 'node_modules', 'test', 'tools'];
const INTERNAL_FILES = ['server.js', 'package.json', 'package-lock.json'];
function isInternalPath(urlPath) {
  const segs = urlPath.split(/[/\\]+/).filter(Boolean);
  const seg0 = (segs[0] || '').toLowerCase();
  return segs.some(s => s.startsWith('.')) || INTERNAL_ROOTS.includes(seg0) || INTERNAL_FILES.includes(seg0);
}

const server = http.createServer((req, res) => {
  // 잘못된 인코딩(/%zz 등)은 URIError로 프로세스가 통째로 죽음 → 400으로 방어
  let urlPath;
  try { urlPath = decodeURIComponent(req.url.split('?')[0]); }
  catch { res.writeHead(400); res.end(); return; }
  if (urlPath === '/') urlPath = '/index.html';
  // 숨김 파일(.git 등)·내부 폴더·서버 코드 노출 차단 (외부 공개 대비)
  // ⚠ 비교는 반드시 소문자로 — Windows 파일시스템은 대소문자 무시라 '/SERVER.JS' 같은
  //   표기 우회로 차단 목록이 뚫린다 (실제 감사에서 확인된 우회 경로)
  const segs = urlPath.split(/[/\\]+/).filter(Boolean);
  const seg0 = (segs[0] || '').toLowerCase();
  if (isInternalPath(urlPath)) {
    res.writeHead(403); res.end(); return;
  }
  // 개발용 페이지(관리자 패널·훈련장 테스트장) — 기본 차단, 개발 실행일 때만 연다.
  // ⚠ 예전엔 remoteAddress가 127.0.0.1인지'만' 봤다. 그런데 ngrok·Cloudflare Tunnel 같은
  //   로컬 프록시를 끼면 인터넷에서 온 요청도 127.0.0.1로 보이므로 그대로 뚫렸다.
  //   → 1차 관문을 '실행 방식'(--dev)으로 바꾸고, IP 검사는 2차(LAN 차단)로만 남긴다.
  //   개발: npm run dev  ·  공개: npm start (이때 관리자 패널이 404인 게 정상이다)
  // test_sandbox.js = 테스트 서버 전용 실험 코드. 본판(index.html)은 절대 부르지 않는다.
  const DEV_PAGES = ['admin.html', 'test.html', 'index_test.html', 'test_sandbox.js'];
  if (DEV_PAGES.includes(seg0)) {
    const ip = req.socket.remoteAddress || '';
    const local = ip === '127.0.0.1' || ip === '::1' || ip.endsWith('127.0.0.1');
    if (!DEV_MODE || !local) { res.writeHead(404); res.end('Not Found'); return; }
  }
  const filePath = path.join(ROOT, path.normalize(urlPath).replace(/^([.][.][/\\])+/, ''));
  if (!filePath.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
  // 게임에 필요한 확장자만 서빙 (문서·설정 등 그 외 파일 노출 방지)
  if (!MIME[path.extname(filePath).toLowerCase()]) { res.writeHead(404); res.end('Not Found'); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    // 캐시 방지: 파일 수정 후 브라우저가 옛 CSS/JS/이미지를 물고 있어 변경이 안 보이는 문제 예방.
    // (개발/단일 서버용 — 매 로드 재검증. 정식 배포 시엔 버전 쿼리+장기캐시로 바꿀 것)
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'X-Content-Type-Options': 'nosniff', // MIME 스니핑 차단 (이미지로 위장한 스크립트 등)
    };
    // CSP: 게임이 실제 쓰는 외부 호스트만 허용 — 그 외 출처의 스크립트·접속을 브라우저가 차단.
    // XSS가 뚫려도 외부 유출·외부 스크립트 로드를 2차 저지하는 안전망.
    // (admin/test.html은 인라인 스크립트 구조 + 로컬 전용이라 제외)
    if (ext === '.html' && !DEV_PAGES.includes(seg0)) {
      // ⚠ 개발 모드에서만 'unsafe-eval'을 더한다 — 테스트 서버(index_test.html)의 CLI 창이
      //   iframe 안 게임 스코프에서 명령을 실행해야 하는데, 이 게임은 클래식 스크립트라
      //   최상위 const/let이 window에 없어 eval 외에는 접근 경로가 없다.
      //   공개 실행(npm start)에서는 절대 붙지 않는다 — 그때는 CLI도 쓸 일이 없다.
      const evalSrc = DEV_MODE ? " 'unsafe-eval'" : '';
      headers['Content-Security-Policy'] = [
        "default-src 'self'",
        // MapLibre 런타임과 CSS는 저장소에서 자체 서빙한다. 외부 스크립트·스타일 출처는 허용하지 않는다.
        `script-src 'self'${evalSrc}`,
        "style-src 'self' 'unsafe-inline'", // 마커 인라인 style 속성 허용
        "img-src 'self' data: blob: https://tiles.openfreemap.org",
        "connect-src 'self' https://tiles.openfreemap.org https://nominatim.openstreetmap.org https://routing.openstreetmap.de https://router.project-osrm.org",
        "worker-src blob:", // maplibre 웹워커
        "base-uri 'self'",
        "frame-ancestors 'self'", // 외부 사이트 iframe 삽입(클릭재킹) 차단
        "object-src 'none'",
      ].join('; ');
    }
    res.writeHead(200, headers);
    res.end(data);
  });
});

function startServer(port = PORT) {
  return server.listen(port, '0.0.0.0', () => {
    const actualPort = server.address().port;
    console.log(`강남 4국지 서버 가동: http://localhost:${actualPort}`);
    console.log('외부 접속: 같은 네트워크에서 http://<이 PC의 IP>:' + actualPort);
    console.log(DEV_MODE
      ? '🛠 개발 모드 — admin·test·index_test(테스트 서버) 열림(로컬 한정) + CSP에 unsafe-eval 허용.\n   ⚠ 공개 배포에는 반드시 npm start를 쓸 것'
      : '🔒 공개 모드 — admin·test·index_test·test_sandbox 전부 404. CSP 전면 적용.\n   개발 도구가 필요하면 npm run dev');
  });
}

if (require.main === module) startServer();
module.exports = { server, startServer, isInternalPath };
