/* ===================================================================
 * 서울 점령전 — sites_lairs.js: 초반 사냥 소굴·소굴 몹 배치·전과
 * sites.js에서 독립한 기능군. territory 뒤, mob/sites 앞에 로드한다.
 * =================================================================== */
'use strict';

/* ==================== 초반 사냥 소굴 ====================
 * 수도끼리 바로 맞붙기 전, 길목의 소굴을 돌며 전과와 장비를 마련하는 중간 목표.
 * 나루터는 전 진영 공통 회색 1종만 쓰고, 도적·탈주병만 아래 소굴에 묶는다.
 * 좌표는 수도 사이를 보간한 뒤 길에서 살짝 비켜 세운다 — 실제 상호·시설명은 쓰지 않는다. */
const MOB_LAIR_BLUEPRINTS = [
  { id: 'wei-bandit',    mobKey: 'bandit',   from: '반포동',   to: '압구정동', ratio: 0.28, side:  1 },
  { id: 'wei-deserter',  mobKey: 'deserter', from: '반포동',   to: '대치동',   ratio: 0.28, side: -1 },
  { id: 'wu-bandit',     mobKey: 'bandit',   from: '압구정동', to: '대치동',   ratio: 0.28, side: -1 },
  { id: 'wu-deserter',   mobKey: 'deserter', from: '압구정동', to: '반포동',   ratio: 0.28, side:  1 },
  { id: 'jin-bandit',    mobKey: 'bandit',   from: '대치동',   to: '잠실동',   ratio: 0.35, side:  1 },
  { id: 'jin-deserter',  mobKey: 'deserter', from: '대치동',   to: '압구정동', ratio: 0.28, side: -1 },
  { id: 'shu-bandit',    mobKey: 'bandit',   from: '잠실동',   to: '대치동',   ratio: 0.35, side: -1 },
  { id: 'shu-deserter',  mobKey: 'deserter', from: '잠실동',   to: '압구정동', ratio: 0.28, side:  1 },
];
function lairFarFromCastle(pos) {
  const gap = Math.max(0, TUNE.MOB_LAIR_CASTLE_GAP || 450);
  return Object.values(GU_OFFICE).every(castle => haversine(pos, castle) >= gap);
}
function mobLairPoint(spec, previous = null, rng = Math.random) {
  const a = GU_OFFICE[spec.from], b = GU_OFFICE[spec.to];
  const routeBearing = bearingBetween(a, b);
  const moveMin = Math.max(180, TUNE.MOB_LAIR_SPAWN_MAX || 260);
  // 같은 길목을 지키되 매 수명마다 길의 앞뒤·양옆을 다시 뽑는다. 고정 좌표 8개가 영구히
  // 박혀 있던 때와 달리, 실제로 짐을 싸 다른 자리에 목책을 치는 유랑형이다.
  for (let attempt = 0; attempt < 96; attempt++) {
    const ratio = Math.max(0.16, Math.min(0.62, spec.ratio + (rng() - 0.5) * 0.34));
    const base = [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
    const side = rng() < 0.5 ? spec.side : -spec.side;
    const p = offsetPoint(base, 150 + rng() * 260, routeBearing + side * 90);
    if (!guAt(p) || nearHanRiver(p) || !lairFarFromCastle(p)) continue;
    if (previous && haversine(previous, p) < moveMin) continue;
    return p;
  }
  // 유효한 새 자리를 못 찾으면 옛 안전 좌표를 쓴다. 물 위·판 밖보다는 같은 길목이 낫다.
  const base = [a[0] + (b[0] - a[0]) * spec.ratio, a[1] + (b[1] - a[1]) * spec.ratio];
  for (const signed of [180 * spec.side, -180 * spec.side, 300 * spec.side, -300 * spec.side, 0]) {
    const p = signed ? offsetPoint(base, Math.abs(signed), routeBearing + (signed > 0 ? 90 : -90)) : base;
    if (guAt(p) && !nearHanRiver(p) && lairFarFromCastle(p)) return p;
  }
  // 좁은 길목에서 후보가 모두 막힌 경우에도 성 발밑으로 돌아가지는 않는다. 양 수도 사이를
  // 넓게 훑어 가장 가까운 성과의 간격이 큰 지점을 고른다.
  let best = base, bestGap = -1;
  for (let i = 0; i < 72; i++) {
    const ratio = 0.12 + (i % 12) / 11 * 0.76;
    const mid = [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
    const p = offsetPoint(mid, 180 + Math.floor(i / 12) * 90, routeBearing + (i % 2 ? 90 : -90));
    if (!guAt(p) || nearHanRiver(p)) continue;
    const gap = Math.min(...Object.values(GU_OFFICE).map(castle => haversine(p, castle)));
    if (gap > bestGap) { bestGap = gap; best = p; }
  }
  return best;
}
const MOB_LAIRS = MOB_LAIR_BLUEPRINTS.map(spec => ({
  ...spec,
  name: spec.mobKey === 'bandit' ? '도적 소굴' : '탈주병 소굴',
  image: `img/bld/etc_bld/${spec.mobKey === 'bandit' ? 'wood_fort' : 'bandit_fort'}.png`,
  pos: mobLairPoint(spec),
  marker: null, el: null, active: true, dead: false,
  hp: Math.max(1, TUNE.MOB_LAIR_HP || 60), maxHp: Math.max(1, TUNE.MOB_LAIR_HP || 60),
  expiresAt: 0, respawnAt: 0, myTimer: 0, hisTimer: 0, aggro: false,
  type: { icon: '🏚️' }, kind: 'lair', boss: false, isLair: true,
}));
const mobLairMarkers = [];

function mobLairLife(rng = Math.random) {
  const lo = Math.max(1, TUNE.MOB_LAIR_LIFE_MIN || 240);
  const hi = Math.max(lo, TUNE.MOB_LAIR_LIFE_MAX || lo);
  return lo + rng() * (hi - lo);
}

/* 2026-08-18 — 공원 중심에서만 쥐·뱀이 보충되도록 주택가 무작위 배치를 막는다.
 * 두 종을 같은 공원에 놓으면 각 1마리여도 한 무리처럼 붙어 보이므로, 쥐는 가장 가까운
 * 공원·뱀은 그다음 공원으로 분리한다. */
function mobParkSpawnPoint(key) {
  if (!Array.isArray(mobSpawnOrigin) || !Array.isArray(MOB_PARK_HABITATS)) return null;
  const parks = MOB_PARK_HABITATS.slice()
    .sort((a, b) => haversine(mobSpawnOrigin, a.pos) - haversine(mobSpawnOrigin, b.pos));
  const park = parks[key === 'snake' && parks.length > 1 ? 1 : 0];
  if (!park) return null;
  const slots = [[0, 0], [28, 0], [28, 90], [28, 180], [28, 270],
    [52, 36], [52, 108], [52, 180], [52, 252], [52, 324]];
  for (const [radius, bearing] of slots) {
    const pos = radius ? offsetPoint(park.pos, radius, bearing) : park.pos.slice();
    if (typeof mobPointInWater === 'function' && mobPointInWater(pos)) continue;
    if (mobs.some(m => !m.dead && haversine(m.pos, pos) < 12)) continue;
    return { pos, park: park.name };
  }
  return null;
}

/* mob.js의 선택적 배치 훅. undefined=기존 플레이어 주변 생성, null=이번 보충 보류. */
function mobSpawnPoint(key, type) {
  if (typeof dungeonActive === 'function' && dungeonActive()) return null; // 2026-08-19 — 지하에 있는 동안 지상 보충 보류
  if (type && type.habitat === 'park') return mobParkSpawnPoint(key);
  if (key !== 'bandit' && key !== 'deserter') return undefined;
  if (!player) return null;
  const spawnMin = TUNE.MOB_LAIR_SPAWN_MIN ?? 80;
  const spawnMax = Math.max(spawnMin, TUNE.MOB_LAIR_SPAWN_MAX ?? 260);
  const activeMax = Math.max(500, TUNE.MOB_DESPAWN - spawnMin);
  const homes = MOB_LAIRS
    .filter(lair => lair.active && lair.mobKey === key && haversine(player.pos, lair.pos) <= activeMax)
    .map(lair => ({
      lair,
      residents: mobs.filter(m => !m.dead && m.lairId === lair.id).length,
      distance: haversine(player.pos, lair.pos),
    }))
    .sort((a, b) => (a.residents - b.residents) || (a.distance - b.distance));
  for (const home of homes) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const radius = spawnMin + Math.random() * (spawnMax - spawnMin);
      const pos = offsetPoint(home.lair.pos, radius, Math.random() * 360);
      if (!guAt(pos) || nearHanRiver(pos)) continue;
      if (haversine(player.pos, pos) >= TUNE.MOB_DESPAWN) continue;
      if (mobs.some(m => haversine(m.pos, pos) < TUNE.MOB_MIN_GAP)) continue;
      return { pos, lairId: home.lair.id };
    }
  }
  return null;
}

/* 소굴 사람형 몹만 적 부대 전과의 1/4로 합산한다. 야생·던전 몹은 전과 대신 드롭·층 개방만 준다. */
function awardMobExperience(mob) {
  if (!mob || !mob.lairId) return;
  const value = Number.isFinite(TUNE.MOB_MERIT) ? TUNE.MOB_MERIT : 0.25;
  addWarMerit(value);
  log(`⚔️ ${mob.name} 토벌 전과 +${meritText(value)} (누적 ${meritText()})`, 't-win');
  const nr = nextRank();
  if (nr && wins >= nr.need) log(`⭐ ${nr.elite ? TYPES[player.type].eliteName + ' 전직' : nr.name + ' 승급'} 가능!`, 't-win');
  updatePromoteBtn();
}

function initMobLairs() {
  if (mobLairMarkers.length) return;
  for (const lair of MOB_LAIRS) {
    const el = document.createElement('div');
    el.className = `mob-lair-marker lair-${lair.mobKey}`;
    el.innerHTML = `<div class="mob-lair-sprite" style="background-image:url('${lair.image}')"></div>`
      + `<div class="mob-hp"><i></i></div><span class="mob-lair-label">${lair.name}</span>`;
    lair.el = el;
    lair.expiresAt = gameTime + mobLairLife();
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (!player || !lair.active) return;
      huntMob(lair); // 목책 자체가 전투 대상 — 주변 몹은 각 마커를 눌러 따로 공격한다.
    });
    lair.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(lair.pos).addTo(map);
    mobLairMarkers.push(lair.marker);
    addTip(el, () => `${lair.name} · ${dongShort(lair.from)}–${dongShort(lair.to)} 길목\n`
      + (lair.active
        ? `목책 ${Math.max(0, Math.ceil(lair.hp))}/${lair.maxHp} · 약 ${Math.max(0, Math.ceil(lair.expiresAt - gameTime))}초 뒤 철수\n`
        : `짐을 거두는 중 · 약 ${Math.max(0, Math.ceil(lair.respawnAt - gameTime))}초 뒤 다른 곳에 등장\n`)
      + `주변 몹 처치 → 전과 +${meritText(TUNE.MOB_MERIT ?? 0.25)} · 장비 획득 기회\n클릭 → 목책 공격`);
  }
}

function clearMobLairResidents(lair, preserveFighting = false) {
  if (typeof mobs === 'undefined' || typeof removeMob !== 'function') return;
  for (const mob of mobs.slice()) {
    if (mob.lairId !== lair.id) continue;
    if (preserveFighting && typeof mobInFight === 'function' && mobInFight(mob)) continue;
    removeMob(mob);
  }
}
function deactivateMobLair(lair, reason) {
  if (!lair || !lair.active) return;
  lair.active = false; lair.dead = true; lair.aggro = false;
  lair.respawnAt = gameTime + Math.max(1, TUNE.MOB_LAIR_RESPAWN || 45);
  // 목책을 부숴도 이미 칼을 맞대고 있는 주민은 전투가 끝날 때까지 남는다. inactive 틱이
  // 그 전투를 감시하고, 끝난 뒤에야 주민을 정리하고 새 소굴을 세운다.
  clearMobLairResidents(lair, true);
  if (typeof mobTarget !== 'undefined' && mobTarget === lair) mobTarget = null;
  if (!lair.el) return;
  lair.el.classList.remove('hurt');
  if (reason === 'destroyed') {
    lair.el.classList.add('breaking');
    floatText(lair.pos, '💥 목책 붕괴!', true);
    log(`💥 ${lair.name}의 목책을 부쉈습니다 — 패잔병이 흩어지고 다른 곳으로 달아납니다`, 't-win');
    setTimeout(() => { if (!lair.active && lair.el) lair.el.style.display = 'none'; }, 420);
  } else {
    lair.el.style.display = 'none';
    if (player && haversine(player.pos, lair.pos) <= TUNE.MOB_DESPAWN) {
      log(`🏚️ ${lair.name}이(가) 짐을 거두고 자취를 감췄습니다`, 't-info');
    }
  }
}
function activateMobLair(lair) {
  const previous = lair.pos && lair.pos.slice();
  lair.pos = mobLairPoint(lair, previous);
  lair.active = true; lair.dead = false; lair.aggro = false;
  lair.hp = lair.maxHp = Math.max(1, TUNE.MOB_LAIR_HP || 60);
  lair.myTimer = 0; lair.hisTimer = 0;
  lair.expiresAt = gameTime + mobLairLife(); lair.respawnAt = 0;
  if (!lair.el || !lair.marker) return;
  lair.el.style.display = '';
  lair.el.classList.remove('breaking', 'hurt');
  const bar = lair.el.querySelector('.mob-hp > i');
  if (bar) bar.style.width = '100%';
  lair.marker.setLngLat(lair.pos);
}
function destroyMobLair(lair) { deactivateMobLair(lair, 'destroyed'); }
function resetMobLairs() {
  for (const lair of MOB_LAIRS) activateMobLair(lair);
}
function tickMobLairs() {
  for (const lair of MOB_LAIRS) {
    if (lair.active && gameTime >= lair.expiresAt) {
      // 주민이 플레이어와 싸우는 동안 자연 철수하면 적이 통째로 증발한다. 전투가 끝날 때까지
      // 수명만 짧게 연장한다. 플레이어가 목책을 직접 부수는 명시적 파괴는 그대로 유효하다.
      const fighting = typeof mobs !== 'undefined' && mobs.some(m =>
        !m.dead && m.lairId === lair.id && typeof mobInFight === 'function' && mobInFight(m));
      if (fighting) lair.expiresAt = gameTime + 1;
      else deactivateMobLair(lair, 'expired');
    }
    else if (!lair.active && gameTime >= lair.respawnAt) {
      const fighting = typeof mobs !== 'undefined' && mobs.some(m =>
        !m.dead && m.lairId === lair.id && typeof mobInFight === 'function' && mobInFight(m));
      if (fighting) lair.respawnAt = gameTime + 1;
      else { clearMobLairResidents(lair); activateMobLair(lair); }
    }
  }
}
