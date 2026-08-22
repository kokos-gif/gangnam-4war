'use strict';
/* ===================================================================
 * 2026-08-20 — 외곽 자원 채집에 3×3 큰 광맥 시트와 작은 조각 시트를 그대로 잘라 쓴다.
 * 제작·판매 효과는 아직 없고, 가까이서 4~5회 타격하면 조각 1종이 가방에 쌓인다.
 * =================================================================== */

const FARMING_WORLD_CENTER = [127.0450, 37.5070];
const farmingNodes = [];

function farmingTune(key, fallback) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? fallback) : fallback;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

function farmingHash(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function farmingHitGoal(key) {
  const lo = Math.max(1, Math.floor(farmingTune('FARMING_HITS_MIN', 4)));
  const hi = Math.max(lo, Math.floor(farmingTune('FARMING_HITS_MAX', 5)));
  return lo + farmingHash(key) % (hi - lo + 1);
}

function farmingOutwardBearing(pos) {
  const lat = (pos[1] + FARMING_WORLD_CENTER[1]) * Math.PI / 360;
  const east = (pos[0] - FARMING_WORLD_CENTER[0]) * Math.cos(lat);
  const north = pos[1] - FARMING_WORLD_CENTER[1];
  return Math.atan2(east, north) * 180 / Math.PI;
}

function farmingLandOK(dong, pos) {
  return !!pos && typeof guAt === 'function' && guAt(pos) === dong
    && (typeof nearHanRiver !== 'function' || !nearHanRiver(pos));
}

/* 2026-08-20 — 동 중심에서 바깥쪽으로 펼쳐 성·주민이 많은 중심부와 거리를 둔다. */
function farmingSpot(dong, seed = 0) {
  const center = typeof GU_OFFICE === 'object' ? GU_OFFICE[dong] : null;
  if (!Array.isArray(center) || typeof offsetPoint !== 'function') return null;
  const outward = farmingOutwardBearing(center);
  const turns = [0, 24, -24, 48, -48, 72, -72, 96, -96, 120, -120, 180];
  const radii = [720, 620, 540, 460, 380, 300, 220, 160];
  let best = null, bestScore = -Infinity;
  for (const radius of radii) {
    for (let i = 0; i < turns.length; i++) {
      const turn = turns[(i + seed) % turns.length];
      const pos = offsetPoint(center, radius, outward + turn);
      if (!farmingLandOK(dong, pos)) continue;
      const officeGap = Object.values(GU_OFFICE).reduce((gap, p) =>
        Math.min(gap, haversine(pos, p)), Infinity);
      const score = haversine(FARMING_WORLD_CENTER, pos) + Math.min(officeGap, 900) * 0.8;
      if (score > bestScore) { best = pos; bestScore = score; }
    }
  }
  return best || (farmingLandOK(dong, center) ? center.slice() : null);
}

const FARMING_FACTIONS = ['wei', 'wu', 'shu', 'jin'];
function farmingPickSpread(pool, chosen) {
  let bestIndex = 0, bestGap = -Infinity;
  for (let i = 0; i < pool.length; i++) {
    const gap = chosen.length
      ? Math.min(...chosen.map(p => haversine(p.pos, pool[i].pos)))
      : Infinity;
    if (gap > bestGap || (gap === bestGap && pool[i].dong.localeCompare(pool[bestIndex].dong) < 0)) {
      bestIndex = i;
      bestGap = gap;
    }
  }
  return pool.splice(bestIndex, 1)[0];
}

/* 2026-08-20 — 동 안에서는 외곽점을 쓰되, 동 선택은 4국에 균등 배분한다.
 * 압구정 시작권에는 한 곳을 먼저 예약해 10분 데모에서도 채집물을 바로 발견할 수 있게 한다. */
function farmingPlacementPlan() {
  const wanted = Math.max(0, Math.floor(farmingTune('FARMING_NODE_COUNT', 18)));
  if (!wanted || typeof GU_OFFICE !== 'object') return [];
  const candidates = Object.keys(GU_OFFICE).map((dong, i) => {
    const pos = farmingSpot(dong, i % 12);
    const faction = typeof guFaction === 'function' ? guFaction(dong) : null;
    return pos && FARMING_FACTIONS.includes(faction)
      ? { dong, pos, faction, radial: haversine(FARMING_WORLD_CENTER, pos) } : null;
  }).filter(Boolean);
  const pools = Object.fromEntries(FARMING_FACTIONS.map(faction =>
    [faction, candidates.filter(p => p.faction === faction)]));
  const quota = Object.fromEntries(FARMING_FACTIONS.map((faction, i) =>
    [faction, Math.floor(wanted / FARMING_FACTIONS.length) + (i < wanted % FARMING_FACTIONS.length ? 1 : 0)]));
  const chosen = [];
  const startPool = pools.wu;
  const startIndex = startPool.findIndex(p => p.dong === '압구정동');
  if (wanted > 0 && quota.wu > 0 && startIndex >= 0) {
    chosen.push(startPool.splice(startIndex, 1)[0]);
    quota.wu--;
  }
  let progressed = true;
  while (chosen.length < wanted && progressed) {
    progressed = false;
    for (const faction of FARMING_FACTIONS) {
      if (chosen.length >= wanted || quota[faction] <= 0 || !pools[faction].length) continue;
      chosen.push(farmingPickSpread(pools[faction], chosen));
      quota[faction]--;
      progressed = true;
    }
  }
  const fallback = FARMING_FACTIONS.flatMap(faction => pools[faction]);
  while (chosen.length < wanted && fallback.length) {
    chosen.push(farmingPickSpread(fallback, chosen));
  }
  return chosen.map((spot, i) => ({ ...spot, type: FARMING_TYPES[i % FARMING_TYPES.length] }));
}

function farmingSetCell(el, type) {
  el.style.setProperty('--farming-x', `${type.col * 50}%`);
  el.style.setProperty('--farming-y', `${type.row * 50}%`);
}

function farmingAttackRange(unit = null) {
  const base = Math.max(0, farmingTune('FARMING_HIT_RANGE', 65));
  const ranged = unit && unit.type === 'arc' ? Number(unit.engageRange) : 0;
  return Math.max(base, Number.isFinite(ranged) ? ranged : 0);
}

function farmingApproachPoint(node) {
  if (!node || !Array.isArray(node.pos) || typeof offsetPoint !== 'function') return null;
  const center = typeof GU_OFFICE === 'object' ? GU_OFFICE[node.dong] : null;
  if (!Array.isArray(center) || typeof bearingBetween !== 'function') return node.pos.slice();
  const stop = offsetPoint(node.pos, farmingAttackRange(player) * 0.6, bearingBetween(node.pos, center));
  return farmingLandOK(node.dong, stop) ? stop : node.pos.slice();
}

function farmingRecordHit(node, canStore) {
  if (!node || node.depleted) return 'inactive';
  if (node.hits + 1 >= node.hitGoal && !canStore) return 'full';
  node.hits++;
  if (node.hits >= node.hitGoal) {
    node.depleted = true;
    return 'mined';
  }
  return 'hit';
}

function farmingAnimateHit(node) {
  if (!node || !node.sprite) return;
  node.sprite.classList.remove('hit');
  void node.sprite.offsetWidth;
  node.sprite.classList.add('hit');
}

function farmingShowDrop(node) {
  if (!node || !node.el) return;
  const old = node.el.querySelector('.farming-drop-piece');
  if (old) old.remove();
  const piece = document.createElement('div');
  piece.className = 'farming-drop-piece';
  farmingSetCell(piece, node.type);
  piece.addEventListener('animationend', () => piece.remove(), { once: true });
  node.el.appendChild(piece);
}

function farmingFloat(node, text, good = false) {
  if (typeof floatText !== 'function') return;
  if (typeof allowCombatFloat === 'function' && !allowCombatFloat()) return;
  floatText(node.pos, text, good);
}

function hitFarmingNode(node) {
  if (!node || node.depleted || !player || ['dead', 'retreat', 'ferry'].includes(player.state)) return false;
  if (typeof dungeonActive === 'function' && dungeonActive()) return false;
  if (haversine(player.pos, node.pos) > farmingAttackRange(player)) return false;
  const dropCount = Math.max(1, Math.floor(farmingTune('FARMING_DROP_COUNT', 1)));
  const outcome = farmingRecordHit(node, typeof materialCanAdd === 'function'
    && materialCanAdd(node.type.id));
  if (outcome === 'full') {
    farmingFloat(node, '🎒 가방이 가득 찼습니다');
    log(`🎒 가방이 가득 차 ${node.type.name} 조각을 담을 수 없습니다`, 't-info');
    return false;
  }
  if (outcome !== 'hit' && outcome !== 'mined') return false;
  farmingAnimateHit(node);
  if (outcome === 'hit') {
    farmingFloat(node, `⛏ ${node.hits}/${node.hitGoal}`);
    return true;
  }
  if (!materialAdd(node.type.id, dropCount)) {
    node.depleted = false;
    node.hits = Math.max(0, node.hitGoal - 1);
    return false;
  }
  node.respawnIn = Math.max(0, farmingTune('FARMING_RESPAWN', 180));
  node.el.classList.add('depleted');
  farmingShowDrop(node);
  farmingFloat(node, `+${dropCount} ${node.type.name}`, true);
  log(`⛏ ${node.type.name} 채집 완료 — 조각 ${dropCount}개가 인벤토리에 들어왔습니다`, 't-win');
  /* 2026-08-23 — 성공한 채집에서만 낮은 확률로 하급 버프템 부산물을 준다. */
  if (typeof grantBuffItem === 'function') {
    grantBuffItem(node.pos, 1, `${node.type.name} 채집`, farmingTune('FARMING_BUFF_ITEM_DROP', 0.08));
  }
  if (typeof renderInventory === 'function') renderInventory();
  if (typeof updateHUD === 'function') updateHUD();
  return true;
}

function farmingClickNode(node, ev) {
  if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
  if (!player || node.depleted) return false;
  if (typeof wasdMode === 'function' && wasdMode()) return false;
  const dist = haversine(player.pos, node.pos);
  if (dist > farmingAttackRange(player)) {
    const stop = farmingApproachPoint(node) || node.pos.slice();
    if (typeof commandMove === 'function') commandMove(stop, '⛏');
    log(`⛏ ${node.type.name} 쪽으로 이동합니다 — 가까이 도착한 뒤 다시 눌러 타격하세요`, 't-info');
    return false;
  }
  if (typeof player.strike === 'function' && player.strike(node.pos, null) === false) return false;
  return hitFarmingNode(node);
}

function farmingTip(node) {
  if (node.depleted) return `⛏ ${node.type.name} 자원\n재생성까지 ${Math.ceil(node.respawnIn)}초`;
  return `⛏ ${node.type.name} 자원\n가까이서 ${node.hitGoal - node.hits}회 더 타격 → 조각 획득\n제작 기능은 준비 중`;
}

function spawnFarmingNode(plan, index) {
  const el = document.createElement('div');
  el.className = 'farming-marker farming-node-marker';
  el.dataset.depthLayer = '0';
  const anchor = document.createElement('div');
  anchor.className = 'farming-node-anchor';
  anchor.style.setProperty('--farming-pad', `${plan.type.groundPadPct}%`);
  const sprite = document.createElement('div');
  sprite.className = 'farming-node-sprite';
  farmingSetCell(sprite, plan.type);
  anchor.appendChild(sprite);
  el.appendChild(anchor);
  const node = {
    key: `${plan.type.id}:${plan.dong}:${index}`, type: plan.type, dong: plan.dong,
    pos: plan.pos.slice(), el, anchor, sprite, marker: null, hits: 0, hitGoal: 0,
    depleted: false, respawnIn: 0,
  };
  node.hitGoal = farmingHitGoal(node.key);
  el.addEventListener('click', ev => farmingClickNode(node, ev));
  node.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
    .setLngLat(node.pos).addTo(map);
  if (typeof addTip === 'function') addTip(el, () => farmingTip(node), node.pos);
  farmingNodes.push(node);
  return node;
}

function initFarming() {
  if (farmingNodes.length || typeof maplibregl !== 'object' || !map) return farmingNodes;
  farmingPlacementPlan().forEach(spawnFarmingNode);
  return farmingNodes;
}

function resetFarmingRuntime(clearBag = false) {
  for (const node of farmingNodes) {
    node.hits = 0;
    node.depleted = false;
    node.respawnIn = 0;
    if (node.el) {
      node.el.classList.remove('depleted');
      const piece = node.el.querySelector('.farming-drop-piece');
      if (piece) piece.remove();
    }
  }
  if (clearBag && typeof resetMaterialBag === 'function') resetMaterialBag();
}

function tickFarming(gdt) {
  const dt = Math.max(0, Number(gdt) || 0);
  if (!dt) return;
  for (const node of farmingNodes) {
    if (!node.depleted) continue;
    node.respawnIn = Math.max(0, node.respawnIn - dt);
    if (node.respawnIn > 0) continue;
    node.hits = 0;
    node.depleted = false;
    node.el.classList.remove('depleted');
  }
}

function farmingInventoryItems() {
  if (typeof materialBag !== 'object') return [];
  return FARMING_TYPES.filter(d => materialBag[d.id] > 0).map(d => ({
    icon: '⛏', name: d.name, kind: '채집 조각', count: materialBag[d.id],
    sprite: { col: d.col, row: d.row },
    desc: '외곽 자원을 타격해 얻은 조각입니다. 재료·제작 기능은 준비 중입니다.',
  }));
}
