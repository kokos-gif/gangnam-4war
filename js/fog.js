/* ===================================================================
 * fog.js — 전장의 안개 (강남 전용 · **표시 전용**)
 *
 * 왜 있나
 *   "시작되자마자 확 오픈되니 탐험하는 맛이 없다"(2026-08-07 사용자).
 *   가 보지 않은 곳을 덮어 두고 발로 밟은 만큼 열어 준다.
 *
 * ⚠ **게임 로직은 한 줄도 안 건드린다.**
 *   AI 전쟁·수비대·영웅 순찰·점령 판정·전투는 안개를 모른다. 적은 여전히 플레이어를
 *   보고, 계산도 전부 그대로 돈다. 안개가 바꾸는 것은 **'보이느냐' 하나뿐**이다.
 *   이래야 밸런스가 안 흔들리고, 버그가 나도 보기만 이상하지 판이 안 깨진다.
 *   ⚠ 게임성으로 확장하려면(시야 밖 적을 실제로 못 보게 하기 등) **그건 별개 결정이다** —
 *     그 순간 AI·수비대·영웅 행동이 전부 영향을 받아 밸런스를 다시 재야 한다.
 *     이 파일에 조건을 하나 더 얹는 식으로 슬쩍 넘어가지 말 것.
 *
 * ── 왜 MapLibre 레이어가 아니라 캔버스인가 (2026-08-07 개정) ──
 *   처음엔 fill 레이어에 검정을 90% 깔았다. 결과는 안개가 아니라 **가림막**이었다.
 *   fill 레이어는 경계가 칼같이 잘리고 블러도 텍스처도 못 넣는다(MapLibre 한계).
 *   그래서 지도 위에 캔버스를 한 장 얹고 직접 그린다:
 *     ① 화면 전체를 안개로 덮고  ② 탐사한 동을 **블러로 부드럽게 뚫고**
 *     ③ 구름 무늬를 겹치고      ④ 아주 느리게 흐르게 한다.
 *   캔버스는 지도 라벨 위에 오므로 안개 속 지명·도로도 같이 가려진다(그게 맞다).
 *
 * ── 마커는 왜 따로 숨기나 ──
 *   마커는 DOM 오버레이라 캔버스보다 위에 있어 안개로 못 덮는다. display:none 으로 숨긴다.
 *   ⚠ visibility 가 아니라 display 다 — visibility 면 히트박스가 남아 안 보이는 적이 클릭된다.
 *   ⚠ 생성 코드(27곳)는 하나도 안 고쳤다. 마커의 화면좌표는 인라인 transform 에 있고
 *     (util.js sortMarkerDepth 와 같은 자리) 그걸 역투영하면 어느 동인지 알 수 있다.
 *     덕분에 앞으로 누가 새 마커를 만들어도 자동으로 덮인다.
 * =================================================================== */
'use strict';

const FOG = {
  explored: new Set(), // 이미 열린 동 이름
  /* 이 안개가 **몇 번째 판의 것인가**. loop.js 의 gameEpoch 는 startGame 마다 오른다.
   * ⚠ 예전엔 playerKingdom 으로 판을 갈랐는데 **조용히 틀렸다**(2026-08-07 감사):
   *   같은 진영으로 다시 시작하면 진영이 안 바뀌어 초기화가 아예 안 걸렸다 —
   *   죽고 새 판을 시작해도 전에 열어 둔 52동이 그대로 열린 채였고, 불러오기가 넘긴
   *   기록(pending)은 영영 안 집혀 다음에 진영을 바꿀 때 엉뚱한 판에 튀어나왔다.
   *   재시작 판별은 이미 gameEpoch 가 하고 있다(combat.js 예약 스폰 가드와 같은 자리). */
  epoch: -1,
  pending: null,       // 불러오기가 넘겨 준 탐사 기록
  cd: 0,               // 탐사·마커 갱신 스로틀(실시간 초)
  cv: null, ctx: null,       // 화면 캔버스
  mask: null, mctx: null,    // 구멍 마스크(반해상도 — 어차피 흐리므로 절반이면 충분)
  cloud: null,               // 타일링되는 구름 무늬(한 번만 만든다)
  maskDirty: true,           // 지도가 움직였거나 새 동이 열렸다
  t0: 0,                     // 흐름 시작 시각
};

function fogEnabled() { return TUNE.FOG_ON !== 0; }

/** 좌표 → 동 이름. guAt() 대신 inOwnArea(bbox 사전필터)를 쓴다 —
 *  guAt 은 52동 링을 전부 훑어, 마커 300개를 초당 4번 판정하기엔 비싸다. */
function fogDongAt(p) {
  for (const name in OWN_RINGS) if (inOwnArea(name, p)) return name;
  return null;
}

/** 마커 엘리먼트 → 서 있는 동. transform 이 그대로면 직전 답을 재사용한다. */
function fogMarkerDong(el) {
  const t = el.style.transform;
  if (el._fogT === t) return el._fogD;
  const m = MARKER_XY_RE.exec(t);
  let d = null;
  if (m) {
    const ll = map.unproject([+m[1], +m[2]]);
    d = fogDongAt([ll.lng, ll.lat]);
  }
  el._fogT = t; el._fogD = d;
  return d;
}

/* ---------- 구름 무늬 (256×256, 상하좌우로 이어진다) ----------
 * 부드러운 원을 흩뿌려 만든다. 가장자리 원은 반대편에도 한 번 더 찍어 이음매를 없앤다 —
 * 안 그러면 무늬가 흐를 때 타일 경계가 격자로 드러난다. */
function fogMakeCloud() {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d');
  for (let i = 0; i < 56; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const r = 26 + Math.random() * 58;
    // 알파가 낮으면 농담이 안 보여 그냥 단색 덮개가 된다(실측: 폭 21/255 는 티가 안 났다)
    const a = 0.10 + Math.random() * 0.22;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  return cv;
}

/* ---------- 캔버스 붙이기 ---------- */
function fogEnsureCanvas() {
  if (FOG.cv && FOG.cv.parentNode) return true;
  const host = map.getCanvasContainer && map.getCanvasContainer();
  if (!host) return false;
  const cv = document.createElement('canvas');
  cv.className = 'fog-canvas';
  // 지도 캔버스보다 뒤에 붙어 위에 그려지고, 마커(sortMarkerDepth 가 z-index 1 이상을 준다)보다는 아래다
  cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:0;';
  host.appendChild(cv);
  FOG.cv = cv; FOG.ctx = cv.getContext('2d');
  FOG.mask = document.createElement('canvas');
  FOG.mctx = FOG.mask.getContext('2d');
  FOG.cloud = FOG.cloud || fogMakeCloud();
  FOG.t0 = FOG.t0 || Date.now();
  // 지도가 움직이면 구멍 자리도 움직인다
  map.on('move', () => { FOG.maskDirty = true; });
  map.on('zoom', () => { FOG.maskDirty = true; });
  // 옛 방식(fill 레이어)이 남아 있으면 걷어낸다 — 두 겹이 되면 시커멓다
  if (map.getLayer && map.getLayer('gu-fog')) map.removeLayer('gu-fog');
  return true;
}

/** 탐사한 동을 화면좌표 경로로 그린다(반해상도). */
function fogPunchPath(c, k) {
  for (const f of SEOUL_GU.features) {
    if (!FOG.explored.has(f.properties.name)) continue;
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) {
      const ring = poly[0];
      c.beginPath();
      for (let i = 0; i < ring.length; i++) {
        const p = map.project(ring[i]);
        if (i === 0) c.moveTo(p.x * k, p.y * k); else c.lineTo(p.x * k, p.y * k);
      }
      c.closePath();
      c.fill();
    }
  }
}

function fogDraw() {
  const cv = FOG.cv, ctx = FOG.ctx;
  const w = cv.clientWidth | 0, h = cv.clientHeight | 0;
  if (!w || !h) return;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; FOG.maskDirty = true; }

  const K = 0.5; // 마스크 해상도 배율 — 어차피 흐리므로 절반이면 충분하고 블러가 4배 싸진다
  const mw = Math.max(1, (w * K) | 0), mh = Math.max(1, (h * K) | 0);
  if (FOG.mask.width !== mw || FOG.mask.height !== mh) { FOG.mask.width = mw; FOG.mask.height = mh; FOG.maskDirty = true; }

  if (FOG.maskDirty) {
    const c = FOG.mctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.filter = 'none';
    c.fillStyle = '#fff';
    c.fillRect(0, 0, mw, mh);                 // 화면 전체가 일단 안개
    c.globalCompositeOperation = 'destination-out';
    /* 두 번 뚫는다. 한 번만 뚫으면 안 된다 —
     *   ① 흐리게: 가장자리를 뭉개 안개처럼 스며들게 한다.
     *   ② 또렷하게: 동 **안쪽을 확실히** 0 으로 만든다.
     * ②가 없으면 블러가 작은 동을 통째로 삼켜 이미 탐사한 곳도 뿌옇게 남는다
     * (실측 2026-08-07: 낮은 배율에서 열린 동 중심 알파가 0 이어야 하는데 75~82였다). */
    c.filter = `blur(${Math.max(1, TUNE.FOG_BLUR * K)}px)`;
    fogPunchPath(c, K);
    c.filter = 'none';
    fogPunchPath(c, K);
    c.globalCompositeOperation = 'source-over';
    FOG.maskDirty = false;
  }

  const drift = ((Date.now() - FOG.t0) / 1000) * TUNE.FOG_DRIFT;
  const ox = drift % 256, oy = (drift * 0.6) % 256;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = TUNE.FOG_DARK;
  ctx.fillStyle = '#0a0f1c';
  ctx.fillRect(0, 0, w, h);                    // 안개 본체

  // 구름 무늬로 농담을 준다 — 파내는 방향이라 '옅어진 자리'가 생겨 뭉게뭉게 보인다
  if (TUNE.FOG_CLOUD > 0) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = TUNE.FOG_CLOUD;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.fillStyle = ctx.createPattern(FOG.cloud, 'repeat');
    ctx.fillRect(-ox, -oy, w + 256, h + 256);
    ctx.restore();
  }

  // 탐사한 곳을 열어 준다 (마스크의 알파를 그대로 물려받는다 → 가장자리가 스르르)
  ctx.globalCompositeOperation = 'destination-in';
  ctx.globalAlpha = 1;
  ctx.drawImage(FOG.mask, 0, 0, mw, mh, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
}

function fogClearCanvas() {
  if (!FOG.ctx) return;
  const cv = FOG.cv;
  FOG.ctx.setTransform(1, 0, 0, 1, 0, 0);
  FOG.ctx.clearRect(0, 0, cv.width, cv.height);
}

/* ---------- 마커 ---------- */
function fogMarkers(showAll) {
  const els = document.getElementsByClassName('maplibregl-marker');
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    // 동 밖(강·판 밖)에 선 마커는 가리지 않는다 — 나룻배처럼 길을 여는 것이 사라지면 안 된다
    const d = showAll ? null : fogMarkerDong(el);
    const hide = !!d && !FOG.explored.has(d);
    if (el._fogHidden !== hide) { el._fogHidden = hide; el.classList.toggle('fogged', hide); }
  }
}

/* ---------- 열기 ---------- */
/** 지금 위치 기준으로 동을 연다. 새로 열린 게 있으면 true. */
function fogReveal(pos) {
  let opened = false;
  const here = fogDongAt(pos);
  if (here && !FOG.explored.has(here)) { FOG.explored.add(here); opened = true; }
  const r = TUNE.FOG_REVEAL_R;
  for (const n in GU_OFFICE) {
    if (FOG.explored.has(n)) continue;
    if (haversine(pos, GU_OFFICE[n]) <= r) { FOG.explored.add(n); opened = true; }
  }
  return opened;
}

/** 새 판(또는 불러오기) 시작 — 판이 바뀌면 tickFog 가 알아서 부른다. */
function fogInit() {
  FOG.epoch = gameEpoch;
  if (FOG.pending) {                       // 불러오기: 저장된 탐사 기록을 그대로 잇는다
    FOG.explored = new Set(FOG.pending);
    FOG.pending = null;
  } else {
    FOG.explored = new Set();
    // 내 진영 영토는 처음부터 안다 — 자기 나라를 탐험하는 것은 이상하다.
    // 52동 중 9~16동만 열린 채 시작하므로 열어 갈 곳은 충분히 남는다.
    if (TUNE.FOG_OWN_KNOWN !== 0) {
      for (const n in GU_OFFICE) if (guFaction(n) === playerKingdom) FOG.explored.add(n);
    }
  }
  FOG.maskDirty = true;
}

/** 매 틱 — loop.js 가 typeof 로 부른다(부모판엔 이 파일이 없다). */
function tickFog(dt) {
  if (typeof map === 'undefined' || !map || !player || !playerKingdom) return;
  if (!fogEnsureCanvas()) return;
  if (FOG.epoch !== gameEpoch) fogInit();

  if (!fogEnabled()) { fogClearCanvas(); fogMarkers(true); return; } // admin 에서 끄면 즉시 걷힌다

  FOG.cd -= dt;
  if (FOG.cd <= 0) {                       // 탐사·마커는 0.25초마다면 충분하다
    FOG.cd = 0.25;
    if (fogReveal(player.pos)) FOG.maskDirty = true;
    fogMarkers(false);
  }
  fogDraw();                                // 그리기는 매 프레임 — 구름이 흘러야 하므로
}

/** 저장용 — app.js saveGame 이 부른다 */
function fogSnapshot() { return [...FOG.explored]; }
