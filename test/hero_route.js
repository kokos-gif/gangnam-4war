#!/usr/bin/env node
/* ===================================================================
 * 영웅 순찰 경로 검사 — `npm test` 가 부른다
 *
 * 무엇을 지키는가 — 순찰 영웅은 일반 침공군과 달리 **자기 영지 안에서만** 돈다.
 *   코드에서 그 역할을 실제로 지키는 자리는 heroSegOK() 하나뿐이다. 여기가 새면
 *   적 진영의 대장군이 순찰 명령만으로 남의 땅을 가로질러 걸어다니는데, 아무 오류도
 *   안 나고 화면도 멀쩡하다. 사람이 그 순간을 직접 보기 전까지 아무도 모른다.
 *
 * 어떻게 보는가 — **영웅이 실제로 밟는 좌표**를 다시 잰다.
 *   heroSegOK 에게 "네 판단이 맞냐" 고 묻지 않는다(그러면 검사가 자기 자신을
 *   검사하는 꼴이다). 나온 순찰선을 pointAlong 으로 FINE(m) 간격으로 훑어
 *   **한 점이라도 남의 땅이거나 한강이면 실패**로 떨어뜨린다.
 *   FINE 은 게임의 표본 간격(HERO_SEG)보다 반드시 촘촘해야 한다 — 안 그러면
 *   게임이 놓친 구멍을 검사도 똑같이 놓친다(아래에서 그것도 검사한다).
 *
 * 왜 무작위까지 도나 — **초기 배치만 보면 이 검사는 태어나자마자 초록불이다.**
 *   실제 사고는 전쟁이 진행돼 영토가 섞였을 때 난다. 실측(2026-08-07)으로
 *   HERO_SEG=160 일 때 무작위 200회 중 루트 466개 가운데 16개가 남의 땅을 밟았고,
 *   그건 초기 배치에서는 한 번도 안 나오는 위반이었다.
 *
 * 깊게 파려면: node test/hero_route.js 5000
 *
 * ⚠ 게임 파일은 한 글자도 안 고친다. 로드 방법은 test/_load.js 참조.
 * =================================================================== */
'use strict';
const { loadGameJoined, TERRITORY_FILES } = require('./_load.js');

const FINE = 10;                                   // 재표본 간격(m) — 게임보다 촘촘해야 한다
const ITER = Math.max(1, parseInt(process.argv[2], 10) || 200); // 퍼즈 반복
const SEED = 12345;                                // 고정 — 실패를 그대로 재현할 수 있어야 한다

/* ---------- 아주 작은 검사 도구 (combat_math.js 와 같은 꼴 — 의존성 0) ---------- */
let pass = 0;
const fails = [];
function ok(cond, msg) { if (cond) pass++; else fails.push(msg); }

const G = loadGameJoined(TERRITORY_FILES, `({
  GU_OFFICE, guOwner, KINGDOMS, heroOwn, heroBorder, heroSegOK, buildHeroRoute,
  inOwnArea, nearHanRiver, haversine, pointAlong, HERO_SEG, HERO_NEAR,
})`);
const { GU_OFFICE, guOwner, KINGDOMS, heroOwn, heroBorder, heroSegOK, buildHeroRoute,
        inOwnArea, nearHanRiver, haversine, pointAlong, HERO_SEG, HERO_NEAR } = G;

const DONGS = Object.keys(GU_OFFICE).filter(n => n !== '용산구');
const FACTIONS = Object.keys(KINGDOMS).filter(k => k !== 'neutral');

/* 소유권 갈아끼우기 — guOwner 는 게임과 같은 객체라 여기서 바꾸면 guFaction 이 바로 따라온다.
 * (게임 파일을 고치는 게 아니라 게임이 이미 가진 '점령으로 주인이 바뀐다'는 통로를 쓰는 것) */
function setOwners(fn) {
  for (const n of Object.keys(guOwner)) delete guOwner[n];
  if (fn) for (const n of DONGS) { const k = fn(n); if (k) guOwner[n] = k; }
}

/** 순찰선을 FINE 간격으로 훑어 위반을 센다 — 영웅이 실제로 서게 되는 좌표 그대로 */
function walkViolations(k, r) {
  const own = heroOwn(k);
  const bad = { land: 0, river: 0, first: null, samples: 0 };
  for (let d = 0; d <= r.path.total; d += FINE) {
    const p = pointAlong(r.path, d);
    bad.samples++;
    const river = nearHanRiver(p);
    const off = !own.some(nm => inOwnArea(nm, p));
    if (river || off) {
      if (river) bad.river++; else bad.land++;
      if (!bad.first) bad.first = `${Math.round(d)}m/${Math.round(r.path.total)}m 지점 (${river ? '한강' : '남의 땅'})`;
    }
  }
  return bad;
}

/** 한 진영의 순찰선이 규칙을 지키는지 — 모든 시나리오가 이걸 통과해야 한다 */
function checkRoute(k, label) {
  const r = buildHeroRoute(k);
  const own = heroOwn(k);
  // 루트가 없는 것 자체는 실패가 아니다 — 영지가 1동뿐이거나, 내 땅만 밟아서는 아무 데도
  // 못 가는 상황이 실제로 있다. 그때 영웅은 제자리를 지킨다(tickHero 가 r.path 없이도 돈다).
  // '루트가 있어야 마땅한 상황'은 시나리오 쪽에서 따로 못 박는다.
  if (!r) return { r: null, own };
  ok(r.dongs.length >= 2, `${label} ${k}: 정거장이 ${r.dongs.length} 개인 루트가 나왔다 — 왕복할 선이 안 된다`);
  for (const n of r.dongs) ok(own.includes(n), `${label} ${k}: 순찰 정거장 '${n}' 이 내 땅이 아니다`);
  ok(new Set(r.dongs).size === r.dongs.length, `${label} ${k}: 같은 동을 두 번 지난다 (${r.dongs.join('→')})`);
  ok(Number.isFinite(r.path.total) && r.path.total > 0, `${label} ${k}: 순찰선 길이가 이상하다 (${r.path.total})`);

  const bad = walkViolations(k, r);
  ok(bad.land === 0 && bad.river === 0,
    `${label} ${k}: 영웅이 밟으면 안 되는 곳을 지난다 — 남의 땅 ${bad.land}표본 · 한강 ${bad.river}표본, 첫 위반 ${bad.first}\n` +
    `      경로 ${r.dongs.join('→')}\n` +
    `      HERO_SEG(${HERO_SEG}m) 가 그 사이를 건너뛰었다는 뜻이다 — 영웅 순찰 역할 위반`);
  return { r, own, bad };
}

/* =================================================================
 * 0. 검사 자체가 성립하는가 — 게임보다 촘촘히 재고 있는가
 *    이걸 안 보면 HERO_SEG 를 FINE 보다 작게 만든 순간 검사가 조용히 무력해진다.
 * ================================================================= */
ok(FINE < HERO_SEG, `재표본 간격(${FINE}m)이 게임의 표본 간격(${HERO_SEG}m)보다 촘촘하지 않다 — 이 검사는 게임이 놓친 것을 못 잡는다`);
ok(Number.isFinite(HERO_NEAR) && HERO_NEAR > 0, `HERO_NEAR 가 이상하다 (${HERO_NEAR})`);

/* =================================================================
 * 1. heroSegOK 단위 — 명백한 것을 명백하게 판단하는가
 * ================================================================= */
{
  setOwners(null);
  const k = FACTIONS[0];
  const own = heroOwn(k);
  const a = GU_OFFICE[own[0]];
  ok(heroSegOK(a, a, own) === true, 'heroSegOK: 같은 점끼리는 통과해야 한다');
  // 내 땅 아닌 곳으로 가는 구간은 반드시 막혀야 한다
  const foreign = DONGS.find(n => !own.includes(n));
  ok(heroSegOK(a, GU_OFFICE[foreign], []) === false, 'heroSegOK: 소유 목록이 비면 어떤 구간도 통과하면 안 된다');
  /* 강을 건너는 구간은 온 땅이 내 것이어도 막혀야 한다 (나룻배 없이 못 건넌다).
   * ⚠ 위도로 남북을 가르면 안 된다 — 압구정동은 위도가 높아도 한강 **남안**이다
   *   (그렇게 짚었다가 강을 안 건너는 쌍을 골라 검사가 헛돌았다). 실제로 강 위를
   *   지나는 쌍을 찾아서 쓴다. */
  let cross = null;
  for (const a of DONGS) {
    for (const b of DONGS) {
      if (a === b) continue;
      const pa = GU_OFFICE[a], pb = GU_OFFICE[b];
      const n = Math.ceil(haversine(pa, pb) / 50);
      for (let i = 1; i < n && !cross; i++) {
        const t = i / n;
        if (nearHanRiver([pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t])) cross = [a, b];
      }
      if (cross) break;
    }
    if (cross) break;
  }
  ok(!!cross, '강을 건너는 동 쌍을 하나도 못 찾았다 — 한강 판정(nearHanRiver)이 죽었을 수 있다');
  if (cross) ok(heroSegOK(GU_OFFICE[cross[0]], GU_OFFICE[cross[1]], DONGS) === false,
    `heroSegOK: ${cross[0]}→${cross[1]} 은 한강을 지나는데 통과시켰다 — 온 땅이 내 것이어도 강은 못 건넌다`);
}

/* =================================================================
 * 2. 시나리오 — 초기 배치 + 손으로 고른 극단
 * ================================================================= */
const scenes = [];

// (1) 초기 배치
scenes.push(['초기배치', null]);
// (2) 한 진영이 전부 가진 판 — 국경이 0 이라 '영지 전체 순회' 폴백으로 떨어진다.
//     폴백이 살아 있는지, 그리고 폴백이 강을 건너지 않는지가 관심사다.
scenes.push(['독점(국경0)', () => FACTIONS[0]]);
// (3) 영지가 1동뿐 — 루트가 null 이어야 하고, 터지면 안 된다
scenes.push(['영지1동', (n) => (n === DONGS[0] ? FACTIONS[0] : FACTIONS[1])]);
// (4) 강으로 두 조각 — 남북을 한 진영이 갖는다. 강 건너 구간은 통째로 빠져야 한다
scenes.push(['강으로두조각', (n) => (GU_OFFICE[n][1] > 37.53 || GU_OFFICE[n][1] < 37.49 ? FACTIONS[0] : FACTIONS[1])]);

for (const [label, fn] of scenes) {
  setOwners(fn);
  const got = {};
  for (const k of FACTIONS) {
    // heroBorder 는 언제나 heroOwn 의 부분집합이어야 한다
    const own = heroOwn(k), border = heroBorder(k);
    ok(border.every(n => own.includes(n)), `${label} ${k}: 국경 동에 내 땅이 아닌 것이 섞였다`);
    got[k] = checkRoute(k, label);
  }
  /* 시나리오별로 '이건 이래야 마땅하다' 를 못 박는다 — 안 박으면 전부 루트 null 이
   * 나와도 검사가 조용히 통과한다(위반 0건은 순찰을 아예 안 해도 참이다). */
  if (label === '초기배치') {
    for (const k of FACTIONS) ok(!!got[k].r, `초기배치 ${k}: 순찰선이 없다 — 영웅이 제자리에 선다`);
  }
  if (label === '독점(국경0)') {
    const k = FACTIONS[0];
    ok(heroBorder(k).length === 0, `독점 시나리오인데 ${k} 의 국경 동이 ${heroBorder(k).length} 개다 — 폴백 경로를 안 타고 있다`);
    ok(!!got[k].r, `독점 ${k}: 국경이 없을 때 '영지 전체 순회' 폴백이 죽었다`);
  }
  if (label === '영지1동') {
    ok(got[FACTIONS[0]].r === null, `영지1동 ${FACTIONS[0]}: 갈 곳이 없는데 순찰선이 나왔다`);
  }
}
// 결정성 — 같은 소유권이면 언제나 같은 루트여야 한다(무작위가 섞이면 재현이 안 된다)
setOwners(null);
for (const k of FACTIONS) {
  const a = buildHeroRoute(k), b = buildHeroRoute(k);
  ok(JSON.stringify(a && a.dongs) === JSON.stringify(b && b.dongs), `${k}: 같은 영토인데 순찰선이 두 번 다르게 나온다`);
}

/* =================================================================
 * 3. 퍼즈 — 무작위 소유권. 시드 고정이라 실패는 그대로 재현된다
 * ================================================================= */
let seed = SEED;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
let routes = 0, nulls = 0, samples = 0, badRoutes = 0;
const before = fails.length;
for (let it = 0; it < ITER; it++) {
  setOwners(() => FACTIONS[Math.floor(rnd() * FACTIONS.length)]);
  for (const k of FACTIONS) {
    const got = checkRoute(k, `퍼즈#${it}`);
    if (!got.r) { nulls++; continue; }
    routes++; samples += got.bad.samples;
    if (got.bad.land || got.bad.river) badRoutes++;
  }
}
setOwners(null); // 뒷정리 — 뒤에 검사가 붙어도 초기 배치에서 시작하게

/* =================================================================
 * 결과
 * ================================================================= */
console.log(`\n영웅 경로 — 시나리오 ${scenes.length}종 + 퍼즈 ${ITER}회(시드 ${SEED})`);
console.log(`  루트 ${routes}개 · 루트없음 ${nulls}개 · ${FINE}m 재표본 ${samples.toLocaleString()}점 · 위반 루트 ${badRoutes}개`);
console.log(`  게임 표본 간격 HERO_SEG=${HERO_SEG}m · 검사 ${pass + fails.length}건 (퍼즈 구간 실패 ${fails.length - before}건)`);
if (fails.length) {
  console.log(`\n❌ ${fails.length}건 실패\n`);
  for (const f of fails.slice(0, 12)) console.log('  · ' + f);
  if (fails.length > 12) console.log(`  … 외 ${fails.length - 12}건`);
  process.exit(1);
}
console.log(`🎉 통과 — 어떤 소유권에서도 순찰 영웅은 자기 땅만 밟는다\n`);
