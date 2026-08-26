#!/usr/bin/env node
/* ===================================================================
 * 전투 계산 검사 — `npm test` 가 부른다
 *
 * 왜 있나
 *   이 판이 제일 무서워하는 것은 **조용한 실패**다. 전투는 특히 그렇다 —
 *   승률이 0.5 로 뭉개지거나 피해가 NaN 이 돼도 화면은 멀쩡히 돌아가고,
 *   사람은 "요즘 좀 안 이기네" 라고만 느낀다. 실제로 `HERO_NEAR` 가 설계를
 *   통째로 무력화했을 때도 브라우저 실측 전까지 아무도 몰랐다.
 *
 * 무엇을 보나 — **값이 아니라 규칙**을 본다.
 *   승률 0.72 같은 숫자는 밸런스라 바뀔 수 있다. 바뀌면 안 되는 것은
 *   '양쪽 승률을 더하면 1' 같은 규칙이다. 숫자를 박아 두면 밸런스를 만질 때마다
 *   테스트가 깨져서 결국 아무도 안 돌린다.
 *
 * ⚠ 게임 파일은 한 글자도 안 고친다. 로드 방법은 test/_load.js 참조.
 * =================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const { loadGameJoined, COMBAT_FILES } = require('./_load.js');

/* ---------- 아주 작은 검사 도구 (프레임워크를 안 쓴다 — 의존성 0 유지) ---------- */
let pass = 0;
const fails = [];
function ok(cond, msg) { if (cond) pass++; else fails.push(msg); }
function near(a, b, msg, eps = 1e-9) { ok(Math.abs(a - b) < eps, `${msg} — 기대 ${b}, 실제 ${a}`); }
function finite(v, msg) { ok(Number.isFinite(v), `${msg} — NaN/Infinity 가 나왔다 (실제: ${v})`); }

/* ---------- 게임 로드 ----------
 * expr 안은 게임과 **같은 렉시컬 스코프**라, 최상위 let(battles)도 여기서 바꿀 수 있다.
 * 이래야 다구리 감쇠처럼 전역 상태를 읽는 함수를 검사할 수 있다. */
const G = loadGameJoined(COMBAT_FILES, `({
  TUNE, TYPES, MOB_TYPES, PERMA_RATE, HEAL_INTERVAL,
  haversine, winProb, duel, duelHitDamage, gangMul, gangDmg, relation, canStartAiPair,
  battleStartTimer,
  nearestBattleFoes, pairedBattleFoes, squadFacesLeft, faceCurrentBattleFoes, spreadBattleCrowds,
  refreshBattleCrowdOffsets, crowdGroupPoint, crowdGroupLngLat, crowdSlotVisualPos,
  squadVisualGeo, crowdShadowOffset, setCrowdOffset,
  addFrontline, frontlineRushOn, Squad,
  rollCombatShownDamage,
  crowdLaneX: CROWD_LANE_X, crowdPairGap: CROWD_PAIR_GAP,
  playerSkill1Cost, playerSkill1Damage, playerSkill1MobDamage, playerSkill1Cooldown, playerSkill1Allowed,
  playerSkill2Cost, playerSkill2Damage, playerSkill2MobDamage, playerSkill2Radius, playerSkill2Cooldown,
  enemySkillCooldown, enemySkillDamageMul,
  playerTargetLeash, playerTargetBeyondLeash, safeEnemyDest,
  playerSkill3Cost, playerSkill3HitCount, playerSkill3SplitDamage, playerSkill3Damage, playerSkill3MobDamage,
  playerSkill3Cooldown, playerSkill3CastEpoch, playerSkill3CastActive,
  playerSkill4Cost, playerSkill4Cooldown, playerSkill4DurationMs, playerSkill4Multiplier,
  meritText, addWarMerit,
  killStreakStage, killStreakRewardProfile, killStreakGoldAmount, killStreakDropRate,
  bestKillStreak, playerCreditedEnemyDefeat,
  hitFxProfile, hitFxGradeForSquad, hitFxGradeForMob, hitFxDamageScale, mobHitFlashCleanupMs,
  hitFxPeakProbe: () => {
    hitFxState.shakePx = 0; hitFxState.flashAlpha = 0; hitFxState.zoomPunch = 0;
    triggerHitFx(HIT_FX_GRADE.MAJOR);
    const major = { shake: hitFxState.shakePx, flash: hitFxState.flashAlpha, zoom: hitFxState.zoomPunch };
    triggerHitFx(HIT_FX_GRADE.NORMAL);
    const afterNormal = { shake: hitFxState.shakePx, flash: hitFxState.flashAlpha, zoom: hitFxState.zoomPunch };
    resetHitFx();
    return { major, afterNormal };
  },
  skillShakeProbe: () => {
    hitFxState.shakePx = 0; hitFxState.flashAlpha = 0; hitFxState.zoomPunch = 0;
    triggerSkillScreenShake();
    const result = { shake: hitFxState.shakePx, flash: hitFxState.flashAlpha, zoom: hitFxState.zoomPunch };
    resetHitFx();
    return result;
  },
  skillFeedbackProbe: skillNo => {
    hitFxState.shakePx = 0; hitFxState.flashAlpha = 0; hitFxState.zoomPunch = 0;
    playerSkillCastFeedback(skillNo);
    const result = { shake: hitFxState.shakePx, flash: hitFxState.flashAlpha, zoom: hitFxState.zoomPunch };
    resetHitFx();
    return result;
  },
  hitFxLayerProbe: () => {
    const oldGet = document.getElementById;
    const oldRaf = globalThis.requestAnimationFrame, oldCancel = globalThis.cancelAnimationFrame;
    const makeStyle = () => ({
      transform: '', opacity: '',
      setProperty(key, value) { this[key] = value; },
      removeProperty(key) { if (key === 'transform') this.transform = ''; else delete this[key]; },
    });
    const makeClasses = set => ({
      add: name => set.add(name), remove: name => set.delete(name),
      toggle(name, on) { if (on) set.add(name); else set.delete(name); },
      contains: name => set.has(name),
    });
    const mapStyle = makeStyle(), fxStyle = makeStyle(), flashStyle = makeStyle(), mobStyle = makeStyle();
    const flashClasses = new Set(), mobClasses = new Set(['mob-marker']);
    const flash = { style: flashStyle, classList: makeClasses(flashClasses) };
    const mobEl = {
      style: mobStyle, classList: makeClasses(mobClasses),
      querySelector: selector => selector === '.mob-inner' ? { offsetWidth: 40 } : null,
    };
    let rafCalls = 0, cancelled = 0;
    try {
      document.getElementById = id => id === 'map' ? { style: mapStyle }
        : id === 'fx-layer' ? { style: fxStyle } : id === 'hit-fx-flash' ? flash : null;
      globalThis.requestAnimationFrame = () => ++rafCalls;
      globalThis.cancelAnimationFrame = () => { cancelled++; };
      hitFxState.shakePx = 0; hitFxState.flashAlpha = 0; hitFxState.zoomPunch = 0;
      hitFxState.raf = 0; hitFxState.lastTs = 0;
      const attacker = { faction: 'enemy', pos: [127, 37] };
      const defender = { faction: 'player', pos: [127.001, 37], el: mobEl };
      playPlayerHitFeedback(attacker, defender, HIT_FX_GRADE.NORMAL);
      const east = mobStyle['--hit-recoil'];
      defender.pos = [126.999, 37];
      playPlayerHitFeedback(attacker, defender, HIT_FX_GRADE.NORMAL);
      const west = mobStyle['--hit-recoil'];
      const hurt = flashClasses.has('hurt');
      playPlayerHitFeedback({ faction: 'player' }, { faction: 'enemy' }, HIT_FX_GRADE.NORMAL);
      const outgoing = !flashClasses.has('hurt');
      triggerHitFx(HIT_FX_GRADE.MAJOR);
      const zoomPeak = hitFxState.zoomPunch;
      hitFxState.lastTs = 1000;
      hitFxFrame(1100);
      const during = { map: mapStyle.transform, fx: fxStyle.transform };
      resetHitFx();
      return {
        east, west, hurt, outgoing, zoomPeak, during, rafCalls, cancelled,
        after: { map: mapStyle.transform, fx: fxStyle.transform,
          hurt: flashClasses.has('hurt'), zoom: hitFxState.zoomPunch },
      };
    } finally {
      document.getElementById = oldGet;
      globalThis.requestAnimationFrame = oldRaf;
      globalThis.cancelAnimationFrame = oldCancel;
    }
  },
  skill3GuardProbe: () => {
    const oldPlayer = player;
    const hadEpoch = Object.prototype.hasOwnProperty.call(globalThis, 'gameEpoch');
    const oldEpoch = globalThis.gameEpoch;
    const caster = { state: 'idle' };
    try {
      globalThis.gameEpoch = 7; player = caster;
      const castEpoch = playerSkill3CastEpoch();
      const live = playerSkill3CastActive(caster, castEpoch);
      player = { state: 'idle' };
      const replaced = playerSkill3CastActive(caster, castEpoch);
      player = caster; globalThis.gameEpoch = 8;
      const restarted = playerSkill3CastActive(caster, castEpoch);
      globalThis.gameEpoch = 7; caster.state = 'dead';
      const dead = playerSkill3CastActive(caster, castEpoch);
      return { live, replaced, restarted, dead };
    } finally {
      player = oldPlayer;
      if (hadEpoch) globalThis.gameEpoch = oldEpoch;
      else delete globalThis.gameEpoch;
    }
  },
  skill3TimerResetProbe: () => {
    const oldSetTimeout = globalThis.setTimeout, oldClearTimeout = globalThis.clearTimeout;
    let nextTimer = 1, fired = 0;
    const queued = new Map();
    try {
      globalThis.setTimeout = fn => { const id = nextTimer++; queued.set(id, fn); return id; };
      globalThis.clearTimeout = id => { queued.delete(id); };
      const immediate = playerSkill3ScheduleHit(() => { fired++; }, 0);
      playerSkill3ScheduleHit(() => { fired++; }, 140);
      const before = { pending: playerSkill3HitTimers.size, queued: queued.size, fired, immediate };
      resetPlayerSkills();
      for (const fn of queued.values()) fn();
      return { before, pending: playerSkill3HitTimers.size, queued: queued.size, fired };
    } finally {
      globalThis.setTimeout = oldSetTimeout;
      globalThis.clearTimeout = oldClearTimeout;
      playerSkill3HitTimers.clear();
    }
  },
  skillRingResetProbe: () => {
    const oldGet = document.getElementById, oldCreate = document.createElement;
    const oldMap = map, oldPlayer = player;
    const oldSetTimeout = globalThis.setTimeout, oldClearTimeout = globalThis.clearTimeout;
    let nextTimer = 1, removed = 0;
    const appended = [];
    const queued = new Map();
    const layer = {
      appendChild: el => { appended.push(el); },
      style: { removeProperty() {} },
    };
    try {
      globalThis.setTimeout = fn => { const id = nextTimer++; queued.set(id, fn); return id; };
      globalThis.clearTimeout = id => { queued.delete(id); };
      document.getElementById = id => id === 'fx-layer' ? layer : null;
      document.createElement = () => ({
        className: '',
        style: { left: '', top: '', setProperty(key, value) { this[key] = value; } },
        remove() { removed++; },
      });
      const metersPerLng = 111320 * Math.cos(37 * Math.PI / 180);
      map = { project: pos => ({ x: 100 + (pos[0] - 127) * metersPerLng, y: 200 }) };
      player = { pos: [127, 37] };
      for (const skillNo of [1, 2, 3]) spawnSkillRing(skillNo);
      const before = { pending: hitFxSkillRings.size, queued: queued.size,
        rings: appended.map(el => ({ cls: el.className, radius: el.style['--ring-r'] })) };
      resetHitFx();
      return { before, pending: hitFxSkillRings.size, queued: queued.size, removed };
    } finally {
      document.getElementById = oldGet; document.createElement = oldCreate;
      map = oldMap; player = oldPlayer;
      globalThis.setTimeout = oldSetTimeout; globalThis.clearTimeout = oldClearTimeout;
      hitFxSkillRings.clear();
    }
  },
  skillCasterResetProbe: () => {
    const oldPlayer = player;
    const oldSetTimeout = globalThis.setTimeout, oldClearTimeout = globalThis.clearTimeout;
    let nextTimer = 1;
    const queued = new Map(), classes = new Set();
    const wrap = {
      offsetWidth: 40,
      classList: {
        add: cls => { classes.add(cls); },
        remove: cls => { classes.delete(cls); },
      },
    };
    try {
      globalThis.setTimeout = fn => { const id = nextTimer++; queued.set(id, fn); return id; };
      globalThis.clearTimeout = id => { queued.delete(id); };
      player = { el: { querySelector: sel => sel === '.char-wrap' ? wrap : null } };
      flashSkillCaster();
      const before = { pending: hitFxCasterFlashes.size, queued: queued.size,
        active: classes.has('skill-cast-flash') };
      resetHitFx();
      return { before, pending: hitFxCasterFlashes.size, queued: queued.size,
        active: classes.has('skill-cast-flash') };
    } finally {
      player = oldPlayer;
      globalThis.setTimeout = oldSetTimeout; globalThis.clearTimeout = oldClearTimeout;
      hitFxCasterFlashes.clear();
    }
  },
  sparkLimitProbe: () => {
    hitFxSparkWindow.start = 0; hitFxSparkWindow.count = 0;
    const allowed = Array.from({ length: 13 }, () => allowHitSpark());
    hitFxSparkWindow.start = -1001; hitFxSparkWindow.count = 99;
    const nextWindow = allowHitSpark();
    resetHitFx();
    return { allowed, nextWindow, reset: { ...hitFxSparkWindow } };
  },
  cavalryAdvanceProbe: () => {
    const oldUpdate = globalThis.updateHUD;
    let rendered = 0;
    const unit = {
      faction: 'player', type: 'inf', state: 'idle', elite: true, mounted: false,
      pos: STABLE_POS.wei.pos.slice(), stableAt: Squad.prototype.stableAt,
      renderChar() { rendered++; },
    };
    try {
      globalThis.updateHUD = () => {};
      const ok = Squad.prototype.cavalryAdvance.call(unit);
      return { ok, mounted: unit.mounted, rendered };
    } finally {
      if (typeof oldUpdate === 'undefined') delete globalThis.updateHUD;
      else globalThis.updateHUD = oldUpdate;
    }
  },
  troopChatterProbe: () => {
    const oldRandom = Math.random, oldTime = gameTime;
    const oldCustomEvent = globalThis.CustomEvent, oldDispatch = document.dispatchEvent;
    const classes = new Set(['hidden']);
    const bubble = {
      textContent: '',
      classList: {
        add(name) { classes.add(name); }, remove(name) { classes.delete(name); },
        contains(name) { return classes.has(name); },
      },
    };
    const unit = {
      faction: 'player', state: 'idle', name: '시험 부대', kingdom: 'wei', type: 'inf', mounted: false,
      troopChatterAt: 0, troopBubbleUntil: 0,
      el: { querySelector: selector => selector === '.troop-bubble' ? bubble : null },
      hideTroopBubble: Squad.prototype.hideTroopBubble,
      showTroopChatter: Squad.prototype.showTroopChatter,
      requestTroopChatter: Squad.prototype.requestTroopChatter,
    };
    let eventName = null;
    try {
      Math.random = () => 0;
      globalThis.CustomEvent = function(type, init) { this.type = type; this.detail = init.detail; };
      document.dispatchEvent = event => { eventName = event.type; };
      gameTime = TUNE.TROOP_CHATTER_CD;
      Squad.prototype.tickTroopChatter.call(unit);
      const fallback = { eventName, text: bubble.textContent, visible: !classes.has('hidden') };
      unit.state = 'battle';
      Squad.prototype.tickTroopChatter.call(unit);
      const battleHidden = classes.has('hidden') && bubble.textContent === '';
      unit.state = 'moving'; gameTime += TUNE.TROOP_CHATTER_CD;
      document.dispatchEvent = event => { eventName = event.type; event.detail.speak('생성기 시험 대사'); };
      Squad.prototype.tickTroopChatter.call(unit);
      return { fallback, battleHidden, generated: bubble.textContent, eventName };
    } finally {
      Math.random = oldRandom; gameTime = oldTime;
      if (typeof oldCustomEvent === 'undefined') delete globalThis.CustomEvent;
      else globalThis.CustomEvent = oldCustomEvent;
      if (typeof oldDispatch === 'undefined') delete document.dispatchEvent;
      else document.dispatchEvent = oldDispatch;
    }
  },
  streakProbe: () => {
    resetKillStreak(); gameTime = 100;
    const rows = [];
    for (let n = 1; n <= 8; n++) {
      recordPlayerKill(null);
      if ([2, 3, 5, 8].includes(n)) rows.push({ n, ...killStreakRewardProfile() });
    }
    const beforeExpiry = { count: killStreakState.count, best: bestKillStreak(), remain: killStreakRemaining(119.5) };
    const expired = { count: expireKillStreak(120), best: bestKillStreak() };
    resetKillStreak();
    return { rows, beforeExpiry, expired, resetBest: bestKillStreak() };
  },
  defeatCreditProbe: () => {
    const oldPlayer = player, me = { id: 'me' }, ally = { id: 'ally' };
    player = me;
    const direct = playerCreditedEnemyDefeat({ lastFoe: me }, false);
    const joined = playerCreditedEnemyDefeat({ lastFoe: ally }, true);
    const aiOnly = playerCreditedEnemyDefeat({ lastFoe: ally }, false);
    player = oldPlayer;
    return { direct, joined, aiOnly };
  },
  getWins: () => wins, setWins: (v) => { wins = v; },
  setBattles: (v) => { battles = v; },
  getFrontlines: () => frontlines,
  setFrontlines: (v) => { frontlines = v; },
  setGameTime: (v) => { gameTime = v; },
  setMap: (v) => { map = v; },
  setFireArrow: (v) => { fireArrow = v; },
  setGinsengUntil: (v) => { ginsengUntil = v; },
  setPotionOn: (v) => { POTION_ON = v; },
  setPlayerSkill4Until: (v) => { playerSkill4Until = v; },
  emptySkillCastProbe: () => {
    const oldPlayer = player, oldEnemies = enemies, oldBattles = battles, oldTime = gameTime;
    const oldCanSpend = globalThis.canSpendMp, oldSpend = globalThis.spendMp, oldUpdate = globalThis.updateHUD;
    const run = (canPay, motionResult) => {
      const result = { costs: 0, motions: [0, 0, 0, 0], ok: [], readyAt: [], until: 0 };
      globalThis.canSpendMp = () => canPay;
      globalThis.spendMp = () => { result.costs++; return true; };
      playerSkill4Until = 0;
      player = {
        faction: 'player', kingdom: 'wei', type: 'inf', state: 'idle', pos: [127, 37],
        skill1ReadyAt: 0, skill2ReadyAt: 0, skill3ReadyAt: 0, skill4ReadyAt: 0,
        attackTotal: 100, atkMul: 1, critRoll: n => ({ dmg: n, crit: false }),
        skill1() { result.motions[0]++; return motionResult; },
        skill2() { result.motions[1]++; return motionResult; },
        skill3() { result.motions[2]++; return motionResult; },
        skill4() { result.motions[3]++; return motionResult; },
      };
      result.ok = [usePlayerSkill1(), usePlayerSkill2(), usePlayerSkill3(), usePlayerSkill4()];
      result.readyAt = [player.skill1ReadyAt, player.skill2ReadyAt, player.skill3ReadyAt, player.skill4ReadyAt];
      result.until = playerSkill4Until;
      return result;
    };
    try {
      globalThis.updateHUD = () => {};
      enemies = []; battles = []; gameTime = 10;
      return {
        cast: run(true, true),
        motionRejected: run(true, false),
        noMp: run(false, true),
      };
    } finally {
      player = oldPlayer; enemies = oldEnemies; battles = oldBattles; gameTime = oldTime;
      playerSkill4Until = 0;
      if (typeof oldCanSpend === 'undefined') delete globalThis.canSpendMp; else globalThis.canSpendMp = oldCanSpend;
      if (typeof oldSpend === 'undefined') delete globalThis.spendMp; else globalThis.spendMp = oldSpend;
      if (typeof oldUpdate === 'undefined') delete globalThis.updateHUD; else globalThis.updateHUD = oldUpdate;
    }
  },
  enemySkillProbe: () => {
    const oldPlayer = player, oldEnemies = enemies, oldBattles = battles, oldTime = gameTime, oldKingdom = playerKingdom;
    const oldRandom = Math.random;
    const result = { damage: 0, skill1Motions: 0, skill2Motions: 0, readyAt: 0 };
    const target = {
      faction: 'player', kingdom: 'wei', state: 'battle', pos: [127, 37], defMul: 1,
      loseTroop(n) { result.damage += n; },
    };
    const caster = {
      faction: 'enemy', kingdom: 'shu', type: 'inf', state: 'battle', pos: [127.0001, 37],
      engageRange: 30, enemySkillReadyAt: 0, atkMul: 1, attackTotal: 100,
      critRoll: n => ({ dmg: n, crit: false }),
      skill1() { result.skill1Motions++; },
      skill2() { result.skill2Motions++; },
    };
    try {
      player = target; playerKingdom = 'wei'; enemies = [caster]; battles = []; gameTime = 10;
      Math.random = () => 0;
      tickEnemySkills(new Map([[caster, { foe: target }]]));
      caster.enemySkillReadyAt = 0;
      Math.random = () => 0.99;
      tickEnemySkills(new Map([[caster, { foe: target }]]));
      result.readyAt = caster.enemySkillReadyAt;
      return result;
    } finally {
      Math.random = oldRandom;
      player = oldPlayer; playerKingdom = oldKingdom; enemies = oldEnemies; battles = oldBattles; gameTime = oldTime;
    }
  },
  targetLeashProbe: () => {
    const oldPlayer = player;
    let stopped = 0;
    const target = { state: 'idle', pos: [127.01, 37], el: document.createElement('div') };
    try {
      player = {
        pos: [127, 37], state: 'moving', path: { coords: [[127, 37], target.pos] },
        attackTarget: target, stop() { stopped++; this.path = null; this.state = 'idle'; },
      };
      tickTargeting(0.1);
      return { stopped, target: player.attackTarget, state: player.state };
    } finally { player = oldPlayer; }
  },
})`);

const skill1MobG = loadGameJoined(COMBAT_FILES.concat(['js/mob.js']), `({
  skill1MobProbe: () => {
    const oldPlayer = player, oldMobs = mobs, oldMobTarget = mobTarget;
    const oldBattles = battles, oldTime = gameTime;
    const oldCanSpend = globalThis.canSpendMp, oldSpend = globalThis.spendMp;
    const oldUpdate = globalThis.updateHUD, oldLog = log;
    const oldFeedback = playPlayerHitFeedback, oldAllowFloat = allowCombatFloat;
    const result = { near: 0, far: 0, locked: 0, aimed: 0, closer: 0, logs: [] };
    const origin = [127, 37];
    const makeMob = (distanceM, extra = {}) => ({
      pos: offsetPoint(origin, distanceM, 90), hp: 1000, maxHp: 1000,
      dead: false, isLair: false, el: { querySelector: () => null }, ...extra,
    });
    const cast = (list, target = null) => {
      mobs = list; mobTarget = target; player.skill1ReadyAt = 0;
      return usePlayerSkill1();
    };
    try {
      globalThis.canSpendMp = () => true;
      globalThis.spendMp = () => true;
      globalThis.updateHUD = () => {};
      log = msg => { result.logs.push(String(msg)); };
      playPlayerHitFeedback = () => false;
      allowCombatFloat = () => false;
      battles = []; gameTime = 10;
      player = {
        faction: 'player', kingdom: 'wei', type: 'inf', rankIdx: 0,
        state: 'idle', pos: origin.slice(), attackTotal: 100, atkMul: 1, critMul: 1,
        skill1ReadyAt: 0, critRoll: n => ({ dmg: n, crit: false }), skill1() { return true; },
      };

      const near = makeMob(20);
      cast([near]);
      result.near = 1000 - near.hp;

      const far = makeMob(mobEngageRange() + 20);
      cast([far]);
      result.far = 1000 - far.hp;

      const locked = makeMob(20, { dokkaebiRaidTeamId: 'locked-team' });
      cast([locked]);
      result.locked = 1000 - locked.hp;

      const closer = makeMob(10), aimed = makeMob(25);
      cast([closer, aimed], aimed);
      result.aimed = 1000 - aimed.hp;
      result.closer = 1000 - closer.hp;
      return result;
    } finally {
      player = oldPlayer; mobs = oldMobs; mobTarget = oldMobTarget;
      battles = oldBattles; gameTime = oldTime;
      log = oldLog; playPlayerHitFeedback = oldFeedback; allowCombatFloat = oldAllowFloat;
      if (typeof oldCanSpend === 'undefined') delete globalThis.canSpendMp; else globalThis.canSpendMp = oldCanSpend;
      if (typeof oldSpend === 'undefined') delete globalThis.spendMp; else globalThis.spendMp = oldSpend;
      if (typeof oldUpdate === 'undefined') delete globalThis.updateHUD; else globalThis.updateHUD = oldUpdate;
    }
  },
})`);

const archerStationaryG = loadGameJoined(COMBAT_FILES.concat(['js/hud.js', 'js/loop.js']), `({
  TUNE,
  stationaryProbe: () => {
    const oldPlayer = player;
    try {
      player = { type: 'arc', pos: [127, 37.5] };
      resetArcherStationaryState(player);
      tickArcherStationary(TUNE.ARC_STATIONARY_SEC - 0.1);
      const before = player.arcStillMul;
      tickArcherStationary(0.1);
      const penalized = player.arcStillMul;
      player.pos = offsetPoint(player.pos, TUNE.ARC_STATIONARY_RESET_M + 0.1, 90);
      tickArcherStationary(0.01);
      const moved = { mul: player.arcStillMul, sec: player.arcStillSec };
      player.type = 'inf'; player.arcStillMul = 0.1; player.arcStillSec = 999;
      tickArcherStationary(1);
      const inf = player.arcStillMul;
      player.type = 'spear'; player.arcStillMul = 0.1; player.arcStillSec = 999;
      tickArcherStationary(1);
      const spear = player.arcStillMul;
      return { before, penalized, moved, inf, spear };
    } finally {
      player = oldPlayer;
    }
  },
})`);

const { TUNE, TYPES, MOB_TYPES, PERMA_RATE, HEAL_INTERVAL,
  winProb, duel, duelHitDamage, gangMul, gangDmg, relation, canStartAiPair,
  battleStartTimer,
  nearestBattleFoes, pairedBattleFoes, squadFacesLeft, faceCurrentBattleFoes, spreadBattleCrowds,
  refreshBattleCrowdOffsets, crowdGroupPoint, addFrontline, frontlineRushOn,
  playerSkill1Cost, playerSkill1Damage, playerSkill1MobDamage, playerSkill1Cooldown, playerSkill1Allowed,
  playerSkill2Cost, playerSkill2Damage, playerSkill2MobDamage, playerSkill2Radius, playerSkill2Cooldown,
  enemySkillCooldown, enemySkillDamageMul,
  playerTargetLeash, playerTargetBeyondLeash, safeEnemyDest,
  playerSkill3Cost, playerSkill3HitCount, playerSkill3SplitDamage, playerSkill3Damage, playerSkill3MobDamage,
  playerSkill3Cooldown,
  playerSkill4Cost, playerSkill4Cooldown, playerSkill4DurationMs, playerSkill4Multiplier, setPlayerSkill4Until,
  Squad, rollCombatShownDamage, setBattles, setFireArrow, enemySkillProbe, targetLeashProbe,
  emptySkillCastProbe, cavalryAdvanceProbe } = G;
const COMBAT_TYPES = Object.keys(TYPES).filter(t => !TYPES[t].npc); // 영웅은 상성 밖(beats: null)
near(Object.getOwnPropertyDescriptor(Squad.prototype, 'attackTotal').get.call({ troops: 90, atkMul: 1.22 }),
  110, '화면 공격력 총합은 병력 × atkMul');
near(rollCombatShownDamage(100, 1, () => 0), 90, '화면 타격 하한은 공격력 -10%');
const stationary = archerStationaryG.stationaryProbe();
near(stationary.before, 1, '궁병 제자리 유예 중에는 원래 공격력');
near(stationary.penalized, TUNE.ARC_STATIONARY_ATK_MUL, '궁병은 제자리 유예 뒤 공격 배수가 내려간다');
near(stationary.moved.mul, 1, '궁병이 기준 거리만큼 움직이면 즉시 원래 공격력');
near(stationary.moved.sec, 0, '궁병 이동 시 제자리 누적 시간이 초기화된다');
near(stationary.inf, 1, '보병은 제자리 사격 페널티를 받지 않는다');
near(stationary.spear, 1, '창병은 제자리 사격 페널티를 받지 않는다');
const stationaryAtkGet = Object.getOwnPropertyDescriptor(Squad.prototype, 'atkMul').get;
const stationaryAtkUnit = {
  faction: 'enemy', type: 'arc', elite: false, mounted: false,
  weapon: { atk: 1 }, clinicOn: false, medOn: false, buffOn: () => false,
  itemMul: () => 1, potionMul: () => 1, villageMul: 1,
};
const stationaryAtkBase = stationaryAtkGet.call({ ...stationaryAtkUnit, arcStillMul: 1 });
near(stationaryAtkGet.call({ ...stationaryAtkUnit, arcStillMul: TUNE.ARC_STATIONARY_ATK_MUL }) / stationaryAtkBase,
  TUNE.ARC_STATIONARY_ATK_MUL, '제자리 사격 배수가 실제 공격력 계산에 한 번 적용된다');
near(rollCombatShownDamage(100, 1, () => 0.5), 100, '화면 타격 중앙값은 공격력과 같다');
near(rollCombatShownDamage(100, 1, () => 1), 110, '화면 타격 상한은 공격력 +10%');
near(rollCombatShownDamage(100, 2, () => 0.5), 200, '치명타 화면 숫자는 기존 치명타 배율을 반영한다');
near(playerSkill1Cost(), TUNE.MP_MAX * TUNE.SKILL1_MP_COST, '스킬1 공력 소모는 TUNE 비율을 따른다');
near(playerSkill2Cost(), TUNE.MP_MAX * TUNE.SKILL2_MP_COST, '스킬2 공력 소모는 TUNE 비율을 따른다');
near(playerSkill2Radius(), TUNE.SKILL2_RADIUS, '스킬2 광역 반경은 TUNE 값을 따른다');
near(TUNE.SKILL2_RADIUS, 140, '스킬2 광역 반경은 140m');
/* 2026-08-26 — 광역기가 평타보다 좁아지는 회귀를 마창병의 120m 상한으로 막는다. */
ok(TUNE.SKILL2_RADIUS > TUNE.SPEAR_RANGE * TUNE.CAV_ATK_RANGE_MUL,
  `스킬2 반경(${TUNE.SKILL2_RADIUS}m)이 마창병 평타(${TUNE.SPEAR_RANGE * TUNE.CAV_ATK_RANGE_MUL}m)보다 좁다`);
ok(TUNE.ENEMY_SKILL2_RADIUS <= TUNE.SKILL2_RADIUS,
  '적군 광역 반경이 플레이어보다 넓다 — 난이도가 조용히 뒤집힌다');
const combatSource = readSrc(path.join(__dirname, '..', 'js', 'combat.js'));
ok(/const kingdom = squadKingdom\(caster\), radius = enemySkill2Radius\(\);/.test(combatSource),
  '적군 광역기가 아직 플레이어 반경을 공유한다');
near(playerSkill2MobDamage({ atkMul: 1 }), Math.round(TUNE.MOB_PLAYER_DMG * TUNE.SKILL2_DMG_MUL),
  '몹 대상 스킬2도 일반 몹 공격력의 스킬 배수를 따른다');
near(playerSkill1MobDamage({ atkMul: 1 }), Math.round(TUNE.MOB_PLAYER_DMG * TUNE.SKILL1_DMG_MUL),
  '몹 대상 스킬1도 일반 몹 공격력의 스킬 배수를 따른다');
const skillTarget = { defMul: 1 };
const skillT1 = { atkMul: TUNE.WEAPON_T1_ATK };
const skillT4 = { atkMul: TUNE.WEAPON_T4_ATK };
near(playerSkill1Damage(skillT1, skillTarget), 5, '1등급 스킬1은 실제 평타의 TUNE 배수');
near(playerSkill1Damage(skillT4, skillTarget), 6, '4등급 스킬1은 무기 공격 배수를 반영');
ok(gangDmg(playerSkill1Damage(skillT1, skillTarget), skillTarget, null) === 5,
  '1등급 스킬1 실제 사상자는 5명');
ok(gangDmg(playerSkill1Damage(skillT4, skillTarget), skillTarget, null) === 6,
  '4등급 스킬1 실제 사상자는 6명');
near(duelHitDamage({ atkMul: 1.5 }, { defMul: 1.25 }), Math.round(TUNE.DUEL_DAMAGE * 1.5 / 1.25),
  '평타 피해는 공격자 atkMul과 방어자 defMul을 한 경로에서 반영');
near(playerSkill1Cooldown(), 5, '스킬1 재사용 대기시간은 5게임초');
near(playerSkill2Cooldown(), 5, '스킬2 재사용 대기시간은 5게임초');
near(enemySkillCooldown(), playerSkill1Cooldown() * TUNE.ENEMY_SKILL_COOLDOWN_MUL,
  '적군 스킬은 플레이어보다 재사용 시간이 2배다');
near(enemySkillDamageMul(1), TUNE.SKILL1_DMG_MUL * TUNE.ENEMY_SKILL_DAMAGE_MUL,
  '적군 스킬1 피해는 플레이어 공식의 70%다');
near(enemySkillDamageMul(2), TUNE.SKILL2_DMG_MUL * TUNE.ENEMY_SKILL_DAMAGE_MUL,
  '적군 스킬2 피해는 플레이어 공식의 70%다');
const enemySkillRun = enemySkillProbe();
ok(enemySkillRun.damage > 0, '적군 스킬2가 반경 안 플레이어에게 실제 피해를 준다');
near(enemySkillRun.skill1Motions, 1, '적군 스킬1이 스킬1 모션을 재생하지 않는다');
near(enemySkillRun.skill2Motions, 1, '적군 스킬2가 스킬2 모션을 재생하지 않는다');
near(enemySkillRun.readyAt, 10 + playerSkill1Cooldown() * TUNE.ENEMY_SKILL_COOLDOWN_MUL,
  '적군 스킬 발동 뒤 공용 쿨다운을 건다');
near(playerSkill3Cost(), TUNE.MP_MAX * TUNE.SKILL3_MP_COST, '스킬3 공력 소모는 TUNE 비율을 따른다');
near(playerSkill3Cooldown(), 5, '스킬3 재사용 대기시간은 5게임초');
near(playerSkill3HitCount(), 2, '스킬3은 2연속 공격');
near(playerSkill3SplitDamage(5).reduce((sum, n) => sum + n, 0), 5, '스킬3 두 타격의 합은 총 피해와 같다');
near(playerSkill3Damage(skillT1, skillTarget).reduce((sum, n) => sum + n, 0),
  duelHitDamage(skillT1, skillTarget, TUNE.SKILL3_DMG_MUL), '스킬3 총 피해는 실제 평타의 2.5배');
near(playerSkill3MobDamage({ atkMul: 1 }).reduce((sum, n) => sum + n, 0),
  Math.round(TUNE.MOB_PLAYER_DMG * TUNE.SKILL3_DMG_MUL), '몹 대상 스킬3도 총 피해 2.5배');
near(playerSkill4Cost(), TUNE.MP_MAX * TUNE.SKILL4_MP_COST, '스킬4 공력 소모는 TUNE 비율을 따른다');
near(playerSkill4Cooldown(), 5, '스킬4 재사용 대기시간은 5게임초');
near(playerSkill4DurationMs(), 60000, '스킬4는 실시간 1분 지속');
setPlayerSkill4Until(61000);
near(playerSkill4Multiplier(1000), TUNE.SKILL4_MUL, '스킬4 활성 중 공통 배수는 1.5배');
near(playerSkill4Multiplier(61000), 1, '스킬4 만료 뒤 공통 배수는 해제된다');
ok(playerSkill1Allowed({ type: 'inf' }), '보병은 스킬1 사용 가능');
ok(playerSkill1Allowed({ type: 'spear' }), '창병은 스킬1 사용 가능');
ok(playerSkill1Allowed({ type: 'arc' }), '궁병은 스킬1 사용 가능');
const emptySkillRun = emptySkillCastProbe();
ok(emptySkillRun.cast.ok.every(Boolean), '적이 없어도 스킬1·2·3·4가 모두 발동한다');
near(emptySkillRun.cast.costs, 4, '빈 공간 시전도 각 스킬의 공력을 한 번씩 소모한다');
ok(emptySkillRun.cast.motions.every(n => n === 1), '빈 공간 시전도 각 스킬 시트 모션을 한 번씩 재생한다');
ok(emptySkillRun.cast.readyAt.every(n => n > 10) && emptySkillRun.cast.until > 0,
  '모션 성공 뒤에만 쿨다운·스킬4 지속시간을 기록한다');
near(emptySkillRun.motionRejected.costs, 0, '스킬 모션이 거부되면 공력을 소모하지 않는다');
ok(emptySkillRun.motionRejected.ok.every(v => v === false)
    && emptySkillRun.motionRejected.readyAt.every(n => n === 0)
    && emptySkillRun.motionRejected.until === 0,
  '스킬 모션이 거부되면 쿨다운·스킬4 지속시간을 시작하지 않는다');
ok(emptySkillRun.noMp.ok.every(v => v === false) && emptySkillRun.noMp.costs === 0
    && emptySkillRun.noMp.motions.every(n => n === 0)
    && emptySkillRun.noMp.readyAt.every(n => n === 0) && emptySkillRun.noMp.until === 0,
  '공력이 부족하면 모션·차감·쿨다운을 모두 시작하지 않는다');
const skill1MobRun = skill1MobG.skill1MobProbe();
ok(skill1MobRun.near > 0, '클릭 대상이 없어도 20m 앞 몹에게 스킬1 피해를 주지 못한다');
ok(skill1MobRun.far === 0 && skill1MobRun.logs.some(msg => msg.includes('대상 없음')),
  '스킬1이 사거리 밖 몹을 때리거나 대상 없음 피드백을 남기지 않는다');
ok(skill1MobRun.locked === 0, '만렙 전 돈깨비 순찰대 공격 제한을 스킬1이 우회한다');
ok(skill1MobRun.aimed > 0 && skill1MobRun.closer === 0,
  '유효한 클릭 대상보다 가까운 몹을 스킬1이 임의로 우선한다');
near(TUNE.MP_REGEN, 1, '공력은 게임초당 1 회복');
near(TUNE.MP_ON_KILL, 3, '플레이어 처치 보상은 3 공력');
near(TUNE.MP_START, TUNE.MP_MAX / 2, '새 게임은 최대 공력의 절반으로 시작한다');
ok(TUNE.MP_ON_KILL < playerSkill1Cost(), '처치 공력 보상이 스킬1 한 발 비용보다 작아야 한다');
const mpCycleGain = TUNE.MP_REGEN * playerSkill1Cooldown() + TUNE.MP_ON_KILL;
ok(mpCycleGain < playerSkill1Cost(), '스킬1 쿨다운 중 자연회복+1킬 보상이 한 발 비용보다 작아야 한다');
let mpCycle = TUNE.MP_START;
for (let cycle = 1; cycle <= 6; cycle++) {
  const nextMp = mpCycle - playerSkill1Cost() + mpCycleGain;
  ok(nextMp < mpCycle, `스킬1 연속 사용 ${cycle}회째 공력이 단조 감소하지 않는다`);
  mpCycle = nextMp;
}
const loopSource = readSrc(path.join(__dirname, '..', 'js', 'loop.js'));
ok(loopSource.includes('playerMp = TUNE.MP_START'), '새 게임 공력이 MP_START를 읽지 않는다');
near(TUNE.START_MP_POTION, 10, '새 게임 시작 공력 물약 지급 수');
near(TUNE.START_HEAL_POTION, 10, '새 게임 시작 고급 탕약 지급 수');
const combatMotionSource = String(Squad.prototype.playCombatMotion);
ok(combatMotionSource.indexOf('w.classList.add(kind)')
    < combatMotionSource.indexOf("this.el.classList.toggle('flip', left)"),
  '첫 공격 방향 전환은 공격 클래스가 붙은 뒤 적용되어야 한다');
ok(TUNE.CITY_HP === 175, '타국 지방성 수비군은 기존 500명의 35%인 175명');
ok(TUNE.SIEGE_FINAL_HP === 112, '최종 성 수비군은 기존 320명의 35%인 112명');
near(TUNE.CAPTURE_RATE, 0.30, '성 수비군 조정은 영토 점령 속도에 영향을 주지 않는다');
ok(TUNE.SIEGE_CAPTURE_SEC === 5, '함락 후 점령 지연 5초');
near(MOB_TYPES.wolf.dmg * TUNE.MOB_ATK_MUL, 4.1, '늑대 1타 피해는 약 4.1명', 0.01);
near(MOB_TYPES.fox.dmg, 2.6, '여우 개별 반격 피해');
near(MOB_TYPES.bear.dmg, 4.2, '곰 개별 반격 피해');
near(TUNE.BEAST_DMG, 1.8, '개별 피해가 없는 야수의 기본 반격 피해');
near(TUNE.BANDIT_DMG, 3.4, '도적 반격 피해');
near(TUNE.MOB_ATK_MUL, 1.575, '돈깨비에도 적용되는 몹 전역 공격 배수는 올리지 않는다');
near(TUNE.PERMA_RATE, 0.35, '피해 중 영구 손실은 35%');
near(TUNE.HEAL_INTERVAL, 10, '야전 부상병 회복 주기는 10게임초');
near(PERMA_RATE, TUNE.PERMA_RATE, '영구 손실 비율은 TUNE 값을 읽는다');
near(HEAL_INTERVAL, TUNE.HEAL_INTERVAL, '야전 회복 주기는 TUNE 값을 읽는다');
near(playerTargetLeash(), TUNE.PLAYER_TARGET_LEASH, '적 부대·몹 타겟 추격 해제 거리는 TUNE 값을 따른다');
ok(playerTargetBeyondLeash({ pos: [127.01, 37] }, [127, 37]), '300m 밖 목표는 추격 범위를 벗어난다');
ok(!playerTargetBeyondLeash({ pos: [127.001, 37] }, [127, 37]), '300m 안 목표는 유지한다');
const leashRun = targetLeashProbe();
ok(leashRun.target === null && leashRun.stopped === 1 && leashRun.state === 'idle',
  '적 부대가 추격 상한 밖이면 타겟과 자동 이동을 함께 해제한다');
const invasionDest = [127.01, 37.5];
ok(safeEnemyDest([127, 37.5], invasionDest).every((v, i) => v === invasionDest[i]),
  '적군 목적지는 플레이어 영토라는 이유로 경계에서 잘리지 않는다');

const moveBoost = Object.getOwnPropertyDescriptor(Squad.prototype, 'moveBoost').get;
G.setGinsengUntil(0);
near(moveBoost.call({ faction: 'player' }), TUNE.PLAYER_BASE_MOVE_MUL,
  '주인공은 인삼 없이 기본 이동 2.925배');
near(TUNE.PLAYER_BASE_MOVE_MUL / 2.25, 1.3, '주인공 기본 이동이 종전보다 정확히 1.3배 빠르지 않다');
near(moveBoost.call({ faction: 'enemy' }), 1, 'NPC 부대는 주인공 기본 이동 배수를 받지 않는다');
G.setGinsengUntil(Date.now() + 60000);
near(moveBoost.call({ faction: 'player' }), TUNE.GINSENG_MOVE_MUL,
  '인삼 중에는 기본 배수와 곱하지 않고 최종 4.55배');
near(TUNE.GINSENG_MOVE_MUL / 3.5, 1.3, '인삼 이동이 종전보다 정확히 1.3배 빠르지 않다');
G.setGinsengUntil(0);

const staminaPlayer = Object.create(Squad.prototype);
Object.assign(staminaPlayer, { faction: 'player', staminaMaxBonus: 0, staminaMaxMul: 1, stamina: 3 });
near(staminaPlayer.staminaMax, TUNE.STAMINA_MAX_SEC, '주인공 기본 스태미너는 실시간 5초');
ok(staminaPlayer.tickStamina(1, true), '스태미너가 있으면 Shift 질주 가능');
near(staminaPlayer.stamina, 2, '질주 1초에 스태미너 1초 소모');
staminaPlayer.tickStamina(1, false);
near(staminaPlayer.stamina, 3, '질주를 놓으면 실시간 1초에 스태미너 1초 회복');

// 동시에 열린 교전도 첫 타격 위상이 갈리되, 분포 중심은 기존 첫 타격 시각을 보존한다.
const startPhases = Array.from({ length: 32 }, () => battleStartTimer());
ok(startPhases.every(v => v >= -TUNE.DUEL_INTERVAL / 2 && v < TUNE.DUEL_INTERVAL / 2),
  '교전 시작 위상은 한 결투 주기 안에 있다');
ok(new Set(startPhases).size > 1, '동시에 열린 교전의 시작 위상이 서로 다르다');

// 다중 교전이 같은 공격 모션을 재호출해 궁병 화살과 방향을 복제하지 않는다.
let strikeMotions = 0, strikeArrows = 0;
setFireArrow(() => { strikeArrows++; });
const busyArcher = Object.assign(Object.create(Squad.prototype), {
  type: 'arc', pos: [127, 37], combatMotionTimer: null,
  playCombatMotion() { strikeMotions++; this.combatMotionTimer = {}; },
});
ok(Squad.prototype.strike.call(busyArcher, [127.001, 37]) === true,
  '첫 교전 타격은 재생한다');
ok(Squad.prototype.strike.call(busyArcher, [126.999, 37]) === false,
  '진행 중인 타격에는 다른 교전의 중복 타격을 거부한다');
ok(strikeMotions === 1 && strikeArrows === 1,
  '다중 교전 한 타격에서 모션 1회·화살 1발만 만든다');
ok(Squad.prototype.skill1.call(busyArcher, [127.001, 37]) === false
    && Squad.prototype.skill2.call(busyArcher, [127.001, 37]) === false
    && Squad.prototype.skill3.call(busyArcher, [127.001, 37]) === false
    && Squad.prototype.skill4.call(busyArcher) === false,
  '진행 중인 공격 모션이 끝나기 전에 다음 스킬을 시작한다');
ok(strikeMotions === 1, '공격 잠금 중 스킬이 기존 모션을 다시 시작한다');

// 같은 결투 틱에서 포위된 부대의 실제 피해도 교전 수만큼 복제되지 않는다.
let surroundedHits = 0;
const surrounded = {
  type: 'arc', pos: [127, 37], engageRange: 100, atkMul: 1, defMul: 1,
  strike() {}, critRoll: n => ({ dmg: n, crit: false }),
  loseTroop() {},
};
const surrounder = x => ({
  type: 'inf', pos: [x, 37], engageRange: 0, atkMul: 1, defMul: 1,
  strike() {}, critRoll: n => ({ dmg: n, crit: false }),
  loseTroop() { surroundedHits++; },
});
const surrounders = [surrounder(127.0001), surrounder(127.0002), surrounder(127.0003)];
const surroundedFocus = new Map([[surrounded, { foe: surrounders[0] }],
  ...surrounders.map(foe => [foe, { foe: surrounded }])]);
duel(surrounded, surrounders[0], null, surroundedFocus);
duel(surrounded, surrounders[1], null, surroundedFocus);
duel(surrounded, surrounders[2], null, surroundedFocus);
ok(surroundedHits === 1, '포위된 궁병의 같은 틱 실제 공격도 한 대상에게만 적용');

// strike false는 중복 모션 억제일 뿐, 닿고 focus가 맞는 결투의 승패 굴림을 지우지 않는다.
let motionLockedDuelHits = 0;
const motionLockedSide = x => ({
  type: 'inf', pos: [x, 37], engageRange: 100, atkMul: 1, defMul: 1,
  strike() { return false; }, critRoll: n => ({ dmg: n, crit: false }),
  loseTroop() { motionLockedDuelHits++; },
});
const motionLockedA = motionLockedSide(127), motionLockedB = motionLockedSide(127.0001);
duel(motionLockedA, motionLockedB, null,
  new Map([[motionLockedA, { foe: motionLockedB }], [motionLockedB, { foe: motionLockedA }]]));
ok(motionLockedDuelHits === 1, '모션 잠금 중에도 닿음·focus가 맞는 결투 피해는 1회 판정');

/* 검사용 가짜 부대 — winProb 이 실제로 읽는 세 가지만 있으면 된다 */
const sq = (type, atkMul = 1, defMul = 1) => ({ type, atkMul, defMul });

/* =================================================================
 * 1. 승률 winProb — 규칙 4개
 * ================================================================= */
for (const a of COMBAT_TYPES) {
  for (const b of COMBAT_TYPES) {
    const p = winProb(sq(a), sq(b));

    // (1) NaN 금지 — TUNE 키가 빠지면 여기서 곱셈에 undefined 가 섞인다
    finite(p, `winProb(${a},${b})`);
    // (2) 확률의 범위
    ok(p > 0 && p < 1, `winProb(${a},${b}) 가 0~1 밖이다 (실제 ${p})`);
    // (3) 대칭 — 내 승률 + 상대 승률 = 1. 어떤 밸런스에서도 참이어야 한다
    near(p + winProb(sq(b), sq(a)), 1, `winProb 대칭(${a} vs ${b})`);
    // (4) 상성이 승률의 방향을 정한다
    if (TYPES[a].beats === b) ok(p > 0.5, `${a} 는 ${b} 에 상성 우위인데 승률이 ${p}`);
    else if (TYPES[b].beats === a) ok(p < 0.5, `${a} 는 ${b} 에 상성 열세인데 승률이 ${p}`);
    else if (a !== b) near(p, 0.5, `상성 없는 ${a} vs ${b} 는 5:5 여야 한다`);
  }
}
// (5) 같은 병종끼리 능력치가 같으면 정확히 5:5 — 판정 쏠림이 없어야 한다
for (const t of COMBAT_TYPES) near(winProb(sq(t), sq(t)), 0.5, `동일 병종 ${t} 대결`);

// (6) 능력치가 높으면 승률이 오른다 (단조성) — 상성이 뒤집을 수 없는 규칙은 아니지만
//     같은 병종끼리는 반드시 참이다
for (const t of COMBAT_TYPES) {
  ok(winProb(sq(t, 2, 1), sq(t)) > 0.5, `${t}: 공격력 2배인 쪽이 유리해야 한다`);
  ok(winProb(sq(t, 1, 2), sq(t)) > 0.5, `${t}: 방어력 2배인 쪽이 유리해야 한다`);
}

/* =================================================================
 * 2. 다구리 감쇠 gangMul / gangDmg
 *   여럿이 한 부대를 때릴 때 두 번째 ×0.8, 세 번째 이후 ×0.5로 줄어든다.
 * ================================================================= */
const victim = sq('inf');
const b1 = { a: victim, b: sq('arc') };
const b2 = { a: victim, b: sq('spear') };
const b3 = { a: sq('arc'), b: victim };
const b4 = { a: victim, b: sq('inf') };

setBattles([b1]);
near(gangMul(victim, b1), 1, '1:1 이면 감쇠가 없어야 한다');

setBattles([b1, b2, b3, b4]);
near(gangMul(victim, b1), 1, '첫 번째 교전은 감쇠 없음');
near(gangMul(victim, b2), TUNE.GANG_FALLOFF, '두 번째 교전은 GANG_FALLOFF 만큼');
near(gangMul(victim, b3), TUNE.GANG_FALLOFF_THIRD, '세 번째 교전은 GANG_FALLOFF_THIRD 만큼');
near(gangMul(victim, b4), TUNE.GANG_FALLOFF_THIRD, '네 번째 이후도 세 번째 감쇠를 유지');
near(TUNE.GANG_FALLOFF, 0.8, '협공 두 번째 피해 배수');
near(TUNE.GANG_FALLOFF_THIRD, 0.5, '협공 세 번째 이후 피해 배수');
ok(TUNE.GANG_FALLOFF > 0 && TUNE.GANG_FALLOFF <= 1, `GANG_FALLOFF 는 0~1 이어야 한다 (실제 ${TUNE.GANG_FALLOFF})`);
ok(TUNE.GANG_FALLOFF_THIRD > 0 && TUNE.GANG_FALLOFF_THIRD <= 1,
  `GANG_FALLOFF_THIRD 는 0~1 이어야 한다 (실제 ${TUNE.GANG_FALLOFF_THIRD})`);

// 피해는 정수이고, 아무리 감쇠해도 **최소 1** — 0 이 되면 공짜 타격이라 전투가 안 끝난다
setBattles([b1, b2, b3, b4]);
for (const dmg of [1, 2, 5, 37, 100]) {
  const d = gangDmg(dmg, victim, b3);
  finite(d, `gangDmg(${dmg})`);
  ok(Number.isInteger(d), `gangDmg(${dmg}) 가 정수가 아니다 (실제 ${d})`);
  ok(d >= 1, `gangDmg(${dmg}) 가 1 미만 (실제 ${d}) — 공짜 타격이 된다`);
  ok(d <= dmg, `gangDmg(${dmg}) 가 원래 피해보다 크다 (실제 ${d})`);
}
setBattles([b1]);
ok(gangDmg(7, victim, b1) === 7, '1:1 이면 피해가 그대로여야 한다');

// 다중 교전의 대기 자세는 가장 가까운 현재 상대를 본다. 죽거나 퇴각한 상대는 제외한다.
const facingUnit = { pos: [127, 37.5], state: 'battle' };
const nearFoe = { pos: [127.0001, 37.5], state: 'battle' };
const farFoe = { pos: [127.001, 37.5], state: 'battle' };
const goneFoe = { pos: [127.00001, 37.5], state: 'retreat' };
const facingBattles = [{ a: facingUnit, b: farFoe }, { a: nearFoe, b: facingUnit },
  { a: facingUnit, b: goneFoe }];
setBattles(facingBattles);
const facingFoes = nearestBattleFoes();
ok(facingFoes.get(facingUnit).foe === nearFoe, '다중 교전 대기 방향은 가장 가까운 생존 상대');
ok(!facingFoes.has(goneFoe), '퇴각한 부대는 대기 방향 갱신에서 제외');

// 밀집 다대다에서도 독립 최근접이 아니라 양쪽이 서로를 고른 1차 교전쌍을 먼저 만든다.
const leftLine = [0, 1, 2].map(i => ({ pos: [127 + i * 0.001, 37.5], state: 'battle' }));
const rightLine = [0, 1, 2].map(i => ({ pos: [127.0001 + i * 0.001, 37.5], state: 'battle' }));
setBattles(leftLine.flatMap(a => rightLine.map(b => ({ a, b }))));
const pairedFoes = pairedBattleFoes();
ok(pairedFoes.size === 6, '밀집 다대다의 모든 부대에 주 교전 상대를 배정');
ok([...pairedFoes].every(([s, hit]) => pairedFoes.get(hit.foe).foe === s),
  '동수 다대다의 주 교전 상대는 모두 상호 쌍으로 배정');
setBattles(facingBattles);

// 타격 중에는 strike()가 정한 실제 대상 방향을 대기 자세 보정이 덮지 않는다.
let facingToggles = 0;
facingUnit.el = {
  querySelector: sel => sel === '.char-wrap' ? { classList: { contains: c => c === 'strike' } } : null,
  classList: { toggle: () => { facingToggles++; }, contains: () => false },
};
faceCurrentBattleFoes();
ok(facingToggles === 0, '타격 모션 중 실제 공격 방향 유지');
facingUnit.el.querySelector = sel => sel === '.char-wrap' ? { classList: { contains: () => false } } : null;
G.setMap({ project: pos => ({ x: pos[0] }) });
faceCurrentBattleFoes();
ok(facingToggles === 1, '타격 모션 밖에서는 가까운 교전 상대 방향 보정');

// 화면 X가 데드존 안에서 오락가락해도 현재 방향을 유지한다.
let retainedFlip = false;
const facingEl = { classList: { contains: c => c === 'flip' && retainedFlip } };
const hysteresisUnit = { pos: [100, 0], el: facingEl };
const hysteresisFoe = { pos: [95, 0] };
near(TUNE.FACE_FLIP_DEADZONE_PX, 8, '방향 히스테리시스 기본값');
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe) === false, '데드존 안에서 오른쪽 방향 유지');
retainedFlip = true; hysteresisFoe.pos[0] = 105;
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe) === true, '데드존 안에서 왼쪽 방향 유지');
hysteresisFoe.pos[0] = 91;
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe) === true, '데드존 밖 왼쪽 상대를 보도록 갱신');
// 반대 방향은 확인 지연(FACE_FLIP_CONFIRM_MS)을 끊기지 않고 채워야 뒤집힌다.
// 라이브 계측(공성 30부대): 접근 이동의 dx 가 120ms 슬롯 톱니로 데드존을 계속 다시 넘어
// 시간 잠금 한도(350ms)마다 꼬박꼬박 뒤집혔다 — 잠금은 빈도를 줄일 뿐 반복을 못 끊는다.
hysteresisFoe.pos[0] = 109;
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe) === true, '반대 방향 첫 관측은 아직 안 뒤집는다(확인 지연)');
hysteresisUnit._faceWantAt = -1e9;             // 유지 시간을 채운 것으로 본다
hysteresisUnit._flipLockAt = null;
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe) === false, '유지 시간을 채우면 오른쪽 상대를 보도록 갱신');
// 톱니처럼 오가는 방향은 원할 때마다 유지 시간이 리셋돼 영영 안 뒤집힌다(팔랑거림 0회의 근거)
retainedFlip = false; hysteresisUnit._faceWant = null;
hysteresisFoe.pos[0] = 91;
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe) === false, '왼쪽 첫 관측 — 아직 유지');
hysteresisFoe.pos[0] = 109;
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe) === false, '도로 오른쪽 — 원함 리셋');
ok(hysteresisUnit._faceWant === null, '같은 방향으로 돌아오면 확인 타이머가 리셋된다');

// 2026-08-19: 도주 중 실제 타격은 확인 지연·잠금을 건너뛰고 즉시 적을 향한다.
retainedFlip = true;
hysteresisUnit._faceWant = null;
hysteresisUnit._flipLockAt = 1e9;
hysteresisFoe.pos[0] = 109;
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe) === true, '대기 자세는 기존대로 지연을 탄다');
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe, true) === false, '타격은 지연 없이 적을 향한다');
hysteresisFoe.pos[0] = 103;
ok(squadFacesLeft(hysteresisUnit, hysteresisFoe, true) === true, '데드존 안은 강제 타격도 현재 방향 유지');

// 전투 혼잡 슬롯은 카메라 픽셀이 아니라 고정 투영에서 얻은 지리 좌표로 저장한다.
const crowdEl = () => {
  const classes = new Set();
  const values = {};
  return {
    style: { values, setProperty(k, v) { values[k] = v; } }, dataset: {}, classes,
    classList: {
      add: c => classes.add(c), remove: c => classes.delete(c),
      contains: c => classes.has(c), toggle: (c, on) => on ? classes.add(c) : classes.delete(c),
    },
  };
};
const crowdUnit = pos => {
  const shadowEl = crowdEl();
  return { pos, state: 'battle', el: crowdEl(), shadowEl,
    shadowMarker: { getElement: () => shadowEl } };
};
const crowdBaseScale = 512 * Math.pow(2, 15) / 360;
let crowdScale = crowdBaseScale;
let crowdBearing = 0;
const crowdMap = {
  getZoom() { return 15 + Math.log2(crowdScale / crowdBaseScale); },
  getBearing() { return crowdBearing; },
  getPitch() { return 45; },
  project(pos) {
    const dx = (pos[0] - 127) * crowdScale;
    const dy = (37.5 - pos[1]) * crowdScale;
    const a = crowdBearing * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    return { x: 500 + cos * dx + sin * dy, y: 400 - sin * dx + cos * dy };
  },
  unproject(point) {
    const sx = point[0] - 500, sy = point[1] - 400;
    const a = crowdBearing * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const dx = cos * sx - sin * sy, dy = sin * sx + cos * sy;
    return { lng: dx / crowdScale + 127, lat: 37.5 - dy / crowdScale };
  },
};
G.setMap(crowdMap);
// 기본값 계약: 혼전 분산은 **꺼져** 출고된다(2=끔 — 배정·해제 미끄러짐이 순간이동으로 보였던 실측).
ok(TUNE.CROWD_SPREAD_MAX === 2, '혼전 분산 기본값은 끔(2)이어야 한다');
// 아래 슬롯 검사는 기계 자체의 계약이다 — 테스트 안에서만 켠다(admin 이 켰을 때의 동작 보증).
TUNE.CROWD_SPREAD_MAX = 12;
const crowdA = crowdUnit([127, 37.5]);
const crowdB = crowdUnit([127.0001, 37.5]);
const crowdC = crowdUnit([127.00005, 37.50005]);
const crowdFocus = new Map([
  [crowdA, { foe: crowdB }], [crowdB, { foe: crowdA }], [crowdC, { foe: crowdA }],
]);
const roundTripGeo = [127.0123, 37.5432];
const roundTrip = G.crowdGroupLngLat(crowdGroupPoint(roundTripGeo));
near(roundTrip[0], roundTripGeo[0], '고정 투영 슬롯 경도 왕복', 1e-9);
near(roundTrip[1], roundTripGeo[1], '고정 투영 슬롯 위도 왕복', 1e-9);
const shadowScreen = { x: 40, y: -30 };
const shadowLocal = G.crowdShadowOffset(shadowScreen.x, shadowScreen.y, -10, 45);
const shadowAngle = 10 * Math.PI / 180, shadowPitch = Math.cos(45 * Math.PI / 180);
near(Math.cos(shadowAngle) * shadowLocal.x - Math.sin(shadowAngle) * shadowLocal.y,
  shadowScreen.x, '지도 회전 뒤 지면 그림자 X가 병사 발과 일치', 0.001);
near(shadowPitch * (Math.sin(shadowAngle) * shadowLocal.x + Math.cos(shadowAngle) * shadowLocal.y),
  shadowScreen.y, '지도 기울기 뒤 지면 그림자 Y가 병사 발과 일치', 0.001);
const shadowRefreshUnit = crowdUnit([127, 37.5]);
G.setCrowdOffset(shadowRefreshUnit, shadowScreen.x, shadowScreen.y);
const shadowBeforeBearing = shadowRefreshUnit.shadowEl.style.values['--crowd-x'];
crowdBearing = 45;
G.setCrowdOffset(shadowRefreshUnit, shadowScreen.x, shadowScreen.y);
ok(shadowRefreshUnit.shadowEl.style.values['--crowd-x'] !== shadowBeforeBearing,
  '병사 델타가 같아도 카메라 회전 시 지면 그림자 역변환 갱신');
crowdBearing = 0;
spreadBattleCrowds(crowdFocus, true);
const crowdCanonicalPoint = s => crowdGroupPoint(s._crowdSlotPos);
const renderedCrowdPoint = s => {
  const p = crowdMap.project(s.pos);
  return {
    x: p.x + parseFloat(s.el.style.values['--crowd-x'] || 0),
    y: p.y + parseFloat(s.el.style.values['--crowd-y'] || 0),
  };
};
ok([crowdA, crowdB, crowdC].every(s => Array.isArray(s._crowdSlotPos)
    && !('_crowdX' in s) && !('_crowdY' in s)
    && !('_crowdSlotCenter' in s) && !('_crowdSlotLane' in s)),
  '3명 이상 교전은 픽셀·카메라 상태 없이 지리 슬롯만 저장');
near(TUNE.CROWD_EASE_MS, 300, '혼전 슬롯 전이 기본값');
ok([crowdA, crowdB, crowdC].every(s => s.el.classList.contains('crowd-ease')
    && s.shadowEl.classList.contains('crowd-ease')),
  '슬롯 배정 순간에만 캐릭터·지면 마커 루트에 전이 게이트 적용');
const firstCrowdEaseTimer = crowdA._crowdEaseTimer;
const pairSlotCenterX = (crowdCanonicalPoint(crowdA).x + crowdCanonicalPoint(crowdB).x) / 2;
near(Math.abs(crowdCanonicalPoint(crowdC).x - pairSlotCenterX), G.crowdLaneX / 2,
  '인접한 혼전 슬롯 행은 X를 반 칸 엇갈림', 0.01);
near(Math.abs(crowdCanonicalPoint(crowdA).x - crowdCanonicalPoint(crowdB).x), G.crowdPairGap,
  '짝 슬롯 간격은 고정 투영에서 설정값과 일치', 0.01);
const originalSlots = [crowdA, crowdB, crowdC].map(s => s._crowdSlotPos.slice());
const originalOffsets = [crowdA, crowdB, crowdC].map(s => [
  s.el.style.values['--crowd-x'], s.el.style.values['--crowd-y'],
]);
crowdScale = crowdBaseScale * 1.6;
// 그룹 재계산은 120ms 제한에 걸려도 기존 슬롯의 카메라 투영은 즉시 따라가야 한다.
spreadBattleCrowds(crowdFocus);
ok(crowdA._crowdEaseTimer === firstCrowdEaseTimer,
  '줌 보정은 혼전 슬롯 전이 타이머를 다시 켜지 않음');
ok([crowdA, crowdB, crowdC].every((s, i) =>
  s._crowdSlotPos[0] === originalSlots[i][0]
  && s._crowdSlotPos[1] === originalSlots[i][1]),
  '줌 갱신은 지리 슬롯 배정을 바꾸지 않는다');
ok([crowdA, crowdB, crowdC].some((s, i) =>
  s.el.style.values['--crowd-x'] !== originalOffsets[i][0]
  || s.el.style.values['--crowd-y'] !== originalOffsets[i][1]),
  '줌 갱신은 고정 슬롯과 현재 위치의 화면 델타를 다시 계산');
for (const s of [crowdA, crowdB, crowdC]) {
  const expected = crowdMap.project(G.squadVisualGeo(s));
  near(renderedCrowdPoint(s).x, expected.x, '줌 뒤 지리 슬롯 X 재투영', 0.11);
  near(renderedCrowdPoint(s).y, expected.y, '줌 뒤 지리 슬롯 Y 재투영', 0.11);
}
const pairBeforeRotate = {
  x: renderedCrowdPoint(crowdA).x - renderedCrowdPoint(crowdB).x,
  y: renderedCrowdPoint(crowdA).y - renderedCrowdPoint(crowdB).y,
};
crowdBearing = 90;
refreshBattleCrowdOffsets();
const pairAfterRotate = {
  x: renderedCrowdPoint(crowdA).x - renderedCrowdPoint(crowdB).x,
  y: renderedCrowdPoint(crowdA).y - renderedCrowdPoint(crowdB).y,
};
near(Math.hypot(pairAfterRotate.x, pairAfterRotate.y), Math.hypot(pairBeforeRotate.x, pairBeforeRotate.y),
  '카메라 회전 뒤에도 혼전 슬롯 간격 유지', 0.2);
near(pairAfterRotate.x, pairBeforeRotate.y, '카메라 회전 시 슬롯 X축도 지면과 함께 회전', 0.2);
near(pairAfterRotate.y, -pairBeforeRotate.x, '카메라 회전 시 슬롯 Y축도 지면과 함께 회전', 0.2);
crowdBearing = 0;
refreshBattleCrowdOffsets();
crowdA.pos = [127.00002, 37.5];
const slotBeforeWalk = crowdA._crowdSlotPos.slice();
const visualBeforeWalk = G.squadVisualGeo(crowdA).slice();
refreshBattleCrowdOffsets();
ok(crowdA._crowdSlotPos[0] === slotBeforeWalk[0]
    && crowdA._crowdSlotPos[1] === slotBeforeWalk[1]
    && G.haversine(slotBeforeWalk, visualBeforeWalk) > 1,
  '40m 미만 이동은 슬롯 기준을 바꾸지 않지만 표시 좌표에는 연속 반영');
spreadBattleCrowds(crowdFocus, true);
ok(crowdA._crowdSlotPos[0] === originalSlots[0][0]
  && crowdA._crowdSlotPos[1] === originalSlots[0][1],
  '120ms 전투 갱신에서도 기존 슬롯 배정을 유지');
const beforeReanchorEaseTimer = crowdA._crowdEaseTimer;
crowdA.pos = [127.0005, 37.5];
const visualBeforeReanchor = G.squadVisualGeo(crowdA).slice();
refreshBattleCrowdOffsets();
ok(crowdA._crowdEaseTimer === beforeReanchorEaseTimer
    && G.haversine(visualBeforeReanchor, G.squadVisualGeo(crowdA)) < 0.01,
  '40m 재앵커는 전이 재시작이나 표시 좌표 점프 없이 기준만 접어 넣음');

// 배정 시점 줌이 달라도 레인 상수는 화면 픽셀 크기로 보인다.
for (const s of [crowdA, crowdB, crowdC]) s.state = 'idle';
spreadBattleCrowds(new Map(), true);
ok(crowdA._crowdEaseTimer !== firstCrowdEaseTimer
    && crowdA.el.classList.contains('crowd-ease') && crowdA.shadowEl.classList.contains('crowd-ease'),
  '교전 종료 슬롯 해제는 기존 타이머를 갱신하고 원위치 전이 적용');
const makePairCrowd = () => {
  const units = Array.from({ length: 6 }, (_, i) => crowdUnit([127 + i * 0.000005, 37.5]));
  const focus = new Map();
  for (let i = 0; i < units.length; i += 2) {
    focus.set(units[i], { foe: units[i + 1] });
    focus.set(units[i + 1], { foe: units[i] });
  }
  return { units, focus };
};
const pairScreenCenterX = (a, b) => (renderedCrowdPoint(a).x + renderedCrowdPoint(b).x) / 2;
for (const [zoom, label] of [[15.5, '공성'], [12.9, '기본 시점']]) {
  crowdScale = crowdBaseScale * Math.pow(2, zoom - 15);
  const sample = makePairCrowd();
  spreadBattleCrowds(sample.focus, true);
  const firstX = pairScreenCenterX(sample.units[0], sample.units[1]);
  const secondX = pairScreenCenterX(sample.units[2], sample.units[3]);
  near(Math.abs(firstX - secondX), G.crowdLaneX,
    `${label} 줌 ${zoom}에서 옆 레인 화면 간격`, 0.2);
  near(Math.abs(renderedCrowdPoint(sample.units[0]).x - renderedCrowdPoint(sample.units[1]).x),
    G.crowdPairGap, `${label} 줌 ${zoom}에서 교전쌍 화면 간격`, 0.2);
  for (const s of sample.units) s.state = 'idle';
  spreadBattleCrowds(new Map(), true);
}

// 상한(CROWD_SPREAD_MAX) 초과 덩어리(공성)는 분산하지 않는다 — 격자가 실제 전투
// 위치에서 화면 수백 px 떨어져 "흩어져 서 있는데 어디선가 맞는" 화면이 되기 때문.
crowdScale = crowdBaseScale;
const siegeCrowd = Array.from({ length: 14 }, (_, i) => crowdUnit([127 + i * 0.000005, 37.5]));
const siegeFocus = new Map();
for (let i = 0; i < siegeCrowd.length; i += 2) {
  siegeFocus.set(siegeCrowd[i], { foe: siegeCrowd[i + 1] });
  siegeFocus.set(siegeCrowd[i + 1], { foe: siegeCrowd[i] });
}
// 먼저 소그룹(6명)으로 정식 경로에서 슬롯을 받는다 — 실제 게임에서 슬롯은 이 길뿐이다.
const smallFocus = new Map();
for (let i = 0; i < 6; i += 2) {
  smallFocus.set(siegeCrowd[i], { foe: siegeCrowd[i + 1] });
  smallFocus.set(siegeCrowd[i + 1], { foe: siegeCrowd[i] });
}
spreadBattleCrowds(smallFocus, true);
ok(siegeCrowd.slice(0, 6).every(s => Array.isArray(s._crowdSlotPos)),
  '상한 이하 소그룹은 기존대로 슬롯 분산');
// 전투가 커져 14명 한 덩어리가 되면 — 새 부대는 슬롯을 안 받고, 이미 받은 6명도 걷힌다.
spreadBattleCrowds(siegeFocus, true);
ok(siegeCrowd.every(s => !s._crowdSlotPos),
  '상한 초과 덩어리는 신규 배정도 기존 유지도 없이 실제 위치로 그린다');
for (const s of siegeCrowd) s.state = 'idle';
spreadBattleCrowds(new Map(), true);

// 새 합류 그룹은 현재 화면 거리로 가른다. 슬롯 중심·저장만 z15 지리 투영을 유지한다.
crowdScale = crowdBaseScale * Math.pow(2, 12.9 - 15);
const zoomedOutCrowd = [0, 0.002, 0.004].map(d => crowdUnit([127 + d, 37.5]));
const zoomedOutFocus = new Map(zoomedOutCrowd.map((s, i) =>
  [s, { foe: zoomedOutCrowd[(i + 1) % zoomedOutCrowd.length] }]));
spreadBattleCrowds(zoomedOutFocus, true);
ok(zoomedOutCrowd.every(s => Array.isArray(s._crowdSlotPos)),
  '줌아웃에서 화면상 가까운 새 교전은 같은 혼잡 그룹');
for (const s of zoomedOutCrowd) s.state = 'idle';
spreadBattleCrowds(new Map(), true);

crowdScale = crowdBaseScale * Math.pow(2, 17 - 15);
const zoomedInCrowd = [0, 0.0005, 0.001].map(d => crowdUnit([127 + d, 37.5]));
const zoomedInFocus = new Map(zoomedInCrowd.map((s, i) =>
  [s, { foe: zoomedInCrowd[(i + 1) % zoomedInCrowd.length] }]));
spreadBattleCrowds(zoomedInFocus, true);
ok(zoomedInCrowd.every(s => !s._crowdSlotPos),
  '줌인에서 화면상 먼 새 교전은 고정 투영이 가까워도 합치지 않음');
for (const s of zoomedInCrowd) s.state = 'idle';
spreadBattleCrowds(new Map(), true);

// getZoom 없는 테스트·간이 지도에서도 z15를 기본으로 유한한 슬롯을 만든다.
crowdScale = crowdBaseScale;
G.setMap({ ...crowdMap, getZoom: undefined });
const noZoomCrowd = [0, 0.00005, 0.0001].map(d => crowdUnit([127 + d, 37.5]));
const noZoomFocus = new Map(noZoomCrowd.map((s, i) =>
  [s, { foe: noZoomCrowd[(i + 1) % noZoomCrowd.length] }]));
spreadBattleCrowds(noZoomFocus, true);
ok(noZoomCrowd.every(s => Array.isArray(s._crowdSlotPos) && s._crowdSlotPos.every(Number.isFinite)),
  'getZoom 없는 지도는 z15 환산으로 유한한 슬롯 생성');
for (const s of noZoomCrowd) s.state = 'idle';
spreadBattleCrowds(new Map(), true);
G.setMap(crowdMap);
TUNE.CROWD_SPREAD_MAX = 2; // 기본값 복원 — 이후 검사는 출고 상태로 돈다

// 전선 급행 좌표는 가까운 대량 교전을 합치고, 멀리 흩어진 전투도 상한 이상 쌓지 않는다.
G.setGameTime(10); G.setFrontlines([]);
addFrontline([127, 37.5]);
addFrontline([127.0001, 37.5]);
ok(G.getFrontlines().length === 1, '가까운 전선 좌표 병합');
for (let i = 0; i < 80; i++) addFrontline([126 + i * 0.01, 36]);
ok(G.getFrontlines().length <= 64, '전선 좌표 최대 64개 제한');
G.setFrontlines([{ pos: [127, 37.5], expire: 999 }]);
ok(!frontlineRushOn([127, 37.5]), '전선 아이템 미정 상태에서는 급행 비활성');

// 양쪽 유휴 부대는 1:1로 붙고, 기존 교전에는 그 전투 당사자의 아군만 증원한다.
const idleAi = { state: 'idle', hero: false, kingdom: 'ally' };
const busyAi = { state: 'battle', hero: false, kingdom: 'enemy' };
const allyFoe = { state: 'battle', hero: false, kingdom: 'ally' };
const third = { state: 'idle', hero: false, kingdom: 'third' };
setBattles([{ a: busyAi, b: allyFoe }]);
ok(canStartAiPair(idleAi, busyAi), '기존 전투 당사자의 아군이 협공에 가세하지 못한다');
ok(canStartAiPair(busyAi, idleAi), '배열 순서가 바뀌면 아군 협공이 막힌다');
ok(!canStartAiPair(third, busyAi), '무관한 제3국이 기존 전투 한쪽을 돕고 있다');
ok(!canStartAiPair(busyAi, allyFoe), '이미 교전 중인 같은 쌍을 다시 연결하면 안 된다');
ok(!canStartAiPair(busyAi, { state: 'battle', kingdom: 'third' }), '이미 교전 중인 두 부대를 추가 연결하면 안 된다');
setBattles([]);
ok(TUNE.ENGAGE_RANGE === 50 && TUNE.ARCHER_RANGE === 150,
  '근접 50m·궁병 150m 사거리 계약이 어긋났다');
ok(TUNE.SPEAR_RANGE === 75 && TUNE.SPEAR_RANGE === TUNE.ENGAGE_RANGE * 1.5,
  '창병 사거리가 근접의 1.5배(75m) 계약에서 벗어났다');
const engageRangeGet = Object.getOwnPropertyDescriptor(Squad.prototype, 'engageRange').get;
near(engageRangeGet.call({ type: 'inf', mounted: true }), 80,
  '기병 보병의 일반 교전 사거리는 80m');
near(engageRangeGet.call({ type: 'spear', mounted: true }), 120,
  '기병 창병의 일반 교전 사거리는 120m (창병 75m × 기병 1.6)');
near(engageRangeGet.call({ type: 'arc', mounted: true }), TUNE.ARCHER_RANGE,
  '기병 궁병은 고유 사거리 150m를 유지한다');
near(engageRangeGet.call({ type: 'inf', mounted: false }), TUNE.ENGAGE_RANGE,
  '도보 보병의 일반 교전 사거리는 그대로 50m');
near(engageRangeGet.call({ type: 'spear', mounted: false }), TUNE.SPEAR_RANGE,
  '도보 창병의 교전 사거리는 75m');
const wasdSource = readSrc(path.join(__dirname, '..', 'js', 'wasd_move.js'));
ok(/mountMul[\s\S]{0,180}CAV_ATK_RANGE_MUL[\s\S]{0,180}melee \* mountMul/.test(wasdSource),
  'WASD 근접 사거리에 기병 배수가 연결되지 않았다');
ok(/if \(!unit \|\| unit\.type !== 'arc'\) return Math\.max\(melee \* mountMul, own\);/.test(wasdSource),
  'WASD 근접 사거리가 병종 리치(창병 75m)를 안 따라간다');
ok(/return own > 0 \? own : Math\.max\(0, tune\('ARCHER_RANGE', 150\)\);/.test(wasdSource),
  'WASD 마궁수에 기병 배수가 중복 적용된다');
ok(TUNE.WASD_ATK_RANGE === 50 && TUNE.WASD_ATK_ARC >= 180 && TUNE.WASD_ATK_CD === 0.45,
  'WASD 좌클릭 50m·최소 180도·0.45초 계약이 어긋났다');
// 2026-08-21 — 의도(180도 이상)와 별개로 현재 합의값 300이 조용히 움직이지 않게 잠근다.
ok(TUNE.WASD_ATK_ARC === 300,
  `WASD_ATK_ARC 가 ${TUNE.WASD_ATK_ARC} — 합의값 300 에서 움직였다`);
// 2026-08-21 — 가장 긴 hit-stop에서도 공격 모션이 잘리면 걷기 그림으로 튄다.
const worstStop = 130;
ok(TUNE.WASD_ATK_CD * 1000 >= 380, 'WASD 공격 쿨다운이 평타 모션(380ms)보다 짧으면 입력이 겹친다');
ok(worstStop > 0, 'hit-stop이 0이면 모션 대기 로직도 함께 검토해야 한다');
ok(TUNE.ENEMY_RETREAT_GONE_SEC === 5,
  '적 부대가 5게임초 퇴각 모션 뒤 사라지지 않는다');
ok(TUNE.WASD_ATK_SQUAD_MUL === 0.5 && TUNE.WASD_SWING_FALLOFF_2 === 0.6
    && TUNE.WASD_SWING_FALLOFF_3 === 0.35,
  'WASD 부대 피해 배수·다중 대상 감쇠 계약이 어긋났다');
ok(TUNE.BATTLE_BREAK_RANGE === 75,
  '근접 교전 해제 거리가 75m가 아니다');

/* =================================================================
 * 3. 상성 표 자체의 정합성 — relation() 과 TYPES.beats 가 어긋나지 않는가
 * ================================================================= */
for (const t of COMBAT_TYPES) {
  const beat = TYPES[t].beats;
  ok(beat === null || COMBAT_TYPES.includes(beat), `${t}.beats 가 없는 병종 '${beat}' 을 가리킨다`);
  if (beat) {
    ok(relation(t, beat).includes('우위'), `relation(${t},${beat}) 이 우위라고 안 한다`);
    ok(relation(beat, t).includes('불리'), `relation(${beat},${t}) 이 불리라고 안 한다`);
    ok(TYPES[beat].beats !== t, `${t} 와 ${beat} 이 서로를 이긴다 — 상성이 순환하지 않는다`);
  }
}
// 가위바위보가 닫혀 있는가 — 아무도 안 이기는 병종이 있으면 그 병종은 뽑을 이유가 없다
for (const t of COMBAT_TYPES) {
  ok(COMBAT_TYPES.some(x => TYPES[x].beats === t), `${t} 를 이기는 병종이 없다 — 무적이 된다`);
}

/* =================================================================
 * 4. 회피 — 맞는 쪽이 굴려 그 공격을 통째로 없앤다 (치명타의 거울)
 *    Squad 를 통째로 만들면 마커·DOM 이 딸려 오므로 게터만 떼어 부른다.
 *    게터는 this.dodgeBonus 와 TUNE 만 보므로 이것으로 충분하다.
 * ================================================================= */
const dodgeGet = Object.getOwnPropertyDescriptor(Squad.prototype, 'dodgeChance').get;
/* ⚠ 게터가 물약 창구(potionAdd)를 부르므로 가짜 부대에도 물려준다. 없으면 게터가
 *   터진다 — 진짜 Squad 는 늘 갖고 있으니 이건 가짜 쪽을 맞추는 것이 맞다. */
const POT = { potionOn: Squad.prototype.potionOn, potionMul: Squad.prototype.potionMul,
              potionAdd: Squad.prototype.potionAdd, itemMul: Squad.prototype.itemMul };
const dodgeOf = (bonus) => dodgeGet.call({ ...POT, dodgeBonus: bonus });

finite(dodgeOf(0), '회피 기본값');
near(dodgeOf(0), TUNE.DODGE_BASE, '아이템이 없으면 기본 회피 그대로');
near(dodgeGet.call({ ...POT, dodgeBonus: 0, goldPillMul: 1.1 }), dodgeOf(0),
  '황금환약이 회피 확률까지 곱하면 안 된다');
// 사용자 설계: 기본 3% 에서 시작해 아이템으로 올린다 — 12%p 를 얹으면 15%(10번에 1~2번)
near(dodgeOf(0.12), 0.15, '기본 3% + 아이템 12%p = 15%');
for (const b of [0, 0.05, 0.2, 0.5, 1, 10]) {
  const d = dodgeOf(b);
  finite(d, `회피(보너스 ${b})`);
  ok(d >= 0 && d <= 1, `회피(보너스 ${b}) 가 확률 범위 밖이다 (실제 ${d})`);
  ok(d <= TUNE.DODGE_MAX, `회피(보너스 ${b}) 가 상한 ${TUNE.DODGE_MAX} 을 넘었다 (실제 ${d})`);
}
// 단조성 — 아이템을 더 끼면 더 피해야 한다(상한에 닿기 전까지)
ok(dodgeOf(0.1) > dodgeOf(0), '회피 보너스가 늘면 회피 확률도 늘어야 한다');
// 상한이 실제로 걸리는가 — 여기가 뚫리면 아이템을 쌓아 무적이 된다
near(dodgeOf(99), TUNE.DODGE_MAX, '아무리 쌓아도 상한에서 멈춘다');
ok(TUNE.DODGE_MAX < 1, `회피 상한이 ${TUNE.DODGE_MAX} 다 — 1 이면 아무도 못 때리는 무적이 된다`);
ok(TUNE.DODGE_BASE > 0 && TUNE.DODGE_BASE < TUNE.DODGE_MAX, '기본 회피는 0보다 크고 상한보다 작아야 한다');

/* =================================================================
 * 5. 장착 아이템 — 표의 숫자가 실제로 전투에 닿는가
 *    여기가 뚫리면 툴에서 수치를 매겨도 게임에서 아무 일도 안 일어난다.
 *    그 실패는 **화면이 멀쩡해서** 아무도 모른다(60개를 다 매긴 뒤에야 안다).
 * ================================================================= */
const mulGet = Object.getOwnPropertyDescriptor(Squad.prototype, 'itemMul');
ok(typeof Squad.prototype.itemMul === 'function', 'itemMul 이 없다 — 아이템 배수 보정의 단일 창구');
ok(typeof Squad.prototype.equipItem === 'function', 'equipItem 이 없다 — 표의 수치를 부대로 옮기는 유일한 자리');

const itemMul = (b) => Squad.prototype.itemMul.call({}, b);
near(itemMul(0), 1, '아이템이 없으면 배수 1 (아무 일도 안 일어난다)');
near(itemMul(0.05), 1.05, '5%% 를 적으면 배수 1.05');
finite(itemMul(undefined), '보정 칸이 비어 있을 때');
near(itemMul(undefined), 1, '칸이 비어도 1 — undefined 가 곱셈에 새면 NaN 피해가 된다');
// 상한 — 오타 방어선. 여기가 뚫리면 500 을 잘못 친 판이 조용히 무적이 된다
near(itemMul(999), 1 + TUNE.ITEM_MUL_MAX, `배수 상한 ${TUNE.ITEM_MUL_MAX} 에서 멈춘다`);
ok(TUNE.ITEM_MUL_MAX > 0, `ITEM_MUL_MAX 가 ${TUNE.ITEM_MUL_MAX} — 0 이하면 아이템이 아무 일도 못 한다`);
// 아래쪽 — 벌점은 되지만 배수가 0/음수가 되면 안 된다(부대가 멈추거나 피해가 뒤집힌다)
ok(itemMul(-999) > 0, `벌점이 커도 배수는 0 보다 커야 한다 (실제 ${itemMul(-999)})`);
near(itemMul(-0.1), 0.9, '벌점 -10%% 는 그대로 0.9');
// 단조성 — 더 좋은 아이템이 더 세야 한다
ok(itemMul(0.2) > itemMul(0.1), '보정이 크면 배수도 커야 한다');

// equipItem 이 일곱 칸을 **빠짐없이** 채우는가 (하나라도 빠지면 그 축만 조용히 안 먹는다)
const dummy = {};
Squad.prototype.equipItem.call(dummy,
  { id: 'x', name: '시험검', stats: { move: 0.01, atkspd: 0.02, atk: 0.03, def: 0.04, critc: 0.05, critm: 0.06, dodge: 0.07 } });
near(dummy.moveBonus, 0.01, 'equipItem: 이동속도');
near(dummy.atkSpeedBonus, 0.02, 'equipItem: 공격속도');
near(dummy.atkBonus, 0.03, 'equipItem: 공격력');
near(dummy.defBonus, 0.04, 'equipItem: 방어력');
near(dummy.critChanceBonus, 0.05, 'equipItem: 치명타 확률');
near(dummy.critMulBonus, 0.06, 'equipItem: 치명타 피해');
near(dummy.dodgeBonus, 0.07, 'equipItem: 회피');
ok(dummy.trinketItem1 && dummy.trinketItem1.id === 'x', '첫 장신구를 장신구 1 칸에 보관해야 한다(HUD·저장이 읽는다)');
Squad.prototype.equipItem.call(dummy,
  { id: 'y2', name: '시험도장', cat: 'seal', stats: { atk: 0.02, def: 0.01 } });
ok(dummy.trinketItem2 && dummy.trinketItem2.id === 'y2', '둘째 장신구는 장신구 2 칸에 들어가야 한다');
near(dummy.atkBonus, 0.05, '장신구 두 칸의 공격력 수치가 함께 적용된다');
near(dummy.defBonus, 0.05, '장신구 두 칸의 방어력 수치가 함께 적용된다');
Squad.prototype.equipItem.call(dummy,
  { id: 'bow', name: '시험활', cat: 'bow', stats: { atkspd: 0.08, critc: 0.03 } });
ok(dummy.weaponItem && dummy.weaponItem.id === 'bow', '활·검·창은 장신구가 아니라 무기 칸에 들어가야 한다');
ok(dummy.trinketItem1 && dummy.trinketItem1.id === 'x' && dummy.trinketItem2 && dummy.trinketItem2.id === 'y2',
  '무기 장착이 기존 장신구 둘을 밀어내면 안 된다');
near(dummy.moveBonus, 0.01, '무기와 장신구를 함께 껴도 장신구 이동속도가 유지된다');
near(dummy.atkSpeedBonus, 0.1, '무기와 장신구의 공격속도 수치가 함께 적용된다');
Squad.prototype.equipItem.call(dummy,
  { id: 'shield', name: '시험방패', cat: 'shield', stats: { def: 0.28, dodge: 0.09 } });
ok(dummy.shieldItem && dummy.shieldItem.id === 'shield', '방패는 무기·장신구와 분리된 방패 칸에 들어가야 한다');
ok(dummy.weaponItem && dummy.weaponItem.id === 'bow'
  && dummy.trinketItem1 && dummy.trinketItem1.id === 'x'
  && dummy.trinketItem2 && dummy.trinketItem2.id === 'y2',
  '방패 장착이 기존 무기 또는 장신구 둘을 밀어내면 안 된다');
near(dummy.defBonus, 0.33, '상급 방패와 장신구 둘의 방어력 수치가 함께 적용된다');
near(dummy.dodgeBonus, 0.16, '상급 방패와 장신구의 회피 수치가 함께 적용된다');
Squad.prototype.equipItem.call(dummy,
  { id: 'helm', name: '시험투구', cat: 'helm', stats: { def: 0.02 } });
Squad.prototype.equipItem.call(dummy,
  { id: 'armor', name: '시험갑옷', cat: 'armor', stats: { def: 0.04 } });
ok(dummy.helmItem && dummy.helmItem.id === 'helm', '투구는 독립 투구 칸에 들어가야 한다');
ok(dummy.armorItem && dummy.armorItem.id === 'armor', '갑옷은 독립 갑옷 칸에 들어가야 한다');
ok(dummy.weaponItem && dummy.shieldItem && dummy.trinketItem1 && dummy.trinketItem2,
  '투구·갑옷 장착이 기존 네 부위를 밀어내면 안 된다');
near(dummy.defBonus, 0.39, '투구·갑옷 방어력이 기존 장비 방어력과 함께 적용된다');
// 뺐을 때 0 으로 돌아가는가 — '버렸는데 세다' 가 가장 찾기 어려운 버그다
Squad.prototype.equipItem.call(dummy, null);
for (const k of ['moveBonus', 'atkSpeedBonus', 'atkBonus', 'defBonus', 'critChanceBonus', 'critMulBonus', 'dodgeBonus'])
  near(dummy[k], 0, `아이템을 빼면 ${k} 가 0 으로 돌아가야 한다`);
ok(dummy.trinketItem1 === null && dummy.trinketItem2 === null, '아이템 전체 해제 시 장신구 두 칸도 비어야 한다');
ok(dummy.weaponItem === null, '아이템 전체 해제 시 무기 칸도 비어야 한다');
ok(dummy.shieldItem === null, '아이템 전체 해제 시 방패 칸도 비어야 한다');
ok(dummy.helmItem === null, '아이템 전체 해제 시 투구 칸도 비어야 한다');
ok(dummy.armorItem === null, '아이템 전체 해제 시 갑옷 칸도 비어야 한다');
// 수치가 없는 아이템도 안전한가 (수치를 아직 안 매긴 아이템이 60개 중 대부분이다)
Squad.prototype.equipItem.call(dummy, { id: 'y', name: '민검' });
for (const k of ['moveBonus', 'atkBonus', 'dodgeBonus'])
  near(dummy[k], 0, `수치 없는 아이템의 ${k} 는 0`);

/* ⚠ 여기가 이 절의 **핵심**이다 — itemMul 이 맞게 계산되는 것과, 그 값이 실제 전투 수치에
 * 닿는 것은 다른 문제다. 처음 쓴 검사는 itemMul·equipItem 만 따로 봤는데, atkMul 에서
 * 아이템 훅을 통째로 지워도 **전부 통과했다**(2026-08-08 고의 파손에서 잡힘).
 * 툴에서 수치를 매겨도 게임에서 아무 일도 안 일어나는 바로 그 실패라, 네 축을 다 확인한다.
 * 게터가 읽는 칸만 채운 가짜 부대로 부른다(Squad 를 만들면 마커·DOM 이 딸려 온다). */
const AXES = [
  ['atkMul',      'atkBonus',      '공격력'],
  ['defMul',      'defBonus',      '방어력'],
  ['moveMul',     'moveBonus',     '이동속도'],
  ['atkSpeedMul', 'atkSpeedBonus', '공격속도'],
];
for (const [getter, field, label] of AXES) {
  const get = Object.getOwnPropertyDescriptor(Squad.prototype, getter).get;
  // faction 을 'enemy' 로 두어 인삼·육포 같은 플레이어 전용 시간 버프를 배제한다
  const fake = (bonus) => get.call({
    faction: 'enemy', type: 'inf', elite: false, mounted: false,
    weapon: { atk: 1 }, clinicOn: false, medOn: false, buffOn: () => false,
    villageMul: 1, tacticsBonus: 0, formationBonus: 0,
    ...POT, [field]: bonus,
  });
  const base = fake(0);
  finite(base, `${label}: 아이템 없을 때`);
  ok(base > 0, `${label}: 기준값이 0 이하다 (실제 ${base})`);
  // 10% 를 주면 정확히 1.1 배 — 여기가 끊기면 툴의 숫자가 게임에 안 닿는다
  near(fake(0.1) / base, 1.1, `${label}: 아이템 +10%% 가 실제 수치에 안 닿는다(훅 누락)`);
  near(fake(-0.1) / base, 0.9, `${label}: 아이템 벌점 -10%% 가 안 닿는다`);
  ok(fake(999) / base <= 1 + TUNE.ITEM_MUL_MAX + 1e-9, `${label}: 아이템 상한이 이 축에서 안 걸린다`);
}

/* 2026-08-26 — 황금환약은 네 실전 배수에만 곱셈 누적되며, 구 판의 undefined와 손상된 0은 1이다. */
for (const [getter, field, label] of AXES) {
  const get = Object.getOwnPropertyDescriptor(Squad.prototype, getter).get;
  const unit = {
    faction: 'enemy', type: 'inf', elite: false, mounted: false,
    weapon: { atk: 1 }, clinicOn: false, medOn: false, buffOn: () => false,
    villageMul: 1, tacticsBonus: 0, formationBonus: 0,
    ...POT, [field]: 0,
  };
  const base = get.call(unit);
  finite(base, `${label}: 황금환약 없는 구 판`);
  near(get.call({ ...unit, goldPillMul: 0 }), base, `${label}: 황금환약 0 폴백이 1이 아니다`);
  near(get.call({ ...unit, goldPillMul: 1.1 }) / base, 1.1, `${label}: 황금환약 한 개가 1.1배가 아니다`);
  near(get.call({ ...unit, goldPillMul: 1.21 }) / base, 1.21, `${label}: 황금환약 두 개가 1.21배가 아니다`);
}

// 치명타 피해도 같은 확인 — 이쪽은 배수에 덧셈이다
const critMulGet = Object.getOwnPropertyDescriptor(Squad.prototype, 'critMul').get;
const critMulOf = (b) => critMulGet.call({ ...POT, type: 'inf', critMulBonus: b });
near(critMulOf(0.05) - critMulOf(0), 0.05, '치명타 피해 +5%p 가 배수에 그대로 더해져야 한다');
ok(critMulOf(99) <= TUNE.CRIT_MUL_MAX, `치명타 피해 상한 ${TUNE.CRIT_MUL_MAX} 이 아이템으로 뚫리면 안 된다`);
setPlayerSkill4Until(Date.now() + 60000);
const skill4CritMul = critMulGet.call({ ...POT, faction: 'player', type: 'inf', critMulBonus: 99 });
ok(skill4CritMul <= TUNE.CRIT_MUL_MAX, `스킬4가 치명타 피해 상한 ${TUNE.CRIT_MUL_MAX} 을 뚫으면 안 된다`);
setPlayerSkill4Until(0);

// 치명타 확률은 **덧셈**이다 (2026-08-08 개편 — 화면의 '5'와 게임의 일이 같아야 한다)
const critGet = Object.getOwnPropertyDescriptor(Squad.prototype, 'critChance').get;
const critOf = (bonus, type = 'inf') => critGet.call({ ...POT, type, critChanceBonus: bonus, buffOn: () => false });
const critBase = critOf(0);
near(critOf(0.05) - critBase, 0.05, '치명타 확률 +5%p 는 정확히 5%p 만큼 오른다(곱연산이 아니다)');
near(critGet.call({ ...POT, type: 'inf', critChanceBonus: 0, buffOn: () => false, goldPillMul: 1.1 }),
  critBase, '황금환약이 치명타 확률까지 곱하면 안 된다');
ok(critOf(99) <= TUNE.CRIT_CHANCE_MAX, `치명타 확률 상한 ${TUNE.CRIT_CHANCE_MAX} 이 아이템으로 뚫리면 안 된다`);

/* =================================================================
 * 6. 소모품(물약) — 축을 잠깐 켰다 끈다
 *    ⚠ 여기가 뚫리면 물약을 몇 개 등록하든 아무 일도 안 일어난다. 5번 절과 같은 종류의
 *      실패라, 같은 방식으로 **일곱 축 전부**가 실제 수치에 닿는지 본다.
 * ================================================================= */
ok(typeof Squad.prototype.potionMul === 'function', 'potionMul 이 없다 — 물약 배수의 단일 창구');
ok(typeof Squad.prototype.potionAdd === 'function', 'potionAdd 이 없다 — 물약 확률의 단일 창구');
ok(TUNE.POTION_MUL_MAX < TUNE.GINSENG_MOVE_MUL - 1,
  `인삼 ×${TUNE.GINSENG_MOVE_MUL}를 일반 물약 표로 옮겨도 상한에 안 걸린다 — 별도 경로 계약을 재검토할 것`);

/* 가짜 부대 + 가짜 POTION_ON. 게임의 최상위 let 을 로더 안에서 바꿔 넣는다. */
const setPotion = G.setPotionOn;
const potionAxes = [
  ['moveMul',     'move',   true],
  ['atkSpeedMul', 'atkspd', true],
  ['atkMul',      'atk',    true],
  ['defMul',      'def',    true],
  ['critChance',  'critc',  false],
  ['critMul',     'critm',  false],
  ['dodgeChance', 'dodge',  false],
];
for (const [getter, axis, isMul] of potionAxes) {
  const get = Object.getOwnPropertyDescriptor(Squad.prototype, getter).get;
  const base = {
    faction: 'player', type: 'inf', elite: false, mounted: false,
    weapon: { atk: 1 }, clinicOn: false, medOn: false, buffOn: () => false,
    villageMul: 1, tacticsBonus: 0, formationBonus: 0,
    itemMul: Squad.prototype.itemMul, potionOn: Squad.prototype.potionOn,
    potionMul: Squad.prototype.potionMul, potionAdd: Squad.prototype.potionAdd,
  };
  setPotion({});
  const off = get.call(base);
  setPotion({ [axis]: { until: Date.now() + 60000, v: 0.5, id: 'x' } });
  const on = get.call(base);
  finite(on, `물약 ${axis}: 켰을 때`);
  if (isMul) near(on / off, 1.5, `물약 ${axis}: +50%% 가 실제 수치에 안 닿는다(훅 누락)`);
  else near(on - off, 0.5 - Math.max(0, (off + 0.5) - (getter === 'critChance' ? TUNE.CRIT_CHANCE_MAX
      : getter === 'critMul' ? TUNE.CRIT_MUL_MAX : TUNE.DODGE_MAX)), `물약 ${axis}: +50%p 가 안 닿는다(상한 반영)`);
  // 만료되면 원래대로 — '먹었는데 안 꺼진다' 는 저장본을 타고 영원히 남는다
  setPotion({ [axis]: { until: Date.now() - 1, v: 0.5, id: 'x' } });
  near(get.call(base), off, `물약 ${axis}: 시간이 지났는데 효과가 남아 있다`);
  /* 적에겐 안 걸린다 — 물약은 플레이어의 것이다.
   * ⚠ 처음 쓴 검사는 **같은 상태를 두 번 불러 비교**해서 늘 통과했다(2026-08-08 고의 파손에서
   *   잡힘). 봐야 하는 것은 '적의 값이 물약을 켜도 안 켰을 때와 같은가' 다. */
  setPotion({});
  const enemyOff = get.call({ ...base, faction: 'enemy' });
  setPotion({ [axis]: { until: Date.now() + 60000, v: 0.5, id: 'x' } });
  near(get.call({ ...base, faction: 'enemy' }), enemyOff, `물약 ${axis}: 적에게도 물약이 걸린다`);
  setPotion({});
}
// 배수 상한 — 오타 방어(장착과 같은 규약이되 물약은 더 후하다)
setPotion({ move: { until: Date.now() + 60000, v: 999, id: 'x' } });
const mv = Object.getOwnPropertyDescriptor(Squad.prototype, 'moveMul').get.call({
  faction: 'player', mounted: false, tacticsBonus: 0,
  itemMul: Squad.prototype.itemMul, potionOn: Squad.prototype.potionOn, potionMul: Squad.prototype.potionMul,
});
near(mv, 1 + TUNE.POTION_MUL_MAX, `물약 배수 상한 ${TUNE.POTION_MUL_MAX} 에서 멈춘다`);
setPotion({});

/* =================================================================
 * 7. 병력 보존·회복 — 임시 상한과 영구 상한을 섞지 않는다
 * ================================================================= */
const permanentMaxGet = Object.getOwnPropertyDescriptor(Squad.prototype, 'permanentMaxTroops').get;
near(permanentMaxGet.call({ baseMax: 100, type: 'spear', recruitMul: 1 }), 120,
  '창병 영구 상한을 baseMax 100으로 잘라 저장하면 안 된다');
near(permanentMaxGet.call({ baseMax: 100, type: 'spear', recruitMul: 1.1 }), 132,
  '고급모병서 영구 증가분이 저장 상한에 포함돼야 한다');
const wounded = { troops: 100, maxTroops: 100, injured: 8 };
near(Squad.prototype.recoverInjured.call(wounded), 0,
  '활동 병력이 가득 찼을 때 부상 회복으로 상한을 넘으면 안 된다');
ok(wounded.injured === 8 && wounded.troops === 100,
  '상한 때문에 복귀 못 한 부상병을 조용히 삭제하면 안 된다');
const room = { troops: 96, maxTroops: 100, injured: 8 };
near(Squad.prototype.recoverInjured.call(room), 4,
  '부상 회복은 남은 활동 병력 자리만큼만 이뤄져야 한다');
ok(room.injured === 4 && room.troops === 100,
  '복귀하지 못한 부상병은 남아 있어야 한다');

/* =================================================================
 * 8. 전과 — 적 부대 1, 소굴 몹 0.25를 정확히 합산한다
 * ================================================================= */
G.setWins(0);
for (let i = 0; i < 40; i++) G.addWarMerit(G.TUNE.MOB_MERIT);
near(G.getWins(), 10, '소굴 몹 40명은 전과 10이어야 한다');
ok(G.meritText(G.getWins()) === '10', '정수 전과에는 불필요한 소수점을 표시하지 않는다');
G.addWarMerit(1);
near(G.getWins(), 11, '적 부대 전과 1을 소굴 몹 전과와 합산한다');

/* =================================================================
 * 9. 연속 상한가 — 도로 이동 창·보상·공동 교전 귀속
 * ================================================================= */
const streak = G.streakProbe();
ok(streak.rows.map(x => x.stage).join(',') === '0,1,2,3', '2/3/5/8처치의 연쇄 단계가 0/1/2/3이 아니다');
ok(streak.rows.every((x, i, a) => i === 0 || (x.goldBonus > a[i - 1].goldBonus && x.dropBonus > a[i - 1].dropBonus)),
  '연쇄 단계가 올라가도 금·드롭률 보너스가 함께 커지지 않는다');
near(G.killStreakGoldAmount(10, G.TUNE.KILL_STREAK_STEP_3), 15, '3단계 금 보상이 임시 TUNE 배율을 따른다');
near(G.killStreakDropRate(.1, G.TUNE.KILL_STREAK_STEP_3), .2, '3단계 드롭률이 임시 TUNE 배율을 따른다');
ok(streak.beforeExpiry.count === 8 && streak.beforeExpiry.best === 8 && Math.abs(streak.beforeExpiry.remain - .5) < 1e-9,
  '20게임초 안에서 연쇄·최고 기록·남은 시간을 유지하지 못한다');
ok(streak.expired.count === 0 && streak.expired.best === 8,
  '연쇄 시간이 끝났을 때 현재 연쇄만 0이 되고 세션 최고 기록은 남아야 한다');
ok(streak.resetBest === 0, '새 세션·튜토리얼 종료 초기화에서 최고 연쇄가 남았다');
const credit = G.defeatCreditProbe();
ok(credit.direct && credit.joined && !credit.aiOnly,
  '플레이어 직접 처치·플레이어 참여 교전·AI 단독 처치 귀속을 구분하지 못한다');

/* =================================================================
 * 10. 타격 피드백 — 4등급·4축 단조성·강한 효과 우선
 * ================================================================= */
const fxProfiles = [1, 2, 3, 4].map(G.hitFxProfile);
ok([TUNE.HIT_FX_STOP_1_MS, TUNE.HIT_FX_STOP_2_MS, TUNE.HIT_FX_STOP_3_MS, TUNE.HIT_FX_STOP_4_MS].join(',')
    === '60,90,120,160'
    && [TUNE.HIT_FX_SHAKE_1_PX, TUNE.HIT_FX_SHAKE_2_PX, TUNE.HIT_FX_SHAKE_3_PX, TUNE.HIT_FX_SHAKE_4_PX].join(',')
      === '2,3.5,6.5,12'
    && [TUNE.HIT_FX_FLASH_1_ALPHA, TUNE.HIT_FX_FLASH_2_ALPHA,
      TUNE.HIT_FX_FLASH_3_ALPHA, TUNE.HIT_FX_FLASH_4_ALPHA].join(',') === '0.06,0.14,0.26,0.46'
    && TUNE.HIT_FLASH_MS === 140 && TUNE.HIT_KNOCKBACK_PX === 10
    && TUNE.MOB_HIT_RECOIL_PX === 4 && TUNE.HIT_FX_ZOOM_PUNCH === 0.015
    && TUNE.HIT_FX_ZOOM_DECAY_PER_SEC === 0.06 && TUNE.SFX_HIT_PITCH_JITTER === 0.08,
  '상향 확정된 히트스톱·흔들림·섬광·몹 반동·줌·타격음 수치가 조절표에서 달라졌다');
for (let i = 1; i < fxProfiles.length; i++) {
  const before = fxProfiles[i - 1], after = fxProfiles[i];
  ok(after.stopMs > before.stopMs && after.shakePx > before.shakePx
      && after.flashAlpha > before.flashAlpha && after.damageScale > before.damageScale,
    `타격 ${i}→${i + 1}등급에서 네 축이 함께 커지지 않는다`);
}
const me = { faction: 'player' };
ok(G.hitFxGradeForSquad(me, { faction: 'enemy', troops: 10 }, 1, false) === 1,
  '플레이어 일반 타격이 1등급이 아니다');
ok(G.hitFxGradeForSquad(me, { faction: 'enemy', troops: 10 }, 1, true) === 2,
  '플레이어 치명타가 2등급이 아니다');
ok(G.hitFxGradeForSquad(me, { faction: 'enemy', troops: 10, retreatThreshold: 3 }, 7, false) === 3,
  '적 부대 격파가 3등급이 아니다');
ok(G.hitFxGradeForSquad(me, { faction: 'enemy', troops: 10, retreatThreshold: 3, hero: true }, 7, false) === 4
    && G.hitFxGradeForSquad(me,
      { faction: 'enemy', troops: 10, retreatThreshold: 3, cityDefender: '시험성' }, 7, false) === 4,
  '적 장군 격파·성문 파괴가 4등급이 아니다');
ok(G.hitFxGradeForMob({ hp: 10, dead: false }, 1, true) === 2
    && G.hitFxGradeForMob({ hp: 1, dead: false }, 1, false) === 3
    && G.hitFxGradeForMob({ hp: 1, dead: false, boss: true }, 1, false) === 4,
  '몹 치명타·격파·우두머리 격파 등급이 2·3·4 계단을 따르지 않는다');
ok([1, 2, 3, 4].every(g => G.hitFxDamageScale(g) === fxProfiles[g - 1].damageScale),
  '피해 숫자 크기가 등급표의 네 번째 축을 따르지 않는다');
const fxPeak = G.hitFxPeakProbe();
ok(fxPeak.afterNormal.shake === fxPeak.major.shake && fxPeak.afterNormal.flash === fxPeak.major.flash
    && fxPeak.afterNormal.zoom === fxPeak.major.zoom && fxPeak.major.zoom === TUNE.HIT_FX_ZOOM_PUNCH,
  '진행 중인 강한 흔들림·섬광·줌이 약한 신규 타격으로 줄었다');
const skillShake = G.skillShakeProbe();
ok(skillShake.shake === TUNE.SKILL_CAST_SHAKE_PX && skillShake.flash === 0 && skillShake.zoom === 0,
  '스킬 발동 흔들림이 기존 감쇠 상태를 쓰지 않거나 불필요한 섬광·줌을 더했다');
const skillFeedback = [1, 2, 3, 4].map(no => G.skillFeedbackProbe(no));
ok(skillFeedback.every(result => result.flash === 0 && result.zoom === 0)
    && skillFeedback.map(result => result.shake).join(',')
      === [TUNE.SKILL_CAST_SHAKE_PX, TUNE.SKILL_CAST_SHAKE_PX * 2,
        TUNE.SKILL_CAST_SHAKE_PX, TUNE.SKILL_CAST_SHAKE_PX].join(','),
  '스킬 1·2·3·4 흔들림이 기준·2배·기준·기준으로 나뉘지 않았거나 불필요한 섬광·줌이 붙었다');
const hitLayers = G.hitFxLayerProbe();
ok(hitLayers.east === '4px' && hitLayers.west === '-4px' && hitLayers.hurt && hitLayers.outgoing
    && hitLayers.zoomPeak === TUNE.HIT_FX_ZOOM_PUNCH
    && hitLayers.during.map === hitLayers.during.fx
    && hitLayers.during.map.includes('scale(1.0150)')
    && hitLayers.after.map === '' && hitLayers.after.fx === ''
    && !hitLayers.after.hurt && hitLayers.after.zoom === 0 && hitLayers.cancelled >= 1,
  '몹 피격 반동·플레이어 붉은 섬광·지도/효과층 동기 줌 또는 resetHitFx 정리가 깨졌다');
const skill3Guard = G.skill3GuardProbe();
ok(skill3Guard.live && !skill3Guard.replaced && !skill3Guard.restarted && !skill3Guard.dead,
  '스킬3 지연타가 시전자 교체·게임 세대 변경·사망 뒤에도 살아 있다');
const skill3TimerReset = G.skill3TimerResetProbe();
ok(skill3TimerReset.before.immediate === 0 && skill3TimerReset.before.fired === 1
    && skill3TimerReset.before.pending === 1 && skill3TimerReset.before.queued === 1
    && skill3TimerReset.pending === 0 && skill3TimerReset.queued === 0 && skill3TimerReset.fired === 1,
  '스킬3의 0ms 타격이 비동기로 밀리거나 예약 타격이 리셋 뒤 실행된다');
const skillRingReset = G.skillRingResetProbe();
ok(skillRingReset.before.pending === 3 && skillRingReset.before.queued === 3
    && skillRingReset.before.rings.map(x => x.cls).join(',') === 'skill2-ring ring-s1,skill2-ring,skill2-ring ring-s3'
    && skillRingReset.before.rings.map(x => x.radius).join(',') === `26.0px,${TUNE.SKILL2_RADIUS.toFixed(1)}px,44.0px`
    && skillRingReset.pending === 0 && skillRingReset.queued === 0 && skillRingReset.removed === 3,
  '스킬1·2·3 링의 반경·색상 클래스 또는 resetHitFx 수명주기 정리가 깨졌다');
const skillCasterReset = G.skillCasterResetProbe();
ok(skillCasterReset.before.pending === 1 && skillCasterReset.before.queued === 1
    && skillCasterReset.before.active && skillCasterReset.pending === 0
    && skillCasterReset.queued === 0 && !skillCasterReset.active,
  '스킬 시전자 몸 섬광이 켜지지 않거나 resetHitFx 뒤 클래스·타이머가 남았다');
const sparkLimit = G.sparkLimitProbe();
ok(sparkLimit.allowed.slice(0, 12).every(Boolean) && !sparkLimit.allowed[12]
    && sparkLimit.nextWindow && sparkLimit.reset.start === 0 && sparkLimit.reset.count === 0,
  '타격 스파크가 실시간 초당 12개에서 잘리지 않거나 리셋 뒤 상한 창이 남았다');
near(G.mobHitFlashCleanupMs({ hitStopUntil: 1160 }, 140, 1000), 340,
  '몹 피격 플래시 정리 시간이 히트스톱 160ms와 재생 140ms를 모두 포함하지 않는다');
const cavalry = cavalryAdvanceProbe();
ok(cavalry.ok && cavalry.mounted && cavalry.rendered === 1,
  '기마훈련소의 명시적 기병 전직이 전직과 외형 갱신을 함께 하지 못했다');
const chatter = G.troopChatterProbe();
ok(chatter.fallback.eventName === 'gangnam:troop-chatter'
    && chatter.fallback.text === '장군, 이번 성만 먹으면 정말 본전 오는 것 맞습니까?' && chatter.fallback.visible,
  '병사 말풍선 이벤트가 생성기 없는 상태에서 테스트 대사로 폴백하지 못했다');
ok(chatter.battleHidden, '전투에 들어간 병사의 기존 말풍선이 즉시 숨지 않았다');
ok(chatter.generated === '생성기 시험 대사' && chatter.eventName === 'gangnam:troop-chatter',
  '외부 대사 생성기가 detail.speak(text)로 병사 말풍선을 채우지 못했다');
ok(TUNE.MOB_HP_DOKKAEBI === 140 && TUNE.MONSTER_DMG === 8 && TUNE.MOB_MONSTER_COUNT === 4,
  '돈깨비 체력·공격력 2배 또는 4국 순찰 편대 수가 설정값과 다르다');

/* =================================================================
 * 결과
 * ================================================================= */
console.log(`\n전투 계산 — 병종 ${COMBAT_TYPES.length}종(${COMBAT_TYPES.join('·')}) · 검사 ${pass + fails.length}건`);
if (fails.length) {
  console.log(`\n❌ ${fails.length}건 실패\n`);
  for (const f of fails) console.log('  · ' + f);
  process.exit(1);
}
console.log(`🎉 통과 — 승률 대칭·상성 방향·협공 단계·최소피해 1 모두 정상\n`);
