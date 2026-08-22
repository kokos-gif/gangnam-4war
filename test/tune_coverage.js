#!/usr/bin/env node
/* ===================================================================
 * 관리자 패널 커버리지 검사 — `npm test`
 *
 * 이 프로젝트의 규율: **TUNE의 모든 수치는 admin 패널에 노출된다.**
 * 지금까지 이걸 사람이 눈으로 세어 확인해 왔는데("admin 134키 100% 노출"),
 * 새 시스템을 만들 때마다 빠뜨리기 쉬운 종류의 일이라 기계에 맡긴다.
 *
 * 검사 항목
 *   1. 미노출 — TUNE_DEFAULTS에 있는데 TUNE_GROUPS 어디에도 없는 키
 *   2. 유령   — TUNE_GROUPS에 있는데 TUNE_DEFAULTS에 없는 키(오타·삭제 잔재)
 *   3. 중복   — 두 패널에 동시에 실린 키
 *   4. cat 누락 — 카테고리가 없는 패널(색이 회색 폴백으로 조용히 떨어진다)
 *   5. cat 미정의 — tune_defaults가 쓰는 cat이 admin.html의 CAT 팔레트에 없음
 *
 * 5번이 중요하다: 두 파일에 나뉘어 있어 한쪽만 고치면 조용히 어긋난다.
 * =================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

const ROOT = path.join(__dirname, '..');
const TUNE_PATH = path.join(ROOT, 'tune_defaults.js');
const ADMIN_PATH = path.join(ROOT, 'admin.html');

/* 클래식 스크립트라 require로는 못 읽는다 — 읽어서 eval 해야 최상위 const가 잡힌다.
 * (window 내보내기 줄은 node에 window가 없으므로 잘라낸다) */
function loadTune() {
  const src = readSrc(TUNE_PATH).replace(/if \(typeof window[\s\S]*$/, '');
  return { D: eval(src + ';TUNE_DEFAULTS'), G: eval(src + ';TUNE_GROUPS') };
}
/* admin.html에서 CAT 팔레트 블록만 뽑아 평가 */
function loadCats() {
  const html = readSrc(ADMIN_PATH);
  const m = html.match(/const CAT = \{[\s\S]*?\n  \};/);
  if (!m) throw new Error('admin.html에서 CAT 팔레트를 찾지 못했습니다');
  return eval('(function(){' + m[0] + ';return CAT;})()');
}

const { D, G } = loadTune();
const CAT = loadCats();

const listed = G.flatMap(g => g.items.map(i => i[0]));
const fails = [];

const missing = Object.keys(D).filter(k => !listed.includes(k));
if (missing.length) fails.push(`미노출 ${missing.length}개 — admin에서 조절할 수 없는 수치: ${missing.join(', ')}`);

const ghost = listed.filter(k => !(k in D));
if (ghost.length) fails.push(`유령 ${ghost.length}개 — TUNE에 없는 키가 패널에 실림: ${ghost.join(', ')}`);

const dup = listed.filter((k, i) => listed.indexOf(k) !== i);
if (dup.length) fails.push(`중복 ${dup.length}개 — 두 패널에 동시에 실림: ${[...new Set(dup)].join(', ')}`);

const noCat = G.filter(g => !g.cat).map(g => g.title);
if (noCat.length) fails.push(`cat 누락 ${noCat.length}개 — 회색 폴백으로 떨어짐: ${noCat.join(' / ')}`);

const badCat = [...new Set(G.map(g => g.cat).filter(c => c && !CAT[c]))];
if (badCat.length) fails.push(`cat 미정의 ${badCat.length}개 — admin.html의 CAT 팔레트에 없음: ${badCat.join(', ')}`);

const byCat = {};
for (const g of G) byCat[g.cat] = (byCat[g.cat] || 0) + 1;

console.log(`TUNE ${Object.keys(D).length}키 · 패널 ${G.length}개 · 노출 ${listed.length}개`);
console.log('카테고리: ' + Object.entries(byCat).map(([k, v]) => `${(CAT[k] || {}).name || k} ${v}`).join(' · '));
const empty = G.filter(g => !g.items.length).map(g => g.title);
if (empty.length) console.log(`빈 패널(추가 예정) ${empty.length}개: ${empty.join(' / ')}`);

if (fails.length) {
  console.error('\n💥 커버리지 검사 실패');
  for (const f of fails) console.error('  ✗ ' + f);
  process.exit(1);
}
console.log('\n🎉 통과 — 미노출·유령·중복·cat 문제 없음');
