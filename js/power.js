/* ===================================================================
 * 강남 4국 대장전 — power.js : 전투력 (한 숫자로 보는 내 강함)
 *
 * 왜 있나 (2026-08-07 · 舊 [기록] 탭 자리를 물려받았다)
 *   무기 등급·정예·기병·건물 버프·도사 축복·학당 연구·아이템이 각자 다른 배수로
 *   곱해지는데, 사람은 **지금 내가 세졌는지**를 알 방법이 없었다. 옛 [기록] 탭은
 *   그 답을 못 줬다 — 지나간 줄이 60개 쌓여도 정보가 아니었다(사용자 판단).
 *   그래서 흘러가는 기록 대신 **지금 상태 한 숫자**를 둔다. 스카우터가 하는 일이다.
 *
 * ⚠ 이 파일은 강남 전용이다. squad.js·hud.js 는 부모와 0-diff 라 여기 것이 새면 안 된다.
 *   hud.js 는 `typeof combatPower === 'function'` 으로만 부른다(없는 판은 no-op).
 *
 * ⚠ **공식을 여기서 다시 쓰지 않는다.** 공격력·방어력이 어떻게 곱해지는지는 squad.js 의
 *   atkMul·defMul 이 정본이고, 여기는 **그 결과를 읽어서 합칠 뿐**이다. 재료 목록을
 *   여기에 베껴 두면 squad.js 가 바뀔 때마다 이 화면이 조용히 거짓말을 한다.
 *   아래 SOURCES 도 '수치'가 아니라 '지금 켜져 있는가'만 본다 — 같은 이유다.
 * =================================================================== */
'use strict';

/** 치명타가 실제로 올려 주는 기대 피해 배수 — 확률과 배수를 하나로 접는다.
 *  10% 확률로 1.5배면 1 + 0.1×0.5 = 1.05. '확률'과 '배수'를 따로 보여 주면
 *  둘 중 어느 쪽에 투자할지 사람이 계산해야 한다. */
function critFactor(sq) {
  return 1 + sq.critChance * (sq.critMul - 1);
}

/** 전투력 — 곱해지는 축을 전부 곱하고 병력을 실은 뒤 계수로 보기 좋은 자리수로 옮긴다.
 *  ⚠ 곱셈인 이유: 게임 안에서 실제로 곱해지기 때문이다. 더하기로 만들면 "공격만 올려도
 *    숫자가 오르네"가 되어, 방어를 같이 올려야 강해지는 이 판의 구조를 거꾸로 가르친다. */
function combatPower(sq) {
  if (!sq) return 0;
  const p = sq.troops * sq.atkMul * sq.defMul * critFactor(sq) * sq.atkSpeedMul * TUNE.POWER_K;
  return Math.max(0, Math.round(p));
}

/* 지금 켜져 있는 힘의 출처 — **수치가 아니라 on/off 만** 본다(위 ⚠ 참조).
 * 여기 한 줄을 더하면 화면에 딱지가 하나 는다. 순서가 곧 표시 순서다. */
const POWER_SOURCES = [
  { icon: '🗡', name: () => (player ? player.weaponName : ''),
    on: () => player && (!!player.weaponItem || (player.weaponTierEquipped !== false && player.weaponTier > 1)) },
  { icon: '⭐', name: () => '정예', on: () => player && player.elite },
  { icon: '🐎', name: () => '기병', on: () => player && player.mounted },
  { icon: '🧙', name: () => '도사 축복', on: () => player && ((player.sageAtk || 1) > 1 || (player.sageDef || 1) > 1 || (player.sageMove || 1) > 1) },
  { icon: '🎒', name: () => '봇짐', on: () => player && player.medOn },
  { icon: '🏥', name: () => '본전치료소', on: () => player && player.clinicOn },
  { icon: '🏋', name: () => '훈련도감', on: () => player && player.buffOn('train') },
  { icon: '🛠', name: () => '풀매수', on: () => player && player.buffOn('depot') },
  { icon: '🎓', name: () => '일타학당', on: () => player && ((player.tacticsBonus || 0) > 0 || (player.formationBonus || 0) > 0) },
  { icon: '🥓', name: () => '육포', on: () => typeof jerkyUntil !== 'undefined' && jerkyUntil > Date.now() },
  { icon: '🌿', name: () => '인삼', on: () => typeof ginsengUntil !== 'undefined' && ginsengUntil > Date.now() },
  { icon: '🏰', name: () => '아군 성', on: () => player && player.villageMul > 1 },
  { icon: '💀', name: () => '적국 성', on: () => player && player.villageMul < 1, bad: true },
];

/** 화면이 그릴 재료 — 계산은 여기서 끝내고 hud.js 는 그리기만 한다. */
function powerReport() {
  if (!player) return null;
  return {
    power: combatPower(player),
    troops: Math.max(0, Math.round(player.troops)),
    rows: [
      { icon: '⚔', name: '공격', mul: player.atkMul },
      { icon: '🛡', name: '방어', mul: player.defMul },
      { icon: '💥', name: '치명타', mul: critFactor(player) },
      { icon: '⚡', name: '공격속도', mul: player.atkSpeedMul },
    ],
    sources: POWER_SOURCES.filter(s => { try { return s.on(); } catch (e) { return false; } })
      .map(s => ({ icon: s.icon, name: s.name(), bad: !!s.bad })),
  };
}

/** 같은 진영 AI 부대와 견줘 몇 배인가 — 숫자 하나만 보면 큰지 작은지 모른다.
 *  기준은 **지금 지도 위 적 야전 부대의 중앙값**이다(수비대·영웅·NPC 제외 —
 *  성에 눌러앉은 수비대까지 세면 기준이 늘 낮게 나와 실제보다 세 보인다). */
function powerRelative() {
  if (!player || typeof enemies === 'undefined') return null;
  const xs = enemies
    .filter(e => e.state !== 'dead' && !e.garrison && !e.hero && e.faction !== playerKingdom)
    .map(e => combatPower(e))
    .filter(n => n > 0)
    .sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = xs[Math.floor(xs.length / 2)];
  return { mid, ratio: mid ? combatPower(player) / mid : null, n: xs.length };
}
