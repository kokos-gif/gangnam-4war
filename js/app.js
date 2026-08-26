/* ===================================================================
 * 서울 점령전 — app.js (10/10): 지도 초기화(initMap)·UI 초기화(initUI)·부트스트랩
 * ⚠ 2026-08-23 — 채팅(WebSocket)을 통째로 걷어냈다. 공모전 제출본은 정적 호스팅이라
 *   WS 서버가 없어 "오프라인"으로 뜨는 죽은 창만 남았기 때문이다.
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* ==================== 초기화 ==================== */
const REMOTE_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const LOCAL_MAP_STYLE = 'map-style.json';
const PUBLIC_MAP_POI_CLASSES = [
  'park', 'town_hall', 'library', 'post', 'police', 'fire_station', 'courthouse',
  'community_centre', 'government', 'public_building', 'cemetery', 'stadium',
  'bus', 'rail', 'railway', 'airport',
];

/* 2026-08-18 — 제출 화면에 주거지·아파트·상업 상호가 노출되지 않게 공공 라벨만 남긴다. */
function applyPublicMapLabelsOnly() {
  const style = map && map.getStyle ? map.getStyle() : null;
  for (const layer of (style && style.layers) || []) {
    if (layer.type !== 'symbol') continue;
    const sourceLayer = layer['source-layer'];
    if (sourceLayer === 'poi') {
      const publicOnly = ['match', ['get', 'class'], PUBLIC_MAP_POI_CLASSES, true, false];
      const current = map.getFilter(layer.id);
      map.setFilter(layer.id, current ? ['all', current, publicOnly] : publicOnly);
    } else if (sourceLayer === 'housenumber'
        || (sourceLayer === 'place' && !/^label_(city|state|country)/.test(layer.id))) {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
  }
}

async function chooseMapStyle() {
  try {
    const response = await fetch(REMOTE_MAP_STYLE, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await response.json();
    return { style: REMOTE_MAP_STYLE, local: false };
  } catch (e) {
    console.warn('[map] 원격 스타일을 불러오지 못해 로컬 지도로 시작합니다.', e);
    return { style: LOCAL_MAP_STYLE, local: true };
  }
}

/* ==================== 대체지도 — 자동(밴 감지) + 수동(메뉴 지도변경) ==================== */
/* 원격 스타일(liberty)이 쓰는 소스 이름. 이 소스의 레이어만 껐다 켠다 — 게임 레이어는 불가침. */
const REMOTE_MAP_SOURCES = ['openmaptiles', 'ne2_shaded'];
/* 8초 안에 이만큼 실패하면 밴으로 본다. 로드 직후 타일 10여 장이 한꺼번에 나가므로
 * 진짜 밴이면 1초 안에 넘고, 순간적으로 한두 장 놓치는 정도로는 안 넘는다. */
const TILE_FAIL_LIMIT = 5;
const TILE_FAIL_WINDOW_MS = 8000;

let offlineBaseReady = false;   // 대체 소스·레이어를 얹었나 (딱 한 번)
let offlineBaseOn = false;      // 지금 대체지도가 보이나
let baseSwapBusy = false;       // 전환 중 재진입 금지 (fetch await 사이 이벤트 대비)
let remoteVisBackup = null;     // 온라인 레이어 가시성 스냅숏 — 복귀 때 그대로 되돌린다
let onlineMinZoomBackup = null; // 온라인 복귀 때 되돌릴 minZoom
let tileFails = [];

/* 타일 URL 을 절대 URL 로 — MapLibre 는 타일을 웹 워커에서 받는데 워커에는 document base 가
 * 없어 상대 경로가 "Failed to construct 'Request'" 로 죽는다(2026-08-25 실측).
 * new URL() 은 {z} 중괄호를 퍼센트 인코딩해 템플릿을 깨므로 문자열로 잇는다. */
function withAbsoluteTiles(spec) {
  if (!spec.tiles) return spec;
  const dir = location.origin + location.pathname.replace(/[^/]*$/, '');
  return Object.assign({}, spec, {
    tiles: spec.tiles.map(t => /^[a-z]+:\/\//i.test(t) ? t
      : t[0] === '/' ? location.origin + t
      : dir + t),
  });
}

/* 대체 소스·레이어를 게임 레이어 아래에 한 번만 얹는다. 처음엔 전부 숨김 —
 * 보이게 하는 것은 setBaseMap 몫이다. */
async function ensureOfflineBase() {
  if (offlineBaseReady) return true;
  let off;
  try {
    off = await (await fetch(LOCAL_MAP_STYLE)).json();
  } catch (e) {
    console.error('[map] 대체지도 스타일(map-style.json)을 못 읽었다', e);
    return false;
  }
  const layers = (map.getStyle().layers) || [];
  const firstGameLayer = layers.find(l => l.source && !REMOTE_MAP_SOURCES.includes(l.source));
  const before = firstGameLayer ? firstGameLayer.id : undefined;
  for (const [id, spec] of Object.entries(off.sources)) {
    if (!map.getSource(id)) map.addSource(id, withAbsoluteTiles(spec));
  }
  for (const layer of off.layers) {
    if (map.getLayer(layer.id)) continue;
    map.addLayer(layer, before);
    map.setLayoutProperty(layer.id, 'visibility', 'none');
  }
  offlineBaseReady = true;
  return true;
}

/* 밑그림 전환 — 가시성만 뒤집는다.
 * map.setStyle 금지: 게임이 얹은 영토(gu-fill)·경로·던전 레이어가 전부 날아간다.
 * 온라인 복귀는 일괄 visible 이 아니라 스냅숏 복원이다 — 일괄로 켜면
 * applyPublicMapLabelsOnly 가 꺼 둔 주소·상호 라벨(실명 금지 규칙)이 되살아난다. */
async function setBaseMap(offline) {
  if (baseSwapBusy || offline === offlineBaseOn) return;
  baseSwapBusy = true;
  try {
    if (offline && !(await ensureOfflineBase())) return;
    for (const l of (map.getStyle().layers || [])) {
      if (l.id.startsWith('off-')) {
        map.setLayoutProperty(l.id, 'visibility', offline ? 'visible' : 'none');
        continue;
      }
      const isRemote = l.source ? REMOTE_MAP_SOURCES.includes(l.source) : l.type === 'background';
      if (!isRemote) continue;
      if (offline) {
        if (!remoteVisBackup) remoteVisBackup = {};
        remoteVisBackup[l.id] = map.getLayoutProperty(l.id, 'visibility') || 'visible';
        map.setLayoutProperty(l.id, 'visibility', 'none');
      } else if (remoteVisBackup && remoteVisBackup[l.id] !== undefined) {
        map.setLayoutProperty(l.id, 'visibility', remoteVisBackup[l.id]);
      }
    }
    if (offline) {
      /* 대체 타일은 z9 아래가 없다(소스 minzoom 아래는 로드 자체가 안 됨). WASD 판은
       * WASD_ZOOM_MIN=13 이 하한이라 무관하지만 기본 조작은 z0 까지 빠질 수 있다. */
      onlineMinZoomBackup = map.getMinZoom();
      if (onlineMinZoomBackup < 9) map.setMinZoom(9);
    } else {
      if (onlineMinZoomBackup !== null) { map.setMinZoom(onlineMinZoomBackup); onlineMinZoomBackup = null; }
      /* 밴 중 실패해 오류로 캐시에 남은 타일은 저절로 재시도되지 않는다 — 소스 캐시를
       * 비워 다시 받게 한다. 내부 API 라 전부 존재 확인 뒤에만 부른다. 없으면 그냥 넘어간다. */
      const caches = map.style && map.style.sourceCaches;
      if (caches) {
        for (const id of REMOTE_MAP_SOURCES) {
          if (caches[id] && typeof caches[id].reload === 'function') caches[id].reload();
        }
      }
    }
    offlineBaseOn = offline;
    const btn = document.getElementById('basemap-btn');
    if (btn) btn.classList.toggle('on', offline);
  } finally {
    baseSwapBusy = false;
  }
}

/* 온라인 타일이 짧은 시간에 몰아서 실패하면(밴) 자동으로 대체지도로 넘어간다. */
function watchBaseMapTiles() {
  map.on('error', (ev) => {
    if (offlineBaseOn) return;
    if (!REMOTE_MAP_SOURCES.includes(ev.sourceId)) return;
    const status = ev.error && ev.error.status;
    if (status === 204 || status === 404) return;
    const now = performance.now();
    tileFails = tileFails.filter(t => now - t < TILE_FAIL_WINDOW_MS);
    tileFails.push(now);
    if (tileFails.length >= TILE_FAIL_LIMIT) {
      console.warn('[map] 온라인 밑그림이 응답하지 않아 대체지도로 갈아탄다.');
      setBaseMap(true);
    }
  });
}

function runInitStep(label, action) {
  try { return action(); }
  catch (error) { console.error(`[init] ${label} 실패`, error); return null; }
}
async function runInitStepAsync(label, action) {
  try { return await action(); }
  catch (error) { console.error(`[init] ${label} 실패`, error); return null; }
}

/* 2026-08-24 — 인트로는 지도 fetch를 기다리지 않고 먼저 보이되, 실제 출정은 지도 레이어와
 * 거점 초기화가 끝난 뒤에만 시작한다. 페이지 수명 동안 한 번 만들어지는 부트 약속이다. */
let appMapReadyPromise = null;
function waitForAppMapReady() {
  return appMapReadyPromise || Promise.resolve();
}

async function initMap() {
  const mapStyle = await chooseMapStyle();
  map = new maplibregl.Map({
    container: 'map',
    // 2026-08-13 사용자 확인: 정상망은 상세 지도, 원격 스타일 불능일 때만 로컬판으로 시작한다.
    style: mapStyle.style,
    center: [127.0450, 37.5070], // 강남 3구 중심 (역삼·대치 사이)
    zoom: 12.9,
    pitch: 45,      // 3D 기울이기
    /* 한강을 등지는 구도가 기본이다 — 강남이 강 아래(남쪽)에 있는 대로 보여야 한다.
     * 170 은 판을 180도 돌려 압구정이 강북처럼 보이게 만들었다(2026-08-06 되돌림).
     * ⚠ 2026-08-05 에 "겹친 캐릭터가 헷갈린다"는 이유로 돌렸었는데, 그 원인은 회전이
     *   아니라 마커에 깊이가 없던 것이었다(310개 중 39%가 앞뒤 반대). 지금은
     *   util.js sortMarkerDepth 가 매 프레임 z 를 매기므로 회전과 무관하게 맞는다.
     * ⚠ 캐릭터 좌우반전은 map.project 기준이라(util.js facesLeft) 회전을 바꿔도 그대로 맞는다. */
    bearing: -10,
    attributionControl: { compact: true },
  });
  map.on('styledata', () => {
    if (typeof map.isStyleLoaded === 'function' && !map.isStyleLoaded()) return;
    if (typeof restoreDungeonRasterLayers === 'function') {
      runInitStep('styledata 던전 레이어 복구', () => restoreDungeonRasterLayers());
    }
  });
  /* 참조를 들고 있는 이유: WASD 판에서 추적 카메라가 이 컨트롤을 우리 것으로 갈아 끼운다
   * (js/wasd_move.js). 기본 컨트롤은 easeTo 라 추적 중에는 눌러도 듣지 않는다. */
  const navControl = new maplibregl.NavigationControl({ visualizePitch: true });
  map.addControl(navControl, 'top-right');
  window.navControl = navControl;
  if (mapStyle.local) {
    /* 부팅부터 통째로 대체지도다(원격 스타일 fetch 실패). 온라인 레이어가 아예 없으므로
     * 수동 복귀는 불가능 — 버튼을 잠근다. 새로고침하면 다시 온라인을 시도한다. */
    offlineBaseReady = true; offlineBaseOn = true;
    map.setMinZoom(9);
    const bmBtn = document.getElementById('basemap-btn');
    if (bmBtn) {
      bmBtn.classList.add('on'); bmBtn.disabled = true;
      bmBtn.title = '온라인 지도를 못 불러와 대체지도로 시작했습니다 — 새로고침하면 다시 시도합니다';
    }
  } else {
    watchBaseMapTiles();
  }
  // 줌에 따라 마커 축소/확대
  function updateUnitScale() {
    const z = map.getZoom();
    /* Z0 = '이 크기가 적정'으로 사용자가 확정한 기준 줌(2026-08-08). 건물(--bs)·유닛(--us)이
     * 이 지점을 공유한다 — 한쪽만 옮기면 두 곡선의 이음매가 어긋나 줌 도중 크기가 튄다. */
    const Z0 = 15.3;
    // 유닛(캐릭터·라벨): 줌16부터 확대(상한 1.7 · z17≈1.27 · z18≈1.62), Z0~16 은 1.0 고정.
    // 줌아웃(<Z0)은 지수 0.7 로 축소(하한 0.35) — 옛 곡선은 z14.5 까지 1.0 에 묶여 있어서
    // 줌아웃할수록 병사가 지도를 더 많이 덮었다(건물 --bs 와 같은 병). z12.9 는 하한이라 그대로.
    const us = z >= 16
      ? Math.min(1.7, Math.pow(2, (z - 16) * 0.35))
      : z >= Z0 ? 1
      : Math.max(0.35, Math.pow(2, (z - Z0) * 0.7));
    /* 건물·거점 아이콘+라벨 스케일(--bs). 줌15=1.0.
     * 줌인(>15): 지수 0.6 → **0.35**, 1.8배부터는 증가율을 절반으로 낮춘다.
     * ⚠ 옛 곡선은 z16 에서 1.52배(성 227px) · z17 에서 2.30배(345px)라, 골목이 보일 만큼
     *   당기면 성 하나가 화면 폭의 3분의 1을 먹었다. 새 곡선은 z16 1.27배(190px) ·
     *   z17 1.62배(243px)로 억제한다. 다만 1.8배에서 딱 멈추면 이후 줌인 두세 단계가
     *   전혀 반응하지 않아 건물이 지도에 붙은 스티커처럼 보인다. 1.8배 뒤에는 지수 0.175로
     *   계속 키우고 3.2배에서만 안전 제한한다 — 가까이 보면 커지되 화면을 갑자기 덮지 않는다.
     * ⚠ **캐릭터 크기는 여기서 안 정해진다** — 줌15~16 구간의 병사 크기는 --char-scale(훈련장 값)이
     *   정한다. 병사까지 줄이려면 훈련장에서 캐릭터 배율을 낮출 것. */
    /* 줌아웃(<Z0): 지수 0.7 → **0.95**, 하한 0.33 → 0.30 (2026-08-08 2차 · 사용자 지시
     * "줌아웃했을 때 커지는 크기 — 여기서 더 작아져야 함").
     * ⚠ 여기서 재는 것은 화면 픽셀이 아니라 **아이콘이 지도에서 덮는 실제 거리(m)** 다.
     *   줌을 한 단계 빼면 지도는 2배로 축소되는데 지수가 0.7 이면 아이콘은 1.62배만 줄어서,
     *   결과적으로 **줌아웃할수록 아이콘이 땅을 더 많이 덮었다**(레벨당 +23%). 픽셀로는 작아지니
     *   숫자만 보면 안 보이고, 눈에는 "줌아웃하니 커진다"로 보인다 — 사용자가 지적한 그 현상이다.
     *   지수 0.95 는 그 증가를 레벨당 +3.5% 로 눌러 사실상 고정폭으로 만든다.
     * 실측(성 스프라이트가 덮는 폭): z15 569→502m · z14 700→520m · z12.9(시작) 880→731m.
     * ⚠ 다른 건물용 --bs의 Z0와 1.8배 이전 곡선은 그대로다 — 사용자가 적정하다고 고른 z15.3 부근은 바뀌지 않고,
     *   이번 수정은 예전 상한에 닿은 뒤의 고배율 구간만 이어 준다. Z0를 옮기면 적정 기준점까지
     *   바뀐다는 뜻이므로 화면을 다시 받아 보기 전에는 옮기지 말 것. */
    const B0 = Math.pow(2, (Z0 - 15) * 0.35);          // Z0 지점의 --bs (=1.075) — 이음매를 맞추는 상수
    const zoomInBs = B0 * Math.pow(2, (z - Z0) * 0.35);
    // 1.8배 이후는 부드러운 무릎(soft knee): 값은 이어지면서 증가율만 절반으로 낮아진다.
    const bs = z >= Z0
      ? Math.min(3.2, zoomInBs <= 1.8 ? zoomInBs : 1.8 * Math.sqrt(zoomInBs / 1.8))
      : Math.max(0.30, B0 * Math.pow(2, (z - Z0) * 0.95));
    /* 2026-08-15: 2.56은 상한이 아니라 증가율이 완만해지는 무릎이다. 그 위로는 sqrt로
     * 계속 커지고 안전 상한만 6.0이다. 다른 건물은 완만한 --bs 곡선을 그대로 쓴다.
     * 2026-08-21: 지수 1.0이라 줌 한 단계에 성만 2배가 되던 민감도를 TUNE으로 뺐다.
     * (z - Z0)에 곱하므로 기준 줌 15.3의 크기는 지수와 무관하게 B0로 고정된다. */
    const castleExp = Math.max(0.2, Math.min(1.0,
      (typeof TUNE === 'object' ? (TUNE.CASTLE_ZOOM_EXP ?? 0.5) : 0.5)));
    const castleZoomInBs = B0 * Math.pow(2, (z - Z0) * castleExp);
    const castleBs = z >= Z0
      ? Math.min(6.0, Math.sqrt(castleZoomInBs * Math.min(2.56, castleZoomInBs)))
      : bs;
    // 지방성·지방군영 전용 스케일 --bsv: 줌인은 --bs와 동일, 줌아웃은 더 가파르게 축소(하한도 낮춤)
    // → 경기·인천 33개 도시×2건물이 전국 줌아웃에서 화면을 덜 채우게 (서울 성보다 작은 격)
    const bsv = z >= 15
      ? Math.min(2.6, Math.pow(2, (z - 15) * 0.6))
      : Math.max(0.35, Math.pow(2, (z - 15) * 0.6)); // 줌아웃 축소를 --bs보다 살짝만 강하게(과축소 완화)
    document.documentElement.style.setProperty('--us', us.toFixed(3));
    document.documentElement.style.setProperty('--bs', bs.toFixed(3));
    document.documentElement.style.setProperty('--bsv', bsv.toFixed(3));
    document.documentElement.style.setProperty('--castle-bs', castleBs.toFixed(3));
    document.body.classList.toggle('far-zoom', z < 12); // 시야가 넓으면 이름표/게이지 숨김
  }
  map.on('zoom', updateUnitScale);
  // 회전·기울기·이동도 project 결과를 매 프레임 바꾼다. 줌에만 연결하면 혼전 슬롯이
  // 다음 120ms 전투 갱신까지 옛 카메라 좌표에 남아 있다가 한 번에 튄다.
  map.on('move', () => {
    if (typeof refreshBattleCrowdOffsets === 'function') refreshBattleCrowdOffsets();
  });
  updateUnitScale();
  const mapReady = new Promise(resolve => {
    map.on('load', async () => {
      try {
        runInitStep('① 공개 지도 라벨', applyPublicMapLabelsOnly);
        runInitStep('⑥ initDungeon', () => {
          if (typeof initDungeon === 'function') initDungeon();
        });
        runInitStep('② 로컬 수면 레이어', () => {
          if (mapStyle.local) {
            const waterGeo = {
              type: 'FeatureCollection',
              features: WATER_POLYS.map((ring) => ({
                type: 'Feature', properties: {},
                geometry: { type: 'Polygon', coordinates: [ring] },
              })),
            };
            map.addSource('base-water', {
              type: 'geojson', data: waterGeo,
              attribution: '&copy; OpenStreetMap contributors',
            });
            map.addLayer({
              id: 'base-water-fill', type: 'fill', source: 'base-water',
              paint: {
                'fill-color': '#79b9d0',
                'fill-opacity': 0.92,
                'fill-outline-color': '#5798b2',
              },
            }, 'off-rail');
          }
        });
        runInitStep('③ 플레이어 경로 레이어', () => {
          map.addSource('player-route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          map.addLayer({
            id: 'player-route-line', type: 'line', source: 'player-route',
            paint: { 'line-color': '#2f5fb3', 'line-width': 4, 'line-dasharray': [1.5, 1.5], 'line-opacity': .8 },
          });
        });
        await runInitStepAsync('④ loadKingdomLayers', loadKingdomLayers);
        runInitStep('⑤ initSites', () => initSites()); // 소굴·나룻배·상단·학당·지원 거점은 sites 계통이 한 번에 초기화
        runInitStep('⑤b initFarming', () => {
          if (typeof initFarming === 'function') initFarming();
        });
        // 3D 건물 반투명화 — 건물 뒤 유닛이 공중에 뜬 것처럼 보이는 착시 방지
        runInitStep('⑦ 3D 건물 투명도', () => {
          for (const l of map.getStyle().layers) {
            if (l.type === 'fill-extrusion') {
              map.setPaintProperty(l.id, 'fill-extrusion-opacity', 0.45);
            }
          }
        });
      } finally {
        resolve();
      }
    });
  });
  map.on('click', ev => {
    if (document.getElementById('hud').classList.contains('hidden')) return;
    /* ⌨ WASD 판에서는 지도 클릭 이동을 쓰지 않는다 (2026-08-18 대개편).
     * 좌클릭이 공격이 됐기 때문에, 여기가 살아 있으면 때릴 때마다 이동 명령이 같이 나가
     * 캐릭터가 제 발로 적에게 걸어간다.
     * ⚠ 원판(index.html)은 지금까지 그대로 클릭 이동으로 논다 — 두 판 비교가 목적이다.
     *   그래서 지우지 않고 가른다. 상점·나룻배 등의 자동 이동은 commandMove 를 직접
     *   부르는 쪽에 두 판 모두 살아 있다. */
    if (typeof wasdMode === 'function' && wasdMode()) return;
    commandMove([ev.lngLat.lng, ev.lngLat.lat]);
  });
  // 우클릭(드래그 회전 아님) → 통합 패널 [부대] 탭 (舊 우클릭 팝업 자리)
  let rcDown = null;
  const cont = map.getContainer();
  cont.addEventListener('mousedown', ev => { if (ev.button === 2) rcDown = [ev.clientX, ev.clientY]; });
  cont.addEventListener('contextmenu', ev => {
    ev.preventDefault();
    if (rcDown && Math.hypot(ev.clientX - rcDown[0], ev.clientY - rcDown[1]) < 6
        && !document.getElementById('hud').classList.contains('hidden')) {
      openPanel('unit');
    }
    rcDown = null;
  });
  return mapReady;
}

/* 2026-08-21 — 설정창의 임시 공격 시험은 장비·재화를 건드리지 않고 전직·전투 자원만 최대로 맞춘다. */
function activateCavalrySkillTest() {
  if (typeof TEST_CAVALRY_BUTTON !== 'boolean' || !TEST_CAVALRY_BUTTON) return false;
  if (!player || player.state === 'dead') {
    log('🐎 게임을 시작한 뒤 기병 테스트를 사용할 수 있습니다', 't-info');
    return false;
  }
  const maxRank = RANKS[RANKS.length - 1];
  const oldRank = player.rank;
  player.rankIdx = RANKS.length - 1;
  player.baseMax = maxRank.troops;
  player.buffUntil = 0;
  player.elite = true;
  player.mounted = true;
  player.rank = `특임대·${TYPES[player.type].eliteName}`;
  player.recalcMax();
  player.troops = player.maxTroops;
  player.injured = 0;
  player.permaLost = 0;
  player.healTimer = 0;
  playerMp = typeof mpMax === 'function' ? mpMax() : TUNE.MP_MAX;
  player.stamina = player.staminaMax;
  player.skill1ReadyAt = 0;
  player.skill2ReadyAt = 0;
  player.skill3ReadyAt = 0;
  player.skill4ReadyAt = 0;
  if (typeof resetPlayerSkills === 'function') resetPlayerSkills();
  wins = Math.max(wins, maxRank.need);
  const winsEl = document.getElementById('hud-wins');
  if (winsEl) winsEl.textContent = meritText();
  player.renderChar();
  player.renderGauge();
  updateHUD();
  updatePromoteBtn();
  floatText(player.pos, `🐎 ${TYPES[player.type].mountName} 테스트`, true);
  log(`🐎 기병 공격 테스트 준비 완료 — ${TYPES[player.type].mountName} · 특임대 · 병력/공력/스태미너 최대`, 't-win');
  return true;
}

function initUI() {
  // 본게임은 튜토리얼 뒤 4국 중 하나를 직접 고른다. 주소 지오코딩·객장 분기는
  // 예전 저장본의 자동 재출정만 읽을 수 있게 남기고, 새 시작 화면에는 노출하지 않는다.
  function selectedJoin(k, label) {
    if (!KINGDOMS[k]) return null;
    return { kingdom: k, role: '선택', label: label || `${KINGDOMS[k].label.split(' ')[0]}군` };
  }
  function classifyJoin(g) {
    if (g && g.kingdom && KINGDOMS[g.kingdom]) return selectedJoin(g.kingdom);
    if (guAt(g.pos)) return null; // 강남 3구 본토 — 동 소속 그대로
    const sup = supportAt(g.pos);
    if (sup) return { kingdom: sup.kingdom, role: '지원군', label: `${sup.city} 지원군` };
    const aux = localStorage.getItem('auxKingdom');
    if (aux && KINGDOMS[aux]) return { kingdom: aux, role: '객장', label: `${g.name} 객장` };
    return 'need-aux'; // 객장 소속 미지정 → 선택 UI
  }
  let nationStarting = false;
  /* 2026-08-24 — 국가 버튼의 짧은 성격 문구는 진영 표를 단일 출처로 삼는다. */
  document.querySelectorAll('.main-kingdom-btn').forEach(b => {
    const k = KINGDOMS[b.dataset.k], line = b.querySelector('.mk-line');
    if (k && line) line.textContent = k.tagline || k.slogan || '';
  });
  document.querySelectorAll('.main-kingdom-btn').forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.k;
    if (nationStarting || !KINGDOMS[k]) return;
    nationStarting = true;
    const short = KINGDOMS[k].label.split(' ')[0];
    const cap = KINGDOMS[k].capital;
    const g = { name: `${short} 본성`, pos: (CAPITAL_POS[cap] || GU_OFFICE[cap]).slice(), kingdom: k };
    try {
      localStorage.setItem('mainKingdom_v1', k);
      localStorage.setItem('lastAddr', JSON.stringify(g));
    } catch (e) {}
    try {
      await waitForAppMapReady();
      await startGame(g.name, g.pos, false, selectedJoin(k));
    }
    finally { nationStarting = false; }
  }));

  document.querySelectorAll('.speed-btn').forEach(b => {
    b.addEventListener('click', () => {
      // 2026-08-06: 인삼이 배속을 안 건드리므로 여기서 아이템 효과를 해제할 일이 없다
      setSpeed(+b.dataset.s);
      updateHUD();
    });
  });
  { const b = document.getElementById('pause-btn');
    if (b) b.addEventListener('click', () => setGamePaused(!gamePaused));
  }
  { const row = document.getElementById('cavalry-test-row');
    const b = document.getElementById('cavalry-test-btn');
    const enabled = typeof TEST_CAVALRY_BUTTON === 'boolean' && TEST_CAVALRY_BUTTON;
    if (row) row.classList.toggle('hidden', !enabled);
    if (b) b.addEventListener('click', activateCavalrySkillTest);
  }
  if (typeof wireVodCheat === 'function') wireVodCheat();

  document.getElementById('tonic-btn').addEventListener('click', () => {
    if (player && player.drinkTonic()) updateTonicBtn();
  });
  document.getElementById('promote-btn').addEventListener('click', () => {
    const nr = nextRank();
    if (!nr || wins < nr.need) return;
    const oldRank = player.rank;
    player.rankIdx++;
    player.baseMax = nr.troops;      // 버프 기준선 = **병종 배수를 얹기 전** 계급표 숫자
    player.buffUntil = 0;            // 승급 시 병참 버프 초기화
    player.recalcMax();              // 병종 체력 배수 반영 (창병 200 → 240)
    player.troops = player.maxTroops; // 신병 충원 — 부상/영구손실 리셋
    player.injured = 0; player.permaLost = 0; player.healTimer = 0;
    if (nr.elite) {
      player.elite = true;
      player.rank = `특임대·${TYPES[player.type].eliteName}`;
      log(`⭐⭐ 특임대 전직! ${TYPES[player.type].name} → ${TYPES[player.type].eliteName} (병력 200명, 공방 ×1.25)`, 't-win');
      log(`🐎 이제 ${STABLE_POS[playerKingdom] ? guShort(STABLE_POS[playerKingdom].gu) + '성' : '수도'} 기마훈련소에서 기병 전직 가능!`, 't-info');
    } else {
      player.rank = nr.name;
      log(`⭐ ${nr.name} 승급! 병력 ${nr.troops}명 — ${player.retreatThreshold}명 남으면 강제 퇴각`, 't-win');
    }
    player.renderChar();
    player.renderGauge();
    updateHUD();
    updatePromoteBtn();
  });

  // 단축 버튼은 표에서 만든다 — 표에 줄이 늘면 여기는 그대로 둔다
  for (const key of Object.keys(TIMED_ITEMS)) {
    const b = document.getElementById('q-' + key);
    if (b) b.addEventListener('click', () => useTimedItem(key));
  }
  initPanel(); // 통합 정보 패널 탭 배선 (hud.js)
  document.getElementById('shop-close').addEventListener('click', () => {
    document.getElementById('shop').classList.add('hidden');
    if (typeof clearCastleShop === 'function') clearCastleShop();
  });
  document.getElementById('academy-close').addEventListener('click', () => {
    document.getElementById('academy').classList.add('hidden');
  });
  document.getElementById('armory-close').addEventListener('click', () => {
    document.getElementById('armory').classList.add('hidden');
  });

  document.getElementById('tilt-btn').addEventListener('click', () => {
    /* ⌨ WASD 판은 추적 카메라가 pitch 를 들고 있다 — easeTo 는 다음 프레임 jumpTo 에
     * 덮여 죽으므로 cam 값을 직접 바꾼다. (window.__wasd 는 wasd_move.js 의 디버그 훅) */
    if (typeof wasdMode === 'function' && wasdMode() && window.__wasd) {
      const c = window.__wasd.cam;
      c.pitch = c.pitch > 5 ? 0 : Math.min(TUNE.WASD_PITCH_MAX ?? 60, 55);
      return;
    }
    map.easeTo({ pitch: map.getPitch() > 5 ? 0 : 55, duration: 700 });
  });
  document.getElementById('basemap-btn').addEventListener('click', () => {
    setBaseMap(!offlineBaseOn);
  });

  // 퇴각·전멸 뒤에도 현재 판을 유지한다. 새로고침은 영토·몹·아이템 진행을 전부 잃게 한다.
  document.getElementById('revive-btn').addEventListener('click', () => revivePlayer());

  /* ===================== 싱글게임 저장/불러오기 (강남 전용) =====================
   * 캐릭터(병종·계급·병력)·골드·아이템(무기/갑옷/유니크/소모품)·전과를
   * 브라우저 localStorage에 저장. 공유 0-diff 파일(combat/hud/mob/squad)은 건드리지 않고
   * (⚠ loop.js는 0-diff가 아니다 — 2026-07-29 실측 5줄 차이. 예전 주석의 오기)
   * 여기(app.js·강남 전용)에만 얹는다. 로직은 loop.js의 주소변경 keep 객체 규칙을 따른다.
   * ※ 동 소유권(영토)은 저장 대상 아님 — 불러오면 전장은 새로 시작, 캐릭터/재산/전적만 복원. */
  const SAVE_KEY = 'gangnamSave_v1';
  let saveReadError = '';
  const readSave = () => {
    saveReadError = '';
    const text = localStorage.getItem(SAVE_KEY);
    if (!text) return null;
    try {
      const save = normalizeGameSave(JSON.parse(text));
      if (!save) saveReadError = '저장본 형식이 오래됐거나 손상되어 불러올 수 없습니다.';
      return save;
    } catch (e) {
      saveReadError = '저장본이 손상되어 불러올 수 없습니다.';
      return null;
    }
  };
  function saveSummary(s) {
    const d = new Date(s.ts), p2 = n => String(n).padStart(2, '0');
    return `💾 ${s.addr.name} · ${s.char.rank} · 💰${s.gold}냥 · 전과 ${meritText(s.wins)} · 저장 ${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
  }
  function refreshLoadBtn() {
    const btn = document.getElementById('load-save-btn'), info = document.getElementById('save-info');
    const s = readSave();
    if (btn) btn.classList.toggle('hidden', !s);
    if (info) info.textContent = s ? saveSummary(s) : saveReadError;
  }
  function saveGame() {
    if (typeof tutorialModeActive === 'function' && tutorialModeActive()) { log('첫 출정은 연습 전장이라 저장되지 않습니다', 't-info'); return; }
    if (!player || player.state === 'dead') { log('저장할 게임이 없습니다 — 먼저 출정하세요', 't-info'); return; }
    let addr = null; try { addr = JSON.parse(localStorage.getItem('lastAddr') || 'null'); } catch (e) {}
    const s = {
      v: 1, ts: Date.now(),
      addr: addr && addr.pos ? { name: addr.name, pos: addr.pos } : { name: document.getElementById('hud-addr').textContent || '주둔지', pos: player.pos.slice() },
      kingdom: playerKingdom, homeland: !!guAt(player.pos),
      // 캐릭터 (임시 병참 버프만 빼고, 병종 체력·영구 모병 상한은 보존)
      char: {
        type: player.type, rankIdx: player.rankIdx, rank: player.rank, elite: player.elite, mounted: player.mounted,
        troopScaleVersion: 2, // 2026-08-12: 병력 원복 완료 표식(v1은 잘못 30%로 축소된 저장본)
        baseMax: player.baseMax, troops: Math.min(Math.max(0, player.troops), player.permanentMaxTroops), injured: player.injured, permaLost: player.permaLost,
        research: bResearchSnapshot(), researchPending: buildingSnapshot(),
      },
      // 골드 · 무기 · 아이템
      gold: player.gold, weaponTier: player.weaponTier, weaponTierEquipped: player.weaponTierEquipped !== false,
      goldPillMul: player.goldPillMul || 1,
      ginseng: player.ginseng, jerky: player.jerky, // 🫚홍삼은 2026-08-06 개편에서 인삼에 흡수
      // 툴이 등록한 물약 — 가방(개수)과 켜져 있는 효과를 통째로. 몇 종이 늘어도 이 두 줄뿐이다
      bag: typeof potionBag === 'object' ? potionBag : undefined,
      potionOn: typeof POTION_ON === 'object' ? POTION_ON : undefined,
      /* ⚠ 위 `bag` 은 **물약** 가방이다(옛 이름이라 못 바꾼다 — 바꾸면 옛 세이브의 물약이 사라진다).
       * 주운 장착 아이템 가방은 `itemBag` 으로 따로 둔다. 옛 세이브엔 이 열쇠가 없어 빈 가방이 된다. */
      itemBag: typeof bag === 'object' ? bag : undefined,
      materials: typeof materialBag === 'object' ? materialBag : undefined,
      recruitStack: player.recruitStack || 0, recruitPct: player.recruitPct || 0, buck: player.buck || 0,
      // 빠른칸 배치 — 안 넣으면 불러올 때마다 사용자가 잡아 둔 자리가 날아간다
      quickBar: typeof quickBar !== 'undefined' ? quickBar : undefined,
      weaponItem: player.weaponItem, shieldItem: player.shieldItem,
      helmItem: player.helmItem, armorItem: player.armorItem,
      trinketItem1: player.trinketItem1, trinketItem2: player.trinketItem2,
      // 학당 영구 연구(병법=이속·진법=공속) — 영구 자산이므로 저장 대상
      tacticsBonus: player.tacticsBonus || 0, formationBonus: player.formationBonus || 0,
      academy: academySnapshot(), // 진행 중 연구(남은 초) — 비용을 선불로 냈으므로 반드시 함께 저장
      wins, // 전적
      mp: Math.round(playerMp), // 공력 — 지금은 소모처가 없지만, 스킬이 온 뒤 이게 빠져 있으면
                                // 저장/불러오기가 공짜 공력 리필이 된다(감사 2026-08-06)
      // 🌫 탐사 기록 — 안 넣으면 불러올 때마다 지도가 다시 캄캄해져 걸어 둔 게 전부 사라진다
      fog: typeof fogSnapshot === 'function' ? fogSnapshot() : undefined,
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { log('저장 실패 — 브라우저 저장공간 오류', 't-battle'); return; }
    floatText(player.pos, '💾 저장!', true);
    log('💾 저장 완료 — 캐릭터·골드·아이템·전적이 저장되었습니다', 't-win');
    refreshLoadBtn();
  }
  function applySave(s) {
    const c = s.char;
    player.type = c.type; player.rankIdx = c.rankIdx; player.rank = c.rank;
    player.elite = c.elite; player.mounted = c.mounted;
    // 저장본의 baseMax 는 배수를 얹기 전 숫자다 — 그대로 넣고 recalcMax 로 다시 얹는다.
    // (여기서 배수를 또 곱하면 저장/불러오기를 반복할수록 병력이 불어난다)
    bResearchRestore(c.research); buildingRestore(c.researchPending);
    // ⚠ 연구를 **먼저** 복원한 뒤 recalcMax — 순서가 바뀌면 신속보급 단계가 병력에 안 실린다
    player.baseMax = c.baseMax; player.recalcMax();
    player.injured = c.injured || 0; player.permaLost = c.permaLost || 0;
    player.gold = s.gold;
    // 구 저장본 호환: 불리언 2개(강화/철제) → 등급제. 철제=3등급, 강화=2등급으로 승계
    player.weaponTier = s.weaponTier || (s.ironWeapon ? 3 : s.weaponPlus ? 2 : 0);
    player.goldPillMul = Math.max(1, Number(s.goldPillMul) || 1);
    // 구 저장본 호환: 남아 있던 홍삼은 인삼으로 환산해 돌려준다(버리면 재산이 증발한다)
    player.ginseng = Math.min(TUNE.GINSENG_MAX, (s.ginseng || 0) + (s.redGinseng || 0));
    player.jerky = s.jerky;
    /* 물약 가방·효과 복원. ⚠ 표에서 사라진 물약은 버린다 — 먹을 수 없는 개수가 남으면
     *   인벤토리에 안 뜨는 유령이 되고, 왜 안 줄어드는지 아무도 못 찾는다(장착과 같은 규약). */
    potionBag = {};
    for (const [id, n] of Object.entries(s.bag || {}))
      if (POTION_BY_ID[id] && n > 0) potionBag[id] = n;
    POTION_ON = {};
    for (const [axis, b] of Object.entries(s.potionOn || {}))
      if (b && b.until > Date.now() && POTION_BY_ID[b.id]) POTION_ON[axis] = b;
    /* 장착 아이템 가방 — 물약과 같은 규약이다. 표에서 사라졌거나 이번 시즌에 안 도는
     * 종류(쌍검·도끼)는 버린다. 안 버리면 인벤토리에 뜨는데 못 끼는 유령이 된다. */
    bag = {};
    for (const [id, n] of Object.entries(s.itemBag || {}))
      if (ITEM_BY_ID[id] && itemInPlay(ITEM_BY_ID[id]) && n > 0) bag[id] = n;
    materialBag = {};
    for (const [id, n] of Object.entries(s.materials || {}))
      if (FARMING_BY_ID[id] && Number.isFinite(Number(n)) && n > 0) materialBag[id] = Math.floor(n);
    if (typeof quickRestore === 'function') quickRestore(s.quickBar);
    player.recruitStack = s.recruitStack || 0;
    player.recruitPct = s.recruitPct || 0;
    player.recruitMul = 1 + player.recruitPct / 100;
    player.buck = s.buck || 0;
    player.recalcMax();   // 영구 상한 보너스를 복원 직후 반영 (안 하면 다음 상한 변화 때까지 안 먹는다)
    // 병종 체력·고급모병서까지 상한에 반영된 뒤 넣어야 저장 병력이 중간값에서 잘리지 않는다.
    player.troops = Math.min(c.troops, player.maxTroops);
    /* 불러오기는 **표에서 다시 찾아 끼운다** — 저장본의 수치를 그대로 믿지 않는다.
     * 밸런스를 고친 뒤 옛 저장본을 열면 옛 수치가 되살아나는데, 그게 지금 표와 다르다는
     * 것을 아무도 못 본다(툴에서 5 로 바꿨는데 게임은 3 인 상태). 표가 정본이다.
     * 표에서 사라진 아이템이면 조용히 빈손이 된다 — 없는 수치가 남아 있는 것보다 낫다. */
    player.equipItem(null);
    player.weaponTierEquipped = s.weaponTierEquipped !== false;
    /* 구 저장본의 단일 unique는 장신구 1로 승계한다. 더 오래된 저장본에서 무기류가
     * unique에 들어 있어도 equipItem이 cat을 보고 무기 칸으로 자동 이관한다. */
    for (const [saved, slot] of [[s.weaponItem, 'weapon'], [s.shieldItem, 'shield'],
      [s.helmItem, 'helm'], [s.armorItem, 'armor'],
      [s.trinketItem1 || s.unique, 'trinket1'], [s.trinketItem2, 'trinket2']]) {
      const def = saved && UNIQUE_ITEMS.find(d => d.id === saved.id);
      if (def) player.equipItem(def, slot);
    }
    const stashedWeapon = typeof stashIncompatibleWeaponForType === 'function'
      ? stashIncompatibleWeaponForType(c.type) : null;
    if (stashedWeapon) log(`🎽 저장된 [${stashedWeapon.name}]은(는) 현재 병종이 쓸 수 없어 가방으로 이동했습니다`, 't-info');
    player.tacticsBonus = s.tacticsBonus || 0; player.formationBonus = s.formationBonus || 0;
    academyRestore(s.academy); // 진행 중 연구 복원 (구 저장본은 빈 값 → 잔재만 정리)
    // 공력 복원 — mp 필드가 없는 구 저장본은 가득 채워 준다(불이익 없음)
    playerMp = typeof s.mp === 'number' ? Math.max(0, Math.min(TUNE.MP_MAX, s.mp)) : TUNE.MP_MAX;
    wins = s.wins || 0;
    document.getElementById('hud-wins').textContent = meritText();
    player.renderChar(); player.renderGauge(); updateHUD(); updatePromoteBtn();
  }
  async function loadGame() {
    const s = readSave();
    if (!s) { log(saveReadError || '저장된 게임이 없습니다', 't-info'); return; }
    await waitForAppMapReady();
    // 저장된 주둔지에서 새 전장 시작 → 저장된 캐릭터/재산/전적을 덮어씌운다
    const join = selectedJoin(s.kingdom, `${KINGDOMS[s.kingdom].label.split(' ')[0]}군`);
    // 구 주소 기반 옛 저장본도 이제 저장된 국가가 정본이다. 이 값을 갱신하지 않으면
    // 불러온 뒤 다시 저장할 때 다른 판의 lastAddr가 섞이고, 재시작 소속도 뒤집힐 수 있다.
    try { localStorage.setItem('lastAddr', JSON.stringify({ ...s.addr, kingdom: s.kingdom })); } catch (e) {}
    document.getElementById('start-overlay').classList.add('hidden');
    // 🌫 탐사 기록은 startGame **전에** 넘긴다 — 첫 tickFog 가 초기화할 때 이걸 집어간다.
    //   뒤에 넣으면 이미 '새 판'으로 초기화된 뒤라 걸어 둔 기록이 날아간다.
    if (typeof FOG === 'object' && s.fog) FOG.pending = s.fog;
    await startGame(s.addr.name, s.addr.pos, false, join);
    applySave(s);
    const pend = Object.keys(academyPending).length;
    log(`📂 불러오기 완료 — ${s.addr.name} · ${player.rank} · 💰${player.gold}냥 · 전과 ${meritText()}`
      + (pend ? ` · 📚 진행 중이던 연구 ${pend}건 이어서 진행` : ''), 't-win');
  }
  { const b = document.getElementById('save-btn'); if (b) b.addEventListener('click', saveGame); }
  { const b = document.getElementById('load-save-btn'); if (b) b.addEventListener('click', loadGame); }
  refreshLoadBtn();
  /* 2026-08-24 — 메인 페이지가 저장 UI의 기존 판정·불러오기를 그대로 쓰는 창구다. */
  window.hasSavedGame = () => !!readSave();
  window.loadSavedGame = loadGame;
}

async function initApp() {
  /* 2026-08-24 — 인트로·튜토리얼은 지도를 안 쓴다. 원격 지도 스타일 fetch(app.js:39,
     최대 4초) 뒤로 밀리면 첫 화면이 그만큼 빈 화면이 된다. 지도 준비는 백그라운드에서
     시작하고, 첫 화면은 기다리지 않고 바로 띄운다.
     initUI()가 먼저여야 window.hasSavedGame을 만들어 저장본의 [이어하기]가 표시된다. */
  appMapReadyPromise = initMap();
  initUI();
  if (typeof initTutorialUI === 'function') initTutorialUI();
  if (typeof initIntro === 'function') initIntro();
  await appMapReadyPromise;
}
initApp();
