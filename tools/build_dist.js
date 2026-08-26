#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const TRACKED_DIRS = Object.freeze(['js', 'img', 'audio', 'fonts', 'vendor', 'map_tiles']);
const ROOT_FILES = Object.freeze([
  'index.html',
  'style.css',
  'item_defs.js',
  'tune_defaults.js',
  'tune_override.js',
  'gangnam_dong.js',
  'map-style.json',
  'index_v2.html',
]);
const HEADER_FILE = '_headers';
const EXPECTED_TRACKED_DIR_FILES = 591;   // 2026-08-26 — 조작 안내 스크립트 1종과 실제 사용 UI 그림 2장을 배포본에 포함
const EXPECTED_TRACKED_DIR_MIB = 155.3;   // 2026-08-26 — 병사 스킬·기병 시트 78장 교체(30.7→49.0MiB)를 반영
const TRACKED_DIR_MIB_TOLERANCE = 1;
const MAX_STATIC_FILE_BYTES = 25 * 1024 * 1024;

/* 2026-08-25 — 아직 게임에서 참조하지 않는 사용자 작업 이미지는 목록에 보이되 배포하지 않는다. */
const EXPECTED_UNTRACKED = new Set([
  'img/ui/button/임시파일.webp',
]);

const FORBIDDEN_EXACT = new Set([
  'admin.html', 'test.html', 'index_test.html', 'test_sandbox.js', 'server.js',
  'package.json', 'package-lock.json', '테스트서버.bat',
]);
const FORBIDDEN_DIRS = ['test/', 'tools/', 'tocodex/', 'docs/', 'node_modules/'];

function gitFiles(args) {
  const out = execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 16 * 1024 * 1024,
  });
  return out.split('\0').filter(Boolean).map(toSlash);
}

function toSlash(file) {
  return file.replace(/\\/g, '/');
}

function abs(rel) {
  return path.join(ROOT, ...rel.split('/'));
}

function copyFile(rel) {
  const source = abs(rel);
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) {
    throw new Error(`허용목록 파일이 작업트리에 없다: ${rel}`);
  }
  const target = path.join(DIST, ...rel.split('/'));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

function walkFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else if (entry.isFile()) out.push(toSlash(path.relative(base, full)));
  }
  return out.sort();
}

function sumBytes(files, root = ROOT) {
  return files.reduce((sum, rel) => sum + fs.statSync(path.join(root, ...rel.split('/'))).size, 0);
}

function localIndexRefs(html) {
  const refs = new Set();
  for (const match of html.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) {
    const raw = match[1];
    if (/^(?:[a-z]+:|\/\/|#)/i.test(raw)) continue;
    const rel = raw.split(/[?#]/, 1)[0].replace(/^\/+/, '');
    if (rel) refs.add(decodeURIComponent(rel));
  }
  return [...refs].sort();
}

function isForbidden(rel) {
  return FORBIDDEN_EXACT.has(rel)
    || FORBIDDEN_DIRS.some(dir => rel.startsWith(dir))
    || /(?:^|\/)\.[^/]+$/.test(rel)
    || /\.md$/i.test(rel)
    || /\.bat$/i.test(rel);
}

function printList(title, files) {
  console.log(`${title}: ${files.length}개`);
  for (const file of files) console.log(`  - ${file}`);
}

function buildDist() {
  const tracked = gitFiles(['ls-files', '-z', '--', ...TRACKED_DIRS]);
  const ignored = gitFiles(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--', ...TRACKED_DIRS]);
  const untracked = gitFiles(['ls-files', '-z', '--others', '--exclude-standard', '--', ...TRACKED_DIRS]);
  const unexpectedUntracked = untracked.filter(file => !EXPECTED_UNTRACKED.has(file));
  const missingRoots = [...ROOT_FILES, HEADER_FILE].filter(file => !fs.existsSync(abs(file)));
  const trackedBytes = sumBytes(tracked);
  const trackedMiB = trackedBytes / 1048576;

  const preflight = [];
  if (tracked.length !== EXPECTED_TRACKED_DIR_FILES) {
    preflight.push(`추적 게임 파일 ${tracked.length}개 (관문 ${EXPECTED_TRACKED_DIR_FILES}개)`);
  }
  if (Math.abs(trackedMiB - EXPECTED_TRACKED_DIR_MIB) > TRACKED_DIR_MIB_TOLERANCE) {
    preflight.push(`추적 게임 파일 ${trackedMiB.toFixed(1)}MiB (관문 ${EXPECTED_TRACKED_DIR_MIB}±${TRACKED_DIR_MIB_TOLERANCE}MiB)`);
  }
  if (missingRoots.length) preflight.push(`루트 허용목록 누락: ${missingRoots.join(' · ')}`);
  if (unexpectedUntracked.length) preflight.push(`확인되지 않은 미추적 파일: ${unexpectedUntracked.join(' · ')}`);
  if (preflight.length) {
    throw new Error(`배포본 사전 관문 실패\n  · ${preflight.join('\n  · ')}`);
  }

  const resolvedDist = path.resolve(DIST);
  if (path.dirname(resolvedDist) !== ROOT || path.basename(resolvedDist) !== 'dist') {
    throw new Error(`안전하지 않은 배포 경로: ${resolvedDist}`);
  }
  fs.rmSync(resolvedDist, { recursive: true, force: true });
  fs.mkdirSync(resolvedDist, { recursive: true });

  for (const rel of [...tracked, ...ROOT_FILES, HEADER_FILE]) copyFile(rel);

  const distFiles = walkFiles(DIST);
  const expectedDistFiles = tracked.length + ROOT_FILES.length + 1;
  const totalBytes = sumBytes(distFiles, DIST);
  const oversized = distFiles.filter(rel => fs.statSync(path.join(DIST, ...rel.split('/'))).size > MAX_STATIC_FILE_BYTES);
  const leakedDevFiles = distFiles.filter(isForbidden);
  const missingRefs = localIndexRefs(fs.readFileSync(path.join(DIST, 'index.html'), 'utf8'))
    .filter(rel => !fs.existsSync(path.join(DIST, ...rel.split('/'))));
  const postflight = [];
  if (distFiles.length !== expectedDistFiles) postflight.push(`최종 파일 ${distFiles.length}개 (계산값 ${expectedDistFiles}개)`);
  if (oversized.length) postflight.push(`25MiB 초과: ${oversized.join(' · ')}`);
  if (leakedDevFiles.length) postflight.push(`개발 파일 유출: ${leakedDevFiles.join(' · ')}`);
  if (missingRefs.length) postflight.push(`index.html 참조 누락: ${missingRefs.join(' · ')}`);
  if (postflight.length) {
    throw new Error(`배포본 사후 관문 실패\n  · ${postflight.join('\n  · ')}`);
  }

  console.log('\n정적 배포본 생성 완료');
  console.log(`  추적 게임 파일: ${tracked.length}개 · ${trackedMiB.toFixed(1)}MiB`);
  console.log(`  최종 배포본: ${distFiles.length}개 · ${(totalBytes / 1048576).toFixed(1)}MiB`);
  console.log(`  25MiB 초과 파일: ${oversized.length}개`);
  console.log(`  개발 파일 유출: ${leakedDevFiles.length}개`);
  console.log(`  index.html 로컬 참조 누락: ${missingRefs.length}개`);
  printList('  허용 폴더 안 Git 무시 파일', ignored);
  printList('  허용 폴더 안 미추적 제외 파일', untracked);
  return { tracked, distFiles, ignored, untracked, totalBytes };
}

if (require.main === module) {
  try {
    buildDist();
  } catch (error) {
    console.error(`\n정적 배포본 생성 중단\n${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { TRACKED_DIRS, ROOT_FILES, HEADER_FILE, buildDist };
