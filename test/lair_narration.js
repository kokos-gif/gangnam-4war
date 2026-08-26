#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const vm = require('vm');
const { loadGameJoined, LAIR_FILES, ITEM_FILES, ROOT } = require('./_load.js');

let pass = 0;
const fails = [];
function ok(cond, msg) { if (cond) pass++; else fails.push(msg); }
function count(xs, pred) { return xs.filter(pred).length; }

const G = loadGameJoined(LAIR_FILES, `({
  TUNE, RANKS, DONG_CENTER, STABLE_POS, MOB_TYPES, MOB_TALK_LINES, GU_OFFICE, MOB_PARK_HABITATS, MOB_LAIR_BLUEPRINTS, MOB_LAIRS, mobLairPoint, mobLairLife,
  mobIconHTML, mobRegionalSpreadMul, mobSpawnRangeAt,
  bossItemTierFromRoll, normalMobItemDropRate, normalMobItemTier,
  playerAtMaxRank, playerCanAttackMob, dokkaebiRaidTopItemDrop,
  mobTalkRandomProbe: () => {
    const oldRandom = Math.random;
    const mob = { key: 'deserter' };
    const rolls = [0.6, 0.6, 0.1];
    let cursor = 0;
    try {
      Math.random = () => rolls[cursor++];
      return [mobTalkLineFor(mob), mobTalkLineFor(mob), mobTalkLineFor(mob)];
    } finally {
      Math.random = oldRandom;
    }
  },
  dropRateAtStreak: (mob, count) => {
    killStreakState.count = count;
    const rate = normalMobItemDropRate(mob);
    clearKillStreakCurrent();
    return rate;
  },
  lairFarFromCastle, mobInFight, banditFightActive, killMobByHero, heroMobThreat, heroHuntMob,
  guAt, nearHanRiver, haversine, mobPointInWater, mobParkSpawnPoint, requestNpcNarration, tickNpcNarration, destroyMobLair, tickMobLairs,
  continuousRaidCandidate, continuousRaidGroupSize, fixedMobSpawnReady,
  DOKKAEBI_RAID_KINGDOMS, OUTSKIRT_RING, dokkaebiRaidRoute, outskirtRaidRoute,
  dokkaebiRaidAnchor, dokkaebiRaidState,
  fixedSpawnRetryProbe: () => {
    mobFixedSpawnRetryAt = Object.create(null);
    noteFixedMobSpawnResult('frog', null, 100);
    const retryAt = 100 + TUNE.MOB_FIXED_SPAWN_RETRY_MS;
    const waiting = !fixedMobSpawnReady('frog', retryAt - 1);
    const ready = fixedMobSpawnReady('frog', retryAt);
    noteFixedMobSpawnResult('frog', { key: 'frog' }, retryAt);
    return { waiting, ready, cleared: fixedMobSpawnReady('frog', 0) };
  },
  underfilledRaidProbe: () => {
    const start = DONG_CENTER['대치동'].slice();
    player = { pos: start.slice(), state: 'idle', type: 'inf', gold: 0 };
    playerKingdom = 'jin';
    const make = (key, meters) => ({
      key, type: MOB_TYPES[key], kind: 'beast', boss: false, dead: false, aggro: false,
      pos: offsetPoint(start, meters, 0), home: offsetPoint(start, meters, 0), target: null,
    });
    mobs = [make('rat', 250), make('bee', 600)];
    gameTime = 200;
    resetContinuousRaid(0);
    continuousRaidState.phase = 'warning';
    continuousRaidState.launchAt = gameTime;
    const launched = continuousRaidLaunch();
    const result = { launched, phase: continuousRaidState.phase,
      count: continuousRaidState.members.size, retryAt: continuousRaidState.launchAt, now: gameTime };
    resetContinuousRaid(gameTime);
    return result;
  },
  raidProbe: () => {
    const start = DONG_CENTER['대치동'].slice();
    const oldRandom = Math.random;
    Math.random = () => 0;
    try {
      player = { pos: start.slice(), state: 'idle', type: 'inf', gold: 0 };
      playerKingdom = 'jin';
      const make = (key, meters, bearing) => ({
        key, type: MOB_TYPES[key], kind: 'beast', boss: false, dead: false, aggro: false,
        pos: offsetPoint(start, meters, bearing), home: offsetPoint(start, meters, bearing), target: null,
      });
      mobs = [make('rat', 250, 0), make('frog', 300, 90), make('bee', 650, 180),
        make('leopard', 800, 270), { ...make('wolf', 500, 45), type: MOB_TYPES.wolf }];
      gameTime = 100;
      resetContinuousRaid(0);
      tickContinuousRaid();
      const warned = continuousRaidState.phase === 'warning'
        && continuousRaidState.launchAt === gameTime + TUNE.CONTINUOUS_RAID_WARNING_SEC;
      gameTime = continuousRaidState.launchAt;
      tickContinuousRaid();
      const members = Array.from(continuousRaidState.members);
      const launched = continuousRaidState.phase === 'active'
        && members.length === TUNE.CONTINUOUS_RAID_GROUP_MIN
        && members.every(m => m.aggro && m.continuousRaidId && m.type.spawnRing <= 2);
      for (const mob of members) continuousRaidMobDefeated(mob);
      return { warned, launched, cooldown: continuousRaidState.phase === 'cooldown',
        cooldownUntil: continuousRaidState.cooldownUntil, now: gameTime };
    } finally {
      Math.random = oldRandom;
      resetContinuousRaid(gameTime);
    }
  },
  dokkaebiPatrolProbe: () => {
    const start = DONG_CENTER['대치동'].slice();
    const oldRandom = Math.random;
    Math.random = () => 0.25;
    try {
      player = { pos: start.slice(), state: 'idle', type: 'inf' };
      playerKingdom = 'jin';
      gameTime = 300;
      // 앞선 습격 probe의 가짜 몹에는 Marker가 없다. 실제 생성 probe를 시작하기 전에 장부만 비운다.
      mobs = []; mobRespawn = []; mobTarget = null;
      resetDokkaebiRaidPatrol();
      tickDokkaebiRaidPatrol();
      const allTeams = Array.from(dokkaebiRaidState.teams.values());
      const teams = allTeams.filter(team => team.kind === 'capital');
      const outskirtTeams = allTeams.filter(team => team.kind === 'outskirt');
      const members = teams.flatMap(team => Array.from(team.members));
      const outskirtMembers = outskirtTeams.flatMap(team => Array.from(team.members));
      const routeCoversFour = teams.every(team => team.route.length === 4
        && new Set(team.route).size === 4
        && team.route.every(k => DOKKAEBI_RAID_KINGDOMS.includes(k)));
      const distinctStarts = new Set(teams.map(team => team.route[0])).size === teams.length;
      const composition = teams.every(team => {
        const xs = Array.from(team.members);
        const escorts = Math.max(0, Math.floor(TUNE.DOKKAEBI_RAID_ESCORTS));
        return xs.length === 1 + escorts
          && xs.filter(m => m.boss && m.dokkaebiRaidRole === 'boss').length === 1
          && xs.filter(m => !m.boss && m.dokkaebiRaidRole === 'escort').length === escorts;
      });
      const patrolSpread = teams.every(team => {
        const xs = Array.from(team.members);
        const boss = xs.find(m => m.dokkaebiRaidRole === 'boss');
        return boss && xs.filter(m => m.dokkaebiRaidRole === 'escort')
          .every(m => haversine(boss.pos, m.pos) >= TUNE.DOKKAEBI_RAID_FORMATION_GAP_M - 1);
      });
      const roleScale = members.every(m => m.dokkaebiRaidRole === 'boss'
        ? m.dokkaebiRaidScale === 1
        : m.dokkaebiRaidScale === TUNE.DOKKAEBI_RAID_ESCORT_SCALE);
      const overallScale = members.every(m => m.dokkaebiRaidOverallScale === TUNE.DOKKAEBI_RAID_SIZE_MUL);
      const grouped = members.length > 0 && teams.every(team => {
        const xs = Array.from(team.members);
        return dokkaebiRaidEngageTeam(xs[0]) && xs.every(m => m.aggro && m.target !== null);
      });
      const combatSpread = teams.every(team => Array.from(team.members)
        .filter(m => m.dokkaebiRaidRole === 'escort')
        .every(m => Math.abs(haversine(player.pos, m.target)
          - TUNE.DOKKAEBI_RAID_COMBAT_GAP_M) < 1));
      const fieldSheets = members.every(m => {
        const html = m.el && m.el.innerHTML ? m.el.innerHTML : '';
        return m.dokkaebiRaidRole === 'boss'
          ? html.includes('boss_big_dokkaebi_walking_sheet_A.png')
          : html.includes('/big_dokkaebi_walking_sheet_A.png') && !html.includes('boss_big_dokkaebi');
      });
      const dungeonLookExcluded = members.every(m => !/--mob-(?:boss-)?h:|--mob-walk:|--mob-atk-k:/.test(m.el.innerHTML));
      const ringKeys = OUTSKIRT_RING.map(a => a.key);
      const outskirtRoutes = outskirtTeams.every(team => {
        const at = ringKeys.indexOf(team.route[0]);
        return at >= 0 && team.route.length === ringKeys.length
          && team.route.every((key, i) => key === ringKeys[(at + i) % ringKeys.length]);
      });
      const outskirtStarts = outskirtTeams.map(team => team.route[0]);
      const outskirtAnchors = OUTSKIRT_RING.every(a => haversine(dokkaebiRaidAnchor(a.key), a.pos) < 1);
      const outskirtComposition = outskirtTeams.every(team => {
        const xs = Array.from(team.members);
        const byKey = new Map(xs.map(m => [m.key, m]));
        return xs.length === 3
          && [...byKey.keys()].sort().join(',') === 'dokkaebi_general,dokkaebi_ice,dokkaebi_sage'
          && byKey.get('dokkaebi_general').dokkaebiRaidRole === 'boss'
          && byKey.get('dokkaebi_sage').dokkaebiRaidRole === 'escort'
          && byKey.get('dokkaebi_ice').dokkaebiRaidRole === 'escort';
      });
      const outskirtPower = outskirtMembers.every(m => m.dungeonPowerMul === TUNE.OUTSKIRT_RAID_POWER_MUL
        && m.hp === m.maxHp);
      const outskirtScale = outskirtMembers.every(m => m.dokkaebiRaidOverallScale === TUNE.OUTSKIRT_RAID_SIZE_MUL);
      const outskirtNames = outskirtMembers.every(m => !m.boss && typeof m.name === 'string' && m.name.length > 0);
      const outskirtGrouped = outskirtTeams.every(team => {
        const xs = Array.from(team.members);
        return dokkaebiRaidEngageTeam(xs[0]) && xs.every(m => m.aggro && m.target !== null);
      });
      return { teamCount: teams.length, memberCount: members.length, composition, routeCoversFour, distinctStarts,
        wuCapitalDistance: haversine(dokkaebiRaidAnchor('wu'), DONG_CENTER[KINGDOMS.wu.capital]),
        grouped, patrolSpread, combatSpread, roleScale, overallScale, fieldSheets, dungeonLookExcluded,
        outskirtTeamCount: outskirtTeams.length, outskirtMemberCount: outskirtMembers.length,
        outskirtRoutes, outskirtStarts, outskirtAnchors, outskirtComposition, outskirtPower, outskirtScale,
        outskirtNames, outskirtGrouped,
        noGenericRespawn: members.every(m => m.noGenericRespawn),
        bossStronger: members.filter(m => m.boss).every(b => members.filter(m => !m.boss)
          .every(e => b.maxHp > e.maxHp)) };
    } finally {
      Math.random = oldRandom;
      clearMobs();
    }
  },
  ringProbe: name => {
    const start = DONG_CENTER[name].slice();
    const oldRandom = Math.random;
    Math.random = () => 0.5;
    const spawnOne = key => {
      player = { pos: start.slice(), state: 'idle', type: 'inf' };
      clearMobs();
      const mob = spawnMob('beast', key);
      return mob && { key: mob.key, pos: mob.pos.slice(), aggro: mob.aggro };
    };
    try {
      const rat = spawnOne('rat');
      const frog = spawnOne('frog');
      const snake = spawnOne('snake');
      const bee = spawnOne('bee');
      const leopard = spawnOne('leopard');
      const generic = spawnOne(null);
      return { start, rat, frog, snake, bee, leopard, generic,
        frogNearWater: !!frog && nearHanRiver(frog.pos),
        frogInWater: !!frog && mobPointInWater(frog.pos) };
    } finally {
      Math.random = oldRandom;
    }
  },
  parkPopulationProbe: name => {
    const start = DONG_CENTER[name].slice();
    player = { pos: start.slice(), state: 'idle', type: 'inf' };
    clearMobs();
    for (let i = 0; i < TUNE.MOB_RAT_COUNT; i++) spawnMob('beast', 'rat');
    for (let i = 0; i < TUNE.MOB_SNAKE_COUNT; i++) spawnMob('beast', 'snake');
    const residents = mobs.filter(m => m.key === 'rat' || m.key === 'snake');
    return residents.map(m => ({ key: m.key, pos: m.pos.slice(),
      parkDistance: Math.min(...MOB_PARK_HABITATS.map(park => haversine(park.pos, m.pos))) }));
  },
  passiveProbe: () => {
    const start = DONG_CENTER['대치동'].slice();
    const oldRandom = Math.random;
    Math.random = () => 0.5;
    try {
      player = {
        pos: start.slice(), state: 'idle', type: 'inf', atkSpeedMul: 1, atkMul: 1, defMul: 1,
        critRoll: n => ({ crit: false, dmg: n }), strike() {}, stop() {}, loseTroop() {},
      };
      map = { project: () => ({ x: 0, y: 0 }) };
      clearMobs();
      const snake = spawnMob('beast', 'snake');
      player.pos = snake.pos.slice();
      snake.el.querySelector = () => ({ firstElementChild: { style: {} } });
      mobTarget = snake;
      const before = snake.hp;
      tickMobFight(TUNE.MOB_DUEL_INTERVAL * 0.4, 0);
      const calmBeforeHit = !snake.aggro && snake.hp === before;
      tickMobFight(TUNE.MOB_DUEL_INTERVAL * 0.7, 0);
      return { calmBeforeHit, provokedAfterHit: snake.aggro && snake.hp < before };
    } finally {
      Math.random = oldRandom;
    }
  },
  lifecycleProbe: () => {
    initMobLairs();
    const lair = MOB_LAIRS[0], before = lair.pos.slice();
    deactivateMobLair(lair, 'expired');
    const inactive = !lair.active && lair.dead && lair.respawnAt > gameTime;
    gameTime = lair.respawnAt;
    tickMobLairs();
    return { inactive, active: lair.active && !lair.dead, moved: haversine(before, lair.pos) };
  },
  fightProbe: () => {
    const m = { kind: 'bandit', dead: false, aggro: false };
    mobs = [m]; mobTarget = m;
    const selected = mobInFight(m) && banditFightActive();
    mobTarget = null; m.aggro = true;
    const aggro = mobInFight(m) && banditFightActive();
    m.aggro = false;
    return { selected, aggro, idle: !mobInFight(m) && !banditFightActive() };
  },
  expiryFightProbe: () => {
    const lair = MOB_LAIRS[0];
    lair.active = true; lair.dead = false; lair.expiresAt = gameTime;
    const resident = { kind: 'bandit', lairId: lair.id, dead: false, aggro: true,
      marker: { remove() {} } };
    mobs = [resident]; mobTarget = resident;
    tickMobLairs();
    return lair.active && lair.expiresAt > gameTime;
  },
  destroyedFightProbe: () => {
    const lair = MOB_LAIRS[1];
    lair.active = true; lair.dead = false;
    const resident = { kind: 'bandit', lairId: lair.id, dead: false, aggro: true,
      marker: { remove() {} } };
    mobs = [resident]; mobTarget = resident;
    const lairEl = lair.el; lair.el = null; // Node 스텁에는 실제 지도 투영이 없어 파괴 효과만 생략
    deactivateMobLair(lair, 'destroyed');
    lair.el = lairEl;
    const stayed = mobs.includes(resident) && !lair.active;
    gameTime = lair.respawnAt;
    tickMobLairs();
    const respawnHeld = !lair.active && mobs.includes(resident);
    mobTarget = null; resident.aggro = false;
    gameTime = lair.respawnAt;
    tickMobLairs();
    return { stayed, respawnHeld, activeAfterFight: lair.active, residentCleared: !mobs.includes(resident) };
  },
  heroKillProbe: () => {
    const mob = { kind: 'beast', dead: false, isLair: false, hp: 1, maxHp: 1,
      pos: GU_OFFICE['대치동'].slice(), type: { icon: '🐺' },
      marker: { remove() {} }, el: { classList: { toggle() {} }, querySelector: () => ({ firstElementChild: { style: {} } }) } };
    const hero = { pos: mob.pos.slice(), heroAtk: 1, heroTo: null, heroMob: mob, heroMobTimer: 0,
      el: { classList: { remove() {} } }, strike() {} };
    mobs = [mob]; mobRespawn = [];
    const fighting = heroHuntMob(hero, mob, TUNE.MOB_DUEL_INTERVAL);
    return { fighting, dead: mob.dead, removed: !mobs.includes(mob), respawn: mobRespawn.length };
  },
})`);

const DropG = loadGameJoined(ITEM_FILES.concat([
  'js/hud.js',
  'js/water.js', 'js/territory.js', 'js/sites_lairs.js', 'js/npcs.js', 'js/mob.js', 'js/raid.js',
]), `({
  bossWeaponDropProbe: type => {
    const oldPlayer = player, oldBag = bag, oldLog = log, oldFloatText = floatText;
    const oldRandom = Math.random, hadRender = Object.prototype.hasOwnProperty.call(globalThis, 'renderInventory');
    const oldRender = globalThis.renderInventory;
    let renders = 0;
    try {
      player = { type, pos: [127, 37.5], weaponItem: null, shieldItem: null,
        trinketItem1: null, trinketItem2: null };
      bag = {};
      log = () => {};
      floatText = () => ({});
      Math.random = () => 0.99;
      globalThis.renderInventory = () => { renders++; };
      mobLootDrop({ dokkaebiRaidTeamId: 1, dokkaebiRaidRole: 'boss', boss: true,
        name: '돈깨비왕', type: MOB_TYPES.dokkaebi, pos: [127, 37.5] }, false);
      const ids = Object.keys(bag);
      const weapon = ids.map(id => ITEM_BY_ID[id]).find(d => d && itemEquipSlot(d) === 'weapon');
      return { count: ids.length, renders,
        valid: !!(weapon && itemUsable(weapon, type)), seal: ids.includes('royal_seal') };
    } finally {
      player = oldPlayer; bag = oldBag; log = oldLog; floatText = oldFloatText; Math.random = oldRandom;
      if (hadRender) globalThis.renderInventory = oldRender; else delete globalThis.renderInventory;
    }
  },
  buffDropProbe: (tier, roll, random) => {
    const oldPlayer = player, oldBag = potionBag, oldLog = log, oldFloatText = floatText;
    const oldRandom = Math.random, hadRender = Object.prototype.hasOwnProperty.call(globalThis, 'renderInventory');
    const oldRender = globalThis.renderInventory;
    try {
      player = { type: 'inf', pos: [127, 37.5] };
      potionBag = {};
      log = () => {};
      floatText = () => ({});
      Math.random = () => random;
      globalThis.renderInventory = () => {};
      registerPotions();
      const dropped = mobBuffItemDrop({ name: '시험 몹', type: { name: '시험 몹' }, pos: player.pos }, tier, roll);
      const ids = Object.keys(potionBag).filter(id => potionBag[id] > 0);
      const d = ids.length === 1 ? POTION_BY_ID[ids[0]] : null;
      return { dropped, count: ids.length, tier: d ? itemTier(d) : 0, recruit: !!(d && d.recruitPct) };
    } finally {
      player = oldPlayer; potionBag = oldBag; log = oldLog; floatText = oldFloatText; Math.random = oldRandom;
      if (hadRender) globalThis.renderInventory = oldRender; else delete globalThis.renderInventory;
    }
  },
})`);

const ids = G.MOB_LAIR_BLUEPRINTS.map(x => x.id);
ok(G.MOB_LAIRS.length === 8, `소굴 수가 8이 아니다: ${G.MOB_LAIRS.length}`);
ok(new Set(ids).size === ids.length, '소굴 blueprint id가 중복된다');
ok(count(G.MOB_LAIRS, x => x.mobKey === 'bandit') === 4, '도적 목책이 4개로 균등하지 않다');
ok(count(G.MOB_LAIRS, x => x.mobKey === 'deserter') === 4, '탈주병 소굴이 4개로 균등하지 않다');
ok(count(G.MOB_LAIRS, x => x.image.endsWith('/wood_fort.png')) === 4, '목책 이미지 배치가 4개가 아니다');
ok(count(G.MOB_LAIRS, x => x.image.endsWith('/bandit_fort.png')) === 4, '소굴 이미지 배치가 4개가 아니다');
for (const lair of G.MOB_LAIRS) {
  ok(!!G.guAt(lair.pos), `${lair.id}가 지도 밖에 생성됐다`);
  ok(!G.nearHanRiver(lair.pos), `${lair.id}가 한강 위에 생성됐다`);
  ok(G.lairFarFromCastle(lair.pos), `${lair.id}가 성 근처에 생성됐다`);
  ok(lair.active && lair.hp === G.TUNE.MOB_LAIR_HP, `${lair.id}가 공격 가능한 활성 상태가 아니다`);
}
for (let seed = 1; seed <= 24; seed++) {
  let state = seed >>> 0;
  const rng = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 0x100000000; };
  for (const spec of G.MOB_LAIR_BLUEPRINTS) {
    const p = G.mobLairPoint(spec, null, rng);
    ok(G.lairFarFromCastle(p), `${spec.id}가 난수 시드 ${seed}에서 성 근처로 배치됐다`);
  }
}
ok(G.TUNE.MOB_BEAST_COUNT === 12 && G.TUNE.MOB_BANDIT_COUNT === 5,
  '몹 정원이 기존 13마리에서 약 30% 증가한 17마리가 아니다');
ok(G.TUNE.MOB_PAUSE === 12.5,
  '몹 배회 휴식이 기존 25게임초의 절반이 아니어서 재출발 빈도가 2배가 아니다');
const ringTypes = ['rat', 'frog', 'snake', 'bee', 'leopard'];
ok(ringTypes.every(key => G.MOB_TYPES[key] && G.MOB_TYPES[key].kind === 'beast'),
  '신규 5종이 MOB_TYPES의 beast 표로 등록되지 않았다');
for (const key of ['rat', 'frog', 'snake', 'bee']) {
  const html = G.mobIconHTML(G.MOB_TYPES[key], false);
  ok(html.includes(`img/sheet/mob/${key}/${key}_walking_sheet_A.png`)
      && html.includes(`img/sheet/mob/${key}/${key}_atk_sheet_A.png`),
    `${key} 걷기·공격 시트가 런타임 URL에 배선되지 않았다`);
}
const dokkaebiSheet = G.MOB_TYPES.dokkaebi.sheet;
ok(JSON.stringify(Array.from(dokkaebiSheet.vars)) === JSON.stringify(['', 'fat', 'red'])
    && JSON.stringify(Array.from(dokkaebiSheet.atk)) === JSON.stringify(['', 'fat', 'red'])
    && JSON.stringify(Array.from(dokkaebiSheet.boss)) === JSON.stringify(['big'])
    && JSON.stringify(Array.from(dokkaebiSheet.bossAtk)) === JSON.stringify(['big']),
  '돈깨비 일반 3종과 돈깨비왕 전용 시트가 분리되지 않았다');
const dokkaebiRegularHtml = G.mobIconHTML(G.MOB_TYPES.dokkaebi, false);
const dokkaebiBossHtml = G.mobIconHTML(G.MOB_TYPES.dokkaebi, true);
ok(!dokkaebiRegularHtml.includes('boss_big_dokkaebi')
    && dokkaebiBossHtml.includes('boss_big_dokkaebi_walking_sheet_A.png')
    && dokkaebiBossHtml.includes('boss_big_dokkaebi_atk_sheet_A.png'),
  '돈깨비왕이 왕 전용 걷기·공격 시트를 고르지 않았다');
ok(!G.MOB_TYPES.boar, '멧돼지가 아직 남아 있다 — 표범으로 대체하기로 했다');
ok(G.MOB_TYPES.leopard.count === 'MOB_LEOPARD_COUNT' && G.MOB_TYPES.leopard.spawnRing === 2,
  '표범이 링2 정원 몹이 아니다');
ok(G.MOB_TYPES.leopard.weight === undefined && G.MOB_TYPES.leopard.zone === undefined,
  '표범에 죽은 weight·zone 값이 남아 있다');
for (const stem of ['leopard_walking', 'leopard_atk', 'boss_leopard_walking', 'boss_leopard_atk']) {
  ok(fs.existsSync(path.join(ROOT, 'img/sheet/mob/leopard', `${stem}_sheet_A.png`)),
    `${stem} 시트가 없다`);
}
ok(G.MOB_TYPES.leopard.noBoss === true,
  '링2 표범에 우두머리가 붙었다 — 초반에 감당이 안 된다');
for (const name of ['반포동', '압구정동', '대치동', '잠실동']) {
  const ring = G.ringProbe(name);
  ok(ring.rat && ring.frog && ring.snake && ring.bee && ring.leopard,
    `${name} 시작점에서 신규 몹 5종을 배치하지 못했다`);
  ok(ring.generic && !ringTypes.includes(ring.generic.key),
    `${name} 기존 야수 정원에 신규 링 몹이 섞였다`);
  const beeD = ring.bee ? G.haversine(ring.start, ring.bee.pos) : Infinity;
  const leopardD = ring.leopard ? G.haversine(ring.start, ring.leopard.pos) : Infinity;
  const ring2 = G.mobSpawnRangeAt(G.MOB_TYPES.bee, ring.start);
  const parkDistance = mob => mob
    ? Math.min(...G.MOB_PARK_HABITATS.map(park => G.haversine(park.pos, mob.pos))) : Infinity;
  ok(parkDistance(ring.rat) <= 52.1,
    `${name} 쥐가 공원 서식지를 벗어났다: ${parkDistance(ring.rat).toFixed(1)}m`);
  ok(parkDistance(ring.snake) <= 52.1,
    `${name} 뱀이 공원 서식지를 벗어났다: ${parkDistance(ring.snake).toFixed(1)}m`);
  ok(beeD >= ring2[0] && beeD <= ring2[1],
    `${name} 벌이 링2를 벗어났다: ${beeD.toFixed(1)}m`);
  ok(leopardD >= ring2[0] && leopardD <= ring2[1],
    `${name} 표범이 링2를 벗어났다: ${leopardD.toFixed(1)}m`);
  ok(ring.frogNearWater && !ring.frogInWater, `${name} 개구리가 물가 육지에 배치되지 않았다`);
  ok(ring.rat && !ring.rat.aggro && ring.frog && !ring.frog.aggro
      && ring.snake && !ring.snake.aggro,
    `${name} 링1 몹이 생성 직후 선공 상태다`);
  const parkResidents = G.parkPopulationProbe(name);
  ok(parkResidents.length === G.TUNE.MOB_RAT_COUNT + G.TUNE.MOB_SNAKE_COUNT
      && parkResidents.every(mob => mob.parkDistance <= 52.1),
    `${name} 쥐·뱀 정원이 공원 안에 모두 배치되지 않았다 (${parkResidents.length}마리)`);
  const parkRat = parkResidents.find(mob => mob.key === 'rat');
  const parkSnake = parkResidents.find(mob => mob.key === 'snake');
  ok(parkRat && parkSnake && G.haversine(parkRat.pos, parkSnake.pos) > 120,
    `${name} 쥐·뱀이 같은 공원 무리처럼 붙어 있다`);
}
const apgujeongRange = G.mobSpawnRangeAt(G.MOB_TYPES.bee, G.DONG_CENTER['압구정동']);
const banpoRange = G.mobSpawnRangeAt(G.MOB_TYPES.bee, G.DONG_CENTER['반포동']);
ok(G.mobRegionalSpreadMul(G.DONG_CENTER['압구정동']) === G.TUNE.MOB_WU_SPREAD_MUL
    && G.mobRegionalSpreadMul(G.DONG_CENTER['반포동']) === 1,
  '압구정 본토에만 지역 몹 분산 배수가 적용돼야 한다');
ok(apgujeongRange[0] === banpoRange[0] * G.TUNE.MOB_WU_SPREAD_MUL
    && apgujeongRange[1] === banpoRange[1] * G.TUNE.MOB_WU_SPREAD_MUL,
  '압구정 몹 생성 링이 설정 배수만큼 넓어져야 한다');
const passive = G.passiveProbe();
ok(passive.calmBeforeHit && passive.provokedAfterHit,
  '링1 몹이 첫 피격 전 선공하거나 첫 피격 뒤에도 반격 상태가 되지 않는다');
ok(G.MOB_TYPES.rat.habitat === 'park' && G.MOB_TYPES.rat.wander === 0
    && G.MOB_TYPES.snake.habitat === 'park' && G.MOB_TYPES.snake.wander === 0,
  '쥐·뱀이 공원 고정 서식 또는 주택가 배회 금지 상태가 아니다');
const fixedRetry = G.fixedSpawnRetryProbe();
ok(fixedRetry.waiting && fixedRetry.ready && fixedRetry.cleared,
  '고정 정원 몹의 자리 탐색 실패가 매 틱 재시도되거나 성공 뒤 백오프가 남는다');
ok(G.continuousRaidGroupSize(() => 0) === G.TUNE.CONTINUOUS_RAID_GROUP_MIN
    && G.continuousRaidGroupSize(() => 0.999999) === G.TUNE.CONTINUOUS_RAID_GROUP_MAX,
  '연속 습격 무리 크기의 TUNE 최소·최대 경계가 틀렸다');
ok(G.continuousRaidCandidate({ type: G.MOB_TYPES.rat, dead: false, boss: false, aggro: false })
    && G.continuousRaidCandidate({ type: G.MOB_TYPES.snake, dead: false, boss: false, aggro: false })
    && G.continuousRaidCandidate({ type: G.MOB_TYPES.bee, dead: false, boss: false, aggro: false })
    && !G.continuousRaidCandidate({ type: G.MOB_TYPES.wolf, dead: false, boss: false, aggro: false }),
  '연속 습격 후보가 링1·2 밖의 기존 몹까지 포함한다');
const raid = G.raidProbe();
ok(raid.warned && raid.launched, '90게임초 방치 경고 뒤 링1·2 습격 무리가 출발하지 않았다');
ok(raid.cooldown && raid.cooldownUntil === raid.now + G.TUNE.CONTINUOUS_RAID_COOLDOWN_SEC,
  '연속 습격 전원 격퇴 뒤 단일 쿨다운으로 들어가지 않는다');
const underfilledRaid = G.underfilledRaidProbe();
ok(!underfilledRaid.launched && underfilledRaid.phase === 'warning' && underfilledRaid.count === 0
    && underfilledRaid.retryAt === underfilledRaid.now + G.TUNE.CONTINUOUS_RAID_WARNING_SEC,
  '최소 규모보다 적은 연속 습격이 출발하거나 경고 상태에서 재모집하지 않는다');
ok(G.dokkaebiRaidRoute(() => 0).length === 4
    && new Set(G.dokkaebiRaidRoute(() => 0)).size === 4,
  '돈깨비 순회 순서가 4국을 한 번씩 포함하지 않는다');
const dokkaebiPatrol = G.dokkaebiPatrolProbe();
const expectedDokkaebiTeams = Math.max(0, Math.floor(G.TUNE.MOB_MONSTER_COUNT));
const expectedDokkaebiMembers = expectedDokkaebiTeams
  * (1 + Math.max(0, Math.floor(G.TUNE.DOKKAEBI_RAID_ESCORTS)));
/* 2026-08-26 — 간격은 그림 폭에 걸린 값이다. 옛 24m 는 수행이 왕 뒤에 통째로 숨었다
 * (줌17 실측: 왕 실물 198px · 수행 123px vs 24m=25px). 외곽 편대는 던전 규격 그림이라
 * 수도 편대보다 반드시 넓어야 한다 — 리터럴보다 이 관계가 진짜 계약이다. */
ok(G.TUNE.DOKKAEBI_RAID_FORMATION_GAP_M === 70,
  `돈깨비 수도 편대 간격이 70m가 아니다 (${G.TUNE.DOKKAEBI_RAID_FORMATION_GAP_M}m)`);
ok(G.TUNE.OUTSKIRT_RAID_FORMATION_GAP_M > G.TUNE.DOKKAEBI_RAID_FORMATION_GAP_M,
  `외곽 편대 간격이 수도 편대보다 넓지 않다 (${G.TUNE.OUTSKIRT_RAID_FORMATION_GAP_M}m)`);
ok(dokkaebiPatrol.teamCount === expectedDokkaebiTeams
    && dokkaebiPatrol.memberCount === expectedDokkaebiMembers
    && dokkaebiPatrol.composition,
  `돈깨비 순찰대가 설정된 왕1+수행 편대 수와 다르다 (${dokkaebiPatrol.teamCount}팀/${dokkaebiPatrol.memberCount}명)`);
ok(dokkaebiPatrol.routeCoversFour && dokkaebiPatrol.distinctStarts && dokkaebiPatrol.grouped,
  '돈깨비 편대가 4국 순회·서로 다른 시작 거점을 지키지 않거나 한 명 피격 시 함께 반격하지 않는다');
ok(dokkaebiPatrol.wuCapitalDistance < 1,
  `압구정 돈깨비 거점이 압구정동 중심에서 벗어났다 (${dokkaebiPatrol.wuCapitalDistance.toFixed(1)}m)`);
ok(dokkaebiPatrol.patrolSpread && dokkaebiPatrol.combatSpread && dokkaebiPatrol.roleScale,
  '돈깨비 왕과 좌우 수행이 순찰·전투 진형 또는 70% 수행 크기를 지키지 않는다');
ok(dokkaebiPatrol.fieldSheets && dokkaebiPatrol.dungeonLookExcluded,
  '필드 돈깨비가 BOSS 왕·BIG 수행 전용 시트가 아니거나 던전 크기 보정을 사용한다');
ok(dokkaebiPatrol.overallScale && G.TUNE.DOKKAEBI_RAID_SIZE_MUL === 1.3,
  '돈깨비 편대 전체 표시 크기가 기존 대비 130%가 아니다');
ok(dokkaebiPatrol.noGenericRespawn && dokkaebiPatrol.bossStronger,
  '돈깨비 편대가 낱개 리스폰으로 새거나 돈깨비왕 체력이 수행보다 강하지 않다');
const expectedOutskirtTeams = Math.max(0, Math.floor(G.TUNE.OUTSKIRT_RAID_TEAMS));
ok(dokkaebiPatrol.outskirtTeamCount === expectedOutskirtTeams
    && dokkaebiPatrol.outskirtMemberCount === expectedOutskirtTeams * 3,
  `외곽 순찰대가 설정된 장수1+수행2 편대 수와 다르다 (${dokkaebiPatrol.outskirtTeamCount}팀/${dokkaebiPatrol.outskirtMemberCount}명)`);
ok(dokkaebiPatrol.outskirtRoutes && dokkaebiPatrol.outskirtAnchors,
  '외곽 편대가 던전·탑 8점의 시계방향 회전 고리를 지키지 않는다');
/* 2026-08-25 — 외곽 편대끼리 시작점이 겹치면 같은 고리를 한 덩어리로 돈다. */
ok(new Set(dokkaebiPatrol.outskirtStarts).size === dokkaebiPatrol.outskirtStarts.length,
  '외곽 편대 둘이 같은 자리에서 출발한다 — 고리를 나눠 돌지 않는다');
ok(dokkaebiPatrol.outskirtComposition && dokkaebiPatrol.outskirtNames,
  '외곽 편대가 이름 있는 장수·술사·얼음 도깨비 셋으로 생성되지 않는다');
ok(dokkaebiPatrol.outskirtPower && dokkaebiPatrol.outskirtScale && dokkaebiPatrol.outskirtGrouped,
  '외곽 편대의 체력·피해·표시 크기 배수 또는 편대 동시 반격이 연결되지 않았다');
const raidMob = { dokkaebiRaidTeamId: 1 };
ok(!G.playerCanAttackMob(raidMob, false, { rankIdx: G.RANKS ? G.RANKS.length - 2 : -1 })
    && G.playerCanAttackMob(raidMob, false, { rankIdx: (G.RANKS ? G.RANKS.length : 1) - 1 }),
  '돈깨비 공격 제한이 만렙 전에는 막고 만렙에는 열지 않는다');
ok(G.dokkaebiRaidTopItemDrop(raidMob, 0.099999)
    && !G.dokkaebiRaidTopItemDrop(raidMob, 0.1),
  '돈깨비 최상급 아이템 드롭 10% 경계가 틀렸다');
for (const type of ['inf', 'arc', 'spear']) {
  const drop = DropG.bossWeaponDropProbe(type);
  ok(drop.count === 2 && drop.renders === 1 && drop.valid && drop.seal,
    `돈깨비왕 확정 전리품(상급 무기 + 종부의 옥세)이 ${type} 병종에게 한 번 지급·갱신되지 않는다`);
}
for (const tier of [1, 3, 6]) {
  const drop = DropG.buffDropProbe(tier, 0, 0);
  ok(drop.dropped && drop.count === 1 && drop.tier === tier && !drop.recruit,
    `${tier}등급 몹의 별도 소모품 굴림이 같은 등급 비모병 소모품을 지급하지 않는다`);
}
ok(!DropG.buffDropProbe(1, G.TUNE.BUFF_ITEM_DROP, 0).dropped,
  '별도 소모품 드롭 확률 상한 경계에서 지급된다');
ok(G.mobLairLife(() => 0) === G.TUNE.MOB_LAIR_LIFE_MIN, '소굴 최소 수명 경계가 틀렸다');
ok(G.mobLairLife(() => 1) === G.TUNE.MOB_LAIR_LIFE_MAX, '소굴 최대 수명 경계가 틀렸다');
const life = G.lifecycleProbe();
ok(life.inactive, '수명이 끝난 소굴이 철수/재등장 대기 상태가 되지 않는다');
ok(life.active, '대기 시간이 끝난 소굴이 다시 활성화되지 않는다');
ok(life.moved >= Math.max(180, G.TUNE.MOB_LAIR_SPAWN_MAX), `소굴이 다른 곳으로 이동하지 않았다: ${life.moved.toFixed(1)}m`);
const fight = G.fightProbe();
ok(fight.selected && fight.aggro && fight.idle, '도적·탈주병 전투 상태 판정이 추격/교전/종료를 구분하지 못한다');
ok(G.expiryFightProbe(), '주민 전투 중인데 소굴이 자연 철수했다');
const destroyedFight = G.destroyedFightProbe();
ok(destroyedFight.stayed && destroyedFight.respawnHeld
    && destroyedFight.activeAfterFight && destroyedFight.residentCleared,
  '목책 파괴 뒤 교전 중 주민이 사라지거나 전투 중 소굴이 재등장했다');
ok(typeof G.heroMobThreat === 'function' && typeof G.heroHuntMob === 'function' && typeof G.killMobByHero === 'function',
  '대장군 주변 몹 탐색·사냥·무보상 처치 경로가 연결되지 않았다');
const heroKill = G.heroKillProbe();
ok(heroKill.fighting && heroKill.dead && heroKill.removed && heroKill.respawn === 1,
  '대장군이 사거리 안의 몹을 처치하고 정상 재등장을 예약하지 못한다');

ok(G.TUNE.BOSS_ITEM_T3_RATE === 0.03, '우두머리 3티어 확률이 3%가 아니다');
ok(G.TUNE.BOSS_ITEM_T4_RATE === 0.005, '우두머리 4티어 확률이 0.5%가 아니다');
const huntMob = key => ({ type: G.MOB_TYPES[key], kind: G.MOB_TYPES[key].kind, lairId: null });
ok(G.normalMobItemDropRate(huntMob('rat')) === G.TUNE.MOB_RING1_ITEM_DROP
    && G.normalMobItemDropRate(huntMob('frog')) === G.TUNE.MOB_RING1_ITEM_DROP
    && G.normalMobItemDropRate(huntMob('snake')) === G.TUNE.MOB_RING1_ITEM_DROP
    && G.TUNE.MOB_RING1_ITEM_DROP > G.TUNE.MOB_ITEM_DROP,
  '쥐·개구리·뱀 T1 드롭률이 기존 야외몹보다 높지 않다');
ok(G.dropRateAtStreak(huntMob('rat'), G.TUNE.KILL_STREAK_STEP_3)
    === Math.min(1, G.TUNE.MOB_RING1_ITEM_DROP * (1 + G.TUNE.KILL_STREAK_DROP_BONUS_3)),
  '링 1 몹 드롭률에 연속 상한가 3단계 보너스가 연결되지 않았다');
ok(G.normalMobItemTier(huntMob('rat'), 0.999) === 1
    && G.normalMobItemTier(huntMob('frog'), 0) === 1
    && G.normalMobItemTier(huntMob('snake'), 0.5) === 1,
  '쥐·개구리·뱀 드롭 티어가 T1로 고정되지 않았다');
ok(G.normalMobItemTier(huntMob('bee'), 0.999) === 3
    && G.normalMobItemTier(huntMob('leopard'), 0) === 3,
  '벌·표범 드롭 등급이 중급으로 스냅되지 않았다');
const wolf = huntMob('wolf');
ok(G.normalMobItemDropRate(wolf) === G.TUNE.MOB_ITEM_DROP
    && G.normalMobItemTier(wolf, 0.999) === 3
    && G.normalMobItemTier(huntMob('fox'), 0) === 3,
  '늑대·여우 드롭 등급이 중급으로 스냅되지 않았다');
ok(['bear', 'leopard', 'bandit', 'deserter']
    .every(key => G.normalMobItemTier(huntMob(key), 0.999) === 3),
  '곰·표범·도적·탈주병 드롭 티어가 T3로 고정되지 않았다');
ok(G.normalMobItemDropRate({ type: G.MOB_TYPES.bandit, kind: 'bandit', lairId: 'test' })
    === G.TUNE.MOB_LAIR_ITEM_DROP,
  '기존 소굴몹 드롭률이 바뀌었다');
ok(G.bossItemTierFromRoll(0) === 4 && G.bossItemTierFromRoll(0.004999) === 4,
  '4티어 0.5% 구간 경계가 틀렸다');
ok(G.bossItemTierFromRoll(0.005) === 3 && G.bossItemTierFromRoll(0.034999) === 3,
  '3티어 3% 구간 경계가 틀렸다');
ok(G.bossItemTierFromRoll(0.035) === 2 && G.bossItemTierFromRoll(0.999999) === 2,
  '나머지 우두머리 드롭이 2티어가 아니다');
ok(G.TUNE.MOB_ITEM_T2_SHARE === 0
    && G.normalMobItemTier({ type: {}, kind: 'beast', lairId: null }, 0) === 1,
  '링1의 옛 20% T2 굴림이 폐지되지 않았다');

const npc = readSrc(path.join(ROOT, 'js/npcs.js'));
const territory = readSrc(path.join(ROOT, 'js/territory.js'));
const css = readSrc(path.join(ROOT, 'style.css'));
const html = readSrc(path.join(ROOT, 'index.html'));
const wasd = readSrc(path.join(ROOT, 'js/wasd_move.js'));
function wasdLairStrikeProbe() {
  let loadHandler = null, intervalHandler = null, destroyed = false, strikes = 0, strikeTarget = null;
  const squadDamage = [0, 0, 0];
  const lair = {
    name: '시험 소굴', pos: [0, 0.0001], hp: 2, maxHp: 2,
    active: true, dead: false, isLair: true, kind: 'lair', aggro: false,
  };
  const enemySquads = [0.00015, 0.0002, 0.00025].map((lat, i) => ({
    kingdom: 'wei', state: 'idle', pos: [0, lat],
    loseTroop(n) { squadDamage[i] += n; },
  }));
  const rangedMob = { name: '원거리 시험 몹', pos: [0, 0.0009], hp: 2, maxHp: 2,
    active: true, dead: false, isLair: false, kind: 'beast', aggro: false };
  const ctx = {
    wasdMode: () => true,
    TUNE: { WASD_ATK_RANGE: 50, ARCHER_RANGE: 150, WASD_ATK_ARC: 300, MOB_PLAYER_DMG: 2,
      WASD_ATK_SQUAD_MUL: 0.5, WASD_SWING_FALLOFF_2: 0.6, WASD_SWING_FALLOFF_3: 0.35 },
    location: { pathname: '/index.html', search: '?wasd=1' },
    document: { getElementById: () => null },
    addEventListener: (name, fn) => { if (name === 'load') loadHandler = fn; },
    setInterval: fn => { intervalHandler = fn; return 1; }, clearInterval: () => {},
    requestAnimationFrame: () => {}, console: { info: () => {} },
    map: { getContainer: () => ({ addEventListener: () => {} }) },
    player: {
      pos: [0, 0], type: 'inf', engageRange: 50, state: 'idle', attackTotal: 2, atkMul: 1,
      critRoll: dmg => ({ dmg, crit: false }), playCombatMotion: () => {},
      strike: (_pos, target) => { strikes++; strikeTarget = target; return true; },
    },
    playerKingdom: 'wu', enemies: enemySquads, battles: [], mobs: [rangedMob], MOB_LAIRS: [lair],
    haversine: (a, b) => Math.hypot((b[0] - a[0]) * 111320, (b[1] - a[1]) * 111320),
    offsetPoint: (p, meters, deg) => {
      const rad = deg * Math.PI / 180;
      return [p[0] + Math.sin(rad) * meters / 111320, p[1] + Math.cos(rad) * meters / 111320];
    },
    damageMob: (foe, dmg) => {
      foe.hp -= dmg;
      if (foe.hp > 0) return false;
      foe.dead = true; foe.active = false; destroyed = true; return true;
    },
    duelHitDamage: (attacker, defender, mul) => Math.max(1, Math.round(4 * mul)), gangDmg: dmg => dmg,
  };
  ctx.window = ctx;
  vm.runInNewContext(wasd, ctx, { filename: 'js/wasd_move.js' });
  loadHandler();
  intervalHandler();
  const targets = ctx.__wasd.swingTargets(null);
  const meleeIncludesRanged = targets.some(hit => hit.foe === rangedMob);
  ctx.player.type = 'arc'; ctx.player.engageRange = 150;
  const archerTargets = ctx.__wasd.swingTargets(null);
  const archerIncludesRanged = archerTargets.some(hit => hit.foe === rangedMob);
  const archerRange = ctx.__wasd.wasdAttackRange(ctx.player);
  ctx.player.type = 'spear'; ctx.player.engageRange = 50;
  const spearRangeGuide = ctx.__wasd.archerRangeData(ctx.player);
  const graceRad = 140 * Math.PI / 180;
  const angleFoe = { kingdom: 'wei', state: 'idle',
    pos: [Math.sin(graceRad) * 30 / 111320, Math.cos(graceRad) * 30 / 111320] };
  ctx.enemies = [angleFoe]; ctx.mobs = []; ctx.MOB_LAIRS = [];
  const offsetAngleHit = ctx.__wasd.swingTargets([0, 0.001]).some(hit => hit.foe === angleFoe);
  ctx.enemies = enemySquads;
  ctx.player.type = 'arc'; ctx.player.engageRange = 150;
  ctx.mobs = []; ctx.MOB_LAIRS = [];
  ctx.__wasd.swing();
  const archerSingleDamage = squadDamage.slice();
  squadDamage.fill(0);
  ctx.mobs = [rangedMob]; ctx.MOB_LAIRS = [lair];
  ctx.player.type = 'inf'; ctx.player.engageRange = 50;
  ctx.__wasd.swing();
  const strikeUsedTarget = strikes === 2 && strikeTarget === lair;
  ctx.enemies = []; ctx.mobs = []; ctx.MOB_LAIRS = [];
  ctx.player.type = 'arc'; ctx.player.engageRange = 150;
  ctx.__wasd.swing();
  return { selected: targets.some(hit => hit.foe === lair), destroyed, hp: lair.hp, squadDamage,
    meleeIncludesRanged, archerIncludesRanged, archerRange, spearRangeGuide, offsetAngleHit,
    archerSingleDamage, strikeUsedTarget, archerSkippedEmpty: strikes === 2 };
}
const wasdLairStrike = wasdLairStrikeProbe();
ok(wasdLairStrike.selected && wasdLairStrike.destroyed && wasdLairStrike.hp <= 0,
  'WASD 좌클릭 대상에 MOB_LAIRS 목책이 들어가 damageMob 경로로 파괴되지 않는다');
ok(wasdLairStrike.squadDamage.join(',') === '2,1,1',
  `WASD 부대 거리순 감쇠가 적용되지 않았다 (실제 ${wasdLairStrike.squadDamage.join(',')})`);
ok(wasdLairStrike.archerSingleDamage.join(',') === '2,0,0',
  `궁병 화살 한 발이 여러 대상에게 피해를 줬다 (실제 ${wasdLairStrike.archerSingleDamage.join(',')})`);
ok(!wasdLairStrike.meleeIncludesRanged && wasdLairStrike.archerIncludesRanged
    && wasdLairStrike.archerRange === 150,
  'WASD 좌클릭이 근접 50m·궁병 150m 사거리를 병종별로 쓰지 않는다');
ok(wasdLairStrike.spearRangeGuide.geometry
    && wasdLairStrike.spearRangeGuide.geometry.coordinates.length === 73,
  '창병 50m 점선 범위 원의 지리 좌표가 생성되지 않는다');
ok(wasdLairStrike.offsetAngleHit,
  '조준에서 140도 비껴난 근접 대상이 넓어진 300도 판정 안에서도 피해 대상에서 빠진다');
ok(wasdLairStrike.strikeUsedTarget,
  'WASD 좌클릭이 Squad.strike에 실제 대상을 넘기지 않아 궁병 화살이 생성되지 않는다');
ok(wasdLairStrike.archerSkippedEmpty,
  '궁병이 사거리 안의 대상이 없는데도 빈 공간에 활을 쏜다');
ok(wasd.includes('if (player.combatMotionTimer) return false;')
    && wasd.includes("player.el.classList.add('walking');\n    walking = true;"),
  'WASD 연속 공격 잠금 또는 이동 중 walking 클래스 재동기화가 없다');
ok(typeof G.requestNpcNarration === 'function' && typeof G.tickNpcNarration === 'function'
    && npc.includes("new CustomEvent('gangnam:narration-request'")
    && npc.includes('window.npcNarration ='),
  '나중의 나레이션 생성기가 붙을 이벤트/callback 골격이 없다');
ok(typeof G.destroyMobLair === 'function' && typeof G.tickMobLairs === 'function',
  '소굴 파괴/수명 틱 함수가 로드되지 않는다');
ok(npc.includes("tickNpcNarration(s, 'sage'") && territory.includes("tickNpcNarration(h, 'hero'"),
  '도사·영웅 중 하나가 근접 대화 틱에 연결되지 않았다');
ok(css.includes('--inf-atk-anim: sheetAtkInfDae;')
    && css.includes('@keyframes sheetAtkInfDae')
    && css.includes('background-position-x: calc(var(--sheet-frame) * -3);')
    && !css.includes('.unit.f-jin .char-wrap.strike .char-png.c-inf { animation-direction: reverse; }'),
  '대치 보병 공격이 시트 밖 빈 칸 없이 3→2→1→0칸으로 재생되지 않는다');
ok(html.includes('id="enemy-entry-warning"') && html.includes('적진에 들어왔습니다.')
    && territory.includes('updateEnemyEntryWarning()'),
  '적 영토 진입 경고창 또는 영토 전환 연결이 없다');

/* 2026-08-25 — 도적·탈주병 + 던전몹(강시·해골) 밈 대사 수와 틱 연결 계약을 고정한다. */
['deserter', 'bandit', 'gangsi', 'skeleton'].forEach(k => {
  const m = npc.match(new RegExp(k + ':\\s*Object\\.freeze\\(\\[([\\s\\S]*?)\\]\\)'));
  ok(!!m, `${k} 대사표가 없다`);
  ok(!!m && (m[1].match(/'/g) || []).length / 2 === 5, `${k} 대사가 다섯 줄이 아니다`);
});
/* 2026-08-25 — 거대 도깨비 여섯 종이 한 표를 나눠 쓰는 계약을 고정한다. */
const bigTalk = npc.match(/const BIG_DOKKAEBI_TALK = Object\.freeze\(\[([\s\S]*?)\]\)/);
ok(!!bigTalk && (bigTalk[1].match(/'/g) || []).length / 2 === 5,
  '거대 도깨비 대사가 다섯 줄이 아니다');
['dokkaebi_earth', 'dokkaebi_pot', 'dokkaebi_ice',
 'dokkaebi_fat', 'dokkaebi_sage', 'dokkaebi_general'].forEach(k =>
  ok(G.MOB_TALK_LINES[k] && G.MOB_TALK_LINES[k].length === 5,
    `${k} 가 거대 도깨비 대사표에 안 걸렸다 — 오타는 404 도 안 나고 벙어리가 된다`));
ok(!G.MOB_TALK_LINES.dokkaebi,
  '돈깨비(수도 순찰 일반몹)에 거대 도깨비 대사가 새어 들어갔다');
ok(npc.includes('tickMobTalk();'), '도적 말대꾸가 틱에 안 걸렸다');
ok(/tickSageBuff\(\);\s*\n\s*tickMobTalk\(\);/.test(npc),
  '도적 말대꾸가 sages.length 조기 반환 뒤로 밀렸다 — 도사 없는 판에서 벙어리가 된다');
ok(npc.includes('MOB_TALK_LINES[m.key]'), '몹 종류를 key 로 안 가른다');
const randomTalk = Array.from(G.mobTalkRandomProbe());
ok(JSON.stringify(randomTalk) === JSON.stringify([
  G.MOB_TALK_LINES.deserter[3], G.MOB_TALK_LINES.deserter[4], G.MOB_TALK_LINES.deserter[0],
]), '몹 대사가 무작위로 시작하지 않거나 같은 개체의 직전 대사를 피하지 않는다');
const mobTalkTick = npc.slice(npc.indexOf('function tickMobTalk()'), npc.indexOf('function sageLineFor('));
ok(mobTalkTick.indexOf('if (gameTime < mobTalkReadyAt) return;')
    < mobTalkTick.indexOf('best.talkNear = true;'),
  '전역 쿨다운에 걸린 몹이 말도 못 하고 talkNear 로 소진된다');
ok(npc.includes('function showMobBubble(') && /showMobBubble\(best, line\)/.test(npc),
  '몹 대사가 머리 위 말풍선이 아니라 옛 floatText 로 돌아갔다');
ok(!/tickMobTalk\(\)[\s\S]{0,600}showNpcNarration\(best/.test(npc),
  'tickMobTalk 이 1초 만에 사라지는 floatText 경로를 다시 쓴다');
ok(css.includes('.mob-bubble') && css.includes('--mob-bubble-lift')
    && css.includes('.far-zoom .mob-marker .mob-bubble'),
  '몹 말풍선 CSS 또는 줌아웃 숨김이 없다');
ok(/function clearSages\(\)[\s\S]{0,180}mobTalkReadyAt = 0;/.test(npc),
  '새 게임에서 도적 대사 전역 대기시간이 초기화되지 않는다');

/* 2026-08-25 — 최상급 도깨비 외곽 순찰의 고리·종류·강도 계약을 고정한다. */
const raidSrc = readSrc(path.join(ROOT, 'js', 'raid.js'));
const outskirtKeys = G.OUTSKIRT_RING.map(a => a.key);
ok(G.OUTSKIRT_RING.length === 8 && new Set(outskirtKeys).size === 8,
  '외곽 고리가 서로 다른 여덟 자리를 갖지 않는다');
ok(G.OUTSKIRT_RING.every(a => Array.isArray(a.pos) && a.pos.length === 2),
  '외곽 고리 좌표가 깨졌다');
ok(G.outskirtRaidRoute(() => 0).join(',') === outskirtKeys.join(',')
    && G.outskirtRaidRoute(() => 0.5).join(',') === outskirtKeys.slice(4).concat(outskirtKeys.slice(0, 4)).join(','),
  '외곽 경로가 시작점 회전 대신 순서를 섞는다');
['dokkaebi_general', 'dokkaebi_sage', 'dokkaebi_ice'].forEach(k =>
  ok(raidSrc.includes(k), `외곽 편대가 ${k} 를 안 쓴다`));
ok(raidSrc.includes('mob.dungeonPowerMul = power'),
  '외곽 편대 강도 배수가 안 걸렸다 — 체력·피해 둘 다 안 오른다');
['dokkaebi_ice', 'dokkaebi_fat', 'dokkaebi_sage', 'dokkaebi_general'].forEach(k =>
  ok(Number(G.MOB_TYPES[k].gold) > 0, `${k} 가 금화를 안 준다`));

console.log(`\n사냥 링·유랑 소굴·우두머리 드롭·근접 대화 — 검사 ${pass + fails.length}건`);
if (fails.length) {
  console.error(fails.map(x => `  ✖ ${x}`).join('\n'));
  process.exit(1);
}
console.log('🎉 통과 — 시작점 링·물가·비선공 · 하급/중급 스냅 · 소굴/나레이션 정상\n');
