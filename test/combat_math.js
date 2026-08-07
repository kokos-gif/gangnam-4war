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
  TUNE, TYPES, winProb, gangMul, gangDmg, relation, Squad,
  setBattles: (v) => { battles = v; },
})`);

const { TUNE, TYPES, winProb, gangMul, gangDmg, relation, Squad, setBattles } = G;
const COMBAT_TYPES = Object.keys(TYPES).filter(t => !TYPES[t].npc); // 영웅은 상성 밖(beats: null)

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
 *   여럿이 한 부대를 때릴 때 두 번째부터 피해가 줄어든다(TUNE.GANG_FALLOFF).
 * ================================================================= */
const victim = sq('inf');
const b1 = { a: victim, b: sq('arc') };
const b2 = { a: victim, b: sq('spear') };
const b3 = { a: sq('arc'), b: victim };

setBattles([b1]);
near(gangMul(victim, b1), 1, '1:1 이면 감쇠가 없어야 한다');

setBattles([b1, b2, b3]);
near(gangMul(victim, b1), 1, '첫 번째 교전은 감쇠 없음');
near(gangMul(victim, b2), TUNE.GANG_FALLOFF, '두 번째 교전은 GANG_FALLOFF 만큼');
near(gangMul(victim, b3), TUNE.GANG_FALLOFF ** 2, '세 번째 교전은 제곱');
ok(TUNE.GANG_FALLOFF > 0 && TUNE.GANG_FALLOFF <= 1, `GANG_FALLOFF 는 0~1 이어야 한다 (실제 ${TUNE.GANG_FALLOFF})`);

// 피해는 정수이고, 아무리 감쇠해도 **최소 1** — 0 이 되면 공짜 타격이라 전투가 안 끝난다
setBattles([b1, b2, b3]);
for (const dmg of [1, 2, 5, 37, 100]) {
  const d = gangDmg(dmg, victim, b3);
  finite(d, `gangDmg(${dmg})`);
  ok(Number.isInteger(d), `gangDmg(${dmg}) 가 정수가 아니다 (실제 ${d})`);
  ok(d >= 1, `gangDmg(${dmg}) 가 1 미만 (실제 ${d}) — 공짜 타격이 된다`);
  ok(d <= dmg, `gangDmg(${dmg}) 가 원래 피해보다 크다 (실제 ${d})`);
}
setBattles([b1]);
ok(gangDmg(7, victim, b1) === 7, '1:1 이면 피해가 그대로여야 한다');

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
const dodgeOf = (bonus) => dodgeGet.call({ dodgeBonus: bonus });

finite(dodgeOf(0), '회피 기본값');
near(dodgeOf(0), TUNE.DODGE_BASE, '아이템이 없으면 기본 회피 그대로');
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
 * 결과
 * ================================================================= */
console.log(`\n전투 계산 — 병종 ${COMBAT_TYPES.length}종(${COMBAT_TYPES.join('·')}) · 검사 ${pass + fails.length}건`);
if (fails.length) {
  console.log(`\n❌ ${fails.length}건 실패\n`);
  for (const f of fails) console.log('  · ' + f);
  process.exit(1);
}
console.log(`🎉 통과 — 승률 대칭·상성 방향·감쇠 지수·최소피해 1 모두 정상\n`);
