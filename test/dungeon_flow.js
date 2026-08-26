#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const { loadGameJoined, LAIR_FILES, ITEM_FILES, ROOT } = require('./_load.js');

let pass = 0;
const fails = [];
function ok(cond, msg) { if (cond) pass++; else fails.push(msg); }
function near(a, b, eps = 1e-9) { return Math.abs(a - b) <= eps; }

const G = loadGameJoined(LAIR_FILES.concat(['js/dungeon.js']), `({
  DUNGEON_GATES, DUNGEON_ENTRANCES, TOWER_GATES, TOWER_SPOTS, TOWER_T1_ANCHOR, TOWER_T1_BBOX, DUNGEON_FLOORS,
  DUNGEON_B1_CENTER, DUNGEON_WALL_RINGS, DUNGEON_RUNTIME, MOB_TYPES, TUNE,
  dungeonFloorPoint, dungeonFloorAt, pointInDungeonWall, pointInHanRiver, clampMoveBeforeHan,
  dungeonPlayerMoveMul, haversine, guAt, guFaction, CAPITAL_OFFICE, CAPITAL_POS, GU_OFFICE,
  STATIONS, STABLE_POS, ACADEMY_POS, TRADE_STATIONS, WORLD_POST,
  dungeonMobSheetHtml: key => {
    const type = MOB_TYPES[key];
    const variants = type && type.sheet && Array.isArray(type.sheet.vars) ? type.sheet.vars : [];
    const oldRandom = Math.random;
    try {
      return variants.map((variant, index) => {
        Math.random = () => (index + 0.1) / variants.length;
        return mobIconHTML(type, false);
      });
    } finally { Math.random = oldRandom; }
  },
  mobSheetFallbackProbe: () => {
    const classSet = initial => {
      const values = new Set(initial);
      return { add: v => values.add(v), remove: v => values.delete(v), contains: v => values.has(v) };
    };
    const sprite = {
      dataset: { mobSheetWalk: 'missing_walk.png', mobSheetAtk: 'missing_atk.png' },
      classList: classSet([]),
    };
    const fallback = { classList: classSet(['hidden']) };
    const root = { querySelector: sel => sel.includes('mob-png') ? sprite : fallback };
    const beforeImage = globalThis.Image;
    globalThis.Image = class {
      set src(_) { if (typeof this.onerror === 'function') this.onerror(); }
    };
    try {
      wireMobSheetFallback(root);
      return { spriteHidden: sprite.classList.contains('hidden'), fallbackHidden: fallback.classList.contains('hidden') };
    } finally {
      if (beforeImage === undefined) delete globalThis.Image;
      else globalThis.Image = beforeImage;
    }
  },
  progressCacheProbe: () => {
    const beforeGet = localStorage.getItem;
    let reads = 0;
    try {
      dungeonProgressInvalidate();
      localStorage.getItem = () => { reads++; return '{"B1":true}'; };
      return { first: dungeonRewardOpen(5), second: dungeonRewardOpen(5), reads };
    } finally {
      localStorage.getItem = beforeGet;
      dungeonProgressInvalidate();
    }
  },
  mobIsolationProbe: () => {
    const beforeMobs = mobs;
    const beforeFloor = DUNGEON_RUNTIME.floorKey;
    const beforeExpeditions = DUNGEON_RUNTIME.expeditions;
    const beforeCleared = DUNGEON_RUNTIME.cleared;
    try {
      const floor = DUNGEON_FLOORS.B1;
      const surface = { dungeonMob: false, pos: [127.03, 37.50] };
      const dungeon = {
        dungeonMob: true,
        home: dungeonFloorPoint(floor, [500, 200]),
        dungeonSafePos: dungeonFloorPoint(floor, [500, 200]),
        pos: dungeonFloorPoint(floor, [600, 200]),
        marker: { setLngLat() {} },
      };
      mobs = [surface, dungeon];
      DUNGEON_RUNTIME.floorKey = 'B1';
      DUNGEON_RUNTIME.expeditions = [];
      DUNGEON_RUNTIME.cleared = false;
      dungeonCheckClear();
      return { count: mobs.length, surfaceKept: mobs.includes(surface), dungeonOutside: !pointInDungeonWall(dungeon.pos, 'B1') };
    } finally {
      mobs = beforeMobs;
      DUNGEON_RUNTIME.floorKey = beforeFloor;
      DUNGEON_RUNTIME.expeditions = beforeExpeditions;
      DUNGEON_RUNTIME.cleared = beforeCleared;
    }
  },
  selectiveRemovalProbe: () => {
    const beforeMobs = mobs;
    const beforeOrigin = mobSpawnOrigin;
    const beforeRemove = removeMob;
    try {
      const origin = [127.02, 37.49];
      const surface = { dungeonMob: false };
      const dungeon = { dungeonMob: true };
      mobs = [surface, dungeon];
      mobSpawnOrigin = origin.slice();
      removeMob = mob => { mobs = mobs.filter(m => m !== mob); };
      dungeonRemoveFloorMobs();
      return { surfaceOnly: mobs.length === 1 && mobs[0] === surface,
        originSame: mobSpawnOrigin[0] === origin[0] && mobSpawnOrigin[1] === origin[1] };
    } finally {
      mobs = beforeMobs;
      mobSpawnOrigin = beforeOrigin;
      removeMob = beforeRemove;
    }
  },
  dungeonMobTickProbe: () => {
    const beforeMobs = mobs;
    const beforeTick = tickMobs;
    const beforeRespawn = mobRespawn;
    const beforeRetryAt = mobFixedSpawnRetryAt;
    try {
      const surface = { dungeonMob: false };
      const dungeon = { dungeonMob: true };
      const ticket = { kind: 'beast', at: 10 };
      const retryAt = { deserter: 20 };
      let seen = null;
      mobs = [surface, dungeon];
      mobRespawn = [ticket];
      mobFixedSpawnRetryAt = retryAt;
      tickMobs = () => { seen = mobs.slice(); mobs = []; };
      tickDungeonMobsOnly(1, 1);
      return { sawDungeonOnly: seen && seen.length === 1 && seen[0] === dungeon,
        surfaceKept: mobs.length === 1 && mobs[0] === surface,
        spawnStateKept: mobRespawn.length === 1 && mobRespawn[0] === ticket && mobFixedSpawnRetryAt === retryAt };
    } finally {
      mobs = beforeMobs;
      tickMobs = beforeTick;
      mobRespawn = beforeRespawn;
      mobFixedSpawnRetryAt = beforeRetryAt;
    }
  },
  blackoutFailureProbe: async () => {
    const beforeMs = TUNE.DUNGEON_FADE_MS;
    const beforeGet = document.getElementById;
    const beforeRoot = document.documentElement;
    const beforeFrame = requestAnimationFrame;
    const beforeLog = log;
    const beforeError = console.error;
    const classes = new Set(['hidden']);
    const fade = { classList: {
      add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
    } };
    try {
      TUNE.DUNGEON_FADE_MS = 0;
      document.documentElement = { style: { setProperty() {} } };
      document.getElementById = id => id === 'dungeon-blackout' ? fade : beforeGet(id);
      requestAnimationFrame = fn => { fn(); return 1; };
      log = () => {};
      console.error = () => {};
      DUNGEON_RUNTIME.transitioning = false;
      const result = await dungeonBlackout(() => { throw new Error('probe'); });
      return { result, transitioning: DUNGEON_RUNTIME.transitioning,
        active: classes.has('active'), hidden: classes.has('hidden') };
    } finally {
      TUNE.DUNGEON_FADE_MS = beforeMs;
      document.getElementById = beforeGet;
      document.documentElement = beforeRoot;
      requestAnimationFrame = beforeFrame;
      log = beforeLog;
      console.error = beforeError;
      DUNGEON_RUNTIME.transitioning = false;
    }
  },
  rasterProbe: () => {
    const beforeMap = map;
    try {
      map = {
        sources: {}, layers: {}, order: [], visibility: null,
        getSource(id) { return this.sources[id]; },
        addSource(id, value) { this.sources[id] = value; },
        getLayer(id) { return this.layers[id]; },
        addLayer(value) { this.layers[value.id] = value; this.order.push(value.id); },
        setLayoutProperty(id, name, value) { this.layers[id].layout[name] = value; this.visibility = value; },
      };
      const visible = setDungeonLayerVisible('B1', true);
      return { visible, source: !!map.sources['dungeon-b1'], layer: !!map.layers['dungeon-b1-raster'],
        visibility: map.visibility, blackout: !!map.layers['dungeon-blackout-layer'],
        blackoutVisibility: map.layers['dungeon-blackout-layer']?.layout.visibility,
        blackoutBeforeRaster: map.order.indexOf('dungeon-blackout-layer') < map.order.indexOf('dungeon-b1-raster') };
    } finally { map = beforeMap; }
  },
  initProbe: () => {
    const beforeMap = map;
    try {
      map = {};
      initDungeon();
      return { initialized: DUNGEON_RUNTIME.initialized,
        surface: DUNGEON_RUNTIME.surfaceMarkers.length,
        inside: DUNGEON_RUNTIME.insideMarkers.length,
        stairs: !!DUNGEON_RUNTIME.stairMarker,
        upStairs: !!DUNGEON_RUNTIME.upStairMarker,
        goldBox: !!DUNGEON_RUNTIME.goldBoxMarker };
    } finally { map = beforeMap; }
  },
  goldBoxMarkerProbe: () => {
    const beforeMarker = DUNGEON_RUNTIME.goldBoxMarker;
    const beforeFloor = DUNGEON_RUNTIME.floorKey;
    const beforeGet = localStorage.getItem;
    const classes = new Set();
    const image = { src: '' };
    const label = { textContent: '' };
    const el = {
      style: { display: '' },
      classList: {
        add: name => classes.add(name),
        remove: name => classes.delete(name),
        toggle: (name, force) => force ? classes.add(name) : classes.delete(name),
        contains: name => classes.has(name),
      },
      querySelector: selector => selector === 'img' ? image : label,
    };
    const marker = {
      position: null,
      getElement: () => el,
      setLngLat(pos) { this.position = pos.slice(); return this; },
    };
    let progress = '{}';
    try {
      localStorage.getItem = key => key === 'gangnamDungeon_v1' ? progress : null;
      DUNGEON_RUNTIME.goldBoxMarker = marker;
      DUNGEON_RUNTIME.floorKey = 'B4';
      dungeonProgressInvalidate();
      dungeonShowFloorMarkers(DUNGEON_FLOORS.B4);
      const black = { display: el.style.display, src: image.src, label: label.textContent,
        white: classes.has('white'), position: marker.position };
      dungeonOpenGoldBox();
      const opened = classes.has('opened') && label.textContent === '✨ 열렸습니다';
      progress = '{"goldbox_underground":true}';
      dungeonProgressInvalidate();
      dungeonShowFloorMarkers(DUNGEON_FLOORS.B4);
      const undergroundTaken = el.style.display === 'none';
      DUNGEON_RUNTIME.floorKey = 'T3';
      dungeonShowFloorMarkers(DUNGEON_FLOORS.T3);
      const tower = { display: el.style.display, src: image.src, label: label.textContent,
        white: classes.has('white'), opened: classes.has('opened'), position: marker.position };
      progress = '{"goldbox_underground":true,"goldbox_tower":true}';
      dungeonProgressInvalidate();
      dungeonShowFloorMarkers(DUNGEON_FLOORS.T3);
      return { black, opened, undergroundTaken, tower, towerTaken: el.style.display === 'none' };
    } finally {
      DUNGEON_RUNTIME.goldBoxMarker = beforeMarker;
      DUNGEON_RUNTIME.floorKey = beforeFloor;
      localStorage.getItem = beforeGet;
      dungeonProgressInvalidate();
    }
  },
  mobPowerProbe: floorKey => {
    const beforeSpawn = spawnMob;
    const beforeMobs = DUNGEON_RUNTIME.mobs;
    const beforeComputed = globalThis.getComputedStyle;
    try {
      globalThis.getComputedStyle = sprite => ({
        getPropertyValue: name => sprite.computed[name] || '',
      });
      spawnMob = (_kind, key, options) => {
        const scaled = {};
        const sprite = {
          computed: { '--mob-h': '72px', '--mob-boss-h': '72px' },
          style: { setProperty(name, value) { scaled[name] = value; } },
        };
        return {
          key, pos: options.pos.slice(), boss: options.boss, maxHp: 100, hp: 100, scaled,
          el: { classList: { add() {} }, querySelector: () => sprite },
        };
      };
      dungeonSpawnMobs(DUNGEON_FLOORS[floorKey]);
      return DUNGEON_RUNTIME.mobs.map(mob => ({
        key: mob.key, boss: mob.boss, maxHp: mob.maxHp, hp: mob.hp, power: mob.dungeonPowerMul,
        mobH: mob.scaled['--mob-h'] || null, bossH: mob.scaled['--mob-boss-h'] || null,
      }));
    } finally {
      spawnMob = beforeSpawn;
      DUNGEON_RUNTIME.mobs = beforeMobs;
      if (beforeComputed === undefined) delete globalThis.getComputedStyle;
      else globalThis.getComputedStyle = beforeComputed;
    }
  },
  failureProbe: key => {
    const beforeKingdom = playerKingdom;
    const beforeFloor = DUNGEON_RUNTIME.floorKey;
    const beforeGate = DUNGEON_RUNTIME.enteredGateKey;
    try {
      playerKingdom = key;
      DUNGEON_RUNTIME.floorKey = 'B1';
      DUNGEON_RUNTIME.enteredGateKey = key;
      return dungeonRevivalTarget();
    } finally {
      playerKingdom = beforeKingdom;
      DUNGEON_RUNTIME.floorKey = beforeFloor;
      DUNGEON_RUNTIME.enteredGateKey = beforeGate;
    }
  },
  towerExpeditionProbe: (kingdom, floorKey = 'T1') => {
    const beforePlayerKingdom = playerKingdom;
    const beforeEnemies = enemies;
    const beforeExpeditions = DUNGEON_RUNTIME.expeditions;
    const beforeFloor = DUNGEON_RUNTIME.floorKey;
    const BeforeSquad = Squad;
    try {
      playerKingdom = kingdom;
      enemies = [];
      DUNGEON_RUNTIME.expeditions = [];
      DUNGEON_RUNTIME.floorKey = floorKey;
      Squad = function(_side, _type, _pos, name, troops, unitKingdom) {
        this.name = name; this.troops = troops; this.kingdom = unitKingdom; this.state = 'idle';
        this.el = { classList: { add() {} } };
      };
      dungeonSpawnExpeditions(DUNGEON_FLOORS[floorKey]);
      return DUNGEON_RUNTIME.expeditions.map(e => ({
        name: e.name, troops: e.troops, kingdom: e.kingdom,
      }));
    } finally {
      Squad = BeforeSquad;
      playerKingdom = beforePlayerKingdom;
      enemies = beforeEnemies;
      DUNGEON_RUNTIME.expeditions = beforeExpeditions;
      DUNGEON_RUNTIME.floorKey = beforeFloor;
    }
  },
})`);

const GOLD = loadGameJoined(ITEM_FILES.concat(['js/hud.js', 'js/dungeon.js']), `({
  rewardProbe: () => {
    const beforePlayer = player, beforePotionBag = potionBag;
    const beforeBagAdd = bagAdd, beforeGrantBuff = grantBuffItem;
    const beforeLog = log, beforeFloat = floatText, beforeRender = renderInventory;
    const beforeFloor = DUNGEON_RUNTIME.floorKey;
    const beforeGet = localStorage.getItem, beforeSet = localStorage.setItem;
    try {
      registerPotions();
      player = { type: 'inf', state: 'idle', pos: [127, 37.5] };
      potionBag = {};
      const storage = {};
      const logs = [], floats = [];
      let equipmentGrants = 0, buffGrants = 0;
      localStorage.getItem = key => storage[key] || null;
      localStorage.setItem = (key, value) => { storage[key] = String(value); };
      dungeonProgressInvalidate();
      bagAdd = () => { equipmentGrants++; return 1; };
      grantBuffItem = () => { buffGrants++; return true; };
      renderInventory = () => {};
      log = msg => logs.push(String(msg)); floatText = (_pos, text) => floats.push(String(text));
      DUNGEON_RUNTIME.floorKey = 'B4';
      potionBag = { gold_hwanyak: 2 };
      dungeonGrantTopItem(DUNGEON_FLOORS.B4);
      const fullAttemptRecorded = Object.keys(JSON.parse(storage.gangnamDungeon_v1 || '{}')).length > 0;
      potionBag = {};
      dungeonGrantTopItem(DUNGEON_FLOORS.B4);
      const afterBlack = potionBag.gold_hwanyak || 0;
      dungeonGrantTopItem(DUNGEON_FLOORS.B4);
      const afterBlackAgain = potionBag.gold_hwanyak || 0;
      DUNGEON_RUNTIME.floorKey = 'T3';
      dungeonGrantTopItem(DUNGEON_FLOORS.T3);
      const afterWhite = potionBag.gold_hwanyak || 0;
      dungeonGrantTopItem(DUNGEON_FLOORS.T3);
      const progress = JSON.parse(storage.gangnamDungeon_v1 || '{}');
      return { afterBlack, afterBlackAgain, afterWhite,
        afterWhiteAgain: potionBag.gold_hwanyak || 0,
        fullAttemptRecorded, equipmentGrants, buffGrants, progress, logs, floats };
    } finally {
      player = beforePlayer; potionBag = beforePotionBag;
      bagAdd = beforeBagAdd; grantBuffItem = beforeGrantBuff;
      log = beforeLog; floatText = beforeFloat; renderInventory = beforeRender;
      DUNGEON_RUNTIME.floorKey = beforeFloor;
      localStorage.getItem = beforeGet; localStorage.setItem = beforeSet;
      dungeonProgressInvalidate();
    }
  },
})`);

const floor = G.DUNGEON_FLOORS.B1;
const b2 = G.DUNGEON_FLOORS.B2;
const b3 = G.DUNGEON_FLOORS.B3;
const b4 = G.DUNGEON_FLOORS.B4;
const t1 = G.DUNGEON_FLOORS.T1;
const t2 = G.DUNGEON_FLOORS.T2;
const t3 = G.DUNGEON_FLOORS.T3;
const legacyWeiGate = [127.00600, 37.47000];
const weiGateDistanceRatio = G.haversine(G.CAPITAL_OFFICE['반포동'], G.DUNGEON_GATES.wei.pos)
  / G.haversine(G.CAPITAL_OFFICE['반포동'], legacyWeiGate);
ok(near(weiGateDistanceRatio, 0.6, 0.01)
    && G.DUNGEON_GATES.wei.gu === '서초동'
    && G.DUNGEON_GATES.wei.name === '역세의 권 던전'
    && G.DUNGEON_GATES.wei.place === '서리풀공원',
  `반포 던전 입구가 공원권의 기존 거리 60% 지점이 아니다 (${(weiGateDistanceRatio * 100).toFixed(1)}%)`);
ok(G.DUNGEON_B1_CENTER[0] === 127.061604 && G.DUNGEON_B1_CENTER[1] === 37.496898,
  'B1 중심은 지상 입구와 무관한 기존 고정 앵커여야 한다');
ok(Math.max(...Object.values(G.DUNGEON_GATES).map(gate => G.haversine(gate.pos, G.DUNGEON_B1_CENTER))) < 7000,
  'B1이 지상 입구에서 7km 이상 떨어진 판 밖 좌표면 안 된다');
ok(Object.keys(G.DUNGEON_FLOORS).length === 7
    && [floor, b2, b3, b4].every((f, i) => f.no === i + 1)
    && [t1, t2, t3].every((f, i) => f.no === i + 1),
  'B1·B2·B3·B4·T1·T2·T3 일곱 층이 정의돼야 한다');
ok(floor.rewardTier === 5, 'B1 보상 등급은 5여야 한다');
ok(floor.fixedZoom() === G.TUNE.DUNGEON_FIXED_ZOOM, 'B1 고정 줌은 TUNE에서 읽어야 한다');
ok(floor.fixedZoom() === 18 && near(Math.pow(2, floor.fixedZoom() - 19), 0.5),
  'B1은 z19 대비 화면 표시 크기가 50%인 z18이어야 한다');
const beforeFloorKey = G.DUNGEON_RUNTIME.floorKey;
G.DUNGEON_RUNTIME.floorKey = null;
ok(G.dungeonPlayerMoveMul() === 1, '지상 WASD 이동에는 던전 보정이 섞이면 안 된다');
G.DUNGEON_RUNTIME.floorKey = 'B1';
ok(near(G.TUNE.PLAYER_BASE_MOVE_MUL * G.dungeonPlayerMoveMul(), G.TUNE.DUNGEON_WASD_SPEED_MUL),
  '던전 WASD 보정은 지상 주인공 기본 이동 배수를 상쇄해야 한다');
G.DUNGEON_RUNTIME.floorKey = beforeFloorKey;
ok(G.DUNGEON_WALL_RINGS.length === Object.values(G.DUNGEON_FLOORS).reduce((sum, f) => sum + f.walls.length, 0)
    && floor.walls.length >= 20,
  '모든 층의 석벽 링이 층 표에서 만들어져야 한다');
for (const [key, px] of Object.entries(floor.entryPx)) {
  ok(!G.pointInDungeonWall(G.dungeonFloorPoint(floor, px), 'B1'), `${key} 내부 시작점이 벽 안이면 안 된다`);
}
for (const px of floor.expeditionPx) {
  ok(!G.pointInDungeonWall(G.dungeonFloorPoint(floor, px), 'B1'), '원정대 배치점이 벽 안이면 안 된다');
}
for (const row of floor.mobs) for (const px of row.spots) {
  ok(!G.pointInDungeonWall(G.dungeonFloorPoint(floor, px), 'B1'), `${row.key} 배치점이 벽 안이면 안 된다`);
}
ok(!G.pointInDungeonWall(G.dungeonFloorPoint(floor, floor.stairsPx), 'B1'), '중앙 계단이 벽 안이면 안 된다');
ok(G.MOB_TYPES.gangsi && G.MOB_TYPES.skeleton && G.MOB_TYPES.dokkaebi,
  'B1 몹 키 강시·해골·돈깨비가 모두 있어야 한다');
const cachedProgress = G.progressCacheProbe();
ok(cachedProgress.first && cachedProgress.second && cachedProgress.reads === 1,
  `던전 진행도는 반복 조회해도 localStorage를 한 번만 읽어야 한다 (${JSON.stringify(cachedProgress)})`);
const isolatedMobs = G.mobIsolationProbe();
ok(isolatedMobs.count === 2 && isolatedMobs.surfaceKept && isolatedMobs.dungeonOutside,
  `던전 check는 지상 몹을 지우지 않고 던전 몹만 벽 밖으로 되돌려야 한다 (${JSON.stringify(isolatedMobs)})`);
const selectiveRemoval = G.selectiveRemovalProbe();
ok(selectiveRemoval.surfaceOnly && selectiveRemoval.originSame,
  `던전 몹 선택 삭제는 지상 몹·사냥 링 원점을 보존해야 한다 (${JSON.stringify(selectiveRemoval)})`);
const isolatedTick = G.dungeonMobTickProbe();
ok(isolatedTick.sawDungeonOnly && isolatedTick.surfaceKept && isolatedTick.spawnStateKept,
  `던전 tickMobs는 지하 개체만 움직이고 지상 몹을 보존해야 한다 (${JSON.stringify(isolatedTick)})`);
const raster = G.rasterProbe();
ok(raster.visible && raster.source && raster.layer && raster.visibility === 'visible',
  `B1 지도 레이어가 없으면 입장 시 다시 만들고 표시해야 한다 (${JSON.stringify(raster)})`);
ok(raster.blackout && raster.blackoutVisibility === 'visible' && raster.blackoutBeforeRaster,
  `던전 지상 차폐 레이어가 층 그림 아래에서 함께 켜져야 한다 (${JSON.stringify(raster)})`);
const initialized = G.initProbe();
ok(initialized.initialized && initialized.surface === 8 && initialized.inside === 8
    && initialized.stairs && initialized.upStairs && initialized.goldBox,
  `지상 입구 8개·내부 출구 8개·아래·위 계단·황금상자가 초기화돼야 한다 (${JSON.stringify(initialized)})`);
const goldBoxMarker = G.goldBoxMarkerProbe();
ok(goldBoxMarker.black.display === '' && goldBoxMarker.black.src.endsWith('/black.webp')
    && goldBoxMarker.black.label.startsWith('🔒') && !goldBoxMarker.black.white
    && goldBoxMarker.opened && goldBoxMarker.undergroundTaken,
  `B4 검은 상자는 잠금 상태로 보이고 전멸 뒤 열린 다음 회수 시 숨겨져야 한다 (${JSON.stringify(goldBoxMarker)})`);
ok(goldBoxMarker.tower.display === '' && goldBoxMarker.tower.src.endsWith('/white.webp')
    && goldBoxMarker.tower.white && !goldBoxMarker.tower.opened && goldBoxMarker.towerTaken,
  `지하 상자 회수 뒤에도 T3 흰 상자는 별도로 보이고 탑 회수 시 숨겨져야 한다 (${JSON.stringify(goldBoxMarker)})`);

const occupied = [
  ...Object.values(G.GU_OFFICE),
  ...Object.values(G.CAPITAL_OFFICE),
  ...Object.values(G.STATIONS).map(x => x.pos),
  ...Object.values(G.STABLE_POS).map(x => x.pos),
  ...Object.values(G.ACADEMY_POS).map(x => x.pos),
  ...Object.values(G.TRADE_STATIONS).map(x => x.pos),
  ...Object.values(G.WORLD_POST).map(x => x.pos),
];
const towerOccupied = occupied.concat(Object.values(G.DUNGEON_GATES).map(x => x.pos));
// 지침12 ① — 탑 입구는 네 국에 하나씩이고 DUNGEON_GATES에는 들어가면 안 된다.
ok(Object.keys(G.DUNGEON_GATES).length === 4
    && !G.DUNGEON_GATES.tower && !G.DUNGEON_GATES.tower_shu,
  '탑 입구가 DUNGEON_GATES를 오염시켰다');
ok(Object.keys(G.TOWER_GATES).sort().join(',') === 'jin,shu,wei,wu'
    && Object.keys(G.DUNGEON_ENTRANCES).length === 8,
  '탑 입구 네 개가 DUNGEON_ENTRANCES에 붙어야 한다');
// 지침08 ① — 네 국의 탑 자리는 자기 수도 동의 육지이며 기존 주요지에서 320m 밖이어야 한다
ok(Object.keys(G.TOWER_SPOTS).sort().join(',') === 'jin,shu,wei,wu',
  '탑 입구 국가별 좌표가 네 곳이어야 한다');
for (const [key, spot] of Object.entries(G.TOWER_SPOTS)) {
  ok(G.guAt(spot.pos) === spot.gu, `${key} 탑 좌표가 ${spot.gu} 폴리곤 안이 아니다`);
  ok(G.guFaction(spot.gu) === key, `${key} 탑이 자기 진영 영토에 있지 않다`);
  ok(!G.pointInHanRiver(spot.pos), `${key} 탑이 한강 위에 있다`);
  ok(towerOccupied.every(p => G.haversine(p, spot.pos) > 320), `${key} 탑이 기존 주요지와 겹친다`);
  const gate = G.TOWER_GATES[key];
  ok(gate.floorKey === 'T1' && gate.landmark === true && gate.icon === '🗼'
      && gate.kingdom === null && gate.key === `tower_${key}`,
    `${key} 탑 입구 규격이 다르다`);
  ok(gate.pos[0] === spot.pos[0] && gate.gu === spot.gu,
    `${key} 탑 입구가 TOWER_SPOTS 좌표와 어긋난다`);
  ok(Array.isArray(t1.entryPx[`tower_${key}`]),
    `${key} 입구로 들어가면 T1 시작 좌표를 못 찾는다`);
}
// 탑 좌표는 사용자가 고른 실제 랜드마크다. 숫자를 임의로 옮기지 않는다.
ok(G.TOWER_SPOTS.shu.gu === '오금동' && G.TOWER_SPOTS.wei.gu === '서초동'
    && G.TOWER_SPOTS.wu.gu === '논현동' && G.TOWER_SPOTS.jin.gu === '수서동',
  '탑 입구가 사용자가 지정한 랜드마크 동에서 벗어났다');
// 두 던전 내부는 지상 입구가 움직여도 제자리여야 한다.
ok(G.TOWER_T1_ANCHOR[0] === 127.09400 && G.DUNGEON_B1_CENTER[0] === 127.061604,
  '던전 내부 앵커가 지상 입구를 따라 움직였다');
for (const [key, gate] of Object.entries(G.DUNGEON_GATES)) {
  ok(gate.kingdom === key && G.guFaction(gate.gu) === key, `${key} 입구의 국가·소속 동이 맞아야 한다`);
  ok(G.guAt(gate.pos) === gate.gu, `${gate.name} 좌표가 ${gate.gu} 폴리곤 안이어야 한다`);
  ok(occupied.every(p => G.haversine(p, gate.pos) > 100), `${gate.name}이 기존 상점·훈련소와 겹치지 않아야 한다`);

  const target = G.failureProbe(key);
  ok(target && target.dungeon && target.gu === gate.gu && target.gateKey === key,
    `${key} 실패 복귀가 자기 국 입구를 가리켜야 한다`);
  ok(near(G.haversine(gate.pos, target.pos), G.TUNE.DUNGEON_FAIL_EXIT_OFFSET_M, 0.05),
    `${key} 실패 복귀 거리가 TUNE 값이어야 한다`);
  ok(G.guAt(target.pos) === gate.gu, `${key} 실패 배출 좌표도 ${gate.gu} 안에 남아야 한다`);
}

const wallFrom = G.dungeonFloorPoint(floor, [500, 200]);
const wallDest = G.dungeonFloorPoint(floor, [600, 200]);
ok(G.dungeonFloorAt(wallFrom) === null, '지상에서는 같은 좌표를 던전 벽으로 해석하면 안 된다');
G.DUNGEON_RUNTIME.floorKey = 'B1';
ok(G.dungeonFloorAt(wallFrom) === 'B1', '던전 활성 중에는 B1 좌표를 층 내부로 해석해야 한다');
const stopped = G.clampMoveBeforeHan(wallFrom, wallDest);
ok(G.haversine(stopped, wallDest) > 1, '석벽을 가로지르는 이동은 목적지 전에 멈춰야 한다');
ok(!G.pointInDungeonWall(stopped, 'B1'), '석벽 clamp 결과가 벽 안이면 안 된다');
ok(G.dungeonFloorAt(stopped) === 'B1', '석벽 clamp 뒤에도 B1 좌표여야 한다');

const openFrom = G.dungeonFloorPoint(floor, [1000, 600]);
const openDest = G.dungeonFloorPoint(floor, [1300, 600]);
const reached = G.clampMoveBeforeHan(openFrom, openDest);
ok(G.haversine(reached, openDest) < 0.01, '중앙 광장의 열린 경로는 막지 않아야 한다');
G.DUNGEON_RUNTIME.floorKey = 'B2';
const b2Room = G.dungeonFloorPoint(b2, [255, 220]);
ok(G.dungeonFloorAt(b2Room) === 'B2', '겹친 층에서는 현재 활성 B2만 판정해야 한다');
const b2WallDest = G.dungeonFloorPoint(b2, [100, 220]);
const b2Stopped = G.clampMoveBeforeHan(b2Room, b2WallDest);
ok(G.haversine(b2Stopped, b2WallDest) > 1 && !G.pointInDungeonWall(b2Stopped, 'B2'),
  'B2 방에서 어두운 바깥으로 나가는 이동은 실제 석벽 앞에서 멈춰야 한다');
G.DUNGEON_RUNTIME.floorKey = beforeFloorKey;

function pngSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP'
      && b.toString('ascii', 12, 16) === 'VP8X') {
    return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  }
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
const mapFile = path.join(ROOT, floor.image);
const entryFile = path.join(ROOT, 'img/dungeon/entry.png');
ok(fs.existsSync(mapFile) && pngSize(mapFile).join('x') === '2400x1254', 'B1 지도 규격이 2400×1254여야 한다');
ok(fs.existsSync(entryFile) && pngSize(entryFile).join('x') === '635x669', '던전 입구 PNG 규격이 635×669여야 한다');

// 2026-08-22 — 재사용 지도 위에서 지하 네 층의 연결·좌표·배수를 한 묶음으로 검증한다.
ok(!!b2 && !!b3 && !!b4, '지하 2·3·4층 표가 있어야 한다');
const pxOf = f => [(f.bbox.east - f.bbox.west) / f.imageSize.w,
  (f.bbox.north - f.bbox.south) / f.imageSize.h];
const [b1x, b1y] = pxOf(floor);
const underground = [['B1', floor], ['B2', b2], ['B3', b3], ['B4', b4]];
ok(floor.downTo === 'B2' && b2.downTo === 'B3' && b3.downTo === 'B4' && !b4.downTo,
  '지하 아래 계단이 B1→B2→B3→B4 순서로 이어져야 한다');
ok(b2.upTo === 'B1' && b3.upTo === 'B2' && b4.upTo === 'B3',
  '지하 위 계단이 바로 윗층으로 돌아가야 한다');
for (const [floorKey, dungeonFloor] of underground) {
  const [floorX, floorY] = pxOf(dungeonFloor);
  ok(near(b1x, floorX, 1e-12) && near(b1y, floorY, 1e-12),
    `${floorKey} 픽셀당 경위도가 B1과 달라 스케일이 어긋난다`);
  ok(!dungeonFloor.stairsLocked, `${floorKey}에 다음 업데이트 잠금이 남아 있으면 안 된다`);
  ok(fs.existsSync(path.join(ROOT, dungeonFloor.image)), `${floorKey} 지도 파일이 없다: ${dungeonFloor.image}`);
  ok(pngSize(path.join(ROOT, dungeonFloor.image)).join('x') === `${dungeonFloor.imageSize.w}x${dungeonFloor.imageSize.h}`,
    `${floorKey} 지도 규격이 표(imageSize)와 다르다`);
  if (dungeonFloor.upTo) ok(Array.isArray(dungeonFloor.upStairsPx) && Array.isArray(dungeonFloor.arrivalPx),
    `${floorKey} 위 계단과 도착점이 함께 있어야 한다`);
  if (dungeonFloor.downTo) ok(Array.isArray(dungeonFloor.stairsPx), `${floorKey} 아래 계단 좌표가 있어야 한다`);
  const floorPoints = [
    ...['upStairsPx', 'arrivalPx', 'stairsPx'].filter(name => Array.isArray(dungeonFloor[name]))
      .map(name => [name, dungeonFloor[name], true]),
    ...dungeonFloor.mobs.flatMap(row => row.spots.map((spot, i) => [`${row.key}[${i}]`, spot, true])),
    ...(dungeonFloor.expeditionPx || []).map((spot, i) => [`expedition[${i}]`, spot, true]),
  ];
  for (const [name, px, checkWall] of floorPoints) {
    ok(px[0] >= 0 && px[0] <= dungeonFloor.imageSize.w && px[1] >= 0 && px[1] <= dungeonFloor.imageSize.h,
      `${floorKey} ${name} 좌표가 그림 밖이다: ${px}`);
    if (checkWall) ok(!G.pointInDungeonWall(G.dungeonFloorPoint(dungeonFloor, px), floorKey),
      `${floorKey} ${name} 좌표가 석벽 안이다: ${px}`);
  }
  ok(dungeonFloor.mobs.every(row => !!G.MOB_TYPES[row.key]), `${floorKey} 몹 키가 MOB_TYPES에 모두 있어야 한다`);
}
ok(b2.walls.length >= 20, 'B2 실제 석벽 좌표가 비어 있으면 안 된다');
ok(b2.mobPowerMul === 1.3, '2층 몹 배수는 1.3이어야 한다');
ok(b2.mobs.map(row => row.key).sort().join(',') === 'dokkaebi_earth,gangsi,skeleton',
  '2층 몹은 강시·해골·땅 도깨비여야 한다');
const poweredMobs = G.mobPowerProbe('B2');
ok(poweredMobs.length === 6 && poweredMobs.every(mob => mob.maxHp === 130 && mob.hp === 130 && mob.power === 1.3),
  `B2 몹 스폰 체력이 maxHp·hp 모두 1.3배여야 한다 (${JSON.stringify(poweredMobs)})`);
const b3PoweredMobs = G.mobPowerProbe('B3');
ok(b3PoweredMobs.length === 7 && b3PoweredMobs.every(mob => mob.maxHp === 170 && mob.hp === 170 && mob.power === 1.7),
  `B3 몹 스폰 체력이 maxHp·hp 모두 1.7배여야 한다 (${JSON.stringify(b3PoweredMobs)})`);
const b4PoweredMobs = G.mobPowerProbe('B4');
ok(b4PoweredMobs.length === 7 && b4PoweredMobs.every(mob => mob.maxHp === 220 && mob.hp === 220
    && mob.power === 2.2 && mob.mobH === '130px' && mob.bossH === '130px'),
  `B4 몹 스폰 체력이 maxHp·hp 모두 2.2배여야 한다 (${JSON.stringify(b4PoweredMobs)})`);
ok(b4.mobScale === 1.8 && t3.mobScale === 1.8
    && [floor, b2, b3, t1, t2].every(dungeonFloor => dungeonFloor.mobScale === undefined),
  '최종 층 B4·T3만 몹 표시 크기가 1.8배여야 한다');
ok(!b3.clearNeedsMobs && b4.clearNeedsMobs === true && b4.topDrop === true
    && b4.expeditionCount === 1 && b4.expeditionPx.length === 1,
  'B4만 지하 최심층 전멸·원정대·낙하 조건을 가져야 한다');
for (const [floorKey, dungeonFloor] of Object.entries(G.DUNGEON_FLOORS)) {
  for (const row of dungeonFloor.mobs) {
    const type = G.MOB_TYPES[row.key];
    ok(type && type.sheet && Array.isArray(type.sheet.vars) && type.sheet.vars.length > 0,
      `${floorKey} ${row.key}는 실제 그림 시트가 있는 몹이어야 한다`);
    for (const spot of row.spots) {
      ok(!G.pointInDungeonWall(G.dungeonFloorPoint(dungeonFloor, spot), floorKey),
        `${floorKey} ${row.key} 배치점이 석벽 안이다: ${spot}`);
    }
  }
  for (const name of ['upStairsPx', 'arrivalPx', 'stairsPx']) {
    const px = dungeonFloor[name];
    if (!Array.isArray(px)) continue;
    ok(!G.pointInDungeonWall(G.dungeonFloorPoint(dungeonFloor, px), floorKey),
      `${floorKey} ${name} 좌표가 석벽 안이다: ${px}`);
  }
}
for (const key of ['ghoul', 'wraith', 'imp', 'oni']) {
  ok(!G.MOB_TYPES[key], `${key} 이모지 전용 몹이 MOB_TYPES에 남아 있으면 안 된다`);
}
for (const floorKey of ['B2', 'B3', 'B4']) {
  const dungeonFloor = G.DUNGEON_FLOORS[floorKey];
  ok(G.haversine(G.dungeonFloorPoint(dungeonFloor, dungeonFloor.upStairsPx),
    G.dungeonFloorPoint(dungeonFloor, [832, 150])) <= 15,
  `${floorKey} 위층 계단이 지도 그림의 위 계단에서 15m 이상 벗어났다`);
  if (Array.isArray(dungeonFloor.stairsPx)) {
    ok(G.haversine(G.dungeonFloorPoint(dungeonFloor, dungeonFloor.stairsPx),
      G.dungeonFloorPoint(dungeonFloor, [835, 719])) <= 15,
    `${floorKey} 아래층 계단이 지도 그림의 아래 계단에서 15m 이상 벗어났다`);
  }
}

// 2026-08-22 — 재사용 지도 위에서 탑 세 층의 연결·좌표·전투·보상 계약을 함께 검증한다.
const towerMapFile = path.join(ROOT, t1.image);
const towerEntryFile = path.join(ROOT, G.TOWER_GATES.shu.art);
ok(fs.existsSync(towerMapFile) && pngSize(towerMapFile).join('x') === '1124x1110',
  '탑던전 지도 규격이 1124×1110이어야 한다');
ok(fs.existsSync(towerEntryFile) && pngSize(towerEntryFile).join('x') === '518x635',
  '탑던전 입구 그림 규격이 518×635여야 한다');
const towerFloors = [['T1', t1], ['T2', t2], ['T3', t3]];
ok(t1.downTo === 'T2' && t2.downTo === 'T3' && !t3.downTo,
  '탑 다음 계단이 T1→T2→T3 순서로 이어져야 한다');
ok(t2.upTo === 'T1' && t3.upTo === 'T2', '탑 위 계단이 바로 아랫층으로 돌아가야 한다');
for (const [floorKey, towerFloor] of towerFloors) {
  const [towerX, towerY] = pxOf(towerFloor);
  ok(near(b1x, towerX, 1e-12) && near(b1y, towerY, 1e-12),
    `${floorKey} 픽셀당 경위도가 B1과 달라 물리 스케일이 어긋난다`);
  ok(!towerFloor.stairsLocked, `${floorKey}에 다음 업데이트 잠금이 남아 있으면 안 된다`);
  ok(fs.existsSync(path.join(ROOT, towerFloor.image)), `${floorKey} 지도 파일이 없다: ${towerFloor.image}`);
  if (towerFloor.upTo) ok(Array.isArray(towerFloor.upStairsPx) && Array.isArray(towerFloor.arrivalPx),
    `${floorKey} 위 계단과 도착점이 함께 있어야 한다`);
  if (towerFloor.downTo) ok(Array.isArray(towerFloor.stairsPx), `${floorKey} 다음 계단 좌표가 있어야 한다`);
  const towerPoints = [
    ...Object.entries(towerFloor.entryPx || {}).map(([name, px]) => [`entry:${name}`, px]),
    ...['upStairsPx', 'arrivalPx', 'stairsPx'].filter(name => Array.isArray(towerFloor[name]))
      .map(name => [name, towerFloor[name]]),
    ...towerFloor.mobs.flatMap(row => row.spots.map((spot, i) => [`${row.key}[${i}]`, spot])),
    ...(towerFloor.expeditionPx || []).map((px, i) => [`expedition[${i}]`, px]),
  ];
  for (const [name, px] of towerPoints) {
    ok(px[0] >= 0 && px[0] <= towerFloor.imageSize.w && px[1] >= 0 && px[1] <= towerFloor.imageSize.h,
      `${floorKey} ${name} 좌표가 그림 밖이다: ${px}`);
    ok(!G.pointInDungeonWall(G.dungeonFloorPoint(towerFloor, px), floorKey),
      `${floorKey} ${name} 좌표가 석벽 안이다: ${px}`);
  }
  ok(towerFloor.mobs.every(row => !!G.MOB_TYPES[row.key]), `${floorKey} 몹 키가 MOB_TYPES에 모두 있어야 한다`);
}
const towerMobSpots = t1.mobs.flatMap(row => row.spots);
G.DUNGEON_RUNTIME.floorKey = 'T1';
for (let i = 0; i < towerMobSpots.length; i++) for (let j = i + 1; j < towerMobSpots.length; j++) {
  const distance = G.haversine(G.dungeonFloorPoint(t1, towerMobSpots[i]),
    G.dungeonFloorPoint(t1, towerMobSpots[j]));
  ok(distance >= 60,
    `탑 몹 배치가 ${Math.round(distance)}m로 너무 가깝다: ${towerMobSpots[i]}↔${towerMobSpots[j]}`);
}
G.DUNGEON_RUNTIME.floorKey = beforeFloorKey;
ok(!t1.topDrop && t3.topDrop === true && t3.rewardTier === undefined,
  '탑 최상급 드롭은 T1에서 빠지고 꼭대기 T3에만 있어야 한다');
ok(t1.clearNeedsMobs === true && t1.mobs.every(row => row.boss !== true),
  'T1은 도깨비 전멸을 요구하되 왕 몹을 스폰하면 안 된다');
ok(!t2.clearNeedsMobs && t3.clearNeedsMobs === true,
  '통과층 T2에는 전멸 조건이 없고 보상층 T3에만 있어야 한다');
const towerMobs = G.mobPowerProbe('T1');
ok(towerMobs.length === 7 && towerMobs.filter(mob => mob.boss).length === 0
    && towerMobs.every(mob => mob.maxHp === 150 && mob.hp === 150 && mob.power === 1.5),
  `탑던전은 1.5배 던전용 돈깨비 7마리를 스폰해야 한다 (${JSON.stringify(towerMobs)})`);
const tower2Mobs = G.mobPowerProbe('T2');
ok(tower2Mobs.length === 6 && tower2Mobs.every(mob => mob.maxHp === 200 && mob.hp === 200 && mob.power === 2),
  `T2 몹 스폰 체력이 maxHp·hp 모두 2배여야 한다 (${JSON.stringify(tower2Mobs)})`);
const tower3Mobs = G.mobPowerProbe('T3');
ok(tower3Mobs.length === 6 && tower3Mobs.filter(mob => mob.boss).length === 1
    && tower3Mobs.every(mob => mob.maxHp === 260 && mob.hp === 260 && mob.power === 2.6
      && mob.mobH === '130px' && mob.bossH === '130px'),
  `T3 몹은 왕 하나를 포함해 체력이 maxHp·hp 모두 2.6배여야 한다 (${JSON.stringify(tower3Mobs)})`);
const bossRows = Object.entries(G.DUNGEON_FLOORS).flatMap(([floorKey, dungeonFloor]) =>
  (dungeonFloor.mobs || []).filter(row => row.boss === true).map(row => [floorKey, row.key]));
ok(bossRows.length === 1 && bossRows[0][0] === 'T3' && bossRows[0][1] === 'dokkaebi',
  `boss:true는 T3 돈깨비왕 한 자리만 써야 한다 (${JSON.stringify(bossRows)})`);
const topDropFloors = Object.entries(G.DUNGEON_FLOORS).filter(([, dungeonFloor]) => dungeonFloor.topDrop);
ok(topDropFloors.map(([key]) => key).sort().join(',') === 'B4,T3'
    && topDropFloors.every(([, dungeonFloor]) => (dungeonFloor.expeditionPx || []).length > 0),
  '최심층 B4·T3만 원정대가 있는 topDrop 보상층이어야 한다');
ok(b4.goldBox === 'black' && t3.goldBox === 'white'
    && [floor, b2, b3, t1, t2].every(dungeonFloor => dungeonFloor.goldBox === undefined),
  '황금상자 표식은 B4 검은 상자·T3 흰 상자에만 있어야 한다');
ok(b4.goldBoxPx.join(',') === '836,700' && t3.goldBoxPx.join(',') === '560,555'
    && !G.pointInDungeonWall(G.dungeonFloorPoint(b4, b4.goldBoxPx), 'B4')
    && !G.pointInDungeonWall(G.dungeonFloorPoint(t3, t3.goldBoxPx), 'T3'),
  '황금상자 실측 좌표가 바뀌거나 벽 안이면 접근할 수 없다');
{
  const reward = GOLD.rewardProbe();
  ok(reward.afterBlack === 1 && reward.afterBlackAgain === 1
      && reward.afterWhite === 2 && reward.afterWhiteAgain === 2,
    `황금환약은 지하던전 한 번·탑던전 한 번만 지급돼야 한다 (${JSON.stringify(reward)})`);
  ok(Object.keys(reward.progress).sort().join(',') === 'goldbox_tower,goldbox_underground'
      && reward.progress.goldbox_underground === true && reward.progress.goldbox_tower === true,
    `황금환약 회수 기록은 층별이 아니라 지하·탑 두 계열이어야 한다 (${JSON.stringify(reward.progress)})`);
  ok(!reward.fullAttemptRecorded && reward.logs.some(line => line.includes('더 지닐 수 없습니다')),
    `환약 가방이 가득 찼을 때는 회수로 기록하지 않아야 한다 (${JSON.stringify(reward)})`);
  ok(reward.equipmentGrants === 5 && reward.buffGrants === 5,
    `환약을 회수한 뒤에도 최심층 장비·버프 파밍은 반복돼야 한다 (${JSON.stringify(reward)})`);
  ok(reward.logs.some(line => line.includes('🖤 지하 4층 최심부 황금상자'))
      && reward.logs.some(line => line.includes('🤍 탑던전 3층 최심부 황금상자')),
    `검은·흰 황금상자 획득 안내가 빠졌다 (${JSON.stringify(reward.logs)})`);
  ok(reward.floats.includes('🖤 황금상자!') && reward.floats.includes('🤍 황금상자!'),
    `최심부 황금상자 화면 문구가 빠졌다 (${JSON.stringify(reward.floats)})`);
}
for (const floorKey of ['T1', 'T3']) {
  const towerForWei = G.towerExpeditionProbe('wei', floorKey);
  const towerForJin = G.towerExpeditionProbe('jin', floorKey);
  ok(towerForWei.length === G.TUNE.TOWER_EXPEDITION_COUNT
      && towerForWei.every(e => e.kingdom === 'jin' && e.name === '세뇌된 대치군'
        && e.troops === Math.round(G.TUNE.ROAM_ENEMY_TROOPS * G.TUNE.TOWER_EXPEDITION_STRENGTH_MUL)),
    `${floorKey}에서 반포 플레이어에게는 대치 세뇌군만 나와야 한다 (${JSON.stringify(towerForWei)})`);
  ok(towerForJin.length === G.TUNE.TOWER_EXPEDITION_COUNT
      && towerForJin.every(e => e.kingdom !== 'jin'),
    `${floorKey}에서 대치 플레이어에게 자기 국 세뇌군이 나오면 안 된다 (${JSON.stringify(towerForJin)})`);
}
const dungeonMobSheets = {
  dokkaebi: ['', 'fat', 'red'],
  gangsi: ['', 'fat', 'red'],
  skeleton: ['', 'axe', 'bow'],
};
for (const [key, variants] of Object.entries(dungeonMobSheets)) {
  const type = G.MOB_TYPES[key];
  ok(type && type.sheet && JSON.stringify(Array.from(type.sheet.vars)) === JSON.stringify(variants)
      && JSON.stringify(Array.from(type.sheet.atk)) === JSON.stringify(variants),
    `${key} 기본형·변형 2종의 걷기·공격 목록이 맞아야 한다`);
  const htmlRows = G.dungeonMobSheetHtml(key);
  variants.forEach((variant, index) => {
    const stem = [variant, key].filter(Boolean).join('_');
    const walkRel = `img/sheet/mob/${key}/${stem}_walking_sheet_A.png`;
    const atkRel = `img/sheet/mob/${key}/${stem}_atk_sheet_A.png`;
    ok(htmlRows[index] && htmlRows[index].includes(walkRel) && htmlRows[index].includes(atkRel),
      `${stem} 걷기·공격 시트가 런타임 URL에 배선돼야 한다`);
    const walkFile = path.join(ROOT, ...walkRel.split('/'));
    const atkFile = path.join(ROOT, ...atkRel.split('/'));
    ok(fs.existsSync(walkFile) && pngSize(walkFile).join('x') === '2720x270'
        && fs.existsSync(atkFile) && pngSize(atkFile).join('x') === '1360x270',
      `${stem} 시트가 걷기 8칸·공격 4칸 규격이어야 한다`);
  });
}
/* 2026-08-23 — 새 도깨비 6종. 폴더는 돈깨비와 같고(fam) 규격은 거대 규격 442×351 이다. */
const bigDokkaebiSheets = {
  dokkaebi_earth: 'big_earth', dokkaebi_pot: 'big_pot', dokkaebi_ice: 'big_ice',
  dokkaebi_fat: 'big_fat', dokkaebi_sage: 'big_sage', dokkaebi_general: 'big_general',
};
for (const [key, variant] of Object.entries(bigDokkaebiSheets)) {
  const type = G.MOB_TYPES[key];
  ok(type && type.kind === 'monster' && type.noBoss === true
      && type.sheet && type.sheet.fam === 'dokkaebi'
      && type.sheet.optional === true
      && JSON.stringify(Array.from(type.sheet.vars)) === JSON.stringify([variant])
      && JSON.stringify(Array.from(type.sheet.atk)) === JSON.stringify([variant]),
    `${key}는 돈깨비 폴더의 ${variant} 선택 시트 하나만 쓰는 우두머리 없는 몬스터여야 한다`);
  for (const [act, spec] of [['walking', '3536x351'], ['atk', '1768x351']]) {
    const rel = `img/sheet/mob/dokkaebi/${variant}_dokkaebi_${act}_sheet_A.png`;
    const file = path.join(ROOT, ...rel.split('/'));
    ok(!fs.existsSync(file) ? type.sheet.optional === true : pngSize(file).join('x') === spec,
      `${rel} 이 있으면 거대 규격 ${spec} 이어야 하고, 없으면 선택 자산이어야 한다`);
  }
}
const sheetFallback = G.mobSheetFallbackProbe();
ok(sheetFallback.spriteHidden && !sheetFallback.fallbackHidden,
  `선택 시트 404에서 이모지 폴백이 안 보인다 (${JSON.stringify(sheetFallback)})`);
/* 2026-08-23 — 에셋 툴의 [설치] 버튼은 새 도깨비 6종을 돈깨비 '변종'으로 보고
 * 이 항목을 다시 쓴다(pipeline/wire.py wire_mob). 그때 vars 가 9개로 늘고
 * boss:['big'] 이 []로 지워져 돈깨비왕이 수행원 그림을 쓰게 된다 — 404 가 안 나서
 * 눈으로는 못 잡는다. 설치 뒤에는 이 항목을 원래대로 되돌릴 것. */
const dokkaebiSheet = G.MOB_TYPES.dokkaebi.sheet;
ok(JSON.stringify(Array.from(dokkaebiSheet.boss)) === JSON.stringify(['big'])
    && JSON.stringify(Array.from(dokkaebiSheet.bossAtk)) === JSON.stringify(['big']),
  `돈깨비왕 전용 시트 목록이 비면 왕이 수행원 그림을 쓴다 (${JSON.stringify(dokkaebiSheet)})`);
ok(Object.values(bigDokkaebiSheets).every(v => !dokkaebiSheet.vars.includes(v)),
  `새 도깨비 6종이 돈깨비 변종 목록에 섞이면 층별 배치가 무작위로 흐트러진다 (${JSON.stringify(dokkaebiSheet.vars)})`);
/* 2026-08-25 — js/raid.js 가 수도 순찰 수행원을 sheetVariant:'big' 으로 강제한다.
 * 이 경로는 소스에 문자열로 없어(fam+변종을 런타임에 이어 붙인다) 파일명 grep 으로는
 * 참조 0건으로 보인다 — 실제로 2026-08-25 에 '안 쓰는 그림'으로 지워져 수행원 8명이
 * 통째로 투명해졌다. dokkaebi.sheet 에는 optional 이 없어 이모지 폴백도 못 한다. */
for (const act of ['walking', 'atk']) {
  const rel = `img/sheet/mob/dokkaebi/big_dokkaebi_${act}_sheet_A.png`;
  ok(fs.existsSync(path.join(ROOT, ...rel.split('/'))),
    `${rel} 은 raid.js 가 sheetVariant:'big' 으로 강제해 쓰는 파일이라 지우면 수행원이 투명해진다`);
}
ok((t1.mobs || []).filter(row => row.key === 'dokkaebi').every(row => !row.boss),
  'T1 돈깨비 목록에 왕 몹이 들어가면 안 된다');

const html = readSrc(path.join(ROOT, 'index.html'));
const css = readSrc(path.join(ROOT, 'style.css'));
const dataSource = readSrc(path.join(ROOT, 'js/data.js'));
const loopSource = readSrc(path.join(ROOT, 'js/loop.js'));
const appSource = readSrc(path.join(ROOT, 'js/app.js'));
const dungeonSource = readSrc(path.join(ROOT, 'js/dungeon.js'));
const territorySource = readSrc(path.join(ROOT, 'js/territory.js'));
const questsSource = readSrc(path.join(ROOT, 'js/quests.js'));
const mobSource = readSrc(path.join(ROOT, 'js/mob.js'));
const serverSource = readSrc(path.join(ROOT, 'server.js'));
const wasdSource = readSrc(path.join(ROOT, 'js/wasd_move.js'));
const sitesLairsSource = readSrc(path.join(ROOT, 'js/sites_lairs.js'));
ok(html.includes('id="dungeon-confirm"') && html.includes('id="dungeon-confirm-body"')
    && html.includes('id="dungeon-confirm-note"') && html.includes('id="dungeon-blackout"'),
  '층별 문구를 바꾸는 확인창과 암전 요소가 있어야 한다');
ok(html.includes('style.css?v=20260826-goldbox3x')
    && html.includes('js/dungeon.js?v=20260826-goldbox1'),
  '탑 입구 랜드마크 스타일·동적 배치 캐시버스터 배선이 있어야 한다');
ok(html.includes('js/wasd_move.js?v=20260826-toheo1'),
  '던전 줌·이동 변경 스크립트의 캐시버스터가 갱신돼야 한다');
ok(html.includes('tune_defaults.js?v=20260826-siege1'),
  '밸런스 기본값 캐시버스터가 갱신돼야 한다');
ok(html.includes('js/data.js?v=20260826-goldbox1'),
  '장군 이름 데이터 캐시버스터가 갱신돼야 한다');
ok(html.includes('js/audio.js?v=20260826-hitfeel1')
  && html.includes('js/mob.js?v=20260826-goldpill1')
  && html.includes('js/territory.js?v=20260826-sfx1')
  && html.includes('js/preheat.js?v=20260826-preheat3')
  && html.includes('js/loop.js?v=20260826-siege1')
    && html.includes('js/quests.js?v=20260826-sfx1'),
  '던전 좌표·몹 피해·벽 판정 스크립트의 캐시버스터가 함께 갱신돼야 한다');
ok(serverSource.includes("'.webp': 'image/webp'"), '던전 WebP 지도를 정적 서버가 올바른 MIME으로 서빙해야 한다');
ok(serverSource.includes("'.pbf': 'application/vnd.mapbox-vector-tile'"),
  '대체지도 PBF 타일을 로컬 서버가 404로 막는다');
ok(mobSource.includes('(TUNE.MOB_HUNT_RADIUS || 60) * 0.5')
    && mobSource.includes('dokkaebiRaidCombatTarget')
    && mobSource.includes('mob.chaseSlot = null'),
  '몹 추격 산개는 교전 반경 절반 상한·편대 대형 보존·귀환 슬롯 초기화를 지켜야 한다');
ok(G.TUNE.MOB_CHASE_SPREAD_M === 30
    && G.TUNE.MOB_HUNT_RADIUS === 60
    && G.TUNE.DOKKAEBI_RAID_COMBAT_GAP_M === 50,
  '추격 산개만 30m 상한까지 넓히고 교전 거리·편대 전투 간격은 유지해야 한다');
ok(html.includes('id="cavalry-test-row" class="menu-row hidden"') && html.includes('id="cavalry-test-btn"')
    && html.includes('js/app.js?v=20260826-siege1')
    && dataSource.includes('const TEST_CAVALRY_BUTTON = false;')
    && appSource.includes('function activateCavalrySkillTest()')
    && appSource.includes('player.rankIdx = RANKS.length - 1')
    && appSource.includes('player.mounted = true')
    && appSource.includes('player.skill4ReadyAt = 0'),
  '설정창 임시 기병 테스트는 숨겨 두되 복구용 만렙 전직·스킬 초기화 배선은 남아야 한다');
ok(wasdSource.includes("typeof dungeonPlayerMoveMul === 'function'")
  && wasdSource.includes('player.tickVel(dt * timescale * dungeonMul)'),
  '던전 이동 보정이 WASD 위치 적분에 실제로 연결돼야 한다');
ok(dungeonSource.includes("classList.add('dungeon-player')")
  && dungeonSource.includes("classList.add('dungeon-mob')"),
  '지상과 같은 좌표에서 던전 플레이어·몹을 구분하는 클래스가 필요하다');
ok(dungeonSource.includes('function changeDungeonFloor(toKey)')
    && dungeonSource.includes("action: { kind: 'descend'")
    && dungeonSource.includes('DUNGEON_RUNTIME.upStairMarker'),
  'B1·B2 아래·위 계단 전환이 확인창과 마커에 연결돼야 한다');
ok((dungeonSource.match(/element: box, anchor: 'bottom'/g) || []).length === 1
    && dungeonSource.includes("box.className = 'dungeon-goldbox'")
    && dungeonSource.includes("box.innerHTML = '<img alt=\"\"><small></small>'"),
  '황금상자 마커는 장식용 div 하나만 만들고 층마다 재사용해야 한다');
ok(/DUNGEON_RUNTIME\.cleared = true;\s*dungeonOpenGoldBox\(\);\s*if \(floor\.topDrop\)/.test(dungeonSource),
  '층 전멸 판정 직후 황금상자가 열리고 보상이 지급돼야 한다');
ok(dungeonSource.includes('[dungeon] 전환 거부: 이미 다른 전환이 진행 중입니다')
    && dungeonSource.includes('[dungeon] 층 전환 거부: 던전 비활성 또는 플레이어 없음')
    && dungeonSource.includes('[dungeon] 층 전환 거부: 목적층·현재층 오류 또는 같은 층 요청')
    && dungeonSource.includes('[dungeon] up 거부: 현재 층 또는 위층 연결 정보가 없습니다'),
  '위층 전환의 이른 반환이 다시 침묵하면 원인 진단을 할 수 없다');
ok(/body\.in-dungeon \.dungeon-inside-exit, body\.in-dungeon \.dungeon-stairs\s*\{[\s\S]{0,600}z-index:\s*700\s*!important;/.test(css),
  'MapLibre 인라인 z-index 때문에 좁은 화면 HUD(z 620)가 던전 계단·출구 클릭을 가로챈다');
/* 2026-08-23 — 안내표가 몹(--mob-h 72px)보다 작아 안 읽혔다. 되돌아가는 것을 막는다. */
{
  const signWidth = css.match(/--dungeon-sign-w:\s*(\d+)px/);
  ok(signWidth && Number(signWidth[1]) >= 100,
    '계단 안내표 최소폭이 100px 미만이면 다시 안 읽힌다');
  ok(/\.dungeon-inside-exit small, \.dungeon-stairs small \{[^}]*font-size:\s*var\(--fs-sm\)/.test(css),
    '안내표 라벨이 본문 글씨 토큰보다 작아지면 다시 안 읽힌다');
}
ok(!/body\.in-dungeon \.dungeon-stairs \{[^}]*\bwidth:\s*\d+px/.test(css),
  '고정 폭이 남으면 긴 층 이름이 상자 밖으로 삐져나간다');
ok(/element: stair, anchor: 'bottom'/.test(dungeonSource)
    && /element: up, anchor: 'bottom'/.test(dungeonSource),
  '계단 안내표는 계단 좌표를 덮지 않고 그 위에 서야 한다');
{
  const goldBoxRule = css.match(/body\.in-dungeon \.dungeon-goldbox \{([^}]*)\}/);
  ok(css.includes(':not(.dungeon-goldbox)') && goldBoxRule
      && /pointer-events:\s*none/.test(goldBoxRule[1])
      && /z-index:\s*700\s*!important/.test(goldBoxRule[1]),
    '황금상자는 던전 마커 화이트리스트에 들고 지도 클릭을 막지 않아야 한다');
  ok(goldBoxRule && !/\btransform\s*:/.test(goldBoxRule[1]),
    'MapLibre 위치를 깨뜨리는 transform을 황금상자 마커 루트에 걸면 안 된다');
  ok(/body\.in-dungeon \.dungeon-goldbox img \{[^}]*width:\s*252px/.test(css),
    '황금상자 그림은 기존 84px의 3배인 252px를 유지해야 한다');
}
ok(mobSource.includes("mobDmg(mob.type, mob.kind) * (mob.dungeonPowerMul || 1)"),
  'B2 몹 물기 피해가 층 배수를 적용하고 B1 기본값 1을 보존해야 한다');
ok(mobSource.includes("mobTune('DUNGEON_MOB_SPEED_MUL', 1)")
    && mobSource.includes('TUNE.MOB_SPEED_MUL * arenaMul * gdt')
    && mobSource.includes('TUNE.MOB_CHASE_SPEED_MUL * arenaMul * gdt'),
  '던전 안 몹의 배회·추격 속도에 전용 배수와 부모판 폴백 1이 연결돼야 한다');
ok(territorySource.indexOf("id: 'dungeon-blackout-layer'")
    < territorySource.indexOf("id: layerId, type: 'raster'"),
  '던전 지상 차폐 레이어는 층 래스터보다 먼저 추가돼야 한다');
ok(dungeonSource.includes("map.setLayoutProperty('dungeon-blackout-layer', 'visibility', visible ? 'visible' : 'none')"),
  '던전 입퇴장 때 지상 차폐 레이어를 함께 켜고 끄지 않는다');
ok(dungeonSource.includes("['dead', 'retreat', 'ferry'].includes(player.state)"),
  '사망·퇴각·도하 중 던전 입장을 차단하지 않는다');
ok(dungeonSource.includes("typeof gamePaused !== 'undefined' && gamePaused")
  && dungeonSource.includes("(DUNGEON_ENTRANCES[gateKey] || {}).name || '입구'"),
  '일시정지 중 던전 검사 중단 또는 잘못된 게이트 키 방어가 없다');
// 지침06 ⑧ — 공성과 던전은 서로를 막아야 한다
ok(dungeonSource.includes("typeof siegeTravelActive === 'function' && siegeTravelActive()"),
  '공성 중 던전 입장을 막는 가드가 없다');
ok(questsSource.includes("typeof dungeonActive === 'function' && dungeonActive()"),
  '던전 안에서 공성 시작을 막는 가드가 없다');
// 지침12 ③ — 고정 입구 네 개이므로 옮기는 함수와 호출은 없어야 한다.
ok(!dungeonSource.includes('dungeonPlaceTowerGate')
    && !loopSource.includes('dungeonPlaceTowerGate'),
  '탑 입구를 옮기던 옛 코드가 남아 있다');
// 지침12 ④ — 시작·엔딩 안내는 내 국 탑을 표에서 골라야 한다.
ok(questsSource.includes('towerGateOf(playerKingdom)')
    && !questsSource.includes('TOWER_GATE')
    && !/반포동|압구정동|잠실동|대치동/.test(questsSource),
  '탑 안내가 내 국 탑을 안 가리키거나 동 이름을 하드코딩했다');
// 지침12 ⑤ — 이름은 한 줄에서 바꾸고, 네 탑만 랜드마크 규격을 공유한다.
ok(dataSource.includes("const TOWER_NAME = '탑던전';")
    && dataSource.includes('name: `${spot.name} 입구`'),
  '탑 입구별 이름과 공용 층 이름이 분리되지 않았다');
ok(Object.values(G.TOWER_GATES).every(gate => gate.landmark === true && gate.icon === '🗼')
    && Object.values(G.TOWER_GATES).every(gate => gate.place === gate.gu)
    && dungeonSource.includes("gate.landmark ? ' landmark-gate' : ''")
    && css.includes('.dungeon-gate.landmark-gate .dungeon-gate-art'),
  '탑 입구 랜드마크 표식·아이콘·내부 아트 스타일 연결이 없다');
ok(dungeonSource.includes("${gate.name}${gate.place ? ` (${gate.place})` : ''}"),
  '던전 툴팁이 밈 이름 뒤의 실제 지명을 잃었다');
// 지침12 ⑥ — T1 내부 상자는 입구가 아니라 잠실 고정 앵커에서 계산해야 한다.
ok(dataSource.includes('const TOWER_T1_ANCHOR = [127.09400, 37.51080];')
    && dataSource.includes('TOWER_T1_ANCHOR[0] - halfW')
    && !/TOWER_T1_BBOX[\s\S]{0,400}TOWER_GATE/.test(dataSource),
  '탑 내부 지도 상자가 아직 게이트 좌표를 물고 있다');
ok(Math.abs(G.TOWER_T1_BBOX.west - (G.TOWER_T1_ANCHOR[0]
    - (G.TOWER_T1_BBOX.east - G.TOWER_T1_BBOX.west) / 2)) < 1e-9,
  '탑 내부 상자가 잠실 앵커 중심이 아니다');
// 지침11 ⑥ — 탑 입구는 줌 상한 없이 건물 곡선을 따르고, 최대 줌아웃에서만 하한 0.5를 둔다.
ok(css.includes('transform: scale(max(var(--bs, 1), .5));'),
  '탑 입구 스케일이 상한 없는 하한 0.5 형태가 아니다');
ok(!/landmark-gate[\s\S]{0,300}clamp\(/.test(css),
  '탑 입구에 clamp 상한이 남아 있다');
// 지침11 ⑦·⑧ — 지하던전 문 기본 곡선과 탑 기준 크기는 유지한다.
ok(css.includes('transform: scale(clamp(.75, var(--bs, 1), 1.5));'),
  '지하던전 문 기본 스케일까지 바뀌었다');
ok(css.includes('width: 150px; height: 184px;'), '탑 입구 기준 크기가 바뀌었다');
ok(css.includes('body.in-dungeon .maplibregl-marker:not(.dungeon-player)')
  && css.includes(':not(.dungeon-mob)') && css.includes(':not(.dungeon-expedition)'),
  '던전 안에서는 같은 좌표의 지상 마커를 숨겨야 한다');
ok(loopSource.includes("typeof dungeonRevivalTarget === 'function'")
  && loopSource.includes("typeof finishDungeonFailureRevival === 'function'"),
  '게임오버와 던전 실패 배출이 양방향으로 연결돼야 한다');
const surfaceBlock = /if \(!dungeon\) \{([\s\S]*?)\r?\n  \}\r?\n  \/\/ 2026-08-19/.exec(loopSource);
ok(surfaceBlock && ['tickAI(', 'tickCapture(', 'tickItems(', 'tickGarrison(', 'tickPatrol(', 'tickHero(',
  'tickSages(', 'tickSites('].every(call => surfaceBlock[1].includes(call))
  && loopSource.includes("if (dungeon && typeof tickDungeonMobsOnly === 'function') tickDungeonMobsOnly(gdt, dt);")
  && loopSource.indexOf('tickMobs(gdt, dt)') > loopSource.indexOf(surfaceBlock[0]),
  '던전 중에는 지상 시스템만 멈추고 몹 이동·전투 틱은 계속 돌아야 한다');
ok(sitesLairsSource.includes("if (typeof dungeonActive === 'function' && dungeonActive()) return null;"),
  '던전 중 지상 몹 보충 훅이 null로 보류해야 한다');
ok(appSource.indexOf("runInitStep('⑥ initDungeon'") < appSource.indexOf("runInitStepAsync('④ loadKingdomLayers'")
  && appSource.indexOf("runInitStep('⑥ initDungeon'") < appSource.indexOf("runInitStep('⑤ initSites'"),
  '던전 초기화가 지상 레이어·사이트보다 먼저 독립 실행돼야 한다');
ok(appSource.includes("map.on('styledata'") && appSource.includes('restoreDungeonRasterLayers()'),
  '스타일 교체 뒤 던전 래스터 복구 훅이 있어야 한다');
ok((dungeonSource.match(/clearMobs\(\)/g) || []).length === 1
  && !dungeonSource.includes('player.weaponTier = floor.rewardTier'),
  '전체 몹 삭제는 리셋 한 곳에만 남고 B1 보상은 지급이 아닌 개방이어야 한다');
ok(dataSource.includes("name: '의세의 권 던전'")
    && dataSource.includes("place: '성내유수지'"),
  '잠실 지하던전의 밈 이름과 실제 지명이 함께 있어야 한다');

G.blackoutFailureProbe().then(result => {
  ok(result.result === false && !result.transitioning && !result.active && result.hidden,
    `전환 예외 뒤 암전과 잠금이 반드시 풀려야 한다 (${JSON.stringify(result)})`);
  console.log(`\n던전 B1·B2·B3·B4·T1·T2·T3 — 입구 8곳 · 벽 ${G.DUNGEON_WALL_RINGS.length}개 · 검사 ${pass + fails.length}건`);
  if (fails.length) {
    console.log(`\n❌ ${fails.length}건 실패\n`);
    for (const f of fails) console.log('  · ' + f);
    process.exitCode = 1;
    return;
  }
  console.log('🎉 통과 — 입구·층 이동·벽·몹 배수·세뇌군·전환 복구·자산 계약 정상\n');
}).catch(error => { console.error(error); process.exitCode = 1; });
