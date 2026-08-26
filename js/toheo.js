/* ===================================================================
 * 강남 4국 대장전 — toheo.js : 토허족 침입 (강남 전용 · 비공유)
 *
 * 5분마다 소규모(8기·15%), 15분마다 대규모(12기·30%)가 지도를 가로질러 행진하며
 * 그 사이 영토 1위 국가의 부대 병력을 순차로 깎는다. 전투 계통에 들어가지 않는
 * 재난이라 몹 목록에도 없고, 맞을 수도 때릴 수도 없다.
 * ⚠ 공유 파일(combat/hud/mob/squad/test.html)은 건드리지 않는다.
 * ⚠ loseTroop() 을 부르지 않는다 — 회피·부상비율·격파판정·자동퇴각이 전부 딸려온다.
 *    재난은 퇴각을 유발하지 않고, 아무도 전멸시키지 않는다(최소 1명 보장).
 * =================================================================== */
'use strict';

const TOHEO_SHEET_DIR = 'img/sheet/npc/toheo/';
const TOHEO_KINDS = Object.freeze(['saber', 'spear', 'mace', 'bow']); // 족장은 선두 1기 고정

const toheoState = {
  elapsed: 0,        // 게임초 누적
  smallAt: 300,      // 다음 소규모 시각(게임초) — reset 이 TUNE 으로 다시 잡는다
  bigAt: 900,        // 다음 대규모 시각(게임초)
  raid: null,        // 진행 중 침입
  camHoldUntil: 0,   // 실시간 ms — 이 시각까지 추적 카메라를 멈춘다
  lastTarget: null,  // 직전에 친 나라 — 연속 타격을 줄이는 가중치에만 쓴다(세이브 안 함)
};

function toheoTune(key, dflt) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? dflt) : dflt;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : dflt;
}
function toheoSeenIntro() {
  try { return sessionStorage.getItem('toheoSeenIntro_v1') === '1'; } catch (e) { return true; }
}
function toheoMarkIntroSeen() {
  try { sessionStorage.setItem('toheoSeenIntro_v1', '1'); } catch (e) {}
}
/* wasd_move.js 의 applyCamera 가 typeof 가드로 부른다 — 참인 동안만 추적을 멈춘다.
 * ⚠ 기본 양보 상한(WASD_CAM_YIELD_MAX_MS 2200ms)보다 긴 4초를 쓰기 때문에 필요하다. */
function toheoCameraHold() {
  return typeof performance === 'object' && performance.now() < toheoState.camHoldUntil;
}

/* ---------- 목표국 ----------
 * 2026-08-26 — 옛 판은 '영토 1위 하나'만 골랐다. 시작 영토가 16/14/11/9 라 동률이 날 일이
 * 없었고, 그래서 무작위 가지가 한 번도 발동하지 않은 채 잠실만 계속 맞았다.
 * 이제 영토수^BIAS 가중 추첨을 쓴다 — 1위가 가장 자주 맞지만 모두가 맞는다. */
function toheoTargetKingdom() {
  const keys = Object.keys(typeof KINGDOMS === 'object' ? KINGDOMS : {}).filter(k => k !== 'neutral');
  if (!keys.length) return null;
  const pow = Math.max(0, toheoTune('TOHEO_TARGET_BIAS', 2));
  const pool = [];
  let total = 0;
  for (const k of keys) {
    const n = typeof heroOwn === 'function' ? heroOwn(k).length : 0;
    if (n <= 0) continue;                       // 이미 망한 나라는 안 친다
    let w = Math.pow(n, pow);
    if (k === toheoState.lastTarget) w *= Math.max(0, toheoTune('TOHEO_REPEAT_MUL', 0.35));
    if (!(w > 0)) continue;
    pool.push([k, w]); total += w;
  }
  if (!pool.length) return null;
  let r = Math.random() * total;
  for (const [k, w] of pool) {
    if ((r -= w) <= 0) { toheoState.lastTarget = k; return k; }
  }
  const last = pool[pool.length - 1][0];       // 부동소수 오차로 다 못 빼면 마지막
  toheoState.lastTarget = last;
  return last;
}
function toheoKingdomShort(k) {
  const K = typeof KINGDOMS === 'object' ? KINGDOMS[k] : null;
  return K && K.label ? K.label.split(' ')[0] : '';
}
function toheoAnchor(kingdom) {
  const K = typeof KINGDOMS === 'object' ? KINGDOMS[kingdom] : null;
  const cap = K && K.capital;
  const center = cap && typeof DONG_CENTER === 'object' ? DONG_CENTER[cap] : null;
  const office = cap && typeof CAPITAL_OFFICE === 'object' ? CAPITAL_OFFICE[cap] : null;
  const pos = Array.isArray(center) ? center : office;
  return Array.isArray(pos) ? pos.slice() : null;
}

/* ---------- 경로 ---------- */
function toheoMarchLine(kingdom, big) {
  const span = toheoTune('TOHEO_MARCH_SPAN_M', 2600);
  const heading = 200 + Math.random() * 80;   // 북동에서 들어와 남서로 빠지는 계열
  let center = null;
  if (!big && typeof player !== 'undefined' && player && Array.isArray(player.pos)) {
    // 소규모는 플레이어 옆을 스쳐 지나가게 민다 — 카메라를 안 뺏고도 반드시 보인다.
    center = offsetPoint(player.pos, toheoTune('TOHEO_SMALL_PASS_M', 150), heading + 90);
  }
  if (!center) center = toheoAnchor(kingdom);
  if (!center) return null;
  return {
    heading,
    center,
    from: offsetPoint(center, span, heading + 180),
    to: offsetPoint(center, span, heading),
  };
}
function toheoPointAt(line, t) {
  return [line.from[0] + (line.to[0] - line.from[0]) * t,
          line.from[1] + (line.to[1] - line.from[1]) * t];
}
function toheoRiderPos(line, rider, t) {
  const base = toheoPointAt(line, t);
  const back = offsetPoint(base, rider.back, line.heading + 180);
  return rider.lat ? offsetPoint(back, rider.lat, line.heading + 90) : back;
}

/* ---------- 기병 마커 ----------
 * 그림 기계는 비전투 NPC(.ambient-npc-marker + .char-png.c-npc)를 그대로 빌린다.
 * 시트 칸이 442x351 로 커서 --sheet-* 세 값만 .toheo-marker 에서 덮어쓴다(style.css).
 * 새 키프레임을 만들지 않는다 — pngWalkNpc 가 --sheet-frame 을 읽어 8칸을 돌린다. */
function toheoRiderEl(kind, chief, flip) {
  const el = document.createElement('div');
  el.className = 'ambient-npc-marker toheo-marker npc-art walking'
    + (chief ? ' toheo-chief' : '') + (flip ? ' flip' : '');
  el.innerHTML =
    '<div class="unit-inner">'
      + (chief ? '<div class="name-tag">토허족 족장</div>' : '')
      + '<div class="char-wrap"><div class="char-png c-npc"></div></div>'
    + '</div>';
  el.style.setProperty('--npc-sheet', `url('${TOHEO_SHEET_DIR}toheo_big_${kind}_walking_sheet_A.png')`);
  return el;
}
function toheoSpawnRiders(line, count) {
  if (typeof maplibregl !== 'object' || typeof map === 'undefined' || !map) return [];
  const colGap = toheoTune('TOHEO_COL_GAP_M', 150);
  const rowGap = toheoTune('TOHEO_ROW_GAP_M', 170);
  const cols = Math.max(1, Math.round(toheoTune('TOHEO_COLS', 4)));
  const flip = Math.sin(line.heading * Math.PI / 180) < 0;   // 서진이면 좌우 반전
  const riders = [];
  for (let i = 0; i < count; i++) {
    const chief = i === 0;
    const kind = chief ? 'chief' : TOHEO_KINDS[(i - 1) % TOHEO_KINDS.length];
    // 2026-08-26 — 3열 세로 행렬을 TUNE 기반의 넓고 얕은 횡대로 편다.
    const lat = chief ? 0 : (((i - 1) % cols) - (cols - 1) / 2) * colGap;
    const back = chief ? 0 : (Math.floor((i - 1) / cols) + 1) * rowGap;
    const rider = { lat, back, el: toheoRiderEl(kind, chief, flip) };
    rider.marker = new maplibregl.Marker({ element: rider.el, anchor: 'bottom' })
      .setLngLat(toheoRiderPos(line, rider, 0)).addTo(map);
    riders.push(rider);
  }
  return riders;
}

/* ---------- 피해 ----------
 * 현재 병력의 pct% 를 깎되 최소 1명은 남긴다. 플레이어 부대는 전량 부상병으로 들어가
 * 구청에서 되살릴 수 있다(injured 는 플레이어 진영에서만 누적되는 기존 규칙 그대로). */
function toheoStrike(sq, pct) {
  if (!sq || sq.dead || !(sq.troops > 1)) return 0;
  const lost = Math.min(Math.max(0, sq.troops - 1), Math.floor(sq.troops * pct / 100));
  if (!(lost > 0)) return 0;
  sq.troops -= lost;
  if (sq.faction === 'player') sq.injured = (Number(sq.injured) || 0) + lost;
  if (typeof sq.renderGauge === 'function') sq.renderGauge();
  return lost;
}
function toheoVictims(kingdom, from) {
  const list = [];
  if (typeof enemies !== 'undefined' && Array.isArray(enemies)) {
    for (const s of enemies) {
      if (!s || s.dead || s.kingdom !== kingdom || !(s.troops > 1)) continue;
      list.push(s);
    }
  }
  if (typeof player !== 'undefined' && player && !player.dead && player.troops > 1
      && typeof playerKingdom === 'string' && playerKingdom === kingdom) {
    list.push(player);
  }
  // 행렬이 들어오는 쪽에서 가까운 부대부터 — 게이지가 줄줄이 내려가 '휩쓸린다'가 읽힌다.
  if (typeof haversine === 'function') {
    list.sort((a, b) => haversine(from, a.pos) - haversine(from, b.pos));
  }
  return list;
}

/* ---------- 안내 ----------
 * 손절부인 배너(js/advisor.js)를 그대로 빌린다. 배너가 떠 있는 동안 기존 팁이 끼어들지
 * 않는 것은 advisor.js 의 advisorVisible() 가드가 이미 보장한다. */
function toheoAnnounce(kingdom, big) {
  if (typeof showAdvisorBanner !== 'function') return;
  const name = toheoKingdomShort(kingdom);
  const j = typeof josa === 'function' ? josa(name, '을', '를') : '를';
  const pct = Math.round(big ? toheoTune('TOHEO_BIG_PCT', 30) : toheoTune('TOHEO_SMALL_PCT', 15));
  let text;
  if (toheoSeenIntro()) {
    text = `토허족이 ${name}${j} 칩니다 — 병사 ${pct}%가 쓸려나갑니다.`;
  } else {
    text = `북쪽에서 흙먼지가 입니다 — 토허족입니다. 저들은 예고 없이 들이닥쳐 한 나라의 `
      + `병사를 쓸어갑니다. 이번엔 ${name}입니다. 막을 방법은 없습니다. `
      + `규제란 원래 우상향의 반대편에서 오는 법.`;
    toheoMarkIntroSeen();
  }
  showAdvisorBanner({ text });
  /* 침입 배너가 닫힌 직후 대기 중이던 일반 팁이 곧바로 밀려나오지 않게, advisor 의
   * 최소 간격 시계도 지금으로 민다. advisor.js 는 우리 비공유 파일이라 만져도 된다. */
  if (typeof advisorState === 'object' && advisorState) {
    advisorState.lastShownAt = advisorState.mainElapsed;
  }
}

/* ---------- 침입 ---------- */
function startToheoRaid(big) {
  // 다음 시각은 성사 여부와 무관하게 먼저 민다 — 실패해도 매 프레임 재시도하지 않게.
  const smallPeriod = Math.max(30, toheoTune('TOHEO_SMALL_PERIOD_SEC', 300));
  const bigPeriod = Math.max(60, toheoTune('TOHEO_BIG_PERIOD_SEC', 900));
  toheoState.smallAt = toheoState.elapsed + smallPeriod;
  if (big) toheoState.bigAt = toheoState.elapsed + bigPeriod;
  const kingdom = toheoTargetKingdom();
  const line = kingdom ? toheoMarchLine(kingdom, big) : null;
  if (!line) return;
  const count = Math.max(1, Math.round(big
    ? toheoTune('TOHEO_BIG_RIDERS', 12) : toheoTune('TOHEO_SMALL_RIDERS', 8)));
  const riders = toheoSpawnRiders(line, count);
  if (!riders.length) return;
  toheoState.raid = {
    big, kingdom, line, riders, progress: 0, lost: 0, struck: 0,
    marchSec: Math.max(1, toheoTune('TOHEO_MARCH_SEC', 20)),
    pct: big ? toheoTune('TOHEO_BIG_PCT', 30) : toheoTune('TOHEO_SMALL_PCT', 15),
    queue: toheoVictims(kingdom, line.from),
  };
  toheoAnnounce(kingdom, big);
  if (typeof triggerScreenShake === 'function') triggerScreenShake(toheoTune('TOHEO_SHAKE_PX', 6));
  if (typeof playEtcSound === 'function') playEtcSound('alarmRaid');
  /* 대규모만 4초 시선 이동. 추적 카메라는 toheoCameraHold() 로 멈춰 두고, 풀리면
   * 기존 lerp(WASD_CAM_K)가 알아서 플레이어에게 돌아온다 — 복귀 코드가 따로 없다. */
  if (big && typeof map === 'object' && map && typeof map.flyTo === 'function') {
    toheoState.camHoldUntil = performance.now() + toheoTune('TOHEO_CAM_SEC', 4) * 1000;
    map.flyTo({ center: line.center, duration: toheoTune('TOHEO_CAM_FLY_MS', 900) });
  }
}
function advanceToheoRaid(gdt) {
  const r = toheoState.raid;
  if (!r) return;
  r.progress = Math.min(1, r.progress + gdt / r.marchSec);
  for (const rider of r.riders) rider.marker.setLngLat(toheoRiderPos(r.line, rider, r.progress));
  // 행진 전 구간에 고르게 나눠 한 부대씩 — 부대가 많아도 한 프레임에 몰리지 않는다.
  const due = Math.floor(r.queue.length * r.progress);
  while (r.struck < due && r.struck < r.queue.length) {
    r.lost += toheoStrike(r.queue[r.struck], r.pct);
    r.struck++;
  }
  if (r.progress < 1) return;
  while (r.struck < r.queue.length) {
    r.lost += toheoStrike(r.queue[r.struck], r.pct);
    r.struck++;
  }
  endToheoRaid();
}
function endToheoRaid() {
  const r = toheoState.raid;
  toheoState.raid = null;
  if (!r) return;
  for (const rider of r.riders) rider.marker.remove();
  if (typeof log === 'function') {
    const name = toheoKingdomShort(r.kingdom);
    const j = typeof josa === 'function' ? josa(name, '을', '를') : '를';
    log(`🐎 토허족이 ${name}${j} 휩쓸었습니다 — 병력 ${Math.round(r.lost)}명 손실`, 't-battle');
  }
}

/* loop.js 의 typeof 가드가 부른다. gdt = 게임초(배속을 따라간다). */
function tickToheo(gdt) {
  if (typeof document === 'undefined' || typeof map === 'undefined' || !map) return;
  if (typeof tutorialModeActive === 'function' && tutorialModeActive()) return;
  toheoState.elapsed += Math.max(0, Number(gdt) || 0);
  if (toheoState.raid) { advanceToheoRaid(Math.max(0, Number(gdt) || 0)); return; }
  if (toheoState.elapsed < toheoTune('TOHEO_FIRST_DELAY_SEC', 300)) return;
  if (toheoState.elapsed >= toheoState.bigAt) startToheoRaid(true);
  else if (toheoState.elapsed >= toheoState.smallAt) startToheoRaid(false);
}

/* 새 게임이 이전 판의 행렬과 타이머를 이어받지 않게 한다. 세이브에는 넣지 않으므로
 * 불러오기도 여기를 지나 다시 처음부터 센다(사용자 지시 2026-08-26). */
function resetToheoRuntimeState() {
  if (toheoState.raid) {
    for (const rider of toheoState.raid.riders) rider.marker.remove();
  }
  toheoState.raid = null;
  toheoState.elapsed = 0;
  /* 2026-08-26 — 첫 등장은 '첫 침입 대기'가 정한다. 예전엔 소규모 주기가 그 자리를 겸해
   * 첫 등장이 max(대기, 주기) 로 밀렸다(둘 다 300이라 5분). 데모에서 토허족은 한 번은
   * 반드시 보여야 하므로 첫 등장과 반복 주기를 분리한다. 주기는 그대로 300이다. */
  const first = Math.max(30, toheoTune('TOHEO_FIRST_DELAY_SEC', 300));
  toheoState.smallAt = first;
  toheoState.bigAt = Math.max(first + 60, toheoTune('TOHEO_BIG_PERIOD_SEC', 900));
  toheoState.camHoldUntil = 0;
  toheoState.lastTarget = null;
}
