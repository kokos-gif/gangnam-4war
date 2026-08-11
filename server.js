/* ===================================================================
 * 강남 4국 대장전 - 정적 파일 + 채팅 WebSocket 서버 (서울판 포크 · 포트 8124)
 * 실행: node server.js  →  http://localhost:8124  (서울판 8123과 동시 구동 가능)
 * 외부 접속: 같은 공유기(LAN)면 http://<내PC IP>:8124
 *           인터넷 공개는 공유기 포트포워딩(8124) 필요
 * =================================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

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
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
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
        // ⚠ 예전엔 `https://unpkg.com` 전체였다. SRI 는 index.html 에 **정적으로 적힌 태그에만**
        //   걸리므로, HTML 주입이 한 번 생기면 unpkg 의 아무 패키지나 불러올 수 있었다.
        //   실제로 쓰는 파일 하나만 허용한다 — 버전을 올릴 때 index.html 과 **여기를 같이** 고칠 것.
        `script-src 'self' https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js${evalSrc}`,
        "style-src 'self' https://unpkg.com 'unsafe-inline'", // 마커 인라인 style 속성 허용
        "img-src 'self' data: blob: https://tiles.openfreemap.org",
        // ⚠ 예전엔 `ws: wss:` 였다 — 스킴만 쓰면 **임의 호스트**가 허용된다. XSS 가 한 번 뚫리면
        //   new WebSocket('wss://공격자') 로 데이터를 실어 내보내는 길이 CSP 를 그대로 통과했다.
        //   그러면 바로 위 주석("XSS 가 뚫려도 외부 유출을 2차 저지")이 거짓이 된다.
        //   채팅은 자기 호스트뿐이므로 'self' 로 충분하다(ws/wss 도 'self' 에 포함된다).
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

/* ---------- 채팅 (전체 공유 1채널) ---------- */
// maxPayload: ws 기본값은 100MiB — 악성 대용량 프레임을 서버가 통째로 버퍼링하게 됨 → 4KB로 제한
const wss = new WebSocketServer({ server, path: '/chat', maxPayload: 4096 });
const MAX_CLIENTS = 200; // 접속 폭주(소켓 고갈) 방어 — 초과분은 1013(busy)으로 즉시 종료
/* IP 하나가 전체 정원을 삼키는 것 방어. 예전엔 전역 상한(200)뿐이라 **한 명이 소켓 200개**를
 * 쥐면 정상 유저가 전원 1013 으로 거절당했다 — 방이 "조용히 꽉 차는" 형태의 고장이라
 * 원인을 못 찾는다. 공용 IP(학교·회사·모바일 NAT)를 고려해 넉넉히 잡는다. */
const MAX_PER_IP = 8;
const ipCount = new Map();   // ip → 현재 소켓 수 (close 에서 반드시 되돌린다)
/* 리버스 프록시는 모든 접속의 remoteAddress를 프록시 하나로 보이게 한다.
 * 호스팅에서 X-Forwarded-For를 덮어써 주는 경우에만 TRUST_PROXY=1을 켠다.
 * 무조건 헤더를 믿으면 클라이언트가 값을 위조해 IP 제한을 우회할 수 있다. */
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
/* 입장/퇴장 방송 도배 방어. 채팅 메시지엔 토큰 버킷이 있었는데 **접속 자체는 무제한**이라,
 * 스크립트로 접속↔종료를 반복하면 전원의 채팅창이 입장/퇴장으로 도배돼 실제 대화가
 * 60줄 캡 밖으로 밀려났다(외부 공개 시 가장 싼 공격). 초당 방송 수를 묶는다. */
const JOIN_BROADCAST_MS = 3000; // 이 간격 안의 입·퇴장은 합쳐서 한 번만 알린다
let lastPresenceAt = 0, pendingPresence = null;
const recent = []; // 최근 메시지 50개 보관 → 새 접속자에게 전달

function broadcast(obj) {
  const s = JSON.stringify(obj);
  for (const c of wss.clients) if (c.readyState === 1) c.send(s);
}
/* 입·퇴장 알림 — 잦으면 묶어서 한 줄로 낸다. 사람이 알아야 할 것은 '지금 몇 명인가'지
 * 누가 몇 번 들락거렸는지가 아니다. 마지막 상태는 타이머로 반드시 한 번 내보낸다
 * (묶다가 끝내 아무 말도 안 하면 접속자 수가 화면에서 굳는다). */
function announcePresence() {
  const now = Date.now();
  const send = () => {
    lastPresenceAt = Date.now();
    pendingPresence = null;
    broadcast({ type: 'system', text: `현재 ${wss.clients.size}명 접속 중` });
  };
  if (now - lastPresenceAt >= JOIN_BROADCAST_MS) { send(); return; }
  if (!pendingPresence) pendingPresence = setTimeout(send, JOIN_BROADCAST_MS - (now - lastPresenceAt));
}
const normalizeIp = raw => String(raw || '').trim().replace(/^::ffff:/, '');
function ipOf(ws, req) {
  if (TRUST_PROXY && req && req.headers) {
    const header = req.headers['x-forwarded-for'];
    const forwarded = Array.isArray(header) ? header[0] : header;
    const first = String(forwarded || '').split(',')[0].trim();
    if (first) return normalizeIp(first);
  }
  return normalizeIp((req && req.socket && req.socket.remoteAddress)
    || (ws._socket && ws._socket.remoteAddress));
}

wss.on('error', () => {}); // 서버 소켓 오류로 프로세스 전체가 죽는 것 방지
wss.on('connection', (ws, req) => {
  // 클라이언트 프로토콜 오류(ECONNRESET·불량 프레임 등)는 'error' 이벤트로 오는데,
  // 리스너가 없으면 uncaught exception → 서버 전체 크래시. 반드시 흡수할 것.
  ws.on('error', () => {});
  if (wss.clients.size > MAX_CLIENTS) { ws.close(1013, 'busy'); return; }
  // IP 하나가 정원을 삼키지 못하게. ⚠ 여기서 세었으면 close 에서 **반드시** 되돌린다 —
  // 안 되돌리면 정상 재접속이 쌓여 그 IP 가 스스로 잠긴다.
  const ip = ipOf(ws, req);
  const n = (ipCount.get(ip) || 0) + 1;
  if (n > MAX_PER_IP) { ws.close(1013, 'too many connections'); return; }
  ipCount.set(ip, n);
  ws._ipCounted = ip;
  ws.send(JSON.stringify({ type: 'history', messages: recent }));
  announcePresence();

  // 도배 방지: 소켓별 토큰 버킷 (초당 1건 충전, 최대 5건 버스트 — 초과분은 조용히 무시)
  const bucket = { tokens: 5, last: Date.now() };
  ws.on('message', (raw) => {
    if (raw.length > 1000) return; // 비정상 대용량 페이로드 차단
    const now = Date.now();
    bucket.tokens = Math.min(5, bucket.tokens + (now - bucket.last) / 1000);
    bucket.last = now;
    if (bucket.tokens < 1) return;
    bucket.tokens -= 1;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.type !== 'chat' || typeof m.text !== 'string') return;
    const msg = {
      type: 'chat',
      nick: String(m.nick || '무명 병사').slice(0, 20),
      kingdom: ['wei', 'shu', 'wu', 'jin'].includes(m.kingdom) ? m.kingdom : null, // jin=대치 (4국)
      text: m.text.slice(0, 200),
      ts: Date.now(),
    };
    recent.push(msg);
    if (recent.length > 50) recent.shift();
    broadcast(msg);
  });

  ws.on('close', () => {
    // IP 카운터 회수 — 0 이 되면 키를 지운다(안 지우면 Map 이 방문 IP 수만큼 영원히 자란다).
    const key = ws._ipCounted;
    if (key !== undefined) {
      const left = (ipCount.get(key) || 1) - 1;
      if (left > 0) ipCount.set(key, left); else ipCount.delete(key);
    }
    announcePresence();
  });
});

function startServer(port = PORT) {
  return server.listen(port, '0.0.0.0', () => {
    const actualPort = server.address().port;
    console.log(`강남 4국 대장전 서버 가동: http://localhost:${actualPort}`);
    console.log('외부 접속: 같은 네트워크에서 http://<이 PC의 IP>:' + actualPort);
    console.log(DEV_MODE
      ? '🛠 개발 모드 — admin·test·index_test(테스트 서버) 열림(로컬 한정) + CSP에 unsafe-eval 허용.\n   ⚠ 공개 배포에는 반드시 npm start를 쓸 것'
      : '🔒 공개 모드 — admin·test·index_test·test_sandbox 전부 404. CSP 전면 적용.\n   개발 도구가 필요하면 npm run dev');
  });
}

if (require.main === module) startServer();
module.exports = { server, wss, startServer, isInternalPath, ipOf };
