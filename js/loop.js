/* ===================================================================
 * 서울 점령전 — loop.js (6/10): 게임 루프(tick)·시작(startGame)·종료(gameOver)
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* ==================== 게임 루프 ==================== */
let loopTimer = null;
let gamePaused = false;
let gamePausedAt = 0;
function gameplayInputBlocked() {
  return !!gamePaused
    || (typeof tutorialSiegeMessageActive === 'function' && tutorialSiegeMessageActive());
}
function syncPauseUI() {
  document.documentElement.classList.toggle('game-paused', gamePaused);
  const btn = document.getElementById('pause-btn');
  if (!btn) return;
  btn.classList.toggle('active', gamePaused);
  btn.setAttribute('aria-pressed', gamePaused ? 'true' : 'false');
  btn.textContent = gamePaused ? '계속하기' : '잠시 멈춤';
}
/* 실시간 만료값은 정지한 실제 시간만큼 뒤로 민다. 게임초 기반 상태는 tick 자체가
 * 멈추므로 따로 손댈 필요가 없다. */
function shiftPausedRealtimeDeadlines(ms) {
  if (!(ms > 0)) return;
  const activeAtPause = until => until > gamePausedAt;
  if (typeof ginsengUntil !== 'undefined' && activeAtPause(ginsengUntil)) ginsengUntil += ms;
  if (typeof jerkyUntil !== 'undefined' && activeAtPause(jerkyUntil)) jerkyUntil += ms;
  if (typeof POTION_ON === 'object' && POTION_ON) {
    for (const b of Object.values(POTION_ON)) if (b && activeAtPause(b.until)) b.until += ms;
  }
  if (typeof playerSkill4Until !== 'undefined' && activeAtPause(playerSkill4Until)) playerSkill4Until += ms;
  if (typeof specialWindowUntil !== 'undefined' && activeAtPause(specialWindowUntil)) specialWindowUntil += ms;
  if (typeof specialNextAt !== 'undefined' && activeAtPause(specialNextAt)) specialNextAt += ms;
  if (typeof cityAttackCd === 'object' && cityAttackCd) {
    for (const city of Object.keys(cityAttackCd)) if (activeAtPause(cityAttackCd[city])) cityAttackCd[city] += ms;
  }
  if (typeof ferries !== 'undefined' && Array.isArray(ferries)) {
    for (const f of ferries) if (f && activeAtPause(f.dwellUntil)) f.dwellUntil += ms;
  }
  if (typeof FOG === 'object' && FOG && FOG.t0 > 0) FOG.t0 += ms;
}
function setGamePaused(paused) {
  const next = !!paused;
  if (next && !running) return false;
  if (next === gamePaused) return gamePaused;
  if (next) {
    gamePaused = true;
    gamePausedAt = Date.now();
    if (player) { player.vel = null; if (player.el) player.el.classList.remove('walking'); }
  } else {
    shiftPausedRealtimeDeadlines(Math.max(0, Date.now() - gamePausedAt));
    gamePaused = false;
    gamePausedAt = 0;
    lastTs = null; // 정지 시간을 다음 틱의 dt로 한꺼번에 먹지 않는다
  }
  syncPauseUI();
  log(gamePaused ? '⏸ 게임을 일시정지했습니다' : '▶ 게임을 계속합니다', 't-info');
  return gamePaused;
}
function resetGamePause() {
  gamePaused = false;
  gamePausedAt = 0;
  lastTs = null;
  syncPauseUI();
}
/* 2026-08-22 — 궁병은 사거리 밖 말뚝딜이 최적이어서, 지리 좌표로 제자리 시간을 센다.
 * 화면 픽셀은 줌·회전에 따라 바뀌므로 상태로 저장하지 않는다. */
function resetArcherStationaryState(unit = player) {
  if (!unit) return;
  unit.arcAnchor = unit.type === 'arc' && Array.isArray(unit.pos) ? unit.pos.slice() : null;
  unit.arcStillSec = 0;
  unit.arcStillMul = 1;
}
function tickArcherStationary(gdt) {
  if (!player) return;
  if (player.type !== 'arc' || !Array.isArray(player.pos)) {
    resetArcherStationaryState(player);
    return;
  }
  const resetM = typeof TUNE === 'object' ? (TUNE.ARC_STATIONARY_RESET_M ?? 25) : 25;
  const graceSec = typeof TUNE === 'object' ? (TUNE.ARC_STATIONARY_SEC ?? 3) : 3;
  const penaltyMul = typeof TUNE === 'object' ? (TUNE.ARC_STATIONARY_ATK_MUL ?? 0.55) : 0.55;
  if (!Array.isArray(player.arcAnchor)) {
    resetArcherStationaryState(player);
    return;
  }
  if (haversine(player.arcAnchor, player.pos) >= resetM) {
    resetArcherStationaryState(player);
    return;
  }
  player.arcStillSec = Math.max(0, (player.arcStillSec || 0) + Math.max(0, gdt || 0));
  player.arcStillMul = player.arcStillSec >= graceSec ? penaltyMul : 1;
}
function tick() {
  if (!running || gamePaused) return;
  const t0 = performance.now();
  const now = t0;
  if (lastTs === null) lastTs = now;
  const dt = Math.min((now - lastTs) / 1000, 0.25);
  lastTs = now;
  const gdt = dt * timescale;
  const tutorial = typeof tutorialModeActive === 'function' && tutorialModeActive();
  const tutorialSiegePaused = tutorial
    && typeof tutorialSiegeMessageActive === 'function' && tutorialSiegeMessageActive();
  if (!tutorialSiegePaused) {
    gameTime += gdt;
    if (player) {
      player.tick(gdt);
      tickArcherStationary(gdt);
      if (!tutorial) {
        player.tickHeal(gdt);
        player.tickDepot(gdt);
        player.tickTrain(gdt);
        player.tickClinic(gdt);
      }
      if (player.retreatGrace > 0) player.retreatGrace -= gdt;
    }
    for (const e of enemies) e.tick(gdt);
    // 죽은 부대 정리 — 마커 제거는 die/vanish의 setTimeout 클로저가 담당하므로 배열에서만 제거
    // (방치 시 리스폰 누적으로 배열이 무한 증가 → 장기 세션 틱 비용·메모리 누수)
    if (enemies.some(e => e.state === 'dead')) enemies = enemies.filter(e => e.state !== 'dead');
    if (typeof syncGameBgmPool === 'function') syncGameBgmPool();
    tickTargeting(dt);
    tryStartBattles();
    tickBattles(gdt);
    tickFrontlines();
  }
  if (tutorial) {
    if (!tutorialSiegePaused) tickTutorial(gdt, dt);
    // tickBattles 뒤에 튜토리얼 전선 압축이 좌표를 다시 움직이므로 같은 틱에 슬롯 투영을 재동기화한다.
    if (!tutorialSiegePaused && typeof refreshBattleCrowdOffsets === 'function') refreshBattleCrowdOffsets();
    if (!tutorialSiegePaused) {
      tickTimedItems();
      tickHealOver(gdt);
      tickMp(gdt);
    }
    sortMarkerDepth();
    updateHUD();
    perfAcc.tickMs += performance.now() - t0;
    perfAcc.frames++;
    return;
  }
  const dungeon = typeof dungeonActive === 'function' && dungeonActive();
  if (!dungeon) {
    tickAI(dt);
    tickCapture(gdt, dt);
    tickItems(gdt, dt);
    if (typeof tickFarming === 'function') tickFarming(gdt);
    tickGarrison();
    tickPatrol(gdt); // 수비대 순찰 — 직선 이동(라우팅 0회). tryStartBattles가 교전을 붙인다
    tickHero(gdt, dt); // 영웅 국경 순찰 + 지원 — 직선 이동. dt(실시간)는 재탐색·영토검사 주기용
    if (typeof tickSages === 'function') tickSages(gdt); // 도사 배회·축복·도망 (js/npcs.js — 없는 판은 no-op)
    if (typeof tickAdvisor === 'function') tickAdvisor(gdt); // 손절부인 안내 배너 (js/advisor.js — 없는 판은 no-op)
    if (typeof tickToheo === 'function') tickToheo(gdt); // 토허족 침입 (js/toheo.js — 없는 판은 no-op)
    if (typeof tickSites === 'function') tickSites(gdt, dt); // 상단·나룻배·지원·연구는 sites가 내부 순서를 책임진다
  }
  // 2026-08-19 — 지하 원정대는 광장 경비병이라 AI는 멈추되, 개별 이동·근접 교전은 계속 돈다.
  if (dungeon && typeof tickDungeonMobsOnly === 'function') tickDungeonMobsOnly(gdt, dt);
  else tickMobs(gdt, dt); // dt(실시간)는 추격 재경로 쿨다운용
  if (!dungeon) {
    if (typeof tickContinuousRaid === 'function') tickContinuousRaid();
    if (typeof tickQuestTour === 'function') tickQuestTour();
  }
  tickTimedItems(); // 인삼(이동속도)·육포(공격속도) 만료 처리
  tickHealOver(gdt); // 순차회복(탕약류) — 전투 중에도 돈다(자연 회복과 달리)
  if (typeof tickFog === 'function') tickFog(dt); // 🌫 안개 — 표시 전용(js/fog.js). 실시간 dt 로 스로틀
  tickMp(gdt);      // 공력 회복 (스킬 자원 — 게임시간 기준이라 배속을 따라간다)
  sortMarkerDepth(); // 마커 앞뒤 z — 유닛이 다 움직인 뒤에 한 번(util.js)
  updateHUD();
  perfAcc.tickMs += performance.now() - t0;
  perfAcc.frames++;
}
/* 건물 연구 단계 저장/복원 — 표(BUILDING_RESEARCH)에 트랙을 추가해도 이 둘은 그대로 돈다.
 * ⚠ 표에서 없어진 옛 트랙은 조용히 버린다(구 저장본 호환). 학당 academySnapshot 과 같은 규칙. */
function bResearchSnapshot() {
  const o = {};
  if (!player || typeof BUILDING_RESEARCH === 'undefined') return o;
  for (const b of Object.keys(BUILDING_RESEARCH))
    for (const t of Object.keys(BUILDING_RESEARCH[b].tracks)) {
      const k = BUILDING_RESEARCH[b].tracks[t].key;
      if (player[k]) o[k] = player[k];
    }
  return o;
}
function bResearchRestore(saved) {
  if (!player || typeof BUILDING_RESEARCH === 'undefined') return;
  for (const b of Object.keys(BUILDING_RESEARCH))
    for (const t of Object.keys(BUILDING_RESEARCH[b].tracks)) {
      const tr = BUILDING_RESEARCH[b].tracks[t];
      player[tr.key] = Math.min(+((saved || {})[tr.key]) || 0, bMax(b, t)); // 상한 넘게 저장된 값도 깎는다
    }
}
function startLoop() {
  // rAF는 탭이 백그라운드일 때 멈추므로 setInterval 사용
  if (loopTimer) clearInterval(loopTimer);
  loopTimer = setInterval(tick, 50);
}

/* ==================== 시작/종료 ==================== */
let gameEpoch = 0; // 재시작 세대 — 이전 게임이 예약한 setTimeout 스폰 무효화용
let pendingRevival = null; // 퇴각·전멸 뒤에도 현재 판을 보존한 채 같은 부대를 되살린다
async function startGame(addrName, pos, keepStats, join, options = null) {
  gameEpoch++;
  resetGamePause();
  if (typeof resetDungeonRuntimeState === 'function') resetDungeonRuntimeState();
  if (typeof clearCastleShop === 'function') clearCastleShop();
  pendingRevival = null;
  const gameoverOverlay = document.getElementById('gameover-overlay');
  if (gameoverOverlay) gameoverOverlay.classList.add('hidden');
  const tutorial = !!(options && options.tutorial);
  // 툴이 등록한 물약을 소모품 표에 합류시킨다(한 번이면 된다 — 이미 있으면 건너뛴다)
  if (typeof registerPotions === 'function') registerPotions();
  // 새 사용자는 선택한 진영의 주요거점 주변 무작위 위치에서 집결한다.
  if (!tutorial && join && join.kingdom) {
    const cap = KINGDOMS[join.kingdom] && KINGDOMS[join.kingdom].capital;
    const fallback = cap && (CAPITAL_POS[cap] || GU_OFFICE[cap]);
    const spawnMinM = join.kingdom === 'wu'
      ? (typeof TUNE === 'object' ? (TUNE.START_WU_SPAWN_MIN_M ?? 520) : 520) : 120;
    const spawnMaxM = join.kingdom === 'wu'
      ? (typeof TUNE === 'object' ? (TUNE.START_WU_SPAWN_MAX_M ?? 700) : 700) : 260;
    const picked = typeof majorHubSpawnPoint === 'function'
      ? majorHubSpawnPoint(join.kingdom, spawnMinM, spawnMaxM) : null;
    if (picked || fallback) pos = (picked || fallback).slice();
  }
  document.getElementById('start-overlay').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  const actionDock = document.getElementById('action-dock');
  if (actionDock) actionDock.classList.remove('hidden');
  document.getElementById('view-btns').classList.remove('hidden');
  // 로그는 통합 패널 [기록] 탭 안이라 따로 켤 것이 없다 (2026-08-06 통합)
  // 빠른칸 기본 배치(인삼·육포·T 공력 물약) — 불러오기면 그 뒤 quickRestore 가 덮어쓴다
  if (!keepStats && typeof quickDefaults === 'function') quickDefaults();
  document.getElementById('hud-addr').textContent = addrName;

  map.flyTo({ center: pos, zoom: 15, pitch: 50, duration: 2000 });

  const keep = keepStats ? {
    // maxT는 버프 전 기준(baseMax), 현재 병력은 병종·영구 모병을 포함한 보존 상한으로 이관
    type: player.type, troops: Math.min(player.troops, player.permanentMaxTroops), maxT: player.baseMax, rank: player.rank,
    rankIdx: player.rankIdx, elite: player.elite, mounted: player.mounted, injured: player.injured, permaLost: player.permaLost,
    gold: player.gold, weaponTier: player.weaponTier, weaponTierEquipped: player.weaponTierEquipped !== false,
    // 건물 연구는 **플레이어에게 붙은 것**이라 판이 바뀌어도 따라간다(학당과 같은 규칙)
    research: bResearchSnapshot(), researchPending: (typeof buildingSnapshot === 'function' ? buildingSnapshot() : {}),
    // 소모품도 소지금과 같은 규칙으로 이관 (예전엔 인삼 30개가 주소 변경으로 10개가 되는 모순)
    ginseng: player.ginseng, jerky: player.jerky,
    // 학당 영구 연구(병법=이속·진법=공속)도 이관 — '영구'이므로 (학당 없는 판은 늘 0)
    tacticsBonus: player.tacticsBonus || 0, formationBonus: player.formationBonus || 0,
    // 고급모병서로 올린 병력 상한과 '불'도 영구·소지품이라 같이 이관한다
    recruitStack: player.recruitStack || 0, recruitPct: player.recruitPct || 0, buck: player.buck || 0,
    // 장착품도 소지품이다. 새 Squad 생성자가 null로 시작하므로 명시적으로 이관한다.
    weaponItem: player.weaponItem, shieldItem: player.shieldItem,
    helmItem: player.helmItem, armorItem: player.armorItem,
    trinketItem1: player.trinketItem1, trinketItem2: player.trinketItem2,
  } : null;
  if (player) {
    endBattlesOf(player); // 주소 변경 중이던 옛 부대가 뒤에서 계속 싸우다 gameOver를 띄우는 유령 전투 방지
    player.marker.remove(); player.shadowMarker.remove();
  }
  if (destMarker) { destMarker.remove(); destMarker = null; } // 이전 이동 깃발 잔재 제거
  clearTargetRing();
  if (!keepStats) { // 새 게임만 효과 초기화 — 주소 변경(이관)은 남은 효과가 그대로 이어진다
    ginsengUntil = 0; jerkyUntil = 0;
    POTION_ON = {}; potionBag = {};   // 툴 물약도 새 판이면 초기화(옛 판 효과가 새 판에 새면 안 된다)
    bag = {};                          // 가방도 비운다 — 새 판에 옛 전리품이 남아 있으면 안 된다
    if (typeof resetFarmingRuntime === 'function') resetFarmingRuntime(true);
    HEAL_OVER = { until: 0, rate: 0, carry: 0 };
    playerMp = TUNE.MP_START; // 공력은 새 게임에만 초기화 — 주소 변경은 그대로 이어진다
    if (typeof resetPlayerSkills === 'function') resetPlayerSkills();
    if (typeof resetKillStreak === 'function') resetKillStreak();
    if (typeof resetContinuousRaid === 'function') resetContinuousRaid();
    if (typeof resetHitFx === 'function') resetHitFx();
    if (typeof resetQuestTour === 'function') resetQuestTour();
    if (typeof resetAdvisorRuntimeState === 'function') resetAdvisorRuntimeState();
    if (typeof resetSiegeAlert === 'function') resetSiegeAlert();
    if (typeof resetToheoRuntimeState === 'function') resetToheoRuntimeState();
  }
  const startTroops = RANKS[0].troops; // 정규대 100명으로 시작
  // ⚠ .npc 갈래(영웅)는 플레이어가 될 수 없다 — 거르지 않으면 대장군으로 시작하는 판이 나온다
  const chosenType = !keep && typeof tutorialNewGameType === 'function' ? tutorialNewGameType(options) : null;
  const myType = keep ? keep.type : (chosenType || (TEST_ARCHER_ONLY ? 'arc' : rand(Object.keys(TYPES).filter(x => !TYPES[x].npc))));
  // 이름도 '백인대'를 뺀 짧은 형태로 — 적 부대(`제12 반포보병`)와 같은 규칙이다
  player = new Squad('player', myType, pos, `아군 ${TYPES[myType].name}`, keep ? keep.maxT : startTroops);
  resetArcherStationaryState(player);
  player.rankIdx = keep ? keep.rankIdx : 0;
  player.rank = keep ? keep.rank : RANKS[0].name;
  player.elite = keep ? keep.elite : false;
  player.mounted = keep ? keep.mounted : false;
  // ⚠ 옛 코드는 baseMax = maxTroops 였다. 병종 배수가 생긴 뒤로는 그러면 배수가 baseMax 에
  //   섞여 부활할 때마다 다시 곱해진다(창병 120 → 144 → 173…). 생성자가 이미 keep.maxT 로
  //   baseMax 를 세웠으므로 여기선 다시 계산만 한다.
  player.recalcMax();  // baseMax 는 생성자가 세운 '배수 얹기 전' 값 그대로 둔다
  player.injured = keep ? keep.injured : 0;
  player.permaLost = keep ? keep.permaLost : 0;
  bResearchRestore(keep ? keep.research : null);
  if (typeof buildingRestore === 'function') buildingRestore(keep ? keep.researchPending : null);
  player.recalcMax(); // 병참 신속보급 단계가 복원됐으면 최대 병력도 다시 계산한다
  player.gold = keep ? keep.gold : START_GOLD;
  /* 고급모병서로 올린 영구 상한은 주소 변경(이관)에도 따라간다 — 먹은 것은 사라지지 않는다.
   * ⚠ recalcMax 는 위에서 이미 돌았으므로 여기서 한 번 더 부른다(안 부르면 다음 상한 변화 때까지 안 먹는다). */
  player.recruitStack = keep ? (keep.recruitStack || 0) : 0;
  player.recruitPct = keep ? (keep.recruitPct || 0) : 0;
  player.recruitMul = 1 + player.recruitPct / 100;
  player.buck = keep ? (keep.buck || 0) : (TUNE.START_BUCK || 0);   // '불' — 그릇만 있고 아직 벌 곳이 없다
  player.recalcMax();
  // 영구 상한(병종 체력·고급모병서)을 모두 복원한 뒤 병력을 넣어야 중간 상한에서 잘리지 않는다.
  player.troops = Math.min(keep ? keep.troops : startTroops, player.maxTroops);
  player.weaponTier = keep ? keep.weaponTier : 0;
  player.weaponTierEquipped = keep ? keep.weaponTierEquipped !== false : true;
  player.equipItem(null);
  if (keep && keep.weaponItem) player.equipItem(keep.weaponItem, 'weapon');
  if (keep && keep.shieldItem) player.equipItem(keep.shieldItem, 'shield');
  if (keep && keep.helmItem) player.equipItem(keep.helmItem, 'helm');
  if (keep && keep.armorItem) player.equipItem(keep.armorItem, 'armor');
  if (keep && keep.trinketItem1) player.equipItem(keep.trinketItem1, 'trinket1');
  if (keep && keep.trinketItem2) player.equipItem(keep.trinketItem2, 'trinket2');
  if (keep) { player.ginseng = keep.ginseng; player.jerky = keep.jerky; }
  if (keep) { player.tacticsBonus = keep.tacticsBonus || 0; player.formationBonus = keep.formationBonus || 0; }
  if (!keepStats && typeof addPotion === 'function') {
    /* 2026-08-23 — 시작 지급은 빠른칸 기본 배치와 짝이다. 한쪽만 고치면 칸은 있는데
     * 0개이거나 가방에는 있는데 칸이 비어 있으므로 같은 표에서 함께 지급한다. */
    const startGrant = [
      ['mp_potion_s', 'START_MP_POTION', 10],
      ['herbal_decoction', 'START_HEAL_POTION', 10],
    ];
    for (const [id, key, dflt] of startGrant) {
      const n = Math.max(0, Math.floor(Number(typeof TUNE === 'object' ? (TUNE[key] ?? dflt) : dflt)));
      if (n > 0) addPotion(id, n);
    }
  }
  if (player.elite || player.mounted) player.renderChar();
  player.renderGauge();
  updateHUD();
  updatePromoteBtn();

  // 주둔지가 속한 국가 결정: 지원군/원군은 강제 소속, 서울은 구 기준,
  // 중립지대면 가장 가까운 수도의 국가
  if (tutorial && options.kingdom) {
    playerKingdom = options.kingdom;
  } else if (join && join.kingdom) {
    playerKingdom = join.kingdom;
  } else {
    playerKingdom = factionAt(pos);
    if (playerKingdom === 'neutral') {
      playerKingdom = Object.entries(CAPITAL_POS)
        .map(([gu, p]) => ({ k: guFaction(gu), d: haversine(pos, p) }))
        .sort((a, b) => a.d - b.d)[0].k;
    }
  }
  const pk = KINGDOMS[playerKingdom];
  player.setKingdom(playerKingdom);  // kingdom 대입 + f-{나라} 진영 아트 클래스 + 이름표 색을 함께 갱신
  if (typeof preheatCombatSheets === 'function') preheatCombatSheets(playerKingdom, myType);

  if (!keepStats) {
    wins = 0;
    document.getElementById('hud-wins').textContent = '0';
    for (const e of enemies) { e.marker.remove(); e.shadowMarker.remove(); }
    enemies = [];
    battles = [];
    frontlines = [];
    clearItems();
    clearMobs(); // 몹은 tickMobs가 새 주둔지 주변에 자동 보충한다
    Object.keys(garrisonRespawn).forEach(k => delete garrisonRespawn[k]);
    // ⚠ 영웅 장부도 함께 비운다 — enemies 는 위에서 비웠는데 heroes[k] 만 남으면
    //   spawnAllHeroes 가 '아직 살아 있다'고 보고 건너뛰어 그 진영만 영웅이 영영 안 선다.
    //   (수비대가 garrisonRespawn 을 비우는 것과 같은 이유·같은 자리)
    Object.keys(heroes).forEach(k => delete heroes[k]);
    if (typeof clearCapitalHeroes === 'function') clearCapitalHeroes();
    Object.keys(heroRespawn).forEach(k => delete heroRespawn[k]);
    Object.keys(heroRoute).forEach(k => delete heroRoute[k]);
    if (tutorial && typeof tutorialPopulateBattle === 'function') {
      tutorialPopulateBattle(options);
    } else {
      resetGuOwnership(); // 새 게임 → 영토 초기화
      log(`🚩 ${addrName}에 주둔! 당신은 ${RANKS[0].name}, 병사 ${player.troops}명을 이끕니다.`, 't-win');
      if (join) {
        log(`🤝 ${join.label}으로 참전! 소속: ${pk.label} — 소속 변경 불가${join.role === '객장' ? ' (서버 종료까지 고정)' : ''}`, 't-win');
        log(`🏯 ${guShort(pk.capital)} 본성에서 집결 완료! 전선으로 진군하세요`, 't-info');
      } else {
        log(`🏯 소속: ${pk.label} (본성 ${guShort(pk.capital)}성) — 적은 우리 영토에 들어올 수 없습니다`, 't-win');
      }
      if (pk.slogan) log(`📣 "${pk.slogan}"`, 't-info');
      log(`🛡 병종 선택: ${TYPES[player.type].name} ${TYPES[player.type].icon}`, 't-info');
      if (typeof tutorialApplyMainCarry === 'function') tutorialApplyMainCarry();
      spawnInitialEnemies();
      spawnAllGarrisons(); // 구청 수비대 배치
      spawnAllHeroes();    // 진영별 2명 — 주요거점 퀘스트 영웅 + 지역 순찰 영웅
      if (typeof spawnAllSages === 'function') spawnAllSages(); // 진영별 도사 2명 — 주요거점 주변
      if (typeof startQuestTour === 'function') startQuestTour();
    }
  } else {
    log(`📍 주둔지 이동: ${addrName} (변경 기회 소진)`, 't-info');
    // 주소 변경으로 소속국이 바뀐 경우 정리:
    // 1) 같은 나라가 된 기존 '적' 야전 부대만 전열에서 제거 (아군끼리 교전 방지).
    //    ⚠ 수비대는 남긴다 — 2026-07-30부터 아군 동에도 수비대가 서므로, 여기서 지우면
    //      소속을 바꾼 순간 내 성이 통째로 무방비가 된다.
    //    ⚠ 영웅도 남긴다 — 아군이 된 영웅은 '전열에서 물러날' 부대가 아니라 그대로 내 편
    //      영웅이 된다(수비대와 같은 이유). 지우면 그 진영만 영웅이 영영 없어진다.
    const turned = enemies.filter(e => e.kingdom === playerKingdom && !e.garrison && !e.hero && e.state !== 'dead');
    for (const e of turned) {
      endBattlesOf(e);
      e.state = 'dead';
      e.marker.remove(); e.shadowMarker.remove();
    }
    if (turned.length) {
      enemies = enemies.filter(e => !(e.kingdom === playerKingdom && !e.garrison && !e.hero));
      log(`🤝 소속 변경 — 아군이 된 ${turned.length}개 부대가 전열에서 물러납니다`, 't-info');
    }
    // 1.4) 도사도 아군/적국 판정이 뒤집힌다 — 표식·걸린 축복 재정렬 (js/npcs.js)
    if (typeof refreshSages === 'function') refreshSages();
    // 1.5) 수비대의 아군 표식(ally-unit) 재정렬 — 소속이 바뀌었으니 공격 커서 대상도 바뀐다
    for (const e of enemies) {
      if (e.state === 'dead') continue;
      e.el.classList.toggle('ally-unit', e.kingdom === playerKingdom);
    }
    // 2) 수비대가 비어 있는 동에 즉시 배치 (아군 동 포함 — 위 규칙 변경 반영)
    //    (플레이어가 이미 격파해 리스폰 대기 중인 구는 그대로 대기)
    for (const gu of Object.keys(GU_OFFICE)) {
      if (gu !== '용산구' && guFaction(gu) !== 'neutral'
          && garrisonSquadsOf(gu).length === 0 && !garrisonRespawn[gu]) {
        spawnGarrison(gu);
      }
    }
  }

  if (!running) { running = true; lastTs = null; startLoop(); }
}

function nearestRevivalCastle(from) {
  const origin = Array.isArray(from) ? from : (player && player.pos);
  const friendly = Object.entries(GU_OFFICE)
    .filter(([gu]) => gu !== '용산구' && guFaction(gu) === playerKingdom)
    .map(([gu, pos]) => ({
      gu, pos: pos.slice(), distance: origin ? haversine(origin, pos) : Infinity,
    }))
    .sort((a, b) => a.distance - b.distance);
  if (friendly.length) return friendly[0];

  // 전 영토를 잃은 예외에도 이어서 할 수 있어야 한다. 이때만 원래 수도를 재기 거점으로 쓴다.
  const capital = KINGDOMS[playerKingdom] && KINGDOMS[playerKingdom].capital;
  const fallback = capital && (CAPITAL_POS[capital] || GU_OFFICE[capital]);
  return fallback ? { gu: capital, pos: fallback.slice(), distance: origin ? haversine(origin, fallback) : 0 } : null;
}

function gameOver(title, desc) {
  running = false;
  resetGamePause();
  const squad = player;
  const epoch = gameEpoch;
  const dungeonTarget = typeof dungeonRevivalTarget === 'function' ? dungeonRevivalTarget() : null;
  const castle = dungeonTarget || nearestRevivalCastle(squad && squad.pos);
  const request = pendingRevival = { squad, castle, epoch, dungeon: !!dungeonTarget };
  const panelDelay = Math.max(0, typeof TUNE === 'object' ? (TUNE.REVIVE_PANEL_DELAY_MS ?? 350) : 350);
  setTimeout(() => {
    if (pendingRevival !== request) return;
    document.getElementById('gameover-title').textContent = request.dungeon ? '던전 원정 실패' : title;
    document.getElementById('gameover-desc').textContent = request.dungeon
      ? `${desc} 진행도를 초기화하고 자기 국 입구 밖에서 재정비합니다.`
      : castle
      ? `${desc} ${guShort(castle.gu)}성에서 부대를 재정비할 수 있습니다.`
      : desc;
    document.getElementById('revive-btn').textContent = request.dungeon
      ? '입구 밖에서 재정비' : '가까운 아군 성에서 부활';
    document.getElementById('gameover-overlay').classList.remove('hidden');
    if (typeof playEtcSound === 'function') playEtcSound('defeat');
  }, panelDelay);
}

function revivePlayer() {
  const pending = pendingRevival;
  if (!pending || pending.epoch !== gameEpoch || pending.squad !== player || !pending.castle) return false;
  pendingRevival = null;
  const castle = pending.castle;
  const lostGold = Math.max(0, Number(player.gold) || 0);

  endBattlesOf(player);
  player.moveSeq = (player.moveSeq || 0) + 1; // 퇴각 중 늦게 돌아온 도로 응답도 무효화
  player.path = null;
  player.progress = 0;
  player.speedMul = 1;
  player.state = 'idle';
  player.attackTarget = null;
  player.retreatGrace = (typeof TUNE === 'object' && TUNE.FLEE_GRACE) || 3;
  player.pos = castle.pos.slice();
  player.guName = castle.gu;
  player.gold = 0;
  player.injured = 0;
  player.permaLost = 0;
  player.healTimer = 0;
  player.recalcMax();
  player.troops = player.maxTroops;

  if (player.combatMotionTimer) clearTimeout(player.combatMotionTimer);
  if (player.hitReactionTimer) clearTimeout(player.hitReactionTimer);
  player.combatMotionTimer = null;
  player.hitReactionTimer = null;
  player.el.style.removeProperty('transition');
  player.el.style.removeProperty('opacity');
  player.el.classList.remove('retreating', 'walking', 'hit-stop');
  const charWrap = player.el.querySelector('.char-wrap');
  if (charWrap) charWrap.classList.remove('strike', 'skill1', 'skill2', 'skill3', 'skill4');
  const hitReact = player.el.querySelector('.hit-react');
  if (hitReact) hitReact.classList.remove('hit');
  player.marker.setLngLat(player.pos);
  player.shadowMarker.setLngLat(player.pos);
  player.renderGauge();

  if (destMarker) { destMarker.remove(); destMarker = null; }
  drawPlayerRoute(null);
  clearTargetRing();
  setFrontBadge(false);
  document.getElementById('gameover-overlay').classList.add('hidden');
  document.getElementById('revive-btn').textContent = '가까운 아군 성에서 부활';
  const finishedDungeon = pending.dungeon && typeof finishDungeonFailureRevival === 'function'
    ? finishDungeonFailureRevival(castle) : false;
  if (!finishedDungeon && map && typeof map.jumpTo === 'function') map.jumpTo({ center: player.pos });
  updateHUD();
  updatePromoteBtn();
  if (!finishedDungeon) {
    log(`🏯 ${guShort(castle.gu)}성에서 부활했습니다 — 보유 금 ${lostGold}냥을 잃었습니다.`, 't-info');
  } else if (lostGold) {
    log(`💸 던전 재정비 비용으로 보유 금 ${lostGold}냥을 잃었습니다.`, 't-info');
  }

  if (typeof questTourSiegeReset === 'function') questTourSiegeReset('부대 재정비');
  running = true;
  lastTs = null;
  if (!loopTimer) startLoop();
  return true;
}
