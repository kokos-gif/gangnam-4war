/* ===================================================================
 * _load.js — 게임 로직을 node 안에 띄우는 로더 (테스트 공용)
 *
 * 왜 필요한가
 *   이 판의 js/*.js 는 전부 **클래식 스크립트**다(최상위 const·전역 209개·모듈 0건).
 *   `require` 로는 한 줄도 못 읽는다 — 내보내는 게 없기 때문이다.
 *   그렇다고 모듈로 바꾸면 브라우저 로드 순서·0-diff 공유 파일이 전부 흔들린다.
 *   그래서 **브라우저가 하는 그대로** 한다: 파일을 순서대로 이어 붙여 한 스코프에서 실행.
 *   test/tune_coverage.js 의 '읽어서 eval' 기법과 같은 원리이고, 여러 파일로 확장한 것뿐이다.
 *
 * 무엇을 속이나 (stub)
 *   전투 계산은 순수하지만 **같은 파일 안에** 마커를 그리는 함수가 섞여 있다.
 *   실행되지는 않아도 파일이 통째로 평가되므로 이름은 있어야 한다.
 *   그래서 document·maplibregl·map 을 최소한으로만 만들어 준다.
 *   ⚠ 이 스텁이 커지기 시작하면 그건 '테스트가 어렵다' 가 아니라 **계산과 그리기가
 *     섞였다** 는 신호다. 스텁을 늘리기 전에 그 함수를 순수하게 뗄 수 있는지 먼저 볼 것.
 *
 * ⚠ 게임 파일은 한 글자도 안 고친다. 0-diff 공유 파일(combat.js·squad.js…)을
 *   테스트 편의로 고치면 부모와 어긋난다 — 테스트가 게임에 맞추는 쪽이 항상 옳다.
 * =================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

/* 브라우저 흉내 — 게임이 이름을 찾을 때 없으면 ReferenceError 로 통째로 죽는다.
 * 값이 맞을 필요는 없고 '있기만' 하면 되는 것들이다(계산 경로는 이걸 안 쓴다). */
function browserStubs() {
  const noop = () => {};
  const el = () => ({
    style: { setProperty: noop, removeProperty: noop },
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    appendChild: noop, remove: noop, addEventListener: noop,
    querySelector: () => el(), querySelectorAll: () => [],
    textContent: '', innerHTML: '', dataset: {},
  });
  return {
    document: {
      createElement: el, getElementById: () => el(),
      querySelector: () => el(), querySelectorAll: () => [],
      addEventListener: noop, body: el(),
    },
    maplibregl: {
      Marker: class { constructor() {} setLngLat() { return this; } addTo() { return this; } remove() {} getElement() { return el(); } },
      LngLat: class {},
    },
    map: { project: () => ({ x: 0, y: 0 }), getSource: () => null, addLayer: noop, on: noop },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    /* IS_LOCAL_DEV 판정이 읽는다 — 테스트는 '공개 모드' 로 본다(개발 전용 분기가 안 켜지게). */
    location: { hostname: 'test.invalid', href: 'https://test.invalid/', search: '', protocol: 'https:' },
    navigator: { userAgent: 'node-test' },
    requestAnimationFrame: noop, cancelAnimationFrame: noop,
    setTimeout, clearTimeout, setInterval, clearInterval,
    performance: { now: () => 0 },
    console,
  };
}

/**
 * 게임 파일을 **이어 붙여 한 번에** 실행하고, 마지막 표현식의 값을 돌려준다.
 *
 * ⚠ 파일마다 따로 실행하면 안 된다(해 보고 접었다). 클래식 스크립트의 최상위 `const`·`let`
 *   은 전역 객체에 안 올라가는 **렉시컬 바인딩**이라, vm 이 파일마다 스코프를 새로 열면
 *   뒤 파일이 앞 파일의 `TUNE`·`TYPES` 를 못 본다. 브라우저는 `<script>` 들이 같은 렉시컬
 *   스코프를 공유하므로 문제가 없다 — **이어 붙이는 것이 그 동작을 그대로 재현한다.**
 *
 * @param {string[]} files ROOT 기준 상대경로 (index.html 의 로드 순서와 같게)
 * @param {string} expr   돌려받을 표현식 (예: `({TUNE, TYPES, winProb})`)
 */
function loadGameJoined(files, expr) {
  const sandbox = browserStubs();
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  const src = files
    .map(f => `/* ===== ${f} ===== */\n` + fs.readFileSync(path.join(ROOT, f), 'utf8'))
    .join('\n;\n');

  try {
    return vm.runInContext(src + '\n;\n(' + expr + ')', ctx, { filename: 'game(joined)' });
  } catch (e) {
    throw new Error(`게임 로드 실패: ${e.message}\n  (파일 순서가 브라우저와 같은지 확인 — index.html 참조)`);
  }
}

/* 전투 계산에 필요한 최소 묶음 — **index.html 의 순서 그대로**.
 * ⚠ gangnam_dong.js(64KB 좌표)를 뺄 수 없다: data.js 가 최상위에서 DONG_CENTER 를 읽는다.
 *   사람은 읽지 말아야 할 파일이지만 기계는 읽어야 한다(0.1초). */
const COMBAT_FILES = [
  'tune_defaults.js', 'gangnam_dong.js',
  'js/data.js', 'js/util.js', 'js/hit_fx.js', 'js/streak.js', 'js/squad.js', 'js/combat.js',
];
/* 영토·영웅 검사용 — 위에 territory.js 가 더 붙는다(loop.js 는 안 붙인다: tick 이 돌기 시작한다).
 * ⚠ water.js 는 territory.js **앞**이어야 한다 — nearHanRiver 가 로드 시점에 WATER_POLYS 로
 *   bbox 표를 만든다. 뒤에 두면 표가 빈 채로 굳어 물 판정이 조용히 전부 false 가 된다. */
const TERRITORY_FILES = COMBAT_FILES.concat(['js/water.js', 'js/territory.js']);
/* 소굴·우두머리 드롭·근접 대화 연결 검사. index.html 의 상대 순서를 유지한다. */
const LAIR_FILES = TERRITORY_FILES.concat(['js/sites_lairs.js', 'js/npcs.js', 'js/mob.js', 'js/raid.js']);
/* 아이템 배선 검사용 — **item_defs.js 가 data.js 앞**이어야 한다(index.html 과 같은 순서).
 * data.js 가 최상위에서 window.ITEM_DEFS 를 읽어 UNIQUE_ITEMS 를 만들기 때문에,
 * 뒤에 두면 표가 빈 채로 굳어 "아이템이 하나도 없다"가 조용히 참이 된다. */
const ITEM_FILES = [
  'tune_defaults.js', 'gangnam_dong.js', 'item_defs.js',
  'js/data.js', 'js/util.js', 'js/hit_fx.js', 'js/streak.js', 'js/squad.js', 'js/combat.js',
];

module.exports = { loadGameJoined, browserStubs, COMBAT_FILES, TERRITORY_FILES, LAIR_FILES, ITEM_FILES, ROOT };
