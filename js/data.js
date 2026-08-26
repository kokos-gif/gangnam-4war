/* ===================================================================
 * 서울 점령전 — data.js (1/10): 튜닝(TUNE)·진영/구청/거점 좌표 테이블·병종/계급 상수·전역 상태
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';


/* ==================== 튜닝 설정 (관리자 패널: /admin.html) ====================
 * 밸런스 수치의 단일 출처는 tune_defaults.js(TUNE_DEFAULTS, index.html에서 먼저 로드).
 * admin.html이 그 기본값을 localStorage('mapgo_tune') 오버라이드로 덮어쓰고,
 * 게임은 로드 시 1회 읽는다(값 변경 후 새로고침해야 반영).
 * ⚠ 클라이언트 값 — 콘솔로도 조작 가능. 정식 밸런스 잠금은 서버 권위(로드맵1) 이후. */
function loadTune() {
  let over = {};
  try { over = JSON.parse(localStorage.getItem('mapgo_tune') || '{}') || {}; } catch (e) {}
  /* ⬆ 예전 방식(이 판의 admin.html) — 브라우저마다·오리진마다 갈라져
   *   두 판을 같이 맞춤 수 없었고, 새 PC 에선 값이 통째 안 따라왔다.
   * ⬇ 새 방식 — 에셋 툴(char_make_tool)의 관리자가 tune_override.js 파일에 적는다.
   *   파일이라 git 에 남고, 양판을 한 번에 같은 값으로 맞출 수 있다
   *   (훈련장 값을 style.css 에 직접 적는 js/look.js 와 같은 이유다).
   * ⚠ 파일이 이긴다. 안 그랬면 예전 localStorage 값이 남은 브라우저에서만
   *   툴이 고친 값이 조용히 안 먹는다 — 원인을 찾을 수 없는 종류의 고장이다. */
  const fileOver = (typeof window !== 'undefined' && window.TUNE_OVERRIDE) || {};
  const t = Object.assign({}, TUNE_DEFAULTS);
  for (const src of [over, fileOver])
    for (const k in src) if (k in TUNE_DEFAULTS && typeof src[k] === 'number' && isFinite(src[k])) t[k] = src[k];
  return t;
}
const TUNE = loadTune();

/* ---------- 상수 (밸런스 수치는 위 TUNE에서 주입) ---------- */
const BASE_SPEED = TUNE.BASE_SPEED;  // 1분에 1km = 16.67 m/s (게임 기준 속도)
const ENGAGE_RANGE = TUNE.ENGAGE_RANGE;
const ARCHER_RANGE = TUNE.ARCHER_RANGE; // 궁병 리치 +1 → 교전 거리 2배
const SPEAR_RANGE = TUNE.SPEAR_RANGE;   // 창병 리치 — 근접의 1.5배(2026-08-25)
const DUEL_INTERVAL = TUNE.DUEL_INTERVAL; // 게임시간 기준 결투 간격(초)
const DUEL_DAMAGE = TUNE.DUEL_DAMAGE;   // 결투 1회 사상자
const FRONTLINE_RADIUS = TUNE.FRONTLINE_RADIUS; // 전선 급행 판정 반경(m) — TUNE 단일 출처
const FRONTLINE_LINGER = TUNE.FRONTLINE_LINGER; // 전선 등록 후 급행 판정 유지(게임초)
const HUNT_RANGE = TUNE.HUNT_RANGE;  // 적 AI가 플레이어를 추격하는 거리(m)

/* ---------- 강남 4국 진영 — 반포·압구정·잠실·대치 (시즌0 데모) ----------
 * 영토 단위 = 법정동 37개 (gangnam_dong.js SEOUL_GU — 변수명은 엔진 호환용).
 * jin(대치)은 4번째 진영 — 스프라이트 시트가 3열이라 파랑(wei) 열 재사용 + CSS hue-rotate.
 * ⚠ 아파트 실명(상표) 게임 내 표기 금지 — 지역명만 (프로젝트 헌법). */
const KINGDOMS = {
  wei: {
    label: '반포 (盤)', color: '#3b82f6', capital: '반포동',
    slogan: '한강은 원래 우리 앞마당',
    /* 2026-08-24 — 시작 화면 버튼에는 긴 구호 대신 13자 이하의 짧은 성격 문구를 싣는다. */
    tagline: '한강은 우리 앞마당',
    gus: ['반포동', '잠원동', '서초동', '방배동', '양재동', '우면동', '원지동', '염곡동', '내곡동', '신원동',
          '이촌동', '서빙고동', '동빙고동', // 한강 북안 동맹성(강 건너 마주보는 반포 동맹). 한남동은 압구정으로 이관(2026-07-30)
          '사당동', '흑석동'],             // 서편 육로 동맹성 (사당동 = 게임 표기 '이수')
  },
  wu: {
    label: '압구정 (狎)', color: '#ef4444', capital: '압구정동',
    slogan: '원조에게 도전하지 마라',
    tagline: '원조에게 도전하지 마라',
    gus: ['압구정동', '신사동', '논현동', '청담동', '삼성동', // 좁은 시작 영토 + 높은 승점 = 모두가 노리는 왕좌
          // 강 건너 북안 동맹성 — 한남~옥수~금호~행당~응봉~서울숲(성수) 띠. 금호는 3·4가만 '금호동'으로 통합(1·2가 제외)
          '한남동', '옥수동', '금호동', '행당동', '응봉동',
          '성수동1가', '성수동2가'],
  },
  shu: {
    label: '잠실 (蠶)', color: '#22c55e', capital: '잠실동',
    slogan: '하늘에 제일 가까운 동네',
    tagline: '하늘에 제일 가깝다',
    gus: ['잠실동', '신천동', '풍납동', '송파동', '석촌동', '삼전동', '방이동', '오금동', '가락동', '문정동', '장지동', '거여동', '마천동',
          '자양동', '구의동', '광장동'], // 뒤 3동 = 한강 북안 동맹성(강 건너 마주보는 잠실 동맹)
  },
  jin: {
    label: '대치 (峙)', color: '#a855f7', capital: '대치동',
    slogan: '대치에서 반포 학원버스 타고 가는도중에 경쟁자는 책장이 몇장이 넘어갈까?',
    tagline: '학원버스는 멈추지 않는다',
    gus: ['대치동', '역삼동', '도곡동', '개포동', '일원동', '수서동', '세곡동', '자곡동', '율현동'],
  },
  neutral: { label: '중립지대', color: '#94a3b8', capital: null, gus: [] }, // 시즌0: 중립 없음
};
/* 2026-08-22 — 공성 목표는 가장 가까운 성이 아니라 고정된 라이벌 본성을 우선한다. */
const RIVAL_KINGDOM = { wei: 'shu', shu: 'wei', wu: 'jin', jin: 'wu' };
/* 4국 수도 성 = 실제 주민센터(행정복지센터) 위치. 나머지 33동은 면적가중 중심 유지.
 * 좌표 OSM 실측(Overpass name~"주민센터") → 소속 법정동 폴리곤 내부 검증 완료 (2026-07-27).
 * 각 수도의 여러 행정동 주민센터 중 동 중심에 가장 가까운 것을 채택(성이 있던 자리에서 최소 이동). */
const CAPITAL_OFFICE = {
  '반포동':   [126.99829, 37.50448], // 반포2동 주민센터
  '압구정동': [127.03062, 37.53058], // 압구정동 주민센터
  '잠실동':   [127.08200, 37.51050], // 2026-08-12 사용자 지정: 잠실동 주택가 블록으로 이동
  '대치동':   [127.06421, 37.50231], // 대치2동 주민센터
};
const CAPITAL_POS = {
  '반포동': CAPITAL_OFFICE['반포동'].slice(), '압구정동': CAPITAL_OFFICE['압구정동'].slice(),
  '잠실동': CAPITAL_OFFICE['잠실동'].slice(), '대치동': CAPITAL_OFFICE['대치동'].slice(),
};

/* ---------- 동 거점 위치 (점령 거점) — 동 면적가중 중심 (gangnam_dong.js) ---------- */
const GU_OFFICE = Object.fromEntries(Object.entries(DONG_CENTER).map(([n, p]) => [n, p.slice()]));
Object.assign(GU_OFFICE, Object.fromEntries(Object.entries(CAPITAL_OFFICE).map(([n, p]) => [n, p.slice()]))); // 수도 성 4개만 주민센터로
/* ⚠ 한강 북안 동 몇 개는 **법정동 폴리곤이 강 수면을 포함**해서 면적가중 중심이 물 위에 떨어진다.
 * 그러면 성이 강 한복판에 서고, 그 동의 수비대·몹·아이템까지 그 자리를 기준으로 흩어져
 * 물 위를 걸어다니게 된다. 아래 셋은 그래서 뭍으로 옮긴 좌표다(전부 동 내부 + 물 아님 검증).
 * ⚠ 새 동을 열 때는 `npm test` 의 '거점 좌표가 한강 위다' 검사를 믿을 것 —
 *   옥수·이촌은 옛 물 판정(중심선 근사)에 구멍이 있어 **오래 안 걸리고 있었다**(2026-08-08 발견). */
GU_OFFICE['신천동'] = [127.1041, 37.5205]; // 면적가중 중심이 한강 물 위 → 잠실나루역으로 이동(동 내부 검증)
GU_OFFICE['옥수동'] = [127.02123, 37.54205]; // 〃 → 북쪽 150m 뭍으로 (2026-08-08)
GU_OFFICE['이촌동'] = [126.96656, 37.51880]; // 〃 → 북쪽 150m 뭍으로 (2026-08-08)

/* ---------- 성(城) 내구도 — 지역 신고가 연동 (강남 전용 · 밸런스용 정적값, 라이브 API 아님) ----------
 * ⚠ 헌법: 실명(상표)·실제 시세 단정 금지. 아래 '억' 수치는 밸런스 산정에만 쓰고 게임 UI엔
 *   게임 숫자(내구도)만 노출한다 — 실아파트명·실거래가는 절대 표시하지 않는다.
 * 기준: 전용 84㎡(국민평형) 최근 신고가(2026). 압구정은 84㎡ 세대가 없어 최소 평형 대표가.
 *   근사 출처(2026, 밸런스 갱신용): 반포 60억 · 압구정 63억 · 잠실 37억 · 대치 40억
 *   (진영별 대표단지 기준). 시세 변동 시 REGION_PRICE_EOK만 갱신하면 된다.
 *   ⚠ 단지명은 주석에도 적지 않는다 — 이 파일은 브라우저로 그대로 배포되므로
 *     주석도 소스 보기로 읽힌다(2026-08-07 일괄 제거).
 * 공식: 내구도 = round(CASTLE_HP_AT_ANCHOR × 신고가억 / CASTLE_HP_ANCHOR_EOK)
 *   → 30억 = 1000 내구도(백인대 기준 약 10명 상당), 나머지는 비율 스케일.
 * ※ 현재는 값만 정의(적용 대기). HP 소모형 공성 메커닉 연동은 별도 단계. */
const CASTLE_HP_ANCHOR_EOK = TUNE.CASTLE_HP_ANCHOR_EOK; // 기준 신고가(억)
const CASTLE_HP_AT_ANCHOR = TUNE.CASTLE_HP_AT_ANCHOR;   // 기준가에서의 내구도
const REGION_PRICE_EOK = { wei: 60, wu: 63, shu: 37, jin: 40 }; // 진영 키: 반포·압구정·잠실·대치
// 동 → 원소속 진영(지리 기준, 소유권 변동과 무관 — 성 내구도는 지역가로 고정)
const DONG_REGION = {};
for (const [k, K] of Object.entries(KINGDOMS)) for (const g of K.gus) DONG_REGION[g] = k;
function castleHP(gu) {
  const eok = REGION_PRICE_EOK[DONG_REGION[gu]];
  const base = eok ? Math.round(CASTLE_HP_AT_ANCHOR * eok / CASTLE_HP_ANCHOR_EOK) : CASTLE_HP_AT_ANCHOR;
  return isAlly(gu) ? Math.round(base * ALLY_MUL) : base; // 동맹성은 내구도 절반
}
/* ---------- 동별 승점 (★) — 아래 raw 값은 4국 모두 16★ (승패는 동 수가 아니라 점수로) ----------
 * 압구정은 5개 동뿐이라 동당 승점을 높게 — "작지만 비싸다" (밸런스 겸 밈)
 * ⚠ 동맹성 도입 후 '실효' 총점은 16★가 아니다. dongPoints()가 동맹성을 절반으로 치므로
 *   **반포 17 · 대치 17 · 압구정 16.5 · 잠실 16.5 (편차 0.5)** — 2026-08-07 실측.
 *   ⚠ 이 줄에 옛 값(압구정 19.5·잠실 15.5·대치 15)이 오래 남아 있었다. 금호 통합(2026-07-30,
 *     55→52동) 때 아래 진영별 주석은 고쳤는데 이 총평만 안 고쳐, 같은 파일 두 주석이 서로 다른
 *     판을 설명했다. 승점을 만지면 **여기와 아래 진영별 주석을 함께** 고칠 것.
 *     조정은 새 동들의 base(1)를 손대지 말고 본토 승점으로 한다(동맹성 전부 base 1 = 실효 0.5★ 유지).
 *   점수판·수비대 판정은 전부 dongPoints() 기준이니, 이 표의 raw 합을 밸런스 근거로 쓰지 말 것. */
const GU_POINTS = {
  // 반포 (10동 = 16★)
  '반포동': 3, '서초동': 2, '잠원동': 2, '방배동': 2, '양재동': 2,
  '우면동': 1, '원지동': 1, '염곡동': 1, '내곡동': 1, '신원동': 1,
  /* 압구정 (5동 본토 13 — 동맹 3.5 합산 실효 16.5★로 밸런스. 舊 압구정6·청담4)
   * 2026-08-08 사용자 지시: 삼성 3→2 · 논현 1→2. **본토 합 13 그대로**라 세력균형은 안 흔들린다
   * (진영 편차 0.5 계약 유지). ⚠ 성급이 바뀌면 수비대 부대 수도 같이 바뀐다 —
   *   삼성은 ★3(GARRISON_SQ_S3) → ★2(S2)로 한 부대 줄고, 논현은 ★1(S1) → ★2(S2)로 는다. */
  '압구정동': 4, '청담동': 3, '삼성동': 2, '신사동': 2, '논현동': 2,
  /* 잠실 (본토 13 — 동맹 3.5 합산 실효 16.5★. 舊 잠실동3)
   * 2026-08-08 사용자 지적 "잠실성이 전부 별 1개인데 밸런스가 맞나": 맞지 않았다. 실효 승점은
   * 16.5로 같은데 **수비 병력이 763명 대 1,656~1,773명**이었다. 원인은 잠실이 동을 가장 많이
   * 가져(16동) 승점 13이 얇게 퍼진 탓 — 9동 중 7동이 ★1이라 성마다 소병력 1부대뿐이었다.
   * 처방 둘: ① 여기서 잠실동 4→3 · 송파동 1→2 (본토 합 13 그대로라 세력균형 계약 불변,
   * ★3 이상은 수비 부대 수가 같아 수도는 안 약해진다) ② GARRISON_TROOPS_MINOR 3→30
   * (★1 성이 3명이 지키던 것을 30명으로 — 잠실이 ★1을 가장 많이 가져 가장 많이 회복한다). */
  '잠실동': 3, '방이동': 2, '신천동': 1, '풍납동': 1, '송파동': 2, '석촌동': 1, '삼전동': 1,
  '오금동': 1, '가락동': 1, '문정동': 1, '장지동': 1, '거여동': 1, '마천동': 1,
  // 대치 (본토 16 — 동맹 1 합산 실효 17★. 舊 대치동3·개포2)
  '대치동': 4, '역삼동': 3, '도곡동': 3, '개포동': 3,
  '일원동': 1, '수서동': 1, '세곡동': 1, '자곡동': 1, '율현동': 1,
  // 신설 동맹성 15동 (base 1 — 동맹 판정으로 실효 0.5★). 앞 13=한강 북안, 뒤 2=반포 서편(동작구)
  '이촌동': 1, '서빙고동': 1, '동빙고동': 1, '한남동': 1,
  '옥수동': 1, '금호동': 1, '행당동': 1, '응봉동': 1,
  '성수동1가': 1, '성수동2가': 1,
  '자양동': 1, '구의동': 1, '광장동': 1,
  '사당동': 1, '흑석동': 1,
};

/* ---------- 동맹성 (同盟城) — 모든 수치가 일반 강남성의 절반 ----------
 * 두 종류: ① 강등된 변방 동(거여·마천·풍납·장지·세곡·율현·내곡·신원·원지)
 *          ② 신설 한강 북안 동(이촌·서빙고·동빙고 | 한남·옥수·금호동·행당·응봉·성수1/2가 | 자양·구의·광장
 *             — 강 건너 마주보는 진영의 동맹. 2026-07-30: 옥수~서울숲 사이 빈 땅을 금호·행당·응봉으로 메웠다)
 * 점령 가능(진영 소속·색만 연하게)하되 승점·내구도는 절반. 라벨은 'OO 동맹성'. */
const ALLY_DONG = new Set([
  '거여동', '마천동', '풍납동', '장지동',           // 잠실 강등
  '세곡동', '율현동',                               // 대치 강등
  '내곡동', '신원동', '원지동',                     // 반포 강등
  '이촌동', '서빙고동', '동빙고동',                 // 반포 동맹(북안)
  '한남동', '옥수동', '금호동',
  '행당동', '응봉동', '성수동1가', '성수동2가',    // 압구정 동맹(북안 — 한남~서울숲 연결 띠). 금호=3·4가 통합
  '자양동', '구의동', '광장동',                     // 잠실 동맹(북안)
  '사당동', '흑석동',                               // 반포 동맹(서편 육로·동작구)
]);
const isAlly = (n) => ALLY_DONG.has(n);
/* 게임 표기 별칭 — 법정동명이 통용 지역명과 다르거나(이수), 'N가'라 라벨로 어색한 곳.
 * 폴리곤·좌표는 법정동 그대로 두고 라벨만 바꾼다. 랜드마크로 갈라 한눈에 구분되게:
 *   · 사당동   = 이수역 일대 통칭 ('이수'는 법정동이 아님)
 *   · 성수동1가 = 서울숲·뚝섬역 쪽  · 성수동2가 = 성수역·카페거리 쪽 (POI 폴리곤 판정으로 확인) */
const DONG_ALIAS = { '사당동': '이수', '성수동1가': '서울숲', '성수동2가': '성수' };
/* 성 라벨용 짧은 이름: 별칭 > 'OO동N가'는 '동'만 제거 > 그 외 guShort */
function dongShort(n) {
  if (DONG_ALIAS[n]) return DONG_ALIAS[n];
  return n.includes('가') ? n.replace('동', '') : guShort(n);
}
const ALLY_MUL = TUNE.ALLY_MUL; // 동맹성 수치 배수 (승점·내구도)
// 승점 실효값 — 점수판·수비대 판정에 쓴다 (동맹성은 절반)
function dongPoints(n) { return (GU_POINTS[n] || 0) * (isAlly(n) ? ALLY_MUL : 1); }

/* ---------- 역참 (객장·원군 집결지) — 강남 3구 밖 참전자는 여기서 시작 ---------- */
const STATIONS = {
  wei: { name: '고속터미널',     pos: [127.00405, 37.50375] },
  /* ⚠ 2026-08-08: 압구정로데오역 → **압구정역**. 압구정로데오역은 신사동 무역상
   *   (TRADE_STATIONS['신사동'])이 이미 쓰는 자리라 **거리 0m 로 두 건물이 완전히 포개져**
   *   하나로 보였다(사용자 스샷). 나머지 셋은 원래부터 '수도 동의 역'이라 안 겹쳤는데
   *   압구정만 이웃 동(신사동)의 역을 쓰고 있었다 — 그 예외를 없앤 것이다.
   *   좌표는 OSM 역 노드 실측(2026-08-08). */
  wu:  { name: '압구정역', pos: [127.02850, 37.52618] },
  shu: { name: '잠실역',         pos: [127.0973, 37.5127] },
  jin: { name: '대치역',         pos: [127.0637, 37.4946] },
};

const OFFICE_RADIUS = TUNE.OFFICE_RADIUS;   // 구청 거점 반경(m) — 안에 있으면 영향력 3배
const OFFICE_HEAL_RADIUS = TUNE.OFFICE_HEAL_RADIUS || Math.min(OFFICE_RADIUS, 150); // 성 회복은 점령 반경보다 좁게
const CAPTURE_RATE = TUNE.CAPTURE_RATE;   // 초당 영향력 상승 (가중치 1 기준, 게임초)
const DECAY_RATE = TUNE.CAPTURE_DECAY_RATE;   // 공격 세력 없을 때 초당 감소
const PUSHBACK_RATE = TUNE.CAPTURE_PUSHBACK_RATE; // 2026-08-26 — 수비 초과분이 점령도를 되돌리는 초당 속도

const TYPES = {
  inf:   { name: '보병', eliteName: '특임보병', mountName: '기병',   icon: '⚔️', beats: 'arc'   },
  arc:   { name: '궁병', eliteName: '특임궁병', mountName: '마궁수', icon: '🏹', beats: 'spear', range: ARCHER_RANGE },
  spear: { name: '창병', eliteName: '특임창병', mountName: '마창병', icon: '🔱', beats: 'inf', range: SPEAR_RANGE },
  /* 영웅 — 진영당 2명의 장군(2026-08-24 인물명 분리). 상성 밖(beats:null)이라 병종 가위바위보에
   * 끼지 않는다: 장군이 창병에게 진다는 규칙은 이 판의 감정 설계와 안 맞는다.
   * ⚠ **npc:true = 플레이어가 될 수 없는 갈래**다. Object.keys(TYPES) 를 도는 곳은
   *   반드시 `.npc` 를 걸러야 한다 — 안 거르면 적 백인대가 대장군 그림으로 나오고,
   *   플레이어가 영웅으로 시작하며, 병종 전환 상점에 '영웅'이 팔린다(실제로 4곳이다:
   *   combat.js 적 스폰 2곳 · loop.js 플레이어 배정 · sites.js 전환 상점). */
  hero:  { name: '장군', eliteName: '장군', mountName: '장군', icon: '🏵', beats: null, npc: true },
};
/* 2026-08-25 — 병사 잡담을 확정 원고로 바꾼다. 아군 부대가 이동·대기 중일 때만 뜬다(squad.js).
 * squad.js 는 공유 파일이라 손대지 않는다 — 표는 여기(비공유)에만 있다. */
const TROOP_CHATTER_LINES = [
  '장군, 이번 성만 먹으면 정말 본전 오는 것 맞습니까?',
  '적군보다 무서운 건 우리 부대 평균단가라 하더이다.',
  '장군께서 확신하실수록 병사들이 현금을 챙기고 있습니다.',
  '저 성은 함락 직전이라는데 왜 호가는 또 올랐답니까?',
  '병사 월급은 그대로인데 강남 성벽값만 계속 오르는군요.',
  '장군, 퇴각 명령은 없습니까? 다들 장기전이라 부르기 시작했습니다.',
  '어제는 저점이라 하셨고 오늘은 기회라 하셨습니다. 내일은 뭐라 하실 겁니까?',
  '적이 물러났습니다! …아니, 매물이 잠긴 것뿐이랍니다.',
  '이번 전투만 버티면 된다고 하신 것이 벌써 세 계절째입니다.',
  '장군, 승전보보다 우리 부대 이자 납입일이 먼저 왔습니다.',
];
/* 2026-08-24 — 국경 순찰과 본성 순찰이 같은 이름을 나눠 쓰지 않도록 진영당 두 명으로 가른다.
 * [0]은 국경 순찰·튜토리얼, [1]은 본성 순찰이다.
 * 이름 한자는 화면에 내고, 직함 한자는 설정용이라 주석으로만 둔다. */
const HERO_NAMES = {
  wei: [{ title: '호가장군', name: '초품아', hanja: '楚品兒' },   // 呼價將軍
        { title: '금리장군', name: '한은', hanja: '韓垠' }],      // 金利將軍
  shu: [{ title: '분양장군', name: '완판', hanja: '完販' },       // 分讓將軍
        { title: '신축장군', name: '청약', hanja: '淸約' }],      // 新築將軍 — 압구정 직함 請約과 한자를 가른다
  wu:  [{ title: '추매장군', name: '포모', hanja: '怖慕' },       // 追買將軍
        { title: '청약장군', name: '국평', hanja: '國坪' }],      // 請約將軍
  jin: [{ title: '학군장군', name: '선행', hanja: '先行' },       // 學群將軍
        { title: '수학장군', name: '정시', hanja: '鄭時' }],      // 數學將軍
};
/* 2026-08-25 — 장군 여덟의 대사표. 자리는 HERO_NAMES 와 1:1 이다([0] 국경 순찰, [1] 본성 순찰).
 * 한 줄은 말을 걸 때마다 순서대로 돈다(npcs.js heroLineFor). 어느 자리도 비우지 말 것. */
const HERO_LINES = {
  wei: [
    [
      '전군, 학군부터 지켜라! 호가는 그다음 문제다.',
      '저 초등학교를 사수하라. 성문보다 저 담장이 더 귀하다.',
      '적이 물러났다! 호가표가 또 한 장 올라붙겠구나.',
      '이 골목을 내주면 초품아도 끝이다. 자리를 지켜라!',
      '성문은 흔들려도 호가는 좀처럼 내려오지 않는구나.',
    ],
    [
      '전군 속도를 늦춰라. 이자가 오르면 행군도 길어진다.',
      '적의 성벽보다 무서운 것은 매달 돌아오는 이자요.',
      '대출군의 발걸음이 무거워졌다. 지금은 무리하지 마라.',
      '금리는 천천히 오지만 체감은 누구보다 빠르다.',
      '전군 대기! 내 한마디에 매수군과 매도군이 동시에 눈치를 볼 것이다.',
    ],
  ],
  shu: [
    [
      '선착순이라 외쳐라! 사람들은 일단 줄부터 서고 본다.',
      '남은 성채는 단 하나라 했는데… 어째 매번 하나씩 더 나오는구나.',
      '전군, 깃발을 세워라! 완판이라 쓰면 승전보처럼 들린다.',
      '견본성은 이미 천하제일이구나. 실제 입성은 삼 년 뒤에 보자.',
      '계약은 빨랐으나 잔금 날까지가 진짜 장기전이다.',
    ],
    [
      '신축성이 보인다! 전군 청약통장을 꺼내라!',
      '아직 터도 안 팠는데 경쟁자는 벌써 만 명이로구나.',
      '당첨자는 성 안으로, 낙첨자는 다음 기회를 준비하라.',
      '새 성벽의 광택에 정신을 빼앗기지 마라. 분양가표도 함께 보아라.',
      '청약은 같은 편끼리도 가점으로 순서가 갈리는 묘한 전투로다.',
    ],
  ],
  wu: [
    [
      '남들이 달린다! 이유는 가면서 알아보자!',
      '놓친 줄 알고 따라왔더니 너무 멀리 와버렸구나.',
      '전군 추격은 천천히! 내가 들어가는 순간 분위기가 바뀔 수도 있다.',
      '사람들이 몰리는 곳엔 기회도 있지만 기다림도 함께 있느니라.',
      '기다리다 놓칠까 마음이 급해지는군. 모두 한 번씩만 더 생각하라.',
    ],
    [
      '국평성을 선점하라! 강남 전쟁은 결국 이 평수에서 만난다.',
      '방 셋, 화장실 둘을 확보했다! 백성들의 마음이 편안해지는구나.',
      '적군도 국평을 노린다. 전군, 청약 진형을 정비하라.',
      '한 평 차이라 얕보지 마라. 강남에서는 그 차이도 제법 크다.',
      '국민의 평수라 들었는데 가격은 어째 황제의 평수 같구나.',
    ],
  ],
  jin: [
    [
      '적보다 먼저 움직여라! 대치 전쟁은 종이 울리기 전에 시작된다.',
      '앞 반이 진도를 뺐다! 전군 문제집을 펼쳐라.',
      '학원가를 지켜라! 대치의 병참은 이 골목에서 시작된다.',
      '한 장 앞서면 선행이요, 너무 앞서면 부모가 먼저 지친다.',
      '적의 진도가 빠르다. 조급해하지 말고 우리 계획부터 지켜라.',
    ],
    [
      '네 점짜리 한 문제다! 여기서 등급선이 갈릴 수 있다.',
      '계산 실수한 자는 다시 확인하라. 대치 전투는 검산에서 갈린다.',
      '수학 진형을 유지하라! 한 문제 흔들려도 다음 문제는 남아 있다.',
      '어려운 문제에 시간을 다 쓰지 마라. 풀 수 있는 것부터 챙겨라.',
      '마지막 문제까지 침착하라. 승부는 끝까지 가봐야 아는 법이다.',
    ],
  ],
};
/* 2026-08-24 — 성 주변에 상시 보이는 수비대 이름을 짧은 진영별 밈으로 구분한다. */
const GARRISON_NAMES = {
  wei: ['호가대', '구축대', '급매대'],
  shu: ['분양대', '완판대', '실거주대'],
  wu: ['추매대', '청약대', '야수대'],
  jin: ['선행대', '내신대', '입결대'],
};
function garrisonName(k, gu, i) {
  const short = typeof guShort === 'function' ? guShort(gu) : '';
  const pool = GARRISON_NAMES[k];
  if (!pool || !pool.length) return `${short} 수비대 ${i + 1}`;
  return `${short} ${pool[i % pool.length]}`;
}
function heroFullName(k, i) {
  const list = HERO_NAMES[k] || [];
  const h = list[i] || list[0];
  if (!h) return '장군';
  if (!h.name) return h.title;
  /* 2026-08-24 — 직함은 한글로 두고 이름에만 확정된 한자를 붙인다. */
  return h.hanja ? `${h.title} ${h.name}(${h.hanja})` : `${h.title} ${h.name}`;
}
function heroTitle(k, i) {
  const list = HERO_NAMES[k] || [];
  const h = list[i] || list[0];
  return h ? h.title : '장군';
}
/* 2026-08-24 — 기존 호출처에는 각 진영의 첫 장군 이름을 호환값으로 남긴다. */
const HERO_NAME = Object.fromEntries(
  Object.keys(HERO_NAMES).map(k => [k, heroFullName(k, 0)]));
/* 훈련장(test.html)에 세울 수 있는 '싸우지 않는' 그림 — 도사·의원처럼 TYPES(병종)에는
 * 못 들어가지만 걸음걸이·크기는 눈으로 맞춰야 하는 것들. 그림이 채택되면 여기 한 줄 +
 * style.css 에 .char-png.c-{키} 규칙을 넣으면 훈련장 버튼이 저절로 생긴다. */
/* 싸우지 않는 인물의 겉모습 표 — 훈련장(test.html) 갈래 버튼이 이 표에서 생긴다.
 * ⚠ 여기 한 줄을 넣으면 훈련장에 버튼이 **저절로** 생긴다. 그림이 없는 채로 넣으면
 *   훈련장이 빈 칸을 보여 준다 — `sheet` 까지 갖춰졌을 때만 넣을 것. */
const NPC_TRAINING_COLORS = { wei: 'blue', shu: 'green', wu: 'red', jin: 'yellow' };
function supportNpcTrainingLook(name, icon, role) {
  return {
    name, icon, charClass: 'npc', sheetVar: 'npc',
    sheet: Object.fromEntries(Object.entries(NPC_TRAINING_COLORS).map(([k, color]) =>
      [k, `url('img/sheet/npc/support/aux_${color}_${role}_walking_sheet_A.png')`])),
  };
}
function townNpcTrainingLook(name, icon, role) {
  const url = `url('img/sheet/npc/town/npc_${role}_walking_sheet_A.png')`;
  return { name, icon, charClass: 'npc', sheetVar: 'npc',
    sheet: Object.fromEntries(Object.keys(NPC_TRAINING_COLORS).map(k => [k, url])) };
}
const NPC_LOOKS = {
  sage: {
    name: '도사', icon: '🧙',
    /* 진영당 2명이지만 훈련장은 대표 하나(1번=뚱뚱)만 보여 준다 — 걸음걸이·크기를 보는
     * 자리라 둘의 차이(옷·몸집)는 여기서 확인할 것이 아니다. 게임 안 실제 배정은
     * js/npcs.js 의 SAGE_SHEETS 가 개체마다 따로 박는다(그쪽이 정본).
     * ⚠ 키는 **진영 코드**(KINGDOMS 키)다 — 아트 이름(go·bak·shin·dae)이 아니다.
     *   훈련장이 KINGDOMS 에서 나라 목록을 만들므로 그 키와 같아야 짝이 맞는다. */
    sheet: {
      wei: "url('img/sheet/npc/sage/sage_blue_1_walking_sheet_A.png')",   // 반포
      shu: "url('img/sheet/npc/sage/sage_green_1_walking_sheet_A.png')",  // 잠실
      wu:  "url('img/sheet/npc/sage/sage_red_1_walking_sheet_A.png')",    // 압구정
      jin: "url('img/sheet/npc/sage/sage_yellow_1_walking_sheet_A.png')", // 대치
    },
  },
  'aux-canon':   supportNpcTrainingLook('불장투석기', '🛞', 'canon'),
  'aux-drum':    supportNpcTrainingLook('군악대', '🥁', 'drum'),
  'aux-scholar': supportNpcTrainingLook('책사',   '📜', 'scholar'),
  'aux-supply':  supportNpcTrainingLook('배달의보급병', '📦', 'supply'),
  'town-farmer':   townNpcTrainingLook('서학농부',       '🧑‍🌾', 'farmer'),
  'town-farmwife': townNpcTrainingLook('장투아낙',       '👩', 'farmwife'),
  'town-porter':   townNpcTrainingLook('임장꾼',         '🎒', 'porter'),
  'town-maiden':   townNpcTrainingLook('공모주 모',      '👧', 'maiden'),
  'town-merchant': townNpcTrainingLook('나락행상',       '🧺', 'merchant'),
  'town-smith':    townNpcTrainingLook('물타기대장장이', '🔨', 'smith'),
  'town-fisher':   townNpcTrainingLook('저점어부',       '🎣', 'fisher'),
  'town-butcher':  townNpcTrainingLook('큰손백정',       '🔪', 'butcher'),
};
/* ---------- 병종 개성 (2026-08-05) — 보병이 기준, 궁병=덱스, 창병=몸빵 ----------
 * 상성이 '승률'을 정하고 이 표는 '체감'을 정한다. 그래서 공격력·방어력은 일부러
 * 안 건드린다 — 그쪽을 건드리면 상성과 곱해져서 나중에 어디가 틀어졌는지 못 찾는다.
 *   hp     최대 병력 배수 (recalcMax 한 곳에서만 쓴다)
 *   critC  치명타 확률 배수 · critM 치명타 피해 배수
 *   speed  이동속도 배수 (tick 에서 곱한다 — moveMul 에 넣으면 플레이어만 빨라진다)
 * ⚠ 궁병 사거리 2배(ARCHER_RANGE)는 이 25% 규칙 밖의 기존 예외다. 예전엔 '부대전에선
 *   선제사격 1명뿐이라 사실상 무의미'해서 남겨 뒀는데, **2026-08-08 비대칭 전투로 그 전제가
 *   깨졌다** — 이제 궁병은 근접이 25m 안으로 들어올 때까지 일방적으로 쏜다. 그 대가로
 *   공격 배수(atk)를 여기서 내린다.
 * ⚠ atk 는 '공격력은 안 건드린다'는 위 원칙의 **명시적 예외**다. 예외로 만든 이유:
 *   사거리 이점을 준 병종에게서 다른 축을 돌려받지 않으면 상성만으로는 균형이 안 잡힌다.
 *   대신 축을 새로 파지 않고 이 표 한 칸에 뒀다 — 나중에 어디가 세졌는지 여기만 보면 된다. */
const TYPE_MOD = {
  inf:   { hp: 1,           critC: 1,               critM: 1,               speed: 1,               atk: 1 },
  arc:   { hp: TUNE.ARC_HP, critC: TUNE.ARC_CRIT_C, critM: TUNE.ARC_CRIT_M, speed: TUNE.ARC_SPEED, atk: TUNE.ARC_ATK },
  spear: { hp: TUNE.SPR_HP, critC: TUNE.SPR_CRIT_C, critM: TUNE.SPR_CRIT_M, speed: TUNE.SPR_SPEED, atk: 1 },
  // 영웅 체력은 HERO_TROOPS 한 축에서만 조정한다(2026-08-12: 25% 감축).
  // hp 배수까지 같이 내리면 같은 지시를 두 번 적용하므로 1을 유지한다.
  hero:  { hp: 1, critC: TUNE.HERO_CRIT_C, critM: TUNE.HERO_CRIT_M, speed: 1 },
};
function typeMod(t) { return TYPE_MOD[t] || TYPE_MOD.inf; } // 모르는 병종은 보병 취급(설치 실패로 게임이 멎지 않게)
// 상성: 보병 > 궁병 > 창병 > 보병
// 2026-08-07: 기병은 일반 이동 ×1.67·전선 급행 합산 ×5 + 공격 30%이며 특임대만 가능하다.
// [테스트] 궁병만 등장 — PNG 캐릭터 스프라이트 검증용. 테스트 완료 → false(창·검·활 3병종 복귀)
const TEST_ARCHER_ONLY = false;
// 2026-08-21: 정식 출시 전 false로 바꾸면 설정창의 임시 기병 테스트 행이 숨겨진다.
const TEST_CAVALRY_BUTTON = false;

/* ---------- 계급 체계: 100명으로 시작, 처치할수록 승급 (단위 완만하게) ---------- */
/* ⚠ '백인대'는 2026-08-08 사용자 지시로 **전 시스템에서 뺐다**(부대 이름·계급 둘 다).
 *   계급은 규모를 그대로 읽히게 바꿨다 — 이름만 바뀌고 병력·조건은 그대로다.
 *   저장에는 이름 문자열이 그대로 들어가므로 옛 세이브는 옛 이름으로 보인다(표시용이라 무해). */
const RANKS = [
  { name: '정규대', troops: 100, need: 0 },              // 시작 계급 (100명 · 舊 백인대)
  { name: '증강대', troops: 150, need: 5 },              // 150명 (舊 강화백인대)
  { name: '특임대', troops: 200, need: 10, elite: true }, // 200명, 특임보병/특임창병/특임궁병
];
/* ---------- 기병 (기마훈련소 전직) — 각 진영 주요거점(수도) 공원에만 설치 ---------- */
const STABLE_RADIUS = 200;     // 기마훈련소 이용 반경(m)
const MOUNT_ATK_BONUS = TUNE.MOUNT_ATK_BONUS; // 기병 공격력 (기본 +30%)
const MOUNT_SPEED_MUL = TUNE.MOUNT_SPEED_MUL; // 이동 배수 — 전선급행 3배 → 5배, 일반 1 → 1.67배
// 특임대(전직) 공/방 배수 — 공식이 공격×방어를 곱하므로 실효는 이 값의 제곱(1.25²≈1.56).
// 기존 1.5는 실효 2.25배라 상성(가위바위보)을 무력화 → 1.25로 완화.
const ELITE_MUL = TUNE.ELITE_MUL;
// 진영별 기마훈련소(영토 내 공원) — 좌표 소속 동 폴리곤 검증 완료 (2026-07-25)
const STABLE_POS = {
  wei: { pos: [127.0113, 37.5103],   name: '반포한강공원', gu: '잠원동' },
  wu:  { pos: [127.0353, 37.5241],   name: '도산공원', gu: '신사동' },
  shu: { pos: [127.0980, 37.5065],   name: '석촌호수공원', gu: '석촌동' },
  jin: { pos: [127.04636, 37.48946], name: '도곡근린공원', gu: '도곡동' },
};
/* 2026-08-18 — 쥐·뱀을 주택가 무작위 링에서 빼기 위한 실제 공원 중심 좌표. */
const MOB_PARK_HABITATS = [
  { kingdom: 'wei', name: '반포공원', pos: [126.9912307, 37.4985877] },
  { kingdom: 'wu',  name: '도산공원', pos: [127.0353, 37.5241] },
  { kingdom: 'shu', name: '아시아공원', pos: [127.0788121, 37.5102969] },
  { kingdom: 'jin', name: '대치유수지체육공원', pos: [127.06821, 37.50318] },
];

const HEAL_INTERVAL = TUNE.HEAL_INTERVAL; // 부상병 1명 회복 주기(게임초)
const PERMA_RATE = TUNE.PERMA_RATE;       // 피해 중 영구 손실 비율

/* (DEPOT_MUL·DEPOT_DEF_BONUS·DEPOT_BUFF·DEPOT_RADIUS·TRAIN_DEF_BONUS·CLINIC_BONUS 는
 * 2026-08-05 삭제 — 건물 연구표(BUILDING_RESEARCH)가 TUNE 을 직접 읽어 사본이 죽었다.
 * ⚠ TRAIN_RADIUS·CLINIC_RADIUS 는 buildingRadius() 가 맨이름으로 쓰므로 남겨 둔다) */
/* ---------- 풀매수창고 (백화점/시장) — 10초 주둔 시 10분간 병력 +30% + 방어 +10% ---------- */
// 창고 라벨은 'OO성 풀매수창고'(본전치료소와 동일 규칙). 아래는 실제 소재지(툴팁 표시용)
/* 진영당 1곳 — 소속 동 폴리곤 검증 완료.
 * ⚠ **업체명(상호)을 여기 적지 말 것** — 2026-08-07 일괄 제거(사용자 지시).
 *   예전엔 실제 백화점·몰 상호가 그대로 툴팁에 떴다("압구정성 병참기지 (○○백화점 △△본점)").
 *   "명칭은 상표가 아니다"라고 적어 두고 넘어갔던 자리인데, 상호는 그 자체가 상표다.
 *   지역 소재 게임이라 특정 회사가 진영에 엮여 보이는 것 자체가 위험하다(헌법: 실명 표기 금지).
 *   좌표는 실측값 그대로 두되 **화면에 나가는 것은 업종을 가리키는 일반명사뿐**이다. */
const DEPOT_NAMES = {
  '잠원동': '백화점',   // 반포
  '압구정동': '백화점', // 압구정
  '신천동': '쇼핑몰',   // 잠실
  '대치동': '백화점',   // 대치
};
const DEPOT_DWELL = TUNE.DEPOT_DWELL;      // 버프 발동 주둔 시간(게임초)
const DEPOT_ICON = '📦';     // [아이콘 교체 지점] 병참기지 아이콘
// 병참기지 실좌표 — 서울판 OSM 실측값 재활용, 소속 동 폴리곤 교차검증 (2026-07-25)
const DEPOT_POS = {
  '잠원동': [127.00727, 37.50962],   // 반포
  '압구정동': [127.0276, 37.5270],   // 압구정
  '신천동': [127.10253, 37.51254],   // 잠실
  '대치동': [127.05327, 37.49694],   // 대치
};
function depotName(gu) { return guShort(gu) + '성 풀매수창고'; }      // 예: 서대문성 풀매수창고
function depotPlace(gu) { return DEPOT_NAMES[gu] || `${guShort(gu)}시장`; } // 툴팁용 실제 점포명
function depotPos(gu) { return DEPOT_POS[gu] ? DEPOT_POS[gu].slice() : offsetPoint(GU_OFFICE[gu], 380, 135); }

/* ---------- 랜덤 아이템 (2.5분마다 플레이어 주변 3개, 안 먹으면 3분 후 소멸) ---------- */
// 보급품 2종: 동전(골드) · 봇짐(의약품 = 완전충원 + 공/방 +10%, 유니크 아이템 추후 확장)
const ITEM_TYPES = {
  coin: { name: '동전', icon: '🪙', desc: '3냥 획득' },       // [아이콘 교체 지점]
  med:  { name: '봇짐', icon: '🎒', desc: '부상병 완전 충원 + 공/방 +10%' },
};
/* ═══════════ 장착 아이템 표 (UNIQUE_ITEMS) — item_defs.js를 사람이 관리한다 ═══════════
 * 그림·이름·A/B/C 수치는 item_defs.js에 있고, 게임 엔진은 **읽기만** 한다.
 *
 * ⚠ char_make_tool의 [아이템 넣기]는 이 표를 덮어쓰므로 사용하지 않는다.
 * ⚠ 파일이 없어도 게임은 그냥 돈다 — 표가 비면 유니크 드롭이 "추후 지정"으로 남을 뿐이다
 *   (예전 UNIQUE_ITEMS = [] 와 완전히 같은 상태).
 * ⚠ 수치 단위는 **화면의 %를 100으로 나눈 소수**다. 0.05 = +5%.
 *   뜻은 축마다 다르다 — 이속·공속·공격·방어는 배수에 곱하고(+5%), 치명타 확률·회피는
 *   확률에 더하고(+5%p), 치명타 피해는 배수에 더한다(1.5 → 1.55). itemStatText 가 그대로 말한다. */
const ITEM_STATS = [
  // 열쇠      이름          단위 표기      쓰는 곳
  ['move',   '이동속도', '%'],
  ['atkspd', '공격속도', '%'],
  ['atk',    '공격력',   '%'],
  ['def',    '방어력',   '%'],
  ['critc',  '치명타 확률', '%'],
  ['critm',  '치명타 피해', '%'],
  ['dodge',  '회피',     '%'],
];
const UNIQUE_ITEMS = (typeof window !== 'undefined' && Array.isArray(window.ITEM_DEFS))
  ? window.ITEM_DEFS.filter(d => d && d.id) : [];
/** 아이템 수치 → 사람이 읽는 줄. 숫자를 화면에 하드코딩하지 않기 위한 단일 출처(헌법). */
function itemStatText(stats) {
  if (!stats) return '';
  const out = [];
  for (const [key, name, unit] of ITEM_STATS) {
    const v = stats[key];
    if (!v) continue;                       // 0 은 안 적는다 — 없는 것과 같다
    const n = Math.round(v * 1000) / 10;    // 0.05 → 5 (소수 첫째자리까지)
    out.push(`${name} ${n > 0 ? '+' : ''}${n}${unit}`);
  }
  return out.join(' · ');
}
/** 아이템 그림 자리 — 표에 png가 없으면 이름 규칙으로 찾는다.
 *  2026-08-18: img/item 이 90장 한 폴더라 **종류(cat) 폴더**로 갈랐다. 규칙도 같이 옮긴다. */
function itemPngPath(def) {
  if (!def) return def;
  return def.png || (def.cat ? `img/item/${def.cat}/${def.id}.png` : `img/item/${def.id}.png`);
}

/* ═══════════ 아이템 배선 — 티어·병종·가방 (2026-08-08) ═══════════
 * 티어와 종류(cat)는 사람이 관리하는 item_defs.js가 정한다. 게임은 읽기만 한다.
 * 그래서 아이템이 늘어도 이 파일은 안 늘어난다 — 표가 단일 출처라는 헌법의 연장이다.
 * ⚠ 옛 표(2026-08-08 이전 설치본)에는 tier·cat 이 없다. 그때는 tier 0 · cat 'etc' 가 되어
 *   **드롭에도 상점에도 안 걸린다**(조용히 아무 데나 끼는 것보다 안 나오는 편이 낫다).
 *   그런 상태가 보이면 item_defs.js 표를 확인한다. */
const ITEM_BY_ID = {};
for (const d of UNIQUE_ITEMS) ITEM_BY_ID[d.id] = d;
/* 종류 → 이 병종만 낀다. 여기 없는 종류(지도·도장·서적)는 **공용**이다.
 * ⚠ 병종은 랜덤 배정이고 게임 중에 못 바꾼다. 그래서 전용 계열을 늘리면 그만큼
 *   "내 병종은 쓸 수 없는 아이템"이 늘어난다 — 못 쓰는 것은 팔라고 매입가가 있다. */
const ITEM_CAT_TYPE = { sword: 'inf', spear: 'spear', bow: 'arc' };
/* 종류 → 장착 부위. 여기 없는 종류는 공용 장신구 계통(trinket)이며 빈 장신구 칸부터 찬다.
 * ⚠ 부위를 늘릴 때는 이 표와 js/doll.js 의 DOLL_SLOTS 를 같이 고친다.
 * 2026-08-21 — 방패는 유통 중인데 장착창 칸이 잠겨 장신구와 충돌했다. */
const ITEM_CAT_SLOT = {
  sword: 'weapon', spear: 'weapon', bow: 'weapon', shield: 'shield', helm: 'helm', armor: 'armor',
};
/* 이번 시즌엔 안 도는 종류 — 드롭·상점·가방 어디에도 안 나온다.
 * (2026-08-15 사용자 지시: 방패는 개방하고 쌍검·도끼만 보류)
 * 되살리려면 이 집합에서 빼기만 하면 된다 — 그림도 수치도 이미 다 들어와 있다. */
const ITEM_CAT_OFF = new Set([
  'dual', 'axe',                // 이번 시즌 제외 (쌍검·도끼는 낄 병종이 없어 계속 보류)
  /* 재료·무명은 **장비 표에 쓰임이 없다**(채집 재료는 FARMING_TYPES가 맡는다).
   * 여기 적어 두는 것은 이중 안전장치다 — 옛 설치본에서 재료가 장착 표에 섞여 들어와도
   * 몹이 전리품으로 떨어뜨리지 않는다. 제작 시스템이 생기면 그때 빼면 된다. */
  'material', 'etc',
]);
const ITEM_CAT_NAME = {
  sword: '검', spear: '창', bow: '활', dual: '쌍검', axe: '도끼', shield: '방패', helm: '투구', armor: '갑옷',
  map: '지도', seal: '도장', book: '서적', buff: '버프템', material: '재료', etc: '무명',
};
function itemCat(d) { return (d && d.cat) || 'etc'; }
function itemTier(d) { return (d && d.tier) || 0; }
/* 이번 시즌 유통 티어 — 6단 표(item_defs.js) 중 세 단만 돌린다 (2026-08-18 사용자 확정).
 * 인접 티어 간격이 +3~6%p 라 10분 데모에서 구분이 안 됐다. 1·3·6 만 남기면
 * 공격 기준 +5% → +12% → +28% 로 단계마다 배 이상 뛴다.
 * 표·그림·수치는 그대로다 — 되돌리려면 이 목록만 고치면 된다. */
const ITEM_TIERS_ON = [1, 3, 6];
/* 사라진 티어의 드롭 굴림을 위로 붙인다: 2→3, 4·5→6. (아래로 붙이면 손해 본 기분이 든다) */
function snapItemTier(t) {
  for (const on of ITEM_TIERS_ON) if (t <= on) return on;
  return ITEM_TIERS_ON[ITEM_TIERS_ON.length - 1];
}
/* 화면 표기 — 유통이 세 단이 된 마당에 숫자 티어는 헷갈리므로 등급명으로 보여 준다. */
const ITEM_TIER_LABEL = { 1: '하급', 3: '중급', 6: '상급' };
function itemTierLabel(d) { return ITEM_TIER_LABEL[itemTier(d)] || `${itemTier(d)}티어`; }
function itemEquipSlot(d) {
  const cat = itemCat(d);
  return cat === 'material' ? null : (ITEM_CAT_SLOT[cat] || 'trinket');
}
function itemInPlay(d) {
  return !!d && ITEM_TIERS_ON.includes(itemTier(d)) && !ITEM_CAT_OFF.has(itemCat(d));
}
/** 이 병종이 낄 수 있는가 (공용이면 언제나 참) */
function itemUsable(d, type) {
  if (!itemInPlay(d)) return false;
  const need = ITEM_CAT_TYPE[itemCat(d)];
  return !need || need === type;
}
/** 못 끼는 이유 한 줄 — 화면에 그대로 쓴다(왜 안 되는지 안 알려주면 고장으로 보인다) */
function itemWhyNot(d, type) {
  if (itemCat(d) === 'material') return '재료 · 장착 불가';
  const need = ITEM_CAT_TYPE[itemCat(d)];
  if (!need || need === type) return '';
  return `${TYPES[need].name} 전용`;
}
const ITEM_POOL = UNIQUE_ITEMS.filter(itemInPlay);   // 실제로 도는 아이템만
function itemsOfTier(t) { return ITEM_POOL.filter(d => itemTier(d) === t); }
/** item_defs.js에 적은 개별 가격. 키가 없으면 null이라 기존 티어별 기본가로 이어진다. */
function explicitItemPrice(d, key) {
  if (!d || !Object.prototype.hasOwnProperty.call(d, key)) return null;
  const n = Number(d[key]);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}
/** 상점 판매가(플레이어 구매가). 개별가가 없으면 기존 국제상인 기본가를 쓴다. */
function itemBuyPrice(d) {
  if (!itemInPlay(d)) return 0;
  const price = explicitItemPrice(d, 'buy');
  return price === null ? (TUNE.CARAVAN_ITEM_PRICE || 0) : price;
}
/** 상점 매입가(플레이어 판매가). 개별가가 없으면 기존 티어별 기본가를 쓴다. */
function itemSellPrice(d) {
  const material = !!d && itemCat(d) === 'material' && ITEM_TIERS_ON.includes(itemTier(d));
  if (!itemInPlay(d) && !material) return 0;
  const price = explicitItemPrice(d, 'sell');
  if (price !== null) return price;
  const band = TUNE['ITEM_SELL_T' + itemTier(d)] || 0;
  /* 2026-08-22 — 구매가가 있는 물건은 되팔아 돈이 늘지 않도록 매입가에 상한을 둔다. */
  const buy = explicitItemPrice(d, 'buy');
  if (buy === null || buy <= 0) return band;
  const ratio = typeof TUNE === 'object' ? (TUNE.ITEM_SELL_BUY_RATIO ?? 0.5) : 0.5;
  return Math.max(0, Math.min(band, Math.floor(buy * ratio)));
}

/* ── 가방 — id → 개수. 장착 중인 것은 여기 **없다**(끼면 나가고 벗으면 돌아온다). ──
 * ⚠ 칸 수는 가방만 세지 않는다. 장착품·인삼·육포까지 **화면에 보이는 칸 전부**를
 *   센다(inventoryItems). 기본 무기도 벗은 동안에는 가방 한 칸으로 센다. */
let bag = {};
function bagKinds() { return Object.keys(bag).filter(id => bag[id] > 0); }
function invUsed() { return typeof inventoryItems === 'function' ? inventoryItems().length : 0; }
function bagFull() { return invUsed() >= (TUNE.BAG_SLOTS || 6); }
/** 가방에 넣는다 — 자리가 없으면 false. **조용히 버리지 않는다.** */
function bagAdd(id, n = 1) {
  if (!ITEM_BY_ID[id]) return false;
  const sharesEquippedSlot = player && ((player.weaponItem && player.weaponItem.id === id)
    || (player.shieldItem && player.shieldItem.id === id)
    || (player.helmItem && player.helmItem.id === id)
    || (player.armorItem && player.armorItem.id === id)
    || (player.trinketItem1 && player.trinketItem1.id === id)
    || (player.trinketItem2 && player.trinketItem2.id === id));
  if (!bag[id] && !sharesEquippedSlot && bagFull()) return false; // 장착 중인 같은 ID도 한 칸에 겹친다
  bag[id] = (bag[id] || 0) + n;
  return true;
}
function bagTake(id, n = 1) {
  if (!bag[id] || bag[id] < n) return false;
  bag[id] -= n;
  if (bag[id] <= 0) delete bag[id];
  return true;
}
/* 2026-08-20 — 큰 광맥/작은 조각 시트의 3×3 행 우선 순서를 채집 표의 단일 출처로 둔다.
 * 제작·가격·능력치는 아직 없다. 인벤토리에는 종류별 한 칸으로 중첩해 향후 제작 연결점만 둔다. */
const FARMING_TYPES = Object.freeze([
  { id: 'iron_ore',        name: '철광석',   row: 0, col: 0, groundPadPct: 11 },
  { id: 'hongok',          name: '홍옥',     row: 0, col: 1, groundPadPct: 11 },
  { id: 'hongok_stone',    name: '홍옥석',   row: 0, col: 2, groundPadPct: 11 },
  { id: 'white_crystal',   name: '백수정',   row: 1, col: 0, groundPadPct: 18 },
  { id: 'jade_stone',      name: '옥석',     row: 1, col: 1, groundPadPct: 18 },
  { id: 'gold_ore',        name: '금광석',   row: 1, col: 2, groundPadPct: 18 },
  { id: 'high_crystal',    name: '고급수정', row: 2, col: 0, groundPadPct: 21 },
  { id: 'lava_stone',      name: '용암석',   row: 2, col: 1, groundPadPct: 21 },
  { id: 'soul_stone',      name: '영혼석',   row: 2, col: 2, groundPadPct: 21 },
]);
const FARMING_BY_ID = Object.fromEntries(FARMING_TYPES.map(d => [d.id, d]));
let materialBag = {};
function materialCanAdd(id) {
  return !!FARMING_BY_ID[id] && (!!materialBag[id] || !bagFull());
}
function materialAdd(id, n = 1) {
  const count = Math.max(0, Math.floor(Number(n) || 0));
  if (!count || !materialCanAdd(id)) return false;
  materialBag[id] = (materialBag[id] || 0) + count;
  return true;
}
function resetMaterialBag() { materialBag = {}; }
/** 가방에서 꺼내 장착 — 끼고 있던 것은 가방으로 돌아온다(방금 비운 자리에 들어가므로 늘 성공) */
function equipFromBag(id) {
  const d = ITEM_BY_ID[id];
  if (!d || !player) return;
  if (!itemUsable(d, player.type)) {
    log(`✋ [${d.name}]은(는) ${itemWhyNot(d, player.type)}이라 낄 수 없습니다`, 't-info');
    return;
  }
  const slot = itemEquipSlot(d);
  const targetSlot = slot !== 'trinket' ? slot
    : !player.trinketItem1 ? 'trinket1' : !player.trinketItem2 ? 'trinket2' : 'trinket1';
  const slotKey = targetSlot === 'weapon' ? 'weaponItem' : targetSlot === 'shield' ? 'shieldItem'
    : targetSlot === 'helm' ? 'helmItem' : targetSlot === 'armor' ? 'armorItem'
      : targetSlot === 'trinket2' ? 'trinketItem2' : 'trinketItem1';
  const had = player[slotKey];
  /* 1등급 이상 기본 무기를 가방으로 내리면 새 한 칸이 생긴다. 장착품도 인벤토리 한 칸으로
   * 계속 보이므로 가방이 꽉 찬 상태에서는 교체를 막아 슬롯 상한을 뚫지 않는다. 맨손은 물건이 아니다. */
  if (slot === 'weapon' && player.weaponTier >= 1 && player.weaponTierEquipped !== false && bagFull()) {
    log('🎒 가방이 가득 차 기존 무기를 벗을 자리가 없습니다', 't-info'); return;
  }
  if (!bagTake(id)) return;
  player.equipItem(d, targetSlot);
  if (had) bag[had.id] = (bag[had.id] || 0) + 1;
  const slotName = { weapon: '무기', shield: '방패', helm: '투구', armor: '갑옷',
    trinket1: '장신구 1', trinket2: '장신구 2' }[targetSlot] || '장신구';
  log(`🎽 [${d.name}] ${slotName} 장착 — ${itemStatText(d.stats) || '(수치 없음)'}`
    + (had ? ` · [${had.name}]은(는) 가방으로` : ''), 't-win');
  if (typeof renderInventory === 'function') renderInventory();
  if (typeof updateHUD === 'function') updateHUD();
}
/* ── 즉시형 소모품 — 먹는 순간 한 번 일어나고 끝난다 (2026-08-08 신설) ──
 * 지속형(축을 잠깐 켜는 것)과 계통이 다르다. 모두 **사람 수**를 다루기 때문에 7축에 안 넣었다.
 *   healRate = 지속 동안 1초에 N명 · healInj = 즉시 N명(999 = 전부)
 *   revive   = 병력 N명 보충  · maxUp   = 병력 상한 +N% (영구 · 누적 상한 있음)
 *   recruitPct = 현재 빈 병력의 비율만큼 즉시 현지 모병
 * ⚠ 전투 중에도 듣는다(2026-08-08 사용자 결정) — 부상병 자연 회복은 전투 중 멈추므로
 *   오히려 그때가 약이 필요한 순간이다. 자연 회복 규칙은 그대로 두고 약만 예외로 둔다.
 * ⚠ 순차회복의 지속은 **게임초**로 센다(부상 회복 자체가 게임초 계통이라). 지속형 물약이
 *   실시간(Date.now)으로 도는 것과 다르다 — 같은 '초'라는 낱말이 두 시계를 가리킨다. */
let HEAL_OVER = { until: 0, rate: 0, carry: 0 };
/** 즉시형 효과 적용. **아무것도 못 했으면 false** — 그때 부르는 쪽이 소모를 취소한다. */
function applyInstantPotion(c) {
  const i = (c && c.inst) || {};
  if (!player) return false;
  const out = [];
  if (i.healInj) {
    const want = i.healInj >= 999 ? Infinity : i.healInj;
    const n = player.recoverInjured(want);
    if (n >= 1) out.push(`부상병 ${n}명 즉시 복귀`);
  }
  if (i.healRate) {
    const dur = (typeof tval === 'function' ? tval(c, 'dur') : c.dur) || 0;
    if (dur > 0 && player.injured >= 1) {
      HEAL_OVER = { until: gameTime + dur, rate: i.healRate, carry: 0 };
      out.push(`${dur}초 동안 1초에 ${i.healRate}명씩 복귀`);
    }
  }
  if (i.revive) {
    // 되살릴 자리 = 상한에서 살아있는 병력과 부상병을 뺀 만큼 (부상병은 이미 살아 있다)
    const room = Math.max(0, player.maxTroops - player.troops - Math.floor(player.injured));
    const n = Math.min(i.revive, room);
    if (n >= 1) { player.troops += n; out.push(`병력 ${n}명 보충`); }
  }
  if (i.maxUp) {
    const cap = TUNE.RECRUIT_MAX_STACK || 0;
    if ((player.recruitStack || 0) < cap) {
      player.recruitStack = (player.recruitStack || 0) + 1;
      player.recruitPct = (player.recruitPct || 0) + i.maxUp;
      player.recruitMul = 1 + player.recruitPct / 100;   // squad.js recalcMax 가 읽는 칸
      player.recalcMax();
      out.push(`병력 상한 +${i.maxUp}% (누적 ${player.recruitStack}/${cap} · 최대 ${player.maxTroops}명)`);
    } else {
      log(`📜 병력 상한은 이미 최대치입니다 (${cap}개 누적 · +${player.recruitPct}%)`, 't-info');
    }
  }
  if (i.recruitPct) {
    const gap = Math.max(0, player.maxTroops - player.troops);
    const n = Math.floor(gap * i.recruitPct);
    if (n >= 1) {
      player.troops += n;
      // 2026-08-20: 충원한 수만큼 부상 장부를 먼저 지우고 남는 만큼 영구손실을 정리한다.
      const fromInjured = Math.min(Math.floor(player.injured || 0), n);
      player.injured = Math.max(0, (player.injured || 0) - fromInjured);
      player.permaLost = Math.max(0, player.permaLost || 0);
      player.permaLost = Math.max(0, player.permaLost - (n - fromInjured));
      out.push(`현지 모병 ${n}명 합류`);
    }
  }
  if (i.mp && typeof addMp === 'function') {
    const before = playerMp;
    addMp(i.mp);
    const gained = Math.max(0, playerMp - before);
    if (gained > 0) out.push(`공력 ${gained} 회복`);
  }
  /* 2026-08-26 — 던전 최심부 황금환약은 네 전투 배수를 곱셈으로 영구 누적한다.
   * 값은 플레이어에 두고 공유 부대 계산은 없는 값에 || 1 폴백만 적용한다. */
  if (i.permaAll) {
    player.goldPillMul = (Number(player.goldPillMul) || 1) * (1 + i.permaAll);
    const pct = Math.round((player.goldPillMul - 1) * 100);
    out.push(`공격·방어·이동·공격속도 영구 +${Math.round(i.permaAll * 100)}% (누적 +${pct}%)`);
  }
  if (!out.length) {
    log(`${c.icon} ${c.name} — 지금은 아무 효과도 없습니다 (아껴 둡니다)`, 't-info');
    return false;
  }
  player.renderGauge();
  if (i.permaAll) {
    const pct = Math.round((player.goldPillMul - 1) * 100);
    floatText(player.pos, `💊 영구 +${Math.round(i.permaAll * 100)}%!`, true);
    log(`💊 황금환약 복용 — 공격·방어·이동·공격속도가 영구히 +${Math.round(i.permaAll * 100)}% (누적 +${pct}%)`, 't-win');
  } else {
    floatText(player.pos, `${c.icon} ${c.name}!`, true);
    log(`${c.icon} ${c.name} 사용 — ${out.join(' · ')}`, 't-win');
  }
  return true;
}
/** 순차회복 한 틱 — loop 가 게임초 간격(gdt)으로 부른다. 정수 인원만 옮긴다(병력이 소수가 되면 화면이 깨진다). */
function tickHealOver(gdt) {
  if (!player || HEAL_OVER.until <= gameTime) return;
  const want = HEAL_OVER.carry + HEAL_OVER.rate * gdt;
  const n = player.recoverInjured(Math.floor(want));
  HEAL_OVER.carry = want - Math.floor(want);
  if (n >= 1) player.renderGauge();
}

/** 장착 해제 — 가방이 꽉 차 있으면 벗지 못한다(벗은 물건이 증발하면 안 된다) */
function unequipToBag(slot = 'trinket1') {
  if (!player) return;
  const d = slot === 'weapon' ? player.weaponItem
    : slot === 'shield' ? player.shieldItem
      : slot === 'helm' ? player.helmItem
        : slot === 'armor' ? player.armorItem
          : slot === 'trinket2' ? player.trinketItem2 : player.trinketItem1;
  if (d) {
    if (!bagAdd(d.id)) { log('🎒 가방이 가득 차 벗을 자리가 없습니다', 't-info'); return; }
    player.unequipItem(slot);
    log(`🎽 [${d.name}] 해제 — 가방으로`, 't-info');
  } else if (slot === 'weapon' && player.weaponTier >= 1 && player.weaponTierEquipped !== false) {
    if (bagFull()) { log('🎒 가방이 가득 차 기본 무기를 벗을 자리가 없습니다', 't-info'); return; }
    player.weaponTierEquipped = false;
    log(`🎽 [${weaponNameOf(player.weaponTier, player.type)}] 해제 — 가방으로`, 't-info');
  } else return;
  if (typeof renderInventory === 'function') renderInventory();
  if (typeof updateHUD === 'function') updateHUD();
}

/** 가방에 내려 둔 기본 등급 무기를 다시 무기 칸에 장착한다. */
function equipTierWeaponFromBag() {
  if (!player || player.weaponTier < 1 || player.weaponTierEquipped !== false) return;
  const had = player.weaponItem;
  player.weaponTierEquipped = true; // 가방의 기본 무기 행을 먼저 없애 교체품이 돌아올 칸을 만든다
  if (had) {
    player.unequipItem('weapon');
    bag[had.id] = (bag[had.id] || 0) + 1;
  }
  log(`🎽 [${weaponNameOf(player.weaponTier, player.type)}] 무기 장착`
    + (had ? ` · [${had.name}]은(는) 가방으로` : ''), 't-win');
  if (typeof renderInventory === 'function') renderInventory();
  if (typeof updateHUD === 'function') updateHUD();
}

/** 병종이 바뀌거나 저장본을 불러올 때 전용 무기가 새 병종과 안 맞으면 가방으로 돌린다. */
function stashIncompatibleWeaponForType(type = player && player.type) {
  if (!player || !player.weaponItem || itemUsable(player.weaponItem, type)) return null;
  const d = player.weaponItem;
  /* 장착 중인 한 칸이 그대로 가방 한 칸이 되므로 가방이 가득 찼어도 같은 ID는 안전하게 들어간다. */
  if (!bagAdd(d.id)) return null;
  player.unequipItem('weapon');
  player.weaponTierEquipped = true;
  return d;
}

/* ═══════════ 소모품(물약류) — 장착과 **같은 7축**을 잠깐 켠다 ═══════════
 * 표는 장착 아이템과 같은 파일(item_defs.js)에서 온다. 다른 것은 세 가지뿐:
 *   ① 여러 개를 들고 다닌다(가방)  ② 먹으면 사라진다  ③ 시간이 지나면 꺼진다
 *
 * ⚠ **왜 인삼·육포처럼 안 만드나** — 그 둘은 각자 전역(ginsengUntil)·player 필드·
 *   TUNE 4키를 갖는다. 2종에 TUNE 16키·전역 11곳(6개 파일)이 들었다. 물약 30개면
 *   240키가 되고 admin 표가 무너진다. **개수가 늘어도 코드가 안 느는 자리**가 필요하다.
 *   그래서 개수는 가방 하나(potionBag)에, 남은 시간은 축별 한 칸(POTION_ON)에 모은다.
 * ⚠ 인삼·육포는 **일부러 안 옮겼다** — 저장본 호환과 봇짐·군영 지급 경로가 걸려 있다.
 *   둘은 옛 길로 두고 새 물약만 이 길로 온다. squad.js 가 두 길을 곱해 준다.
 *   (옮길 때가 되면 여기 표에 두 줄 추가 + 옛 전역 삭제로 끝난다.)
 * ⚠ 수치 단위는 장착과 **완전히 같다**: 배수 축은 +%, 확률 축은 +%p.
 *   인삼(이동속도 ×4.55)을 이 표로 옮기면 move: 3.55(=+355%)가 된다. */
const POTION_DEFS = (typeof window !== 'undefined' && Array.isArray(window.POTION_DEFS))
  ? window.POTION_DEFS.filter(d => d && d.id) : [];
const POTION_BY_ID = {};
for (const d of POTION_DEFS) POTION_BY_ID[d.id] = d;
/* 지금 켜져 있는 물약 효과 — **축 하나에 한 칸**이다.
 * 같은 축의 물약을 또 먹으면 시간이 이어지고 더 센 쪽이 이긴다(약한 걸 먹어 세던 게
 * 약해지면 사람이 손해 본 줄 모른다). 축이 다르면 서로 간섭하지 않는다. */
let POTION_ON = {};        // axis → { until, v, id }
let potionBag = {};        // id → 개수 (필드 하나로 몇 종이든 담는다)
const POTION_MUL_AXES = ['move', 'atkspd', 'atk', 'def'];   // +%  (배수에 곱한다)
const POTION_ADD_AXES = ['critc', 'critm', 'dodge'];        // +%p (확률·배수에 더한다)
const POTION_AXIS_NAME = {};
for (const [k, name] of ITEM_STATS) POTION_AXIS_NAME[k] = name;   // 축 이름은 장착 표와 **같은 출처**
/** 소모품 한 줄의 효과를 사람이 읽는 글로. 손으로 쓴 인삼·육포와 item_defs 표를 같이 다룬다.
 *  ⚠ 숫자를 글자로 박지 말 것(헌법) — admin 에서 바꾸면 이 글도 따라 바뀌어야 한다. */
function potionEffectText(c) {
  /* 즉시형은 축이 없다 — 옛 코드로 그리면 "undefined ×undefined" 가 찍힌다(2026-08-08). */
  if (c.inst) {
    const i = c.inst, out = [];
    if (i.healRate) out.push(`부상병 1초에 ${i.healRate}명씩 복귀`);
    if (i.healInj) out.push(i.healInj >= 999 ? '부상병 전원 즉시 복귀' : `부상병 ${i.healInj}명 즉시 복귀`);
    if (i.revive) out.push(`병력 ${i.revive}명 보충`);
    if (i.maxUp) out.push(`병력 상한 +${i.maxUp}% (영구)`);
    if (i.recruitPct) out.push(`빈 병력의 ${Math.round(i.recruitPct * 100)}% 현지 모병`);
    if (i.mp) out.push(`공력 ${i.mp} 회복`);
    if (i.permaAll) out.push(`공격·방어·이동·공격속도 +${Math.round(i.permaAll * 100)}% (영구)`);
    return out.join(' · ') || '효과 없음';
  }
  const v = typeof c.mul === 'string' ? TUNE[c.mul] : c.mul;
  if (c.potionAxis) {                       // item_defs 소모품 — 장착과 같은 % 단위
    const n = Math.round(v * 1000) / 10;
    return `${c.axis} +${n}%`;
  }
  return `${c.axis} ×${v}`;                 // 인삼·육포는 옛 배수 표기 그대로
}
/** 소모품을 몇 개 준다 — 가방 하나로 몇 종이든 담는다. 실제 들어간 개수를 돌려준다. */
function addPotion(id, n) {
  if (typeof TIMED_ITEMS === 'undefined' || !TIMED_ITEMS[id]) return 0;
  return addTimedItem(id, n);
}

/* 2026-08-23 — 버프템을 몹 처치뿐 아니라 부대 격파·성 함락·던전 최상층·채집에서도 준다.
 * 굴림·풀 고르기·로그를 한 곳에 모은다. 공력 물약은 전용 굴림이라 여기서 또 뽑지 않는다.
 * 공유 파일의 호출부는 typeof로 막고, 지급 본문은 이 파일 한 곳에만 둔다. */
function grantBuffItem(pos, tier, sourceLabel, rate = 1, roll = Math.random()) {
  if (roll >= Math.max(0, Math.min(1, rate))) return false;
  if (typeof addPotion !== 'function' || typeof POTION_DEFS === 'undefined') return false;
  const snapped = typeof snapItemTier === 'function' ? snapItemTier(tier) : tier;
  const pool = POTION_DEFS.filter(d => d.cat === 'buff' && itemTier(d) === snapped
    && !d.recruitPct && !d.mp && !d.permaAll && POTION_BY_ID[d.id]);
  /* 2026-08-23 — 먼저 뽑힌 종류가 보유 상한이면 다른 빈 종류가 있어도 확정 보상이
   * 사라졌다. 실패한 종류만 후보에서 빼고, 실제로 하나 들어갈 때까지 다시 고른다. */
  while (pool.length) {
    const d = rand(pool);
    pool.splice(pool.indexOf(d), 1);
    if (addPotion(d.id, 1) < 1) continue;
    const icon = d.icon || '🧪';
    if (pos && typeof floatText === 'function') floatText(pos, `${icon} ${d.name}!`, true);
    log(`${icon} ${sourceLabel} — ${d.name} 획득`, 't-win');
    if (typeof renderInventory === 'function') renderInventory();
    if (typeof playEtcSound === 'function') playEtcSound('itemGet');
    return true;
  }
  return false;
}
/* 2026-08-23 — 공력은 스킬 넷이 모두 쓰는 핵심 자원인데 보급이 상점과 시작 지급뿐이었다.
 * 버프템 추첨에 섞으면 확률이 후보 수만큼 희석되므로 등급별 물약을 전용 굴림으로 준다. */
const MP_POTION_BY_TIER = { 1: 'mp_potion_s', 3: 'mp_potion_m', 6: 'mp_potion_l' };
function grantMpPotion(pos, tier, sourceLabel, rate = 1, roll = Math.random()) {
  if (roll >= Math.max(0, Math.min(1, rate))) return false;
  if (typeof addPotion !== 'function') return false;
  const snapped = typeof snapItemTier === 'function' ? snapItemTier(tier) : tier;
  const id = MP_POTION_BY_TIER[snapped] || MP_POTION_BY_TIER[1];
  const d = typeof POTION_BY_ID === 'object' ? POTION_BY_ID[id] : null;
  if (!d || addPotion(id, 1) < 1) {
    if (d && typeof potionCount === 'function' && typeof TIMED_ITEMS === 'object' && TIMED_ITEMS[id]
        && potionCount(TIMED_ITEMS[id]) > 0) {
      log(`🧪 ${d.name}을(를) 더 들 수 없습니다 (소지 상한 ${d.hold}개) — 먼저 쓰세요`, 't-info');
    }
    return false;
  }
  const icon = d.icon || '🧪';
  if (pos && typeof floatText === 'function') floatText(pos, `${icon} ${d.name}!`, true);
  log(`${icon} ${sourceLabel} — ${d.name} 획득`, 't-win');
  if (typeof renderInventory === 'function') renderInventory();
  if (typeof playEtcSound === 'function') playEtcSound('itemGet');
  return true;
}
/** 2026-08-23 — 등급표가 없는 부대·성 전리품을 우두머리 굴림과 같은 세 단계로 고른다. */
function squadDropTier(roll = Math.random()) {
  const t6 = Math.max(0, Math.min(1,
    typeof TUNE === 'object' ? (TUNE.SQUAD_BUFF_T6_RATE ?? 0.05) : 0.05));
  const t3 = Math.max(0, Math.min(1 - t6,
    typeof TUNE === 'object' ? (TUNE.SQUAD_BUFF_T3_RATE ?? 0.25) : 0.25));
  if (roll < t6) return 6;
  if (roll < t6 + t3) return 3;
  return 1;
}

const MED_BUFF = TUNE.MED_BUFF;   // 봇짐 공/방 버프 지속(게임초)
const MED_BONUS = TUNE.MED_BONUS; // 봇짐 공/방 보너스 (치료소 연구와 **별개**)
const COIN_GOLD = TUNE.COIN_GOLD;             // 동전 획득 시 소지금
const ITEM_SPAWN_INTERVAL = TUNE.ITEM_SPAWN_INTERVAL; // 생성 주기(게임초)
const ITEM_LIFETIME = TUNE.ITEM_LIFETIME;       // 소멸까지(게임초)
const ITEM_PICKUP_RADIUS = TUNE.ITEM_PICKUP_RADIUS;  // 자동 획득 반경(m)
const ITEM_COUNT = 3;            // 회당 생성 수 (각기 다른 구에 1개씩)
const ITEM_SPAWN_MIN = 300;      // 플레이어 기준 생성 최소 반경(m) — 근처에 떠서 보이게
const ITEM_SPAWN_MAX = 1600;     // 생성 최대 반경(m) — 대략 화면 안 (강남판: 좁은 맵이라 축소)
// [PNG 교체 지점] 아이템 아이콘 — ITEM_PNG에 경로를 넣으면 자동으로 <img>(PNG) 사용,
// 비어 있으면 이모지 폴백. 예: const ITEM_PNG = { coin: 'img/coin.png', ... }
const ITEM_PNG = { coin: '', med: '' };
function itemIconHTML(type) {
  // 동전·봇짐은 coin_pack.png(좌=동전·우=봇짐) 크롭 사용, 그 외는 이모지/PNG 폴백
  if (type === 'coin' || type === 'med') return `<div class="item-sprite is-${type}"></div>`;
  const png = ITEM_PNG[type];
  return png ? `<img class="item-icon" src="${png}" alt="${ITEM_TYPES[type].name}">`
             : `<span class="item-icon">${ITEM_TYPES[type].icon}</span>`;
}

/* ---------- 훈련도감 — 각 구 구립운동장, 머물면 방어력 +30% ---------- */
const TRAIN_RADIUS = 160;       // 훈련도감 판정 반경(m)
const TRAIN_DWELL = TUNE.TRAIN_DWELL;         // 버프 발동 주둔 시간(게임초)
const TRAIN_BUFF = TUNE.TRAIN_BUFF;         // 방어 버프 지속(게임초)
/* 실제 운동장 좌표 — OSM Overpass(leisure=stadium|track|pitch|sports_centre) 실측 후
 * 구 경계 판정. 선정 우선순위: 구립·공공 운동장 > 대학 운동장 > 고교 운동장, 넓을수록 우대
 * (넓은 운동장일수록 지도에서 눈에 잘 띈다). { 좌표, 실제 시설명(툴팁용) } */
const TRAIN_POS = {
  // 진영당 1곳 — 소속 동 폴리곤 검증 완료. ⚠ 학교·기관 실명은 적지 않는다(위 DEPOT_NAMES 주석)
  '서초동':   { pos: [127.01670, 37.49065], name: '학교 운동장' },   // 반포
  '압구정동': { pos: [127.0338, 37.5296],   name: '학교 운동장' },   // 압구정
  '잠실동':   { pos: [127.07360, 37.51512], name: '종합운동장' },    // 잠실
  '대치동':   { pos: [127.06821, 37.50318], name: '체육공원' },      // 대치
};
function trainPos(gu) {
  return TRAIN_POS[gu] ? TRAIN_POS[gu].pos.slice() : offsetPoint(GU_OFFICE[gu], 900, 315);
}
function trainPlace(gu) { return TRAIN_POS[gu] ? TRAIN_POS[gu].name : '구립운동장'; } // 툴팁용 실제 시설명

/* ---------- 치료소 (각 구 종합병원) — 부상병 일괄치료 + 공/방 +10% ---------- */
const CLINIC_RADIUS = 160;      // 치료소 판정 반경(m)
const CLINIC_DWELL = 10;        // 버프 발동 주둔 시간(게임초)
const CLINIC_BUFF = TUNE.CLINIC_BUFF;        // 공/방 버프 지속(게임초)

/* ==================== 거점 건물 연구 (2026-08-05) ====================
 * 학당(ACADEMY_RESEARCH)과 **같은 계약**이다: 연구는 플레이어에게 쌓이고(player[key]),
 * 건물은 '여기서 시작할 수 있다' 는 문일 뿐이다. 그래서 서울판 병참 25곳을 따로 연구할
 * 일이 없고, 동을 적에게 뺏겨도 투자가 날아가지 않는다.
 * ⚠ 학당과 다른 점 둘 —
 *   1) 학당은 bonusKey 에 '누적 비율' 을 넣지만 여기는 **레벨(0~3)** 을 넣는다. 값이 등차가
 *      아니라서(3 → 3.5 → 4 → 5%) 비율 누적으로는 표현이 안 된다.
 *   2) 학당 효과는 항상 켜져 있지만 이 연구는 **버프를 세게 만들 뿐**이다 — 받으려면 여전히
 *      건물에 가야 한다. 그 조건이 BUILDING_MODE 다.
 * vals 가 함수인 이유: 병기수선은 모드에 따라 올리는 것이 달라진다(지속시간·반경·이속). */
const BUILDING_MODE_NAMES = ['지속형', '범위형', '영구형'];
function buildingMode() { return Math.max(0, Math.min(2, Math.round(TUNE.BUILDING_MODE || 0))); }
// ⚠ 이름을 pct 로 두지 말 것 — hud/squad/sites 가 지역변수 pctOf(숫자)를 쓰고 있어
//   그 함수 안에서 조용히 가려진다(2026-08-05 TypeError 로 실측).
const pctOf = v => `${(v * 100).toFixed(1).replace(/\.0$/, '')}%`;
const BUILDING_RESEARCH = {
  depot: { name: '풀매수창고', icon: '📦', tracks: {
    supply: { name: '신속보급', icon: '📦', stat: '병력', key: 'depotSupplyLv',
      vals: () => [TUNE.DEPOT_MUL, TUNE.DEPOT_MUL_1, TUNE.DEPOT_MUL_2, TUNE.DEPOT_MUL_3],
      fmt: v => `×${(+v).toFixed(2)}` },
    armor: { name: '갑옷수선', icon: '🛡', stat: '방어', key: 'depotArmorLv',
      vals: () => [TUNE.DEPOT_DEF_BONUS, TUNE.DEPOT_DEF_1, TUNE.DEPOT_DEF_2, TUNE.DEPOT_DEF_3],
      fmt: v => `+${pctOf(v)}` },
    // 모드가 바뀌면 이 트랙이 올리는 대상도 바뀐다 — 안 그러면 지속형이 아닐 때 60냥이 헛된다
    upkeep: { name: '병기수선', icon: '🔧', key: 'depotUpkeepLv',
      get stat() { return ['지속시간', '효과 반경', '이동속도'][buildingMode()]; },
      vals: () => [
        [TUNE.DEPOT_BUFF, TUNE.DEPOT_BUFF_1, TUNE.DEPOT_BUFF_2, TUNE.DEPOT_BUFF_3],
        [TUNE.DEPOT_RADIUS, TUNE.DEPOT_RADIUS_1, TUNE.DEPOT_RADIUS_2, TUNE.DEPOT_RADIUS_3],
        [0, TUNE.DEPOT_SPD_1, TUNE.DEPOT_SPD_2, TUNE.DEPOT_SPD_3],
      ][buildingMode()],
      fmt(v) { return [`${Math.round(v / 6) / 10}분`, `${Math.round(v)}m`, `+${pctOf(v)}`][buildingMode()]; } },
  } },
  train: { name: '훈련도감', icon: '🏟', tracks: {
    stamina: { name: '체력강화', icon: '💪', stat: '방어', key: 'trainDefLv',
      vals: () => [TUNE.TRAIN_DEF_BONUS, TUNE.TRAIN_DEF_1, TUNE.TRAIN_DEF_2, TUNE.TRAIN_DEF_3],
      fmt: v => `+${pctOf(v)}` },
    combat: { name: '전투훈련', icon: '⚔️', stat: '공격', key: 'trainAtkLv',
      vals: () => [TUNE.TRAIN_ATK_BONUS, TUNE.TRAIN_ATK_1, TUNE.TRAIN_ATK_2, TUNE.TRAIN_ATK_3],
      fmt: v => `+${pctOf(v)}` },
    tactics: { name: '진법훈련', icon: '📐', stat: '치명타 확률', key: 'trainCritLv',
      note: '치명타 상한을 넘는 유일한 길',
      vals: () => [TUNE.TRAIN_CRIT, TUNE.TRAIN_CRIT_1, TUNE.TRAIN_CRIT_2, TUNE.TRAIN_CRIT_3],
      fmt: v => `+${pctOf(v)}p` },
  } },
  clinic: { name: '본전치료소', icon: '🏥', tracks: {
    // 단계가 하나뿐인 트랙 — 해금이라 2·3단계가 없다. max 로 표에 명시한다(화면이 이걸 읽는다)
    tonic: { name: '탕약연구', icon: '🏥', stat: '탕약 복용', key: 'clinicTonicLv', max: 1,
      note: '어디서든 부상병을 즉시 일괄 치료하는 버튼이 생긴다',
      vals: () => [0, 1], fmt: v => (v ? '해금' : '잠김') },
    herb: { name: '약재강화', icon: '🌿', stat: '탕약 복용비', key: 'clinicHerbLv',
      vals: () => [TUNE.TONIC_COST, TUNE.TONIC_COST_1, TUNE.TONIC_COST_2, TUNE.TONIC_COST_3],
      fmt: v => `${v}냥` },
    book: { name: '의서보급', icon: '📖', stat: '공/방', key: 'clinicAdLv',
      vals: () => [TUNE.CLINIC_BONUS, TUNE.CLINIC_AD_1, TUNE.CLINIC_AD_2, TUNE.CLINIC_AD_3],
      fmt: v => `+${pctOf(v)}` },
  } },
};
function bTrack(b, t) { return BUILDING_RESEARCH[b].tracks[t]; }
function bMax(b, t) { return bTrack(b, t).max || 3; }
/** 지금 이 트랙의 연구 단계 (0 = 미연구) */
function bLv(b, t) { return player ? Math.min(player[bTrack(b, t).key] || 0, bMax(b, t)) : 0; }
/** 지금 이 트랙이 내는 **실제로 쓰이는 값** — 레벨을 반영한다 */
function bVal(b, t) { const v = bTrack(b, t).vals(); return v[Math.min(bLv(b, t), v.length - 1)]; }
/** 연구 1회 비용 — 올리려는 단계(1~3)의 값 */
function bCost(lv) { return [TUNE.RESEARCH_COST_1, TUNE.RESEARCH_COST_2, TUNE.RESEARCH_COST_3][lv - 1] || 0; }
/** 건물 판정 반경 — 범위형에서는 병참만 병기수선으로 넓어진다 */
function buildingRadius(kind) {
  if (kind === 'train') return TRAIN_RADIUS;
  if (kind === 'clinic') return CLINIC_RADIUS;
  return buildingMode() === 1 ? bVal('depot', 'upkeep') : TUNE.DEPOT_RADIUS;
}
/** 탕약 복용 1회 비용(냥) — 약재강화가 깎는다 */
function tonicCost() { return bVal('clinic', 'herb'); }
function tonicUnlocked() { return bLv('clinic', 'tonic') >= 1; }
// 각 구 상급종합병원(없으면 대표 종합병원) 실제 위치 { 좌표, 병원명(툴팁 참고용) }
// 라벨은 병원명이 아니라 'OO성 본전치료소'로 표기
/* 좌표 전량 OSM Overpass(amenity=hospital) 실측 → 구 경계 판정으로 교차검증 (2026-07-24).
 * 상급종합병원이 있는 구는 그 병원, 없는 구는 실제 대표 종합병원을 사용한다. */
/* 좌표는 실측값(상급종합병원 3곳 + 압구정 유일 병원) — 소속 동 폴리곤 검증 완료.
 * ⚠ **병원 실명도 적지 않는다**(2026-08-07 DEPOT_NAMES 와 함께 일괄 제거).
 *   병원명에는 재단·기업명이 그대로 들어가 있어 병참기지와 같은 위험이다.
 *   화면에 나가는 것은 업종을 가리키는 일반명사뿐이다. */
const CLINIC_POS = {
  '반포동': { pos: [127.00545, 37.50027], name: '종합병원' }, // 반포
  '일원동': { pos: [127.08629, 37.48861], name: '종합병원' }, // 대치
  '풍납동': { pos: [127.10961, 37.52648], name: '종합병원' }, // 잠실
  '청담동': { pos: [127.04568, 37.52070], name: '병원' },     // 압구정 (진영 유일 병원 — 5개 동에 상급종합병원 부재)
};
function clinicPos(gu) { return CLINIC_POS[gu] ? CLINIC_POS[gu].pos.slice() : offsetPoint(GU_OFFICE[gu], 450, 135); }
function clinicName(gu) { return guShort(gu) + '성 본전치료소'; } // 예: 동작성 본전치료소, 중구성 본전치료소
function clinicHospital(gu) { return CLINIC_POS[gu] ? CLINIC_POS[gu].name : ''; } // 툴팁 참고용 병원명

/* ---------- 구청 수비대 — 각 구청을 지키는 상비군 ---------- */
// ⚠ 수비대 '수'는 상수가 아니다 — 성급이 정한다(territory.js spawnGarrison:
//   ★3+ 6 · ★2 4 · ★1 2 · 동맹성 1). 옛 GARRISON_PER_GU 는 그걸 모른 채 6 으로 굳어 있어
//   admin 노브와 재편성 로그가 둘 다 거짓말했다 — 2026-08-07 제거.
const GARRISON_TROOPS = TUNE.GARRISON_TROOPS;   // 수비대 병력
const GARRISON_TROOPS_MINOR = TUNE.GARRISON_TROOPS_MINOR; // 1★ 동 소규모 수비대 병력
const GARRISON_RESPAWN = TUNE.GARRISON_RESPAWN; // 전멸 후 리스폰 대기(게임초)

/* ---------- 무역상 (디아블로식 상점) — 각 구 최대 지하철역 ---------- */
const TRADE_ICON = '🏪';         // [아이콘 교체 지점] 무역지점 아이콘
const TRADE_RADIUS = TUNE.TRADE_RADIUS;        // 상점 이용 가능 반경(m) — 클수록 열기 쉬움
const TRADE_TIER = 2;                          // 무역상이 파는 무기 등급 — 2등급 죽(竹) 셋트
// 상점 표기: '종로3가역' → '종로3가중개무역상' (라벨·툴팁·상점창 일괄)
/* 2026-08-25 — 긴 역 이름은 표기만 줄이고 위치를 알려 주는 실제 역명은 보존한다. */
const TRADE_SHORT = { '압구정로데오역': '압구정' };
function tradeName(stName) { return (TRADE_SHORT[stName] || stName.replace(/역$/, '')) + '중개무역상'; }
const START_GOLD = TUNE.START_GOLD;           // 시작 소지금(냥)
const pctUp = (mul) => `+${Math.round((mul - 1) * 100)}%`; // 배수 → "+22%" 표기
const TRADE_STATIONS = {
  // 진영당 1곳 — 소속 동 폴리곤 검증 완료
  '서초동': { name: '교대역',         pos: [127.0139, 37.4934] },   // 반포
  '신사동': { name: '압구정로데오역', pos: [127.0403, 37.5273] },   // 압구정
  '잠실동': { name: '잠실새내역',     pos: [127.08618, 37.51137] }, // 잠실
  '역삼동': { name: '강남역',         pos: [127.0286, 37.4985] },   // 대치
};
/* ---------- 던전 B1 — 표가 층·문·벽의 단일 출처다 ---------- */
const DUNGEON_GATES = {
  /* 2026-08-25 — 이름은 밈으로 바꾸되 실제 지명은 place로 남긴다. */
  // 2026-08-20: 반포성 대비 기존 3.89km의 60% 지점으로 당겨 서초동 공원권에 둔다.
  wei: { kingdom: 'wei', name: '역세의 권 던전', place: '서리풀공원', gu: '서초동', pos: [127.002916, 37.483792], exitBearing: 225 },
  wu:  { kingdom: 'wu',  name: '수변의 권 던전', place: '선정릉', gu: '삼성동', pos: [127.04500, 37.50900], exitBearing: 0 },
  shu: { kingdom: 'shu', name: '의세의 권 던전', place: '성내유수지', gu: '방이동', pos: [127.11997, 37.52688], exitBearing: 90 },
  jin: { kingdom: 'jin', name: '학세의 권 던전', place: '대모산', gu: '일원동', pos: [127.08150, 37.47980], exitBearing: 180 },
};
/* 지하던전 내부 지도의 지리 좌표. 옛 코드는 지상 문 넷의 평균이라 문 하나만 옮겨도
 * 내부가 따라 움직였다(2026-08-21 실측 337m). 지금 값을 숫자로 굳힌다 — 이 값은
 * 문 넷이 잠실역 근처에 있던 시절의 평균이고, 내부 배치는 여기 기준으로 잡혀 있다. */
const DUNGEON_B1_ANCHOR = [127.061604, 37.496898];
const DUNGEON_B1_CENTER = DUNGEON_B1_ANCHOR;
const DUNGEON_B1_BBOX = {
  west: DUNGEON_B1_CENTER[0] - 0.00408, east: DUNGEON_B1_CENTER[0] + 0.00408,
  north: DUNGEON_B1_CENTER[1] + 0.00169, south: DUNGEON_B1_CENTER[1] - 0.00169,
};
const DUNGEON_B1_IMAGE_SIZE = { w: 2400, h: 1254 };
function dungeonFloorPoint(floor, px) {
  const size = floor.imageSize;
  return [
    floor.bbox.west + (floor.bbox.east - floor.bbox.west) * px[0] / size.w,
    floor.bbox.north + (floor.bbox.south - floor.bbox.north) * px[1] / size.h,
  ];
}
function dungeonWallRect(bbox, rect, imageSize = DUNGEON_B1_IMAGE_SIZE) {
  const floor = { bbox, imageSize };
  const [x0, y0, x1, y1] = rect;
  const r = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]
    .map(p => dungeonFloorPoint(floor, p));
  return { r, x0: r[0][0], x1: r[1][0], y0: r[2][1], y1: r[0][1] };
}
/* 2026-08-19 — 매우 얇은 선 대신 실제 이미지의 석벽 두께를 사각 링으로 옮겼다.
 * 문틈은 비워 두어 네 방향 방과 중앙 광장이 하나의 경로로 연결된다. */
const DUNGEON_B1_WALL_RECTS = [
  [0, 0, 2400, 45], [0, 1209, 2400, 1254], [0, 0, 45, 1254], [2355, 0, 2400, 1254],
  [515, 90, 820, 125], [515, 90, 555, 335], [780, 90, 820, 335],
  [515, 330, 625, 370], [715, 330, 820, 370], [575, 330, 625, 490], [715, 330, 765, 490],
  [865, 205, 1535, 250], [865, 205, 910, 485], [1490, 205, 1535, 485],
  [1580, 90, 1885, 125], [1580, 90, 1620, 335], [1845, 90, 1885, 335],
  [1580, 330, 1685, 370], [1775, 330, 1885, 370], [1635, 330, 1685, 490], [1775, 330, 1825, 490],
  [85, 760, 370, 805], [450, 760, 505, 1145], [85, 760, 125, 1145], [85, 1100, 505, 1145],
  [690, 760, 805, 805], [900, 760, 1120, 805], [690, 760, 735, 1145], [1075, 760, 1120, 1145], [690, 1100, 1120, 1145],
  [1420, 760, 1515, 805], [1610, 760, 1820, 805], [1420, 760, 1465, 1145], [1775, 760, 1820, 1145], [1420, 1100, 1820, 1145],
  [1900, 760, 1980, 805], [2070, 760, 2315, 805], [1900, 760, 1945, 1145], [2270, 760, 2315, 1145], [1900, 1100, 2315, 1145],
];
const DUNGEON_B2_IMAGE_SIZE = { w: 1672, h: 941 };
/* 2026-08-21 — B2는 그림 비율이 B1과 달라 B1의 픽셀당 경위도를 물려 물리 스케일을 맞춘다. */
const DUNGEON_B2_BBOX = (() => {
  const pxLng = (DUNGEON_B1_BBOX.east - DUNGEON_B1_BBOX.west) / DUNGEON_B1_IMAGE_SIZE.w;
  const pxLat = (DUNGEON_B1_BBOX.north - DUNGEON_B1_BBOX.south) / DUNGEON_B1_IMAGE_SIZE.h;
  const halfW = pxLng * DUNGEON_B2_IMAGE_SIZE.w / 2;
  const halfH = pxLat * DUNGEON_B2_IMAGE_SIZE.h / 2;
  return {
    west: DUNGEON_B1_CENTER[0] - halfW, east: DUNGEON_B1_CENTER[0] + halfW,
    north: DUNGEON_B1_CENTER[1] + halfH, south: DUNGEON_B1_CENTER[1] - halfH,
  };
})();
/* 2026-08-21 — 실제 B2 그림의 약 35px 석벽 띠를 사각형으로 옮겼다.
 * 계단 아치와 중앙 우물은 밟을 수 있게 비우고 네 방과 중앙 광장의 연결 통로도 막지 않는다. */
const DUNGEON_B2_WALL_RECTS = [
  [565, 40, 1107, 75],
  [565, 40, 600, 205], [565, 200, 635, 235], [600, 200, 635, 290],
  [1072, 40, 1107, 205], [1037, 200, 1107, 235], [1037, 200, 1072, 290],

  [115, 85, 405, 120], [115, 85, 150, 350], [370, 85, 405, 275],
  [370, 260, 600, 295], [470, 270, 505, 405], [115, 330, 300, 365], [295, 330, 330, 570],
  [1267, 85, 1557, 120], [1522, 85, 1557, 350], [1267, 85, 1302, 275],
  [1072, 260, 1302, 295], [1167, 270, 1202, 405], [1372, 330, 1557, 365], [1342, 330, 1377, 570],

  [115, 555, 330, 590], [115, 555, 150, 825], [370, 680, 405, 825],
  [370, 605, 600, 640], [470, 500, 505, 605], [115, 805, 405, 840],
  [595, 605, 630, 710], [565, 675, 630, 710], [565, 675, 600, 865],
  [1342, 555, 1557, 590], [1522, 555, 1557, 825], [1267, 680, 1302, 825],
  [1072, 605, 1302, 640], [1167, 500, 1202, 605], [1267, 805, 1557, 840],
  [1042, 605, 1077, 710], [1042, 675, 1107, 710], [1072, 675, 1107, 865],
  [565, 850, 1107, 885],
];
/* ---------- 탑던전 — 지하던전과 별개의 1국 던전 (2026-08-21) ----------
 * 입구별 이름은 TOWER_SPOTS가, 공용 층 이름은 TOWER_NAME이 맡는다.
 * ⚠ 이 입구는 DUNGEON_GATES 에 넣지 않는다 — 그 표는 B1 중심 좌표의 출처다.
 * 2026-08-21 — 사용자가 지정한 실제 랜드마크에 둔다. */
const TOWER_SPOTS = {
  wei: { gu: '서초동', name: '덕상의 탑', pos: [127.03271, 37.48365] },
  wu:  { gu: '논현동', name: '급매의 탑', pos: [127.02526, 37.51558] },
  shu: { gu: '오금동', name: '손절의 탑', pos: [127.13027, 37.50216] },
  jin: { gu: '수서동', name: '선행의 탑', pos: [127.08888, 37.48364] },
};
/* 2026-08-25 — 던전·탑 주변을 시계방향으로 이어 외곽 순찰이 강남을 가로지르지 않게 한다. */
const OUTSKIRT_RING = Object.freeze([
  { key: 'gate_shu',  pos: DUNGEON_GATES.shu.pos },
  { key: 'tower_shu', pos: TOWER_SPOTS.shu.pos },
  { key: 'tower_jin', pos: TOWER_SPOTS.jin.pos },
  { key: 'gate_jin',  pos: DUNGEON_GATES.jin.pos },
  { key: 'tower_wei', pos: TOWER_SPOTS.wei.pos },
  { key: 'gate_wei',  pos: DUNGEON_GATES.wei.pos },
  { key: 'tower_wu',  pos: TOWER_SPOTS.wu.pos },
  { key: 'gate_wu',   pos: DUNGEON_GATES.wu.pos },
]);
const OUTSKIRT_RING_POS = Object.freeze(Object.fromEntries(
  OUTSKIRT_RING.map(a => [a.key, a.pos])));
/* 2026-08-25 — 진영별 입구 이름과 별개로 공용 층 라벨은 유지한다. */
const TOWER_NAME = '탑던전';
/* 2026-08-21 — 네 국에 하나씩 세우되 같은 T1으로 들어간다. 탑은 나라 시설이
 * 아니므로 kingdom은 null로 두어 금색 중립 테두리를 유지한다. */
const TOWER_GATES = Object.fromEntries(Object.entries(TOWER_SPOTS).map(([k, spot]) => [k, {
  key: `tower_${k}`, kingdom: null, floorKey: 'T1',
  name: `${spot.name} 입구`, exitBearing: 270,
  art: 'img/dungeon/top_entry.webp',
  icon: '🗼', landmark: true,
  place: spot.gu, gu: spot.gu, pos: spot.pos.slice(),
}]));
/** 내 국의 탑 — 시작·엔딩 안내가 어느 동을 말할지 고를 때 쓴다. */
function towerGateOf(k) { return TOWER_GATES[k] || TOWER_GATES.shu; }
const DUNGEON_ENTRANCES = {
  ...DUNGEON_GATES,
  ...Object.fromEntries(Object.keys(TOWER_GATES).map(k => [`tower_${k}`, TOWER_GATES[k]])),
};
const TOWER_T1_IMAGE_SIZE = { w: 1124, h: 1110 };
/* 던전 내부 지도가 놓이는 지리 좌표. 지상 어디든 상관없지만 고정이어야 한다.
 * 2026-08-21 — 입구가 실제 랜드마크로 옮겨 가도 내부 배치가 따라 움직이면 안 되므로
 * 표를 참조하지 않고 숫자로 굳힌다(옛 TOWER_SPOTS.shu 값 그대로다). */
const TOWER_T1_ANCHOR = [127.09400, 37.51080];
const TOWER_T1_BBOX = (() => {
  const pxLng = (DUNGEON_B1_BBOX.east - DUNGEON_B1_BBOX.west) / DUNGEON_B1_IMAGE_SIZE.w;
  const pxLat = (DUNGEON_B1_BBOX.north - DUNGEON_B1_BBOX.south) / DUNGEON_B1_IMAGE_SIZE.h;
  const halfW = pxLng * TOWER_T1_IMAGE_SIZE.w / 2;
  const halfH = pxLat * TOWER_T1_IMAGE_SIZE.h / 2;
  return {
    west: TOWER_T1_ANCHOR[0] - halfW, east: TOWER_T1_ANCHOR[0] + halfW,
    north: TOWER_T1_ANCHOR[1] + halfH, south: TOWER_T1_ANCHOR[1] - halfH,
  };
})();
/* 원형 광장을 사각형으로 팔각 근사한 것이다. 바깥 네 띠 + 모서리 네 덩이.
 * 걸을 수 있는 곳은 대략 x 190~960 · y 400~1000 px = 231m x 180m. */
const TOWER_T1_WALL_RECTS = [
  [0, 0, 1124, 400], [0, 1000, 1124, 1110], [0, 0, 190, 1110], [960, 0, 1124, 1110],
  [190, 400, 320, 530], [830, 400, 960, 530], [190, 870, 320, 1000], [830, 870, 960, 1000],
];
const DUNGEON_FLOORS = {
  B1: {
    no: 1, label: '지하 1층', image: 'img/dungeon/d_map.webp', imageSize: DUNGEON_B1_IMAGE_SIZE,
    bbox: DUNGEON_B1_BBOX,
    walls: DUNGEON_B1_WALL_RECTS.map(r => dungeonWallRect(DUNGEON_B1_BBOX, r)),
    fixedZoom: () => TUNE.DUNGEON_FIXED_ZOOM,
    rewardTier: 5, stairsPx: [1200, 650], downTo: 'B2',
    entryPx: { wei: [250, 525], wu: [2150, 525], shu: [1850, 925], jin: [600, 925] },
    mobs: [
      { key: 'gangsi', spots: [[420, 640], [990, 340]] },
      { key: 'skeleton', spots: [[1980, 640], [1410, 340]] },
      { key: 'dokkaebi', spots: [[820, 930]] },
    ],
    expeditionPx: [[1040, 620], [1200, 510], [1360, 620]],
  },
  B2: {
    no: 2, label: '지하 2층', image: 'img/dungeon/d_map_2F.webp',
    imageSize: DUNGEON_B2_IMAGE_SIZE, bbox: DUNGEON_B2_BBOX,
    walls: DUNGEON_B2_WALL_RECTS.map(r => dungeonWallRect(DUNGEON_B2_BBOX, r, DUNGEON_B2_IMAGE_SIZE)),
    fixedZoom: () => TUNE.DUNGEON_FIXED_ZOOM,
    upTo: 'B1', upStairsPx: [836, 150], arrivalPx: [836, 250], stairsPx: [836, 718],
    downTo: 'B3',
    mobs: [
      { key: 'gangsi', spots: [[255, 220], [255, 720]] },
      { key: 'skeleton', spots: [[1420, 220], [1420, 720]] },
      /* 2026-08-23 — 새 도깨비. 지하 지도의 빈 바닥에서 벽 밖·기존 배치 60m 밖으로 실측한 자리다. */
      { key: 'dokkaebi_earth', spots: [[460, 320], [1020, 340]] },
    ],
    mobPowerMul: 1.3,
    expeditionPx: [],
  },
  B3: {
    no: 3, label: '지하 3층', image: 'img/dungeon/d_map_2F.webp',
    imageSize: DUNGEON_B2_IMAGE_SIZE, bbox: DUNGEON_B2_BBOX,
    walls: DUNGEON_B2_WALL_RECTS.map(r => dungeonWallRect(DUNGEON_B2_BBOX, r, DUNGEON_B2_IMAGE_SIZE)),
    fixedZoom: () => TUNE.DUNGEON_FIXED_ZOOM,
    /* 2026-08-23 — 재사용 지도의 실제 계단 그림과 같은 자리를 써 빈 방 안내표를 없앤다. */
    upTo: 'B2', upStairsPx: [836, 150], arrivalPx: [836, 250], stairsPx: [836, 718],
    downTo: 'B4',
    mobs: [
      { key: 'gangsi', spots: [[590, 250], [1040, 700]] },
      { key: 'skeleton', spots: [[430, 600], [1030, 200], [1240, 480]] },
      { key: 'dokkaebi_pot', spots: [[700, 440], [1000, 480]] },
    ],
    mobPowerMul: TUNE.DUNGEON_B3_POWER_MUL,
    expeditionPx: [],
  },
  B4: {
    no: 4, label: '지하 4층', image: 'img/dungeon/d_map_2F.webp',
    imageSize: DUNGEON_B2_IMAGE_SIZE, bbox: DUNGEON_B2_BBOX,
    walls: DUNGEON_B2_WALL_RECTS.map(r => dungeonWallRect(DUNGEON_B2_BBOX, r, DUNGEON_B2_IMAGE_SIZE)),
    fixedZoom: () => TUNE.DUNGEON_FIXED_ZOOM,
    /* 2026-08-23 — 최심층 복귀 안내표도 재사용 지도의 실제 위층 계단에 맞춘다. */
    upTo: 'B3', upStairsPx: [836, 150], arrivalPx: [836, 250],
    mobs: [
      { key: 'gangsi', spots: [[300, 300], [300, 680]] },
      { key: 'dokkaebi_ice', spots: [[640, 200], [760, 760]] },
      { key: 'dokkaebi_general', spots: [[1150, 480]] },
      { key: 'skeleton', spots: [[540, 480], [1030, 300]] },
    ],
    mobPowerMul: TUNE.DUNGEON_B4_POWER_MUL,
    /* 2026-08-24 — 최종 층 몹은 전투 수치와 별개로 크게 그려 위압감을 준다. */
    mobScale: 1.8,
    clearNeedsMobs: true,
    expeditionPx: [[760, 480]], expeditionCount: 1,
    topDrop: true, goldBox: 'black', goldBoxPx: [836, 700],   // 2026-08-26 — 지하 최심부 검은 상자
  },
  T1: {
    no: 1, label: '탑던전 1층', image: 'img/dungeon/t_map.webp',
    imageSize: TOWER_T1_IMAGE_SIZE, bbox: TOWER_T1_BBOX,
    walls: TOWER_T1_WALL_RECTS.map(r => dungeonWallRect(TOWER_T1_BBOX, r, TOWER_T1_IMAGE_SIZE)),
    fixedZoom: () => TUNE.DUNGEON_FIXED_ZOOM,
    /* 어느 국 입구로 들어와도 성문 앞 같은 계단 아래에서 시작한다. */
    entryPx: { tower_wei: [660, 430], tower_wu: [660, 430], tower_shu: [660, 430], tower_jin: [660, 430] },
    /* 2026-08-22 — 오른쪽 위 계단을 T2에 연결하고 upward 표시는 탑의 상승 방향을 유지한다. */
    stairsPx: [900, 540], upward: true, downTo: 'T2',
    mobs: [
      /* 2026-08-21 — 던전용 도깨비 일곱을 벽 밖 광장 둘레에 최소 60m 간격으로 펼친다. */
      { key: 'dokkaebi', spots: [[270, 600], [270, 850], [575, 965], [880, 850], [880, 600], [430, 450]] },
      { key: 'dokkaebi', spots: [[580, 690]] },
    ],
    mobPowerMul: TUNE.TOWER_MOB_POWER_MUL,
    clearNeedsMobs: true,
    /* 도깨비에게 납치돼 세뇌된 병사들. 한 국만 나온다. */
    expeditionKingdom: 'jin', expeditionNameFmt: k => `세뇌된 ${k}군`,
    expeditionStrengthMul: TUNE.TOWER_EXPEDITION_STRENGTH_MUL,
    expeditionCount: TUNE.TOWER_EXPEDITION_COUNT,
    expeditionPx: [[350, 700], [790, 700], [570, 880]],
  },
  T2: {
    no: 2, label: '탑던전 2층', image: 'img/dungeon/t_map.webp',
    imageSize: TOWER_T1_IMAGE_SIZE, bbox: TOWER_T1_BBOX,
    walls: TOWER_T1_WALL_RECTS.map(r => dungeonWallRect(TOWER_T1_BBOX, r, TOWER_T1_IMAGE_SIZE)),
    fixedZoom: () => TUNE.DUNGEON_FIXED_ZOOM,
    /* 2026-08-23 — 위·아래 안내표와 도착점을 탑 그림의 실제 계단과 열린 바닥에 맞춘다. */
    upTo: 'T1', upStairsPx: [900, 540], arrivalPx: [860, 660],
    stairsPx: [570, 635], upward: true, downTo: 'T3',
    mobs: [
      /* 2026-08-23 — 벽 밖의 열린 바닥 여섯 자리에 시트가 있는 도깨비만 배치한다. */
      { key: 'dokkaebi', spots: [[570, 950]] },
      { key: 'dokkaebi_ice', spots: [[330, 620], [700, 480]] },
      { key: 'dokkaebi_fat', spots: [[330, 860], [820, 860]] },
      { key: 'dokkaebi_pot', spots: [[470, 460]] },
    ],
    mobPowerMul: TUNE.TOWER_T2_POWER_MUL,
    /* 2026-08-22 — 통과층은 보상이 없어 전멸 조건을 두지 않고 다음 계단을 바로 유지한다. */
    expeditionPx: [],
  },
  T3: {
    no: 3, label: '탑던전 3층', image: 'img/dungeon/t_map.webp',
    imageSize: TOWER_T1_IMAGE_SIZE, bbox: TOWER_T1_BBOX,
    walls: TOWER_T1_WALL_RECTS.map(r => dungeonWallRect(TOWER_T1_BBOX, r, TOWER_T1_IMAGE_SIZE)),
    fixedZoom: () => TUNE.DUNGEON_FIXED_ZOOM,
    /* 2026-08-23 — 꼭대기 복귀 안내표와 도착점을 아래층의 실제 계단에 맞춘다. */
    upTo: 'T2', upStairsPx: [570, 635], arrivalPx: [470, 720],
    mobs: [
      { key: 'dokkaebi', spots: [[570, 950]], boss: true },
      /* 2026-08-23 — 꼭대기 여섯 자리는 시트가 있는 도깨비 종으로만 구성한다. */
      { key: 'dokkaebi_general', spots: [[300, 610]] },
      { key: 'dokkaebi_pot', spots: [[820, 620]] },
      { key: 'dokkaebi_sage', spots: [[370, 900], [740, 840]] },
      { key: 'dokkaebi_earth', spots: [[570, 430]] },
    ],
    mobPowerMul: TUNE.TOWER_T3_POWER_MUL,
    /* 2026-08-24 — 최종 층 몹은 전투 수치와 별개로 크게 그려 위압감을 준다. */
    mobScale: 1.8,
    clearNeedsMobs: true,
    /* 2026-08-22 — 탑 정체성을 유지하도록 꼭대기에도 T1과 같은 세뇌군 규칙을 쓴다. */
    expeditionKingdom: 'jin', expeditionNameFmt: k => `세뇌된 ${k}군`,
    expeditionStrengthMul: TUNE.TOWER_EXPEDITION_STRENGTH_MUL,
    expeditionCount: TUNE.TOWER_EXPEDITION_COUNT,
    expeditionPx: [[400, 700], [750, 700], [575, 860]],
    topDrop: true, goldBox: 'white', goldBoxPx: [560, 555],   // 2026-08-26 — 탑 꼭대기 흰 상자
  },
};
let dungeonProgressCache = null;
function dungeonProgressInvalidate() { dungeonProgressCache = null; }
function dungeonProgressRead() {
  if (dungeonProgressCache) return dungeonProgressCache;
  try { dungeonProgressCache = JSON.parse(localStorage.getItem('gangnamDungeon_v1') || '{}') || {}; }
  catch (_) { dungeonProgressCache = {}; }
  return dungeonProgressCache;
}
function dungeonRewardOpen(tier) {
  const progress = dungeonProgressRead();
  return Object.entries(DUNGEON_FLOORS).some(([key, floor]) => floor.rewardTier === tier && progress[key] === true);
}
/* ---------- 무기 8등급 셋트 (검 · 활 · 창) ----------
 * player.weaponTier(0~8) '등급'만 저장하고 이름은 병종에 따라 자동으로 고른다(0은 맨손).
 * 무기창고에서 병종을 바꿔도 등급이 유지되며, 사장되는 아이템이 생기지 않는다.
 * open:false = 판매처 미개방(추후 던전 보상 예정) — 표에는 있으나 상점에 뜨지 않는다.
 * 판매처: 2 무역상 · 3 국제상인 · 4 국제무역상 */
const WEAPON_ICON = { inf: '🗡️', arc: '🏹', spear: '🔱' }; // [아이콘 교체 지점]
const WEAPON_TIERS = [
  // 0 = 맨손 — 2026-08-22 사용자 지시로 연습용 시작 지급을 없앴다. 보정·판매 없음.
  { atk: 1.00, price: 0, open: false, inf: '맨손', arc: '맨손', spear: '맨손' },
  { atk: TUNE.WEAPON_T1_ATK, price: 0,                    open: true,  inf: '연습용 검',   arc: '연습용 활', spear: '연습용 창' },
  { atk: TUNE.WEAPON_T2_ATK, price: TUNE.WEAPON_T2_PRICE, open: true,  inf: '대나무단도', arc: '죽궁',      spear: '죽창' },
  { atk: TUNE.WEAPON_T3_ATK, price: TUNE.WEAPON_T3_PRICE, open: true,  inf: '골각검',     arc: '각궁',      spear: '뼈창' },
  { atk: TUNE.WEAPON_T4_ATK, price: TUNE.WEAPON_T4_PRICE, open: true,  inf: '청동검',     arc: '강화각궁',  spear: '청동모' },
  { atk: TUNE.WEAPON_T5_ATK, price: TUNE.WEAPON_T5_PRICE, get open() { return dungeonRewardOpen(5); }, inf: '철검', arc: '강화궁', spear: '철창' },
  { atk: TUNE.WEAPON_T6_ATK, price: TUNE.WEAPON_T6_PRICE, open: false, inf: '강철검',     arc: '복합궁',    spear: '강철극' },
  { atk: TUNE.WEAPON_T7_ATK, price: TUNE.WEAPON_T7_PRICE, open: false, inf: '제련검',     arc: '노궁',      spear: '제련화극' },
  { atk: TUNE.WEAPON_T8_ATK, price: TUNE.WEAPON_T8_PRICE, open: false, inf: '강화제련검', arc: '연노궁',    spear: '강화제련창' },
];
const WEAPON_MAX_TIER = WEAPON_TIERS.length - 1;
function weaponOf(tier) { return WEAPON_TIERS[tier] || WEAPON_TIERS[1]; }
function weaponNameOf(tier, type) { const w = weaponOf(tier); return w[type] || w.inf; }
// 등급 하나를 3병종 품목으로 펼친다 — 내 병종만 구매 가능(나머지는 '병종 불일치'로 흐리게)
function weaponItems(tier) {
  const w = weaponOf(tier);
  return ['inf', 'arc', 'spear'].map(t => ({
    id: `w${tier}_${t}`, tier, type: t, name: w[t], icon: WEAPON_ICON[t],
    desc: `${TYPES[t].name} 공격력 ${pctUp(w.atk)} · ${tier}등급`, price: w.price,
  }));
}

/* ---------- 국제상인 — 강남 4국 순환선을 도는 이동식 상점 ---------- */
const CARAVAN_RADIUS = 220;    // 상단 이용 반경(m) — 움직이므로 넉넉히
const CARAVAN_SPEED_MUL = TUNE.CARAVAN_SPEED_MUL; // 기본 행군 대비 배수 (걸어서 따라잡히게)
const CARAVAN_WAIT = 90;       // 유저가 클릭하면 기다려 주는 시간(게임초)
const CARAVAN_WAIT_RANGE = TUNE.CARAVAN_WAIT_RANGE; // 이 거리 안에서 부른 경우에만 정차(m)
const CARAVAN_TIER = 3;        // 국제상인이 파는 무기 등급 — 3등급 뼈(骨) 셋트

/* ---------- 국제무역상 — 진영 수도 1채, 4등급(청동) 셋트 ----------
 * 각 진영 중심지 인근의 실제 상권(OSM Overpass 실측 · 소속 법정동 폴리곤 검증 완료).
 * ⚠ 헌법: 아파트·상표 실명 금지 → 상가는 지역 일반명으로 표기한다.
 * 키는 '실제로 서 있는 동', k는 그 동을 가진 진영. 적진 국제무역상은 이용할 수 없다. */
const WORLD_ICON = '🐫';          // [아이콘 교체 지점] 아직 옛 공용 마차 스프라이트
const WORLD_TIER = 4;
const WORLD_RADIUS = TUNE.WORLD_RADIUS; // 이용 반경(m)
const WORLD_POST = {
  '잠원동': { pos: [127.00503, 37.50618], name: '고속터미널 지하상가', k: 'wei' }, // 반포
  '신사동': { pos: [127.02300, 37.52050], name: '가로수길 상점가',     k: 'wu'  }, // 압구정
  '잠실동': { pos: [127.08501, 37.50897], name: '잠실 새마을시장',     k: 'shu' }, // 잠실
  '대치동': { pos: [127.06405, 37.49597], name: '대치 종합상가',       k: 'jin' }, // 대치
};
/* 국제상인 순환로 — 4국을 골고루 도는 강남 대순환 (부모의 2호선 순환에 대응).
 * 구 버전은 2호선 강남 구간 왕복(잠실나루↔방배)이라 판 남쪽만 훑고 압구정 진영은 삼성동만
 * 스쳐, 북쪽 진영이 상단을 만나기 어려웠다. 4국 영토를 한 바퀴 도는 폐곡선으로 교체한다.
 * 진영별 3역씩 균등(반포·압구정·잠실·대치) — 괄호는 실측 검증한 소속 동(폴리곤 판정).
 * 시계방향: 북쪽 호(서→동) → 남쪽 호(동→서). 두 호가 위도대로 분리돼 자기교차가 없다.
 * initCaravan이 끝점→첫점을 이어 폐곡선으로 만들고, 상단 2대가 반대편에서 순환한다. */
const TRADE_LOOP = [
  // ── 북쪽 호 (서 → 동)
  [127.0050, 37.5051], // 고속터미널 (반포동 · 반포)
  [127.0195, 37.5161], // 신사       (잠원동 · 반포)
  [127.0285, 37.5262], // 압구정     (신사동 · 압구정)
  [127.0517, 37.5191], // 청담       (청담동 · 압구정)
  [127.0602, 37.5142], // 봉은사     (삼성동 · 압구정)
  [127.1127, 37.5175], // 몽촌토성   (신천동 · 잠실)
  // ── 남쪽 호 (동 → 서)
  [127.1260, 37.5086], // 방이       (방이동 · 잠실)
  [127.1186, 37.4925], // 가락시장   (가락동 · 잠실)
  [127.0632, 37.4945], // 대치       (대치동 · 대치)
  [127.0470, 37.4871], // 매봉       (도곡동 · 대치)
  [127.0363, 37.5017], // 역삼       (역삼동 · 대치)
  [127.0137, 37.4937], // 교대       (서초동 · 반포)
];

/* ---------- 나루터/나룻배 — 한강 수상 고속 이동 ---------- */
const DOCK_ICON = '⚓';        // 나루터 (로그 표기용 — 마커는 naru.png 스프라이트)
const FERRY_SPEED_MUL = TUNE.FERRY_SPEED_MUL;     // 나룻배 속도 = 기본 행군 대비 배수
const FERRY_CAPACITY = 5;      // 탑승 정원 (멀티 대비)
const DOCK_BOARD_RADIUS = 200; // 나루터 승선 대기 반경(m)
const FERRY_DOCK_RADIUS = 90;  // 배가 나루터에 정박 판정(m)
const FERRY_DWELL = TUNE.FERRY_DWELL;        // 각 나루터 정차 시간(게임초) — 이 사이에 승선/하선
/* 나룻배 1척 — 강남 3구 앞 한강 구간(서래나루~잠실선착장)만 왕복 (시즌0) */
/* 2026-08-25 — 뜻이 바로 통하도록 배 이름표·승선 표시·안내에서 '벌수'를 뺐다. */
const FERRY_ROUTES = [
  { name: '한강 뱃길', short: '한강' },
];
/* 나루터 — 좌표는 OSM 한강 수면 폴리곤(natural=water)으로 검증된 물 위 지점 (서울판 재활용) */
const FERRY_DOCKS = [
  { name: '서래나루',   route: 0, pos: [126.99491, 37.51173], r: 270 }, // 세빛섬
  { name: '압구정나루', route: 0, pos: [127.01651, 37.52668], r: 200 }, // 압구정 선착장
  { name: '잠실선착장', route: 0, pos: [127.08195, 37.5187],  r: 440 }, // 잠실 유람선 선착장 실좌표
];
/* 항로 폴리라인 — 서울판 남쪽 뱃길에서 서래나루~잠실선착장 구간 슬라이스(GANGNAM_LANE,
 * gangnam_dong.js에서 정의). 전 지점이 한강 수면 폴리곤 안임은 서울판에서 검증 완료. */
const FERRY_LANES = [GANGNAM_LANE];

/* ---------- 동 좌표 테이블 (출정 입력용) — 강남 3구 37개 동 전부 = 동 중심 좌표 ---------- */
const DONG_COORDS = DONG_CENTER;

/* ---------- 전역 상태 ---------- */
let map;
let player = null;
let playerKingdom = 'shu'; // 주둔지가 속한 진영 (출정 시 자동 결정)
let enemies = [];
let battles = [];        // {a, b, timer}
let frontlines = [];     // {pos, expire(게임초)} — 전선 급행 판정 데이터(화면 마커 없음)
let items = [];          // {type, pos, gu, expire(게임초), marker}
let itemSpawnCd = 15;    // 첫 아이템은 15초 뒤 (게임초)
let gameTime = 0;        // 게임 누적 시간(초)
let timescale = 1; // 기본 배속 ×1
/* 먹는 아이템 2종은 서로 다른 축을 올린다 — 겹쳐 먹으면 둘 다 동시에 적용된다.
 *   🌿인삼  = 이동속도  (행군만 빨라짐)           → Squad.moveBoost
 *   🥓육포  = 공격속도  (때리는 빈도만 빨라짐)     → Squad.atkSpeedMul
 * 만료 시각은 전부 실시간 ms — 배속을 바꿔도 남은 시간이 흔들리지 않게.
 * ⚠ 2026-08-06 개편: 옛 인삼의 '배속(timescale)' 축과 홍삼(🫚)이 사라졌다.
 *   인삼이 홍삼의 이동속도를 물려받았고, 배속 상태는 메뉴 버튼만 관리한다.
 *   홍삼은 다른 축으로 되살릴 예정이라 이름만 비워 뒀다(redUntil 은 지웠다). */
let ginsengUntil = 0;    // 인삼(이동속도) 만료
let jerkyUntil = 0;      // 육포(공격속도) 만료
/* 공력 — 프로필 창의 파란 바. 스킬을 쓰는 자원이다(스킬 시스템은 예정).
 * ⚠ 이름을 `mp` 로 하지 않았다. 짧고 흔한 이름을 전역에 두면 어느 함수의 지역변수에
 *   가려져 엉뚱한 값을 읽는다 — 2026-08-05 에 전역 `pct` 가 정확히 그렇게 터졌다. */
let playerMp = 0;
let addressChangeUsed = false;
let wins = 0;
let destMarker = null;
let running = false;
let lastTs = null;

/* ==================== 몹 서식표 (판별 데이터 — 엔진은 mob.js) ====================
 * 개체 값이 있으면 그것을, 없으면 MOB_KIND 종류 기본값(TUNE 키)을 쓴다 — mobStat() 참조.
 * weight = 종류 안 상대 출현빈도(기본 1). zone = 서식 구역 제한(mobZoneOk가 판정).
 * count = 종별 정원 TUNE 키. spawnRing = 시작점 기준 사냥 링. shoreOnly = 물가 전용. */
/* ⚠ 들개·좀도둑은 **2026-08-08 사용자 지시로 뺐다**(우두머리 포함). 지운 것은 이 표의 두 줄뿐이고
 *   엔진(mob.js)·MOB_KIND·TUNE 노브는 그대로 둔다 — mob.js 는 0-diff 공유 파일이라
 *   거기서 좀도둑 경로를 들어내면 부모와 어긋나고, TUNE.MOB_THIEF_* 는 그 파일이 직접 읽어서
 *   지우면 undefined 곱셈으로 번진다. 되살리려면 이 표에 줄을 도로 넣으면 된다. */
const MOB_TYPES = {
  wolf:     { name: '늑대출', boss: '우두머리 늑대출', icon: '🐺', kind: 'beast',  hp: 'MOB_HP_WOLF',     png: null, dmg: 2.6, itemTier: 2,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            sheet: { fam: 'wolf', vars: [''], atk: [''], boss: [], bossAtk: [] } },
  // 초반 사냥 5종 — 쥐·뱀은 공원, 개구리는 물가, 벌·멧돼지는 시작 링. 수치는 G-8 측정에서 확정.
  rat:      { name: '복쥐',   icon: '🐀', kind: 'beast', hp: 'MOB_RAT_HP',  gold: 'MOB_RAT_GOLD',
              count: 'MOB_RAT_COUNT', spawnRing: 1, habitat: 'park', wander: 0, passive: true, itemTier: 1,
              itemDrop: 'MOB_RING1_ITEM_DROP', noBoss: true, png: null,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            // 목록은 **실제로 있는 파일**이다. 없는 것을 가리키면 404 로 빈 칸이 된다.
            sheet: { fam: 'rat', vars: [''], atk: [''], boss: [], bossAtk: [] } },
  frog:     { name: '갭구리', icon: '🐸', kind: 'beast', hp: 'MOB_FROG_HP', gold: 'MOB_FROG_GOLD',
              count: 'MOB_FROG_COUNT', spawnRing: 1, shoreOnly: true, passive: true, itemTier: 1,
              itemDrop: 'MOB_RING1_ITEM_DROP', noBoss: true, png: null,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            // 목록은 **실제로 있는 파일**이다. 없는 것을 가리키면 404 로 빈 칸이 된다.
            sheet: { fam: 'frog', vars: [''], atk: [''], boss: [], bossAtk: [] } },
  snake:    { name: '물린뱀', icon: '🐍', kind: 'beast', hp: 'MOB_SNAKE_HP', gold: 'MOB_SNAKE_GOLD',
              count: 'MOB_SNAKE_COUNT', spawnRing: 1, habitat: 'park', wander: 0, passive: true, itemTier: 1,
              itemDrop: 'MOB_RING1_ITEM_DROP', noBoss: true, png: null,
            // 개구리와 같은 초반 사냥 몹이지만 물가 전용은 아니다. 수치는 G-8 측정에서 확정.
            sheet: { fam: 'snake', vars: [''], atk: [''], boss: [], bossAtk: [] } },
  bee:      { name: '배당벌', icon: '🐝', kind: 'beast', hp: 'MOB_BEE_HP',  gold: 'MOB_BEE_GOLD',
              count: 'MOB_BEE_COUNT', spawnRing: 2, speedMul: 'MOB_BEE_SPEED_MUL', itemTier: 2,
              noBoss: true, png: null,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            // 목록은 **실제로 있는 파일**이다. 없는 것을 가리키면 404 로 빈 칸이 된다.
            sheet: { fam: 'bee', vars: [''], atk: [''], boss: [], bossAtk: [] } },
  // 신규 야수 3종 — 인삼(🌿 이동속도)을 문다. 곰은 드물고 아프다
  // ⚠ 2026-08-06 개편으로 홍삼이 인삼에 흡수돼 옛 redGinseng 수치가 ginseng 으로 옮겨왔다
  fox:      { name: '작전여우', boss: '우두머리 작전여우', icon: '🦊', kind: 'beast', hp: 15, png: null, dmg: 2.6, gold: 2, ginseng: 1, itemTier: 2,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            sheet: { fam: 'fox', vars: [''], atk: [''], boss: [], bossAtk: [] } },
  bear:     { name: '물린곰', boss: '물린곰 대장',     icon: '🐻', kind: 'beast',  hp: 35, png: null, dmg: 4.2, gold: 3, ginseng: 2, weight: 0.5, itemTier: 3,
            // 에셋 툴(char_make_tool) 시트로 그린다 — 없으면 icon 이모지로 돌아간다.
            // vars = 그 종의 변종들. 스폰할 때 하나를 무작위로 골라 걷기·공격에 같이 쓴다.
            sheet: { fam: 'bear', vars: ['black', 'brown'], atk: ['black', 'brown'], boss: ['black', 'brown'], bossAtk: ['black', 'brown'] } },
  /* 2026-08-22 — 그림 없는 멧돼지 대신 링2 자리를 표범이 물려받는다. count 를 가지면
   * 가중추첨에서 빠지므로 옛 weight·zone 값은 남기지 않는다. */
  leopard:  { name: '표범', boss: '우두머리 표범', icon: '🐆', kind: 'beast',
              hp: 'MOB_LEOPARD_HP', gold: 'MOB_LEOPARD_GOLD', dmg: 'MOB_LEOPARD_DMG',
              count: 'MOB_LEOPARD_COUNT', spawnRing: 2, ginseng: 3, itemTier: 3,
              noBoss: true, png: null,
            sheet: { fam: 'leopard', vars: [''], atk: [''], boss: [''], bossAtk: [''] } },
  bandit:   { name: '도적',   boss: '도적 우두머리',   icon: '🥷', kind: 'bandit', hp: 'MOB_HP_BANDIT',   png: null, itemTier: 3,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            sheet: { fam: 'bandit', vars: ['', 'fat'], atk: ['', 'fat'], boss: [], bossAtk: [] } },
  deserter: { name: '탈주병', boss: '탈주병 우두머리', icon: '🪖', kind: 'bandit', hp: 'MOB_HP_DESERTER', png: null, itemTier: 3,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            sheet: { fam: 'deserter', vars: ['', 'sword'], atk: ['', 'sword'], boss: [], bossAtk: [] } },
  /* 몬스터(요괴) 1종 — 2026-08-18 신설. 야수도 도적도 아닌 **셋째 갈래**다.
   * ⚠ 도적(bandit)에 끼우지 않은 이유: 도적류는 사람이라 소굴에 고정 배치되고(sites_lairs.js
   *   mobSpawnPoint) 도적 수치·정원을 함께 쓴다. 돈깨비를 거기 넣으면 도적 소굴에서
   *   도적 드롭을 물고 나온다 — 그림만 요괴인 채로. 그래서 kind 를 따로 냈다.
   * 체력은 TUNE.MOB_HP_DOKKAEBI — 밸런스 창에서 고친다.
   * raid.js가 왕 1 + 좌우 수행 2를 한 편대로 만들고, 왕에는 MOB_BOSS_HP_MUL을 붙인다.
   * 그림은 에셋 툴이 sheet: 를 넣기 전까지 icon 이모지로 나온다. */
  dokkaebi: { name: '돈깨비', boss: '돈깨비왕', icon: '👺', kind: 'monster', hp: 'MOB_HP_DOKKAEBI', png: null, itemTier: 3,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            // 목록은 **실제로 있는 파일**이다. 없는 것을 가리키면 404 로 빈 칸이 된다.
            sheet: { fam: 'dokkaebi', vars: ['', 'fat', 'red'], atk: ['', 'fat', 'red'], boss: ['big'], bossAtk: ['big'] },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { atkK: 1.0002, bossAtkK: 1.1021, h: 139.7, walk: 1.021 },
            // CMT-LOOKVARS 변종별 덮어쓰기 — mob.js 가 look 위에 겹쳐 읽는다. 제 줄이 없는 변종은 look 그대로다.
            lookVars: { 'fat': { atkK: 1.1357 }, 'red': { atkK: 1.1816 } }
          },
  // 2026-08-20 — 강시·해골 기본형과 변형 2종씩, 걷기·공격 시트 12개를 배선했다.
  gangsi:   { name: '물림강시', icon: '🧟', kind: 'monster', hp: 'MOB_HP_GANGSI', noBoss: true, png: null, itemTier: 3,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            // 목록은 **실제로 있는 파일**이다. 없는 것을 가리키면 404 로 빈 칸이 된다.
            sheet: { fam: 'gangsi', vars: ['', 'fat', 'red'], atk: ['', 'fat', 'red'], boss: [], bossAtk: [] },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { h: 108.0 } },
  skeleton: { name: '청산해골', icon: '💀', kind: 'monster', hp: 'MOB_HP_SKELETON', noBoss: true, png: null, itemTier: 3,
            // 에셋 툴(char_make_tool)이 넣음 — 시트가 없으면 icon 이모지로 돌아간다
            // 목록은 **실제로 있는 파일**이다. 없는 것을 가리키면 404 로 빈 칸이 된다.
            sheet: { fam: 'skeleton', vars: ['', 'axe', 'bow'], atk: ['', 'axe', 'bow'], boss: [], bossAtk: [] },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { h: 104.4 } },
  /* 2026-08-23 — 새 도깨비 6종(에셋 툴 `dokkaebi_big_*`). 그림 폴더는 돈깨비와 같지만
   * 종은 따로 낸다 — 층마다 어느 도깨비가 나오는지 정해야 하기 때문이다.
   * 돈깨비 항목의 변종으로 넣으면 지하 1층·탑 전 층에서 무작위로 섞여 배치가 불가능해진다.
   * ⚠ 그래서 sheet.fam 은 'dokkaebi' 이고 vars 는 그 종 폴더 안의 변종 이름 하나다:
   *     img/sheet/mob/dokkaebi/big_ice_dokkaebi_{walking|atk}_sheet_A.png
   * ⚠ optional 은 로컬 선택 자산이라는 뜻이다. 그림을 커밋하지 않은 배포에서는 mob.js가
   *   걷기·공격 파일을 확인한 뒤 이모지로 돌아간다. look 은 파일이 있을 때만 보이는 보정값이다. */
  dokkaebi_earth:   { name: '땅투기깨비', icon: '👺', kind: 'monster', hp: 'MOB_HP_DOKKAEBI_EARTH',
            noBoss: true, png: null, itemTier: 3,
            sheet: { fam: 'dokkaebi', vars: ['big_earth'], atk: ['big_earth'], boss: [], bossAtk: [], optional: true },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { atkK: 1.3854, h: 139.7, walk: 1.021 } },
  dokkaebi_pot:     { name: '솥 진 뚱도깨비', icon: '👺', kind: 'monster', hp: 'MOB_HP_DOKKAEBI_POT',
            noBoss: true, png: null, itemTier: 3,
            sheet: { fam: 'dokkaebi', vars: ['big_pot'], atk: ['big_pot'], boss: [], bossAtk: [], optional: true },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { atkK: 1.1782, h: 139.7, walk: 1.021 } },
  dokkaebi_ice:     { name: '얼음 도깨비', icon: '👺', kind: 'monster', hp: 'MOB_HP_DOKKAEBI_ICE',
            gold: 24, noBoss: true, png: null, itemTier: 4,
            sheet: { fam: 'dokkaebi', vars: ['big_ice'], atk: ['big_ice'], boss: [], bossAtk: [], optional: true },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { atkK: 1.2891, h: 139.7, walk: 1.021 } },
  dokkaebi_fat:     { name: '상한깨비', icon: '👺', kind: 'monster', hp: 'MOB_HP_DOKKAEBI_FAT',
            gold: 26, noBoss: true, png: null, itemTier: 4,
            sheet: { fam: 'dokkaebi', vars: ['big_fat'], atk: ['big_fat'], boss: [], bossAtk: [], optional: true },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { atkK: 1.1614, h: 139.7, walk: 1.021 } },
  dokkaebi_sage:    { name: '도깨비 술사', icon: '👺', kind: 'monster', hp: 'MOB_HP_DOKKAEBI_SAGE',
            gold: 22, noBoss: true, png: null, itemTier: 4,
            sheet: { fam: 'dokkaebi', vars: ['big_sage'], atk: ['big_sage'], boss: [], bossAtk: [], optional: true },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { atkK: 1.0931, h: 139.7, walk: 1.021 } },
  dokkaebi_general: { name: '도깨비 장수', icon: '👺', kind: 'monster', hp: 'MOB_HP_DOKKAEBI_GENERAL',
            gold: 40, noBoss: true, png: null, itemTier: 4,
            sheet: { fam: 'dokkaebi', vars: ['big_general'], atk: ['big_general'], boss: [], bossAtk: [], optional: true },
            // CMT-LOOK 에셋 툴의 캐릭터 보정 — mob.js 가 인라인으로 꽂는다(종별 CSS 선택자가 없다). 툴이 저장할 때마다 다시 쓴다.
            look: { atkK: 1.1659, h: 139.7, walk: 1.021 } },
};
const MOB_KIND = {
  beast:  { gold: 'BEAST_GOLD',  ginseng: 'BEAST_GINSENG',  dmg: 'BEAST_DMG',  count: 'MOB_BEAST_COUNT' },
  bandit: { gold: 'BANDIT_GOLD', ginseng: 'BANDIT_GINSENG', dmg: 'BANDIT_DMG', count: 'MOB_BANDIT_COUNT' },
  thief:  { gold: 'THIEF_GOLD',  ginseng: 'THIEF_GINSENG',  dmg: 'THIEF_DMG',  count: 'MOB_THIEF_COUNT',
            spawnPct: 'MOB_THIEF_PCT', respawn: 'MOB_THIEF_RESPAWN', flee: true },
  /* 몬스터(요괴) — 2026-08-18. count는 개체 수가 아니라 raid.js가 유지하는 순찰 편대 수다.
   * 일반 몹 보충 루프에서는 제외해 왕 1 + 수행 2의 두 편대 밖에 낱개 몬스터가 더 생기지 않는다. */
  monster: { gold: 'MONSTER_GOLD', ginseng: 'MONSTER_GINSENG', dmg: 'MONSTER_DMG',
             count: 'MOB_MONSTER_COUNT' },
};
/* 서식 구역 판정 — 'ally' = 동맹성 동 영토 안(강남판: 변방 강등 + 한강 북안 + 이수·흑석) */
function mobZoneOk(zone, p) {
  if (zone === 'ally') { const d = guAt(p); return !!d && isAlly(d); }
  return true;
}

/* ==================== 학당 (주요 학원가) — 스타크래프트식 영구 연구 ====================
 * ⚠ 여기 '강남 전용' 이라고 적혀 있었는데 사실이 아니다 — 서울판에도 학당이 있다
 *   (map 3go: 수도 구청 옆 3채). 포크 규칙상 연구 항목을 고치면 양판에 같이 넣어야 한다.
 * 각 진영 학원가에 학당 1채. 자기 진영 학당에서만 연구 가능. 금을 내면 일정 시간 후
 * 이속/공속이 '영구' 증가(반복 연구로 누적). 대치는 학원가 원탑 밈 — 싸고 빠르고(병법은 더 세게).
 * 효과 반영: squad.js moveMul(병법)·atkSpeedMul(진법) getter × (1 + Bonus).
 * 스프라이트는 임시로 훈련도감 것을 재사용("버프건물 중 1개 임의로") — 아트 대개편 때 교체. */
const ACADEMY_RADIUS = TUNE.ACADEMY_RADIUS; // 이용 반경(m)
const ACADEMY_POS = {       // 2026-08-20: 시설 겹침을 피하면서 각 진영 내부에 남는 학당 좌표
  wei: { pos: [127.0000, 37.5015], gu: '반포동',   name: '반포 학원가' },
  wu:  { pos: [127.0412, 37.5194], gu: '청담동', label: '압구정', name: '압구정 학원가' },
  shu: { pos: [127.0880, 37.5065], gu: '잠실동',   name: '잠실 학원가' },
  jin: { pos: [127.0614, 37.4956], gu: '대치동',   name: '대치 학원가' }, // ⚠ 단지명 병기 금지(2026-08-07 제거)
};
/* 연구 항목 — 학당은 앞으로 공격·이속·방어 버프가 모두 연구될 곳이라 6슬롯을 미리 잡아 둔다.
 * 지금은 2개만 활성(active), 나머지 4개는 자리만 잡아 UI에 '준비중'으로 노출된다.
 * [확장 지점] soon:true를 지우고 stat/bonusKey/time/inc만 채우면 그대로 동작한다.
 *   비용은 academyCost의 공통 3단 표를 쓰며, 진영 특전이 필요할 때만 costs 배열을 둔다.
 *   bonusKey = player에 누적될 속성명. squad.js 게터가 (1 + player[bonusKey])로 읽는다.
 * jin(대치)은 학원가 원탑 밈 — 별도 수치 오버라이드. inc는 1회 연구당 영구 증가율. */
const ACADEMY_RESEARCH = {
  tactics:   { name: '병법', icon: '📜', stat: '이동속도', bonusKey: 'tacticsBonus',
               time: TUNE.ACADEMY_TIME, inc: TUNE.ACADEMY_TACTICS_INC, max: TUNE.ACADEMY_MAX,
               jin: { costs: [12, 20, 32], time: 35, inc: 0.052 } }, // 🎓 대치 특전(학원가 원탑) — 값은 여기서만
  formation: { name: '진법', icon: '🛡️', stat: '공격속도', bonusKey: 'formationBonus',
               time: TUNE.ACADEMY_TIME, inc: TUNE.ACADEMY_FORMATION_INC, max: TUNE.ACADEMY_MAX,
               jin: { costs: [12, 20, 32], time: 35 } },
  // ── 이하 4슬롯 예약 (추후 업데이트) — 활성화 시 max도 반드시 지정할 것 ──
  might:     { name: '무예', icon: '⚔️', stat: '공격력',   bonusKey: 'mightBonus',    soon: true },
  bulwark:   { name: '방벽', icon: '🛡',  stat: '방어력',   bonusKey: 'bulwarkBonus',  soon: true },
  logistics: { name: '치중', icon: '📦', stat: '병력 회복', bonusKey: 'logisticsBonus', soon: true },
  archery:   { name: '궁술', icon: '🏹', stat: '궁병 사거리', bonusKey: 'archeryBonus', soon: true },
};
function academySpec(key) { // 내 진영 기준 수치 (대치는 jin 오버라이드)
  const r = ACADEMY_RESEARCH[key];
  return (player && player.kingdom === 'jin' && r.jin) ? Object.assign({}, r, r.jin) : r;
}
function academyCost(key) { // 다음 단계(1~3) 비용 — 건물 연구 bCost와 같은 계약
  const r = academySpec(key);
  const costs = r && r.costs
    ? r.costs
    : [TUNE.ACADEMY_COST_1, TUNE.ACADEMY_COST_2, TUNE.ACADEMY_COST_3];
  return costs[academyLevel(key)] || 0;
}
