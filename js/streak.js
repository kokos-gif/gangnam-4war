/* ===================================================================
 * 강남 4국 대장전 — 처치 연쇄 "연속 상한가"
 * 시간은 도로 이동과 함께 흐르는 게임초를 쓴다. 배속이 바뀌어도 세계 이동 대비
 * 연쇄 창의 길이가 바뀌지 않게 하려는 규칙이다.
 * =================================================================== */
'use strict';

const killStreakState = {
  count: 0, best: 0, expiresAt: 0, stage: 0,
  floatWindowAt: 0, floatCount: 0,
};

function killStreakTune(key, fallback) {
  return typeof TUNE === 'object' ? (TUNE[key] ?? fallback) : fallback;
}
function killStreakStage(count = killStreakState.count) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n >= Math.max(1, Math.floor(Number(killStreakTune('KILL_STREAK_STEP_3', 8))))) return 3;
  if (n >= Math.max(1, Math.floor(Number(killStreakTune('KILL_STREAK_STEP_2', 5))))) return 2;
  if (n >= Math.max(1, Math.floor(Number(killStreakTune('KILL_STREAK_STEP_1', 3))))) return 1;
  return 0;
}
function killStreakRewardProfile(count = killStreakState.count) {
  const stage = killStreakStage(count);
  const goldBonus = stage ? Math.max(0, Number(killStreakTune(`KILL_STREAK_GOLD_BONUS_${stage}`, [0, .1, .25, .5][stage]))) : 0;
  const dropBonus = stage ? Math.max(0, Number(killStreakTune(`KILL_STREAK_DROP_BONUS_${stage}`, [0, .25, .5, 1][stage]))) : 0;
  return { stage, goldBonus, dropBonus };
}
function killStreakGoldAmount(base, count = killStreakState.count) {
  const n = Math.max(0, Number(base) || 0);
  return Math.round(n * (1 + killStreakRewardProfile(count).goldBonus));
}
function killStreakDropRate(base, count = killStreakState.count) {
  const n = Math.max(0, Math.min(1, Number(base) || 0));
  return Math.max(0, Math.min(1, n * (1 + killStreakRewardProfile(count).dropBonus)));
}
function clearKillStreakCurrent() {
  killStreakState.count = 0;
  killStreakState.expiresAt = 0;
  killStreakState.stage = 0;
}
function resetKillStreak() {
  clearKillStreakCurrent();
  killStreakState.best = 0;
  killStreakState.floatWindowAt = 0;
  killStreakState.floatCount = 0;
  updateKillStreakHUD();
}
function expireKillStreak(now = gameTime) {
  if (killStreakState.count > 0 && Number(now) >= killStreakState.expiresAt) clearKillStreakCurrent();
  return killStreakState.count;
}
function killStreakRemaining(now = gameTime) {
  expireKillStreak(now);
  return killStreakState.count > 0 ? Math.max(0, killStreakState.expiresAt - Number(now)) : 0;
}
function bestKillStreak() { return killStreakState.best; }

function allowKillStreakFloat() {
  const now = typeof performance === 'object' && typeof performance.now === 'function'
    ? performance.now() : Date.now();
  if (now - killStreakState.floatWindowAt >= 1000) {
    killStreakState.floatWindowAt = now;
    killStreakState.floatCount = 0;
  }
  const limit = Math.max(0, Math.floor(Number(killStreakTune('KILL_STREAK_FLOAT_LIMIT_PER_SEC', 2))));
  if (killStreakState.floatCount >= limit) return false;
  killStreakState.floatCount++;
  return true;
}
function showKillStreakStage(pos) {
  if (!pos || !allowKillStreakFloat() || typeof document !== 'object' || typeof map !== 'object') return;
  const layer = document.getElementById('fx-layer');
  if (!layer || typeof map.project !== 'function') return;
  const px = map.project(pos);
  const el = document.createElement('div');
  el.className = 'float-text good kill-streak-float';
  el.style.left = px.x + 'px';
  el.style.top = (px.y - Math.max(0, Number(killStreakTune('KILL_STREAK_FLOAT_Y_PX', 145)))) + 'px';
  const duration = Math.max(0, Number(killStreakTune('KILL_STREAK_FLOAT_MS', 1250)));
  if (typeof el.style.setProperty === 'function') el.style.setProperty('--kill-streak-float-ms', `${duration}ms`);
  el.textContent = `📈 연속 상한가 ${killStreakState.count}!`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), duration);
}
function recordPlayerKill(pos, now = gameTime) {
  expireKillStreak(now);
  const previousStage = killStreakState.stage;
  killStreakState.count++;
  killStreakState.best = Math.max(killStreakState.best, killStreakState.count);
  killStreakState.expiresAt = Number(now) + Math.max(0, Number(killStreakTune('KILL_STREAK_WINDOW_SEC', 20)));
  killStreakState.stage = killStreakStage();
  if (killStreakState.stage > previousStage) {
    showKillStreakStage(pos);
    if (typeof playGameSound === 'function') playGameSound('streak');
  }
  updateKillStreakHUD(now);
  return killStreakState.count;
}
function updateKillStreakHUD(now = gameTime) {
  expireKillStreak(now);
  if (typeof document !== 'object') return;
  const chip = document.getElementById('hud-kill-streak');
  if (!chip) return;
  const active = killStreakState.count > 0;
  chip.classList.toggle('hidden', !active);
  chip.title = `세션 최고 연속 상한가 ${killStreakState.best}`;
  if (!active) return;
  const countEl = document.getElementById('hud-kill-streak-count');
  const timeEl = document.getElementById('hud-kill-streak-time');
  if (countEl) countEl.textContent = killStreakState.count;
  if (timeEl) timeEl.textContent = `${killStreakRemaining(now).toFixed(1)}초`;
}
