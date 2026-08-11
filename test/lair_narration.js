#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { loadGameJoined, LAIR_FILES, ROOT } = require('./_load.js');

let pass = 0;
const fails = [];
function ok(cond, msg) { if (cond) pass++; else fails.push(msg); }
function count(xs, pred) { return xs.filter(pred).length; }

const G = loadGameJoined(LAIR_FILES, `({
  TUNE, GU_OFFICE, MOB_LAIR_BLUEPRINTS, MOB_LAIRS, mobLairPoint, mobLairLife, bossItemTierFromRoll,
  lairFarFromCastle, mobInFight, banditFightActive, killMobByHero, heroMobThreat, heroHuntMob,
  guAt, nearHanRiver, requestNpcNarration, tickNpcNarration, destroyMobLair, tickMobLairs,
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
ok(G.bossItemTierFromRoll(0) === 4 && G.bossItemTierFromRoll(0.004999) === 4,
  '4티어 0.5% 구간 경계가 틀렸다');
ok(G.bossItemTierFromRoll(0.005) === 3 && G.bossItemTierFromRoll(0.034999) === 3,
  '3티어 3% 구간 경계가 틀렸다');
ok(G.bossItemTierFromRoll(0.035) === 2 && G.bossItemTierFromRoll(0.999999) === 2,
  '나머지 우두머리 드롭이 2티어가 아니다');

const npc = fs.readFileSync(path.join(ROOT, 'js/npcs.js'), 'utf8');
const territory = fs.readFileSync(path.join(ROOT, 'js/territory.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(typeof G.requestNpcNarration === 'function' && typeof G.tickNpcNarration === 'function'
    && npc.includes("new CustomEvent('gangnam:narration-request'")
    && npc.includes('window.npcNarration ='),
  '나중의 나레이션 생성기가 붙을 이벤트/callback 골격이 없다');
ok(typeof G.destroyMobLair === 'function' && typeof G.tickMobLairs === 'function',
  '소굴 파괴/수명 틱 함수가 로드되지 않는다');
ok(npc.includes("tickNpcNarration(s, 'sage'") && territory.includes("tickNpcNarration(h, 'hero'"),
  '도사·영웅 중 하나가 근접 대화 틱에 연결되지 않았다');
ok(css.includes('.unit.f-jin .char-wrap.strike .char-png.c-inf { animation-direction: reverse; }'),
  '대치 보병 공격 시트 역재생 규칙이 없다');
ok(html.includes('id="enemy-entry-warning"') && html.includes('적진에 들어왔습니다.')
    && territory.includes('updateEnemyEntryWarning()'),
  '적 영토 진입 경고창 또는 영토 전환 연결이 없다');

console.log(`\n유랑 소굴·우두머리 드롭·근접 대화 — 검사 ${pass + fails.length}건`);
if (fails.length) {
  console.error(fails.map(x => `  ✖ ${x}`).join('\n'));
  process.exit(1);
}
console.log('🎉 통과 — 소굴 균등·공격/수명 · 3/4티어 확률 경계 · 나레이션 연결 정상\n');
