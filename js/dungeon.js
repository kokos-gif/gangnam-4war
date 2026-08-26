'use strict';
/* ===================================================================
 * 던전 — 지상 입구와 층별 래스터 지도를 이어 준다.
 * 전투·몹·부대는 본편 객체를 그대로 쓰고, 이 파일은 입퇴장과 층 상태만 가진다.
 * =================================================================== */

const DUNGEON_RUNTIME = {
  initialized: false, floorKey: null, enteredGateKey: null, pendingGateKey: null,
  pendingAction: null,
  transitioning: false, cleared: false, returnCamera: null,
  surfaceMarkers: [], insideMarkers: [], stairMarker: null, upStairMarker: null, goldBoxMarker: null,
  expeditions: [], mobs: [], checkTimer: null,
};

function dungeonActive() { return !!DUNGEON_RUNTIME.floorKey; }
function dungeonFloor() { return DUNGEON_FLOORS[DUNGEON_RUNTIME.floorKey] || null; }
function dungeonTune(key, fallback) {
  return typeof TUNE === 'object' ? (TUNE[key] ?? fallback) : fallback;
}
function dungeonPlayerMoveMul() {
  if (!dungeonActive()) return 1;
  // 2026-08-20 — 지상 주인공 기본 배수 2.925가 지하 WASD에도 중복돼 기준속도의 약 3배로 움직였다.
  const surfaceBaseMul = Math.max(0, dungeonTune('PLAYER_BASE_MOVE_MUL', 2.925));
  const dungeonBaseMul = Math.max(0, dungeonTune('DUNGEON_WASD_SPEED_MUL', 1));
  return surfaceBaseMul > 0 ? dungeonBaseMul / surfaceBaseMul : 1;
}
function dungeonLayerId(key) { return `dungeon-${String(key).toLowerCase()}-raster`; }
function ensureDungeonRasterLayer(key) {
  if (!map || typeof map.getLayer !== 'function') return false;
  const layerId = dungeonLayerId(key);
  if (!map.getLayer(layerId) && typeof addDungeonRasterLayer === 'function') {
    try { addDungeonRasterLayer(); }
    catch (error) { console.error(`[dungeon] ${key} 지도 레이어 생성 실패`, error); }
  }
  if (map.getLayer(layerId)) {
    const style = typeof map.getStyle === 'function' ? map.getStyle() : null;
    const layers = (style && style.layers) || [];
    if (typeof map.moveLayer === 'function' && layers.length && layers[layers.length - 1].id !== layerId) {
      try { map.moveLayer(layerId); }
      catch (error) { console.error(`[dungeon] ${key} 지도 레이어 순서 복구 실패`, error); }
    }
    return true;
  }
  console.error(`[dungeon] ${key} 지도 레이어가 없습니다`);
  return false;
}
function setDungeonLayerVisible(key, visible) {
  if (!ensureDungeonRasterLayer(key)) return false;
  map.setLayoutProperty(dungeonLayerId(key), 'visibility', visible ? 'visible' : 'none');
  if (map.getLayer('dungeon-blackout-layer')) {
    map.setLayoutProperty('dungeon-blackout-layer', 'visibility', visible ? 'visible' : 'none');
  }
  return true;
}
function restoreDungeonRasterLayers() {
  if (!map || typeof map.getLayer !== 'function') return;
  for (const key of Object.keys(DUNGEON_FLOORS)) {
    if (map.getLayer(dungeonLayerId(key))) continue;
    if (dungeonActive() && DUNGEON_RUNTIME.floorKey === key) setDungeonLayerVisible(key, true);
    else ensureDungeonRasterLayer(key);
  }
}
function dungeonGateExitTarget(gateKey) {
  const gate = DUNGEON_ENTRANCES[gateKey];
  if (!gate) return null;
  return offsetPoint(gate.pos, Math.max(0, dungeonTune('DUNGEON_FAIL_EXIT_OFFSET_M', 90)), gate.exitBearing);
}
function dungeonRevivalTarget() {
  if (!dungeonActive()) return null;
  /* 2026-08-21 — 탑에서는 들어온 문을 먼저 보고, 없을 때만 자기 국 지하문으로 떨어진다. */
  const entered = DUNGEON_RUNTIME.enteredGateKey;
  const gateKey = entered && DUNGEON_ENTRANCES[entered]
    ? entered
    : (playerKingdom && DUNGEON_ENTRANCES[playerKingdom] ? playerKingdom : null);
  const gate = DUNGEON_ENTRANCES[gateKey];
  const pos = dungeonGateExitTarget(gateKey);
  return gate && pos ? { gu: gate.gu, pos, distance: 0, dungeon: true, gateKey } : null;
}

function dungeonSetPlayerPos(pos, guName = null) {
  if (!player || !Array.isArray(pos)) return;
  endBattlesOf(player);
  player.moveSeq = (player.moveSeq || 0) + 1;
  player.path = null; player.vel = null; player.progress = 0; player.speedMul = 1;
  if (player.state !== 'dead' && player.state !== 'retreat') player.state = 'idle';
  player.attackTarget = null;
  player.pos = pos.slice(); player.guName = guName;
  player.el.classList.remove('walking');
  player.marker.setLngLat(player.pos);
  player.shadowMarker.setLngLat(player.pos);
  if (typeof destMarker !== 'undefined' && destMarker) { destMarker.remove(); destMarker = null; }
  if (typeof drawPlayerRoute === 'function') drawPlayerRoute(null);
  if (typeof clearTargetRing === 'function') clearTargetRing();
  if (typeof setFrontBadge === 'function') setFrontBadge(false);
}

function dungeonRemoveExpeditions() {
  const doomed = new Set(DUNGEON_RUNTIME.expeditions);
  for (const e of doomed) {
    if (!e) continue;
    if (typeof endBattlesOf === 'function') endBattlesOf(e);
    e.state = 'dead';
    if (e.marker) e.marker.remove();
    if (e.shadowMarker) e.shadowMarker.remove();
  }
  if (typeof enemies !== 'undefined') enemies = enemies.filter(e => !doomed.has(e));
  DUNGEON_RUNTIME.expeditions = [];
}

function dungeonRemoveFloorMobs() {
  if (typeof mobs !== 'undefined' && typeof removeMob === 'function') {
    for (const mob of mobs.slice()) if (mob.dungeonMob) removeMob(mob);
  }
  DUNGEON_RUNTIME.mobs = [];
}

function tickDungeonMobsOnly(gdt, dt) {
  if (typeof mobs === 'undefined' || typeof tickMobs !== 'function') return;
  // 2026-08-19 — 기존 tickMobs의 거리 정리가 판 밖의 지상 몹까지 지우지 않게 지하 개체만 넘긴다.
  const surfaceMobs = mobs.filter(mob => !mob.dungeonMob);
  const surfaceRespawns = typeof mobRespawn !== 'undefined' ? mobRespawn : null;
  const surfaceRetryAt = typeof mobFixedSpawnRetryAt !== 'undefined' ? mobFixedSpawnRetryAt : null;
  mobs = mobs.filter(mob => mob.dungeonMob);
  if (surfaceRespawns) mobRespawn = [];
  if (surfaceRetryAt) mobFixedSpawnRetryAt = Object.create(null);
  try { tickMobs(gdt, dt); }
  finally {
    if (surfaceRespawns) mobRespawn = surfaceRespawns.concat(mobRespawn);
    if (surfaceRetryAt) mobFixedSpawnRetryAt = surfaceRetryAt;
    mobs = surfaceMobs.concat(mobs);
  }
}

function dungeonStopCheck() {
  if (DUNGEON_RUNTIME.checkTimer) clearInterval(DUNGEON_RUNTIME.checkTimer);
  DUNGEON_RUNTIME.checkTimer = null;
}

function resetDungeonRuntimeState() {
  const wasActive = dungeonActive();
  dungeonStopCheck();
  dungeonRemoveExpeditions();
  if (wasActive && typeof clearMobs === 'function') clearMobs();
  if (wasActive && typeof mobSpawnOrigin !== 'undefined') mobSpawnOrigin = null;
  if (DUNGEON_RUNTIME.floorKey) setDungeonLayerVisible(DUNGEON_RUNTIME.floorKey, false);
  document.body.classList.remove('in-dungeon');
  if (player && player.el) player.el.classList.remove('dungeon-player');
  DUNGEON_RUNTIME.floorKey = null;
  DUNGEON_RUNTIME.enteredGateKey = null;
  DUNGEON_RUNTIME.pendingGateKey = null;
  DUNGEON_RUNTIME.pendingAction = null;
  DUNGEON_RUNTIME.transitioning = false;
  DUNGEON_RUNTIME.cleared = false;
  DUNGEON_RUNTIME.returnCamera = null;
  DUNGEON_RUNTIME.mobs = [];
  const confirmEl = document.getElementById('dungeon-confirm');
  const fadeEl = document.getElementById('dungeon-blackout');
  if (confirmEl) confirmEl.classList.add('hidden');
  if (fadeEl) fadeEl.classList.add('hidden');
  if (window.__wasd && typeof window.__wasd.refreshMode === 'function') window.__wasd.refreshMode(true);
}

function dungeonStoreClear(floorKey) {
  const progress = { ...dungeonProgressRead() };
  progress[floorKey] = true;
  try { localStorage.setItem('gangnamDungeon_v1', JSON.stringify(progress)); }
  catch (_) {}
  finally { dungeonProgressInvalidate(); }
}

/* 2026-08-26 — 황금환약은 지하·탑 계열마다 한 번만 회수한다. */
function dungeonGoldBoxProgressKey(floorKey) {
  const key = String(floorKey || '');
  if (key.startsWith('B')) return 'goldbox_underground';
  if (key.startsWith('T')) return 'goldbox_tower';
  return key ? `goldbox_${key}` : '';
}
function dungeonGoldBoxTaken(floorKey) {
  const key = dungeonGoldBoxProgressKey(floorKey);
  return !!(key && dungeonProgressRead()[key]);
}

/* 2026-08-26 — 층을 비우면 최심부 상자가 열린다. 판정은 dungeonCheckClear 가 이미 했다. */
function dungeonOpenGoldBox() {
  const el = DUNGEON_RUNTIME.goldBoxMarker && DUNGEON_RUNTIME.goldBoxMarker.getElement();
  if (!el || el.style.display === 'none') return;
  el.classList.add('opened');
  const small = el.querySelector('small');
  if (small) small.textContent = '✨ 열렸습니다';
}

/* 최상급(6등급) 장비 1개를 가방에 넣는다. 내 병종이 쓸 수 있는 것만 고른다. */
function dungeonGrantTopItem(floor) {
  if (typeof itemsOfTier !== 'function' || typeof bagAdd !== 'function') return;
  const pool = itemsOfTier(6).filter(d =>
    typeof itemUsable !== 'function' || itemUsable(d, player.type));
  const pick = pool.length ? rand(pool) : null;
  if (!pick) { log(`🏆 ${floor.label} 돌파 — 줄 수 있는 최상급 장비가 없습니다`, 't-info'); return; }
  const equipmentAdded = bagAdd(pick.id);
  if (!equipmentAdded) {
    log(`🎒 가방이 가득 차 [${pick.name}]을(를) 못 받았습니다 — 쓰지 않는 것을 상점에 파세요`, 't-info');
  } else {
    floatText(player.pos, `✨ ${pick.name}!`, true);
    log(`🏆 ${floor.label} 돌파 — 확정 전리품 [${pick.name}] 획득 · 가방에서 눌러 장착`, 't-win');
  }
  /* 2026-08-23 — 장비 가방이 가득 찬 경우에도 별도 최상층 버프 보상은 지급한다. */
  if (typeof grantBuffItem === 'function') {
    const n = Math.max(0, Math.floor(dungeonTune('DUNGEON_TOP_BUFF_ITEMS', 1)));
    for (let i = 0; i < n; i++) grantBuffItem(player.pos, 6, `${floor.label} 돌파 전리품`);
  }
  /* 2026-08-26 — 최심부 황금상자는 계열별 첫 전멸 보상에만 황금환약을 더한다. */
  if (floor.goldBox && !dungeonGoldBoxTaken(DUNGEON_RUNTIME.floorKey)
      && typeof addPotion === 'function' && typeof POTION_BY_ID === 'object') {
    const pill = POTION_BY_ID.gold_hwanyak;
    if (pill) {
      if (addPotion('gold_hwanyak', 1) >= 1) {
        dungeonStoreClear(dungeonGoldBoxProgressKey(DUNGEON_RUNTIME.floorKey));
        floatText(player.pos, `${floor.goldBox === 'black' ? '🖤' : '🤍'} 황금상자!`, true);
        log(`${floor.goldBox === 'black' ? '🖤' : '🤍'} ${floor.label} 최심부 황금상자 — [${pill.name}] 획득! 가방에서 먹으면 영구 +10%`, 't-win');
      } else {
        log(`💊 [${pill.name}]을(를) 더 지닐 수 없습니다 — 가진 것을 먼저 드십시오`, 't-info');
      }
    }
  }
  if (typeof renderInventory === 'function') renderInventory();
}

function dungeonCheckClear() {
  if (!dungeonActive()) return;
  if (typeof gamePaused !== 'undefined' && gamePaused) return;
  // 2026-08-19 — 던전 몹 이동은 부대의 tickVel을 안 지나므로 여기서 벽 안 진입만 되돌린다.
  if (typeof mobs !== 'undefined' && typeof removeMob === 'function') {
    for (const mob of mobs.slice()) {
      if (!mob.dungeonMob) continue;
      const from = mob.dungeonSafePos || mob.home;
      const safe = clampMoveBeforeHan(from, mob.pos);
      if (haversine(safe, mob.pos) > 0.05) {
        mob.pos = safe.slice();
        mob.marker.setLngLat(mob.pos);
      }
      mob.dungeonSafePos = mob.pos.slice();
    }
  }
  if (DUNGEON_RUNTIME.cleared) return;
  const floor = dungeonFloor();
  const expDone = DUNGEON_RUNTIME.expeditions.length
    && DUNGEON_RUNTIME.expeditions.every(e => !e || e.state === 'dead');
  const mobDone = !floor.clearNeedsMobs
    || DUNGEON_RUNTIME.mobs.every(m => !m || !mobs.includes(m));
  if (!expDone || !mobDone) return;
  DUNGEON_RUNTIME.cleared = true;
  dungeonOpenGoldBox();
  if (floor.topDrop) dungeonGrantTopItem(floor);
  else {
    dungeonStoreClear(DUNGEON_RUNTIME.floorKey);
    if (player && typeof floatText === 'function') floatText(player.pos, `${floor.rewardTier}등급 무기 개방!`, true);
    log(`🏆 ${floor.label} 원정대 격파 — ${floor.rewardTier}등급 무기가 개방됐습니다`, 't-win');
  }
}

function dungeonSpawnMobs(floor) {
  DUNGEON_RUNTIME.mobs = [];
  const density = Math.max(0, dungeonTune('DUNGEON_MOB_DENSITY', 1));
  for (const row of floor.mobs || []) {
    const count = Math.min(row.spots.length, Math.max(0, Math.round(row.spots.length * density)));
    for (let i = 0; i < count; i++) {
      const mob = spawnMob('monster', row.key, { pos: dungeonFloorPoint(floor, row.spots[i]), boss: !!row.boss });
      if (!mob) continue;
      mob.dungeonMob = true;
      if (mob.el) mob.el.classList.add('dungeon-mob');
      mob.noGenericRespawn = true;
      /* 층 배수 — 표가 없으면 1이라 B1은 그대로다. */
      const power = Math.max(0.1, Number(floor.mobPowerMul) || 1);
      if (power !== 1) {
        mob.dungeonPowerMul = power;
        mob.maxHp = Math.max(1, Math.round(mob.maxHp * power));
        mob.hp = mob.maxHp;
      }
      /* 2026-08-24 — 최종 층의 위압감은 전투 수치와 분리해 내부 몹 그림 크기만 키운다. */
      const scale = Math.max(0.1, Number(floor.mobScale) || 1);
      if (scale !== 1 && mob.el) {
        const sprite = mob.el.querySelector('.mob-png, .mob-emoji');
        if (sprite && typeof getComputedStyle === 'function') {
          const computed = getComputedStyle(sprite);
          for (const v of ['--mob-h', '--mob-boss-h']) {
            const cur = parseFloat(computed.getPropertyValue(v));
            if (Number.isFinite(cur) && cur > 0) sprite.style.setProperty(v, `${Math.round(cur * scale)}px`);
          }
        }
      }
      mob.dungeonSafePos = mob.pos.slice();
      DUNGEON_RUNTIME.mobs.push(mob);
    }
  }
}

function dungeonSpawnExpeditions(floor) {
  dungeonRemoveExpeditions();
  /* 2026-08-21 — 탑은 한 국의 세뇌군만 내되 플레이어와 같은 국이면 다른 국으로 돌린다. */
  const others = Object.keys(KINGDOMS).filter(k => !['neutral', playerKingdom].includes(k));
  let roster;
  if (floor.expeditionKingdom) {
    const k = floor.expeditionKingdom === playerKingdom ? others[0] : floor.expeditionKingdom;
    roster = k ? new Array(floor.expeditionPx.length).fill(k) : [];
  } else {
    roster = others;
  }
  const requested = floor.expeditionCount ?? dungeonTune('DUNGEON_EXPEDITION_COUNT', 3);
  const count = Math.min(roster.length, floor.expeditionPx.length,
    Math.max(0, Math.floor(requested)));
  const base = Math.max(1, Number(typeof TUNE === 'object' ? (TUNE.ROAM_ENEMY_TROOPS ?? 100) : 100));
  const strengthMul = floor.expeditionStrengthMul
    ?? dungeonTune('DUNGEON_EXPEDITION_STRENGTH_MUL', 1.6);
  const troops = Math.max(1, Math.round(base * strengthMul));
  const types = ['inf', 'spear', 'arc'];
  for (let i = 0; i < count; i++) {
    const k = roster[i];
    const shortName = KINGDOMS[k].label.split(' ')[0];
    const name = typeof floor.expeditionNameFmt === 'function'
      ? floor.expeditionNameFmt(shortName, k, floor)
      : `${shortName} ${floor.label} 원정대`;
    const e = new Squad('enemy', types[i % types.length], dungeonFloorPoint(floor, floor.expeditionPx[i]),
      name, troops, k);
    e.garrison = `dungeon-${DUNGEON_RUNTIME.floorKey}`; // 지상 AI가 성으로 복귀시키지 않는 고정 보스 표식
    e.dungeonExpedition = true;
    e.el.classList.add('dungeon-expedition');
    enemies.push(e);
    DUNGEON_RUNTIME.expeditions.push(e);
  }
}

function dungeonStartCheck() {
  dungeonStopCheck();
  DUNGEON_RUNTIME.checkTimer = setInterval(dungeonCheckClear,
    Math.max(50, dungeonTune('DUNGEON_CHECK_MS', 250)));
}

function dungeonShowFloorMarkers(floor) {
  /* 지상 출구는 entryPx가 있는 층에서만 보인다. */
  for (const item of DUNGEON_RUNTIME.insideMarkers) {
    const px = (floor.entryPx || {})[item.key];
    item.marker.getElement().style.display = px ? '' : 'none';
    if (px) item.marker.setLngLat(dungeonFloorPoint(floor, px));
  }
  if (DUNGEON_RUNTIME.stairMarker) {
    const el = DUNGEON_RUNTIME.stairMarker.getElement();
    el.style.display = floor.stairsPx ? '' : 'none';
    if (floor.stairsPx) {
      DUNGEON_RUNTIME.stairMarker.setLngLat(dungeonFloorPoint(floor, floor.stairsPx));
      el.querySelector('span').textContent = floor.upward ? '⇧' : '⇩';
      const to = floor.downTo ? DUNGEON_FLOORS[floor.downTo] : null;
      el.querySelector('small').textContent = to ? to.label : '준비 중';
    }
  }
  if (DUNGEON_RUNTIME.upStairMarker) {
    const el = DUNGEON_RUNTIME.upStairMarker.getElement();
    el.style.display = floor.upStairsPx && floor.upTo ? '' : 'none';
    if (floor.upStairsPx) {
      DUNGEON_RUNTIME.upStairMarker.setLngLat(dungeonFloorPoint(floor, floor.upStairsPx));
    }
  }
  if (DUNGEON_RUNTIME.goldBoxMarker) {
    const el = DUNGEON_RUNTIME.goldBoxMarker.getElement();
    const taken = floor.goldBoxPx && dungeonGoldBoxTaken(DUNGEON_RUNTIME.floorKey);
    el.style.display = floor.goldBoxPx && !taken ? '' : 'none';
    if (floor.goldBoxPx && !taken) {
      DUNGEON_RUNTIME.goldBoxMarker.setLngLat(dungeonFloorPoint(floor, floor.goldBoxPx));
      el.classList.toggle('white', floor.goldBox === 'white');
      el.classList.remove('opened');
      el.querySelector('img').src = `img/goldbox/${floor.goldBox === 'white' ? 'white' : 'black'}.webp`;
      el.querySelector('small').textContent = '🔒 이 층의 적을 모두 물리치면 열립니다';
    }
  }
}

function dungeonCameraSnapshot() {
  if (!map) return null;
  const c = map.getCenter();
  return { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
}

function dungeonApplyWorldExit(gateKey) {
  const gate = DUNGEON_ENTRANCES[gateKey] || DUNGEON_ENTRANCES[DUNGEON_RUNTIME.enteredGateKey];
  const target = dungeonGateExitTarget(gateKey) || dungeonGateExitTarget(DUNGEON_RUNTIME.enteredGateKey);
  if (!gate || !target) {
    console.error('[dungeon] 지상 복귀 지점을 찾지 못했습니다', { gateKey, enteredGateKey: DUNGEON_RUNTIME.enteredGateKey });
    return false;
  }
  dungeonRemoveExpeditions();
  dungeonSetPlayerPos(target, gate.gu);
  dungeonRemoveFloorMobs();
  setDungeonLayerVisible(DUNGEON_RUNTIME.floorKey, false);
  document.body.classList.remove('in-dungeon');
  if (player && player.el) player.el.classList.remove('dungeon-player');
  DUNGEON_RUNTIME.floorKey = null;
  DUNGEON_RUNTIME.enteredGateKey = null;
  DUNGEON_RUNTIME.cleared = false;
  DUNGEON_RUNTIME.mobs = [];
  dungeonStopCheck();
  const cam = DUNGEON_RUNTIME.returnCamera;
  DUNGEON_RUNTIME.returnCamera = null;
  map.jumpTo({ center: target, zoom: cam ? cam.zoom : 15, bearing: cam ? cam.bearing : -10, pitch: cam ? cam.pitch : 45 });
  if (window.__wasd && typeof window.__wasd.refreshMode === 'function') window.__wasd.refreshMode(true);
  return true;
}

function finishDungeonFailureRevival(target) {
  if (!dungeonActive()) return false;
  const gateKey = target && target.gateKey ? target.gateKey : DUNGEON_RUNTIME.enteredGateKey;
  dungeonRemoveExpeditions();
  dungeonRemoveFloorMobs();
  setDungeonLayerVisible(DUNGEON_RUNTIME.floorKey, false);
  document.body.classList.remove('in-dungeon');
  if (player && player.el) player.el.classList.remove('dungeon-player');
  DUNGEON_RUNTIME.floorKey = null;
  DUNGEON_RUNTIME.enteredGateKey = null;
  DUNGEON_RUNTIME.cleared = false;
  DUNGEON_RUNTIME.mobs = [];
  DUNGEON_RUNTIME.returnCamera = null;
  dungeonStopCheck();
  if (map && target && target.pos) map.jumpTo({ center: target.pos, zoom: 15, bearing: -10, pitch: 45 });
  if (window.__wasd && typeof window.__wasd.refreshMode === 'function') window.__wasd.refreshMode(true);
  const gateName = (DUNGEON_ENTRANCES[gateKey] || {}).name || '입구';
  log(`🏳 던전 원정 실패 — ${gateName} 밖에서 재정비합니다`, 't-info');
  return true;
}

function dungeonWait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
async function dungeonBlackout(action) {
  if (DUNGEON_RUNTIME.transitioning) {
    console.warn('[dungeon] 전환 거부: 이미 다른 전환이 진행 중입니다', {
      floorKey: DUNGEON_RUNTIME.floorKey,
    });
    return false;
  }
  DUNGEON_RUNTIME.transitioning = true;
  const el = document.getElementById('dungeon-blackout');
  const ms = Math.max(0, dungeonTune('DUNGEON_FADE_MS', 500));
  try {
    if (!el) throw new Error('#dungeon-blackout 누락');
    document.documentElement.style.setProperty('--dungeon-fade-ms', `${ms}ms`);
    el.classList.remove('hidden');
    requestAnimationFrame(() => el.classList.add('active'));
    await dungeonWait(ms);
    return (await action()) !== false;
  } catch (error) {
    console.error('[dungeon] 전환 실패', error);
    if (typeof log === 'function') log('던전 전환에 실패했습니다. 다시 시도해 주세요.', 't-battle');
    return false;
  } finally {
    if (el) {
      el.classList.remove('active');
      await dungeonWait(ms);
      el.classList.add('hidden');
    }
    DUNGEON_RUNTIME.transitioning = false;
  }
}

async function enterDungeon(gateKey) {
  const entrance = DUNGEON_ENTRANCES[gateKey];
  if (dungeonActive() || !player || !entrance) return false;
  const floorKey = entrance.floorKey || 'B1';
  const floor = DUNGEON_FLOORS[floorKey];
  if (!floor || !(floor.entryPx || {})[gateKey]) return false;
  DUNGEON_RUNTIME.returnCamera = dungeonCameraSnapshot();
  document.getElementById('dungeon-confirm').classList.add('hidden');
  return dungeonBlackout(() => {
    DUNGEON_RUNTIME.floorKey = floorKey;
    DUNGEON_RUNTIME.enteredGateKey = gateKey;
    DUNGEON_RUNTIME.cleared = false;
    if (player.el) player.el.classList.add('dungeon-player');
    document.body.classList.add('in-dungeon');
    setDungeonLayerVisible(floorKey, true);
    dungeonShowFloorMarkers(floor);
    dungeonSetPlayerPos(dungeonFloorPoint(floor, floor.entryPx[gateKey]));
    if (typeof mobTarget !== 'undefined') mobTarget = null;
    dungeonSpawnMobs(floor);
    dungeonSpawnExpeditions(floor);
    const zoom = typeof floor.fixedZoom === 'function' ? floor.fixedZoom() : dungeonTune('DUNGEON_FIXED_ZOOM', 18);
    map.jumpTo({ center: player.pos, zoom, bearing: 0, pitch: 0 });
    if (window.__wasd && typeof window.__wasd.refreshMode === 'function') window.__wasd.refreshMode(true);
    dungeonStartCheck();
    log(`🕳 ${floor.label} 입장 — WASD로 중앙 광장까지 진입하세요`, 't-info');
  });
}

/* 층만 갈아타고 지상 복귀 정보는 유지한다. */
async function changeDungeonFloor(toKey) {
  if (!dungeonActive() || !player) {
    console.warn('[dungeon] 층 전환 거부: 던전 비활성 또는 플레이어 없음', {
      active: dungeonActive(), player: !!player, toKey,
    });
    return false;
  }
  const to = DUNGEON_FLOORS[toKey];
  const from = dungeonFloor();
  if (!to || !from || toKey === DUNGEON_RUNTIME.floorKey) {
    console.warn('[dungeon] 층 전환 거부: 목적층·현재층 오류 또는 같은 층 요청', {
      fromKey: DUNGEON_RUNTIME.floorKey, toKey, hasFrom: !!from, hasTo: !!to,
    });
    return false;
  }
  const descending = to.no > from.no;
  return dungeonBlackout(() => {
    dungeonRemoveExpeditions();
    dungeonRemoveFloorMobs();
    setDungeonLayerVisible(DUNGEON_RUNTIME.floorKey, false);
    DUNGEON_RUNTIME.floorKey = toKey;
    DUNGEON_RUNTIME.cleared = false;
    setDungeonLayerVisible(toKey, true);
    dungeonShowFloorMarkers(to);
    const px = descending ? (to.arrivalPx || to.upStairsPx || to.stairsPx) : to.stairsPx;
    dungeonSetPlayerPos(dungeonFloorPoint(to, px));
    if (typeof mobTarget !== 'undefined') mobTarget = null;
    dungeonSpawnMobs(to);
    dungeonSpawnExpeditions(to);
    const zoom = typeof to.fixedZoom === 'function' ? to.fixedZoom() : dungeonTune('DUNGEON_FIXED_ZOOM', 18);
    map.jumpTo({ center: player.pos, zoom, bearing: 0, pitch: 0 });
    if (window.__wasd && typeof window.__wasd.refreshMode === 'function') window.__wasd.refreshMode(true);
    dungeonStartCheck();
    log(descending
      ? `🕳 ${to.label} 진입 — 이곳의 적은 더 강합니다`
      : `🕳 ${to.label} 복귀`, 't-info');
  });
}

async function exitDungeon(reason = 'walk', gateKey = null) {
  if (!dungeonActive() || reason === 'fail') return false;
  return dungeonBlackout(() => dungeonApplyWorldExit(gateKey || DUNGEON_RUNTIME.enteredGateKey));
}

function requestDungeonEntry(gateKey) {
  /* 2026-08-21 — 지상 공성이 남은 채 판이 갈리지 않도록 진군·교전·점령 중 입장을 막는다. */
  if (typeof siegeTravelActive === 'function' && siegeTravelActive()) {
    log('🏯 공성 중에는 던전에 들어갈 수 없습니다 — 성을 먼저 함락하세요', 't-info');
    return;
  }
  const entrance = DUNGEON_ENTRANCES[gateKey];
  if (!player || !entrance || dungeonActive()) return;
  if (['dead', 'retreat', 'ferry'].includes(player.state)) return;
  if (entrance.kingdom && playerKingdom !== entrance.kingdom) {
    log(`🔒 ${entrance.name}은 ${KINGDOMS[entrance.kingdom].label.split(' ')[0]}군 원정대의 문입니다`, 't-info');
    return;
  }
  const radius = Math.max(0, dungeonTune('DUNGEON_GATE_RADIUS_M', 180));
  if (haversine(player.pos, entrance.pos) > radius) {
    const icon = entrance.icon || '🕳';
    if (typeof commandMove === 'function') commandMove(entrance.pos.slice(), icon);
    log(`${icon} ${entrance.name}으로 이동 — ${radius}m 이내에서 다시 클릭하세요`, 't-info');
    return;
  }
  const floor = DUNGEON_FLOORS[entrance.floorKey || 'B1'];
  if (!floor) return;
  showDungeonConfirm({
    title: entrance.name,
    body: `${floor.label}으로 들어가시겠습니까?`,
    note: '입장하면 WASD 조작과 고정 줌으로 전환됩니다.',
    okLabel: `${floor.label} 입장`,
    action: { kind: 'enter', gateKey },
  });
}

function showDungeonConfirm({ title, body, note, okLabel, action }) {
  DUNGEON_RUNTIME.pendingAction = action;
  DUNGEON_RUNTIME.pendingGateKey = action.kind === 'enter' ? action.gateKey : null;
  document.getElementById('dungeon-confirm-name').textContent = title;
  document.getElementById('dungeon-confirm-body').textContent = body;
  document.getElementById('dungeon-confirm-note').textContent = note;
  document.getElementById('dungeon-enter').textContent = okLabel;
  const panel = document.getElementById('dungeon-confirm');
  const wasHidden = panel.classList.contains('hidden');
  panel.classList.remove('hidden');
  if (wasHidden && typeof playEtcSound === 'function') playEtcSound('uiOpen');
}

function requestDungeonExit(gateKey) {
  const floor = dungeonFloor();
  if (!floor || !player || !floor.entryPx[gateKey]) return;
  const doorPos = dungeonFloorPoint(floor, floor.entryPx[gateKey]);
  const radius = Math.max(0, dungeonTune('DUNGEON_GATE_RADIUS_M', 180));
  if (haversine(player.pos, doorPos) > radius) {
    log(`🚪 출구에 ${Math.round(haversine(player.pos, doorPos))}m 더 가까이 가야 합니다`, 't-info');
    return;
  }
  exitDungeon('walk', gateKey);
}

function initDungeon() {
  if (DUNGEON_RUNTIME.initialized || !map) return;
  DUNGEON_RUNTIME.initialized = true;
  // 2026-08-19 — 지상 레이어 초기화가 앞에서 중단돼도 던전 지도는 독립적으로 준비한다.
  if (typeof map.getLayer === 'function') {
    for (const key of Object.keys(DUNGEON_FLOORS)) ensureDungeonRasterLayer(key);
  }
  for (const [key, gate] of Object.entries(DUNGEON_ENTRANCES)) {
    const el = document.createElement('div');
    el.className = `dungeon-gate dungeon-surface-gate f-${gate.kingdom || 'neutral'}`
      + (gate.landmark ? ' landmark-gate' : '');
    el.innerHTML = `<div class="dungeon-gate-art"><img src="${gate.art || 'img/dungeon/entry.png'}" alt=""></div><span>${gate.name}</span>`;
    el.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); requestDungeonEntry(key); });
    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(gate.pos).addTo(map);
    marker.__gateKey = key;
    DUNGEON_RUNTIME.surfaceMarkers.push(marker);
    addTip(el, () => {
      const owner = gate.kingdom && KINGDOMS[gate.kingdom]
        ? `${KINGDOMS[gate.kingdom].label.split(' ')[0]}군 ` : '';
      return `${gate.icon || '🕳'} ${gate.name}${gate.place ? ` (${gate.place})` : ''}\n${owner}던전 입구 · ${dungeonTune('DUNGEON_GATE_RADIUS_M', 180)}m 이내에서 이용`;
    });
  }
  for (const key of Object.keys(DUNGEON_ENTRANCES)) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'dungeon-inside-exit';
    el.innerHTML = '<span>문</span><small>지상으로</small>';
    el.addEventListener('click', ev => { ev.stopPropagation(); requestDungeonExit(key); });
    const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([0, 0]).addTo(map);
    DUNGEON_RUNTIME.insideMarkers.push({ key, marker });
  }
  const stair = document.createElement('button');
  stair.type = 'button'; stair.className = 'dungeon-stairs';
  stair.innerHTML = '<span>⇩</span><small>계단</small>';
  stair.addEventListener('click', ev => {
    ev.stopPropagation();
    const floor = dungeonFloor();
    if (!floor) return;
    if (!floor.downTo) {
      log(`🔒 ${floor.stairsLocked || '아래층은 아직 열려 있지 않습니다'}`, 't-info');
      return;
    }
    const to = DUNGEON_FLOORS[floor.downTo];
    if (!to) return;
    showDungeonConfirm({
      title: `${floor.label} 계단`, body: `${to.label}으로 내려가시겠습니까?`,
      note: '아래층의 적은 더 강합니다.', okLabel: `${to.label} 진입`,
      action: { kind: 'descend', toFloor: floor.downTo },
    });
  });
  DUNGEON_RUNTIME.stairMarker = new maplibregl.Marker({ element: stair, anchor: 'bottom' }).setLngLat([0, 0]).addTo(map);

  const up = document.createElement('button');
  up.type = 'button'; up.className = 'dungeon-stairs dungeon-stairs-up';
  up.innerHTML = '<span>⇧</span><small>위층</small>';
  up.addEventListener('click', ev => {
    ev.stopPropagation();
    const floor = dungeonFloor();
    if (!floor || !floor.upTo) {
      console.warn('[dungeon] up 거부: 현재 층 또는 위층 연결 정보가 없습니다', {
        floorKey: DUNGEON_RUNTIME.floorKey, hasFloor: !!floor, upTo: floor && floor.upTo,
      });
      return;
    }
    changeDungeonFloor(floor.upTo);
  });
  DUNGEON_RUNTIME.upStairMarker = new maplibregl.Marker({ element: up, anchor: 'bottom' })
    .setLngLat([0, 0]).addTo(map);

  const box = document.createElement('div');
  box.className = 'dungeon-goldbox';
  box.innerHTML = '<img alt=""><small></small>';
  DUNGEON_RUNTIME.goldBoxMarker = new maplibregl.Marker({ element: box, anchor: 'bottom' })
    .setLngLat([0, 0]).addTo(map);

  const close = () => {
    DUNGEON_RUNTIME.pendingGateKey = null;
    DUNGEON_RUNTIME.pendingAction = null;
    document.getElementById('dungeon-confirm').classList.add('hidden');
  };
  document.getElementById('dungeon-confirm-close').addEventListener('click', close);
  document.getElementById('dungeon-cancel').addEventListener('click', close);
  document.getElementById('dungeon-enter').addEventListener('click', () => {
    const act = DUNGEON_RUNTIME.pendingAction;
    DUNGEON_RUNTIME.pendingAction = null;
    DUNGEON_RUNTIME.pendingGateKey = null;
    document.getElementById('dungeon-confirm').classList.add('hidden');
    if (!act) return;
    if (act.kind === 'enter') {
      if (typeof playEtcSound === 'function') playEtcSound('dungeonEnter');
      enterDungeon(act.gateKey);
      if (typeof advisorDungeonTip === 'function') advisorDungeonTip();
    }
    else if (act.kind === 'descend') changeDungeonFloor(act.toFloor);
  });
}
