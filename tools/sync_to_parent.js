/* ===================================================================
 * 강남 → 부모(서울 점령전) 일괄 적용 — 한 방향 전용
 *
 * 이 판은 부모 없이 혼자 돈다(server.js 가 자기 폴더만 서빙한다). 부모는 **배포에 필요 없고**,
 * 오직 0-diff 공유 파일을 나중에 한꺼번에 넘길 때만 있으면 된다. 그 넘기는 일을 이 도구가 한다.
 *
 *   node tools/sync_to_parent.js            → 진단만 (아무것도 안 고침)
 *   node tools/sync_to_parent.js --apply    → 강남 것으로 부모를 덮어씀
 *   node tools/sync_to_parent.js --to "D:/어디/map 3go"
 *
 * ⚠ 반대 방향(부모 → 강남)은 일부러 없다. 두 방향을 다 열면 어느 쪽이 정본인지 흐려지고,
 *   그 순간 "고쳤는데 원복됐다" 가 시작된다. 강남이 정본이다.
 * =================================================================== */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

/* 양판이 글자까지 같아야 하는 파일 — 전투 공식·몹 행동·HUD·훈련장.
 * 좌표·진영·문구 같은 판별 데이터는 여기 넣지 않는다(각자 달라야 맞다). */
const SHARED = ['js/combat.js', 'js/hud.js', 'js/mob.js', 'js/squad.js', 'test.html'];

const HERE = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const FORCE = args.includes('--force');
const toIdx = args.indexOf('--to');
const PARENT = path.resolve(toIdx >= 0 && args[toIdx + 1] ? args[toIdx + 1] : path.join(HERE, '..', 'map 3go'));

function read(f) { try { return fs.readFileSync(f); } catch { return null; } }

if (!fs.existsSync(path.join(PARENT, 'server.js'))) {
  console.log(`부모 판이 여기 없습니다: ${PARENT}`);
  console.log('이 PC 에는 강남만 받아 둔 것이고, 그래도 강남은 정상입니다 — 부모는 실행에 필요 없습니다.');
  console.log('나중에 부모가 있는 PC 에서 이 명령을 다시 돌리면 그때 한꺼번에 넘어갑니다.');
  process.exit(0);
}

/* 부모 작업트리가 더러우면 덮어쓰지 않는다 — git 으로 되돌릴 수 있는 상태에서만 건드린다. */
function dirtyInParent() {
  try {
    const out = execFileSync('git', ['status', '--porcelain', '--', ...SHARED],
      { cwd: PARENT, encoding: 'utf8' });
    return out.split('\n').map(s => s.trim()).filter(Boolean);
  } catch {
    return null; // git 저장소가 아님 → 판단 불가
  }
}

/* 공유 파일이 쓰는 TUNE 키가 받는 쪽에 다 있는지 본다.
 * 밸런스 표(tune_defaults.js)는 판별 데이터라 넘기지 않는데, 공유 파일은 그 표의 키를 참조한다.
 * 새 키를 쓰는 combat.js 만 넘기면 부모에서 TUNE.그키 가 undefined 가 되고,
 * 곱셈에 섞여 NaN 피해로 조용히 번진다 — 터지지 않아서 더 나쁜 종류의 고장이다. */
function tuneKeysOf(dir) {
  const f = path.join(dir, 'tune_defaults.js');
  if (!fs.existsSync(f)) return null;
  try {
    // 클래식 스크립트(최상위 const)라 require 로는 못 읽는다 — 읽어서 eval 한다
    return new Set(Object.keys((0, eval)(fs.readFileSync(f, 'utf8') + ';TUNE_DEFAULTS')));
  } catch { return null; }
}
function missingTuneKeys() {
  const have = tuneKeysOf(PARENT);
  if (!have) return null;
  const used = new Set();
  for (const rel of SHARED) {
    const txt = read(path.join(HERE, rel));
    if (!txt) continue;
    // 주석을 먼저 걷어낸다 — 설명에 쓰는 `TUNE.CRIT_*_MAX` 같은 와일드카드가 없는 키로 잡힌다(실측 오탐)
    const code = txt.toString('utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    for (const m of code.matchAll(/\bTUNE\.([A-Z][A-Z0-9_]*[A-Z0-9])\b/g)) used.add(m[1]);
  }
  return [...used].filter(k => !have.has(k)).sort();
}

const rows = SHARED.map((rel) => {
  const mine = read(path.join(HERE, rel));
  const theirs = read(path.join(PARENT, rel));
  return {
    rel, mine, theirs,
    state: mine === null ? '강남에 없음'
      : theirs === null ? '부모에 없음 (새로 감)'
        : mine.equals(theirs) ? '동일' : '다름',
  };
});

const changed = rows.filter(r => r.state === '다름' || r.state === '부모에 없음 (새로 감)');

console.log(`강남 : ${HERE}`);
console.log(`부모 : ${PARENT}\n`);
for (const r of rows) console.log(`  ${r.state === '동일' ? '=' : '≠'} ${r.rel.padEnd(16)} ${r.state}`);

if (rows.some(r => r.mine === null)) {
  console.error('\n강남 쪽 파일이 없습니다 — 목록(SHARED)이 낡았는지 확인하십시오.');
  process.exit(1);
}
if (!changed.length) {
  console.log('\n양판이 이미 같습니다. 넘길 것이 없습니다.');
  process.exit(0);
}
const missing = missingTuneKeys();
if (missing === null) {
  console.log('\n⚠ 부모의 tune_defaults.js 를 읽지 못했습니다 — TUNE 키 검사를 건너뜁니다.');
} else if (missing.length) {
  console.log(`\n⚠ 부모에 없는 TUNE 키 ${missing.length}개를 공유 파일이 씁니다:`);
  for (const k of missing) console.log(`    TUNE.${k}`);
  console.log('  이대로 넘기면 부모에서 undefined 가 되어 NaN 으로 번집니다.');
  console.log('  부모의 tune_defaults.js 에 그 키와 TUNE_GROUPS 항목을 먼저 넣으십시오.');
}

if (!APPLY) {
  console.log(`\n${changed.length}개가 다릅니다. 실제로 넘기려면:`);
  console.log('  npm run sync:apply');
  process.exit(0);
}
if (missing && missing.length && !FORCE) {
  console.error('\nTUNE 키가 모자라 중단합니다. 부모 표를 먼저 채우십시오. (무시하려면 --force)');
  process.exit(1);
}

const dirty = dirtyInParent();
if (dirty === null) {
  console.error('\n부모가 git 저장소가 아닙니다 — 덮어쓰면 되돌릴 방법이 없어 중단합니다.');
  process.exit(1);
}
if (dirty.length && !FORCE) {
  console.error('\n부모 쪽 공유 파일에 커밋 안 된 수정이 있습니다:');
  for (const d of dirty) console.error(`    ${d}`);
  console.error('\n덮어쓰면 그 수정이 사라집니다. 부모에서 먼저 커밋하거나 정리한 뒤 다시 실행하십시오.');
  console.error('(그 수정을 버려도 좋다면 --force)');
  process.exit(1);
}

for (const r of changed) {
  const dest = path.join(PARENT, r.rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, r.mine);
  console.log(`  → ${r.rel}`);
}
console.log(`\n${changed.length}개를 부모에 넘겼습니다. 부모 폴더에서 확인하고 커밋하십시오:`);
console.log(`  cd "${PARENT}"`);
console.log('  git diff --stat');
console.log('  git add -A && git commit -m "공유 파일 일괄 반영 — 강남판에서 넘어옴" && git push');
