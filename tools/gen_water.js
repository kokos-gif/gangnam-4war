/* ===================================================================
 * gen_water.js — 한강·지천 수면 폴리곤 생성기 (js/water.js 를 만든다)
 *
 * 왜 있나 — 옛 물 판정은 **다리 좌표로 그은 중심선 1개 + 반경 350m** 근사였다.
 * 강이 넓거나 굽는 곳에 구멍이 뚫려 몹·아이템이 물 위에 섰다(2026-08-08 실측:
 * 한강 11지점 중 5곳이 '물 아님' — 옥수 앞·청담대교·올림픽대교·반포대교·광진교).
 * 근사를 손보는 대신 **진짜 수면 폴리곤**을 받아 점-다각형 판정으로 바꾼다.
 *
 * 쓰는 법:  node tools/gen_water.js
 * 결과   :  js/water.js  (WATER_NAMES + WATER_POLYS — 게임은 읽기만 한다)
 *
 * ⚠ 출력은 **재생성 가능한 파생물**이다. 손으로 고치지 말고 이 스크립트를 고칠 것.
 * ⚠ 단순화 허용오차 15m — 물 판정은 25m 여유(해안선 버퍼)를 두고 쓰므로 이 정도면 충분하고,
 *   더 촘촘하게 두면 파일만 커진다(헌법 10조: 게임 리포엔 게임이 읽는 배포본만).
 * =================================================================== */
const fs = require('fs');
const path = require('path');

const BBOX = [126.93, 37.49, 127.14, 37.57];   // 강남 3구 + 한강 북안 동맹성이 다 들어가는 범위
/* 최소 면적 — **진짜 기준은 '건널 수 있느냐'(폭)이고, 면적은 그 대용치다.**
 * 0.1km² 미만은 이 동네에선 반포천(0.04)·성내천(0.08) 같은 도심 소하천이라 다리가 널려 있다.
 * 그걸 못 건너는 물로 치면 영웅 순찰선이 막힌다 — 실측(2026-08-08): 반포천 하나 때문에
 * 서초동→반포동 구간에서 헌법 4조 위반이 2건 났다. 한강·탄천·중랑천·석촌호수는 남는다.
 * ⚠ 폭으로 직접 거르려면 지도 범위 밖 상류(탄천은 성남까지 25km)를 먼저 잘라야 해서
 *   지금은 면적 대용치를 쓴다. 소하천이 문제를 일으키면 그때 폭 계산을 넣을 것. */
const MIN_AREA = 100000;
const TOL_M = 15;         // 단순화 허용오차(m)
const MAX_RINGS = 12;     // 큰 것부터 이만큼만

const QUERY = `[out:json][timeout:60];
(
  way["natural"="water"](${BBOX[1]},${BBOX[0]},${BBOX[3]},${BBOX[2]});
  relation["natural"="water"](${BBOX[1]},${BBOX[0]},${BBOX[3]},${BBOX[2]});
);
out geom;`;

const inBox = p => p[0] >= BBOX[0] && p[0] <= BBOX[2] && p[1] >= BBOX[1] && p[1] <= BBOX[3];
const mLat = 111320, mLng = Math.cos(37.53 * Math.PI / 180) * 111320;

/* 관계(멀티폴리곤)의 outer 멤버들을 끝점끼리 이어 붙여 닫힌 링으로 만든다.
 * OSM 은 큰 강을 way 여러 개로 쪼개 놓으므로 이 작업이 없으면 링이 안 닫힌다. */
function ringsOf(el) {
  if (el.type === 'way' && el.geometry) return [el.geometry.map(g => [g.lon, g.lat])];
  if (el.type !== 'relation' || !el.members) return [];
  const key = p => p[0].toFixed(7) + ',' + p[1].toFixed(7);
  const pool = el.members.filter(m => m.role !== 'inner' && m.geometry)
    .map(m => m.geometry.map(g => [g.lon, g.lat]));
  const out = [];
  while (pool.length) {
    let cur = pool.shift();
    for (let moved = true; moved;) {
      moved = false;
      for (let i = 0; i < pool.length; i++) {
        const s = pool[i];
        const [head, tail] = [key(cur[0]), key(cur[cur.length - 1])];
        if (tail === key(s[0]))                 { cur = cur.concat(s.slice(1)); }
        else if (tail === key(s[s.length - 1])) { cur = cur.concat(s.slice().reverse().slice(1)); }
        else if (head === key(s[s.length - 1])) { cur = s.slice(0, -1).concat(cur); }
        else if (head === key(s[0]))            { cur = s.slice().reverse().slice(0, -1).concat(cur); }
        else continue;
        pool.splice(i, 1); moved = true; break;
      }
    }
    if (cur.length >= 4) out.push(cur);
  }
  return out;
}

function areaOf(r) {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n];
    a += (p[0] * mLng) * (q[1] * mLat) - (q[0] * mLng) * (p[1] * mLat);
  }
  return Math.abs(a / 2);
}

function simplify(ring, tolM) {           // Douglas-Peucker (m 단위)
  const P = ring.map(p => [p[0] * mLng, p[1] * mLat]);
  const keep = new Array(P.length).fill(false);
  keep[0] = keep[P.length - 1] = true;
  const stack = [[0, P.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const ax = P[s][0], ay = P[s][1];
    const dx = P[e][0] - ax, dy = P[e][1] - ay, len2 = dx * dx + dy * dy || 1;
    let maxD = -1, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const px = P[i][0] - ax, py = P[i][1] - ay;
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
      const d = Math.hypot(px - dx * t, py - dy * t);
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tolM && idx > 0) { keep[idx] = true; stack.push([s, idx], [idx, e]); }
  }
  return ring.filter((_, i) => keep[i]);
}

(async () => {
  console.log('Overpass 조회 중…');
  // ⚠ Content-Type 을 빼면 Overpass 가 406 으로 거절한다(2026-08-08 실측). 폼 인코딩이어야 한다.
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'gangnam-war/gen_water' },
    body: 'data=' + encodeURIComponent(QUERY),
  });
  if (!res.ok) { console.error('Overpass 실패:', res.status); process.exit(1); }
  const j = await res.json();

  const found = [];
  for (const el of j.elements) {
    const nm = (el.tags && el.tags.name) || '';
    for (const r of ringsOf(el)) {
      if (!r.some(inBox)) continue;
      const a = areaOf(r);
      if (a < MIN_AREA) continue;
      found.push({ nm, a, raw: r.length, ring: simplify(r, TOL_M) });
    }
  }
  found.sort((x, y) => y.a - x.a);
  const picked = found.slice(0, MAX_RINGS);
  if (!picked.length) { console.error('수면을 하나도 못 찾았다 — 쿼리/범위를 확인할 것'); process.exit(1); }

  for (const p of picked) console.log(`  ${p.nm || '(이름없음)'} — ${(p.a / 1e6).toFixed(2)}km² · ${p.raw} → ${p.ring.length}점`);

  const body = picked.map(p =>
    `  /* ${p.nm || '수면'} · ${(p.a / 1e6).toFixed(2)}km² */\n  [${p.ring.map(c => `[${c[0].toFixed(5)},${c[1].toFixed(5)}]`).join(',')}]`
  ).join(',\n');
  const names = picked.map(p => JSON.stringify(p.nm || '')).join(', ');

  const out = `/* ===================================================================
 * water.js — 물 위 판정용 수면 폴리곤 (자동 생성 · 손으로 고치지 말 것)
 *
 * 생성:  node tools/gen_water.js      (원본: OSM natural=water · Overpass)
 * 쓰는 곳: js/territory.js 의 물 판정 — 몹·아이템 스폰과 부대 이동이 물을 피하는 근거.
 *
 * ⚠ 옛 방식(다리 좌표 중심선 + 반경 350m)은 강이 넓거나 굽는 곳에 구멍이 있었다 —
 *   실측 한강 11지점 중 5곳이 '물 아님'으로 새어 몹이 강 위를 걸어다녔다(2026-08-08).
 *   그래서 근사를 버리고 진짜 수면 폴리곤으로 바꿨다. 지천(탄천·중랑천)도 이제 덮인다.
 * ⚠ 링은 큰 것부터다. bbox 선판정을 territory.js 가 하므로 순서를 섞어도 결과는 같다.
 * =================================================================== */
const WATER_NAMES = [${names}];
const WATER_POLYS = [
${body}
];
`;
  const dest = path.join(__dirname, '..', 'js', 'water.js');
  fs.writeFileSync(dest, out, 'utf8');
  console.log(`\n→ ${dest} · ${picked.reduce((s, p) => s + p.ring.length, 0)}점 · ${(fs.statSync(dest).size / 1024).toFixed(1)}KB`);
})();
