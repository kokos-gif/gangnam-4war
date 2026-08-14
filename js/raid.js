/* ===================================================================
 * 강남 4국 대장전 — raid.js : 무전투 늘어짐 방지 "연속 습격"
 *
 * 기존 시작 사냥 링의 몹을 잠시 플레이어 쪽으로 보내는 상태기다. 새 몹 행동이나
 * 별도 전투 계통은 만들지 않고 mob.js의 aggro·추격·처치 흐름을 그대로 사용한다.
 * =================================================================== */
'use strict';

const CONTINUOUS_RAID_SPEAKER = '포모장군';
const CONTINUOUS_RAID_WARNING = '지금 안 치면 늦는다! 매수세가 몰려온다!';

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
