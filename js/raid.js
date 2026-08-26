/* ===================================================================
 * 강남 4국 대장전 — raid.js : 무전투 늘어짐 방지 "연속 습격"
 *
 * 기존 시작 사냥 링의 몹을 잠시 플레이어 쪽으로 보내는 상태기다. 새 몹 행동이나
 * 별도 전투 계통은 만들지 않고 mob.js의 aggro·추격·처치 흐름을 그대로 사용한다.
 * =================================================================== */
'use strict';

/* 돈깨비 순찰대 — 왕 1명과 좌우 수행 2명이 한 편대이며, 기본 네 편대가 4국을 한 번씩
 * 모두 지난 뒤 순서를 다시 섞는다. 좌표·목표만 여기서 관리하고 공격·드롭은 mob.js를 쓴다. */
const DOKKAEBI_RAID_KINGDOMS = Object.freeze(['wei', 'wu', 'shu', 'jin']);
const dokkaebiRaidState = { serial: 0, teams: new Map() };

function dokkaebiRaidTune(key, dflt) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? dflt) : dflt;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : dflt;
}
function dokkaebiRaidRoute(random = Math.random) {
  const route = DOKKAEBI_RAID_KINGDOMS.slice();
  for (let i = route.length - 1; i > 0; i--) {
    const j = Math.floor(Math.max(0, Math.min(0.999999, random())) * (i + 1));
    [route[i], route[j]] = [route[j], route[i]];
  }
  return route;
}
/* 2026-08-25 — 외곽 고리의 모양을 보존하도록 시작점만 회전하고 순서는 섞지 않는다. */
function outskirtRaidRoute(random = Math.random) {
  const ring = OUTSKIRT_RING.map(a => a.key);
  const at = Math.floor(Math.max(0, Math.min(0.999999, random())) * ring.length);
  return ring.slice(at).concat(ring.slice(0, at));
}
function dokkaebiRaidDistinctStart(route, team) {
  if (!Array.isArray(route) || route.length < 2) return route;
  const occupied = new Set(Array.from(dokkaebiRaidState.teams.values())
    .filter(other => other !== team && other.members.size && other.route.length)
    .map(other => other.route[0]));
  const openIndex = route.findIndex(kingdom => !occupied.has(kingdom));
  if (openIndex <= 0) return route;
  return route.slice(openIndex).concat(route.slice(0, openIndex));
}
function dokkaebiRaidAnchor(key) {
  if (typeof OUTSKIRT_RING_POS === 'object' && OUTSKIRT_RING_POS[key]) {
    return OUTSKIRT_RING_POS[key].slice();
  }
  const capital = typeof KINGDOMS === 'object' && KINGDOMS[key]
    ? KINGDOMS[key].capital : null;
  const center = capital && typeof DONG_CENTER === 'object' ? DONG_CENTER[capital] : null;
  const office = capital && typeof CAPITAL_OFFICE === 'object' ? CAPITAL_OFFICE[capital] : null;
  const pos = Array.isArray(center) ? center : office;
  return Array.isArray(pos) ? pos.slice() : null;
}
/* 편대 종류별 왕-수행 간격(m). 2026-08-26 — 외곽 편대는 던전 규격 그림이라 수도 편대의 값으로는
 * 어느 줌에서도 수행이 왕 뒤에 통째로 숨는다(줌17 실측: 왕 실물 198px·수행 123px vs 24m=25px).
 * ⚠ 생성(spawnMembers)과 순찰 재배치(formationTarget) **두 곳이 같은 값을 써야** 한다 —
 *   한쪽만 고치면 벌어진 채 태어났다가 곧바로 다시 뭉친다. 그래서 여기 한 곳에서 정한다. */
function dokkaebiRaidFormationGap(team) {
  return Math.max(4, team && team.kind === 'outskirt'
    ? dokkaebiRaidTune('OUTSKIRT_RAID_FORMATION_GAP_M', 150)
    : dokkaebiRaidTune('DOKKAEBI_RAID_FORMATION_GAP_M', 70));
}
function dokkaebiRaidFormationTarget(team, mob) {
  if (!team || !mob || !team.route.length) return null;
  const kingdom = team.route[team.routeIndex];
  const waypoint = dokkaebiRaidAnchor(kingdom);
  if (!waypoint || mob.dokkaebiRaidRole === 'boss') return waypoint;
  const prevIndex = (team.routeIndex - 1 + team.route.length) % team.route.length;
  const from = dokkaebiRaidAnchor(team.route[prevIndex]) || mob.pos;
  const heading = bearingBetween(from, waypoint);
  const gap = dokkaebiRaidFormationGap(team);
  const rank = Math.max(1, Math.ceil(Math.abs(mob.dokkaebiRaidSide || 1) / 2));
  const side = (mob.dokkaebiRaidSide || -1) < 0 ? -90 : 90;
  return offsetPoint(waypoint, gap * rank, heading + side);
}
/* 전투 중에도 셋이 플레이어 한 점으로 합쳐지지 않게 왕은 정면, 수행은 좌우를 맡는다.
 * 수행 목표는 반격 사거리 안에 두어 대형을 벌렸다는 이유로 공격이 빠지지 않게 한다. */
function dokkaebiRaidCombatTarget(mob) {
  const team = mob && dokkaebiRaidState.teams.get(mob.dokkaebiRaidTeamId);
  if (!team || !player || mob.dokkaebiRaidRole === 'boss') return player && player.pos ? player.pos.slice() : null;
  const boss = Array.from(team.members).find(m => m && !m.dead && m.dokkaebiRaidRole === 'boss');
  const from = boss ? boss.pos : mob.pos;
  const heading = bearingBetween(from, player.pos);
  const side = (mob.dokkaebiRaidSide || -1) < 0 ? -90 : 90;
  const gap = Math.max(4, dokkaebiRaidTune('DOKKAEBI_RAID_COMBAT_GAP_M', 50));
  return offsetPoint(player.pos, gap, heading + side);
}
function dokkaebiRaidAdvanceRoute(team) {
  if (!team || !team.members.size) return;
  const alive = Array.from(team.members).filter(m => m && !m.dead);
  if (!alive.length || alive.some(m => m.aggro)) return;
  const arrival = Math.max(2, dokkaebiRaidTune('DOKKAEBI_RAID_ARRIVAL_M', 10));
  if (!alive.every(m => {
    const target = dokkaebiRaidFormationTarget(team, m);
    return target && haversine(m.pos, target) <= arrival;
  })) return;
  if (!team.waitUntil) {
    team.waitUntil = gameTime + Math.max(0, dokkaebiRaidTune('DOKKAEBI_RAID_PAUSE_SEC', 30));
    return;
  }
  if (gameTime < team.waitUntil) return;
  team.waitUntil = 0;
  if (++team.routeIndex < team.route.length) return;
  /* 2026-08-25 — 외곽 편대는 같은 회전 고리를 반복해 강남을 가로지르는 재추첨을 막는다. */
  if (team.kind === 'outskirt') { team.routeIndex = 0; return; }
  const last = team.route[team.route.length - 1];
  team.route = dokkaebiRaidRoute();
  if (team.route[0] === last && team.route.length > 1) {
    [team.route[0], team.route[1]] = [team.route[1], team.route[0]];
  }
  team.routeIndex = 0;
}
function dokkaebiRaidMemberTarget(mob) {
  const team = mob && dokkaebiRaidState.teams.get(mob.dokkaebiRaidTeamId);
  if (!team) return null;
  dokkaebiRaidAdvanceRoute(team);
  return dokkaebiRaidFormationTarget(team, mob);
}
function dokkaebiRaidSpawnMembers(team) {
  if (!team || !player || player.state === 'dead') return false;
  const outskirt = team.kind === 'outskirt';
  team.route = outskirt ? dokkaebiRaidDistinctStart(outskirtRaidRoute(), team)
    : dokkaebiRaidDistinctStart(dokkaebiRaidRoute(), team);
  team.routeIndex = 1;
  team.waitUntil = 0;
  const start = dokkaebiRaidAnchor(team.route[0]);
  const next = dokkaebiRaidAnchor(team.route[1]);
  if (!start || !next) return false;
  const heading = bearingBetween(start, next);
  const gap = dokkaebiRaidFormationGap(team);
  const specs = [{ boss: true, role: 'boss', side: 0, pos: start }];
  const escorts = Math.max(0, Math.floor(dokkaebiRaidTune('DOKKAEBI_RAID_ESCORTS', 2)));
  for (let i = 0; i < escorts; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const rank = Math.floor(i / 2) + 1;
    specs.push({ boss: false, role: 'escort', side: side * rank,
      pos: offsetPoint(start, gap * rank, heading + side * 90) });
  }
  const OUTSKIRT_ESCORTS = ['dokkaebi_sage', 'dokkaebi_ice', 'dokkaebi_fat'];
  const spawned = [];
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    /* 2026-08-25 — 외곽 편대는 던전 최상급 장수·술사·얼음을 쓰고 상한깨비는 예비로 둔다. */
    const typeKey = outskirt
      ? (spec.boss ? 'dokkaebi_general' : OUTSKIRT_ESCORTS[Math.max(0, i - 1) % OUTSKIRT_ESCORTS.length])
      : 'dokkaebi';
    const mob = outskirt
      ? spawnMob('monster', typeKey, { boss: false, pos: spec.pos })
      : spawnMob('monster', 'dokkaebi', {
          boss: spec.boss, pos: spec.pos, sheetVariant: 'big', sheetHasAtk: true, useTypeLook: false,
        });
    if (!mob) continue;
    mob.dokkaebiRaidTeamId = team.id;
    mob.dokkaebiRaidRole = spec.role;
    mob.dokkaebiRaidSide = spec.side;
    mob.dokkaebiRaidScale = spec.role === 'escort'
      ? Math.max(0.1, dokkaebiRaidTune('DOKKAEBI_RAID_ESCORT_SCALE', 0.7)) : 1;
    mob.dokkaebiRaidOverallScale = Math.max(0.1, dokkaebiRaidTune('DOKKAEBI_RAID_SIZE_MUL', 1.3));
    if (outskirt) {
      const power = Math.max(0.1, dokkaebiRaidTune('OUTSKIRT_RAID_POWER_MUL', 3.2));
      mob.dungeonPowerMul = power;
      mob.maxHp = Math.max(1, Math.round(mob.maxHp * power));
      mob.hp = mob.maxHp;
      mob.dokkaebiRaidOverallScale = Math.max(0.1, dokkaebiRaidTune('OUTSKIRT_RAID_SIZE_MUL', 1.7));
    }
    mob.noGenericRespawn = true;
    mob.target = next.slice();
    mob.el.classList.add('dokkaebi-raid', `dokkaebi-${spec.role}`);
    mob.el.style.setProperty('--dokkaebi-role-scale', String(mob.dokkaebiRaidScale));
    mob.el.style.setProperty('--dokkaebi-raid-scale', String(mob.dokkaebiRaidOverallScale));
    team.members.add(mob);
    spawned.push(mob);
  }
  if (spawned.length === specs.length) return true;
  for (const mob of spawned) removeMob(mob);
  team.members.clear();
  return false;
}
function dokkaebiRaidCreateTeam(slot, kind = 'capital') {
  const team = { id: ++dokkaebiRaidState.serial, slot, kind, members: new Set(), route: [],
    routeIndex: 0, waitUntil: 0, respawnAt: 0 };
  dokkaebiRaidState.teams.set(team.id, team);
  if (!dokkaebiRaidSpawnMembers(team)) team.respawnAt = gameTime + 1;
  return team;
}
function dokkaebiRaidEngageTeam(mob) {
  const team = mob && dokkaebiRaidState.teams.get(mob.dokkaebiRaidTeamId);
  if (!team || !player) return false;
  for (const member of team.members) {
    if (!member || member.dead) continue;
    member.home = member.pos.slice();
    member.aggro = true;
    member.target = dokkaebiRaidCombatTarget(member) || player.pos.slice();
    member.restWait = null;
  }
  return true;
}
function dokkaebiRaidDetach(mob, defeated) {
  const team = mob && dokkaebiRaidState.teams.get(mob.dokkaebiRaidTeamId);
  if (!team || !team.members.delete(mob)) return false;
  if (team.members.size) return true;
  team.respawnAt = gameTime
    + Math.max(1, dokkaebiRaidTune('DOKKAEBI_RAID_RESPAWN_SEC', 900));
  if (defeated && typeof log === 'function') {
    const outskirt = team.kind === 'outskirt';
    const who = outskirt ? '도깨비 장수 순찰대' : '돈깨비 순찰대';
    const nextPatrol = outskirt ? '외곽 고리 순찰' : '다른 4국 순회';
    log(`🏆 ${who} 격퇴! 잠시 뒤 ${nextPatrol}로 돌아옵니다`, 't-win');
  }
  return true;
}
function dokkaebiRaidMobDefeated(mob) { return dokkaebiRaidDetach(mob, true); }
function dokkaebiRaidMobRemoved(mob) { return dokkaebiRaidDetach(mob, false); }
function resetDokkaebiRaidPatrol() {
  dokkaebiRaidState.serial = 0;
  dokkaebiRaidState.teams.clear();
}
function tickDokkaebiRaidPatrol() {
  if (!player || player.state === 'dead') return;
  if (typeof tutorialModeActive === 'function' && tutorialModeActive()) return;
  const wanted = Math.max(0, Math.floor(dokkaebiRaidTune('MOB_MONSTER_COUNT', 2)));
  for (let slot = 0; slot < wanted; slot++) {
    let team = Array.from(dokkaebiRaidState.teams.values()).find(t => t.slot === slot);
    if (!team) team = dokkaebiRaidCreateTeam(slot);
    else if (!team.members.size && gameTime >= team.respawnAt) dokkaebiRaidSpawnMembers(team);
  }
  const outs = Math.max(0, Math.floor(dokkaebiRaidTune('OUTSKIRT_RAID_TEAMS', 2)));
  for (let i = 0; i < outs; i++) {
    const slot = 100 + i;
    let team = Array.from(dokkaebiRaidState.teams.values()).find(t => t.slot === slot);
    if (!team) team = dokkaebiRaidCreateTeam(slot, 'outskirt');
    else if (!team.members.size && gameTime >= team.respawnAt) dokkaebiRaidSpawnMembers(team);
  }
}

// 2026-08-24 — 튜토리얼 공성의 압구정 순찰 장군과 같은 인물로 통일한다.
const CONTINUOUS_RAID_SPEAKER = '추매장군 포모(怖慕)';
const CONTINUOUS_RAID_WARNING = '지금 안 치면 늦는다! 적이 몰려온다!';

const continuousRaidState = {
  phase: 'idle',       // idle → warning → active → cooldown
  lastCombatAt: 0,
  launchAt: 0,
  cooldownUntil: 0,
  serial: 0,
  members: new Set(),
};

function continuousRaidTune(key, dflt) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? dflt) : dflt;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : dflt;
}
function continuousRaidBlocked() {
  if (!player || player.state === 'dead') return true;
  if (typeof tutorialModeActive === 'function' && tutorialModeActive()) return true;
  // G-6의 [공성으로 이동] 이후에는 새 습격을 열지 않는다. G-6 전에도 안전한 호환 가드다.
  return typeof siegeTravelActive === 'function' && siegeTravelActive();
}
function continuousRaidCombatActive() {
  if (!player || player.state === 'dead') return false;
  if (player.state === 'battle') return true;
  if (typeof mobs === 'undefined') return false;
  const biteRange = Math.max(1, continuousRaidTune('MOB_HUNT_RADIUS', 60));
  return mobs.some(m => !m.dead && m.aggro && haversine(player.pos, m.pos) <= biteRange);
}
function continuousRaidCandidate(mob) {
  const maxRing = Math.max(1, Math.floor(continuousRaidTune('CONTINUOUS_RAID_RING_MAX', 2)));
  const ring = mob && mob.type ? Number(mob.type.spawnRing) : 0;
  return !!(mob && !mob.dead && !mob.boss && ring >= 1 && ring <= maxRing
    && !mob.continuousRaidId && !mob.questContractId
    && !(typeof mobInFight === 'function' && mobInFight(mob)));
}
function continuousRaidGroupSize(random = Math.random) {
  const min = Math.max(1, Math.floor(continuousRaidTune('CONTINUOUS_RAID_GROUP_MIN', 3)));
  const max = Math.max(min, Math.floor(continuousRaidTune('CONTINUOUS_RAID_GROUP_MAX', 5)));
  return min + Math.floor(Math.max(0, Math.min(0.999999, random())) * (max - min + 1));
}
function continuousRaidReleaseMembers() {
  for (const mob of continuousRaidState.members) {
    if (!mob || mob.dead) continue;
    mob.continuousRaidId = 0;
    mob.aggro = false;
    mob.target = Array.isArray(mob.home) ? mob.home.slice() : null;
  }
  continuousRaidState.members.clear();
}
function resetContinuousRaid(now = gameTime) {
  continuousRaidReleaseMembers();
  continuousRaidState.phase = 'idle';
  continuousRaidState.lastCombatAt = now;
  continuousRaidState.launchAt = 0;
  continuousRaidState.cooldownUntil = 0;
  continuousRaidState.serial = 0;
}
function noteContinuousRaidCombat(now = gameTime) {
  continuousRaidState.lastCombatAt = now;
  if (continuousRaidState.phase === 'warning') {
    continuousRaidState.phase = 'idle';
    continuousRaidState.launchAt = 0;
  }
}
function continuousRaidWarn(now = gameTime) {
  continuousRaidState.phase = 'warning';
  continuousRaidState.launchAt = now
    + Math.max(0, continuousRaidTune('CONTINUOUS_RAID_WARNING_SEC', 4));
  const actor = { name: CONTINUOUS_RAID_SPEAKER, kingdom: playerKingdom,
    pos: player && Array.isArray(player.pos) ? player.pos.slice() : [0, 0] };
  if (typeof showNpcNarration === 'function') showNpcNarration(actor, CONTINUOUS_RAID_WARNING, true);
  else if (typeof log === 'function') log(`📻 [${CONTINUOUS_RAID_SPEAKER}] "${CONTINUOUS_RAID_WARNING}"`, 't-info');
}
function continuousRaidLaunch() {
  const maxActive = Math.max(0, Math.min(1,
    Math.floor(continuousRaidTune('CONTINUOUS_RAID_MAX_ACTIVE', 1))));
  if (!maxActive || continuousRaidState.phase === 'active' || continuousRaidBlocked()) return false;
  const minimum = Math.max(1, Math.floor(
    continuousRaidTune('CONTINUOUS_RAID_GROUP_MIN', 3)));
  const wanted = continuousRaidGroupSize();
  const candidates = mobs.filter(continuousRaidCandidate)
    .sort((a, b) => haversine(player.pos, a.pos) - haversine(player.pos, b.pos))
    .slice(0, wanted);
  if (candidates.length < minimum) {
    // 경고 상태를 유지한 채 후보를 다시 모은다. 최소 규모보다 작은 습격은 출발시키지 않는다.
    continuousRaidState.phase = 'warning';
    continuousRaidState.launchAt = gameTime
      + Math.max(0, continuousRaidTune('CONTINUOUS_RAID_WARNING_SEC', 4));
    return false;
  }
  const pack = candidates;
  const id = ++continuousRaidState.serial;
  continuousRaidState.phase = 'active';
  continuousRaidState.members = new Set(pack);
  for (const mob of pack) {
    mob.continuousRaidId = id;
    mob.aggro = true;               // 링1 비선공의 명시적 습격 예외
    mob.target = player.pos.slice();
    mob.restWait = null;
  }
  floatText(player.pos, `📉 연속 습격 ${pack.length}기!`, false, true);
  log(`📉 연속 습격! 사냥 링의 몹 ${pack.length}기가 몰려옵니다`, 't-battle');
  if (typeof playEtcSound === 'function') playEtcSound('alarmRaid');
  return true;
}
function continuousRaidFinish(defeated) {
  const count = continuousRaidState.members.size;
  continuousRaidReleaseMembers();
  continuousRaidState.phase = 'cooldown';
  continuousRaidState.lastCombatAt = gameTime;
  continuousRaidState.cooldownUntil = gameTime
    + Math.max(0, continuousRaidTune('CONTINUOUS_RAID_COOLDOWN_SEC', 120));
  if (!defeated) return;
  const bonus = Math.max(0, Math.round(continuousRaidTune('CONTINUOUS_RAID_GOLD_BONUS', 18)));
  const reward = typeof addGold === 'function' ? addGold(bonus) : bonus;
  floatText(player.pos, `📈 습격 방어 +${reward}냥`, true);
  log(`📈 연속 습격 방어 성공! 보너스 +${reward}냥 · 연속 상한가를 이어가세요`, 't-win');
  if (typeof updateHUD === 'function') updateHUD();
  return count;
}
function continuousRaidMobDefeated(mob) {
  if (!mob || !continuousRaidState.members.has(mob)) return false;
  continuousRaidState.members.delete(mob);
  mob.continuousRaidId = 0;
  if (!continuousRaidState.members.size) continuousRaidFinish(true);
  return true;
}
function continuousRaidMobRemoved(mob) {
  if (!mob || !continuousRaidState.members.has(mob)) return false;
  continuousRaidState.members.delete(mob);
  mob.continuousRaidId = 0;
  if (!continuousRaidState.members.size) continuousRaidFinish(false);
  return true;
}
function tickContinuousRaid() {
  tickDokkaebiRaidPatrol();
  if (continuousRaidBlocked()) {
    if (continuousRaidState.phase === 'warning' || continuousRaidState.phase === 'active') {
      continuousRaidReleaseMembers();
      continuousRaidState.phase = 'idle';
      continuousRaidState.lastCombatAt = gameTime;
      continuousRaidState.launchAt = 0;
    }
    return;
  }
  if (continuousRaidState.phase === 'active') {
    // 다른 계통이 aggro를 풀어도 습격이 끝날 때까지 플레이어를 향한다.
    for (const mob of continuousRaidState.members) {
      if (!mob || mob.dead) continue;
      mob.aggro = true;
      mob.target = player.pos.slice();
    }
    return;
  }
  if (continuousRaidCombatActive()) {
    noteContinuousRaidCombat();
    return;
  }
  if (continuousRaidState.phase === 'warning') {
    if (gameTime >= continuousRaidState.launchAt) continuousRaidLaunch();
    return;
  }
  if (continuousRaidState.phase === 'cooldown') {
    if (gameTime < continuousRaidState.cooldownUntil) return;
    continuousRaidState.phase = 'idle';
  }
  const idleSec = Math.max(0, continuousRaidTune('CONTINUOUS_RAID_IDLE_SEC', 90));
  if (gameTime - continuousRaidState.lastCombatAt >= idleSec) continuousRaidWarn();
}
