#!/usr/bin/env node
/* 커밋에 새로 추가·수정되는 이미지가 한꺼번에 비대해지는 것을 막는다.
 * 현재 건물 묶음(49개·약 6.4MiB)은 통과하지만, 원본 시트·대량 생성물을 실수로
 * `git add` 했을 때는 커밋 전에 멈춘다. 검사 대상은 작업 폴더가 아니라 staged blob이다. */
'use strict';
const { execFileSync } = require('child_process');

const IMAGE_RE = /\.(?:png|jpe?g|webp|gif|avif)$/i;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_BATCH_BYTES = 25 * 1024 * 1024;
const MAX_BATCH_FILES = 100;

function git(args, options = {}) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options }).trim();
}
const names = git(['diff', '--cached', '--name-only', '--diff-filter=AM', '-z'])
  .split('\0').filter(Boolean).filter(n => IMAGE_RE.test(n));
let total = 0;
const tooLarge = [];
for (const name of names) {
  const size = Number(git(['cat-file', '-s', `:${name}`]));
  if (!Number.isFinite(size)) continue;
  total += size;
  if (size > MAX_FILE_BYTES) tooLarge.push(`${name} (${(size / 1048576).toFixed(2)}MiB)`);
}

const problems = [];
if (tooLarge.length) problems.push(`개별 5MiB 초과: ${tooLarge.join(' · ')}`);
if (names.length > MAX_BATCH_FILES) problems.push(`이미지 ${names.length}개 (한 커밋 상한 ${MAX_BATCH_FILES}개)`);
if (total > MAX_BATCH_BYTES) problems.push(`이미지 합계 ${(total / 1048576).toFixed(2)}MiB (한 커밋 상한 25MiB)`);
if (problems.length) {
  console.error('\n✖ 이미지 대량 커밋 차단');
  problems.forEach(p => console.error('  · ' + p));
  console.error('  필요한 묶음이면 사용자의 명시적 승인 후 커밋을 나누거나 상한 정책을 조정하세요.\n');
  process.exit(1);
}
if (names.length) console.log(`✓ staged 이미지 ${names.length}개 · ${(total / 1048576).toFixed(2)}MiB`);
