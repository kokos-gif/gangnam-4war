/* ===================================================================
 * 강남 4국 대장전 — hit_fx.js : 플레이어 관련 타격 피드백 4등급
 *
 * 히트스톱·지도 흔들림·전면 섬광·피해 숫자 크기를 한 등급표에서 함께 올린다.
 * 흔들림·섬광·줌 펀치는 하나의 rAF만 쓰고, 현재 세기와 새 세기 중 큰 값만 채택한다.
 * =================================================================== */
'use strict';

const HIT_FX_GRADE = Object.freeze({ NONE: 0, NORMAL: 1, CRITICAL: 2, DEFEAT: 3, MAJOR: 4 });
const hitFxState = { shakePx: 0, flashAlpha: 0, zoomPunch: 0, raf: 0, lastTs: 0 };
const hitFxSkillRings = new Map();
const hitFxCasterFlashes = new Map();
const hitFxFlashingMobs = new Set();
const hitFxSparkWindow = { start: 0, count: 0 };
const SKILL_RING_STYLE = Object.freeze({
  1: { cls: 'ring-s1', tuneKey: 'SKILL1_RING_M', dflt: 26 },
  2: { cls: '', tuneKey: null, dflt: 60 },
  3: { cls: 'ring-s3', tuneKey: 'SKILL3_RING_M', dflt: 44 },
});

function hitFxTune(key, dflt) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? dflt) : dflt;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : dflt;
}
function hitFxProfile(grade) {
  const g = Math.max(1, Math.min(4, Math.floor(Number(grade) || 1)));
  const fallbacks = [
    null,
    { stopMs: 30, shakePx: 0.5, flashAlpha: 0.02, damageScale: 0.8 },
    { stopMs: 50, shakePx: 1.5, flashAlpha: 0.06, damageScale: 1 },
    { stopMs: 80, shakePx: 4, flashAlpha: 0.16, damageScale: 1.35 },
    { stopMs: 130, shakePx: 9, flashAlpha: 0.38, damageScale: 1.8 },
  ];
  const d = fallbacks[g];
  return {
    grade: g,
    stopMs: Math.max(0, hitFxTune(`HIT_FX_STOP_${g}_MS`, d.stopMs)),
    shakePx: Math.max(0, hitFxTune(`HIT_FX_SHAKE_${g}_PX`, d.shakePx)),
    flashAlpha: Math.max(0, Math.min(1, hitFxTune(`HIT_FX_FLASH_${g}_ALPHA`, d.flashAlpha))),
    damageScale: Math.max(0, hitFxTune(`HIT_FX_DAMAGE_${g}_SCALE`, d.damageScale)),
  };
}
function hitFxPlayerRelated(attacker, defender) {
  return !!((attacker && attacker.faction === 'player') || (defender && defender.faction === 'player'));
}
function hitFxGradeForSquad(attacker, defender, damage, crit = false) {
  if (!hitFxPlayerRelated(attacker, defender)) return HIT_FX_GRADE.NONE;
  const remaining = defender ? defender.troops - damage : Infinity;
  // 이 게임의 부대 격파는 0명이 아니라 30% 퇴각선에서 확정된다. 튜토리얼 보호 부대처럼
  // 자동 퇴각을 막은 갈래만 0명을 실제 격파선으로 쓴다.
  const retreatLine = defender && !defender.tutorialNoAutoRetreat
    ? Math.max(0, Number(defender.retreatThreshold) || 0) : 0;
  const enemyDefeat = !!(attacker && attacker.faction === 'player' && defender
    && defender.faction !== 'player' && remaining <= retreatLine);
  if (enemyDefeat && (defender.hero || defender.cityDefender)) return HIT_FX_GRADE.MAJOR;
  if (enemyDefeat) return HIT_FX_GRADE.DEFEAT;
  return crit ? HIT_FX_GRADE.CRITICAL : HIT_FX_GRADE.NORMAL;
}
function hitFxGradeForMob(mob, damage, crit = false) {
  if (!mob || mob.dead) return HIT_FX_GRADE.NONE;
  const defeated = mob.hp - damage <= 0;
  if (defeated && mob.boss) return HIT_FX_GRADE.MAJOR;
  if (defeated) return HIT_FX_GRADE.DEFEAT;
  return crit ? HIT_FX_GRADE.CRITICAL : HIT_FX_GRADE.NORMAL;
}
function hitFxDamageScale(grade) {
  return grade > 0 ? hitFxProfile(grade).damageScale : 1;
}
function startHitFxFrame() {
  if (hitFxState.raf) return;
  hitFxState.lastTs = performance.now();
  hitFxState.raf = requestAnimationFrame(hitFxFrame);
}
/* 2026-08-20: 스킬 발동도 기존 타격 흔들림의 상태·감쇠·rAF를 쓰되 섬광과 히트스톱은 더하지 않는다. */
function triggerScreenShake(px) {
  const amount = Math.max(0, Number(px) || 0);
  if (!(amount > 0)) return false;
  hitFxState.shakePx = Math.max(hitFxState.shakePx, amount);
  startHitFxFrame();
  return true;
}
function triggerSkillScreenShake(mul = 1) {
  return triggerScreenShake(hitFxTune('SKILL_CAST_SHAKE_PX', 5.5) * mul);
}
/* 2026-08-25 — 스킬별 부가 연출. combat.js 의 playerSkillCastFeedback 이 typeof 가드로 부른다.
 * ⚠ test/combat_math.js 의 skillFeedbackProbe 가 map·DOM 없는 노드 환경에서 이 경로를
 * 지나므로 아래 가드를 절대 빼지 말 것. 섬광(hitFxState.flashAlpha)도 더하지 말 것 —
 * 같은 테스트가 스킬 발동의 flash === 0 을 계약으로 고정하고 있다. */
function playerSkillCastFx(skillNo) {
  flashSkillCaster();
  if (skillNo === 1 || skillNo === 2 || skillNo === 3) spawnSkillRing(skillNo);
}
function flashSkillCaster() {
  if (typeof document === 'undefined' || typeof player === 'undefined' || !player || !player.el) return;
  const wrap = player.el.querySelector('.char-wrap');
  if (!wrap || !wrap.classList) return;
  if (hitFxCasterFlashes.has(wrap)) clearTimeout(hitFxCasterFlashes.get(wrap));
  wrap.classList.remove('skill-cast-flash');
  void wrap.offsetWidth;
  wrap.classList.add('skill-cast-flash');
  const timer = setTimeout(() => {
    if (hitFxCasterFlashes.get(wrap) !== timer) return;
    wrap.classList.remove('skill-cast-flash');
    hitFxCasterFlashes.delete(wrap);
  }, 320);
  hitFxCasterFlashes.set(wrap, timer);
}
function skillRingRadiusM(skillNo, ringStyle) {
  let radius = NaN;
  if (skillNo === 1 && typeof playerSkill1Radius === 'function') radius = Number(playerSkill1Radius());
  else if (skillNo === 2 && typeof playerSkill2Radius === 'function') radius = Number(playerSkill2Radius());
  else if (skillNo === 3 && typeof playerSkill3Radius === 'function') radius = Number(playerSkill3Radius());
  if (!(radius > 0) || !Number.isFinite(radius)) {
    radius = ringStyle.tuneKey ? hitFxTune(ringStyle.tuneKey, ringStyle.dflt) : ringStyle.dflt;
  }
  return Math.max(1, radius);
}
function spawnSkillRing(skillNo) {
  const ringStyle = SKILL_RING_STYLE[skillNo];
  if (!ringStyle) return;
  if (typeof document === 'undefined' || typeof map === 'undefined' || !map) return;
  if (typeof player === 'undefined' || !player || !player.pos) return;
  const layer = document.getElementById('fx-layer');
  if (!layer) return;
  const radius = skillRingRadiusM(skillNo, ringStyle);
  // m → 화면 px: 중심과 동쪽으로 radius m 떨어진 점을 각각 투영해 차이를 잰다.
  const center = map.project(player.pos);
  const lngPerM = 1 / (111320 * Math.cos(player.pos[1] * Math.PI / 180));
  const edge = map.project([player.pos[0] + radius * lngPerM, player.pos[1]]);
  const r = Math.max(24, Math.abs(edge.x - center.x));
  const d = document.createElement('div');
  d.className = `skill2-ring${ringStyle.cls ? ` ${ringStyle.cls}` : ''}`;
  d.style.left = `${center.x}px`;
  d.style.top = `${center.y}px`;
  d.style.setProperty('--ring-r', `${r.toFixed(1)}px`);
  layer.appendChild(d);
  const timer = setTimeout(() => {
    hitFxSkillRings.delete(d);
    d.remove();
  }, 500);
  hitFxSkillRings.set(d, timer);
}
function spawnSkill2Ring() { spawnSkillRing(2); }
function allowHitSpark() {
  const now = typeof performance === 'object' ? performance.now() : Date.now();
  if (now - hitFxSparkWindow.start > 1000) {
    hitFxSparkWindow.start = now;
    hitFxSparkWindow.count = 0;
  }
  return ++hitFxSparkWindow.count <= hitFxTune('HIT_SPARK_LIMIT_PER_SEC', 12);
}
function spawnHitSpark(pos, grade) {
  if (typeof document === 'undefined' || typeof map === 'undefined' || !map) return;
  const layer = document.getElementById('fx-layer');
  if (!layer) return;
  const p = map.project(pos);
  const d = document.createElement('div');
  d.className = 'hit-spark';
  d.style.left = `${p.x}px`;
  d.style.top = `${p.y}px`;
  d.style.setProperty('--spark-k', String([0, 0.8, 1, 1.3, 1.6][Math.max(1, Math.min(4, grade))]));
  layer.appendChild(d);
  const timer = setTimeout(() => { hitFxSkillRings.delete(d); d.remove(); }, 320);
  hitFxSkillRings.set(d, timer);
}
/* 2026-08-26 — 원본 몹이 제거되기 전에 화면 크기로 복제해 처치 순간만 남긴다. */
function spawnDeathPop(defender) {
  if (typeof document === 'undefined' || typeof map === 'undefined' || !map) return;
  const layer = document.getElementById('fx-layer');
  if (!layer || !defender || !defender.el || !defender.pos) return;
  const inner = defender.el.querySelector('.mob-inner');
  if (!inner || typeof defender.el.getBoundingClientRect !== 'function') return;
  const rect = defender.el.getBoundingClientRect();
  if (!(rect.width > 0)) return;
  const p = map.project(defender.pos);
  const wrap = document.createElement('div');
  wrap.className = defender.boss ? 'death-pop boss' : 'death-pop';
  wrap.style.left = `${p.x}px`;
  wrap.style.top = `${p.y}px`;
  wrap.style.width = `${rect.width}px`;
  wrap.style.height = `${rect.height}px`;
  const clone = inner.cloneNode(true);
  clone.style.transform = 'none';
  clone.style.width = '100%';
  clone.style.height = '100%';
  wrap.appendChild(clone);
  layer.appendChild(wrap);
  const timer = setTimeout(() => { hitFxSkillRings.delete(wrap); wrap.remove(); }, 650);
  hitFxSkillRings.set(wrap, timer);
}
function hitFxFrame(ts) {
  hitFxState.raf = 0;
  const elapsed = hitFxState.lastTs ? Math.max(0, (ts - hitFxState.lastTs) / 1000) : 0;
  hitFxState.lastTs = ts;
  const active = hitFxState.shakePx > 0 || hitFxState.flashAlpha > 0 || hitFxState.zoomPunch > 0;

  /* 2026-08-26 — fx-layer는 map의 형제다. 배율을 한쪽에만 걸면 몹은 움직이는데
   * 그 자리의 처치 팝·스파크는 남는다. 두 겹에 같은 값을 건다. */
  const battlefield = document.getElementById('map');
  const fxLayer = document.getElementById('fx-layer');
  const a = hitFxState.shakePx;
  const z = hitFxState.zoomPunch;
  if (a > 0 || z > 0) {
    const x = (Math.random() * 2 - 1) * a;
    const y = (Math.random() * 2 - 1) * a;
    const t = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(1 + z).toFixed(4)})`;
    if (battlefield) battlefield.style.transform = t;
    if (fxLayer) fxLayer.style.transform = t;
  } else {
    if (battlefield) battlefield.style.removeProperty('transform');
    if (fxLayer) fxLayer.style.removeProperty('transform');
  }
  const flash = document.getElementById('hit-fx-flash');
  if (flash) flash.style.opacity = String(hitFxState.flashAlpha);

  hitFxState.shakePx = Math.max(0, hitFxState.shakePx
    - hitFxTune('HIT_FX_SHAKE_DECAY_PX_PER_SEC', 20) * elapsed);
  hitFxState.flashAlpha = Math.max(0, hitFxState.flashAlpha
    - hitFxTune('HIT_FX_FLASH_DECAY_PER_SEC', 2) * elapsed);
  hitFxState.zoomPunch = Math.max(0, hitFxState.zoomPunch
    - hitFxTune('HIT_FX_ZOOM_DECAY_PER_SEC', 0.06) * elapsed);
  // 피크가 아주 작아도 최소 한 프레임은 그린 뒤, 다음 프레임에서 0으로 정리한다.
  if (active) {
    hitFxState.raf = requestAnimationFrame(hitFxFrame);
  } else {
    hitFxState.lastTs = 0;
    if (flash) flash.style.opacity = '0';
  }
}
function triggerHitFx(grade) {
  if (!(grade > 0)) return false;
  const fx = hitFxProfile(grade);
  // 중첩 합산 금지: 진행 중인 값과 새 값 중 더 큰 쪽만 남긴다.
  hitFxState.shakePx = Math.max(hitFxState.shakePx, fx.shakePx);
  hitFxState.flashAlpha = Math.max(hitFxState.flashAlpha, fx.flashAlpha);
  /* 2026-08-26 — 보스·영웅·성문 격파에만 시각 줌. 게임 배속은 건드리지 않는다. */
  if (grade >= HIT_FX_GRADE.MAJOR) {
    hitFxState.zoomPunch = Math.max(hitFxState.zoomPunch, hitFxTune('HIT_FX_ZOOM_PUNCH', 0.015));
  }
  startHitFxFrame();
  return true;
}
function mobHitFlashCleanupMs(defender, flashMs, nowMs = null) {
  const now = nowMs == null
    ? (typeof performance === 'object' ? performance.now() : Date.now()) : nowMs;
  const stopRemainMs = Math.max(0, (Number(defender && defender.hitStopUntil) || 0) - now);
  return stopRemainMs + Math.max(0, flashMs) + 40;
}
function playPlayerHitFeedback(attacker, defender, grade = HIT_FX_GRADE.NORMAL) {
  if (!(grade > 0) || !hitFxPlayerRelated(attacker, defender)) return false;
  if (typeof playCombatImpactSound === 'function') playCombatImpactSound(attacker, defender);
  else if (typeof playGameSound === 'function') playGameSound('hit');
  const fx = hitFxProfile(grade);
  if (typeof pauseSquadSprite === 'function') {
    pauseSquadSprite(attacker, fx.stopMs);
    pauseSquadSprite(defender, fx.stopMs);
  }
  /* 2026-08-26 — 몹 피격 플래시와 방향 반동. 부대의 .hit-react 에 해당하는 것이
   * 몹에는 없었다. damageMob의 기존 훅을 받아 비공유 효과 파일에서만 붙인다. */
  if (defender && defender.el && defender.el.classList
      && defender.el.classList.contains('mob-marker')) {
    const el = defender.el;
    const inner = el.querySelector('.mob-inner');
    if (inner) {
      const flashMs = Math.max(0, hitFxTune('HIT_FLASH_MS', 80));
      el.style.setProperty('--hit-ms', `${flashMs}ms`);
      const recoil = Math.max(0, hitFxTune('MOB_HIT_RECOIL_PX', 4));
      const east = attacker && attacker.pos && defender.pos
        && defender.pos[0] >= attacker.pos[0];
      el.style.setProperty('--hit-recoil', `${east ? recoil : -recoil}px`);
      el.classList.remove('mob-hit');
      void inner.offsetWidth;                 // 리플로우로 애니메이션 재시작
      el.classList.add('mob-hit');
      if (defender.mobHitFlashTimer) clearTimeout(defender.mobHitFlashTimer);
      hitFxFlashingMobs.add(defender);
      defender.mobHitFlashTimer = setTimeout(() => {
        el.classList.remove('mob-hit');
        defender.mobHitFlashTimer = 0;
        hitFxFlashingMobs.delete(defender);
      }, mobHitFlashCleanupMs(defender, flashMs));
      if (grade >= HIT_FX_GRADE.DEFEAT) spawnDeathPop(defender);
    }
  }
  if (attacker && attacker.faction === 'player' && defender && defender.pos
      && allowHitSpark()) spawnHitSpark(defender.pos, grade);
  const flash = typeof document === 'undefined' ? null : document.getElementById('hit-fx-flash');
  if (flash && flash.classList) {
    const playerHurt = !!(defender && (defender.faction === 'player'
      || (typeof player !== 'undefined' && defender === player)));
    flash.classList.toggle('hurt', playerHurt);
  }
  triggerHitFx(grade);
  return true;
}
function resetHitFx() {
  if (hitFxState.raf) cancelAnimationFrame(hitFxState.raf);
  hitFxState.shakePx = 0; hitFxState.flashAlpha = 0; hitFxState.zoomPunch = 0;
  hitFxState.raf = 0; hitFxState.lastTs = 0;
  for (const [ring, timer] of hitFxSkillRings) {
    clearTimeout(timer);
    ring.remove();
  }
  hitFxSkillRings.clear();
  for (const [wrap, timer] of hitFxCasterFlashes) {
    clearTimeout(timer);
    if (wrap.classList) wrap.classList.remove('skill-cast-flash');
  }
  hitFxCasterFlashes.clear();
  for (const mob of hitFxFlashingMobs) {
    if (mob.mobHitFlashTimer) clearTimeout(mob.mobHitFlashTimer);
    if (mob.el && mob.el.classList) mob.el.classList.remove('mob-hit');
    mob.mobHitFlashTimer = 0;
  }
  hitFxFlashingMobs.clear();
  hitFxSparkWindow.start = 0; hitFxSparkWindow.count = 0;
  const battlefield = document.getElementById('map');
  if (battlefield) battlefield.style.removeProperty('transform');
  const fxLayer = document.getElementById('fx-layer');
  if (fxLayer) fxLayer.style.removeProperty('transform');
  const flash = document.getElementById('hit-fx-flash');
  if (flash) {
    flash.style.opacity = '0';
    if (flash.classList) flash.classList.remove('hurt');
  }
}
