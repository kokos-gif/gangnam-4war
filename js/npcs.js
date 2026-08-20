/* ===================================================================
 * 강남 4국 대장전 — npcs.js : 지도 위 인물(도사·의원…) — **싸우지 않는 것들**
 *
 * 왜 별도 파일인가 — 부대(Squad)도 몹도 아니기 때문이다. 이들은 전투 코드가 한 줄도
 * 안 닿는다(교전 판정·병력·상성·사망이 전부 없다). 그래서 territory.js(영토)나
 * combat.js(전투)에 끼워 넣으면 두 파일의 주제가 흐려지고, 무엇보다 combat.js 는
 * 부모판과 글자까지 같아야 하는 0-diff 파일이라 여기 것이 새면 안 된다.
 * 의원이 들어올 자리도 여기다.
 *
 * ⚠ 이동은 짧은 직선 배회다 — 일반 부대의 장거리 목적지와 분리한다.
 * =================================================================== */
'use strict';

/* ---------- 그림 (2026-08-07 채택·설치 완료) ----------
 * ⚠ **영웅과 방식이 다르다.** 영웅은 진영당 1명이라 진영 CSS 변수(--hero-sheet) 하나로
 *   끝났지만, 도사는 **진영당 2명이고 둘의 그림이 서로 다르다**(_1 = 뚱뚱 · _2 = 평범).
 *   진영 클래스로는 못 가르므로 마커를 만들 때 **개체마다** --sage-sheet 를 박는다.
 *
 * ⚠ 표에 없는 자리는 이모지로 남는다 — 전역 스위치 하나로 켜면 그림 없는 개체가
 *   **빈 칸**이 된다(이모지보다 나쁘다. 몹에서 겪은 그 일). 그래서 개체 단위로 판정한다.
 *   SAGE_PER_KINGDOM 을 3 이상으로 올리면 셋째부터는 자동으로 이모지가 된다. */
const SAGE_SHEET_DIR = 'img/sheet/npc/sage/';
const SAGE_SHEETS = {   // 진영 → [1번(뚱뚱), 2번(평범)] 캐릭터 id
  wei: ['sage_blue_1',   'sage_blue_2'],    // 반포
  shu: ['sage_green_1',  'sage_green_2'],   // 잠실
  wu:  ['sage_red_1',    'sage_red_2'],     // 압구정
  jin: ['sage_yellow_1', 'sage_yellow_2'],  // 대치
};
/** 이 진영 i번째 도사의 시트 짝 — 없으면 null(이모지로 떨어진다) */
function sageArtOf(k, i) {
  const id = (SAGE_SHEETS[k] || [])[i];
  if (!id) return null;
  return {
    walk: `url('${SAGE_SHEET_DIR}${id}_walking_sheet_A.png')`,
    heal: `url('${SAGE_SHEET_DIR}${id}_heal_sheet_A.png')`,
  };
}

/* ---------- 병사 NPC · 마을사람 그림 (2026-08-19 설치 자산 배치) ---------- */
const SUPPORT_NPC_SHEET_DIR = 'img/sheet/npc/support/';
const SUPPORT_NPC_COLORS = { wei: 'blue', shu: 'green', wu: 'red', jin: 'yellow' };
const SUPPORT_NPC_ROLES = [
  { key: 'canon',   name: '벽력거', icon: '🛞' },
  { key: 'drum',    name: '군악대', icon: '🥁' },
  { key: 'scholar', name: '책사',   icon: '📜' },
  { key: 'supply',  name: '보급병', icon: '📦' },
];
function supportNpcArtOf(k, kind) {
  const color = SUPPORT_NPC_COLORS[k];
  if (!color || !SUPPORT_NPC_ROLES.some(r => r.key === kind)) return null;
  return { walk: `url('${SUPPORT_NPC_SHEET_DIR}aux_${color}_${kind}_walking_sheet_A.png')` };
}

const TOWN_NPC_SHEET_DIR = 'img/sheet/npc/town/';
const TOWN_NPC_KINDS = [
  { key: 'farmer',   name: '농부',      icon: '🧑‍🌾' },
  { key: 'farmwife', name: '마을 아낙', icon: '👩' },
  { key: 'porter',   name: '봇짐꾼',    icon: '🎒' },
  { key: 'maiden',   name: '마을 처녀', icon: '👧' },
  { key: 'merchant', name: '행상',      icon: '🧺' },
  { key: 'smith',    name: '대장장이',  icon: '🔨' },
  { key: 'fisher',   name: '어부',      icon: '🎣' },
  { key: 'butcher',  name: '푸주한',    icon: '🔪' },
];
function townNpcArtOf(kind) {
  if (!TOWN_NPC_KINDS.some(r => r.key === kind)) return null;
  return { walk: `url('${TOWN_NPC_SHEET_DIR}npc_${kind}_walking_sheet_A.png')` };
}

/* 축복 3종 — 무작위로 하나가 걸린다. 값은 TUNE, 곱해지는 자리는 squad.js 의
 * atkMul·moveMul·defMul 이다(거기서는 TUNE 을 안 읽고 이 파일이 넣은 수만 곱한다). */
const SAGE_BUFFS = [
  { field: 'sageAtk',  icon: '⚔',  name: '공격력',   tune: 'SAGE_ATK' },
  { field: 'sageMove', icon: '🌀', name: '이동속도', tune: 'SAGE_MOVE' },
  { field: 'sageDef',  icon: '🛡', name: '방어력',   tune: 'SAGE_DEF' },
];
const SAGE_FIELDS = SAGE_BUFFS.map(b => b.field);

let sages = [];        // { kingdom, pos, name, marker, el, to, wait, metAt, talkAt, fleeing }
let sageBuffUntil = 0; // 지금 걸린 축복의 만료 시각(gameTime). 0 = 없음
let ambientNpcs = [];  // 2026-08-19: { scope, kingdom?, dong, kind, pos, marker, el, to, wait }

/* ---------- 근접 대화/나레이션 연결점 ----------
 * 지금은 대사를 만들지 않는다. 영웅·도사 곁에 처음 들어온 순간 `gangnam:narration-request`
 * 이벤트만 보내고 말풍선(…)을 띄운다. 나중의 나레이션 생성기는 event.detail.speak(text)를
 * 호출하면 된다. 이동·전투 계통은 생성기를 전혀 몰라도 되고, 생성기가 없어도 게임은 돈다. */
function showNpcNarration(actor, text, record = true) {
  const line = String(text || '').trim().slice(0, 180);
  if (!actor || !line) return false;
  floatText(actor.pos, `💬 ${line}`);
  if (record) log(`💬 [${actor.name}] "${line}"`, 't-info');
  return true;
}
function requestNpcNarration(actor, role, reason = 'near') {
  let spoken = false;
  const detail = {
    version: 1,
    reason,
    speaker: { name: actor.name, role, kingdom: actor.kingdom || null },
    player: player ? { kingdom: playerKingdom, rank: player.rank, type: player.type } : null,
    speak(text) { spoken = showNpcNarration(actor, text, true) || spoken; },
  };
  if (typeof CustomEvent === 'function' && document && typeof document.dispatchEvent === 'function') {
    document.dispatchEvent(new CustomEvent('gangnam:narration-request', { detail }));
  }
  if (!spoken) showNpcNarration(actor, '…', false); // 생성기 연결 전의 최소 피드백 — 실제 대사는 아님
}
function tickNpcNarration(actor, role, distance) {
  if (!player || player.state === 'dead' || !actor || actor.state === 'dead') return;
  const range = Math.max(1, TUNE.SAGE_TALK_R || 130);
  const d = Number.isFinite(distance) ? distance : haversine(player.pos, actor.pos);
  if (d <= range) {
    if (!actor.narrationNear) {
      actor.narrationNear = true;
      requestNpcNarration(actor, role);
    }
  } else if (d > range * 1.5) {
    actor.narrationNear = false; // 충분히 멀어졌다 다시 오면 새 접촉으로 본다
  }
}
// 나중의 생성기·테스트 프레임이 고전 스크립트의 전역 렉시컬 바인딩을 추측하지 않게 공개한다.
// 실제 대사 공급은 여전히 `gangnam:narration-request` 이벤트의 detail.speak(text)가 정본이다.
if (typeof window !== 'undefined') window.npcNarration = {
  request: requestNpcNarration,
  tick: tickNpcNarration,
};

/* ---------- 배치 ---------- */
function sageName(k, i) {
  // 이름은 지역명만 쓴다(아파트 실명·상표 금지 — 헌법). 둘을 구분할 수 있게 번호를 붙인다.
  const base = (typeof guShort === 'function' && KINGDOMS[k]) ? guShort(KINGDOMS[k].capital) : '';
  return `${base} 도사${i > 0 ? ' ' + (i + 1) : ''}`;
}
/** 도사 둘은 각 진영의 주요거점 주변에서 등장하고 수도 동 안에서만 배회한다. */
function sageSpot(k) {
  if (typeof majorHubSpawnPoint === 'function') return majorHubSpawnPoint(k, 120, 280);
  const cap = KINGDOMS[k] && KINGDOMS[k].capital;
  const center = cap && (CAPITAL_POS[cap] || GU_OFFICE[cap]);
  return center ? center.slice() : null;
}
/** 이 점이 도사가 있어도 되는 땅인가 — 자기 진영의 수도 동 안 */
function sageLandOK(k, p) {
  if (nearHanRiver(p) || factionAt(p) !== k) return false;
  const cap = KINGDOMS[k] && KINGDOMS[k].capital;
  return !!cap && typeof guAt === 'function' && guAt(p) === cap;
}
function spawnSage(k, i) {
  const pos = sageSpot(k);
  if (!pos) return null;
  const K = KINGDOMS[k] || {};
  const art = sageArtOf(k, i);
  const el = document.createElement('div');
  el.className = 'sage-marker' + (k === playerKingdom ? ' sage-ally' : '') + (art ? ' sage-art' : '');
  // 구조는 병사 마커와 같다(.unit-inner > .char-wrap > .char-png) — 병사 CSS 산수를 그대로 쓴다
  el.innerHTML =
    `<div class="unit-inner">` +
      `<div class="name-tag"></div>` +
      `<div class="char-wrap">` +
        (art ? `<div class="char-png c-sage"></div>` : `<div class="sage-emoji">🧙</div>`) +
      `</div>` +
    `</div>`;
  if (K.color) el.style.setProperty('--sage-color', K.color);
  // ⚠ 개체마다 다른 그림 — 진영 CSS 변수로는 못 가른다(진영당 2명이라). 여기서 박는다.
  if (art) {
    el.style.setProperty('--sage-sheet', art.walk);
    el.style.setProperty('--sage-heal-sheet', art.heal);
  }
  const s = {
    kingdom: k, pos: pos.slice(), name: sageName(k, i), el,
    to: null, wait: Math.random() * TUNE.SAGE_PAUSE, metAt: -1e9, talkAt: -1e9, fleeing: false,
  };
  // ⚠ 이름은 textContent 로 넣는다 — 유저 입력이 아니어도 규칙을 한 곳에서 깨면 다음이 따라 깨진다(헌법)
  el.querySelector('.name-tag').textContent = s.name;
  el.addEventListener('click', (ev) => { ev.stopPropagation(); sageTalk(s); });
  s.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(s.pos).addTo(map);
  sages.push(s);
  return s;
}

function ambientNpcSeed(text) {
  let n = 0;
  for (const ch of String(text || '')) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return n;
}
function ambientNpcGapAt(p) {
  const occupied = sages.concat(ambientNpcs).filter(n => n && Array.isArray(n.pos));
  if (!occupied.length) return Infinity;
  return Math.min(...occupied.map(n => haversine(p, n.pos)));
}
/** 2026-08-20: 같은 중심에서 나온 주민·도사가 한 덩어리로 포개지지 않게 후보를 벌려 고른다. */
function spreadAmbientNpcSpot(dong, center, minM, maxM, seedText) {
  if (!center || !dong) return null;
  const lo = Math.max(0, Number(minM) || 0), hi = Math.max(lo, Number(maxM) || lo);
  const minGapRaw = typeof TUNE === 'object' ? (TUNE.AMBIENT_NPC_MIN_GAP ?? 140) : 140;
  const minGap = Math.max(0, Number(minGapRaw) || 0);
  const seed = ambientNpcSeed(seedText);
  let best = null, bestGap = -1;
  for (let t = 0; t < 48; t++) {
    const ring = lo + (hi - lo) * (((seed + t * 7) % 13) / 12);
    const angle = (seed * 53 + t * 137.508) % 360;
    const p = offsetPoint(center, ring, angle);
    if (nearHanRiver(p) || typeof guAt !== 'function' || guAt(p) !== dong) continue;
    const gap = ambientNpcGapAt(p);
    if (gap >= minGap) return p;
    if (gap > bestGap) { best = p; bestGap = gap; }
  }
  return best || center.slice();
}
/** 병사 NPC는 주요거점 바깥쪽에서 역할별로 서로 다른 자리를 고른다. */
function supportNpcSpot(k, roleKey = '') {
  const cap = KINGDOMS[k] && KINGDOMS[k].capital;
  const center = cap && (CAPITAL_POS[cap] || GU_OFFICE[cap]);
  return spreadAmbientNpcSpot(cap, center, 150, 420, `${k}:${roleKey}`);
}
const TOWN_NPC_DONG_COUNT = 37; // 2026-08-20: 기존 총원은 유지하고 52동 전체에서 자리를 나눈다.
/** 2026-08-20: 52동 중 서로 가장 먼 37동을 골라 특정 권역 밀집 없이 같은 총원을 배치한다. */
function townDongNames() {
  const pool = [...new Set(SEOUL_GU.features.map(f => f.properties.name))]
    .filter(n => Array.isArray(GU_OFFICE[n])).sort();
  const wanted = Math.min(TOWN_NPC_DONG_COUNT, pool.length);
  if (pool.length <= wanted) return pool;
  const center = pool.reduce((sum, n) => [sum[0] + GU_OFFICE[n][0], sum[1] + GU_OFFICE[n][1]], [0, 0])
    .map(v => v / pool.length);
  const chosen = [];
  while (chosen.length < wanted) {
    let best = null, bestGap = -1;
    for (const name of pool) {
      if (chosen.includes(name)) continue;
      const gap = chosen.length
        ? Math.min(...chosen.map(other => haversine(GU_OFFICE[name], GU_OFFICE[other])))
        : haversine(GU_OFFICE[name], center);
      if (gap > bestGap) { best = name; bestGap = gap; }
    }
    if (!best) break;
    chosen.push(best);
  }
  return chosen;
}
/** 마을사람도 보정된 GU_OFFICE 주변에서 기존 NPC와 간격을 두고 땅을 고른다. */
function townNpcSpot(dong, roleKey = '') {
  const center = GU_OFFICE[dong];
  if (!center) return null;
  return spreadAmbientNpcSpot(dong, center, 60, 60 + TUNE.SAGE_STEP, `${dong}:${roleKey}`);
}
/** 2026-08-19: 비전투 NPC 클릭이 지도 이동 명령으로 버블링되지 않게 입력만 삼킨다. */
function blockAmbientNpcMapClick(ev) {
  if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
}
function spawnAmbientNpc({ scope, kingdom = null, dong, role }) {
  const pos = scope === 'support' ? supportNpcSpot(kingdom, role && role.key) : townNpcSpot(dong, role && role.key);
  if (!pos || !role) return null;
  const art = scope === 'support' ? supportNpcArtOf(kingdom, role.key) : townNpcArtOf(role.key);
  const el = document.createElement('div');
  el.className = `ambient-npc-marker ${scope}-npc-marker` + (art ? ' npc-art' : '');
  el.innerHTML =
    `<div class="unit-inner">` +
      `<div class="name-tag"></div>` +
      `<div class="char-wrap">` +
        (art ? `<div class="char-png c-npc"></div>` : `<div class="npc-emoji">${role.icon}</div>`) +
      `</div>` +
    `</div>`;
  if (scope === 'support') {
    const K = KINGDOMS[kingdom] || {};
    if (K.color) el.style.setProperty('--npc-label-color', K.color);
  }
  // 2026-08-19: 역할마다 그림이 달라 진영 CSS가 아니라 개체에 직접 지정한다.
  if (art) el.style.setProperty('--npc-sheet', art.walk);
  const npc = {
    scope, kingdom, dong, kind: role.key, name: role.name, pos: pos.slice(), el,
    to: null, wait: Math.random() * TUNE.SAGE_PAUSE,
  };
  el.querySelector('.name-tag').textContent = npc.name;
  el.addEventListener('click', blockAmbientNpcMapClick);
  npc.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(npc.pos).addTo(map);
  ambientNpcs.push(npc);
  return npc;
}
function spawnAllAmbientNpcs() {
  for (const k of Object.keys(KINGDOMS)) {
    const K = KINGDOMS[k];
    if (k === 'neutral' || !K.capital) continue;
    for (const role of SUPPORT_NPC_ROLES) spawnAmbientNpc({ scope: 'support', kingdom: k, dong: K.capital, role });
  }
  const perDongValue = typeof TUNE === 'object' ? (TUNE.TOWN_PER_DONG ?? 1) : 1;
  const perDong = Math.max(0, Math.round(Number(perDongValue) || 0));
  let kindIndex = 0;
  for (const dong of townDongNames()) {
    for (let i = 0; i < perDong; i++) {
      const role = TOWN_NPC_KINDS[kindIndex++ % TOWN_NPC_KINDS.length];
      spawnAmbientNpc({ scope: 'town', dong, role });
    }
  }
}
function clearAmbientNpcs() {
  for (const npc of ambientNpcs) npc.marker.remove();
  ambientNpcs = [];
}
function spawnAllSages() {
  clearSages();
  const n = Math.max(0, Math.round(TUNE.SAGE_PER_KINGDOM));
  for (const k of Object.keys(KINGDOMS)) {
    if (k === 'neutral' || !KINGDOMS[k].capital) continue;
    for (let i = 0; i < n; i++) spawnSage(k, i);
  }
  spawnAllAmbientNpcs();
}
function clearSages() {
  for (const s of sages) s.marker.remove();
  sages = [];
  clearAmbientNpcs();
  sageClearBuffs();
}

/* ---------- 축복 ---------- */
function sageClearBuffs() {
  sageBuffUntil = 0;
  if (!player) return;
  for (const f of SAGE_FIELDS) player[f] = 1;
}
/** 축복 하나를 새로 건다 — **한 번에 하나만.** 셋을 겹쳐 쌓으면 '도사 순례'가 최적 플레이가
 *  되어 전선에서 멀어진다. 새로 받으면 앞의 것을 덮는다(지속시간도 다시 찬다). */
function sageBless(s) {
  if (!player || player.state === 'dead') return;
  const b = SAGE_BUFFS[Math.floor(Math.random() * SAGE_BUFFS.length)];
  for (const f of SAGE_FIELDS) player[f] = 1;
  player[b.field] = 1 + TUNE[b.tune];
  sageBuffUntil = gameTime + TUNE.SAGE_BUFF_TIME;
  s.metAt = gameTime;
  const pct = pctUp(1 + TUNE[b.tune]); // ⚠ pctUp 은 **배수**를 받는다 — 0.05 를 그대로 주면 "+-95%"
  log(`${b.icon} [${s.name}]의 축복 — ${b.name} ${pct} (${Math.round(TUNE.SAGE_BUFF_TIME)}초)`, 't-win');
  floatText(player.pos, `${b.icon} ${b.name} ${pct}`, true);
  sageHealMotion(s);
  if (typeof questTourEvent === 'function') questTourEvent('sage');
}
/** 치유 동작 1회 재생 — 축복이 **화면에 보이게** 하는 자리. 그림이 없는 개체면 조용히 지나간다.
 *  병사의 strike 관용구와 같다: 클래스를 뗐다가 리플로우로 애니메이션을 되감아 다시 건다. */
function sageHealMotion(s) {
  const w = s.el && s.el.querySelector('.char-wrap');
  if (!w || !s.el.classList.contains('sage-art')) return;
  w.classList.remove('healing');
  void w.offsetWidth;          // 리플로우 — 이게 없으면 연속 축복 때 두 번째가 안 돈다
  w.classList.add('healing');
  setTimeout(() => w.classList.remove('healing'), 1000); // CSS 재생시간과 같게 (.9s + 여유)
}
function tickSageBuff() { // 만료 처리 — 여기가 축복이 꺼지는 **유일한** 자리다
  if (!sageBuffUntil || gameTime < sageBuffUntil) return;
  sageClearBuffs();
  log('🌫 도사의 축복이 걷혔습니다', 't-info');
}

/* ---------- 말 걸기 (클릭) ---------- */
function sageTalk(s) {
  if (!player || player.state === 'dead') return;
  const d = haversine(player.pos, s.pos);
  if (d > TUNE.SAGE_TALK_R) {
    log(`🧙 [${s.name}] 이 너무 멉니다 (${Math.round(d)}m — ${TUNE.SAGE_TALK_R}m 안으로)`, 't-info');
    return;
  }
  if (s.kingdom !== playerKingdom) {
    // 적국 도사는 말을 섞지 않는다. 다가간 것만으로도 달아난다(잡을 수 없다 — 사용자 결정)
    s.fleeing = true; s.to = null; s.wait = 0;
    log(`🧙 [${s.name}] 이(가) 소매를 떨치고 달아납니다 — 적국의 도사입니다`, 't-battle');
    return;
  }
  if (gameTime - s.talkAt < TUNE.SAGE_TALK_CD) {
    const left = Math.ceil(TUNE.SAGE_TALK_CD - (gameTime - s.talkAt));
    log(`🧙 [${s.name}] "노잣돈은 아까 주지 않았나." (${left}초 뒤 다시)`, 't-info');
    return;
  }
  s.talkAt = gameTime;
  const lo = Math.round(TUNE.SAGE_TALK_GOLD_MIN), hi = Math.round(TUNE.SAGE_TALK_GOLD_MAX);
  const gold = lo + Math.floor(Math.random() * (Math.max(lo, hi) - lo + 1));
  player.gold += gold;
  log(`🧙 [${s.name}] 이(가) 노잣돈 ${gold}냥을 쥐여 줍니다`, 't-win');
  floatText(player.pos, `+${gold}냥`, true);
  if (typeof updateHUD === 'function') updateHUD();
}

/* ---------- 틱 ---------- */
function tickSages(gdt) {
  tickAmbientNpcs(gdt);
  tickSageBuff();
  if (!sages.length) return;
  const wander = BASE_SPEED * TUNE.SAGE_SPEED * gdt;
  const flee = BASE_SPEED * TUNE.SAGE_FLEE_SPEED * gdt;
  const alive = player && player.state !== 'dead';
  for (const s of sages) {
    const dP = alive ? haversine(s.pos, player.pos) : Infinity;
    if (alive) tickNpcNarration(s, 'sage', dP);

    // ① 적국 도사 — 다가오면 달아난다. 붙잡을 방법은 없다(전투 대상이 아니다).
    if (s.kingdom !== playerKingdom) {
      if (dP < TUNE.SAGE_FLEE_R) s.fleeing = true;
      else if (dP > TUNE.SAGE_FLEE_R * 2.5) s.fleeing = false;
      if (s.fleeing && alive) {
        // 플레이어 반대 방향 — 단, **본진 안으로만.** 밖으로 나가면 본진 안쪽으로 꺾는다
        // (도망은 가장 급한 상황이라, 여기가 빠지면 쫓기다 동맹성으로 흘러나간다)
        const away = bearingBetween(player.pos, s.pos);
        let np = offsetPoint(s.pos, flee, away);
        if (!sageLandOK(s.kingdom, np)) {
          const home = sageSpot(s.kingdom);
          np = home ? offsetPoint(s.pos, flee, bearingBetween(s.pos, home)) : s.pos;
        }
        sageMove(s, np);
        continue;
      }
    } else {
      // ② 아군 도사 — 다가가면 축복. 같은 도사에게는 쿨다운 뒤에 다시 받는다.
      if (alive && dP < TUNE.SAGE_MEET_R && gameTime - s.metAt >= TUNE.SAGE_MEET_CD) sageBless(s);
    }

    // ③ 배회 — **지금 자리 근처**(SAGE_STEP 반경)로 느긋하게.
    //   ⚠ sageSpot(영지 전체에서 뽑기)을 쓰면 목적지가 몇 km 밖 다른 동이 나와, 직선 이동이
    //     한강·남의 영지를 그대로 밟고 지나간다(페이블 감사). 근처 걸음은 양 끝이 다 자기
    //     땅이라 그럴 일이 사실상 없다. 영지 전체 뽑기는 스폰·귀환(sageSpot)에만 남긴다.
    if (s.wait > 0) { s.wait -= gdt; s.el.classList.remove('walking'); continue; }
    if (!s.to) {
      for (let t = 0; t < 12 && !s.to; t++) {
        const p = offsetPoint(s.pos, 60 + Math.random() * TUNE.SAGE_STEP, Math.random() * 360);
        if (sageLandOK(s.kingdom, p)) s.to = p;   // 본진만 — 동맹성으로는 걸어 나가지 않는다
      }
      if (!s.to) { s.wait = TUNE.SAGE_PAUSE; continue; } // 사방이 막힌 자리 — 쉬었다 다시
    }
    if (haversine(s.pos, s.to) <= wander) {
      s.pos = s.to.slice(); s.to = null;
      s.wait = TUNE.SAGE_PAUSE * (0.5 + Math.random());
      s.el.classList.remove('walking');
      s.marker.setLngLat(s.pos);
      continue;
    }
    sageMove(s, offsetPoint(s.pos, wander, bearingBetween(s.pos, s.to)));
  }
}
function sageMove(s, np) {
  const prev = s.pos.slice();
  s.pos = np;
  s.el.classList.add('walking');
  // 2026-08-14: 투영 노이즈를 버리고 수비대·영웅과 같은 방향 잠금을 쓴다.
  applyMarchFlip(s, screenXOf(s.pos) - screenXOf(prev));
  s.marker.setLngLat(s.pos);
}

function ambientNpcLandOK(npc, p) {
  if (nearHanRiver(p) || typeof guAt !== 'function') return false;
  const dong = npc.scope === 'support'
    ? (KINGDOMS[npc.kingdom] && KINGDOMS[npc.kingdom].capital)
    : npc.dong;
  return !!dong && guAt(p) === dong;
}
function tickAmbientNpcs(gdt) {
  if (!ambientNpcs.length) return;
  const step = BASE_SPEED * TUNE.SAGE_SPEED * gdt;
  for (const npc of ambientNpcs) {
    if (npc.wait > 0) { npc.wait -= gdt; npc.el.classList.remove('walking'); continue; }
    if (!npc.to) {
      for (let t = 0; t < 12 && !npc.to; t++) {
        const p = offsetPoint(npc.pos, 60 + Math.random() * TUNE.SAGE_STEP, Math.random() * 360);
        if (ambientNpcLandOK(npc, p)) npc.to = p;
      }
      if (!npc.to) { npc.wait = TUNE.SAGE_PAUSE; continue; }
    }
    if (haversine(npc.pos, npc.to) <= step) {
      npc.pos = npc.to.slice(); npc.to = null;
      npc.wait = TUNE.SAGE_PAUSE * (0.5 + Math.random());
      npc.el.classList.remove('walking');
      npc.marker.setLngLat(npc.pos);
      continue;
    }
    const prev = npc.pos.slice();
    const next = offsetPoint(npc.pos, step, bearingBetween(npc.pos, npc.to));
    if (!ambientNpcLandOK(npc, next)) {
      npc.to = null; npc.wait = TUNE.SAGE_PAUSE;
      npc.el.classList.remove('walking');
      continue;
    }
    npc.pos = next;
    npc.el.classList.add('walking');
    applyMarchFlip(npc, screenXOf(npc.pos) - screenXOf(prev));
    npc.marker.setLngLat(npc.pos);
  }
}

/* 소속이 바뀌면 아군/적국 판정이 통째로 뒤집힌다 — 표식과 걸려 있던 축복을 다시 맞춘다.
 * (loop.js 가 주소 변경 후에 부른다. 안 부르면 적국 도사가 계속 아군 색으로 남는다) */
function refreshSages() {
  for (const s of sages) {
    s.el.classList.toggle('sage-ally', s.kingdom === playerKingdom);
    s.fleeing = false;
  }
  sageClearBuffs();
}
