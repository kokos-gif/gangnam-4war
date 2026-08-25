#!/usr/bin/env node
'use strict';
/* ===================================================================
 * fetch_map_tiles.js — 대체지도(오프라인 밑그림) 벡터 타일 내려받기
 *
 * 왜 필요한가: 온라인 밑그림(tiles.openfreemap.org)이 트래픽 밴을 맞으면
 *   스타일 JSON 은 200 으로 내려오고 타일만 429/403 이 되어 **흰 화면**이 된다.
 *   그때 갈아 끼울 밑그림을 저장소 안에 미리 넣어 두는 것이 이 스크립트다.
 *
 * 왜 z12 까지만 받나: OpenFreeMap 원본 타일의 maxzoom 이 14 이고, 그 위 줌은
 *   MapLibre 가 아래 줌 데이터를 늘려서 그린다. 즉 z12 까지만 받아도 z18 까지
 *   그려진다. z13 을 넣으면 건물 윤곽이 생기지만 용량이 2.2MB → 4.2MB 로 는다.
 *   (실측 2026-08-25 · 아래 MAXZOOM 한 줄만 고치면 바뀐다)
 *
 * 좌표: 원본과 같은 Web Mercator 타일 격자라 온라인/오프라인 전환 시
 *   한강도 도로도 픽셀 하나 안 움직인다. 동 폴리곤·마커는 애초에 별개 레이어다.
 *
 * 실행:  node tools/fetch_map_tiles.js
 *        node tools/fetch_map_tiles.js --maxzoom 13   (건물까지)
 * 결과:  map_tiles/{z}/{x}/{y}.pbf  (gzip 아님 — 정적 서빙 그대로 읽힌다)
 * 라이선스: ODbL. 화면 어딘가에 "© OpenStreetMap contributors" 가 남아야 한다
 *   (스타일의 source.attribution 으로 이미 붙는다).
 * =================================================================== */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'map_tiles');

/* 플레이 영역 — gangnam_dong.js 의 좌표 2,111 개에서 뽑은 bbox 에 여유 한 뼘.
 * 넓히면 용량이 제곱으로 는다. 지방성까지 쓰게 되면 여기부터 고칠 것. */
const BBOX = { w: 126.940, s: 37.422, e: 127.168, n: 37.572 };
const MINZOOM = 9;   // 게임 최소 줌이 12.9 라 9 면 충분히 여유롭다
const DEFAULT_MAXZOOM = 12;

const TILEJSON = 'https://tiles.openfreemap.org/planet';
const CONCURRENCY = 8;

function argNum(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i > 0 && process.argv[i + 1] ? Number(process.argv[i + 1]) : fallback;
}

function xTile(lon, z) { return Math.floor((lon + 180) / 360 * 2 ** z); }
function yTile(lat, z) {
  const r = lat * Math.PI / 180;
  return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z);
}

function tileList(maxzoom) {
  const list = [];
  for (let z = MINZOOM; z <= maxzoom; z++) {
    const x0 = xTile(BBOX.w, z), x1 = xTile(BBOX.e, z);
    const y0 = yTile(BBOX.n, z), y1 = yTile(BBOX.s, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) list.push({ z, x, y });
  }
  return list;
}

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.json();
}

async function fetchTile(template, t, tries = 3) {
  const url = template.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y);
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url);
      /* 204/404 는 "그 칸에 데이터가 없다"는 정상 응답이다 — 바다 한가운데 같은 곳.
       * 빈 파일로 남기면 MapLibre 가 파싱 오류를 내므로 아예 만들지 않는다. */
      if (res.status === 204 || res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) return null;
      if (buf[0] === 0x1f && buf[1] === 0x8b) {
        /* 원본이 gzip 으로 바뀌면 정적 서빙에서 못 읽는다. 받는 쪽에서 풀어 둔다. */
        return require('zlib').gunzipSync(buf);
      }
      return buf;
    } catch (e) {
      if (i === tries) throw new Error(`${t.z}/${t.x}/${t.y} 실패: ${e.message}`);
      await new Promise(r => setTimeout(r, 400 * i));
    }
  }
}

/* ── 안 쓰는 레이어 잘라내기 ──────────────────────────────────────────
 * 받은 타일의 36%(place 14% · transportation_name 10% · poi 5% · mountain_peak 3% …)는
 * 라벨용 레이어다. 대체지도 스타일에는 심볼 레이어가 하나도 없어서(동 이름은 게임이
 * DOM 마커로 직접 그린다) 절대 안 그려지는데 용량만 먹는다.
 * MVT 는 최상위가 `field 3(layer) · wiretype 2 · 길이 · 바이트` 의 나열이라,
 * 기하를 디코드할 필요 없이 **원하는 레이어의 원본 바이트만 그대로 이어 붙이면** 된다.
 * 2.12MiB → 1.36MiB (실측 2026-08-25). */
const KEEP_LAYERS = new Set([
  'transportation', 'landcover', 'landuse', 'park', 'water', 'waterway',
]);

function readVarint(buf, p) {
  let r = 0, s = 0, b;
  do { b = buf[p++]; r |= (b & 0x7f) << s; s += 7; } while (b & 0x80);
  return [r >>> 0, p];
}

function writeVarint(n) {
  const out = [];
  while (n > 0x7f) { out.push((n & 0x7f) | 0x80); n >>>= 7; }
  out.push(n);
  return Buffer.from(out);
}

/* 레이어 메시지의 첫 필드(field 1 = name)만 읽는다. */
function layerName(buf) {
  let p = 0;
  while (p < buf.length) {
    let key; [key, p] = readVarint(buf, p);
    const field = key >> 3, wire = key & 7;
    let len;
    if (field === 1 && wire === 2) { [len, p] = readVarint(buf, p); return buf.toString('utf8', p, p + len); }
    if (wire === 0) { [, p] = readVarint(buf, p); }
    else if (wire === 2) { [len, p] = readVarint(buf, p); p += len; }
    else if (wire === 5) p += 4;
    else if (wire === 1) p += 8;
    else return '';
  }
  return '';
}

function stripTile(buf) {
  const parts = [];
  let p = 0;
  while (p < buf.length) {
    let key; [key, p] = readVarint(buf, p);
    const field = key >> 3, wire = key & 7;
    if (field === 3 && wire === 2) {
      let len; [len, p] = readVarint(buf, p);
      const body = buf.subarray(p, p + len); p += len;
      if (KEEP_LAYERS.has(layerName(body))) parts.push(Buffer.from([0x1a]), writeVarint(len), body);
    } else if (wire === 0) { [, p] = readVarint(buf, p); }
    else if (wire === 2) { let len; [len, p] = readVarint(buf, p); p += len; }
    else if (wire === 5) p += 4;
    else if (wire === 1) p += 8;
    else break;
  }
  return Buffer.concat(parts);
}

async function main() {
  const maxzoom = argNum('--maxzoom', DEFAULT_MAXZOOM);
  if (!Number.isInteger(maxzoom) || maxzoom < MINZOOM) {
    throw new Error(`--maxzoom 은 ${MINZOOM} 이상 정수여야 한다 (받은 값: ${maxzoom})`);
  }
  console.log(`대체지도 타일 받기 — z${MINZOOM}~z${maxzoom} · bbox ${BBOX.w},${BBOX.s},${BBOX.e},${BBOX.n}`);

  const tj = await getJson(TILEJSON);
  const template = tj.tiles[0];
  console.log(`원본 template: ${template}`);
  if (maxzoom > tj.maxzoom) throw new Error(`원본 maxzoom 은 ${tj.maxzoom} 이다 — 그보다 위는 없다`);

  const list = tileList(maxzoom);
  console.log(`받을 타일 ${list.length}장`);

  /* 임시 폴더에 받고 마지막에 통째로 바꾼다 — 재시도 3번을 넘는 네트워크 실패로
   * 중간에 죽어도 기존 map_tiles/ 가 반쪽짜리로 남지 않는다. */
  const TMP = OUT + '.tmp';
  fs.rmSync(TMP, { recursive: true, force: true });
  let done = 0, bytes = 0, raw = 0, empty = 0;
  let cursor = 0;
  async function worker() {
    while (cursor < list.length) {
      const t = list[cursor++];
      const buf = await fetchTile(template, t);
      const slim = buf ? stripTile(buf) : null;
      if (buf) raw += buf.length;
      if (!slim || slim.length === 0) { empty++; }
      else {
        const dir = path.join(TMP, String(t.z), String(t.x));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${t.y}.pbf`), slim);
        bytes += slim.length;
      }
      if (++done % 20 === 0) process.stdout.write(`  ${done}/${list.length}\r`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.renameSync(TMP, OUT);

  const mib = (bytes / 1048576).toFixed(2);
  console.log(`\n완료 — ${list.length - empty}장 · ${mib}MiB (빈 칸 ${empty}장 생략)`);
  console.log(`저장 위치: map_tiles/`);
  console.log('⚠ tools/build_dist.js 의 TRACKED_DIRS 에 map_tiles 를 넣어야 배포본에 들어간다.');
}

main().catch(e => { console.error('실패:', e.message); process.exit(1); });
