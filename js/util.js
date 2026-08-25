/* ===================================================================
 * 서울 점령전 — util.js (2/10): 거리/방위/조사(josa)/로그/툴팁/이펙트 + 지오코딩(Nominatim)
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* 2026-08-25 — 정적 배포의 기본 착지점을 WASD 판으로 옮긴다.
 * 원판(길 따라가기)은 사라지지 않고 주소에 ?classic=1을 붙였을 때만 연다. */
function wasdMode() {
  if (/[?&]classic=1/.test(location.search)) return false;
  return true;
}

/* ==================== 유틸 ==================== */
const M_PER_DEG_LAT = 111320;
function mPerDegLng(lat) { return M_PER_DEG_LAT * Math.cos(lat * Math.PI / 180); }
function haversine(a, b) { // [lng,lat] 두 점 사이 거리(m)
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad, dLng = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
function offsetPoint(p, distM, bearingDeg) { // p에서 dist(m)만큼 bearing 방향 점
  const R = 6371000, rad = Math.PI / 180;
  const br = bearingDeg * rad, lat1 = p[1] * rad, lng1 = p[0] * rad, d = distM / R;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(br));
  const lng2 = lng1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(lat1),
    Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [lng2 / rad, lat2 / rad];
}
function bearingBetween(a, b) {
  const rad = Math.PI / 180;
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad);
  const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) -
    Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad);
  return Math.atan2(y, x) / rad;
}
function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
/* 캐릭터 좌우반전 판정은 반드시 '화면 기준'으로 — 지도는 기본 bearing 27.75°로 돌아가 있어서
 * 경도(동/서)만 비교하면 회전각만큼의 방향대에서 반대로 뒤집힌다(=캐릭터가 뒤돌아 걷던 버그).
 * map.project로 화면 x를 비교하면 회전·기울임을 바꿔도 항상 보이는 대로 맞는다. */
function screenXOf(pos) { return map.project(pos).x; }
function facesLeft(from, to) { return screenXOf(to) < screenXOf(from); }

/* ---------- 마커 앞뒤(깊이) 정렬 ----------
 * MapLibre 의 DOM 마커에는 z 개념이 없다. 그린 순서(=DOM 순서)가 곧 앞뒤라서
 * 화면 아래(가까운) 유닛이 위(먼) 유닛 **뒤로** 들어간다. 이름표가 남의 몸을 덮고,
 * 뭉친 부대에서 누가 앞인지 안 보인다. 2026-08-06 실측: 마커 310개 · 47,895쌍 중
 * 18,893쌍(39%)이 뒤집힘.
 * ⚠ 이건 지도 회전으로 못 고친다. 2026-08-05 에 bearing 을 180도 돌린 것은 어느 쪽이
 *   덜 어색한지 고른 것일 뿐이고, 되돌리면 그대로 다시 꼬인다. 원인은 z 가 없는 것이다.
 *
 * 화면 Y 는 **MapLibre 가 이미 인라인 transform 에 써 둔 값**을 읽는다.
 *   translate(-50%,-100%) translate(796px, 683px) rotateX(45deg)...
 * 두 번째 translate 의 px 가 화면 좌표다(회전·기울임이 이미 반영돼 있다).
 * ⚠ getBoundingClientRect 로 재지 말 것 — 마커 수만큼 레이아웃을 강제한다.
 * ⚠ z 는 **바뀐 것만** 쓴다. 매 프레임 310개를 쓰는 것이 2026-08-05 감사에서 잡힌
 *   종류의 낭비다. 보통 프레임에서는 쓰기가 거의 0이다. */
const MARKER_XY_RE = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/;
const markerDepthZ = new WeakMap(); // el → 마지막으로 써 넣은 z
const DEPTH_SORT_MS = 200; // 앞뒤 판정은 5fps면 충분하다. 이동 애니메이션 자체는 20fps 그대로다.
let depthBuf = [], lastDepthSortAt = -Infinity;
function sortMarkerDepth(force = false) {
  const now = performance.now();
  if (!force && now - lastDepthSortAt < DEPTH_SORT_MS) return;
  lastDepthSortAt = now;
  const els = document.getElementsByClassName('maplibregl-marker');
  const n = els.length;
  if (!n) return;
  for (let i = 0; i < n; i++) {
    const el = els[i];
    const m = MARKER_XY_RE.exec(el.style.transform);
    const row = depthBuf[i] || (depthBuf[i] = { el: null, layer: 1, y: 0 });
    row.el = el;
    row.layer = +(el.dataset.depthLayer || 1);
    row.y = (m ? +m[2] : 0) + (+(el.dataset.depthOffsetY || 0));
  }
  depthBuf.length = n; // 마커가 줄었을 때 이전 항목이 정렬에 남지 않게
  // 2026-08-15 — 큰 성은 화면 Y만으로 정렬하면 주변 병사를 통째로 가린다.
  // depthLayer가 낮은 배경 마커를 먼저 놓고, 같은 레이어 안에서만 화면 Y로 앞뒤를 가른다.
  depthBuf.sort((a, b) => a.layer - b.layer || a.y - b.y); // 화면 위(먼 것)부터
  for (let i = 0; i < n; i++) {
    const el = depthBuf[i].el;
    // 혼전 분산으로 화면 y가 달라진 만큼 앞뒤 순서도 맞춘다. 플레이어도 같은 깊이 규칙을 따른다.
    const z = i + 1;
    if (markerDepthZ.get(el) === z) continue;
    markerDepthZ.set(el, z);
    el.style.zIndex = z;
  }
}
/* 한글 조사 자동 선택 — '탈주병와(과)' 같은 표기를 없앤다 */
function josa(word, withJong, noJong) {
  const c = word.charCodeAt(word.length - 1);
  const has = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
  return has ? withJong : noJong;
}
// 지역 이름 축약 — '반포동'→'반포', '서초구'→'서초' ('OO성' 표기용)
function guShort(gu) { return gu.replace(/[동구]$/, ''); }

/* 로그 — **화면에 쌓이는 곳은 이제 없다**(2026-08-07: [기록] 탭 폐지, ⚡전투력이 그 자리).
 * 남은 일은 둘: ① 알림 띠에 성 공격만 흘린다  ② 개발 중 콘솔 추적.
 * ⚠ 부르는 곳 140군데는 그대로 둔다 — 지우면 '무슨 일이 일어났나'를 콘솔에서도 못 본다.
 *   무엇을 띄울지 고르는 판단은 tickerPush 한 곳에만 있다(여기서 또 거르면 두 곳이 된다).
 * ⚠ 옛 코드는 #log 가 없으면 맨 앞에서 return 해 버려 **띠까지 같이 죽었다.**
 *   그래서 띠를 먼저 부른다 — 순서가 곧 계약이다. */
function log(msg, cls = 't-info') {
  if (typeof tickerPush === 'function') tickerPush(msg, cls);
  if (typeof IS_LOCAL_DEV !== 'undefined' && IS_LOCAL_DEV) console.debug(`[${cls}] ${msg}`);
}

/* 2026-08-18: 지도 좌표는 캐릭터의 발이다. 고정 -26px에서 화살을 시작하면 확대 배율과
 * 캐릭터 크기에 따라 무릎에서 나가므로, 현재 화면에 그려진 스프라이트의 활·상체 높이를 쓴다. */
function combatProjectileAnchor(pos, actor = null, source = false) {
  const projected = map.project(pos);
  const fallback = { x: projected.x, y: projected.y - (source ? 42 : 48) };
  const layer = document.getElementById('fx-layer');
  const sprite = actor && actor.el && actor.el.querySelector
    ? actor.el.querySelector('.char-png, .mob-png, .mob-emoji, .char') : null;
  if (!layer || !sprite || typeof sprite.getBoundingClientRect !== 'function') return fallback;
  const layerRect = layer.getBoundingClientRect();
  const rect = sprite.getBoundingClientRect();
  if (!(rect.width > 0) || !(rect.height > 0)) return fallback;
  const flipped = !!(actor.el.classList
    && (actor.el.classList.contains('flip') || actor.el.classList.contains('face-left')));

  /* 2026-08-21 — 기병 공격 시트는 빈 여백 때문에 .char-png 폭이 걷기의 3배로 늘어난다.
   * 가로 발사점은 폭이 고정된 .char-wrap 중심과 걷기 칸 폭을 기준으로 잡는다.
   * 세로 좌표와 표적 중심은 기존 계산을 유지한다. */
  let x;
  if (source) {
    const wrap = actor.el.querySelector('.char-wrap');
    const wrapRect = wrap && typeof wrap.getBoundingClientRect === 'function'
      ? wrap.getBoundingClientRect() : null;
    const baseW = wrapRect && wrapRect.width > 0 ? wrapRect.width : rect.width;
    const cx = wrapRect && wrapRect.width > 0 ? wrapRect.left + wrapRect.width / 2 : projected.x;
    const forward = Math.max(0, Math.min(0.5,
      (typeof TUNE === 'object' ? (TUNE.ARROW_BOW_FORWARD ?? 0.28) : 0.28)));
    x = cx + (flipped ? -forward : forward) * baseW;
  } else {
    x = rect.left + rect.width * 0.5;
  }
  return {
    x: x - layerRect.left,
    y: rect.top - layerRect.top + rect.height * (source ? 0.46 : 0.45) + (source ? 10 : 0),
  };
}

/* 2026-08-25 — 화살 길이는 style.css 의 --arrow-len 과 맞춘다. 그림의 화살촉은
 * 원본 300px 중 270px 지점이라 꼬리 회전축에서 길이의 0.9만큼 앞에 있다. */
const ARROW_LEN_PX = 170;
const ARROW_TIP_RATIO = 0.9;
function fireArrow(from, to, sourceSquad = null, targetSquad = null) { // 궁병 화살 투사체 (화면 좌표 기반 fx)
  // 혼전 슬롯은 지도 좌표이므로 화살도 같은 표시 좌표를 투영해야 회전·줌에서 어긋나지 않는다.
  const sourcePos = sourceSquad && typeof squadVisualGeo === 'function'
    ? squadVisualGeo(sourceSquad) : from;
  const targetPos = targetSquad && typeof squadVisualGeo === 'function'
    ? squadVisualGeo(targetSquad) : to;
  const p1 = combatProjectileAnchor(sourcePos, sourceSquad, true);
  const p2 = combatProjectileAnchor(targetPos, targetSquad, false);
  const d = document.createElement('div');
  d.className = 'arrow-fx';
  const dx = p2.x - p1.x, dy = p2.y - p1.y;
  const distance = Math.hypot(dx, dy);
  const travel = Math.max(0, distance - ARROW_LEN_PX * ARROW_TIP_RATIO);
  const tx = distance > 0 ? dx * travel / distance : 0;
  const ty = distance > 0 ? dy * travel / distance : 0;
  const ang = Math.atan2(dy, dx) * 180 / Math.PI;
  d.style.left = p1.x + 'px';
  d.style.top = p1.y + 'px';
  d.style.transform = `rotate(${ang}deg)`;
  document.getElementById('fx-layer').appendChild(d);
  requestAnimationFrame(() => {
    d.style.transform = `translate(${tx}px, ${ty}px) rotate(${ang}deg)`;
  });
  setTimeout(() => d.remove(), 420);
}

/* ---------- 거점 툴팁 (마우스 오버 설명) ---------- */
let mapTip = null;
let mapTipHideTimer = null;
let mapTipOwner = null;
function hideMapTip() {
  if (mapTipHideTimer) clearTimeout(mapTipHideTimer);
  mapTipHideTimer = null;
  if (mapTip) mapTip.style.display = 'none';
  mapTipOwner = null;
}
function hideMapTipFor(el) {
  if (mapTipOwner === el) hideMapTip();
}
function scheduleMapTipHide() {
  if (mapTipHideTimer) clearTimeout(mapTipHideTimer);
  const ms = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.MAP_TIP_CLICK_HIDE_MS ?? 1200) : 1200));
  mapTipHideTimer = setTimeout(hideMapTip, ms);
}
/* 툴팁은 pointer-events를 켜야 해서 마커가 지도 클릭을 가로챈다 →
 * 자체 클릭 기능이 없는 마커는 movePos(마커 위치)를 넘겨 클릭을 이동 명령으로 전달.
 * 자체 클릭이 있는 마커(무역지점·상단·나루터)는 movePos 생략. */
function addTip(el, textFn, movePos) {
  el.style.pointerEvents = 'auto';
  if (movePos) {
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const p = typeof movePos === 'function' ? movePos() : movePos;
      if (p) commandMove(p.slice());
    });
  }
  // 클릭 뒤 포인터가 마커 위에 그대로 있어도 설명 패널이 화면을 오래 가리지 않게 한다.
  el.addEventListener('click', scheduleMapTipHide);
  el.addEventListener('mouseenter', () => {
    if (mapTipHideTimer) { clearTimeout(mapTipHideTimer); mapTipHideTimer = null; }
    if (!mapTip) {
      mapTip = document.createElement('div');
      mapTip.id = 'map-tip';
      document.body.appendChild(mapTip);
    }
    mapTipOwner = el;
    mapTip.textContent = typeof textFn === 'function' ? textFn() : textFn;
    mapTip.style.display = 'block';
  });
  el.addEventListener('mousemove', (e) => {
    if (!mapTip) return;
    const x = Math.min(e.clientX + 14, window.innerWidth - 260);
    mapTip.style.left = x + 'px';
    mapTip.style.top = (e.clientY + 16) + 'px';
  });
  el.addEventListener('mouseleave', () => hideMapTipFor(el));
}

function floatText(pos, text, good = false, combat = false, scale = 1, critical = false) {
  const px = map.project(pos);
  const d = document.createElement('div');
  d.className = 'float-text' + (good ? ' good' : '') + (combat ? ' combat' : '')
    + (combat && critical ? ' critical' : '');
  d.style.left = px.x + 'px';
  // 전투 숫자는 발 좌표가 아니라 캐릭터 머리 위에서 시작한다.
  d.style.top = (px.y - (combat ? 120 : 50)) + 'px';
  d.textContent = text;
  if (combat) d.style.setProperty('--hit-float-scale', String(Math.max(0, Number(scale) || 1)));
  document.getElementById('fx-layer').appendChild(d);
  setTimeout(() => d.remove(), combat ? 1200 : 1000);
  return d;
}

/* ==================== 지오코딩 ==================== */
/* [카카오 API 연동 지점] — 발급키를 넣고 아래 주석을 해제하면
 * geocodeDong의 Nominatim 폴백보다 먼저 사용됨. 지도 렌더링은 MapLibre 유지
 * (카카오 지도로 바꾸면 3D 기울임 불가 — 헌법 참조). 교체 범위는 이 함수 하나뿐.
const KAKAO_REST_KEY = '여기에_REST_API_키';
async function geocodeKakao(q) {
  const r = await fetch(
    `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(q)}&size=1`,
    { headers: { Authorization: 'KakaoAK ' + KAKAO_REST_KEY } });
  const j = await r.json();
  if (j.documents && j.documents.length) {
    return { pos: [+j.documents[0].x, +j.documents[0].y], name: q };
  }
  return null;
}
*/
/* Nominatim 사용정책(초당 1건) 준수 — 연타·동시 호출을 1.1초 간격으로 직렬화 */
let nominatimNext = 0;
async function nominatimThrottle() {
  const now = Date.now();
  const wait = Math.max(0, nominatimNext - now);
  nominatimNext = Math.max(now, nominatimNext) + 1100; // 슬롯 선점 → 동시 호출도 순차 대기
  if (wait) await new Promise(r => setTimeout(r, wait));
}

async function geocodeDong(q) {
  q = q.trim().replace(/\s+/g, '');
  if (!q) return null;
  // 1) 서울 동 로컬 테이블
  const key = Object.keys(DONG_COORDS).find(k => k === q || k === q + '동' || k.replace('동', '') === q);
  if (key) return { pos: DONG_COORDS[key].slice(), name: key };
  // 2) 경기·인천 지원군 시 테이블
  const cityKey = Object.keys(SUPPORT_CENTERS).find(k =>
    k === q || k === q + '시' || k === q + '군' || k.replace(/[시군]$/, '') === q);
  if (cityKey) return { pos: SUPPORT_CENTERS[cityKey].slice(), name: cityKey };
  // (카카오 키 연동 시: if (typeof geocodeKakao === 'function') { const k = await geocodeKakao(q); if (k) return k; })
  // 3) Nominatim 폴백: 서울 우선 → 전국 (원군 지역 대응)
  for (const prefix of ['서울 ', '']) {
    try {
      await nominatimThrottle(); // 사용정책(초당 1건) — Enter 연타 시 IP 차단 방지
      const r = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(prefix + q)}&format=json&limit=1&countrycodes=kr`,
        { headers: { 'Accept-Language': 'ko' } });
      const j = await r.json();
      if (j.length) {
        const pos = [+j[0].lon, +j[0].lat];
        // '서울 평택' 같은 오매칭 방지: 서울 프리픽스 결과가 서울 밖이면 전국 검색으로
        if (prefix === '서울 ' && !guAt(pos)) continue;
        return { pos, name: q };
      }
    } catch (e) { /* 네트워크 실패 → 다음 */ }
  }
  return null;
}

/* ==================== 도로 라우팅 (OSRM) ==================== */
let routeInflight = 0;
let routeWaiting = 0;
const ROUTE_MAX_INFLIGHT = 4;
const ROUTE_MAX_WAITING = 24;
const ROUTE_CACHE_MAX = 500;
const routeCache = new Map();

function routeCacheKey(from, to) {
  const keyPoint = p => `${Number(p[0]).toFixed(4)},${Number(p[1]).toFixed(4)}`;
  return `${keyPoint(from)}>${keyPoint(to)}`;
}
function routeFallback(from, to) {
  const dest = typeof clampMoveBeforeHan === 'function'
    ? clampMoveBeforeHan(from, to)
    : to.slice();
  return { coords: [from.slice(), dest.slice()], distance: haversine(from, dest), fallback: true };
}
function cloneRoute(route) {
  return { coords: route.coords.map(p => p.slice()), distance: route.distance, fallback: route.fallback === true };
}
function rememberRoute(key, route) {
  if (routeCache.has(key)) routeCache.delete(key);
  while (routeCache.size >= ROUTE_CACHE_MAX) routeCache.delete(routeCache.keys().next().value);
  routeCache.set(key, cloneRoute(route));
}

async function fetchRoute(from, to) {
  const key = routeCacheKey(from, to);
  if (routeCache.has(key)) {
    const cached = routeCache.get(key);
    routeCache.delete(key);
    routeCache.set(key, cached);
    return cloneRoute(cached);
  }
  /* 2026-08-14: 대기 중인 호출을 세야 공개 서버 폭주 시 직선 폴백이 실제로 작동한다.
   * inflight는 상한 4를 넘지 않으므로 그 값으로 폭주를 판정하면 분기가 영원히 죽는다. */
  if (routeWaiting >= ROUTE_MAX_WAITING) {
    const fallback = routeFallback(from, to);
    return cloneRoute(fallback);
  }
  routeWaiting++;
  try {
    while (routeInflight >= ROUTE_MAX_INFLIGHT) await new Promise(r => setTimeout(r, 120));
  } finally {
    routeWaiting--;
  }
  routeInflight++;
  try {
    const route = await fetchRouteRaw(from, to);
    if (!route.fallback) rememberRoute(key, route);
    return cloneRoute(route);
  } finally {
    routeInflight--;
  }
}
async function fetchRouteRaw(from, to) {
  const urls = [
    `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${from[0]},${from[1]};${to[0]},${to[1]}?overview=full&geometries=geojson`,
    `https://router.project-osrm.org/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}?overview=full&geometries=geojson`,
  ];
  for (const url of urls) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      const json = await response.json();
      if (json.routes && json.routes.length) {
        return { coords: json.routes[0].geometry.coordinates, distance: json.routes[0].distance };
      }
    } catch (_) { /* 다음 서버 또는 직선 폴백 */ }
  }
  return routeFallback(from, to);
}

function buildPath(coords) { // 누적거리 계산
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + haversine(coords[i - 1], coords[i]));
  return { coords, cum, total: cum[cum.length - 1] };
}
function pointAlong(path, dist) { // 경로 위 dist(m) 지점 보간
  const { coords, cum, total } = path;
  if (dist >= total) return coords[coords.length - 1];
  let i = 1;
  while (cum[i] < dist) i++;
  const seg = cum[i] - cum[i - 1] || 1;
  const t = (dist - cum[i - 1]) / seg;
  return [
    coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t,
    coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t,
  ];
}
