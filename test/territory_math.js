#!/usr/bin/env node
/* ===================================================================
 * 영토 검사 — `npm test` 가 부른다
 *
 * 왜 있나
 *   영토는 **틀려도 게임이 안 멈춘다.** 동 하나가 표에서 빠지거나 거점 좌표가
 *   남의 동으로 넘어가도 화면은 그대로 돌아가고, 수비대가 엉뚱한 데 서고
 *   영웅이 이상한 길로 다니는 결과만 조용히 남는다.
 *   실제로 이 문서에는 '압구정 21 👑' 이라는 틀린 세력균형이 오래 적혀 있었다
 *   (금호 통합으로 55→52동이 된 것이 반영 안 된 값). 사람이 문서를 읽고
 *   일하는 판에서 그건 잘못된 전제로 계속 일하게 만든다 — 기계가 잡았어야 할 것이다.
 *
 * 두 종류를 **일부러 갈라 놨다.**
 *   [규칙] 어떤 밸런스에서도 참이어야 하는 것. 깨지면 코드가 틀렸다.
 *   [계약] 지금의 설계 숫자(52동·24동맹성·편차 0.5). 밸런스를 만지면 깨질 수 있고,
 *          깨지는 것이 **정상**이다. 대신 깨지면 "문서도 같이 고쳐라" 로 읽히게 만든다.
 *          계약 숫자는 아래 CONTRACT 한 곳에만 둔다 — 파일에 흩뿌리지 않는다.
 *
 * ⚠ 게임 파일은 한 글자도 안 고친다. 로드 방법은 test/_load.js 참조.
 * =================================================================== */
'use strict';
const { loadGameJoined, TERRITORY_FILES } = require('./_load.js');

/* ---------- 계약 (값) — 바꾸려면 아래 문서도 같이 ---------- */
const CONTRACT = {
  DONGS: 52,        // 강남 3구 법정동 37 + 신설 15
  ALLIES: 24,       // 변방 강등 9 + 신설 15
  ALLY_MUL: 0.5,    // 동맹성은 모든 수치가 절반
  BALANCE_GAP: 0.5, // 4진영 실효 승점의 최대 편차 (약자가 이길 수 있어야 한다)
};
const DOCS = 'CLAUDE.md · STARTSESSION.md · js/data.js 의 GU_POINTS 위 주석';

/* ---------- 아주 작은 검사 도구 (combat_math.js 와 같은 꼴 — 의존성 0) ---------- */
let pass = 0;
const fails = [];
function ok(cond, msg) { if (cond) pass++; else fails.push(msg); }
function near(actual, expected, msg, eps = 1e-9) {
  ok(Math.abs(actual - expected) <= eps, `${msg}: 기대 ${expected}, 실제 ${actual}`);
}
/** 계약 검사 — 실패 메시지에 '문서도 같이 고쳐라' 를 붙인다 */
function contract(actual, expected, what) {
  ok(actual === expected,
    `계약 위반 — ${what}: 기대 ${expected}, 실제 ${actual}\n      일부러 바꾼 것이라면 ${DOCS} 도 함께 고칠 것`);
}

const G = loadGameJoined(TERRITORY_FILES, `({
  GU_OFFICE, GU_POINTS, SEOUL_GU, KINGDOMS, guFaction, isAlly, ALLY_DONG, CAPTURE_RATE, DECAY_RATE, PUSHBACK_RATE, TUNE,
  ALLY_MUL, dongPoints, inOwnArea, nearHanRiver, nearHanMain, pointInHanRiver, clampMoveBeforeHan,
  routeEntersHanRiver, haversine, DONG_ALIAS, dongShort,
  captureSwitchProbe: () => {
    const name = Object.keys(GU_OFFICE).find(n => n !== '용산구' && guFaction(n) !== playerKingdom);
    const owner = guFaction(name);
    const next = Object.keys(KINGDOMS).find(k => !['neutral', owner, playerKingdom].includes(k));
    const el = document.createElement('div');
    guState[name] = { owner, attacker: playerKingdom, progress: 50, frontlineAdded: true,
      barEl: el, fillEl: el, capLabelEl: null };
    const beforePlayer = player, beforeEnemies = enemies, beforeScan = guScanCd;
    player = null;
    enemies = [{ faction: 'enemy', kingdom: next, state: 'idle', guName: name, pos: GU_OFFICE[name].slice() }];
    guScanCd = 1;
    tickCapture(1, 0.1);
    const out = { attacker: guState[name].attacker, progress: guState[name].progress, next };
    delete guState[name];
    player = beforePlayer; enemies = beforeEnemies; guScanCd = beforeScan;
    return out;
  },
  playerLandInvasionProbe: () => {
    const beforePlayer = player, beforeKingdom = playerKingdom;
    const beforeEnemies = enemies, beforeScan = guScanCd;
    let name = null, oldState;
    try {
      playerKingdom = 'wei';
      name = Object.keys(GU_OFFICE).find(n => n !== '용산구' && guFaction(n) === playerKingdom);
      const owner = guFaction(name);
      const invader = Object.keys(KINGDOMS).find(k => !['neutral', owner].includes(k));
      oldState = guState[name];
      const el = document.createElement('div');
      guState[name] = { owner, attacker: null, progress: 0, frontlineAdded: false,
        barEl: el, fillEl: el, capLabelEl: null };
      player = null;
      enemies = [{ faction: 'enemy', kingdom: invader, state: 'idle', guName: name,
        pos: GU_OFFICE[name].slice() }];
      guScanCd = 1;
      tickCapture(1, 0.1);
      return { attacker: guState[name].attacker, progress: guState[name].progress, invader };
    } finally {
      if (name) {
        if (oldState === undefined) delete guState[name];
        else guState[name] = oldState;
      }
      player = beforePlayer; playerKingdom = beforeKingdom;
      enemies = beforeEnemies; guScanCd = beforeScan;
    }
  },
  captureHoldProbe: () => {
    const beforePlayer = player, beforeEnemies = enemies, beforeScan = guScanCd, beforeLog = log;
    let name = null, oldState;
    try {
      playerKingdom = playerKingdom || 'wei';
      name = Object.keys(GU_OFFICE).find(n => n !== '용산구' && guFaction(n) !== playerKingdom);
      const owner = guFaction(name), office = GU_OFFICE[name].slice();
      oldState = guState[name];
      const el = document.createElement('div');
      guState[name] = { owner, attacker: null, progress: 0, frontlineAdded: false, holdLogged: false,
        barEl: el, fillEl: el, capLabelEl: null };
      player = { faction: 'player', state: 'idle', guName: name, pos: office.slice() };
      enemies = Array.from({ length: 4 }, () => ({ faction: 'enemy', kingdom: owner, state: 'idle',
        guName: name, pos: office.slice(), garrison: name }));
      const logs = [];
      log = msg => logs.push(msg);
      guScanCd = 1;
      tickCapture(1, 0.1);
      tickCapture(1, 0.1);
      const held = { progress: guState[name].progress, holdLogged: guState[name].holdLogged,
        holdLogs: logs.filter(msg => msg.includes('수비대') && msg.includes('버티고 있습니다')).length,
        holdMessage: logs.find(msg => msg.includes('버티고 있습니다')) || '' };
      guState[name].progress = 0; guState[name].attacker = null; guState[name].holdLogged = false;
      enemies = [{ faction: 'enemy', kingdom: playerKingdom, state: 'idle', guName: name, pos: office.slice(), hero: true }];
      tickCapture(1, 0.1);
      return { ...held, clearedProgress: guState[name].progress };
    } finally {
      if (name) {
        if (oldState === undefined) delete guState[name];
        else guState[name] = oldState;
      }
      player = beforePlayer; enemies = beforeEnemies; guScanCd = beforeScan; log = beforeLog;
    }
  },
  capturePushbackProbe: () => {
    const beforePlayer = player, beforeEnemies = enemies, beforeScan = guScanCd;
    let name = null, oldState;
    try {
      name = Object.keys(GU_OFFICE).find(n => n !== '용산구' && guFaction(n) !== playerKingdom);
      const owner = guFaction(name), office = GU_OFFICE[name].slice();
      oldState = guState[name];
      const el = document.createElement('div');
      guState[name] = { owner, attacker: playerKingdom, progress: 53, frontlineAdded: true,
        holdLogged: false, barEl: el, fillEl: el, capLabelEl: null };
      player = null;
      enemies = [{ faction: 'enemy', kingdom: owner, state: 'idle', guName: name, pos: office }];
      guScanCd = 1;
      tickCapture(1, 0.1);
      const defended = guState[name].progress;
      enemies = [];
      tickCapture(1, 0.1);
      return { defended, unoccupied: guState[name].progress };
    } finally {
      if (name) {
        if (oldState === undefined) delete guState[name];
        else guState[name] = oldState;
      }
      player = beforePlayer; enemies = beforeEnemies; guScanCd = beforeScan;
    }
  },
})`);

const { GU_OFFICE, GU_POINTS, SEOUL_GU, KINGDOMS, guFaction, isAlly, ALLY_DONG, CAPTURE_RATE, DECAY_RATE, PUSHBACK_RATE, TUNE,
        ALLY_MUL, dongPoints, inOwnArea, nearHanRiver, nearHanMain, pointInHanRiver, clampMoveBeforeHan,
        routeEntersHanRiver, haversine, DONG_ALIAS, dongShort } = G;

/* 용산구는 중립지대라 점령 대상이 아니다 — 영토 계산에서 늘 빠진다 */
const DONGS = Object.keys(GU_OFFICE).filter(n => n !== '용산구');
const FACTIONS = Object.keys(KINGDOMS).filter(k => k !== 'neutral');
const FEAT = SEOUL_GU.features.map(f => f.properties.name).filter(n => n !== '용산구');

/* =================================================================
 * 1. [규칙] 표와 지도가 같은 세상을 말하는가
 *    좌표표(GU_OFFICE)·폴리곤(SEOUL_GU)·승점표(GU_POINTS)는 서로 다른 파일에 산다.
 *    하나만 늘리고 나머지를 잊는 것이 가장 흔한 사고다.
 * ================================================================= */
for (const n of DONGS) ok(FEAT.includes(n), `'${n}' 은 좌표는 있는데 폴리곤이 없다 — 지도에 안 그려진다`);
for (const n of FEAT) ok(DONGS.includes(n), `'${n}' 은 폴리곤은 있는데 좌표가 없다 — 거점·수비대가 설 자리가 없다`);
for (const n of Object.keys(GU_POINTS)) ok(DONGS.includes(n) || n === '용산구', `GU_POINTS 에 없는 동 '${n}' 이 있다 (유령 키)`);
for (const n of DONGS) ok(GU_POINTS[n] !== undefined, `'${n}' 의 승점이 표에 없다 — 세력균형 계산에서 조용히 0 이 된다`);

/* =================================================================
 * 2. [규칙] 승점과 진영
 * ================================================================= */
for (const n of DONGS) {
  ok(Number.isFinite(GU_POINTS[n]), `'${n}' 승점이 숫자가 아니다 (실제 ${GU_POINTS[n]})`);
  ok(GU_POINTS[n] >= 0, `'${n}' 승점이 음수다 (실제 ${GU_POINTS[n]}) — 가질수록 손해가 된다`);
  ok(FACTIONS.includes(guFaction(n)), `'${n}' 의 주인이 없다 (${guFaction(n)}) — 아무도 못 뺏는 땅이 된다`);
}

/* 도로 확보 전·실패 폴백 계약 — 직선은 한강 본류만 막고 지천은 통과시킨다. */
const south = [127.02, 37.50], north = [127.02, 37.55];
const hanStop = clampMoveBeforeHan(south, north);
ok(haversine(hanStop, north) > 1000 && !nearHanMain(hanStop) && !pointInHanRiver(hanStop),
  `남안→북안 직선 이동이 한강 앞에서 멈추지 않았다 (${hanStop.join(',')})`);
const landDest = [127.06, 37.50];
ok(haversine(clampMoveBeforeHan(south, landDest), landDest) < 1,
  '한강을 지나지 않는 직선 이동까지 잘렸다');
const tanWest = [127.065, 37.505], tanEast = [127.075, 37.505];
ok(nearHanRiver([127.07, 37.505]) && !pointInHanRiver([127.07, 37.505])
    && haversine(clampMoveBeforeHan(tanWest, tanEast), tanEast) < 1,
  '탄천 횡단을 한강으로 잘못 막았다');
ok(routeEntersHanRiver([south, north]), '한강을 건너는 도로 경로 표본을 허용했다');
ok(!routeEntersHanRiver([south, hanStop]), '한강 앞 clamp 직선까지 횡단 경로로 잘못 버렸다');
ok(!routeEntersHanRiver([tanWest, tanEast]), '탄천 경로를 한강 본류 횡단으로 잘못 버렸다');
for (const k of FACTIONS) {
  const own = DONGS.filter(n => guFaction(n) === k);
  ok(own.length > 0, `${k} 진영의 시작 영토가 0 이다`);
  const cap = KINGDOMS[k].capital;
  ok(!!cap && guFaction(cap) === k, `${k} 의 수도 '${cap}' 가 자기 소유가 아니다`);
  ok(!KINGDOMS[k].gus.some(n => n !== '용산구' && !DONGS.includes(n)),
    `${k}.gus 가 존재하지 않는 동을 가리킨다 (${KINGDOMS[k].gus.filter(n => n !== '용산구' && !DONGS.includes(n)).join(',')})`);
}
// 한 동을 두 진영이 동시에 갖지 않는가 — KINGDOMS.gus 가 겹치면 guFaction 이 먼저 걸린 쪽으로 조용히 쏠린다
for (const n of DONGS) {
  const owners = FACTIONS.filter(k => KINGDOMS[k].gus.includes(n));
  ok(owners.length <= 1, `'${n}' 을 ${owners.join('·')} 가 동시에 갖고 있다`);
}

/* =================================================================
 * 3. [규칙] 거점 좌표(GU_OFFICE)가 실제로 그 동 안에 있는가
 *    수비대 배치·영웅 순찰선·점령 가중치(×3)가 전부 이 좌표를 기준점으로 쓴다.
 *    좌표 하나가 남의 동이나 강물로 새면 그 동의 모든 계산이 조용히 어긋난다.
 * ================================================================= */
for (const n of DONGS) {
  ok(inOwnArea(n, GU_OFFICE[n]), `'${n}' 의 거점 좌표가 자기 동 폴리곤 밖이다`);
  const intruder = DONGS.find(m => m !== n && inOwnArea(m, GU_OFFICE[n]));
  ok(!intruder, `'${n}' 의 거점 좌표가 '${intruder}' 안에도 들어간다 — 폴리곤이 겹쳤다`);
  ok(!nearHanRiver(GU_OFFICE[n]), `'${n}' 의 거점 좌표가 한강 위다`);
}

/* =================================================================
 * 4. [규칙] 동맹성 — ALLY_MUL 이 빠짐없이, 그리고 동맹성에만 걸리는가
 * ================================================================= */
/* ⚠ `ALLY_DONG instanceof Set` 로 쓰면 안 된다 — 게임은 vm 의 별도 realm 에서 돌아
 *   거기의 Set 은 이 파일의 Set 과 다른 생성자다(실측: 항상 false). 생김새로 본다. */
ok(typeof isAlly === 'function' && ALLY_DONG && typeof ALLY_DONG.has === 'function' && typeof ALLY_DONG.size === 'number',
  '동맹성 판정(isAlly/ALLY_DONG)이 없다');
for (const n of ALLY_DONG) ok(DONGS.includes(n), `동맹성 목록에 없는 동 '${n}' 이 있다`);
for (const n of DONGS) {
  const base = GU_POINTS[n] || 0;
  const eff = dongPoints(n);
  ok(Number.isFinite(eff), `'${n}' 의 실효 승점이 숫자가 아니다 (실제 ${eff})`);
  if (isAlly(n)) ok(eff === base * ALLY_MUL, `동맹성 '${n}' 에 ALLY_MUL 이 안 걸렸다 (${base} → ${eff})`);
  else ok(eff === base, `일반 동 '${n}' 에 배수가 걸렸다 (${base} → ${eff}) — 동맹성이 아닌데 절반이 됐다`);
}

/* =================================================================
 * 5. [규칙] 표기 — 라벨은 반드시 dongShort() 를 거친다
 * ================================================================= */
ok(DONG_ALIAS && typeof DONG_ALIAS === 'object', '표기 별칭표(DONG_ALIAS)가 없다');
for (const n of Object.keys(DONG_ALIAS)) ok(DONGS.includes(n), `별칭표가 없는 동 '${n}' 을 가리킨다`);
for (const n of DONGS) {
  const s = dongShort(n);
  ok(typeof s === 'string' && s.length > 0, `'${n}' 의 표시 이름이 비었다`);
}

/* 공격 진영이 바뀌면 앞 진영이 쌓은 점령도를 훔쳐서는 안 된다. */
const switched = G.captureSwitchProbe();
ok(switched.attacker === switched.next, '우세한 새 공격 진영으로 attacker가 바뀌어야 한다');
ok(switched.progress > 0 && switched.progress < 1,
  `공격 진영 교체 시 이전 점령도 50을 승계했다 (실제 ${switched.progress})`);
const invadedPlayerLand = G.playerLandInvasionProbe();
ok(invadedPlayerLand.attacker === invadedPlayerLand.invader && invadedPlayerLand.progress > 0,
  `적 부대가 플레이어 영토 점령에 기여하지 않았다 (공격자 ${invadedPlayerLand.attacker} · 진행도 ${invadedPlayerLand.progress})`);
const heldCapture = G.captureHoldProbe();
ok(heldCapture.progress === 0 && heldCapture.holdLogged && heldCapture.holdLogs === 1
    && heldCapture.holdMessage.includes('수비대 4부대'),
  `수비 4부대 우세 때 점령도가 멈춘 이유를 한 번만 알려야 한다 (${JSON.stringify(heldCapture)})`);
near(heldCapture.clearedProgress, 2.7,
  '수비 전멸 뒤 구청 위 주인공+영웅의 1게임초 점령도', 1e-9);
const pushedBack = G.capturePushbackProbe();
near(pushedBack.defended, 52.28,
  '구청 안 수비 1부대가 53% 점령도를 1게임초 되돌린 결과', 1e-9);
near(pushedBack.unoccupied, 52.16,
  '수비가 사라진 뒤 1게임초 자연 감소 결과', 1e-9);
ok(CAPTURE_RATE === 0.30 && DECAY_RATE === 0.12 && PUSHBACK_RATE === 0.20,
  `점령 상승·자연 감소·수비 되돌림 노브가 바뀌었다 (상승 ${CAPTURE_RATE} · 감소 ${DECAY_RATE} · 수비 ${PUSHBACK_RATE})`);
/* 2026-08-23 — 주인공이 성에 서 있어도 4부대 수비(12)는 못 민다.
 * 수비를 깬 뒤의 소요 시간만 짧아진다는 계약을 고정한다. */
near(3 + TUNE.CAPTURE_PLAYER_W, 6, '구청 위 주인공 가중치');
near(100 / ((3 + TUNE.CAPTURE_PLAYER_W + 3) * TUNE.CAPTURE_RATE), 37.04,
  '수비 전멸 뒤 주인공+영웅이 성 하나를 미는 데 드는 게임초', 0.1);

/* =================================================================
 * 6. [계약] 지금의 설계 숫자 — 깨지면 문서도 같이 고친다
 * ================================================================= */
contract(DONGS.length, CONTRACT.DONGS, '영토 동 수');
contract(FEAT.length, CONTRACT.DONGS, '폴리곤 수');
contract(ALLY_DONG.size, CONTRACT.ALLIES, '동맹성 수');
contract(ALLY_MUL, CONTRACT.ALLY_MUL, '동맹성 배수 ALLY_MUL');

const points = {};
for (const k of FACTIONS) points[k] = 0;
for (const n of DONGS) points[guFaction(n)] += dongPoints(n);
const vals = Object.values(points);
const gap = Math.round((Math.max(...vals) - Math.min(...vals)) * 100) / 100;
ok(gap <= CONTRACT.BALANCE_GAP,
  `계약 위반 — 4진영 실효 승점 편차: 허용 ${CONTRACT.BALANCE_GAP}, 실제 ${gap} (${FACTIONS.map(k => k + ' ' + points[k]).join(' · ')})\n` +
  `      약자가 이길 수 있어야 한다는 규칙이다. 승점을 만졌다면 ${DOCS} 도 함께 고칠 것`);

/* =================================================================
 * 결과
 * ================================================================= */
console.log(`\n영토 — 동 ${DONGS.length}(동맹성 ${ALLY_DONG.size}) · 진영 ${FACTIONS.length} · 검사 ${pass + fails.length}건`);
console.log(`  세력균형: ${FACTIONS.map(k => `${k} ${Math.round(points[k] * 10) / 10}`).join(' · ')} (편차 ${gap})`);
if (fails.length) {
  console.log(`\n❌ ${fails.length}건 실패\n`);
  for (const f of fails) console.log('  · ' + f);
  process.exit(1);
}
console.log(`🎉 통과 — 표·지도 일치 · 거점 좌표 · 동맹성 배수 · 세력균형 계약 모두 정상\n`);
