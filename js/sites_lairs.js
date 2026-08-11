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
function mobLairPoint(spec) {
  const a = GU_OFFICE[spec.from], b = GU_OFFICE[spec.to];
  const base = [a[0] + (b[0] - a[0]) * spec.ratio, a[1] + (b[1] - a[1]) * spec.ratio];
  const routeBearing = bearingBetween(a, b);
  // 건물·도로 한가운데를 피하면서도 동 경계 밖이나 한강 위로 밀지 않는다.
  for (const signed of [180 * spec.side, -180 * spec.side, 300 * spec.side, -300 * spec.side, 0]) {
    const p = signed ? offsetPoint(base, Math.abs(signed), routeBearing + (signed > 0 ? 90 : -90)) : base;
    if (guAt(p) && !nearHanRiver(p)) return p;
  }
  return base;
}
const MOB_LAIRS = MOB_LAIR_BLUEPRINTS.map(spec => ({
  ...spec,
  name: spec.mobKey === 'bandit' ? '도적 소굴' : '탈주병 소굴',
  image: `img/bld/etc_bld/${spec.mobKey === 'bandit' ? 'wood_fort' : 'bandit_fort'}.png`,
  pos: mobLairPoint(spec),
  marker: null,
}));
const mobLairMarkers = [];

/* mob.js의 선택적 배치 훅. undefined=기존 플레이어 주변 생성, null=이번 보충 보류. */
function mobSpawnPoint(key) {
  if (key !== 'bandit' && key !== 'deserter') return undefined;
  if (!player) return null;
  const spawnMin = TUNE.MOB_LAIR_SPAWN_MIN ?? 80;
  const spawnMax = Math.max(spawnMin, TUNE.MOB_LAIR_SPAWN_MAX ?? 260);
  const activeMax = Math.max(500, TUNE.MOB_DESPAWN - spawnMin);
  const homes = MOB_LAIRS
    .filter(lair => lair.mobKey === key && haversine(player.pos, lair.pos) <= activeMax)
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

/* 소굴 사람형 몹은 적 부대 전과의 1/4로 합산한다. 몹 40명 = 적 부대 10부대. */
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
      + `<span class="mob-lair-label">${lair.name}</span>`;
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (!player) return;
      const resident = mobs
        .filter(m => !m.dead && m.lairId === lair.id)
        .sort((a, b) => haversine(player.pos, a.pos) - haversine(player.pos, b.pos))[0];
      if (resident) huntMob(resident);
      else {
        commandMove(lair.pos.slice(), '🏚️');
        log(`🏚️ ${lair.name}으로 진군 — 주변 ${lair.mobKey === 'bandit' ? '도적' : '탈주병'}을 수색합니다`, 't-info');
      }
    });
    lair.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(lair.pos).addTo(map);
    mobLairMarkers.push(lair.marker);
    addTip(el, `${lair.name} · ${dongShort(lair.from)}–${dongShort(lair.to)} 길목\n`
      + `주변 몹 처치 → 전과 +${meritText(TUNE.MOB_MERIT ?? 0.25)} · 장비 획득 기회\n클릭 → 주둔 몹 공격 (비어 있으면 소굴로 이동)`);
  }
}
