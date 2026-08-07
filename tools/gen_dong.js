/* ===================================================================
 * gangnam_dong.js 재생성 스크립트 (1회성 도구 — 게임 런타임과 무관)
 *
 * 재생성법:  node tools/gen_dong.js   (리포 루트에서 실행, Node 18+)
 *  - 원본: southkorea/seoul-maps juso/2015 서울 법정동 경계 (GitHub에서 자동 다운로드,
 *    tools/seoul_dong.json 캐시가 있으면 재사용)
 *  - 산출: 리포 루트 gangnam_dong.js (SEOUL_GU 37개 동 + DONG_CENTER + 빈 SUPPORT_* + GANGNAM_LANE)
 *  - 겸사: 주요 POI(백화점·병원·역 등)의 소속 동 폴리곤 검증 결과를 콘솔에 출력
 * =================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

const SRC_URL = 'https://raw.githubusercontent.com/southkorea/seoul-maps/master/juso/2015/json/seoul_neighborhoods_geo_simple.json';
const CACHE = path.join(__dirname, 'seoul_dong.json');
const OUT = path.join(__dirname, '..', 'gangnam_dong.js');
const PRE = { '11650': '서초구', '11680': '강남구', '11710': '송파구' };
// 동맹성 영토(강남 3구 밖) — 화이트리스트한 동만 편입한다.
//  · 11170/11200/11215 = 한강 북안(이촌~광장, 강 건너 마주보는 진영의 동맹 · 사이 빈 땅 없이 연결)
//  · 11590 = 동작구, 반포 서편 육로 동맹 (사당=이수 일대 · 흑석)
const ALLY_GU = { '11170': '용산구', '11200': '성동구', '11215': '광진구', '11590': '동작구' };
/* ⚠ 여기 목록은 '지도에 들어올 동'만 정한다 — 어느 진영의 동맹이냐는 data.js KINGDOMS.gus가 정한다.
 *   (예: 한남동은 용산구지만 압구정 동맹이다) */
const ALLY_EXTRA = {
  '11170': ['이촌동', '서빙고동', '동빙고동', '한남동'],  // 용산구 — 반포 동맹(한남동만 압구정)
  // 성동구: 옥수~서울숲(성수1가) 사이. 금호는 3·4가만 '금호동'으로 통합(아래 ALLY_MERGE), 1·2가는 제외.
  '11200': ['옥수동', '행당동', '응봉동', '성수동1가', '성수동2가'],   // 압구정 동맹(북안)
  '11215': ['자양동', '구의동', '광장동'],         // 광진구 — 잠실 동맹(북안)
  '11590': ['사당동', '흑석동'],                   // 동작구 — 반포 동맹(서편) — 사당동은 게임 표기 '이수'
};
// 통합 동맹동 — 여러 법정동 폴리곤을 한 동(MultiPolygon)으로 묶는다(한 성·한 승점).
//  금호동: 3·4가만 '금호동'으로 통합(1·2가 제외 — 2026-07-30 사용자 지시).
const ALLY_MERGE = { '금호동': { pre: '11200', parts: ['금호동3가', '금호동4가'] } };

async function loadSource() {
  if (fs.existsSync(CACHE)) return JSON.parse(fs.readFileSync(CACHE, 'utf8'));
  console.log('원본 다운로드:', SRC_URL);
  const r = await fetch(SRC_URL);
  if (!r.ok) throw new Error('다운로드 실패 HTTP ' + r.status);
  const j = await r.json();
  fs.writeFileSync(CACHE, JSON.stringify(j));
  return j;
}

function centroidOf(geom) { // 면적가중 중심 (최대 링 기준)
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  let best = null, bestA = -1;
  for (const poly of polys) {
    const ring = poly[0];
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const cr = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      a += cr; cx += (ring[j][0] + ring[i][0]) * cr; cy += (ring[j][1] + ring[i][1]) * cr;
    }
    a /= 2;
    if (Math.abs(a) > bestA) { bestA = Math.abs(a); best = [cx / (6 * a), cy / (6 * a)]; }
  }
  return [+best[0].toFixed(5), +best[1].toFixed(5)];
}
function inRing(pt, ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}

/* 서울판 남쪽 뱃길 원본 폴리라인 (map 3go data.js에서 발췌) — 서래나루~잠실선착장 슬라이스용 */
const LANE0 = [
  [126.8252, 37.58386], [126.85231, 37.57201], [126.8775, 37.56082], [126.88305, 37.5538],
  [126.89123, 37.54728], [126.90765, 37.54213], [126.90825, 37.53891], [126.9116, 37.53689],
  [126.92196, 37.53629], [126.9233, 37.53483], [126.93311, 37.5338], [126.93431, 37.52887],
  [126.9464, 37.52407], [126.94896, 37.51926], [126.95234, 37.51736], [126.95407, 37.51559],
  [126.95911, 37.51365], [126.96677, 37.5117], [126.97291, 37.51028], [126.97777, 37.50958],
  [126.98266, 37.50957], [126.98793, 37.51019], [126.99113, 37.51218], [127.00034, 37.51519],
  [127.00677, 37.52011], [127.01424, 37.52628], [127.02195, 37.53179], [127.02369, 37.53565],
  [127.0242, 37.53565], [127.02498, 37.53597], [127.0265, 37.53627], [127.03088, 37.53484],
  [127.05375, 37.52947], [127.0651, 37.52517], [127.06732, 37.52221], [127.07996, 37.52178],
  [127.08938, 37.52185], [127.09172, 37.52331], [127.09693, 37.52523], [127.09964, 37.53078],
];

(async () => {
  const g = await loadSource();
  const feats = [];
  const allyFeats = []; // 동맹성(강남 밖) — 강남 37동 뒤에 추가(기존 순서 보존)
  for (const f of g.features) {
    const cd = f.properties.EMD_CD, pre = cd.slice(0, 5), nm = f.properties.EMD_KOR_NM;
    if (PRE[pre]) {
      feats.push({ type: 'Feature', properties: { code: cd, name: nm, gu: PRE[pre] }, geometry: f.geometry });
    } else if (ALLY_EXTRA[pre] && ALLY_EXTRA[pre].includes(nm)) {
      allyFeats.push({ type: 'Feature', properties: { code: cd, name: nm, gu: ALLY_GU[pre], ally: true }, geometry: f.geometry });
    } else {
      // 통합 대상(예: 금호동3가·4가)이면 조각 폴리곤을 모은다 → 루프 후 MultiPolygon 한 동으로 합친다
      for (const key in ALLY_MERGE) {
        const m = ALLY_MERGE[key];
        if (m.pre === pre && m.parts.includes(nm)) {
          m._polys = (m._polys || []).concat(f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
          m._code = m._code || cd;
        }
      }
    }
  }
  for (const key in ALLY_MERGE) {  // 통합 동 = 조각들을 묶은 MultiPolygon (한 성·한 승점·한 라벨)
    const m = ALLY_MERGE[key];
    if (!m._polys) throw new Error('통합 대상 폴리곤을 찾지 못함: ' + key + ' (' + m.parts.join(',') + ')');
    allyFeats.push({ type: 'Feature', properties: { code: m._code, name: key, gu: ALLY_GU[m.pre], ally: true },
                     geometry: { type: 'MultiPolygon', coordinates: m._polys } });
  }
  feats.push(...allyFeats);
  const centers = {};
  for (const f of feats) centers[f.properties.name] = centroidOf(f.geometry);
  const dongAt = (pos) => {
    for (const f of feats) {
      const ps = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const p of ps) if (inRing(pos, p[0])) return f.properties.name;
    }
    return null;
  };

  // POI 소속 동 검증 (data.js에 하드코딩된 실좌표들이 의도한 동 안에 있는지)
  // ⚠ 업체·기관 실명은 적지 않는다 — 이 파일도 서버가 그대로 서빙한다(2026-08-07 일괄 제거).
  //   검증에 필요한 것은 '어느 시설의 좌표가 어느 동에 들어가야 하는가'뿐이라 용도·동이면 족하다.
  const POI = {
    '병참(잠원동)': [127.00727, 37.50962], '병참(압구정동)': [127.0276, 37.5270],
    '병참(신천동)': [127.10253, 37.51254], '병참(대치동)': [127.05327, 37.49694],
    '치료소(반포동)': [127.00545, 37.50027], '치료소(일원동)': [127.08629, 37.48861],
    '치료소(풍납동)': [127.10961, 37.52648],
    '교대역(무역·서초동)': [127.0139, 37.4934], '압구정로데오역(무역·신사동)': [127.0403, 37.5273],
    '잠실새내역(무역·잠실동)': [127.08618, 37.51137], '강남역(무역·역삼동)': [127.0286, 37.4985],
    '반포한강공원(기마·잠원동)': [127.0113, 37.5103], '도산공원(기마·신사동)': [127.0353, 37.5241],
    '석촌호수공원(기마·석촌동)': [127.0980, 37.5065], '도곡근린공원(기마·도곡동)': [127.04636, 37.48946],
  };
  console.log('--- POI 소속 동 검증 ---');
  for (const [n, p] of Object.entries(POI)) console.log(`${n}: ${dongAt(p) || '(맵 밖/한강)'}`);
  console.log('총 동 수:', feats.length, '(강남 37 + 신설 동맹성 15 = 52 이어야 정상 — 금호 3·4가 통합·1·2가 제외 후)');

  // 항로 슬라이스 (서래나루~잠실선착장 ±1점 여유)
  const nearest = (p) => LANE0.reduce((bi, q, i) =>
    ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 < (LANE0[bi][0] - p[0]) ** 2 + (LANE0[bi][1] - p[1]) ** 2) ? i : bi, 0);
  const i1 = nearest([126.99491, 37.51173]), i2 = nearest([127.08195, 37.5187]);
  const slice = LANE0.slice(Math.max(0, Math.min(i1, i2) - 1), Math.max(i1, i2) + 2);

  let out = '// 강남 3구(서초·강남·송파) 법정동 경계 (southkorea/seoul-maps juso/2015) - file:// 실행 지원용 JS 래핑\n';
  out += '// 변수명은 엔진 호환을 위해 SEOUL_GU 유지 (실체는 37개 법정동) — 재생성: node tools/gen_dong.js\n';
  out += 'const SEOUL_GU = {"type":"FeatureCollection","features":[\n';
  out += feats.map(f => JSON.stringify(f)).join(',\n');
  out += '\n]};\n';
  out += '// 동 중심 좌표 (거점·지오코딩용, 면적가중 중심)\n';
  out += 'const DONG_CENTER = ' + JSON.stringify(centers, null, 0).replace(/,"/g, ',\n"') + ';\n';
  out += '// 시즌0: 경기·인천 지원군 시스템 비활성 (빈 데이터 — 엔진 호환용)\n';
  out += 'const SUPPORT_GEO = {"type":"FeatureCollection","features":[]};\n';
  out += 'const SUPPORT_CENTERS = {};\n';
  out += '// 한강 항로 (서래나루~잠실선착장 구간 — 서울판 남쪽 뱃길 슬라이스)\n';
  out += 'const GANGNAM_LANE = ' + JSON.stringify(slice) + ';\n';
  fs.writeFileSync(OUT, out);
  console.log('생성 완료:', OUT, (out.length / 1024).toFixed(0) + 'KB');
})();
