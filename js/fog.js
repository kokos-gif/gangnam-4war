/* ===================================================================
 * fog.js — 전장의 안개 (강남 전용 · **표시 전용**)
 *
 * 왜 있나
 *   "시작되자마자 확 오픈되니 탐험하는 맛이 없다"(2026-08-07 사용자).
 *   가 보지 않은 동을 덮어 두고 발로 밟은 만큼 열어 준다.
 *
 * ⚠ **게임 로직은 한 줄도 안 건드린다.**
 *   AI 전쟁·수비대·영웅 순찰·점령 판정·전투는 안개를 모른다. 적은 여전히 플레이어를
 *   보고, 계산도 전부 그대로 돈다. 안개가 바꾸는 것은 **'보이느냐' 하나뿐**이다.
 *   이래야 밸런스가 안 흔들리고, 버그가 나도 보기만 이상하지 판이 안 깨진다.
 *   ⚠ 게임성으로 확장하려면(시야 밖 적을 실제로 못 보게 하기 등) **그건 별개 결정이다** —
 *     그 순간 AI·수비대·영웅 행동이 전부 영향을 받아 밸런스를 다시 재야 한다.
 *     이 파일에 조건을 하나 더 얹는 식으로 슬쩍 넘어가지 말 것.
 *
 * 어떻게 가리나 — **마커 생성 코드(27곳)를 하나도 안 고친다.**
 *   모든 마커는 화면좌표가 인라인 transform 에 들어 있다(util.js sortMarkerDepth 와 같은 자리).
 *   그걸 읽어 역투영(map.unproject)하면 그 마커가 어느 동에 서 있는지 알 수 있다.
 *   덕분에 지금 있는 마커도, 앞으로 누가 새로 만드는 마커도 자동으로 덮인다.
 *   transform 이 그대로면 다시 계산하지 않으므로(대부분의 마커는 안 움직인다) 비용이 거의 없다.
 *
 * ⚠ 안개는 **동 폴리곤 위에만** 깔린다 — 판 밖(강북 도심 등)은 원래 놀이터가 아니라 그대로 둔다.
 * =================================================================== */
'use strict';

const FOG = {
  explored: new Set(), // 이미 열린 동 이름
  kingdom: null,       // 이 안개가 누구 것인가 (진영이 바뀌면 새 판이므로 초기화)
  pending: null,       // 불러오기가 넘겨 준 탐사 기록 (있으면 초기화 대신 이걸 쓴다)
  cd: 0,               // 갱신 스로틀(실시간 초)
};

function fogEnabled() { return TUNE.FOG_ON !== 0; }

/** 좌표 → 동 이름. guAt() 대신 inOwnArea(bbox 사전필터)를 쓴다 —
 *  guAt 은 52동 링을 전부 훑어, 마커 200여 개를 초당 4번 판정하기엔 비싸다. */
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

/* ---------- 지도 덮개 ---------- */
function fogEnsureLayer() {
  if (!map.getSource('gu') || map.getLayer('gu-fog')) return;
  // gu-fill·gu-line 보다 **뒤에** 넣어야 그 위를 덮는다. 라벨(symbol) 아래인 건 같다.
  const firstSymbol = map.getStyle().layers.find(l => l.type === 'symbol');
  map.addLayer({
    id: 'gu-fog', type: 'fill', source: 'gu',
    paint: { 'fill-color': '#070b16', 'fill-opacity': 0 },
  }, firstSymbol && firstSymbol.id);
  fogPaint();
}

function fogPaint() {
  if (!map.getLayer('gu-fog')) return;
  const dark = fogEnabled() ? TUNE.FOG_DARK : 0;
  const expr = ['match', ['get', 'name']];
  for (const f of SEOUL_GU.features) {
    const n = f.properties.name;
    expr.push(n, FOG.explored.has(n) ? 0 : dark);
  }
  expr.push(dark); // 표에 없는 폴리곤도 덮어 둔다(있을 리 없지만 새면 안 되는 쪽으로)
  map.setPaintProperty('gu-fog', 'fill-opacity', expr);
}

/* ---------- 마커 ---------- */
function fogMarkers(hideNone) {
  const els = document.getElementsByClassName('maplibregl-marker');
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    // 안개 밖(동 폴리곤 밖)에 있는 것은 가리지 않는다 — 판 밖은 안개의 소관이 아니다
    const d = hideNone ? null : fogMarkerDong(el);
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

/** 새 판(또는 불러오기) 시작 — 진영이 바뀌면 tickFog 가 알아서 부른다. */
function fogInit() {
  FOG.kingdom = playerKingdom;
  if (FOG.pending) {                       // 불러오기: 저장된 탐사 기록을 그대로 잇는다
    FOG.explored = new Set(FOG.pending);
    FOG.pending = null;
  } else {
    FOG.explored = new Set();
    // 내 진영 영토는 처음부터 안다 — 자기 나라를 탐험하는 것은 이상하다.
    // 52동 중 9~16동만 열린 채 시작하므로 '열어 갈 곳'은 충분히 남는다.
    if (TUNE.FOG_OWN_KNOWN !== 0) {
      for (const n in GU_OFFICE) if (guFaction(n) === playerKingdom) FOG.explored.add(n);
    }
  }
  fogPaint();
}

/** 매 틱 — loop.js 가 typeof 로 부른다(부모판엔 이 파일이 없다). */
function tickFog(dt) {
  if (typeof map === 'undefined' || !map || !map.getStyle || !player || !playerKingdom) return;
  fogEnsureLayer();
  if (FOG.kingdom !== playerKingdom) fogInit();
  FOG.cd -= dt;
  if (FOG.cd > 0) return;
  FOG.cd = 0.25;
  if (!fogEnabled()) { fogPaint(); fogMarkers(true); return; } // admin 에서 끄면 즉시 걷힌다
  if (fogReveal(player.pos)) fogPaint();
  fogMarkers(false);
}

/** 저장용 — app.js saveGame 이 부른다 */
function fogSnapshot() { return [...FOG.explored]; }
