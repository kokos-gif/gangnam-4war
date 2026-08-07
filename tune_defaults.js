/* ===================================================================
 * 밸런스 수치 단일 출처 — game.js와 admin.html이 공유한다.
 * game.js: 이 TUNE_DEFAULTS를 localStorage('mapgo_tune') 오버라이드로 덮어 TUNE 생성.
 * admin.html: TUNE_GROUPS로 편집 UI를 그리고 오버라이드를 저장한다.
 * 두 파일 다 클래식 <script>라 최상위 const가 서로 보인다.
 * =================================================================== */
const TUNE_DEFAULTS = {
  // 전투
  BASE_SPEED: 1000 / 60, ENGAGE_RANGE: 45, ARCHER_RANGE: 90,
  DUEL_INTERVAL: 1.54, DUEL_DAMAGE: 2, HUNT_RANGE: 1500,
  // 다구리 감쇠 — 동시에 물린 2번째 전투부터 받는 피해에 이 값이 거듭 곱해진다(3번째면 제곱).
  // 1 이면 감쇠 없음(=공격자 수만큼 선형). 다중 교전은 플레이어만 하므로 사실상 플레이어 보호값.
  GANG_FALLOFF: 0.6,
  // 전직·기병
  ELITE_MUL: 1.25, MOUNT_ATK_BONUS: 0.3, MOUNT_SPEED_MUL: 5 / 3,
  // 무기 8등급 (검·활·창 셋트) — 공격 배수
  WEAPON_T1_ATK: 1.00, WEAPON_T2_ATK: 1.08, WEAPON_T3_ATK: 1.15, WEAPON_T4_ATK: 1.22,
  WEAPON_T5_ATK: 1.30, WEAPON_T6_ATK: 1.40, WEAPON_T7_ATK: 1.52, WEAPON_T8_ATK: 1.65,
  // 무기 8등급 — 가격(냥). 1등급은 시작 지급이라 가격 없음
  WEAPON_T2_PRICE: 10, WEAPON_T3_PRICE: 15, WEAPON_T4_PRICE: 25,
  WEAPON_T5_PRICE: 40, WEAPON_T6_PRICE: 60, WEAPON_T7_PRICE: 90, WEAPON_T8_PRICE: 130,
  WORLD_RADIUS: 150, START_GOLD: 30,   // 시작 소지금 (2026-08-07: 10 → 30, 사용자 지시)
  /* 치명타 — 기본 10번에 1번, 터지면 피해 1.5배.
   * 상한이 따로 있는 이유: 보정은 **아이템으로만** 올리는데 상한이 없으면 아이템을
   * 쌓을수록 전투가 무의미해진다. 확률은 곱연산(+100% = 2배 = 10번에 2번),
   * 배수는 덧셈(+0.1 = 1.6배)이라 아이템을 0.1 단위로 얹을 수 있다.
   * 상한 돌파는 나중에 아이템 설계를 보고 이 숫자만 올리면 된다. */
  CRIT_CHANCE: 0.1, CRIT_MUL: 1.5,
  /* 2026-08-08 상향(0.2→0.35 · 2→2.5): 서적·활이 크리 축인데 기본 10%+상한 20%면
   * 최상급 서적(+18%p)이 절반 넘게 잘린다 — 크리 빌드가 성립하려면 상한에 여지가 있어야 한다 */
  CRIT_CHANCE_MAX: 0.35, CRIT_MUL_MAX: 2.5,
  /* 병종 개성 — 보병이 기준(전부 1.0)이고 궁병=덱스·창병=몸빵.
   * 규칙: 어느 축도 기준값의 25%를 넘지 않는다(사용자 결정 2026-08-05).
   * ⚠ 크리 상한(CRIT_*_MAX)에는 이 배수를 곱하지 않는다. 곱하면 궁병 상한이 2.5배가
   *   되어 '최대 2배' 약속이 깨진다 — 대신 궁병은 높게 시작하고 아이템 여유가 적다.
   * ⚠ 궁병 체력이 -10% 뿐인 이유: 옛 frail(패배 시 35% 추가피해)이 유효 체력 -26%
   *   짜리였는데 대가인 선제사격은 부대전에서 1% 수준이었다. frail 을 없애면서
   *   그 적자를 여기서 정산한 값이다. 더 약하게 하려면 여기부터 내린다(0.85). */
  ARC_HP: 0.9, ARC_CRIT_C: 1.25, ARC_CRIT_M: 1.25, ARC_SPEED: 1.15,
  SPR_HP: 1.2, SPR_CRIT_C: 0.8, SPR_CRIT_M: 0.8, SPR_SPEED: 0.9,
  // 테스트용 무적 — 1이면 내 부대가 병력을 잃지 않는다(적·몹은 그대로 죽는다).
  // 밸런스가 아니라 '보려고' 켜는 값이라 기본은 반드시 0이다.
  INVINCIBLE: 0,
  // 국제무역상 = 떠도는 기회. 주기마다 한 번 내 영토 랜덤 동에 나타나 잠깐 머문다(게임초)
  WORLD_CYCLE: 1800, WORLD_STAY: 300,
  /* ---------- 거점 건물 연구 (2026-08-05) — 병참·훈련도감·치료소가 3트랙 Lv.3 연구를 갖는다 ----------
   * 기본값이 예전보다 훨씬 낮은 것은 **의도다**: 공짜로 주던 큰 버프를 거두고 투자로 되찾게 한다.
   * (옛값 병참 1.3/+10% · 훈련도감 +30% · 치료소 +10%)
   * ⚠ AI 는 이 버프를 아예 못 받는다(tick* 이 전부 플레이어 전용) — 그래서 이 하향은 전역
   *   리밸런스가 아니라 **플레이어만** 약해지는 변경이다. 밀리면 아래 기본값부터 올릴 것.
   * BUILDING_MODE — 버프가 언제 켜지나. ⚠ 문자열이 아니라 숫자다(tune_override 는 숫자만 싣는다).
   *   0 지속형 10초 주둔 → 지속시간 동안 어디서든 · 1 범위형 건물 반경 안에서만 · 2 영구형 항상 */
  BUILDING_MODE: 0,
  RESEARCH_TIME: 180,                                            // 연구 소요(게임초) — 학당과 같다
  RESEARCH_COST_1: 15, RESEARCH_COST_2: 20, RESEARCH_COST_3: 25, // Lv.1/2/3 연구비(냥)
  // 병참기지 — 신속보급(병력) · 갑옷수선(방어) · 병기수선(유지력: 모드에 따라 지속/반경/이속)
  DEPOT_MUL: 1.1,        DEPOT_MUL_1: 1.15,   DEPOT_MUL_2: 1.2,    DEPOT_MUL_3: 1.25,
  DEPOT_DEF_BONUS: 0.03, DEPOT_DEF_1: 0.035,  DEPOT_DEF_2: 0.04,   DEPOT_DEF_3: 0.05,
  DEPOT_BUFF: 600,       DEPOT_BUFF_1: 660,   DEPOT_BUFF_2: 720,   DEPOT_BUFF_3: 780,   // 지속형
  DEPOT_RADIUS: 160,     DEPOT_RADIUS_1: 180, DEPOT_RADIUS_2: 200, DEPOT_RADIUS_3: 220, // 범위형
  DEPOT_SPD_1: 0.005,    DEPOT_SPD_2: 0.01,   DEPOT_SPD_3: 0.015,                       // 영구형
  DEPOT_SPD_TOP: 0.01,   // 지속·범위형에서 병기수선 Lv.3 이 얹어 주는 이동속도 덤
  DEPOT_DWELL: 10,
  // 훈련도감 — 체력강화(방어) · 전투훈련(공격) · 진법훈련(치명타 확률)
  TRAIN_DEF_BONUS: 0.03, TRAIN_DEF_1: 0.04, TRAIN_DEF_2: 0.05, TRAIN_DEF_3: 0.07,
  TRAIN_ATK_BONUS: 0.03, TRAIN_ATK_1: 0.04, TRAIN_ATK_2: 0.05, TRAIN_ATK_3: 0.07,
  /* ⚠ 진법훈련은 치명타 확률 상한(CRIT_CHANCE_MAX)을 **넘는 유일한 길**이다(사용자 결정).
   *   상한 안에 넣으면 아이템으로 이미 20% 인 사람에게 180냥이 아무 일도 안 한다. %p 덧셈. */
  TRAIN_CRIT: 0.02, TRAIN_CRIT_1: 0.03, TRAIN_CRIT_2: 0.04, TRAIN_CRIT_3: 0.05,
  TRAIN_BUFF: 900, TRAIN_DWELL: 10,
  // 치료소 — 탕약연구(해금·Lv.1뿐) · 약재강화(복용비) · 의서보급(공/방)
  CLINIC_BONUS: 0.03, CLINIC_AD_1: 0.045, CLINIC_AD_2: 0.06, CLINIC_AD_3: 0.075,
  TONIC_COST: 5,      TONIC_COST_1: 4,     TONIC_COST_2: 3,    TONIC_COST_3: 2,
  CLINIC_BUFF: 600,
  // 보급 아이템
  COIN_GOLD: 3, MED_BUFF: 600, // (COIN_MUL·COIN_BUFF 폐기 — 동전은 금만 준다)
  /* 봇짐(의약품) 공/방 보너스. ⚠ 예전엔 치료소 버프 칸(clinicUntil)을 재활용했는데,
   * 2026-08-05 건물 연구로 치료소 기본값이 10%→3% 가 되면서 **봇짐까지 조용히 깎였다**.
   * 아이템 밸런스가 건물 연구에 딸려 움직이면 안 되므로 제 값을 따로 갖는다. */
  MED_BONUS: 0.05,          // 2026-08-08 하향(0.10→): 길에서 줍는 소모품이 중급 유니크만큼 세면 안 된다
  ITEM_SPAWN_INTERVAL: 150, ITEM_LIFETIME: 180, ITEM_PICKUP_RADIUS: 130,
  // 점령·수비대
  CAPTURE_RATE: 0.09, OFFICE_RADIUS: 300, // 강남판: 동 단위(구보다 좁음) — 반경 축소·점령 가속
  // MINOR = ★1 동·동맹성의 소병력.
  GARRISON_TROOPS: 100, GARRISON_TROOPS_MINOR: 3, GARRISON_RESPAWN: 1800,
  /* 성급별 수비대 **부대 수** (2026-08-07: territory.js 하드코딩 → 여기로).
   * 옛 GARRISON_PER_GU 는 성급별 편성을 모르는 채 admin 에 떠 있던 유령 노브라 제거했었다.
   * 이번엔 유령이 아니라 **진짜 노브**다 — spawnGarrison 이 이 값만 보고 편성한다.
   * 병종은 보→궁→창 순환으로 채운다(4면 보2·궁1·창1, 6이면 보2·궁2·창2 — 옛 표와 같은 구성).
   * 2026-08-07 감축: 영웅·도사·의원이 들어오면서 지도가 바글거려 전 구간 한 단계씩 내렸다
   * (舊 6·4·2·1 = 128부대). 병력 총량보다 **마커 수**가 체감 혼잡도를 정한다. */
  GARRISON_SQ_S3: 4,   // ★3 이상
  GARRISON_SQ_S2: 3,   // ★2
  GARRISON_SQ_S1: 1,   // ★1
  GARRISON_SQ_ALLY: 1, // 동맹성
  // 수비대 순찰 — 멈춰 있으면 판이 정적으로 보인다. ⚠ 직선 이동 전용(라우팅 금지·헌법 3조)
  GARRISON_PATROL_R: 200,      // 순찰 반경(m) — 배치 지점 기준
  GARRISON_PATROL_SPEED: 0.35, // 순찰 속도 배수 (기준 이동속도 대비 — 느긋하게)
  GARRISON_PATROL_PAUSE: 6,    // 목표 도착 후 멈춤(게임초)
  /* 영웅 (2026-08-07) — 진영당 1부대. 수비대도 야전부대도 아닌 제3의 갈래다.
   * 자기 영지의 **국경 동**을 잇는 선을 왕복하다가, 영지 안에서 교전·침입이 나면 달려간다. */
  HERO_TROOPS: 300,        // 병력 — 정규 수비대(100) 3부대 몫. '대장군'이 체감되는 최소선
  HERO_RESPAWN: 900,       // 전멸 후 부활 대기(게임초) — 수비대(1800)의 절반
  HERO_PATROL_SPEED: 0.6,  // 순찰 이동 배수 — 수비대(0.35)보다 빠르다(영지 전체를 돈다)
  HERO_RESPOND_SPEED: 1.2, // 지원 이동 배수 — 순찰보다 확연히 빨라야 '달려온' 것으로 읽힌다
  HERO_RESPOND_R: 2500,    // 지원 반응 반경(m) — 이 안의 아군 교전·침입군에 반응
  HERO_HOLD: 20,           // 지원 지점 도착 후 버티는 시간(게임초) — 끝나면 순찰 복귀
  HERO_SCAN: 2,            // 위협 재탐색 주기(실시간 초) — 매 프레임 전 부대를 훑지 않는다
  HERO_CRIT_C: 1.4,        // 치명타 확률 배수 (TYPE_MOD.hero)
  HERO_CRIT_M: 1.25,       // 치명타 피해 배수
  /* 도사 (2026-08-07) — 진영당 2명. **싸우지 않는다**(부대가 아니라 지도 위 인물이다).
   * 아군 도사에게 다가가면 무작위 축복 하나, 말을 걸면 노잣돈. 적국 도사는 달아나 못 잡는다.
   * ⚠ 축복 배수는 squad.js 가 TUNE 을 직접 읽지 않는다 — js/npcs.js 가 계산해 넣는다(0-diff 보호). */
  SAGE_PER_KINGDOM: 2,     // 진영당 도사 수
  SAGE_ATK: 0.05,          // 축복: 공격력 +5%
  SAGE_MOVE: 0.03,         // 축복: 이동속도 +3%
  SAGE_DEF: 0.05,          // 축복: 방어력 +5%
  SAGE_BUFF_TIME: 120,     // 축복 지속(게임초)
  SAGE_MEET_R: 90,         // 이 거리 안에 들면 축복을 준다(m)
  SAGE_MEET_CD: 180,       // 같은 도사에게 또 받기까지(게임초)
  SAGE_TALK_R: 130,        // 말 걸 수 있는 거리(m) — 밖에서 누르면 '너무 멀다'
  SAGE_TALK_GOLD_MIN: 1,   // 노잣돈 최소(냥)
  SAGE_TALK_GOLD_MAX: 3,   // 노잣돈 최대(냥)
  SAGE_TALK_CD: 300,       // 말 걸어 노잣돈 받는 쿨다운(게임초) — 무한 돈줄 방지
  SAGE_SPEED: 0.28,        // 배회 이동 배수 (기준 이동속도 대비)
  SAGE_FLEE_SPEED: 1.7,    // 도망 이동 배수 — 플레이어보다 빨라야 '못 잡는다'가 성립한다
  SAGE_FLEE_R: 150,        // 적국 도사가 달아나기 시작하는 거리(m)
  SAGE_STEP: 300,          // 배회 목표를 고르는 반경(m)
  SAGE_PAUSE: 8,           // 목표 도착 후 멈춤(게임초)
  // AI 전쟁 — 진영끼리 서로의 거점을 공격하는 캠페인 (싱글에서도 세계가 살아 움직이게)
  AI_WAR_EVERY: 75,       // 공세 주기(실시간 초) — 이 간격으로 진영이 번갈아 공세를 편다
  AI_WAR_PARTY: 3,        // 공세 1회당 투입 부대 수
  AI_FIELD_CAP: 15,       // 진영당 야전 부대 상한 (전쟁 증원·전사 보충이 이 위로는 안 늘림)
  AI_ATTACK_CHANCE: 0.8,  // 유휴 부대의 점령 진군 확률 (기존 0.5 하드코딩 → 노출·강화)
  AI_WAR_LEAD_BIAS: 1.5,  // ★ 1위 진영 견제 가중 — 높을수록 선두를 집중 공격(스노볼 방지)
  // 전선 급행 (기존 data.js 하드코딩 → 노출)
  FRONTLINE_RADIUS: 1000, // 전선 급행 판정 반경(m) — 목적지가 전선 표식에서 이 안이면 ×3
  FRONTLINE_LINGER: 90,   // 전투 종료 후 전선 표식 유지(게임초)
  // 이동수단
  FERRY_SPEED_MUL: 4, FERRY_DWELL: 20, CARAVAN_SPEED_MUL: 0.5, // FERRY_DWELL = 실시간 초(배속 무관)
  // 적 배회 부대
  ROAM_ENEMY_TROOPS: 100,
  // 지방성/병영 보상 (신규)
  VILLAGE_GOLD: 10, VILLAGE_RADIUS: 200, VILLAGE_COOLDOWN: 1800,
  // 특수 아이템 (병영 보상 · 설계 예정)
  SPECIAL_SPAWN_HOURS: 2, SPECIAL_LIFE_HOURS: 1, SPECIAL_DUD_PCT: 50,
  // 적국 도시 공격 (신규) — 성 체력 = 수비군 병력(≈5부대). 1개 부대로는 못 이김
  CITY_ATTACK_CD_HOURS: 3, CITY_HP: 500, // (CITY_DEF_MUL 폐기 — 수비군 병력 방식으로 대체됨)
  // 무역상 이용 반경 · 후퇴 비용 · 인삼(봇짐 획득) (신규)
  TRADE_RADIUS: 300,        // 무역상 상점 이용 반경(m) — 클수록 열기 쉬움
  RETREAT_COST: 2,          // 임의 후퇴 시 소모 금(냥)
  /* 인삼(🌿) — 이동속도만 올린다. 2026-08-06 개편으로 홍삼(🫚)을 흡수했다.
   * ⚠ 옛 인삼의 '배속(timescale)' 효과는 폐지됐다. 배속은 이제 ×1/×20 버튼만이 바꾼다 —
   *   아이템이 세상 전체의 시간을 건드리면 다른 모든 지속시간이 같이 왜곡됐다.
   * 🫚 홍삼은 아이템 자체를 없앤 게 아니라 **비워 둔 것**이다(추후 다른 축으로 부활 예정). */
  GINSENG_MOVE_MUL: 3,      // 인삼 복용 시 이동속도 배수 (2026-08-07: 2 → 3, 사용자 지시로 1.5배)
  GINSENG_DURATION: 60,     // 인삼 1개당 지속(실시간 초)
  GINSENG_STACK_MAX: 5,     // 누적 최대 개수 → 최대 지속 = DURATION × STACK_MAX (60×5=5분)
  GINSENG_MAX: 30,          // 인삼 최대 보유 수
  START_GINSENG: 15,        // 시작 지급 (舊 인삼 10 + 홍삼 5 를 합친 값)
  // 육포(🥓) — 공격속도만 올린다 (때리는 빈도. 이동속도와 무관)
  JERKY_ATK_SPEED: 1.5,     // 육포 복용 시 공격속도 배수
  JERKY_DURATION: 60,       // 육포 1개당 지속(실시간 초)
  JERKY_STACK_MAX: 5,       // 누적 최대 개수
  JERKY_MAX: 30,            // 최대 보유 수
  START_JERKY: 5,           // 시작 지급
  /* 전투력(⚡) — 곱해지는 축(공격·방어·치명타·공속)을 병력에 실어 한 숫자로 접은 값.
   * 계산은 js/power.js 에 있고 공식의 정본은 squad.js 다(여기는 자릿수만 정한다).
   * ⚠ 이 계수는 **게임 규칙을 안 바꾼다** — 화면에 보이는 숫자의 크기만 정한다.
   *   올리면 전투력이 커 보이고 내리면 작아 보일 뿐, 전투 결과는 한 톨도 안 달라진다. */
  /* 실측(2026-08-07 · 계수 빼고): 시작 102 · 중반(4등급 무기+정예+기병+축복) 278 ·
   * 후반(병력 300+아이템+건물) 1512 — 약 15배 폭이다. ×5 를 실으면 510 → 7,560 이 되어
   * 자릿수가 셋~넷으로 유지된다(스카우터가 읽히는 자리수). 더 키우면 그냥 큰 숫자가 되고,
   * 더 줄이면 강해져도 두 자리라 오른 게 안 보인다. */
  POWER_K: 5,               // 전투력 환산 계수 — 시작 ≈510, 후반 ≈7,560
  /* 공력(🔵 파란 바) — **스킬 자원**이다. 스킬 시스템은 아직 없다(2026-08-06 기준).
   * 그래서 지금은 차오르기만 하고 줄어들지 않는다 — 이건 미완이 아니라 예정된 상태다.
   * 스킬이 오면 spendMp(n) 한 곳만 부르면 되고 바·수치는 이미 붙어 있다. */
  MP_MAX: 100,              // 공력 최대치
  MP_START: 100,            // 시작 공력 (새 게임)
  MP_REGEN: 2,              // 회복 속도 (게임초당) — 100까지 50초
  UNIT_CHANGE_COST: 5,      // 무기창고 병종 변경 비용(냥)
  GOLD_MAX: 3000,           // 금 최대 보유량(냥) — 초과분은 획득되지 않음
  // 읍·면 부락 지원품 (신규) — 아군 읍·면 행정복지센터에 가서 클릭
  UPMYUN_GOLD: 5,           // 부락 지원품: 금(냥)
  UPMYUN_GINSENG: 3,        // 부락 지원품: 인삼 개수
  UPMYUN_RADIUS: 200,       // 수령 판정 반경(m)
  UPMYUN_COOLDOWN: 1800,    // 같은 읍·면 재수령 쿨다운(게임초)
  // 지방군영 보급 (신규) — 아군 병영 방문 보상
  BARRACK_GOLD: 20,         // 군영 보급: 금(냥)
  BARRACK_GINSENG: 10,      // 군영 보급: 인삼 개수
  // 지방성 버프 (신규) — 아군 성 방문. 버프 종류는 동일, 지속만 서울에서 먼 만큼 길어짐
  VILLAGE_BUFF_BONUS: 0.15, // 공/방 보너스 (0.15 = +15%)
  VILLAGE_BUFF_MIN: 600,    // 서울 근처 성 = 10분(게임초)
  VILLAGE_BUFF_MAX: 1800,   // 최원거리 성 = 30분(게임초)
  VILLAGE_BUFF_NEAR_KM: 15, // 이 거리 이하면 MIN 적용
  VILLAGE_BUFF_FAR_KM: 60,  // 이 거리 이상이면 MAX 적용 (사이는 비례)
  // 적국 성 디버프 — 거리 무관 일괄. 적진 압박(아군 성 버프의 반대)
  VILLAGE_DEBUFF: 0.05,     // 공/방 감소율 (0.05 = -5%)
  VILLAGE_DEBUFF_DUR: 600,  // 디버프 지속(게임초) — 적국 성 반경 진입 시 갱신
  // 떠돌이 상단
  CARAVAN_WAIT_RANGE: 500,  // 이 거리 안에서 부른 경우에만 상단이 정차(m)
  // 몹 (신규) — 플레이어 주변을 배회하는 야수·도적. 클릭해서 사냥, 처치 시 드롭
  MOB_BEAST_COUNT: 9,       // 유지할 야수(개·늑대) 수 — 반경을 넓혔으므로 밀도 유지를 위해 증원
  MOB_BANDIT_COUNT: 4,      // 유지할 도적·패잔병 수 (바글거리지 않게 적게)
  MOB_SPAWN_MIN: 200,       // 플레이어 기준 생성 최소 반경(m)
  MOB_SPAWN_MAX: 1100,      // 생성 최대 반경(m) — 700이면 좁은 링에만 몰려 주변이 텅 빈다
  MOB_MIN_GAP: 150,         // 몹끼리 최소 간격(m) — 뭉치지 않게
  MOB_DESPAWN: 2000,        // 이 거리보다 멀어지면 사라지고 근처에 새로 생성(m)
  MOB_WANDER: 120,          // 제자리 배회 반경(m)
  MOB_SPEED_MUL: 0.22,      // 배회 이동 속도(기준 속도 대비) — 느긋하게
  MOB_RESPAWN: 90,          // 처치 후 재등장까지(게임초)
  MOB_HUNT_RADIUS: 60,      // 교전 개시 거리(m) — 이 안에 들면 서로 공방 시작
  MOB_CHASE_SPEED_MUL: 0.8, // 교전 중 추격 속도(기준 속도 대비) — 배회보다 빠름
  MOB_LEASH: 400,           // 제자리에서 이만큼 멀어지면 추격 포기하고 귀환(m)
  MOB_DUEL_INTERVAL: 0.9,   // 몹 전투 공방 간격(게임초)
  MOB_PLAYER_DMG: 4,        // 플레이어 1타가 몹 체력에 주는 피해 (공격 배수 적용 전)
  MOB_HP_DOG: 10,           // 들개 체력 (=병사 10명분)
  MOB_HP_WOLF: 20,          // 늑대 체력
  MOB_HP_DESERTER: 25,      // 패잔병 체력
  MOB_HP_BANDIT: 30,        // 도적 체력
  BEAST_GOLD: 1,            // 야수 드롭: 금(냥)
  BEAST_GINSENG: 1,         // 야수 드롭: 인삼(개)
  BEAST_DMG: 1,             // 야수 반격 1타 피해(병력, 방어 배수 적용 전)
  BANDIT_GOLD: 3,           // 도적·패잔병 드롭: 금(냥)
  BANDIT_GINSENG: 1,        // 도적·패잔병 드롭: 인삼(개)
  BANDIT_DMG: 2,            // 도적 반격 1타 피해(병력)
  // 우두머리 몹 — 같은 종류의 강화 변종 (우두머리 들개/늑대, 패잔병/도적 우두머리)
  MOB_BOSS_PCT: 0.22,       // 생성 시 우두머리로 나올 확률 (0.22 = 22%)
  MOB_ATK_MUL: 1.5,         // 몹 공격력 전역 배수 — 개체 표를 안 건드리고 한 번에 조절
  MOB_DEF_MUL: 1.5,         // 몹 방어력(=체력) 전역 배수
  MOB_BOSS_HP_MUL: 1.5,     // 우두머리 체력 배수 (일괄 1.5배)
  MOB_BOSS_DROP_MUL: 2,     // 우두머리 드롭 배수 — 체력만 늘면 잡을 이유가 없으므로
  // 좀도둑 (황금고블린 계열) — 반격하지 않고 도망만 친다. 놓치면 사라짐
  MOB_THIEF_COUNT: 1,       // 동시 등장 최대 수
  MOB_THIEF_PCT: 0.06,      // 정원 보충 시도마다 이 확률로만 등장 → 빈도 매우 낮음
  MOB_THIEF_RESPAWN: 900,   // 처치·도주 후 재등장 대기(게임초)
  MOB_THIEF_SPEED_MUL: 0.65,// 도주 속도(기준 속도 대비) — 30% 하향: 너무 어렵다는 피드백
  MOB_THIEF_ESCAPE: 30,     // 이만큼(게임초) 도망에 성공하면 사라진다
  THIEF_GOLD: 12,           // 좀도둑 드롭: 금(냥) — 40% 하향(도주 하향과 세트)
  THIEF_GINSENG: 1,         // 좀도둑 드롭: 인삼(개)
  THIEF_DMG: 0,             // 반격 없음 (0=무손실)
  // 학당 (교육 거점) — 영구 연구. 진영 편향은 data.js ACADEMY_RESEARCH의 jin 오버라이드
  ACADEMY_RADIUS: 200,      // 학당 이용 반경(m)
  ACADEMY_COST: 15,         // 연구 1회 비용(냥)
  ACADEMY_TIME: 180,        // 연구 소요(게임초)
  ACADEMY_MAX: 10,          // 항목당 최대 연구 단계 — 무한 인플레 방지
  ACADEMY_TACTICS_INC: 0.0135, // 병법 1회당 이동속도 증가율
  ACADEMY_FORMATION_INC: 0.013, // 진법 1회당 공격속도 증가율
  // 동맹성 — 모든 수치가 일반 성의 절반(승점·내구도)
  ALLY_MUL: 0.5,            // 동맹성 배수

  /* 회피 (2026-08-07 신설) — 맞는 쪽이 굴려 그 공격을 통째로 무력화한다.
   * ⚠ squad.js(양판 0-diff)가 이 두 키를 읽는다 → **부모판 표에도 같은 키가 있어야 한다.**
   *   없으면 부모에서 undefined 가 섞여 NaN 으로 조용히 번진다(npm run sync 가 검사한다). */
  DODGE_BASE: 0.03,         // 기본 회피 확률 — 아이템 없이도 이만큼은 피한다
  DODGE_MAX: 0.6,           // 상한 — 아이템을 아무리 쌓아도 여기까지
  /* 장착 아이템이 이속·공속·공격·방어에 줄 수 있는 최대 보정. 1 = +100%(2배).
   * ⚠ 밸런스보다 **오타 방어**가 주 목적이다 — 툴에서 5(=+5%) 대신 500 을 치면 0.05 가
   *   5.0 이 되어 6배가 된다. 상한이 없으면 그 판은 조용히 무적이 되고, 사람은 아이템이
   *   아니라 전투 공식을 의심하게 된다. 아래쪽(-0.9)은 squad.js itemMul 이 고정으로 막는다. */
  ITEM_MUL_MAX: 1,
  /* 소모품(물약)이 배수 축에 줄 수 있는 최대. 장착보다 후한 이유: 잠깐 켜졌다 꺼지고,
   * 인삼이 이미 ×3(=+200%)이라 장착 상한(+100%)에 걸리면 옮기는 순간 조용히 반토막 난다. */
  POTION_MUL_MAX: 3,

  /* 전장의 안개 (2026-08-07 신설) — **표시 전용**이다. 게임 로직은 안개를 모른다(js/fog.js 주석) */
  FOG_ON: 1,                // 1=켬 · 0=끔(즉시 전부 걷힌다)
  FOG_REVEAL_R: 700,        // 이 반경(m) 안에 거점이 들어온 동이 열린다
  FOG_DARK: 0.82,           // 안개 짙기 (1이면 완전 검정 — 너무 높으면 '가림막'이 된다)
  FOG_OWN_KNOWN: 1,         // 1=내 진영 영토는 처음부터 열려 있다 · 0=내 땅도 밟아야 열린다
  FOG_BLUR: 40,             // 탐사한 곳 경계를 뭉개는 정도(px) — 0이면 칼같이 잘려 안개가 아니다
  FOG_CLOUD: 0.5,           // 구름 무늬 세기 0~1 — 농담을 만들어 뭉게뭉게 보이게 한다
  FOG_DRIFT: 5,             // 구름이 흐르는 속도(px/초) — 크면 어지럽다
  // 성 내구도 (지역 신고가 연동 · 값만 정의됨 — 공성 메커닉 미연결)
  CASTLE_HP_ANCHOR_EOK: 30, // 기준 신고가(억)
  CASTLE_HP_AT_ANCHOR: 1000,// 기준가에서의 내구도
};

/* 관리자 패널 그룹·라벨. [키, 한글라벨, 힌트?]
 * cat = 카테고리 키 — admin.html의 CAT 팔레트가 이 값으로 패널 상단 색을 정한다.
 *       색은 admin.html에서만 정의한다(여기엔 분류만 둔다).
 * ⚠ 새 시스템을 만들면 그 수치도 반드시 여기 올린다 — admin 커버리지 100%가 규율이다.
 *   (검증: test/tune_coverage.js — 미노출·유령·중복이 하나라도 있으면 실패) */
const TUNE_GROUPS = [
  /* ═══════════ 전투 ═══════════ */
  { cat: 'combat', title: '⚔ 전투', items: [
    ['ENGAGE_RANGE', '교전 거리', 'm — 이 거리 안이면 전투 시작'],
    ['ARCHER_RANGE', '궁병 사거리', 'm — 궁병 선제 리치'],
    ['DUEL_INTERVAL', '결투 간격', '게임초 — 작을수록 전투 빠름'],
    ['DUEL_DAMAGE', '결투 1회 사상자', '명'],
    ['GANG_FALLOFF', '다구리 감쇠', '0.6 = 동시 2번째 전투부터 피해 ×0.6씩 (1이면 감쇠 없음)'],
    ['HUNT_RANGE', '적 추격 거리', 'm'],
    ['CRIT_CHANCE', '치명타 확률', '0.1 = 10번 중 1번 (아이템으로 곱해서 올린다)'],
    ['CRIT_MUL', '치명타 배수', '1.5 = 피해 1.5배 (아이템으로 0.1씩 더한다)'],
    ['CRIT_CHANCE_MAX', '치명타 확률 상한', '0.35 = 10번 중 3~4번 — 아이템을 아무리 쌓아도 여기까지'],
    ['DODGE_BASE', '기본 회피 확률', '0.03 = 100번 중 3번 — 맞는 쪽이 굴려 그 공격을 무력화'],
    ['DODGE_MAX', '회피 확률 상한', '0.6 = 10번 중 6번 — 아이템을 아무리 쌓아도 여기까지'],
    ['CRIT_MUL_MAX', '치명타 배수 상한', '2.5 = 피해 2.5배 — 아이템을 아무리 쌓아도 여기까지'],
    ['ARC_HP', '궁병 체력 배수', '0.9 = 병력 -10% (덱스). 과하면 여기부터 내린다'],
    ['ARC_CRIT_C', '궁병 치명타 확률 배수', '1.25 = 10% → 12.5%'],
    ['ARC_CRIT_M', '궁병 치명타 피해 배수', '1.25 = 1.5배 → 1.875배'],
    ['ARC_SPEED', '궁병 이동속도 배수', '1.15 = +15%'],
    ['SPR_HP', '창병 체력 배수', '1.2 = 병력 +20% (몸빵)'],
    ['SPR_CRIT_C', '창병 치명타 확률 배수', '0.8 = 10% → 8%'],
    ['SPR_CRIT_M', '창병 치명타 피해 배수', '0.8 = 1.5배 → 1.2배 (부대전은 피해 2라 반올림에 먹힘 · 몹전에서 보인다)'],
    ['SPR_SPEED', '창병 이동속도 배수', '0.9 = -10%'],
    // 네 번째 칸 'bool' = 에셋 툴의 관리자가 켜기/끄기 스위치로 그린다.
    // 이 판의 admin.html 은 네 번째 칸을 무시하고 숫자칸(0/1)으로 그린다 — 둘 다 동작한다.
    ['INVINCIBLE', '무적모드 (테스트)', '내 부대가 병력을 잃지 않음 — 새로고침 후 적용', 'bool'],
    ['BASE_SPEED', '기준 이동속도', 'm/s(내부값, 1분=1km≈16.67)'],
    ['RETREAT_COST', '후퇴 비용', '냥 — 임의 후퇴 시 소모'],
  ]},
  { cat: 'combat', title: '🔵 공력 (스킬 자원)', items: [
    ['MP_MAX', '공력 최대치', '스킬을 쓰는 데 드는 자원 — 스킬 시스템은 예정'],
    ['MP_START', '시작 공력', '새 게임 시작 시'],
    ['MP_REGEN', '회복 속도', '게임초당 — 2면 100까지 50초'],
  ]},
  { cat: 'combat', title: '⭐ 전직·기병', items: [
    ['ELITE_MUL', '특임대 공/방 배수', '×(공·방 각각)'],
    ['MOUNT_ATK_BONUS', '기병 공격 보너스', '0.3 = +30%'],
    ['MOUNT_SPEED_MUL', '기병 이동 배수', '×'],
  ]},
  { cat: 'terr', title: '🏵 영웅 (진영당 1)', items: [
    ['HERO_TROOPS', '영웅 병력', '명'],
    ['HERO_RESPAWN', '영웅 부활 대기', '게임초 — 전멸 후'],
    ['HERO_PATROL_SPEED', '순찰 이동 배수', '× 기준 이동속도'],
    ['HERO_RESPOND_SPEED', '지원 이동 배수', '× — 순찰보다 빨라야 달려온 느낌'],
    ['HERO_RESPOND_R', '지원 반응 반경', 'm — 이 안의 아군 교전·침입군에 반응'],
    ['HERO_HOLD', '지원 지점 사수', '게임초 — 끝나면 순찰 복귀'],
    ['HERO_SCAN', '위협 재탐색 주기', '실시간 초'],
    ['HERO_CRIT_C', '영웅 치명타 확률 배수', '×'],
    ['HERO_CRIT_M', '영웅 치명타 피해 배수', '×'],
  ]},
  { cat: 'terr', title: '🧙 도사', items: [  // 제목에 수를 박지 않는다 — SAGE_PER_KINGDOM 이 노브다
    ['SAGE_PER_KINGDOM', '진영당 도사 수', '명 — 0이면 도사 없음'],
    ['SAGE_ATK', '축복 · 공격력', '0.05 = +5%'],
    ['SAGE_MOVE', '축복 · 이동속도', '0.03 = +3%'],
    ['SAGE_DEF', '축복 · 방어력', '0.05 = +5%'],
    ['SAGE_BUFF_TIME', '축복 지속', '게임초'],
    ['SAGE_MEET_R', '축복 반경', 'm — 이 안에 들면 받는다'],
    ['SAGE_MEET_CD', '같은 도사 재축복 대기', '게임초'],
    ['SAGE_TALK_R', '말 걸기 거리', 'm'],
    ['SAGE_TALK_GOLD_MIN', '노잣돈 최소', '냥'],
    ['SAGE_TALK_GOLD_MAX', '노잣돈 최대', '냥'],
    ['SAGE_TALK_CD', '노잣돈 쿨다운', '게임초'],
    ['SAGE_SPEED', '배회 속도 배수', '×'],
    ['SAGE_FLEE_SPEED', '도망 속도 배수', '× — 플레이어보다 빨라야 못 잡는다'],
    ['SAGE_FLEE_R', '도망 시작 거리', 'm — 적국 도사'],
    ['SAGE_STEP', '배회 목표 반경', 'm'],
    ['SAGE_PAUSE', '배회 멈춤', '게임초'],
  ]},
  { cat: 'combat', title: '🔥 AI 전쟁 (캠페인)', items: [
    ['AI_WAR_EVERY', '공세 주기', '실시간 초 — 진영이 번갈아 공세'],
    ['AI_WAR_PARTY', '공세 부대 수', '부대 — 1회 공세 투입량'],
    ['AI_FIELD_CAP', '진영 야전 상한', '부대 — 초과 증원 금지(성능 보호)'],
    ['AI_ATTACK_CHANCE', '유휴 점령 진군 확률', '0~1 — 높을수록 적극적'],
    ['AI_WAR_LEAD_BIAS', '1위 견제 가중', '× — 선두 진영 거점을 우선 공격'],
    ['FRONTLINE_RADIUS', '전선 급행 반경', 'm — 목적지가 전선에서 이 안이면 급행'],
    ['FRONTLINE_LINGER', '전선 유지 시간', '게임초 — 전투 후 표식 잔류'],
  ]},

  /* ═══════════ 무기·상점 ═══════════ */
  { cat: 'weapon', title: '🗡 무기 8등급 — 공격 배수', items: [
    ['WEAPON_T1_ATK', '1등급 연습용', '1.00 = 보정 없음(시작 지급)'],
    ['WEAPON_T2_ATK', '2등급 죽(竹)', '1.08 = +8% — 무역상'],
    ['WEAPON_T3_ATK', '3등급 뼈(骨)', '1.15 = +15% — 떠돌이 상단'],
    ['WEAPON_T4_ATK', '4등급 청동', '1.22 = +22% — 국제무역상'],
    ['WEAPON_T5_ATK', '5등급 철', '1.30 = +30% — 미개방(던전 예정)'],
    ['WEAPON_T6_ATK', '6등급 강철', '1.40 = +40% — 미개방'],
    ['WEAPON_T7_ATK', '7등급 제련', '1.52 = +52% — 미개방'],
    ['WEAPON_T8_ATK', '8등급 강화제련', '1.65 = +65% — 미개방'],
  ]},
  { cat: 'weapon', title: '💰 무기 가격', items: [
    ['WEAPON_T2_PRICE', '2등급 가격', '냥 — 무역상'],
    ['WEAPON_T3_PRICE', '3등급 가격', '냥 — 떠돌이 상단'],
    ['WEAPON_T4_PRICE', '4등급 가격', '냥 — 국제무역상'],
    ['WEAPON_T5_PRICE', '5등급 가격', '냥 — 미개방'],
    ['WEAPON_T6_PRICE', '6등급 가격', '냥 — 미개방'],
    ['WEAPON_T7_PRICE', '7등급 가격', '냥 — 미개방'],
    ['WEAPON_T8_PRICE', '8등급 가격', '냥 — 미개방'],
  ]},
  { cat: 'weapon', title: '🏪 상점·경제', items: [
    ['TRADE_RADIUS', '무역상 이용 반경', 'm — 클수록 상점 열기 쉬움'],
    ['WORLD_RADIUS', '국제무역상 이용 반경', 'm'],
    ['WORLD_CYCLE', '국제무역상 등장 주기', '게임초 — 1800 = 30분마다 1회'],
    ['WORLD_STAY', '국제무역상 체류 시간', '게임초 — 300 = 5분 뒤 떠난다'],
    ['START_GOLD', '시작 소지금', '냥'],
    ['GOLD_MAX', '금 최대 보유', '냥 — 초과분 획득 안 됨'],
    ['UNIT_CHANGE_COST', '무기창고 병종변경 비용', '냥'],
  ]},

  /* ═══════════ 거점 건물 ═══════════ */
  { cat: 'build', title: '🏗 건물 공통 (연구)', items: [
    ['BUILDING_MODE', '버프 발동 방식', '', 'enum', ['지속형 — 10초 주둔 → 지속시간 동안 어디서든',
      '범위형 — 건물 반경 안에 있는 동안만', '영구형 — 연구만 끝나면 항상']],
    ['RESEARCH_TIME', '연구 소요', '게임초 — 학당과 같은 180'],
    ['RESEARCH_COST_1', 'Lv.1 연구비', '냥'],
    ['RESEARCH_COST_2', 'Lv.2 연구비', '냥'],
    ['RESEARCH_COST_3', 'Lv.3 연구비', '냥'],
  ]},
  { cat: 'build', title: '📦 병참기지', items: [
    ['DEPOT_MUL', '신속보급 · 병력 (기본)', '1.1 = +10%'],
    ['DEPOT_MUL_1', '└ Lv.1', ''], ['DEPOT_MUL_2', '└ Lv.2', ''], ['DEPOT_MUL_3', '└ Lv.3', ''],
    ['DEPOT_DEF_BONUS', '갑옷수선 · 방어 (기본)', '0.03 = +3%'],
    ['DEPOT_DEF_1', '└ Lv.1', ''], ['DEPOT_DEF_2', '└ Lv.2', ''], ['DEPOT_DEF_3', '└ Lv.3', ''],
    ['DEPOT_BUFF', '병기수선 · 지속 (기본)', '게임초 — 지속형에서만 쓰인다'],
    ['DEPOT_BUFF_1', '└ Lv.1', ''], ['DEPOT_BUFF_2', '└ Lv.2', ''], ['DEPOT_BUFF_3', '└ Lv.3', ''],
    ['DEPOT_RADIUS', '병기수선 · 반경 (기본)', 'm — 범위형에서 병기수선이 이걸 올린다'],
    ['DEPOT_RADIUS_1', '└ Lv.1', ''], ['DEPOT_RADIUS_2', '└ Lv.2', ''], ['DEPOT_RADIUS_3', '└ Lv.3', ''],
    ['DEPOT_SPD_1', '병기수선 · 이속 Lv.1', '영구형에서만 — 0.005 = +0.5%'],
    ['DEPOT_SPD_2', '└ Lv.2', ''], ['DEPOT_SPD_3', '└ Lv.3', ''],
    ['DEPOT_SPD_TOP', '병기수선 Lv.3 이속 덤', '지속·범위형 — 0.01 = +1%'],
    ['DEPOT_DWELL', '발동 주둔시간', '게임초'],
  ]},
  { cat: 'build', title: '🏟 훈련도감', items: [
    ['TRAIN_DEF_BONUS', '체력강화 · 방어 (기본)', '0.03 = +3%'],
    ['TRAIN_DEF_1', '└ Lv.1', ''], ['TRAIN_DEF_2', '└ Lv.2', ''], ['TRAIN_DEF_3', '└ Lv.3', ''],
    ['TRAIN_ATK_BONUS', '전투훈련 · 공격 (기본)', '0.03 = +3%'],
    ['TRAIN_ATK_1', '└ Lv.1', ''], ['TRAIN_ATK_2', '└ Lv.2', ''], ['TRAIN_ATK_3', '└ Lv.3', ''],
    ['TRAIN_CRIT', '진법훈련 · 치명타 확률 (기본)', '0.02 = +2%p — 20% 상한을 넘는 유일한 길'],
    ['TRAIN_CRIT_1', '└ Lv.1', ''], ['TRAIN_CRIT_2', '└ Lv.2', ''], ['TRAIN_CRIT_3', '└ Lv.3', ''],
    ['TRAIN_BUFF', '버프 지속', '게임초'],
    ['TRAIN_DWELL', '발동 주둔시간', '게임초'],
  ]},
  { cat: 'build', title: '🏥 치료소', items: [
    ['CLINIC_BONUS', '의서보급 · 공/방 (기본)', '0.03 = +3%'],
    ['CLINIC_AD_1', '└ Lv.1', ''], ['CLINIC_AD_2', '└ Lv.2', ''], ['CLINIC_AD_3', '└ Lv.3', ''],
    ['TONIC_COST', '탕약 복용비 (기본)', '냥 — 약재강화가 이걸 깎는다'],
    ['TONIC_COST_1', '└ Lv.1', ''], ['TONIC_COST_2', '└ Lv.2', ''], ['TONIC_COST_3', '└ Lv.3', ''],
    ['CLINIC_BUFF', '버프 지속', '게임초'],
  ]},
  { cat: 'build', title: '📚 학당 (영구 연구)', items: [
    ['ACADEMY_RADIUS', '학당 이용 반경', 'm'],
    ['ACADEMY_COST', '연구 1회 비용', '냥 (대치는 data.js에서 별도)'],
    ['ACADEMY_TIME', '연구 소요 시간', '게임초'],
    ['ACADEMY_MAX', '항목당 최대 단계', '회 — 무한 인플레 방지'],
    ['ACADEMY_TACTICS_INC', '병법 1회 이속 증가', '0.0135 = +1.35%'],
    ['ACADEMY_FORMATION_INC', '진법 1회 공속 증가', '0.013 = +1.3%'],
  ]},

  /* ═══════════ 영토 ═══════════ */
  { cat: 'terr', title: '🌫 전장의 안개', items: [   // 표시 전용 — 게임 로직은 안개를 모른다
    ['FOG_ON', '안개 켜기', '가 본 곳만 보인다 — 끄면 즉시 전부 걷힌다', 'bool'],
    ['FOG_REVEAL_R', '탐사 반경', 'm — 이 안에 거점이 들어온 동이 열린다'],
    ['FOG_DARK', '안개 짙기', '0~1 — 1이면 완전 검정'],
    ['FOG_OWN_KNOWN', '내 영토는 알고 시작', '1=켬 · 0=내 땅도 밟아야 열린다'],
    ['FOG_BLUR', '경계 뭉갬', 'px — 0이면 칼같이 잘려 안개가 아니다'],
    ['FOG_CLOUD', '구름 무늬', '0~1 — 농담을 만든다'],
    ['FOG_DRIFT', '흐르는 속도', 'px/초 — 크면 어지럽다'],
  ]},
  { cat: 'terr', title: '🚩 점령·수비대', items: [
    ['CAPTURE_RATE', '초당 점령 상승', '가중치1 기준'],
    ['OFFICE_RADIUS', '거점 영향 반경', 'm(안에서 ×3)'],
    ['GARRISON_TROOPS', '수비대 병력', '명 — ★2 이상'],
    ['GARRISON_TROOPS_MINOR', '★1·동맹성 수비대 병력', '명'],
    ['GARRISON_SQ_S3', '★3+ 수비 부대 수', '부대 — 병종은 보→궁→창 순환'],
    ['GARRISON_SQ_S2', '★2 수비 부대 수', '부대'],
    ['GARRISON_SQ_S1', '★1 수비 부대 수', '부대'],
    ['GARRISON_SQ_ALLY', '동맹성 수비 부대 수', '부대 — 0이면 무방비'],
    ['GARRISON_RESPAWN', '수비대 리스폰', '게임초'],
    ['GARRISON_PATROL_R', '순찰 반경', 'm — 배치 지점 주변'],
    ['GARRISON_PATROL_SPEED', '순찰 속도 배수', '× 기준 이동속도'],
    ['GARRISON_PATROL_PAUSE', '순찰 멈춤', '게임초 — 목표 도착 후 대기'],
  ]},
  { cat: 'terr', title: '🏰 동맹성·성 내구도', items: [
    ['ALLY_MUL', '동맹성 수치 배수', '0.5 = 절반(승점·내구도)'],
    ['CASTLE_HP_ANCHOR_EOK', '내구도 기준 신고가', '억'],
    ['CASTLE_HP_AT_ANCHOR', '기준가 내구도', '기준가일 때의 성 내구도'],
  ]},
  { cat: 'terr', title: '🚨 적 부대', items: [
    ['ROAM_ENEMY_TROOPS', '배회 적 병력', '명'],
  ]},

  /* ═══════════ 이동 ═══════════ */
  { cat: 'move', title: '⛵ 이동수단', items: [
    ['FERRY_SPEED_MUL', '나룻배 속도 배수', '×'],
    ['FERRY_DWELL', '나루터 정차', '실시간 초 — 배속과 무관'],
    ['CARAVAN_SPEED_MUL', '상단 이동 배수', '×(0.5=절반)'],
  ]},
  { cat: 'move', title: '🐫 떠돌이 상단', items: [
    ['CARAVAN_WAIT_RANGE', '상단 정차 요청 거리', 'm — 이 안에서 불러야 기다림'],
  ]},

  /* ═══════════ 아이템 — 효과 축별 6분류 ═══════════
   * 소모 아이템은 "무엇을 올리는가"로 나눈다. 새 아이템을 만들면 해당 축 그룹에 넣고,
   * 축 자체가 새로 생기면 아래 예약 슬롯의 title만 바꿔 쓰면 된다. */
  { cat: 'item', title: '💠 장착 아이템 (유니크)', items: [
    ['ITEM_MUL_MAX', '배수 보정 상한', '1 = +100% — 이속·공속·공격·방어 네 축 공통. 오타 방어용'],
    ['POTION_MUL_MAX', '물약 배수 상한', '3 = +300% — 잠깐 켜지는 값이라 장착보다 후하다'],
  ]},
  { cat: 'item', title: '🛡 아이템 · 방어력', items: [
    /* (추가 예정) 방어력 전용 소모품 */
  ]},
  { cat: 'combat', title: '⚡ 전투력 표시', items: [
    ['POWER_K', '환산 계수', '× — 보이는 숫자 크기만. 전투 결과는 안 바뀐다'],
  ]},
  { cat: 'item', title: '🥓 아이템 · 공격속도 (육포)', items: [
    ['JERKY_ATK_SPEED', '공격속도 배수', '× — 때리는 빈도만'],
    ['JERKY_DURATION', '1개 지속', '실시간 초'],
    ['JERKY_STACK_MAX', '누적 최대', '개'],
    ['JERKY_MAX', '보유 최대', '개'],
    ['START_JERKY', '시작 지급', '개'],
  ]},
  { cat: 'item', title: '🌿 아이템 · 이동속도 (인삼)', items: [
    ['GINSENG_MOVE_MUL', '이동속도 배수', '× — 배속이 아니라 행군 속도만'],
    ['GINSENG_DURATION', '1개 지속', '실시간 초'],
    ['GINSENG_STACK_MAX', '누적 최대', '개 — 60초×5=최대 5분'],
    ['GINSENG_MAX', '보유 최대', '개'],
    ['START_GINSENG', '시작 지급', '개'],
  ]},
  { cat: 'item', title: '🫚 아이템 · 홍삼 (축 미정)', items: [
    /* (비워 둠) 2026-08-06 개편에서 이동속도를 인삼에 넘기고 아이템을 회수했다.
     * 다른 축으로 부활시킬 때 여기에 키를 넣는다 — 자리를 지워 버리면 잊는다. */
  ]},
  { cat: 'item', title: '➕ 아이템 · 예약 슬롯', items: [
    /* (추가 예정) 새 효과 축이 생기면 이 그룹의 title을 바꿔 쓴다 */
  ]},
  { cat: 'item', title: '🪙 필드 보급품 (동전·봇짐)', items: [
    ['COIN_GOLD', '동전 획득 금', '냥'],
    ['MED_BUFF', '봇짐 공/방 버프 지속', '게임초'],
    ['MED_BONUS', '봇짐 공/방 보너스', '0.1 = +10% (치료소 연구와 무관한 아이템 자체 값)'],
    ['ITEM_SPAWN_INTERVAL', '아이템 생성 주기', '게임초'],
    ['ITEM_LIFETIME', '아이템 소멸', '게임초'],
    ['ITEM_PICKUP_RADIUS', '자동 획득 반경', 'm'],
  ]},

  /* ═══════════ 몹 — 동물 / 사람 / 공통 / 특수 ═══════════
   * ⚠ 여우·곰·표범의 체력·드롭은 data.js의 MOB_TYPES에 리터럴로 박혀 있어 여기 없다.
   *   개체별 편차를 표 한 줄로 두려는 설계(mobStat 참조) — 조절하려면 data.js를 고친다. */
  { cat: 'mob', title: '🐺 몹 · 동물 (야수)', note: '⚠ 여우·곰·표범의 체력·드롭·출현빈도는 data.js의 MOB_TYPES에 직접 박혀 있어 여기서 조절되지 않는다(개체별 편차를 표 한 줄로 두려는 설계 — mobStat 참조). 아래 값은 들개·늑대와 야수 공통 기본값이다.', items: [
    ['MOB_BEAST_COUNT', '야수 수', '마리 — 개·늑대·여우·곰·표범'],
    ['MOB_HP_DOG', '들개 체력', '병사 명분'],
    ['MOB_HP_WOLF', '늑대 체력', '병사 명분'],
    ['BEAST_GOLD', '야수 드롭 금', '냥 (개체 오버라이드 없을 때)'],
    ['BEAST_GINSENG', '야수 드롭 인삼', '개'],
    ['BEAST_DMG', '야수 반격 피해', '명/1타 (0=무손실)'],
  ]},
  { cat: 'mob', title: '🥷 몹 · 사람 (도적·패잔병)', items: [
    ['MOB_BANDIT_COUNT', '도적 수', '명 — 도적·패잔병'],
    ['MOB_HP_BANDIT', '도적 체력', '병사 명분'],
    ['MOB_HP_DESERTER', '패잔병 체력', '병사 명분'],
    ['BANDIT_GOLD', '도적 드롭 금', '냥'],
    ['BANDIT_GINSENG', '도적 드롭 인삼', '개'],
    ['BANDIT_DMG', '도적 반격 피해', '명/1타 (0=무손실)'],
  ]},
  { cat: 'mob', title: '⚙ 몹 · 공통 규칙 (배치·교전)', items: [
    ['MOB_SPAWN_MIN', '생성 최소 반경', 'm'],
    ['MOB_SPAWN_MAX', '생성 최대 반경', 'm'],
    ['MOB_MIN_GAP', '몹끼리 최소 간격', 'm — 뭉침 방지'],
    ['MOB_DESPAWN', '소멸 거리', 'm — 멀어지면 근처에 재배치'],
    ['MOB_WANDER', '배회 반경', 'm'],
    ['MOB_SPEED_MUL', '배회 속도', '×(기준 속도 대비)'],
    ['MOB_RESPAWN', '재등장', '게임초'],
    ['MOB_HUNT_RADIUS', '교전 개시 거리', 'm — 궁병은 2배 리치'],
    ['MOB_CHASE_SPEED_MUL', '추격 속도', '×(기준 속도 대비)'],
    ['MOB_LEASH', '추격 포기 거리', 'm — 제자리 기준'],
    ['MOB_DUEL_INTERVAL', '공방 간격', '게임초 — 작을수록 전투 빠름'],
    ['MOB_PLAYER_DMG', '내 1타 피해', '몹 체력 (무기·버프 배수 적용)'],
  ]},
  { cat: 'mob', title: '👑 몹 · 우두머리', items: [
    ['MOB_BOSS_PCT', '우두머리 출현 확률', '0.22 = 22%'],
    ['MOB_ATK_MUL', '몹 공격력 전역 배수', '× — 모든 몹 반격 피해에 곱함'],
    ['MOB_DEF_MUL', '몹 방어력 전역 배수', '× — 몹은 체력이 곧 맷집'],
    ['MOB_BOSS_HP_MUL', '우두머리 체력 배수', '× (1.5배)'],
    ['MOB_BOSS_DROP_MUL', '우두머리 드롭 배수', '×'],
  ]},
  { cat: 'mob', title: '🦹 몹 · 좀도둑 (도망형)', items: [
    ['MOB_THIEF_COUNT', '동시 등장', '명'],
    ['MOB_THIEF_PCT', '출현 확률', '0.06 = 매우 낮음'],
    ['MOB_THIEF_RESPAWN', '재등장', '게임초'],
    ['MOB_THIEF_SPEED_MUL', '도주 속도', '×(기준 속도 대비)'],
    ['MOB_THIEF_ESCAPE', '도주 성공 시간', '게임초 — 넘기면 사라짐'],
    ['THIEF_GOLD', '드롭 금', '냥'],
    ['THIEF_GINSENG', '드롭 인삼', '개'],
    ['THIEF_DMG', '반격 피해', '명/1타 (0=반격 없음)'],
  ]},

  /* ═══════════ 지방 (시즌0 비활성 — SUPPORT_GEO가 비어 있으면 화면에 안 나온다) ═══════════ */
  { cat: 'world', title: '🏯 지방성 방문 보상', items: [
    ['VILLAGE_GOLD', '지방성 지원 금', '냥 — 아군 지방성 방문 보상'],
    ['VILLAGE_RADIUS', '방문 판정 반경', 'm'],
    ['VILLAGE_COOLDOWN', '재보상 쿨다운', '게임초'],
  ]},
  { cat: 'world', title: '🏯 지방성 버프 · 군영 보급', items: [
    ['BARRACK_GOLD', '군영 보급 금', '냥 — 아군 병영 방문'],
    ['BARRACK_GINSENG', '군영 보급 인삼', '개'],
    ['VILLAGE_BUFF_BONUS', '성 버프 공/방', '0.15 = +15%'],
    ['VILLAGE_BUFF_MIN', '성 버프 최소 지속', '게임초 — 서울 근처(600=10분)'],
    ['VILLAGE_BUFF_MAX', '성 버프 최대 지속', '게임초 — 최원거리(1800=30분)'],
    ['VILLAGE_BUFF_NEAR_KM', '근거리 기준', 'km 이하 = 최소 지속'],
    ['VILLAGE_BUFF_FAR_KM', '원거리 기준', 'km 이상 = 최대 지속'],
    ['VILLAGE_DEBUFF', '적국 성 디버프', '0.05 = 공/방 -5% (거리 무관)'],
    ['VILLAGE_DEBUFF_DUR', '디버프 지속', '게임초'],
  ]},
  { cat: 'world', title: '🏘 읍·면 부락 지원품', items: [
    ['UPMYUN_GOLD', '지원품 금', '냥 — 아군 읍·면 클릭 보상'],
    ['UPMYUN_GINSENG', '지원품 인삼', '개'],
    ['UPMYUN_RADIUS', '수령 판정 반경', 'm'],
    ['UPMYUN_COOLDOWN', '재수령 쿨다운', '게임초'],
  ]},
  { cat: 'world', title: '⚔ 적국 도시 공격', items: [
    ['CITY_HP', '성 수비군 병력(체력)', '명 — 클수록 함락 어려움(≈5부대)'],
    ['CITY_ATTACK_CD_HOURS', '함락 후 재공격 불가', '실시간 시간'],
  ]},
  { cat: 'world', title: '🎁 특수 아이템 (설계 예정)', items: [
    ['SPECIAL_SPAWN_HOURS', '소환 주기', '실시간 시간'],
    ['SPECIAL_LIFE_HOURS', '소환 후 소멸', '실시간 시간'],
    ['SPECIAL_DUD_PCT', '꽝 확률', '% (0~100)'],
  ]},
];
if (typeof window !== 'undefined') { window.TUNE_DEFAULTS = TUNE_DEFAULTS; window.TUNE_GROUPS = TUNE_GROUPS; }
