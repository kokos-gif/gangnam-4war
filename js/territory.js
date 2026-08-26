/* ===================================================================
 * 서울 점령전 — territory.js (7/10): 삼국 영토 레이어·구 점령(tickCapture)·보급 아이템·구청 수비대
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* ==================== 삼국 영토 레이어 ==================== */
function initialFaction(guName) {
  for (const [key, k] of Object.entries(KINGDOMS)) if (k.gus.includes(guName)) return key;
  return 'neutral';
}
const guOwner = {};  // 동적 소유권 (점령으로 변동)
const guState = {};  // 구별 점령 상태 { owner, attacker, progress, marker, fillEl, labelEl }
const capitalLabels = {}; // 원래 주요거점 위치의 표시만 동적 소유권에 맞춘다
function guFaction(guName) {
  return guOwner[guName] || initialFaction(guName);
}
function isCapitalGu(guName) {
  return Object.values(KINGDOMS).some(k => k.capital === guName);
}
function capitalLabelText(key, k) {
  return guFaction(k.capital) === key
    ? `${k.label} 본성 · ${k.capital}`
    : `${guShort(k.capital)}성 (본성 함락)`;
}
function updateCapitalLabels() {
  for (const [key, k] of Object.entries(KINGDOMS)) {
    if (!k.capital || !capitalLabels[key]) continue;
    capitalLabels[key].textContent = capitalLabelText(key, k);
  }
}
/* 주요거점 등장점 — 성 그림과 포개지지 않게 지정한 거처 동 안에서 무작위로 고른다. */
function majorHubSpawnPoint(k, minM = 120, maxM = 260, homeDong = null) {
  const cap = homeDong || (KINGDOMS[k] && KINGDOMS[k].capital);
  const center = cap && (CAPITAL_POS[cap] || GU_OFFICE[cap]);
  if (!center) return null;
  const lo = Math.max(0, Number(minM) || 0), hi = Math.max(lo, Number(maxM) || lo);
  for (let t = 0; t < 24; t++) {
    const p = offsetPoint(center, lo + Math.random() * (hi - lo), Math.random() * 360);
    if (!nearHanRiver(p) && inOwnArea(cap, p)) return p;
  }
  return center.slice();
}
function resetGuOwnership() {
  legendPrevTop = null; // 재시작 시 이전 판의 1위 기억으로 가짜 '서열 변동' 로그가 찍히는 것 방지
  for (const f of SEOUL_GU.features) {
    const n = f.properties.name;
    guOwner[n] = initialFaction(n);
    if (guState[n]) {
      guState[n].owner = guOwner[n];
      guState[n].attacker = null;
      guState[n].progress = 0;
      guState[n].frontlineAdded = false;
      guState[n].holdLogged = false;
    }
  }
  updateGuPaint();
  updateLegend();
  updateCapitalLabels();
}

/* 아군 땅인가 — '적진에서는 시설을 못 쓴다' 규칙을 여기 한 곳에 둔다.
 * ⚠ 시설마다 따로 적으면 시설이 늘 때마다 하나씩 빠뜨린다. 실제로 병참·훈련도감·
 *   의원·무기창고·전통시장·고정 무역지점이 전부 적국 땅에서도 그냥 됐다(2026-08-05 실측).
 * 중립(용산 등)도 아군 땅이 아니다 — 요청이 '아군 지역에서만' 이었다. */
function onOwnLand(pos, guName) {
  const gu = guName || guAt(pos);
  return !!gu && guFaction(gu) === playerKingdom;
}
/* ---------- 영토 판정 (point-in-polygon) ---------- */
function pointInRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) &&
        pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function guAt(pos) { // 좌표 → 구 이름 (서울 밖이면 null)
  for (const f of SEOUL_GU.features) {
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) {
      if (pointInRing(pos, poly[0])) return f.properties.name;
    }
  }
  return null;
}
function factionAt(pos) { // 좌표 → 진영 키 (서울 밖 = neutral 취급)
  const gu = guAt(pos);
  return gu ? guFaction(gu) : 'neutral';
}
/* 좌표 → 지원군 지역 (경기·인천) — 해당 없으면 null */
function supportAt(pos) {
  for (const f of SUPPORT_GEO.features) {
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    for (const poly of polys) {
      if (pointInRing(pos, poly[0])) return { city: f.properties.city, kingdom: f.properties.kingdom };
    }
  }
  return null;
}
/* (fortressSVG는 폐기·삭제됨 — 헌법 8조: 성곽은 PNG 스프라이트 SPR_SHEET.bldg 사용) */

/* ---------- 건물/거점 스프라이트 ----------
 * 진영 건물은 img/bld/{ban|jam|ap|dae}/{kind}.webp 의 개별 파일이다.
 * 2026-08-25 — 반포·잠실·압구정 9종은 600×600으로 갈아 부모판 깃발을 없앴다.
 *   대치 9종은 새 그림이 없어 300×300 그대로며 깃발은 이미 「대」로 맞다.
 * ⚠ 화면 크기는 아래 backgroundSize:'100% 100%'와 CSS 상자가 정한다 — 원본 해상도는 안 닿는다.
 * 예전 3×3 시트 좌표를 계속 들고 있으면 대치만 파란 건물 색상회전으로 되돌아가므로,
 * 진영 문자열이 들어오는 경로는 반드시 개별 파일을 쓴다. 진영무관 마차만 옛 시트를 유지한다. */
const BLDG_DISP = 60; // 진영무관 3×3 시트의 화면상 기준 칸 크기(px)
const BLDG_DIR = { wei: 'ban', shu: 'jam', wu: 'ap', jin: 'dae' };
// 서울 밖 지원거점의 옛 3열 시트(vill·barr)만 쓰는 호환 열. 대치 지원거점은 파랑 열 폴백.
const BLDG_COL = { wei: 0, shu: 1, wu: 2, jin: 0 };
// ⚠ 이 열 번호는 **옛 부모 시트(고구려·백제·신라)** 전용이다. 살아 있는 진영 건물은
//    BLDG_DIR 의 개별 파일을 쓴다 — 깃발 글자(반·압·잠·대)는 그 WebP 안에 그려져 있다.
const BLDG_FILE = {
  bldg: ['castle', 'depot', 'trade'],
  boat: [null, 'clinic', 'training'],
  item: [null, 'station', 'stable'],
  academy: ['academy'],
};
const SPR_SHEET = {
  item: 'img/png/item_sta_runway.png',
};
// 진영 건물은 개별 파일, 숫자 열을 받는 진영무관 아이콘은 옛 시트 좌표로 설정한다.
function setSprite(el, sheet, row, colOrFaction) {
  if (!el) return;
  const dir = typeof colOrFaction === 'string' ? BLDG_DIR[colOrFaction] : null;
  const file = dir && BLDG_FILE[sheet] && BLDG_FILE[sheet][row];
  if (file) {
    el.style.backgroundImage = `url('img/bld/${dir}/${file}.webp')`; // 2026-08-25 — 교체한 강남 깃발 자산을 쓴다.
    el.style.backgroundSize = '100% 100%';
    el.style.backgroundPosition = 'center';
    el.classList.remove('spr-jin');
    return;
  }
  if (!SPR_SHEET[sheet]) return;
  el.style.backgroundImage = `url('${SPR_SHEET[sheet]}')`;
  el.style.removeProperty('background-size');
  el.style.removeProperty('background-position');
  const col = typeof colOrFaction === 'number' ? colOrFaction : 0;
  el.style.setProperty('--bx', `${-col * BLDG_DISP}px`);
  el.style.setProperty('--by', `${-row * BLDG_DISP}px`);
  el.classList.remove('spr-jin');
}

/* ==================== 거점 흩뿌리기 (2026-08-08 사용자 지시) ====================
 * 실제 시설 좌표를 그대로 쓰면 진영 건물이 **수도 한두 동에 몰린다.** 실측: 압구정은
 * 영토가 12동인데 건물 일곱이 전부 압구정동·신사동에 있었고, 성에서 300m 안에 셋이 겹쳤다.
 * 건물 스프라이트는 z15 에서 지도 250~570m 폭을 차지하므로 그 간격이면 통째로 포개진다
 * ("가운데만 빽빽하고 양옆은 비어있다").
 *
 * → **겹치는 것만** 자기 진영 땅 안에서 바깥으로 민다. 원본 표는 실측 좌표이므로
 *   필요 없는 건물은 한 발짝도 안 옮긴다(가까운 거리부터 시도해 최소 이동만 한다).
 * ⚠ 옮길 자리는 **자기 진영 영토 + 물 아님**으로 제한한다 — 남의 땅에 서면 그 건물이
 *   적 진영 것으로 판정돼 클릭 동작과 색이 통째로 뒤집힌다.
 * ⚠ 화면에 나가는 이름은 업종 일반명사라(헌법) 좌표가 조금 움직여도 표기가 거짓이 되지 않는다.
 *   반대로 **역참·무역상처럼 이름이 곧 장소인 것은 여기서 밀지 말고 표를 고칠 것**(그래서 STATIONS.wu 는 표에서 옮겼다).
 * ⚠ 게임 시작 때 한 번만 돈다(loadKingdomLayers 의 중복 가드 뒤). 마커를 만들기 전이어야 한다. */
const SITE_MIN_SEP = 600;
function siteSpot(k, from, taken) {
  let best = null, bestGap = -1;
  for (const d of [300, 450, 600, 750, 900]) {   // 가까운 데부터 — 최소 이동
    for (let a = 0; a < 360; a += 15) {
      const p = offsetPoint(from, d, a);
      const gu = guAt(p);
      if (!gu || gu === '용산구' || guFaction(gu) !== k || nearHanRiver(p)) continue;
      const gap = Math.min(...taken.map(q => haversine(p, q)));
      if (gap >= SITE_MIN_SEP) return p;
      if (gap > bestGap) { bestGap = gap; best = p; }
    }
  }
  return best; // 좁은 진영이면 그중 제일 나은 자리 (없으면 null → 원래 자리 유지)
}
function spreadFactionSites() {
  let moved = 0;
  for (const k of Object.keys(KINGDOMS)) {
    if (k === 'neutral' || !KINGDOMS[k].capital) continue;
    const mine = Object.keys(GU_OFFICE).filter(g => g !== '용산구' && guFaction(g) === k);
    /* 고정 장애물 — 옮길 수 없는 것들.
     * ⚠ 성은 **수도만이 아니라 진영의 모든 동**에 있다. 처음엔 수도 성 하나만 봤다가
     *   도곡성↔대치 기마훈련소 135m 같은 쌍이 그대로 남았다(실측 2026-08-08). */
    const taken = mine.map(g => GU_OFFICE[g]);
    // 이름이 곧 장소인 것(역참·무역상)은 여기서 밀지 않는다 — 다만 자리는 차지한 것으로 센다
    if (STATIONS[k]) taken.push(STATIONS[k].pos);
    for (const g of mine) if (TRADE_STATIONS[g]) taken.push(TRADE_STATIONS[g].pos);
    /* 옮길 수 있는 것 — 표에 실좌표가 있는 것만. 폴백 좌표는 마커가 아예 안 그려지므로
     * (territory.js 의 `if (DEPOT_POS[name])` 계열 가드) 여기서도 건드리지 않는다. */
    const slots = [];
    for (const g of mine) {
      if (DEPOT_POS[g])  slots.push({ get: () => DEPOT_POS[g],      set: v => { DEPOT_POS[g] = v; } });
      if (TRAIN_POS[g])  slots.push({ get: () => TRAIN_POS[g].pos,  set: v => { TRAIN_POS[g].pos = v; } });
      if (CLINIC_POS[g]) slots.push({ get: () => CLINIC_POS[g].pos, set: v => { CLINIC_POS[g].pos = v; } });
    }
    if (ACADEMY_POS[k]) slots.push({ get: () => ACADEMY_POS[k].pos, set: v => { ACADEMY_POS[k].pos = v; } });
    if (STABLE_POS[k])  slots.push({ get: () => STABLE_POS[k].pos,  set: v => { STABLE_POS[k].pos = v; } });
    for (const s of slots) {
      const p = s.get();
      if (!taken.some(q => haversine(p, q) < SITE_MIN_SEP)) { taken.push(p); continue; }
      const np = siteSpot(k, p, taken);
      if (np) { s.set(np); taken.push(np); moved++; } else taken.push(p);
    }
  }
  return moved;
}

function addDungeonRasterLayer() {
  if (typeof DUNGEON_FLOORS !== 'object') return;
  /* 2026-08-22 — 던전 그림은 지도 레이어라 DOM 암전으로 가리면 그림까지 사라진다.
   * 지상 지도만 지우도록 층 래스터보다 먼저 검은 배경 레이어를 넣는다. */
  if (!map.getLayer('dungeon-blackout-layer')) {
    map.addLayer({
      id: 'dungeon-blackout-layer', type: 'background',
      layout: { visibility: 'none' },
      paint: { 'background-color': '#05070b' },
    });
  }
  for (const [key, floor] of Object.entries(DUNGEON_FLOORS)) {
    const sourceId = `dungeon-${key.toLowerCase()}`;
    const layerId = `${sourceId}-raster`;
    if (!map.getSource(sourceId)) {
      const b = floor.bbox;
      map.addSource(sourceId, {
        type: 'image', url: floor.image,
        coordinates: [[b.west, b.north], [b.east, b.north], [b.east, b.south], [b.west, b.south]],
      });
    }
    if (!map.getLayer(layerId)) {
      map.addLayer({
        id: layerId, type: 'raster', source: sourceId,
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 1, 'raster-fade-duration': 0 },
      });
    }
  }
}

async function loadKingdomLayers() {
  try {
    if (map.getSource('gu')) return; // 중복 초기화 가드 (재호출 시 마커·소스 이중 생성 방지)
    spreadFactionSites(); // ⚠ 마커를 만들기 전에 — 만든 뒤엔 좌표를 옮겨도 화면이 안 따라온다
    const geo = SEOUL_GU; // seoul_gu.js 전역 — file:// 로 열어도 작동
    map.addSource('gu', { type: 'geojson', data: geo });

    // 라벨(심볼) 레이어 아래에 깔아서 지명/도로 글자는 그대로 보이게
    const firstSymbol = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
    map.addLayer({
      id: 'gu-fill', type: 'fill', source: 'gu',
      paint: { 'fill-color': '#cccccc', 'fill-opacity': 0.2 },
    }, firstSymbol);
    map.addLayer({
      id: 'gu-line', type: 'line', source: 'gu',
      paint: { 'line-color': '#cccccc', 'line-width': 1.6, 'line-opacity': 0.85 },
    }, firstSymbol);

    // 경기·인천 지원군 지역 — 시즌0은 빈 데이터(SUPPORT_GEO.features=[])라 레이어 생성 생략
    // (부모 게임에서 지원군을 다시 켜면 이 가드가 자동으로 레이어를 되살린다)
    if (SUPPORT_GEO.features.length) {
      map.addSource('support', { type: 'geojson', data: SUPPORT_GEO });
      const supColor = ['match', ['get', 'kingdom'],
        'wei', KINGDOMS.wei.color, 'shu', KINGDOMS.shu.color, 'wu', KINGDOMS.wu.color,
        'jin', KINGDOMS.jin.color, '#cccccc'];
      map.addLayer({
        id: 'support-fill', type: 'fill', source: 'support',
        paint: { 'fill-color': supColor, 'fill-opacity': 0.09 },
      }, firstSymbol);
      map.addLayer({
        id: 'support-line', type: 'line', source: 'support',
        paint: { 'line-color': supColor, 'line-width': 1, 'line-opacity': 0.35, 'line-dasharray': [2, 2] },
      }, firstSymbol);
    }

    // 구별 점령 상태 + 구청 거점 마커 (각 구를 잘 보이게)
    for (const f of geo.features) {
      const name = f.properties.name;
      const owner = guFaction(name);
      const el = document.createElement('div');
      el.className = 'gu-office' + (name === '용산구' ? ' neutral-gu' : '');
      el.dataset.depthLayer = '0'; // 2026-08-15 — 확대된 성이 주변 캐릭터를 가리지 않는 배경 레이어
      // 성곽은 전 구 공통 큰 PNG 스프라이트. 용산(중립)은 진영 칸이 없어 0열 사용 + CSS 회색 처리(neutral-gu)
      const fortHTML = `<div class="bldg-sprite fort-sprite"><button type="button" class="castle-door-hit" aria-label="${dongShort(name)}성 성문"></button></div>`;
      el.innerHTML = `
        <div class="gu-capture-status"><div class="gu-cap-label">점령 중 0%</div><div class="gu-cap-bar"><div class="gu-cap-fill"></div></div></div>
        ${fortHTML}
        <span class="gu-office-label">${name === '용산구' ? '용산 중립' : dongShort(name) + (isAlly(name) ? ' 동맹성' : '성' + '★'.repeat(GU_POINTS[name] || 0))}</span>`;
      // 용산(중립)은 Boat_Bcasl-900.png의 성 부분을 CSS(.neutral-gu .fort-sprite)에서 크롭 → 시트 지정 생략
      const fortEl = el.querySelector('.fort-sprite');
      const doorEl = el.querySelector('.castle-door-hit');
      if (fortEl && name !== '용산구') setSprite(fortEl, 'bldg', 0, owner);
      if (isAlly(name)) el.classList.add('ally-gu'); // 동맹성: 성 스프라이트를 70%로 축소(CSS) — 투명도는 쓰지 않는다
      const officePos = GU_OFFICE[name] || CAPITAL_POS[name] || [126.98, 37.55];
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat(officePos).addTo(map);
      guState[name] = {
        owner, attacker: null, progress: 0, frontlineAdded: false, holdLogged: false,
        marker, el, fortEl, doorEl, fillEl: el.querySelector('.gu-cap-fill'), barEl: el.querySelector('.gu-cap-bar'),
        capLabelEl: el.querySelector('.gu-cap-label'), captureEl: el.querySelector('.gu-capture-status'),
      };
      doorEl.addEventListener('click', ev => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!player) return;
        if (haversine(player.pos, officePos) <= TRADE_RADIUS) {
          if (typeof requestCastleShop === 'function') requestCastleShop(name);
          return;
        }
        commandMove(officePos.slice(), '🏰');
        log(`🏰 ${dongShort(name)}성으로 이동 — 도착(${TRADE_RADIUS}m 이내) 후 다시 클릭하면 상점`, 't-info');
      });
      addTip(doorEl, () => {
        const K = KINGDOMS[guFaction(name)];
        const cap = isCapitalGu(name) ? ' · 본성' : '';
        const shop = guFaction(name) === playerKingdom ? '성문 클릭 → 가까우면 상점' : '적 성 상점 이용 불가';
        if (isAlly(name)) {
          const real = DONG_ALIAS[name] ? ` (${name})` : ''; // 별칭 쓰는 곳은 실제 법정동명 병기
          return `🏰 ${dongShort(name)} 동맹성${real} (${K.label}${cap}) · ${dongPoints(name)}★ · 내구도 ${castleHP(name)}\n동맹성 — 모든 수치가 일반 성의 절반. 점령 거점(반경 ${OFFICE_RADIUS}m) · 수비대 ${TUNE.GARRISON_SQ_ALLY}부대(소병력)\n${shop}`;
        }
        // ⚠ 부대 수를 여기 박지 말 것 — admin 에서 편성을 돌리면 툴팁이 거짓말을 한다(헌법: 하드코딩 금지)
        return `🏰 ${guShort(name)}성 (${K.label}${cap}) · ${GU_POINTS[name] || 0}★ · 내구도 ${castleHP(name)}\n점령 거점 — 반경 ${OFFICE_RADIUS}m 주둔 시 영향력 ×3\n수비대 — ★3+ ${TUNE.GARRISON_SQ_S3}부대 · ★2 ${TUNE.GARRISON_SQ_S2}부대 · ★1 ${TUNE.GARRISON_SQ_S1}부대(소병력)\n${shop}`;
      });
      // 병참기지 마커 (백화점/몰) — 실좌표 있는 동에만 (동 37개 전부 깔면 도배)
      if (DEPOT_POS[name]) {
        const dep = document.createElement('div');
        dep.className = 'depot-marker';
        dep.innerHTML = `<div class="bldg-sprite dep-sprite"></div><span class="depot-label">${depotName(name)}</span>`;
        guState[name].depEl = dep.querySelector('.dep-sprite');
        setSprite(guState[name].depEl, 'bldg', 1, guFaction(name));
        new maplibregl.Marker({ element: dep, anchor: 'bottom' }).setLngLat(depotPos(name)).addTo(map);
        bindResearch(dep, 'depot', depotPos(name));
        // ⚠ 문자열이 아니라 **함수**로 넘긴다 — 연구로 값이 바뀌므로 열 때마다 다시 계산해야 한다
        addTip(dep, () => `📦 ${depotName(name)} (${depotPlace(name)})\n`
          + `${DEPOT_DWELL}초 주둔 → 병력 ×${bVal('depot', 'supply')} · 방어 +${pctOf(bVal('depot', 'armor'))} · 완전 충원\n`
          + `${['지속 ' + Math.round(bVal('depot', 'upkeep') / 60) + '분', '반경 ' + Math.round(bVal('depot', 'upkeep')) + 'm 안에서만', '연구 완료 시 항상'][buildingMode()]}\n`
          + `클릭 → 연구창`, depotPos(name));
      }
      // 훈련도감 마커 (운동장) — 실좌표 있는 동에만
      if (TRAIN_POS[name]) {
        const tc = document.createElement('div');
        tc.className = 'train-marker';
        tc.innerHTML = `<div class="bldg-sprite train-sprite"></div><span class="train-label">${guShort(name)} 훈련도감</span>`;
        guState[name].trainEl = tc.querySelector('.train-sprite');
        setSprite(guState[name].trainEl, 'boat', 2, guFaction(name));
        new maplibregl.Marker({ element: tc, anchor: 'bottom' }).setLngLat(trainPos(name)).addTo(map);
        bindResearch(tc, 'train', trainPos(name));
        addTip(tc, () => `🏟️ ${guShort(name)} 훈련도감 (${trainPlace(name)})\n`
          + `${TRAIN_DWELL}초 주둔 → 방어 +${pctOf(bVal('train', 'stamina'))} · 공격 +${pctOf(bVal('train', 'combat'))}`
          + ` · 치명타 +${(bVal('train', 'tactics') * 100).toFixed(0)}%\n클릭 → 연구창`, trainPos(name));
      }
      // 치료소 마커 (종합병원) — 실좌표 있는 동에만
      if (CLINIC_POS[name]) {
        const cl = document.createElement('div');
        cl.className = 'clinic-marker';
        cl.innerHTML = `<div class="bldg-sprite clinic-sprite"></div><span class="clinic-label">${clinicName(name)}</span>`;
        guState[name].clinicEl = cl.querySelector('.clinic-sprite');
        setSprite(guState[name].clinicEl, 'boat', 1, guFaction(name));
        new maplibregl.Marker({ element: cl, anchor: 'bottom' }).setLngLat(clinicPos(name)).addTo(map);
        bindResearch(cl, 'clinic', clinicPos(name));
        addTip(cl, () => `🏥 ${clinicName(name)} (${clinicHospital(name)})\n`
          + `부상병 즉시 일괄치료 · ${CLINIC_DWELL}초 주둔 → 공/방 +${pctOf(bVal('clinic', 'book'))}\n`
          + `클릭 → 연구창`, clinicPos(name));
      }
      // 무역지점 마커 (각 구 최대 지하철역) — 클릭 시 상점
      if (TRADE_STATIONS[name]) {
        const ts = TRADE_STATIONS[name];
        const tr = document.createElement('div');
        tr.className = 'trade-marker';
        // 용산(중립)은 진영 칸 없음 → 기존 이모지, 나머지는 PNG 스프라이트
        const trHTML = name === '용산구' ? `<span class="trade-icon">${TRADE_ICON}</span>`
          : `<div class="bldg-sprite tr-sprite"></div>`;
        tr.innerHTML = `${trHTML}<span class="trade-label">${tradeName(ts.name)}</span>`;
        if (guState[name]) { guState[name].trEl = tr.querySelector('.tr-sprite'); setSprite(guState[name].trEl, 'bldg', 2, guFaction(name)); }
        // 반경 안이면 상점 열기, 멀면 💰 깃발 꽂고 무역상으로 행군 (도착 후 다시 클릭)
        tr.addEventListener('click', ev => {
          ev.stopPropagation();
          if (!player) return;
          if (haversine(player.pos, ts.pos) <= TRADE_RADIUS) { openShop(); return; }
          commandMove(ts.pos.slice(), '💰');
          log(`💰 ${tradeName(ts.name)}으로 이동 — 도착(150m 이내) 후 다시 클릭하면 상점`, 't-info');
        });
        new maplibregl.Marker({ element: tr, anchor: 'bottom' }).setLngLat(ts.pos).addTo(map);
        addTip(tr, `🏪 ${tradeName(ts.name)} (${ts.name})\n클릭 → 멀면 이동, 가까우면 상점`
          + `\n${TRADE_TIER}등급 무기 ${pctUp(weaponOf(TRADE_TIER).atk)} · ${weaponOf(TRADE_TIER).price}냥`);
      }
    }
    resetGuOwnership();

    // 수도 왕관 마커 + 중립지대 마커
    for (const [key, k] of Object.entries(KINGDOMS)) {
      if (!k.capital) continue;
      const el = document.createElement('div');
      el.className = 'capital-marker';
      el.style.borderColor = k.color;
      el.innerHTML = `<span class="crown">👑</span><span class="capital-text">${capitalLabelText(key, k)}</span>`;
      capitalLabels[key] = el.querySelector('.capital-text');
      new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(CAPITAL_POS[k.capital]).addTo(map);
      addTip(el, () => `👑 ${capitalLabelText(key, k)}\n"${k.slogan}"\n함락 시 원래 자리의 이름만 본성 함락으로 바뀝니다`, CAPITAL_POS[k.capital]);
    }
    updateCapitalLabels();
    // 기마훈련소 마커 (각 진영 수도 공원) — 특임대 전직 시 기병 (item 시트 행2, 진영별)
    for (const [k, s] of Object.entries(STABLE_POS)) {
      const el = document.createElement('div');
      el.className = 'stable-marker';
      el.innerHTML = `<div class="bldg-sprite stable-sprite"></div><span class="stable-label" style="border-color:${KINGDOMS[k].color}">${guShort(s.gu)}성 기마훈련소</span>`;
      setSprite(el.querySelector('.stable-sprite'), 'item', 2, k);
      new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(s.pos).addTo(map);
      addTip(el, `🐎 ${guShort(s.gu)}성 기마훈련소 (${s.name})\n특임대(200명)가 가까이에서 [기병으로 전직] 버튼 → 기병 전직\n기병: 이동 ×${MOUNT_SPEED_MUL.toFixed(2)} · 공격력 +${Math.round(MOUNT_ATK_BONUS * 100)}% (보병→기병/창병→마창병/궁병→마궁수)`, s.pos);
    }
    // (시즌0: 중립지대 없음 — 남산 마커 제거)

    // 역참 마커 (객장·원군 집결지) — item 시트 행1, 진영별
    for (const [k, st] of Object.entries(STATIONS)) {
      const el = document.createElement('div');
      el.className = 'station-marker';
      el.innerHTML = `<div class="bldg-sprite station-sprite"></div><span class="station-label" style="border-color:${KINGDOMS[k].color}">${st.name} 상급지 역참</span>`;
      setSprite(el.querySelector('.station-sprite'), 'item', 1, k);
      new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(st.pos).addTo(map);
      addTip(el, `🐎 ${st.name} 상급지 역참 (${KINGDOMS[k].label})\n강남 3구 밖 객장(용병)이 이곳에서 집결·출정`, st.pos);
    }
    addDungeonRasterLayer();

    // 서열판은 통합 패널 [전황] 탭 안이다 — 따로 켤 상자가 없다 (2026-08-06 통합)
  } catch (e) {
    console.error('구 경계 로드 실패', e);
  }
}

/* ---------- 소유권 → 지도 색 갱신 ---------- */
function updateGuPaint() {
  if (!map.getLayer('gu-fill')) return;
  const colorExpr = ['match', ['get', 'name']];
  const opacityExpr = ['match', ['get', 'name']];
  for (const f of SEOUL_GU.features) {
    const name = f.properties.name;
    const k = KINGDOMS[guFaction(name)];
    colorExpr.push(name, k.color);
    opacityExpr.push(name, isAlly(name) ? 0.08 : (isCapitalGu(name) ? 0.5 : 0.22)); // 수도 진하게 · 동맹성 연하게
  }
  colorExpr.push('#cccccc');
  opacityExpr.push(0.15);
  map.setPaintProperty('gu-fill', 'fill-color', colorExpr);
  map.setPaintProperty('gu-fill', 'fill-opacity', opacityExpr);
  map.setPaintProperty('gu-line', 'line-color', colorExpr);
  // 구청 마커 테두리색 + 건물 스프라이트 깃발을 소유 국가에 맞춰 갱신
  for (const [name, st] of Object.entries(guState)) {
    const fac = guFaction(name);
    st.el.style.setProperty('--oc', KINGDOMS[fac].color);
    if (name === '용산구') continue;         // 중립은 진영 칸 없음 (SVG/이모지 유지)
    setSprite(st.fortEl, 'bldg', 0, fac);
    setSprite(st.depEl, 'bldg', 1, fac);
    setSprite(st.trEl, 'bldg', 2, fac);
    setSprite(st.clinicEl, 'boat', 1, fac);
    setSprite(st.trainEl, 'boat', 2, fac);
  }
}
/* 서열 점수판 — 강남판 핵심 UI. 매 점령마다 승점순으로 재정렬, 1위는 👑.
 * (서울판은 고정 순서 표시만 했음 — 서열 논쟁 게임이라 순위 정렬로 개편) */
let legendPrevTop = null; // 1위 교체 감지 → 로그
function updateLegend() {
  const ks = ['wei', 'wu', 'shu', 'jin'];
  const counts = {}, points = {};
  for (const k of ks) { counts[k] = 0; points[k] = 0; }
  for (const f of SEOUL_GU.features) {
    const n = f.properties.name;
    const k = guFaction(n);
    if (!(k in counts)) continue;
    counts[k]++;
    points[k] += dongPoints(n); // 동맹성은 절반 승점
  }
  for (const k of ks) points[k] = Math.round(points[k] * 10) / 10; // 0.5★ 반영 표시
  const box = document.getElementById('legend-rows');
  if (!box) return;
  const order = ks.slice().sort((a, b) => (points[b] - points[a]) || (counts[b] - counts[a]));
  box.innerHTML = '';
  order.forEach((k, i) => {
    const K = KINGDOMS[k];
    const row = document.createElement('div');
    row.className = 'legend-row' + (i === 0 ? ' top-rank' : '');
    row.innerHTML = `<span class="swatch" style="background:${K.color}"></span>`
      + `<span>${i === 0 ? '👑' : (i + 1) + '위'} ${K.label}</span>`
      + `<b style="margin-left:auto">${counts[k]}동 · ${points[k]}★</b>`;
    box.appendChild(row);
  });
  // 1위 교체 알림 — "강남 대장" 서열이 바뀌는 순간
  if (legendPrevTop && legendPrevTop !== order[0]) {
    log(`👑 서열 변동! ${KINGDOMS[order[0]].label.split(' ')[0]}이(가) 강남 대장에 올랐습니다 (${points[order[0]]}★)`, 't-win');
  }
  legendPrevTop = order[0];
}

/* 거점 건물을 클릭하면 연구창 — 학당과 **같은 규칙**이다(반경 밖이면 진군, 안이면 창).
 * ⚠ 적국·중립 건물에서는 못 연다. '적진에서는 모든 행동 금지'(2026-08-05) 와 같은 결이고,
 *   여기만 빠지면 적진 한복판에서 연구를 시작하는 구멍이 남는다. */
function bindResearch(el, kind, pos) {
  el.style.cursor = 'pointer';
  el.addEventListener('click', ev => {
    ev.stopPropagation();
    if (!player) return;
    if (!onOwnLand(pos)) { log(`${BUILDING_RESEARCH[kind].icon} 적국·중립 시설에서는 연구할 수 없습니다`, 't-info'); return; }
    if (haversine(player.pos, pos) <= buildingRadius(kind)) { openBuilding(kind); return; }
    commandMove(pos.slice());
    log(`${BUILDING_RESEARCH[kind].icon} ${BUILDING_RESEARCH[kind].name}으로 이동 — 도착 후 다시 클릭하면 연구`, 't-info');
  });
}

/* ==================== 구 점령 (거점+영향력) ==================== */
let guScanCd = 0;
let enemyEntryOwner = null, enemyEntryPlayer = null, enemyEntryTimer = null;
function updateEnemyEntryWarning() {
  if (!player) return;
  if (enemyEntryPlayer !== player) { enemyEntryPlayer = player; enemyEntryOwner = null; }
  const owner = player.guName ? guFaction(player.guName) : null;
  const enemyOwner = owner && owner !== playerKingdom && owner !== 'neutral' ? owner : null;
  if (enemyOwner && enemyOwner !== enemyEntryOwner) {
    const el = document.getElementById('enemy-entry-warning');
    if (el) {
      el.classList.remove('hidden');
      if (enemyEntryTimer) clearTimeout(enemyEntryTimer);
      enemyEntryTimer = setTimeout(() => el.classList.add('hidden'), 2600);
    }
    log('⚠ 적진에 들어왔습니다.', 't-battle');
  }
  enemyEntryOwner = enemyOwner;
}
function tickCapture(gdt, dt) {
  if (!Object.keys(guState).length) return;
  const squads = [player, ...enemies].filter(s => s && !['dead', 'retreat', 'ferry'].includes(s.state)); // 승선 중 점령 기여 불가
  // 부대 위치 → 소속 구 (0.5초마다 갱신 — 폴리곤 판정 비용 절약)
  guScanCd -= dt;
  if (guScanCd <= 0) {
    guScanCd = 0.5;
    for (const s of squads) s.guName = guAt(s.pos);
    updateEnemyEntryWarning();
  }
  // 구별 국가 가중치 집계 (구청 400m 이내는 ×3)
  const presence = {};
  for (const s of squads) {
    if (!s.guName || !guState[s.guName]) continue;
    const k = s.faction === 'player' ? playerKingdom : s.kingdom;
    if (!k || k === 'neutral') continue;
    // 2026-08-18 — 적군도 플레이어 영토를 침공하고, 구청 주둔 시 정상적으로 점령에 기여한다.
    const office = GU_OFFICE[s.guName];
    const near = office && haversine(s.pos, office) < OFFICE_RADIUS;
    let w = near ? 3 : 1;
    /* 2026-08-23 — 주인공이 직접 성에 서 있으면 수비 한 부대만큼 더 센다.
     * 없으면 대장이 수비병 한 줄과 동급이라 수비를 무너뜨린 뒤에도 점령이 지나치게 길었다. */
    if (s === player && near) w += Math.max(0, Number(
      typeof TUNE === 'object' ? (TUNE.CAPTURE_PLAYER_W ?? 0) : 0));
    (presence[s.guName] = presence[s.guName] || {})[k] = (presence[s.guName][k] || 0) + w;
  }
  for (const [name, st] of Object.entries(guState)) {
    if (name === '용산구') continue; // 중립지대는 점령 불가
    const pres = presence[name] || {};
    let atkK = null, atkW = 0;
    for (const [k, w] of Object.entries(pres)) {
      if (k !== st.owner && w > atkW) { atkK = k; atkW = w; }
    }
    const defW = pres[st.owner] || 0;
    /* 2026-08-22 — 라이벌 본성은 체크리스트 공성으로만 점령하게 일반 점령도를 막는다. */
    const capLocked = atkK === playerKingdom && typeof questTourCapitalLocked === 'function'
      && questTourCapitalLocked(name);
    if (capLocked && !st.capLockedLogged) {
      st.capLockedLogged = true;
      log(`🏯 ${dongShort(name)}성은 정면 공성으로만 함락할 수 있습니다 — 퀘스트의 [공성으로 이동]`, 't-info');
    }
    if (atkK && atkW > defW && !capLocked) {
      st.holdLogged = false;
      // 점령도는 공격 진영의 성과다. 공격자가 바뀌면 앞 진영이 쌓은 진행도를 승계하지 않는다.
      if (st.attacker !== atkK) { st.attacker = atkK; st.progress = 0; }
      st.progress += (atkW - defW) * CAPTURE_RATE * gdt;
      if (!st.frontlineAdded && st.progress > 3) {
        st.frontlineAdded = true;
        addFrontline(GU_OFFICE[name]); // 점령전 발발 → 전선 생성 (전선 급행 ×3 적용)
        log(`⚔️ ${KINGDOMS[atkK].label.split(' ')[0]}군이 ${name} 점령을 시도합니다!`, 't-siege');
      }
      if (st.progress >= 100) captureGu(name, atkK);
    } else {
      /* 2026-08-23 — 적 동에 서 있어도 수비 가중치가 더 크면 화면이 완전히 침묵했다.
       * 동마다 한 번 이유를 말하고, 자리를 떠나거나 점령이 시작되면 다시 알릴 수 있게 푼다. */
      const meHere = player && player.guName === name && st.owner !== playerKingdom;
      if (meHere && !st.holdLogged && defW >= (pres[playerKingdom] || 0) && defW > 0) {
        st.holdLogged = true;
        const n = typeof garrisonSquadsOf === 'function' ? garrisonSquadsOf(name).length : 0;
        log(`🛡 ${dongShort(name)} 수비대 ${n}부대가 버티고 있습니다 — 먼저 무너뜨려야 점령도가 오릅니다`, 't-battle');
      }
      if (!meHere) st.holdLogged = false;
      /* 2026-08-26 — 고정 감소만 쓰면 수비대를 늘려도 점령도를 되돌리는 속도가 같았다.
       * 방어도 병력차에 비례시켜 아군 주둔이 점령 진행도를 실제로 밀어내게 한다. */
      const surplus = Math.max(0, defW - atkW);
      st.progress = Math.max(0, st.progress
        - (DECAY_RATE + surplus * PUSHBACK_RATE) * gdt);
      if (st.progress === 0) { st.attacker = null; st.frontlineAdded = false; }
    }
    // 수비대가 밀려 점령도가 오를 때만 성 위에 0→100% 게이지를 표시한다.
    if (st.progress > 0) {
      st.barEl.classList.add('contested');
      st.fillEl.style.width = Math.min(100, st.progress) + '%';
      st.fillEl.style.background = st.attacker ? KINGDOMS[st.attacker].color : '#888';
      if (st.captureEl) st.captureEl.classList.add('contested');
    } else {
      st.barEl.classList.remove('contested');
      if (st.captureEl) st.captureEl.classList.remove('contested');
    }
    /* ⚠ 값이 **바뀔 때만** 쓴다. 예전엔 프레임마다 성 25~30곳에 textContent 를 대입해
     *   레이아웃을 계속 건드렸다 — 무적 표시가 20배속에서 화면을 멈추게 했던 것과 같은 계열이다.
     *   숫자는 0.5초마다(guScanCd) 갱신되므로 대부분의 프레임은 쓸 일이 없다. */
    if (st.capLabelEl) {
      const txt = st.progress > 0 ? `점령 중 ${Math.min(100, Math.floor(st.progress))}%` : '';
      if (txt !== st.capLabelTxt) {
        st.capLabelTxt = txt;
        st.capLabelEl.textContent = txt;
      }
    }
  }
}
function captureGu(name, k) {
  const st = guState[name];
  const prev = st.owner;
  st.owner = k; guOwner[name] = k;
  st.progress = 0; st.attacker = null; st.frontlineAdded = false;
  st.capLockedLogged = false; st.holdLogged = false;
  updateGuPaint();
  updateLegend();
  updateCapitalLabels();
  // 수비대 교체: 기존 해산 → 새 소유국 수비대 (아군이 점령해도 아군 수비대가 선다)
  removeGarrison(name);
  spawnGarrison(name);
  const kn = KINGDOMS[k].label.split(' ')[0];
  const pn = KINGDOMS[prev] ? KINGDOMS[prev].label.split(' ')[0] : '?';
  if (isCapitalGu(name)) {
    log(`🔥🔥 본성 함락!! ${kn}군이 ${pn}의 본성 ${name}를 점령했습니다!!`, 't-siege');
    if (typeof playEtcSound === 'function') playEtcSound('castleFall');
  } else {
    log(`🚩 ${kn}군이 ${name}를 점령! (${pn} → ${kn})`, 't-siege');
  }
  /* 2026-08-24 — 원래 본성뿐 아니라 첫 피난처를 다시 잃어도 남은 자기 성으로 물린다.
   * 현재 거처를 직접 대조하므로, 다른 나라가 잠시 가졌던 본성의 재함락에는 반응하지 않는다. */
  if (typeof kingdomNpcHomeIs === 'function' && kingdomNpcHomeIs(prev, name)
      && typeof relocateKingdomNpcs === 'function') relocateKingdomNpcs(prev, name);
  floatText(GU_OFFICE[name], '📈 ' + name + ' 신고가 갱신!', k === playerKingdom);
  if (!isCapitalGu(name) && typeof playGameSound === 'function') playGameSound('capture');
  if (k === playerKingdom && player && prev !== k
      && haversine(player.pos, GU_OFFICE[name]) <= OFFICE_RADIUS
      && typeof questTourEvent === 'function') questTourEvent('capture');
}

/* ==================== 랜덤 아이템 ==================== */
/* 물 위 판정 — **진짜 수면 폴리곤**(js/water.js · OSM natural=water)에 대한 점-다각형 판정.
 *
 * ⚠ 옛 방식(2026-08-08 폐기)은 **다리 좌표로 그은 중심선 하나 + 반경 350m** 근사였다.
 *   강이 넓거나 굽는 곳에 구멍이 뚫려 **몹이 강 위를 걸어다녔다** — 실측 한강 11지점 중
 *   5곳이 '물 아님'으로 샜다(옥수 앞·청담대교·올림픽대교·반포대교·광진교).
 *   구멍 난 근사에 점을 더 찍는 것으로는 못 막는 종류의 실패라 판정 자체를 바꿨다.
 *   덤으로 지천(탄천·중랑천·성내천·반포천)과 석촌호수도 이제 덮인다.
 * ⚠ 폴리곤은 `node tools/gen_water.js` 가 만든다 — js/water.js 를 손으로 고치지 말 것.
 * ⚠ 링마다 bbox 를 미리 재 두고 먼저 거른다. 호출의 대부분은 물에서 멀어 **비교 네 번**으로
 *   끝나므로, 점이 50배 늘었어도 흔한 경우는 옛 25점 선분 판정보다 오히려 싸다.
 *   (영웅 순찰선 퍼즈가 이 함수를 21만 번 부른다 — 여기가 느려지면 그게 먼저 티가 난다.)
 * ⚠ SHORE_M(25m) 만큼 물가도 물로 본다 — 발만 뭍에 걸친 채 강에 서 있는 꼴을 막는다. */
const SHORE_M = 25;
const WATER_RINGS = (typeof WATER_POLYS !== 'undefined' ? WATER_POLYS : []).map((r, i) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of r) {
    if (p[0] < x0) x0 = p[0];
    if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1];
    if (p[1] > y1) y1 = p[1];
  }
  const name = typeof WATER_NAMES !== 'undefined' ? WATER_NAMES[i] : '';
  return { name, r, x0, y0, x1, y1 };
});
const HAN_WATER_RINGS = WATER_RINGS.filter(w => w.name === '한강');
const DUNGEON_WALL_RINGS = typeof DUNGEON_FLOORS === 'object'
  ? Object.entries(DUNGEON_FLOORS).flatMap(([floorKey, floor]) =>
      (floor.walls || []).map(w => ({ ...w, floorKey })))
  : [];
function dungeonFloorAt(pos) {
  /* 2026-08-21 — 같은 중심에 겹친 층 중 현재 보이는 층만 판정해 다른 층 벽과 섞이지 않게 한다. */
  if (typeof dungeonActive !== 'function' || !dungeonActive()
      || typeof DUNGEON_FLOORS !== 'object' || !Array.isArray(pos)) return null;
  const key = typeof DUNGEON_RUNTIME === 'object' ? DUNGEON_RUNTIME.floorKey : null;
  const floor = key && DUNGEON_FLOORS[key];
  if (!floor) return null;
  const b = floor.bbox;
  return pos[0] >= b.west && pos[0] <= b.east && pos[1] >= b.south && pos[1] <= b.north
    ? key : null;
}
function pointInRing(pos, r) { // 사출선(ray casting) — 링은 닫힌 것으로 본다
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
    if ((yi > pos[1]) !== (yj > pos[1]) &&
        pos[0] < (xj - xi) * (pos[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function pointInHanRiver(pos) {
  return HAN_WATER_RINGS.some(w =>
    pos[0] >= w.x0 && pos[0] <= w.x1 && pos[1] >= w.y0 && pos[1] <= w.y1
      && pointInRing(pos, w.r));
}
function nearHanMain(pos) {
  const dLat = SHORE_M / 111320;
  const dLng = SHORE_M / (Math.cos(pos[1] * Math.PI / 180) * 111320);
  for (const w of HAN_WATER_RINGS) {
    if (pos[0] < w.x0 - dLng || pos[0] > w.x1 + dLng ||
        pos[1] < w.y0 - dLat || pos[1] > w.y1 + dLat) continue;
    if (pointInRing(pos, w.r) ||
        pointInRing([pos[0] + dLng, pos[1]], w.r) || pointInRing([pos[0] - dLng, pos[1]], w.r) ||
        pointInRing([pos[0], pos[1] + dLat], w.r) || pointInRing([pos[0], pos[1] - dLat], w.r)) return true;
  }
  return false;
}
function segmentRingEntryT(from, to, ring) {
  const rx = to[0] - from[0], ry = to[1] - from[1];
  let first = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    const sx = b[0] - a[0], sy = b[1] - a[1];
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-12) continue;
    const qx = a[0] - from[0], qy = a[1] - from[1];
    const t = (qx * sy - qy * sx) / den;
    const u = (qx * ry - qy * rx) / den;
    if (t <= 1e-8 || t > 1 || u < 0 || u > 1) continue;
    const after = Math.min(1, t + 1e-7);
    const probe = [from[0] + rx * after, from[1] + ry * after];
    if (pointInRing(probe, ring) && t < first) first = t;
  }
  return first;
}
function pointInDungeonWall(pos, floorKey = dungeonFloorAt(pos)) {
  return !!floorKey && DUNGEON_WALL_RINGS.some(w => w.floorKey === floorKey
    && pos[0] >= w.x0 && pos[0] <= w.x1 && pos[1] >= w.y0 && pos[1] <= w.y1
    && pointInRing(pos, w.r));
}
/* 도로 경로를 확보하기 전과 라우팅 실패 때 쓰는 직선 폴백의 지형 장벽.
 * 한강 본류만 막고 탄천·호수·지천은 허용한다. 시작점이 수면 안이면 뭍으로 빠져나가게 둔다. */
function clampMoveBeforeHan(from, requested) {
  const dest = requested.slice();
  const floorKey = dungeonFloorAt(from);
  const rings = floorKey
    ? DUNGEON_WALL_RINGS.filter(w => w.floorKey === floorKey)
    : HAN_WATER_RINGS;
  if (!rings.length || (floorKey ? pointInDungeonWall(from, floorKey) : pointInHanRiver(from))) return dest;
  let hitT = Infinity;
  for (const w of rings) hitT = Math.min(hitT, segmentRingEntryT(from, dest, w.r));
  if (!Number.isFinite(hitT)) return dest;
  const total = haversine(from, dest);
  if (total <= 0) return dest;
  const clearanceM = floorKey
    ? Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.DUNGEON_WALL_CLEARANCE_M ?? 3) : 3))
    : SHORE_M;
  let safeT = Math.max(0, hitT - clearanceM / total);
  let safe = [
    from[0] + (dest[0] - from[0]) * safeT,
    from[1] + (dest[1] - from[1]) * safeT,
  ];
  /* 2026-08-19 — 해안·미로 모서리 판정이 경계에서 몇 m 모자라면 5m씩 뒤로 보정한다.
   * 실제 장벽 판정 밖에 놓이는 즉시 멈춰 고정 과잉 여유를 피한다. */
  const stillBlocked = p => floorKey ? pointInDungeonWall(p, floorKey) : nearHanMain(p);
  for (let extra = 5; stillBlocked(safe) && extra <= 100; extra += 5) {
    safeT = Math.max(0, hitT - (clearanceM + extra) / total);
    safe = [from[0] + (dest[0] - from[0]) * safeT, from[1] + (dest[1] - from[1]) * safeT];
  }
  return safe;
}
function nearHanRiver(pos) {
  const dLat = SHORE_M / 111320;
  const dLng = SHORE_M / (Math.cos(pos[1] * Math.PI / 180) * 111320);
  for (const w of WATER_RINGS) {
    if (pos[0] < w.x0 - dLng || pos[0] > w.x1 + dLng ||
        pos[1] < w.y0 - dLat || pos[1] > w.y1 + dLat) continue;
    if (pointInRing(pos, w.r)) return true;
    // 물가 여유 — 사방 25m 중 하나라도 물이면 물로 친다
    if (pointInRing([pos[0] + dLng, pos[1]], w.r) || pointInRing([pos[0] - dLng, pos[1]], w.r) ||
        pointInRing([pos[0], pos[1] + dLat], w.r) || pointInRing([pos[0], pos[1] - dLat], w.r)) return true;
  }
  return false;
}
function spawnItems() {
  const types = Object.keys(ITEM_TYPES);
  // 플레이어 주변(300~2200m 링)에 생성 → 화면에 보이고 걸어서 닿는다.
  // (기존엔 서울 25구 중 랜덤 3구라 대부분 화면 밖 = "안 보임"의 원인)
  const base = (player && player.state !== 'dead') ? player.pos : GU_OFFICE['역삼동'];
  const placed = [];
  let tries = 0;
  while (placed.length < ITEM_COUNT && tries < 120) {
    tries++;
    const pos = offsetPoint(base, ITEM_SPAWN_MIN + Math.random() * (ITEM_SPAWN_MAX - ITEM_SPAWN_MIN), Math.random() * 360);
    const gu = guAt(pos);
    if (!gu || gu === '용산구' || nearHanRiver(pos)) continue;     // 서울 안 + 점령 가능 구 + 강물 제외
    if (placed.some(p => haversine(p.pos, pos) < 250)) continue;   // 서로 250m 이상 이격
    placed.push({ pos, gu });
  }
  // 플레이어가 서울 구석/밖이라 근처에 못 채우면 임의 구로 보충 (안전장치)
  while (placed.length < ITEM_COUNT) {
    const gu = rand(Object.keys(GU_OFFICE).filter(n => n !== '용산구'));
    placed.push({ pos: offsetPoint(GU_OFFICE[gu], 150 + Math.random() * 400, Math.random() * 360), gu });
  }
  for (const { pos, gu } of placed) {
    const type = rand(types);
    const it = ITEM_TYPES[type];
    const el = document.createElement('div');
    el.className = 'item-marker';
    // 애니메이션(둥실)은 내부 래퍼에만 — 마커 루트 transform은 maplibre 소유 (헌법 1조)
    el.innerHTML = `<div class="item-inner">${itemIconHTML(type)}</div>`;
    const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(pos).addTo(map);
    const item = { type, pos, gu, expire: gameTime + ITEM_LIFETIME, marker };
    // 클릭: 이미 근처면 즉시 습득, 멀면 그 아이템으로 행군 (자동 습득은 130m)
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (!player || player.state === 'dead') return;
      if (haversine(player.pos, item.pos) < ITEM_PICKUP_RADIUS) pickupItem(item);
      // 깃발에 아이템 아이콘만 쓰면 "봇짐이 2개"로 보임 → 🚩 접두로 목적지 깃발임을 구분
      else { commandMove(item.pos.slice(), '🚩' + it.icon); log(`${it.icon} ${it.name}(으)로 이동 — 가까이 가면 자동 획득`, 't-info'); }
    });
    addTip(el, `${it.icon} ${it.name} (보급 물자)\n${it.desc} · 클릭하면 이동/획득 · 3분 내 소멸`); // 클릭은 위 전용 핸들러
    items.push(item);
  }
  // 라벨·로그의 동 이름은 반드시 dongShort() — guShort()는 'N가' 동(금호동4가 등)을 그대로 뱉는다(헌법)
  log(`✨ 보급 물자 출현! 근처 ${placed.map(p => dongShort(p.gu)).filter((v, i, a) => a.indexOf(v) === i).join('·')} 일대에 등장 (3분 내 — 클릭 시 이동)`, 't-info');
}
function removeItem(it) { it.marker.remove(); items = items.filter(x => x !== it); }
function pickupItem(it) {
  const t = ITEM_TYPES[it.type];
  floatText(it.pos, `${t.icon} ${t.name}!`, true);
  if (it.type !== 'coin' && typeof playEtcSound === 'function') playEtcSound('itemGet');
  if (it.type === 'coin') {
    const got = addGold(COIN_GOLD);
    if (typeof playGameSound === 'function') playGameSound('coin');
    log(`🪙 동전 획득! +${got}냥 (총 ${player.gold}냥)`, 't-win');
  } else if (it.type === 'med') {
    /* 봇짐 = 의약품: 활동 병력 상한 안에서 부상병 충원 + 공/방 +MED_BONUS.
     * ⚠ 예전엔 clinicUntil 을 재활용했는데, 건물 연구 도입으로 치료소 기본값이 3% 가 되자
     *   봇짐 효과까지 10%→3% 로 조용히 깎였다(문구는 여전히 +10% 였다). 채널을 갈랐다. */
    const heal = player.recoverInjured();
    player.renderGauge();
    player.medUntil = gameTime + MED_BUFF;
    player.ginseng = Math.min(TUNE.GINSENG_MAX, (player.ginseng || 0) + 1); // 봇짐에 인삼 1개 동봉 (최대 GINSENG_MAX)
    log(`🎒 봇짐 획득! 부상병 ${heal}명 충원 + 공/방 +${Math.round(MED_BONUS * 100)}%`
      + ` + 🌿인삼 1개 (총 ${player.ginseng}/${TUNE.GINSENG_MAX})`, 't-win');
    updateHUD();
  }
  removeItem(it);
}
function tickItems(gdt, dt) {
  // 생성 주기
  itemSpawnCd -= gdt;
  if (itemSpawnCd <= 0) { itemSpawnCd = ITEM_SPAWN_INTERVAL; spawnItems(); }
  // 소멸 + 획득 판정
  for (const it of items.slice()) {
    if (gameTime > it.expire) { removeItem(it); continue; }
    if (player && !['dead', 'retreat', 'ferry'].includes(player.state) // 승선 중 획득 불가
        && haversine(player.pos, it.pos) < ITEM_PICKUP_RADIUS) {
      pickupItem(it);
    }
  }
}
function clearItems() { items.forEach(it => it.marker.remove()); items = []; itemSpawnCd = 15; }

/* ==================== 구청 수비대 ==================== */
const garrisonRespawn = {}; // gu → 리스폰 예정 시각(gameTime)
function garrisonSquadsOf(gu) {
  return enemies.filter(e => e.garrison === gu && e.state !== 'dead');
}
/* ---------- 수비대 배치 자리 찾기 ----------
 * 예전엔 성에서 240~340m 링에 '각도만' 보고 무조건 찍었다. 그래서 강변에 길쭉한 영역은
 * 수비대가 한강 위에 서거나 이웃 영역으로 넘어갔다 (압구정동 실측: 강물 53.5% · 이탈 24.7%).
 * 이제 바깥→안쪽 거리 × 좌우 각도로 후보를 여러 개 만들어 '자기 영역 안 + 강물 아님'인
 * 첫 자리를 쓴다. 전부 실패하면 성 바로 옆(60m)에 붙인다 — 최소한 물 위엔 안 선다.
 * ⚠ guAt()은 전 폴리곤을 훑어 비싸다(게임 시작 시 수백 번 호출됨) → 자기 영역만 보는
 *   OWN_RINGS로 판정한다. 판정 결과는 guAt()과 같다(한 점이 두 영역에 동시에 들지 않으므로). */
const OWN_RINGS = {};
/* 링마다 [minX,minY,maxX,maxY] — 점-다각형 판정 전에 거는 값싼 사전필터.
 * bbox 는 폴리곤을 반드시 포함하므로 **판정 결과가 바뀌지 않는다**(빠지는 점이 없다).
 * 영웅 순찰선 검사(heroSegOK)가 표본을 촘촘히 뜨면서 이 함수가 수만 번 불리게 됐다. */
const OWN_BOX = {};
for (const f of SEOUL_GU.features) {
  const g = f.geometry;
  const rings = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map(poly => poly[0]);
  OWN_RINGS[f.properties.name] = rings;
  OWN_BOX[f.properties.name] = rings.map(r => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of r) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return [x0, y0, x1, y1];
  });
}
function inOwnArea(name, p) {
  const rings = OWN_RINGS[name];
  if (!rings) return false;
  const box = OWN_BOX[name];
  for (let i = 0; i < rings.length; i++) {
    const b = box[i];
    if (p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3]) continue; // bbox 밖이면 링을 볼 필요가 없다
    if (pointInRing(p, rings[i])) return true;
  }
  return false;
}
/* 이미 뭔가 서 있는 자리와 이만큼은 떨어뜨린다(m).
 * ⚠ 각도만 갈라 놓는 것으로는 안 된다 — 거점(병참·치료소·훈련도감)은 성에서 제각각 거리에
 *   있어서, 링 위에서 각도만 피하면 반지름이 겹치는 순간 나란히 선다(실측 2026-08-08:
 *   압구정 병참↔수비대 67m · 잠실 병참↔치료소 70m). 그래서 **실제 거리**로 고른다. */
const SPOT_MIN_SEP = 200;
function garrisonSpot(gu, ang, taken = []) {
  // 배치+흔들림(+30m)이 거점 영향 반경(OFFICE_RADIUS)을 넘지 않게 캡 — 넘으면 그 수비대는
  // 방어 가중치 ×3을 못 받는다(강남 300m에서 실제로 겹쳤던 모순. 부모 400m는 원래 안 걸림)
  const maxD = OFFICE_RADIUS - 50; // 흔들림(+45m)을 더해도 반경 안 (넘으면 방어 ×3을 못 받는다)
  // 거리 사다리: 넓은 링부터 시도하고, 좁은 동(강남은 동이 작다)에서도 '내 영역 안 + 물 아님'을
  // 찾을 수 있게 아래쪽 두 칸(75·55m)을 뒀다. 예전엔 여기서 다 실패하면 폴백 한 점(60m)에
  // 전부 몰려 '성 발밑에 다닥다닥' 붙어 보였다 (2026-07-30 피드백).
  /* ⚠ 사다리의 **맨 위가 실제 상한**이다 — maxD 를 올려도 여기 290 이 그대로면 아무것도
   *   안 넓어진다(2026-08-08에 실제로 그럴 뻔했다). OFFICE_RADIUS 를 올릴 때는 여기도 같이. */
  /* ⚠ '쓸 수 있는 첫 자리'가 아니라 '남들과 제일 멀리 떨어진 자리'를 고른다.
   *   먼저 나온 자리를 그냥 쓰면 링 위에서 거점과 나란히 서는 일이 계속 난다. */
  let bestP = null, bestGap = -1;
  for (const d of [400, 340, 290, 240, 190, 140, 100, 75, 55].map(x => Math.min(x, maxD))) {
    for (const da of [0, 22, -22, 45, -45, 75, -75, 110, -110, 150, -150]) {
      // 거리 45m·각도 ±8° 흔들림 — 같은 후보각에 걸린 부대끼리도 한 점에 겹치지 않게
      const p = offsetPoint(GU_OFFICE[gu], d + Math.random() * 45, ang + da + (Math.random() * 16 - 8));
      if (!inOwnArea(gu, p) || nearHanRiver(p)) continue;
      const gap = taken.length ? Math.min(...taken.map(q => haversine(p, q))) : Infinity;
      if (gap >= SPOT_MIN_SEP) return p;          // 충분히 떨어졌으면 바로 채택
      if (gap > bestGap) { bestGap = gap; bestP = p; }
    }
  }
  if (bestP) return bestP;                        // 좁은 동이라 다 못 떨어뜨리면 그중 제일 나은 자리
  // 최후 폴백도 한 점이 아니라 좁은 링(55~110m·±20°)에 흩뿌린다 — 겹침만 피하는 정도로 좁게
  return offsetPoint(GU_OFFICE[gu], 55 + Math.random() * 55, ang + (Math.random() * 40 - 20));
}
function spawnGarrison(gu) {
  const owner = guFaction(gu);
  // 아군 동에도 수비대를 세운다 (2026-07-30 — 내 성만 텅 비어 보이는 문제).
  // 아군 수비대는 국경에서 적과 실제로 싸운다(AI 교전 스캔이 진영으로 판정).
  if (owner === 'neutral' || gu === '용산구') return;
  // 성급별 수비 구성 — **부대 수는 TUNE 이 정한다**(GARRISON_SQ_*, 2026-08-07 하드코딩 해제).
  //   ★1·동맹성은 소병력(GARRISON_TROOPS_MINOR), ★2+는 정규(GARRISON_TROOPS). 승점 0(맵 밖·중립)만 무방비.
  //   병종은 보→궁→창 순환 — 4부대면 보2·궁1·창1, 6부대면 보2·궁2·창2 로 옛 손표와 같은 구성이 나온다.
  //   ⚠ 동맹성만 랜덤 1종을 유지한다(한 부대뿐이라 순환하면 전 동맹성이 보병으로 굳는다).
  const pts = GU_POINTS[gu] || 0;
  if (pts < 1) return;
  const ally = isAlly(gu);
  const nSquads = Math.max(0, Math.round(
    ally ? TUNE.GARRISON_SQ_ALLY : pts >= 3 ? TUNE.GARRISON_SQ_S3
      : pts === 2 ? TUNE.GARRISON_SQ_S2 : TUNE.GARRISON_SQ_S1));
  if (!nSquads) return; // 0 = 무방비 (admin 에서 동맹성을 끌 수 있다)
  const comp = ally
    ? Array.from({ length: nSquads }, () => ['inf', 'arc', 'spear'][Math.floor(Math.random() * 3)])
    : Array.from({ length: nSquads }, (_, i) => ['inf', 'arc', 'spear'][i % 3]);
  const troopsPer = (ally || pts < 2) ? GARRISON_TROOPS_MINOR : GARRISON_TROOPS;
  const types = TEST_ARCHER_ONLY ? Array(nSquads).fill('arc') : comp.slice().sort(() => Math.random() - 0.5);
  // 커진 성 스프라이트·주변 거점과 겹치지 않게 240~340m 링에 넓게 분산 배치.
  // 병참·치료소·훈련도감 방향은 피해서(각 후보각 중 거점과 가장 먼 각 선택) 자리 잡는다.
  const base = Math.random() * 360;
  const placed = []; // 이 동에서 이미 자리를 잡은 수비대 — 서로도 떨어뜨린다
  const avoid = [depotPos(gu), clinicPos(gu), trainPos(gu)]
    .map(p => bearingBetween(GU_OFFICE[gu], p));
  for (let i = 0; i < nSquads; i++) {
    let bestAng = base + i * (360 / nSquads), bestGap = -1;
    for (let t = 0; t < 6; t++) {                       // 후보각 6개 중 거점에서 가장 먼 각
      const cand = base + i * (360 / nSquads) + (t * 12 - 30);
      const gap = Math.min(...avoid.map(a => angleDiff(cand, a)));
      if (gap > bestGap) { bestGap = gap; bestAng = cand; }
    }
    // 이미 자리를 잡은 것들(성·거점·먼저 선 수비대)에서 떨어뜨린다 — 각도만으론 안 겹치질 않는다
    const taken = [GU_OFFICE[gu], depotPos(gu), clinicPos(gu), trainPos(gu), ...placed];
    const pos = garrisonSpot(gu, bestAng, taken); // 강물·이웃 영역·이미 선 것을 피해 자리를 고른다
    placed.push(pos);
    const e = new Squad('enemy', types[i % types.length], pos, garrisonName(owner, gu, i), troopsPer, owner);
    e.garrison = gu;
    e.patrolHome = pos.slice(); // 순찰 기준점 — 이 주변 GARRISON_PATROL_R 안을 왔다갔다 한다
    e.patrolTo = null;
    e.patrolWait = Math.random() * TUNE.GARRISON_PATROL_PAUSE; // 출발 시각을 흩어 동시 행군 방지
    e.reveal(true); // 수비대는 병종 공개(?를 띄우지 않는다) — 요새 방어군은 보이는 게 자연스럽고, 공략 계획을 세울 수 있어야 한다 (헌법 5조의 명시적 예외)
    enemies.push(e);
  }
}
function spawnAllGarrisons() {
  for (const gu of Object.keys(GU_OFFICE)) spawnGarrison(gu);
}
function removeGarrison(gu) { // 점령 등으로 수비대 해산 (조용히 제거)
  for (const e of garrisonSquadsOf(gu)) {
    endBattlesOf(e);
    e.state = 'dead';
    e.el.style.transition = 'opacity .8s'; e.el.style.opacity = '0';
    const m = e.marker, s = e.shadowMarker;
    setTimeout(() => { m.remove(); s.remove(); }, 900);
  }
  delete garrisonRespawn[gu];
}
/* ---------- 수비대 순찰 ----------
 * 수비대는 일반 부대 moveTo와 별개로 자기 거점 둘레를 짧게 직선 드리프트한다.
 * 순찰은 '분위기'지 이동 정확도가 목적이 아니다.
 * 자기 동 밖·강물로는 나가지 않는다(경계에서 새 목표를 다시 뽑는다). */
function tickPatrol(gdt) {
  const step = BASE_SPEED * TUNE.GARRISON_PATROL_SPEED * gdt;
  for (const e of enemies) {
    if (!e.garrison || !e.patrolHome) continue;
    if (e.state === 'dead' || e.state === 'battle' || e.state === 'retreat') { e.patrolTo = null; continue; }
    if (e.patrolWait > 0) { e.patrolWait -= gdt; continue; }
    if (!e.patrolTo) { // 새 목표 — 기준점 반경 안의 아무 지점 (자기 동 안 + 강물 아닌 곳)
      // ⚠ 거점 영향 반경(OFFICE_RADIUS) 밖으로 나가면 방어 가중치가 ×3→×1로 떨어진다.
      //   순찰하다 성이 헐거워지면 본말전도이므로 반경 안으로 제한한다.
      const office = GU_OFFICE[e.garrison];
      for (let i = 0; i < 8; i++) {
        const c = offsetPoint(e.patrolHome, 30 + Math.random() * TUNE.GARRISON_PATROL_R, Math.random() * 360);
        if (nearHanRiver(c) || !inOwnArea(e.garrison, c)) continue;
        if (office && haversine(office, c) > OFFICE_RADIUS) continue;
        e.patrolTo = c; break;
      }
      if (!e.patrolTo) { e.patrolWait = TUNE.GARRISON_PATROL_PAUSE; continue; } // 자리가 없으면 잠시 쉬었다 재시도
    }
    const d = haversine(e.pos, e.patrolTo);
    if (d <= step) { // 도착 → 잠시 멈췄다가 다음 목표
      e.pos = e.patrolTo.slice();
      e.patrolTo = null;
      e.patrolWait = TUNE.GARRISON_PATROL_PAUSE * (0.5 + Math.random());
      e.el.classList.remove('walking');
    } else {
      const prev = e.pos.slice();
      const brg = bearingBetween(e.pos, e.patrolTo);
      e.pos = offsetPoint(e.pos, step, brg);
      e.el.classList.add('walking');
      // 진행 방향 좌우 반전 — 화면 x 기준 (지도 회전에도 보이는 대로 맞음)
      // 2026-08-14: 세로 순찰의 투영 노이즈가 20Hz 반전을 만들지 않게 공용 판정을 쓴다.
      const dxs = screenXOf(e.pos) - screenXOf(prev);
      applyMarchFlip(e, dxs);
    }
    e.marker.setLngLat(e.pos);
    e.shadowMarker.setLngLat(e.pos);
  }
}
/* ==================== 영웅 (2026-08-07) ====================
 * 진영당 2명. 한 명은 지역 순찰·지원, 한 명은 주요거점 주변을 도는 퀘스트 영웅이다.
 *
 * 하는 일 — 자기 영지의 **국경 동**을 잇는 선을 왕복하다가(순찰=감시),
 * 영지 안에서 아군이 교전하거나 적이 들어오면 순찰을 끊고 달려가 붙는다(지원),
 * 정리되면 잠시 그 자리를 지켰다가 순찰선으로 되돌아간다.
 *
 * 왜 국경인가 — 안쪽 동은 적이 닿을 수 없다(침입군은 국경부터 넘는다). 랜덤 배회를 시키면
 * 대부분의 시간을 아무 일도 없는 안쪽에서 보낸다. 그러면 지도에는 있는데 전투에는 없는
 * 마커가 하나 더 느는 것뿐이다. 국경만 돌면 순찰 자체가 대비가 되고, **전선이 움직이면
 * 루트도 따라 움직인다** — 사람이 명령을 안 줘도 배치가 상황을 따라가는, 그 캠페인 감각.
 *
 * ⚠ 이동은 직선 보간이다(buildPath/pointAlong — 떠돌이 상단과 같은 방식).
 *   순찰은 '분위기'지 도로 정확도가 목적이 아니다.
 * ⚠ 영웅은 영지 밖으로 안 나간다 — 적 일반 부대의 플레이어 영토 침공과 별개로,
 *   순찰 영웅은 자기 영지 방어 역할을 유지한다. 루트를 만들 때 구간마다
 *   '자기 영지 안인가'를 실제로 재기 때문이다(heroSegOK).
 * ⚠ 영웅은 AI 전쟁 공세에 안 끌려간다(combat.js tickWar 가 !e.hero 로 거른다). 끌려가면
 *   위 두 줄이 동시에 깨진다. */
const heroes = {};        // 진영 키 → 지역 순찰 영웅 Squad
const capitalHeroes = {}; // 진영 키 → 주요거점 주변 순찰 퀘스트 영웅
const heroRespawn = {};   // 진영 키 → 부활 예정 시각(gameTime)
const capitalHeroRespawn = {}; // 진영 키 → 주요거점 영웅 부활 예정 시각(gameTime)
const heroRoute = {};     // 진영 키 → { dongs, path, sig, skipped }
let heroSigCd = 0;        // 영토 변화 재확인 주기(실시간 초) — 매 프레임 52동을 훑지 않게

/* 이웃 동으로 칠 중심 간 거리(m) — 폴리곤 인접 계산(52×52×링)을 피한 대용.
 * ⚠ 실측으로 정한 값이다(2026-08-07). 처음에 1600 을 썼더니 **52동 중 2동만** 국경으로
 *   잡혀 네 진영 모두 '국경 없음' 폴백(영지 전체 순회)으로 떨어졌다 — 국경 순찰이라는
 *   설계가 통째로 죽은 채 조용히 돌아가고 있었다. 이 판의 동은 중심 간 최단 교차거리가
 *   1479m(삼성↔대치)이고, 2500m 에서 27동이 잡힌다(딱 절반 — 국경다운 수). */
const HERO_NEAR = 2500;
/* 순찰 구간 표본 간격(m) — 이 간격으로 '내 땅인가'를 재 본다.
 * ⚠ 실측으로 정한 값이다(2026-08-07, test/hero_route.js 퍼즈가 찾았다).
 *   처음엔 160 이었는데 **표본 사이에 낀 40m 남짓한 남의 땅 띠를 통째로 건너뛰었다** —
 *   무작위 소유권 200회에서 루트 466개 중 16개가 남의 땅을 밟았다(영웅 순찰 역할 위반).
 *   초기 배치에서는 안 나오고 전쟁이 진행돼 영토가 섞여야 나오는 '조용한 실패'였다.
 *   80·40 으로 낮춰도 2개가 남았고 **20 에서 0** 이 된다.
 *   비용 실측(페이블 감사 재측정): 4진영 루트 재생성 4.7ms(舊160) → 25ms(20, bbox 포함).
 *   bbox 사전필터의 절감은 14%뿐이다 — 지배 비용은 적중한 동의 링 판정+강 판정이라서다.
 *   이 재생성은 영토가 바뀔 때만 돈다(heroRouteOf 캐시) — 프레임당 아니라 점령당 1회.
 *   ⚠ 이 값을 올리면 test/hero_route.js 가 실패한다. 그게 이 검사의 존재 이유다. */
const HERO_SEG = 20;
const HERO_SNAP = 60;     // 순찰선 복귀 판정(m) — 이보다 멀면 걸어서 돌아간다(순간이동 금지)

function heroOwn(k) { return Object.keys(GU_OFFICE).filter(n => n !== '용산구' && guFaction(n) === k); }
/* 2026-08-23 — 본성을 빼앗긴 영웅은 아직 가진 성 중 가장 큰 곳을 새 거점으로 삼는다. */
function heroHomeDong(k, from = null) {
  const cap = KINGDOMS[k] && KINGDOMS[k].capital;
  if (cap && guFaction(cap) === k) return cap;
  if (typeof kingdomFallbackDong === 'function') return kingdomFallbackDong(k, from || cap);
  const mine = heroOwn(k);
  const base = from && GU_OFFICE[from] ? GU_OFFICE[from] : (cap && GU_OFFICE[cap]);
  return mine.sort((a, b) => (GU_POINTS[b] || 0) - (GU_POINTS[a] || 0)
    || (base ? haversine(GU_OFFICE[a], base) - haversine(GU_OFFICE[b], base) : 0))[0] || null;
}
function heroSig(k) { return heroOwn(k).join('|'); }

/** 국경 동 = 내 동 중 다른 진영·중립 동과 가까운 것 */
function heroBorder(k) {
  const all = Object.keys(GU_OFFICE).filter(n => n !== '용산구');
  return heroOwn(k).filter(n =>
    all.some(m => guFaction(m) !== k && haversine(GU_OFFICE[n], GU_OFFICE[m]) < HERO_NEAR));
}

/** a→b 직선이 **내 영지 안**이고 강물이 아닌가. 이 검사가 영웅 순찰 역할을 지키는 자리다 —
 *  통과 못 한 구간은 루트에서 통째로 빠지므로 영웅이 남의 땅을 가로지를 길이 없다.
 *  ⚠ '직전에 맞은 동 먼저 보기' 캐시는 시도했다가 접었다(2026-08-07 실측: 이득 0) —
 *    bbox 사전필터가 빗나간 동 비용을 이미 걷어냈고, 남는 비용은 적중한 동의 링 판정과
 *    강 판정이라 캐시가 줄일 것이 없다. 다시 시도하기 전에 먼저 잴 것. */
function heroSegOK(pa, pb, own) {
  const n = Math.max(2, Math.ceil(haversine(pa, pb) / HERO_SEG));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const p = [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t];
    if (nearHanRiver(p)) return false;
    if (!own.some(nm => inOwnArea(nm, p))) return false;
  }
  return true;
}

/** 순찰선 만들기 — 수도에서 시작해 최근접 이웃으로 국경을 잇는다.
 *  ⚠ 폐곡선이 아니라 **열린 선(왕복)** 이다. 닫으려면 마지막→첫 구간도 내 땅이어야 하는데,
 *    영지가 강으로 갈라진 진영(반포·압구정)에선 그 구간이 늘 실패해 루트가 통째로 죽는다.
 *    왕복이면 그 문제가 없고, 순찰로서도 자연스럽다. */
function buildHeroRoute(k) {
  const own = heroOwn(k);
  if (own.length < 1) return null;
  let stops = heroBorder(k);
  if (stops.length < 2) stops = own.slice();  // 국경이 없는(사방이 아군인) 진영은 영지 전체를 돈다
  const cap = KINGDOMS[k] && KINGDOMS[k].capital;
  let cur = stops.includes(cap) ? cap : stops[0];
  const order = [cur];
  const rest = stops.filter(n => n !== cur);
  while (rest.length) {
    rest.sort((a, b) => haversine(GU_OFFICE[cur], GU_OFFICE[a]) - haversine(GU_OFFICE[cur], GU_OFFICE[b]));
    let took = -1;
    for (let i = 0; i < rest.length; i++) {
      if (heroSegOK(GU_OFFICE[cur], GU_OFFICE[rest[i]], own)) { took = i; break; }
    }
    if (took < 0) break;      // 남은 곳은 내 땅만 밟아서는 못 간다 — 거기서 선을 끊는다
    cur = rest.splice(took, 1)[0];
    order.push(cur);
  }
  if (order.length < 2) return null;
  return { dongs: order, path: buildPath(order.map(n => GU_OFFICE[n].slice())),
           sig: heroSig(k), skipped: rest.length };
}

function heroFace(h, prev) { // 진행 방향 좌우 반전 — 화면 x 기준(수비대 순찰과 같은 규칙)
  // 2026-08-14: 장군도 노이즈 문턱과 공용 방향 잠금을 쓴다.
  applyMarchFlip(h, screenXOf(h.pos) - screenXOf(prev));
}
function heroMoveTo(h, to, step) { // 직선 한 걸음. 도착했으면 true
  const d = haversine(h.pos, to);
  const prev = h.pos.slice();
  if (d <= step) { h.pos = to.slice(); h.el.classList.remove('walking'); }
  else { h.pos = offsetPoint(h.pos, step, bearingBetween(h.pos, to)); h.el.classList.add('walking'); }
  heroFace(h, prev);
  h.marker.setLngLat(h.pos); h.shadowMarker.setLngLat(h.pos);
  return d <= step;
}

/* 루트를 못 만들어도 **실패를 캐시**한다(path:null) — 안 하면 영지가 분절된 진영에서
 * 매 프레임 buildHeroRoute(포인트-인-폴리곤 다발)가 돌며 조용히 성능을 갉는다(페이블 감사).
 * 재시도는 checkSig(5초)가 서명 변화를 보고 한다. */
function heroRouteOf(k) {
  return heroRoute[k] || (heroRoute[k] = buildHeroRoute(k)
    || { dongs: [], path: null, sig: heroSig(k), skipped: 0 });
}
function spawnHero(k) {
  if (heroes[k] && heroes[k].state !== 'dead') return;
  const r = heroRouteOf(k);
  const homeDong = heroHomeDong(k);
  if (!homeDong) return;
  /* ⚠ 순찰선의 0m 지점은 국경 동의 **거점 좌표 그 자체**다 — 거기서 그냥 세우면 영웅이
   *   성 스프라이트 안에 파묻혀 선다(실측 2026-08-08: 잠실·대치 대장군이 성과 거리 0m).
   *   그래서 조금 걸어 들어간 자리에서 시작한다. heroAt 도 같은 값이어야 순찰이 안 튄다. */
  const start = r.path ? Math.min(220, r.path.total / 2) : 0;
  /* 2026-08-22 리뷰 — 자기 본성이 공성 중이면 순찰선이 아니라 성에서 다시 선다.
   * 순찰선은 국경이라 수 km 밖일 수 있고, 그동안 함락 조건이 안 채워진 채 멈춘다. */
  const hold = typeof questTourSiegeHoldFor === 'function' ? questTourSiegeHoldFor(k) : null;
  const pos = hold ? hold.slice()
    : (r.path ? pointAlong(r.path, start) : (GU_OFFICE[homeDong] || CAPITAL_POS[homeDong])).slice();
  const h = new Squad('enemy', 'hero', pos, heroFullName(k, 0), TUNE.HERO_TROOPS, k);
  h.hero = true;
  /* 공격력·방어력은 일반 병사의 2배 (TUNE.HERO_ATK_MUL·HERO_DEF_MUL).
   * ⚠ 값을 **부대에 심어 준다** — squad.js(0-diff 공유 파일)는 `(this.heroAtk || 1)` 로
   *   곱하기만 하고 TUNE 키를 직접 안 읽는다. 도사(sageAtk)·학당(tacticsBonus)과 같은
   *   방식이고 같은 이유다: 공유 파일이 새 TUNE 키를 읽으면 그 키가 없는 부모판이
   *   undefined 곱셈으로 조용히 NaN 이 된다(터지지 않아 더 나쁘다). */
  h.heroAtk = TUNE.HERO_ATK_MUL;
  h.heroDef = TUNE.HERO_DEF_MUL;
  h.el.classList.add('hero-unit');
  h.heroAt = start; h.heroDir = 1; h.heroHold = 0; h.heroTo = null; h.heroScan = 0; h.heroTerr = 0;
  h.heroBack = null;
  if (hold) h.siegeHold = hold.slice();
  h.reveal(true);
  enemies.push(h);
  heroes[k] = h;
}
function spawnCapitalHero(k) {
  if (capitalHeroes[k]) return capitalHeroes[k];
  const homeDong = heroHomeDong(k);
  const pos = homeDong && majorHubSpawnPoint(k, 150, 260, homeDong);
  if (!pos) return null;
  const h = new Squad('enemy', 'hero', pos, heroFullName(k, 1), TUNE.HERO_TROOPS, k);
  h.questHero = true;
  h.hero = true; // 2026-08-22: enemies의 야전 AI 대신 주요거점 순찰 AI만 사용한다.
  h.heroAtk = TUNE.HERO_ATK_MUL;
  h.heroDef = TUNE.HERO_DEF_MUL;
  h.el.classList.add('hero-unit', 'quest-hero');
  h.el.classList.remove('enemy-unit');
  h.el.addEventListener('click', ev => {
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (typeof requestNpcNarration === 'function') requestNpcNarration(h, 'hero', 'quest');
  }, true);
  h.questTo = null;
  h.questHold = 2 + Math.random() * 4;
  h.homeDong = homeDong;
  enemies.push(h);   // 이게 없으면 tryStartBattles가 영영 못 본다
  capitalHeroes[k] = h;
  return h;
}
function clearCapitalHeroes() {
  for (const k of Object.keys(capitalHeroes)) {
    const h = capitalHeroes[k];
    if (h && h.marker) h.marker.remove();
    if (h && h.shadowMarker) h.shadowMarker.remove();
    delete capitalHeroes[k];
  }
  Object.keys(capitalHeroRespawn).forEach(k => delete capitalHeroRespawn[k]);
}
function spawnAllHeroes() {
  for (const k of Object.keys(KINGDOMS)) {
    if (k === 'neutral' || !KINGDOMS[k].capital) continue;
    spawnHero(k);          // 지역 순찰 영웅
    spawnCapitalHero(k);   // 주요거점 주변 순찰 퀘스트 영웅
  }
}

/* 주요거점 영웅은 지역 지원에는 참가하지 않고 주요거점 동 안에서만 짧게 순찰한다. */
function tickCapitalHero(k, h, gdt) {
  if (!h || h.state === 'dead') return;
  // 교전·퇴각 중에는 전투 코드가 주인이다 — 순찰이 stop()과 싸우면 제자리에서 떤다.
  if (h.state === 'battle' || h.state === 'retreat') { h.questTo = null; h.questHold = TUNE.HERO_HOLD; return; }
  const homeDong = heroHomeDong(k);
  if (!homeDong) { h.el.classList.remove('walking'); return; }
  if (h.homeDong !== homeDong || factionAt(h.pos) !== k) {
    const home = majorHubSpawnPoint(k, 150, 260, homeDong) || GU_OFFICE[homeDong];
    h.homeDong = homeDong; h.pos = home.slice(); h.questTo = null; h.questHold = TUNE.HERO_HOLD;
    h.marker.setLngLat(h.pos); h.shadowMarker.setLngLat(h.pos);
  }
  if (typeof tickNpcNarration === 'function') tickNpcNarration(h, 'hero');
  if (h.questHold > 0) {
    h.questHold -= gdt;
    h.el.classList.remove('walking');
    return;
  }
  if (!h.questTo) {
    for (let n = 0; n < 12; n++) {
      const next = majorHubSpawnPoint(k, 100, 300, homeDong);
      if (next && heroSegOK(h.pos, next, [homeDong])) { h.questTo = next; break; }
    }
    if (!h.questTo) { h.questHold = 3; return; }
  }
  if (heroMoveTo(h, h.questTo, BASE_SPEED * TUNE.HERO_PATROL_SPEED * gdt)) {
    h.questTo = null;
    h.questHold = 3 + Math.random() * 5;
  }
}

/** 지금 손이 필요한 자리 — 내 영지 안에서 가장 가까운 곳 하나.
 *  ① 아군 부대가 교전 중(성 지원)  ② 우리 동에 적 부대가 들어와 있음(감시) */
function heroThreat(k, h) {
  // ⚠ 직선으로 **자기 땅만 밟고** 갈 수 있는 위협만 받는다(heroSegOK) — 안 재면 강 건너
  //   동맹성(이촌 등)의 교전에 끌려 한강 위를 1km 걸어가는 그림이 나온다(페이블 감사).
  //   segOK 는 HERO_SEG=20 개정 후 호출당 0.4~1ms 다(800m~2.5km 실측 2026-08-07).
  //   호출이 HERO_SCAN(2초)마다 + 자기 땅 위의 소수 후보뿐이라 여전히 감당된다 —
  //   단 이 게이트(guName·kingdom 필터)를 느슨하게 풀면 그때는 다시 잴 것.
  const own = heroOwn(k);
  let best = null, bd = TUNE.HERO_RESPOND_R;
  for (const e of enemies) {
    if (e === h || e.state === 'dead') continue;
    if (!e.guName || guFaction(e.guName) !== k) continue;   // 우리 땅에서 벌어지는 일만
    if (e.kingdom === k && e.state !== 'battle') continue;  // 아군은 싸울 때만 부른다
    const d = haversine(h.pos, e.pos);
    if (d < bd && heroSegOK(h.pos, e.pos, own)) { bd = d; best = e.pos.slice(); }
  }
  /* 플레이어는 enemies 배열에 없어서 따로 센다.
   * ⚠ **예전엔 `player.state === 'battle'` 일 때만 셌다 — 그게 "대장군이 침입자를 안 친다"의
   *   정체다**(2026-08-08 실측: 잠실 한복판 거리 0m·직선 통과 OK 인데 위협 판정 null).
   *   적 AI 부대는 위 반복문에서 **들어와 있기만 해도** 위협으로 잡히는데(교전 조건은
   *   아군에게만 붙는다) 플레이어만 예외였다 — 이 함수 주석의 ②(우리 동에 적 부대가
   *   들어와 있음=감시)가 정작 진짜 침입자에게만 적용이 안 되고 있었다.
   * ⚠ 후퇴 직후 유예(retreatGrace)는 존중한다 — tryStartBattles 와 같은 기준이라야
   *   '후퇴했는데 대장군이 바로 다시 달라붙는' 꼴이 안 난다. */
  if (k !== playerKingdom && player
      && !['dead', 'retreat', 'ferry'].includes(player.state) && !(player.retreatGrace > 0)
      && player.guName && guFaction(player.guName) === k) {
    const d = haversine(h.pos, player.pos);
    if (d < bd && heroSegOK(h.pos, player.pos, own)) { bd = d; best = player.pos.slice(); }
  }
  return best;
}

/* 자기 영지 안의 몹도 순찰 중 발견하면 사냥한다. 부대 침입·아군 교전이 항상 우선이고,
 * 몹 계통이 없는 부모판에서는 typeof 가드로 조용히 비활성화된다. */
function heroMobThreat(k, h) {
  if (typeof mobs === 'undefined') return null;
  const own = heroOwn(k);
  let best = null, bd = Math.min(TUNE.HERO_RESPOND_R, TUNE.HERO_MOB_HUNT_R || 900);
  for (const mob of mobs) {
    // 돈깨비 순찰대는 플레이어용 레이드다. 대장군이 순회지마다 자동 처치하면 레이드가 사라진다.
    if (!mob || mob.dead || mob.isLair || mob.dokkaebiRaidTeamId || factionAt(mob.pos) !== k) continue;
    const d = haversine(h.pos, mob.pos);
    if (d < bd && heroSegOK(h.pos, mob.pos, own)) { bd = d; best = mob; }
  }
  return best;
}
function heroHuntMob(h, mob, gdt) {
  if (!mob || mob.dead || typeof killMobByHero !== 'function') return false;
  const range = TUNE.HERO_MOB_RANGE || 60;
  if (haversine(h.pos, mob.pos) > range) { h.heroTo = mob.pos.slice(); return false; }
  h.heroTo = null; h.el.classList.remove('walking');
  h.heroMobTimer = (h.heroMobTimer || 0) + gdt;
  if (h.heroMobTimer < (TUNE.MOB_DUEL_INTERVAL || 0.9)) return true;
  h.heroMobTimer = 0;
  h.strike(mob.pos);
  const dmg = Math.max(1, Math.round((TUNE.HERO_MOB_DMG || TUNE.MOB_PLAYER_DMG || 4) * (h.heroAtk || 1)));
  mob.hp -= dmg;
  if (typeof renderMobHp === 'function') renderMobHp(mob);
  if (mob.hp <= 0) { killMobByHero(mob); h.heroMob = null; h.heroHold = TUNE.HERO_HOLD; }
  return true;
}

function tickHero(gdt, dt) {
  // 영토가 바뀌었는지는 5초에 한 번만 본다 — 매 프레임 52동 × 4진영을 훑으면 낭비다
  heroSigCd -= dt;
  const checkSig = heroSigCd <= 0;
  if (checkSig) heroSigCd = 5;

  for (const k of Object.keys(KINGDOMS)) {
    if (k === 'neutral' || !KINGDOMS[k].capital) continue;
    const questHero = capitalHeroes[k];
    if (!questHero || questHero.state === 'dead') {
      if (!capitalHeroRespawn[k]) capitalHeroRespawn[k] = gameTime + TUNE.HERO_RESPAWN;
      else if (gameTime >= capitalHeroRespawn[k]) {
        delete capitalHeroRespawn[k];
        delete capitalHeroes[k];
        spawnCapitalHero(k);
      }
    } else {
      delete capitalHeroRespawn[k];
      tickCapitalHero(k, questHero, gdt);
    }
    const h = heroes[k];

    // ---- 전멸 → 부활 ----
    if (!h || h.state === 'dead') {
      if (!heroRespawn[k]) heroRespawn[k] = gameTime + TUNE.HERO_RESPAWN;
      else if (gameTime >= heroRespawn[k]) {
        // 영지 검사를 delete **앞에** 둔다 — 뒤에 두면 타이머가 새로 걸려, 영지를 되찾은 뒤에도
        // HERO_RESPAWN 을 또 기다린다(페이블 감사). 지금은 되찾는 즉시 다음 틱에 복귀한다.
        if (!heroOwn(k).length) continue;   // 영지가 통째로 없어졌으면 돌아올 자리가 없다
        delete heroRespawn[k];
        heroes[k] = null; heroRoute[k] = null;
        spawnHero(k);
        log(`🏵 ${heroFullName(k, 0)}이(가) 전열에 복귀했습니다`,
          k === playerKingdom ? 't-win' : 't-info');
      }
      continue;
    }
    delete heroRespawn[k];
    // 근접 접촉은 전투와 별도다. 실제 대사는 아직 없고 npcs.js가 나레이션 요청 이벤트만 낸다.
    if (typeof tickNpcNarration === 'function') tickNpcNarration(h, 'hero');
    // 교전·퇴각 중에는 전투 코드가 주인이다. 붙은 자리를 지키도록 사수 시간만 채워 둔다
    if (h.state === 'battle' || h.state === 'retreat') { h.heroTo = null; h.heroHold = TUNE.HERO_HOLD; continue; }

    /* 2026-08-22 — 공성 중 순찰 AI가 목표를 덮어쓰지 못하게 대장군을 성에 묶는다. */
    if (h.siegeHold) {
      h.heroMob = null;
      h.heroTo = null;
      h.heroBack = null;
      heroMoveTo(h, h.siegeHold, BASE_SPEED * TUNE.HERO_RESPOND_SPEED * gdt);
      continue;
    }

    // ---- 영지 이탈 안전망 (2초마다) — 점령으로 발밑 땅이 넘어가는 경우가 실제로 있다 ----
    h.heroTerr -= dt;
    if (h.heroTerr <= 0) {
      h.heroTerr = 2;
      if (factionAt(h.pos) !== k) {
        heroRoute[k] = null;
        const r0 = heroRouteOf(k);
        const homeDong = heroHomeDong(k);
        h.heroTo = r0.path ? pointAlong(r0.path, 0).slice()
          : (homeDong && GU_OFFICE[homeDong] ? GU_OFFICE[homeDong].slice() : null);
        h.heroAt = 0; h.heroDir = 1; h.heroBack = null;
      }
    }

    // ---- 지원 대상 재탐색 (HERO_SCAN 초마다) ----
    h.heroScan -= dt;
    if (h.heroScan <= 0) {
      h.heroScan = TUNE.HERO_SCAN;
      const t = heroThreat(k, h);
      if (t) { h.heroMob = null; h.heroTo = t; }
      else {
        h.heroMob = heroMobThreat(k, h);
        if (h.heroMob) h.heroTo = h.heroMob.pos.slice();
      }
    }

    // ---- 주변 몹 사냥 (침입군·아군 교전보다 낮은 우선순위) ----
    if (h.heroMob) {
      if (h.heroMob.dead || factionAt(h.heroMob.pos) !== k) { h.heroMob = null; h.heroTo = null; }
      else if (heroHuntMob(h, h.heroMob, gdt)) continue;
    }

    // ---- 지원 이동 ----
    if (h.heroTo) {
      if (heroMoveTo(h, h.heroTo, BASE_SPEED * TUNE.HERO_RESPOND_SPEED * gdt)) {
        h.heroTo = null; h.heroHold = TUNE.HERO_HOLD;
      }
      continue;
    }
    if (h.heroHold > 0) { h.heroHold -= gdt; h.el.classList.remove('walking'); continue; }

    // ---- 순찰 ----
    let r = heroRouteOf(k);
    if (checkSig && r.sig !== heroSig(k)) {
      heroRoute[k] = null;
      r = heroRouteOf(k);
      h.heroBack = null;
      if (r.path) h.heroAt = Math.min(h.heroAt, r.path.total);
    }
    if (!r.path) { h.el.classList.remove('walking'); continue; }
    // 지원을 다녀왔으면 순찰선까지 걸어서 돌아간다 (pointAlong 을 바로 대입하면 순간이동한다)
    const on = pointAlong(r.path, h.heroAt);
    if (haversine(h.pos, on) > HERO_SNAP) {
      // 복귀 목표는 **한 번만** 고른다(heroBack) — 틱마다 segOK 를 돌리면 그게 새는 비용이다.
      if (!h.heroBack) {
        h.heroBack = on.slice();
        const own = heroOwn(k);
        if (!heroSegOK(h.pos, h.heroBack, own)) {
          // 이탈점에서 직선으로 못 돌아가는 자리다(사이에 강·남의 동) — 닿을 수 있는
          // 가장 가까운 경유지로 방향을 틀고 진행도도 거기에 맞춘다.
          let bi = -1, bd = Infinity;
          for (let i = 0; i < r.path.coords.length; i++) {
            const d = haversine(h.pos, r.path.coords[i]);
            if (d < bd && heroSegOK(h.pos, r.path.coords[i], own)) { bd = d; bi = i; }
          }
          if (bi >= 0) { h.heroBack = r.path.coords[bi].slice(); h.heroAt = r.path.cum[bi]; }
          // 전부 막혔으면 원래 목표로 그냥 간다 — 어색해도 멈춰 있는 것보다 낫다
        }
      }
      if (heroMoveTo(h, h.heroBack, BASE_SPEED * TUNE.HERO_RESPOND_SPEED * gdt)) h.heroBack = null;
      continue;
    }
    h.heroBack = null;

    h.heroAt += BASE_SPEED * TUNE.HERO_PATROL_SPEED * gdt * h.heroDir;
    if (h.heroAt >= r.path.total) { h.heroAt = r.path.total; h.heroDir = -1; h.heroHold = TUNE.HERO_HOLD * 0.5; }
    else if (h.heroAt <= 0) { h.heroAt = 0; h.heroDir = 1; h.heroHold = TUNE.HERO_HOLD * 0.5; }
    const prev = h.pos.slice();
    h.pos = pointAlong(r.path, h.heroAt).slice();
    h.el.classList.add('walking');
    heroFace(h, prev);
    h.marker.setLngLat(h.pos); h.shadowMarker.setLngLat(h.pos);
  }
}

function tickGarrison() { // 전멸한 수비대는 30분(게임) 후 리스폰
  for (const gu of Object.keys(GU_OFFICE)) {
    if (gu === '용산구') continue; // 아군 수비대도 전멸하면 재편성된다
    const owner = guFaction(gu);
    if (owner === 'neutral') continue;
    if (garrisonSquadsOf(gu).length > 0) { delete garrisonRespawn[gu]; continue; }
    if (!garrisonRespawn[gu]) {
      garrisonRespawn[gu] = gameTime + GARRISON_RESPAWN;
    } else if (gameTime >= garrisonRespawn[gu]) {
      delete garrisonRespawn[gu];
      spawnGarrison(gu);
      // ⚠ 실제로 선 부대를 센다. 예전엔 TUNE.GARRISON_PER_GU(6)를 그대로 찍었는데,
      //   성급별 편성(★3+ 6 · ★2 4 · ★1 2 · 동맹성 1) 도입 후로는 대부분의 동에서 거짓말이었다
      //   — ★1 동에 2부대가 서고도 로그는 "6개 부대"라고 말했다(2026-08-07 감사).
      log(`🛡 ${dongShort(gu)} 수비대가 재편성되었습니다 (${garrisonSquadsOf(gu).length}개 부대)`, 't-info');
    }
  }
}
