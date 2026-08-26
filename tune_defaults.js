/* ===================================================================
 * 밸런스 수치 단일 출처 — game.js와 admin.html이 공유한다.
 * game.js: 이 TUNE_DEFAULTS를 localStorage('mapgo_tune') 오버라이드로 덮어 TUNE 생성.
 * admin.html: TUNE_GROUPS로 편집 UI를 그리고 오버라이드를 저장한다.
 * 두 파일 다 클래식 <script>라 최상위 const가 서로 보인다.
 * =================================================================== */
const TUNE_DEFAULTS = {
  // 전투
  BASE_SPEED: 1000 / 60, PLAYER_BASE_MOVE_MUL: 2.925, ENGAGE_RANGE: 50, SPEAR_RANGE: 75, ARCHER_RANGE: 150,
  /* ⌨ WASD 조작 — 임시값, 원판과 비교해 G-8 측정에서 확정. */
  WASD_SPRINT_MUL: 3, WASD_ATK_RANGE: 50, WASD_ATK_ARC: 300, WASD_ATK_CD: 0.45,
  ARROW_BOW_FORWARD: 0.28,   // 화살 발사점 — 걷기 칸 폭 대비 활 위치(0=몸 중심 · 0.5=칸 끝)
  /* 2026-08-18 — 0.45초 좌클릭은 원판 결투보다 3.4배 잦으므로 부대에만 피해 배수와
   * 거리순 감쇠를 건다. 몹 피해는 그대로 유지한다. */
  WASD_ATK_SQUAD_MUL: 0.5,
  WASD_SWING_FALLOFF_2: 0.6, WASD_SWING_FALLOFF_3: 0.35,
  WASD_CAM_K: 6, WASD_ROT_DPS: 90, WASD_ZOOM_MIN: 13, WASD_ZOOM_MAX: 19,
  WASD_PITCH_MAX: 60, WASD_SPEED_MUL: 1, WASD_CAM_GRAB_DELAY_MS: 2200,
  WASD_CAM_YIELD_MAX_MS: 2200,
  /* 던전 B1 — 임시값, G-8 측정에서 확정. 시간은 실시간 ms다. */
  DUNGEON_EXPEDITION_STRENGTH_MUL: 1.6, DUNGEON_EXPEDITION_COUNT: 3,
  DUNGEON_FIXED_ZOOM: 18, DUNGEON_WASD_SPEED_MUL: 1,
  DUNGEON_FADE_MS: 500, DUNGEON_MOB_DENSITY: 1,
  DUNGEON_MOB_SPEED_MUL: 2.2, // 2026-08-22 — 좁은 던전에서 지상 속도는 멈춘 듯 보였다
  DUNGEON_FAIL_EXIT_OFFSET_M: 90, DUNGEON_GATE_RADIUS_M: 180,
  DUNGEON_WALL_CLEARANCE_M: 3, DUNGEON_CHECK_MS: 250,
  TOWER_MOB_POWER_MUL: 1.5,           // 탑 1층 도깨비 체력 배수
  TOWER_T2_POWER_MUL: 2.0,            // 탑 2층 — 1층의 약 1.3배
  TOWER_T3_POWER_MUL: 2.6,            // 탑 3층 — 2층의 1.3배. 꼭대기
  DUNGEON_B3_POWER_MUL: 1.7,          // 지하 3층 — B2(1.3)의 1.3배
  DUNGEON_B4_POWER_MUL: 2.2,          // 지하 4층 — B3의 1.3배. 최하층
  TOWER_EXPEDITION_STRENGTH_MUL: 2.4, // 세뇌군 병력 — 지상 야전부대 기준
  TOWER_EXPEDITION_COUNT: 3,          // 세뇌군 부대 수
  MOB_HP_GANGSI: 50, MOB_HP_SKELETON: 55,
  /* 2026-08-23 — 새 도깨비 6종. 지하(땅·솥)는 강시·해골보다 강하고 탑 종은
   * 그 위, 장수는 왕 다음가는 준우두머리다. 층 배수는 층 표가 따로 곱한다. */
  MOB_HP_DOKKAEBI_EARTH: 85, MOB_HP_DOKKAEBI_POT: 110,
  MOB_HP_DOKKAEBI_ICE: 90, MOB_HP_DOKKAEBI_FAT: 105,
  MOB_HP_DOKKAEBI_SAGE: 75, MOB_HP_DOKKAEBI_GENERAL: 150,
  STAMINA_MAX_SEC: 5, STAMINA_DRAIN_PER_SEC: 1, STAMINA_REGEN_PER_SEC: 1,
  DUEL_INTERVAL: 1.54, DUEL_DAMAGE: 2, HUNT_RANGE: 1500, PLAYER_TARGET_LEASH: 300,
  HEAL_INTERVAL: 10,       // 야전 부상병 1명 회복 주기(게임초)
  PERMA_RATE: 0.35,        // 2026-08-22 — 0.2는 피해의 80%가 저절로 돌아와 위기감이 없었다
  BATTLE_BREAK_RANGE: 75, // 근접 교전거리의 1.5배 — 멀어지면 유령 교전을 정리
  AI_REACT_AFTER_BATTLE: 0.5, // 전투가 끝난 적이 다시 판단하기까지(초) — 이 값만 짧다. 전체 AI 쿨다운을 줄이면 경로 서버가 폭주한다
  // 협공 피해 — 첫 교전 ×1, 두 번째 ×0.8, 세 번째 이후 ×0.5.
  // 세 번째 이후를 더 깎지 않아 포위가 오래 끌리면서도 공격자가 무의미해지지 않게 한다.
  GANG_FALLOFF: 0.8,
  GANG_FALLOFF_THIRD: 0.5,
  HIT_FLASH_MS: 140, HIT_KNOCKBACK_PX: 10, MOB_HIT_RECOIL_PX: 4, HIT_FLOAT_LIMIT_PER_SEC: 4,
  /* 타격 피드백 4등급 — 임시값, G-8 측정에서 확정. */
  HIT_FX_STOP_1_MS: 60, HIT_FX_STOP_2_MS: 90, HIT_FX_STOP_3_MS: 120, HIT_FX_STOP_4_MS: 160,
  HIT_FX_SHAKE_1_PX: 2, HIT_FX_SHAKE_2_PX: 3.5, HIT_FX_SHAKE_3_PX: 6.5, HIT_FX_SHAKE_4_PX: 12,
  HIT_FX_FLASH_1_ALPHA: 0.06, HIT_FX_FLASH_2_ALPHA: 0.14, HIT_FX_FLASH_3_ALPHA: 0.26, HIT_FX_FLASH_4_ALPHA: 0.46,
  HIT_FX_DAMAGE_1_SCALE: 0.9, HIT_FX_DAMAGE_2_SCALE: 1.15, HIT_FX_DAMAGE_3_SCALE: 1.55, HIT_FX_DAMAGE_4_SCALE: 2,
  HIT_FX_SHAKE_DECAY_PX_PER_SEC: 20, HIT_FX_FLASH_DECAY_PER_SEC: 2,
  HIT_FX_ZOOM_PUNCH: 0.015, HIT_FX_ZOOM_DECAY_PER_SEC: 0.06,
  HIT_SPARK_LIMIT_PER_SEC: 12, // 2026-08-26 — 실시간 초당 상한으로 20배속 타격의 DOM 폭주 방지
  SKILL1_RING_M: 26,           // 2026-08-26 — 전용 반경 함수가 없을 때 쓰는 스킬1 발동 링(m)
  SKILL3_RING_M: 44,           // 2026-08-26 — 전용 반경 함수가 없을 때 쓰는 스킬3 발동 링(m)
  ADVISOR_SHOW_SEC: 8,         // 손절부인 배너 표시 시간(실시간 초)
  ADVISOR_GAP_SEC: 12,         // 배너 간 최소 간격(게임초) — 겹침 방지
  ADVISOR_INTRO_DELAY_SEC: 2,  // 입성 안내까지 대기(게임초)
  ADVISOR_MERIT_TIP_SEC: 25,   // 전과 안내까지 대기(게임초)
  ADVISOR_MP_TIP_PCT: 30,      // 공력 안내 문턱(% · 시작 50%보다 낮아야 즉발 안 함)
  ADVISOR_INJURED_TIP: 12,     // 부상병 조언 문턱 — 이 인원 이상 쌓이면 치료소를 권한다
  ADVISOR_RESEARCH_TIP_GOLD: 40, // 개발 조언 문턱 — 연구 1단계를 두 번 하고도 남는 소지금
  SIEGE_ALERT_SEC: 6,          // 성 공격 상단 알림 표시 시간(실시간 초)
  SFX_MAX_PER_SEC: 6,
  SFX_HIT_VOLUME: 0.2, SFX_HIT_FREQ: 110, SFX_HIT_MS: 65,
  SFX_COIN_VOLUME: 0.18, SFX_COIN_FREQ: 880, SFX_COIN_MS: 140,
  SFX_CAPTURE_VOLUME: 0.22, SFX_CAPTURE_FREQ: 392, SFX_CAPTURE_MS: 480,
  /* 파일 전투음·공성 군중음 — 임시값, G-8 측정에서 확정. */
  SFX_FILE_VOLUME: 0.55,
  SFX_BOSS_PITCH: 0.8,
  SFX_HIT_PITCH_JITTER: 0.08,
  SFX_BOW_HIT_DELAY_MS: 320,
  /* 2026-08-26 — 0.045는 공성 BGM 아래로 묻혀 교정한 군중 베드도 역할을 못 했다. */
  SFX_CROWD_BED_VOLUME: 0.14, SFX_CROWD_SURGE_VOLUME: 0.08,
  /* 2026-08-26 — 3.5초 유예는 공격 텀마다 꺼져 지속음이 깜빡이는 소리로 들렸다. */
  SFX_CROWD_CROSSFADE_SEC: 1, SFX_CROWD_NEAR_PX: 320, SFX_SIEGE_IDLE_STOP_MS: 12000,
  /* 2026-08-26 — 피크를 맞춘 사건 음원을 성격별 네 게인으로 묶고 귀로 확정할 출발값을 둔다. */
  SFX_UI_VOLUME: 0.30, SFX_FLOW_VOLUME: 0.45,
  SFX_CINE_VOLUME: 0.65, SFX_ALERT_VOLUME: 0.55,
  SFX_UI_MIN_GAP_MS: 60,
  /* 2026-08-26 — 잦은 UI음 재생속도 흔들기 폭. 0.06은 ±6%, 0이면 고정 피치다.
   * 클릭·개폐·동전·아이템에만 적용하고 연출·경보는 고정한다. */
  SFX_UI_PITCH_JITTER: 0.06,
  /* 배경음악 — 볼륨은 임시값이며 사용자가 귀로 확정. 시간은 실시간 초. */
  BGM_VOLUME: 0.18, BGM_CROSSFADE_SEC: 2.5, BGM_PRELOAD_SEC: 10,
  BGM_INTRO_FANFARE_SEC: 0,
  /* 연속 상한가 — 아래 수치는 모두 임시값이며 G-8 측정에서 확정. */
  KILL_STREAK_WINDOW_SEC: 20,
  KILL_STREAK_STEP_1: 3, KILL_STREAK_STEP_2: 5, KILL_STREAK_STEP_3: 8,
  KILL_STREAK_GOLD_BONUS_1: 0.1, KILL_STREAK_GOLD_BONUS_2: 0.25, KILL_STREAK_GOLD_BONUS_3: 0.5,
  KILL_STREAK_DROP_BONUS_1: 0.25, KILL_STREAK_DROP_BONUS_2: 0.5, KILL_STREAK_DROP_BONUS_3: 1,
  KILL_STREAK_FLOAT_LIMIT_PER_SEC: 2,
  KILL_STREAK_FLOAT_MS: 1250, KILL_STREAK_FLOAT_Y_PX: 145,
  SFX_STREAK_VOLUME: 0.2, SFX_STREAK_FREQ: 520, SFX_STREAK_MS: 260,
  TARGET_RING_SIZE_PX: 68, TARGET_RING_PULSE_MS: 900, TARGET_HP_SCALE: 1.35,
  BATTLE_PAIR_RING_SIZE_PX: 58, BATTLE_PAIR_HUE_BASE: 8, BATTLE_PAIR_HUE_STEP: 67,
  BATTLE_IDLE_BRIGHTNESS: 0.62, BATTLE_IDLE_SATURATION: 0.4,
  FACE_FLIP_DEADZONE_PX: 8,
  FACE_FLIP_HOLD_MS: 350,
  FACE_FLIP_CONFIRM_MS: 250,
  FACE_FLIP_MOVE_PX: 0.6,
  CROWD_EASE_MS: 300,
  CROWD_CLAMP_X_PX: 180, CROWD_CLAMP_Y_PX: 260,
  /* 2026-08-14 사용자 결정: 혼전 분산 **기본 끔**(2 = 어떤 그룹도 안 흩음).
   * 실측: 공성 35초에 슬롯 배정 30회·해제 29회 — 그룹 인원이 상한 경계를 넘나들 때마다
   * 전원이 붙었다 떨어지며 300ms 미끄러짐 반복 = "순간이동·한 줄 세움"의 잔여 원인.
   * 그리는 위치는 항상 실제 위치가 진실이 되게 한다. 기계는 남아 있으니
   * 되살리려면 admin 에서 이 값을 12 정도로 올리면 된다. */
  CROWD_SPREAD_MAX: 2,
  // 전직·기병
  ELITE_MUL: 1.25, MOUNT_ATK_BONUS: 0.3, MOUNT_SPEED_MUL: 5 / 3,
  CAV_ATK_RANGE_MUL: 1.6, // 2026-08-22 — 기병 근접 리치를 보행 병종보다 길게 한다(궁병 제외)
  // 무기 8등급 (검·활·창 셋트) — 공격 배수
  WEAPON_T1_ATK: 1.00, WEAPON_T2_ATK: 1.08, WEAPON_T3_ATK: 1.15, WEAPON_T4_ATK: 1.22,
  WEAPON_T5_ATK: 1.30, WEAPON_T6_ATK: 1.40, WEAPON_T7_ATK: 1.52, WEAPON_T8_ATK: 1.65,
  // 무기 8등급 — 가격(냥). 1등급은 시작 지급이라 가격 없음
  WEAPON_T2_PRICE: 10, WEAPON_T3_PRICE: 15, WEAPON_T4_PRICE: 25,
  WEAPON_T5_PRICE: 40, WEAPON_T6_PRICE: 60, WEAPON_T7_PRICE: 90, WEAPON_T8_PRICE: 130,
  WORLD_RADIUS: 150, START_GOLD: 30,   // 시작 소지금 (2026-08-07: 10 → 30, 사용자 지시)
  /* 치명타 — 기본 5번에 1번, 터지면 피해 2배.
   * 2026-08-12 사용자 지시: CRIT_CHANCE 0.1→0.2 · CRIT_MUL 1.5→2.0.
   * 상한이 따로 있는 이유: 보정은 **아이템으로만** 올리는데 상한이 없으면 아이템을
   * 쌓을수록 전투가 무의미해진다. 확률은 곱연산(+100% = 2배 = 10번에 2번),
   * 배수는 덧셈(+0.1 = 1.6배)이라 아이템을 0.1 단위로 얹을 수 있다.
   * 상한 돌파는 나중에 아이템 설계를 보고 이 숫자만 올리면 된다. */
  CRIT_CHANCE: 0.2, CRIT_MUL: 2.0,
  /* 2026-08-08 상한 상향(0.2→0.35 · 2→2.5): 서적·활이 크리 축이라
   * 최상급 서적(+18%p)이 지나치게 잘리지 않도록 크리 빌드의 상한 여지를 둔다. */
  CRIT_CHANCE_MAX: 0.35, CRIT_MUL_MAX: 2.5,
  /* 병종 개성 — 보병이 기준(전부 1.0)이고 궁병=덱스·창병=몸빵.
   * 규칙: 어느 축도 기준값의 25%를 넘지 않는다(사용자 결정 2026-08-05).
   * ⚠ 크리 상한(CRIT_*_MAX)에는 이 배수를 곱하지 않는다. 곱하면 궁병 상한이 2.5배가
   *   되어 '최대 2배' 약속이 깨진다 — 대신 궁병은 높게 시작하고 아이템 여유가 적다.
   * ⚠ 궁병 체력이 -10% 뿐인 이유: 옛 frail(패배 시 35% 추가피해)이 유효 체력 -26%
   *   짜리였는데 대가인 선제사격은 부대전에서 1% 수준이었다. frail 을 없애면서
   *   그 적자를 여기서 정산한 값이다. 더 약하게 하려면 여기부터 내린다(0.85). */
  ARC_HP: 0.9, ARC_CRIT_C: 1.25, ARC_CRIT_M: 1.25, ARC_SPEED: 1.15,
  ARC_ATK: 0.75,           // 궁병 공격 배수 — 비대칭 사거리(일방 사격)의 대가. 1 로 되돌리면 예전 세기다
  ARC_STATIONARY_SEC: 3,        // 2026-08-22 — 같은 자리에서 사격이 무뎌지기까지(게임초)
  ARC_STATIONARY_ATK_MUL: 0.55, // 2026-08-22 — 제자리 사격이 무뎌진 동안의 공격 배수
  ARC_STATIONARY_RESET_M: 25,   // 2026-08-22 — 이 거리 이상 움직이면 즉시 원래 사격으로 복귀(m)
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
  CASTLE_ZOOM_EXP: 0.5,     // 성 표시 크기의 줌 민감도 — 1.0=지도와 동일(옛 값) · 0.35=다른 건물과 동일
  RESEARCH_TIME: 45,                                             // 연구 소요(게임초) — 짧게 기다리고 크게 오른다
  RESEARCH_COST_1: 15, RESEARCH_COST_2: 20, RESEARCH_COST_3: 25, // Lv.1/2/3 연구비(냥)
  // 병참기지 — 신속보급(병력) · 갑옷수선(방어) · 병기수선(유지력: 모드에 따라 지속/반경/이속)
  DEPOT_MUL: 1.1,        DEPOT_MUL_1: 1.2,    DEPOT_MUL_2: 1.35,   DEPOT_MUL_3: 1.5,
  DEPOT_DEF_BONUS: 0.03, DEPOT_DEF_1: 0.06,   DEPOT_DEF_2: 0.10,   DEPOT_DEF_3: 0.15,
  DEPOT_BUFF: 600,       DEPOT_BUFF_1: 660,   DEPOT_BUFF_2: 720,   DEPOT_BUFF_3: 780,   // 지속형
  DEPOT_RADIUS: 160,     DEPOT_RADIUS_1: 180, DEPOT_RADIUS_2: 200, DEPOT_RADIUS_3: 220, // 범위형
  DEPOT_SPD_1: 0.005,    DEPOT_SPD_2: 0.01,   DEPOT_SPD_3: 0.015,                       // 영구형
  DEPOT_SPD_TOP: 0.01,   // 지속·범위형에서 병기수선 Lv.3 이 얹어 주는 이동속도 덤
  DEPOT_DWELL: 10,
  // 훈련도감 — 체력강화(방어) · 전투훈련(공격) · 진법훈련(치명타 확률)
  TRAIN_DEF_BONUS: 0.03, TRAIN_DEF_1: 0.06, TRAIN_DEF_2: 0.10, TRAIN_DEF_3: 0.15,
  TRAIN_ATK_BONUS: 0.03, TRAIN_ATK_1: 0.06, TRAIN_ATK_2: 0.10, TRAIN_ATK_3: 0.15,
  /* ⚠ 진법훈련은 치명타 확률 상한(CRIT_CHANCE_MAX)을 **넘는 유일한 길**이다(사용자 결정).
   *   상한 안에 넣으면 아이템으로 이미 20% 인 사람에게 180냥이 아무 일도 안 한다. %p 덧셈. */
  TRAIN_CRIT: 0.02, TRAIN_CRIT_1: 0.04, TRAIN_CRIT_2: 0.07, TRAIN_CRIT_3: 0.10,
  TRAIN_BUFF: 900, TRAIN_DWELL: 10,
  // 치료소 — 탕약연구(해금·Lv.1뿐) · 약재강화(복용비) · 의서보급(공/방)
  CLINIC_BONUS: 0.03, CLINIC_AD_1: 0.06, CLINIC_AD_2: 0.10, CLINIC_AD_3: 0.15,
  TONIC_COST: 5,      TONIC_COST_1: 3,    TONIC_COST_2: 2,    TONIC_COST_3: 1,
  CLINIC_BUFF: 600,
  // 보급 아이템
  COIN_GOLD: 3, MED_BUFF: 600, // (COIN_MUL·COIN_BUFF 폐기 — 동전은 금만 준다)
  /* 봇짐(의약품) 공/방 보너스. ⚠ 예전엔 치료소 버프 칸(clinicUntil)을 재활용했는데,
   * 2026-08-05 건물 연구로 치료소 기본값이 10%→3% 가 되면서 **봇짐까지 조용히 깎였다**.
   * 아이템 밸런스가 건물 연구에 딸려 움직이면 안 되므로 제 값을 따로 갖는다. */
  MED_BONUS: 0.05,          // 2026-08-08 하향(0.10→): 길에서 줍는 소모품이 중급 유니크만큼 세면 안 된다
  ITEM_SPAWN_INTERVAL: 150, ITEM_LIFETIME: 180, ITEM_PICKUP_RADIUS: 130,
  // 2026-08-20 — 제작은 아직 열지 않고 외곽 자원 채집의 존재감만 먼저 검증한다. G-8 측정에서 확정.
  FARMING_NODE_COUNT: 18, FARMING_HITS_MIN: 4, FARMING_HITS_MAX: 5,
  FARMING_HIT_RANGE: 65, FARMING_DROP_COUNT: 1, FARMING_RESPAWN: 180,
  /* ── 유니크 아이템 배선 (2026-08-08) — 가방·드롭·매입·떠돌이 판매 ──
   * ⚠ 아이템의 **티어·종류는 여기 없다** — 사람이 관리하는 item_defs.js 표가 맡는다.
   *   여기 있는 것은 "그 티어를 얼마에 사고 얼마나 자주 떨어뜨리나" 뿐이다. */
  BAG_SLOTS: 16,            // 인벤토리 칸 — 무기·장착품·소모품까지 **다 합쳐** 이 안에서 센다
  MOB_ITEM_DROP: 0.32,      // 일반 몹 처치당 장비 드롭 확률 — 임시값, G-8 측정에서 확정
  MOB_RING1_ITEM_DROP: 0.55,// 쥐·개구리·뱀 T1 장비 드롭률 — 임시값, G-8 측정에서 확정
  RECRUIT_BOOK_DROP: 0.25,  // 2026-08-25 — 옛 0.15. 예선 플레이가 짧아 회복 수단이 마른다
  RECRUIT_BOOK_FULL_CD: 30, // 모병책 가득 참 안내 재출력 대기(게임초) — 4마리에 한 번꼴이라 로그가 도배된다
  BUFF_ITEM_DROP: 0.15,     // 모병책·공력 외 소모품 별도 드롭률 — 임시값, G-8 측정에서 확정
  MP_POTION_DROP: 0.22,     // 2026-08-25 — 옛 0.12. 스킬을 쓸 공력이 모자란다는 지적 반영
  MP_POTION_SQUAD_DROP: 0.3,// 적 부대 격파당 공력 물약 굴림
  MP_POTION_CITY: 2,        // 성 함락 확정 공력 물약 개수
  SQUAD_BUFF_ITEM_DROP: 0.2,   // 적 부대 격파당 버프템 확률 — 임시값, G-8 측정에서 확정
  SQUAD_BUFF_T3_RATE: 0.25,    // 그중 중급이 나올 확률
  SQUAD_BUFF_T6_RATE: 0.05,    // 그중 상급이 나올 확률 (중급보다 먼저 판정한다)
  CITY_BUFF_ITEMS: 2,          // 성 함락 확정 상급 버프템 개수
  DUNGEON_TOP_BUFF_ITEMS: 1,   // 던전 최상층 돌파 확정 상급 버프템 개수
  FARMING_BUFF_ITEM_DROP: 0.08,// 채집 완료당 하급 버프템 확률 (0이면 재료만)
  MOB_ITEM_T2_SHARE: 0,     // 2026-08-18 폐지 — 링1 몹은 순수 하급
  BOSS_ITEM_T3_RATE: 0.03, BOSS_ITEM_T4_RATE: 0.005, // 옛 T4 0.5% 굴림만 우두머리 상급 당첨선으로 사용
  ITEM_SELL_T1: 5, ITEM_SELL_T2: 12, ITEM_SELL_T3: 30,
  ITEM_SELL_T4: 70, ITEM_SELL_T5: 150, ITEM_SELL_T6: 300,  // 매입가(냥)
  ITEM_SELL_BUY_RATIO: 0.5, // 매입가 상한 = 구매가 × 이 값. 사고팔아 돈이 늘지 않게 한다
  CARAVAN_ITEM_TIER: 3, CARAVAN_ITEM_PRICE: 50,  // 국제상인이 파는 아이템 티어·값
  CASTLE_ITEM_MAX_TIER: 3, // 성 상점의 비무기 공격·방어 장비 최고 티어
  RECRUIT_MAX_STACK: 5,     // 고급모병서 누적 상한 (5개 = 병력 상한 +25%)
  START_BUCK: 0,            // 시작 보유 '불' — 아직 벌 곳도 쓸 곳도 없다(그릇만 만들어 둠)
  // 점령·수비대
  /* OFFICE_RADIUS 300 → 450 (2026-08-08 사용자 지시 '배치 간격을 넓혀 빽빽하지 않게').
   * 이 값은 **점령 영향 반경이자 수비대가 설 수 있는 링의 상한**이다(territory.js garrisonSpot
   * 이 OFFICE_RADIUS-50 으로 캡한다 — 밖에 서면 그 수비대가 방어 ×3 을 못 받기 때문).
   * 그래서 '성 주변이 빽빽하다' 를 푸는 단 하나의 손잡이가 이것이다: 링이 250m 였으니
   * 수비대 넷이 성 발밑에 모여 섰다. 실측(압구정, 반경 900m 안 12개): 최근접 거리 중앙값 213m.
   * ⚠ 같이 넓어지는 것: 점령 ×3 범위와 순찰 허용 범위. 점령이 조금 쉬워진다 —
   *   admin(🛠 밸런스)에서 되돌릴 수 있는 값이고, 좁히면 다시 모여 선다. */
  CAPTURE_RATE: 0.30, // 2026-08-22 — 0.12는 구청 안 2부대로도 139게임초가 걸렸다
  CAPTURE_PLAYER_W: 3, // 2026-08-23 — 주인공이 구청에 직접 서 있을 때 수비 1부대만큼 추가
  CAPTURE_DECAY_RATE: 0.12, // 2026-08-26 — 무주둔 점령도도 공격보다 느린 범위에서 빠르게 지운다
  CAPTURE_PUSHBACK_RATE: 0.20, // 2026-08-26 — 수비 초과 가중치 1당 점령도 되돌림
  OFFICE_RADIUS: 450,
  OFFICE_HEAL_RADIUS: 150, // 아군 성 부상병 회복 반경 — 점령·수비대 배치 반경과 분리
  // MINOR = ★1 동·동맹성의 소병력.
  /* ⚠ MINOR 3 → 30 (2026-08-08). ★1·동맹성을 지키는 병력이 **3명**이라 성이라기보다 표지판이었다.
   * 이게 진영 밸런스를 조용히 기울였다 — 동이 많아 ★1이 많은 잠실만 수비 병력이 절반 이하(763 대 1,700대).
   * 부대 수가 아니라 부대의 병력만 올리므로 지도 위 마커 수는 그대로다(성능·'바글바글' 무관). */
  GARRISON_TROOPS: 100, GARRISON_TROOPS_MINOR: 30, GARRISON_RESPAWN: 1800,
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
  GARRISON_PATROL_SPEED: 0.45, // 순찰 속도 배수 — 이동이 보이되 행군 부대보다 느리게
  /* 목표 도착 후 멈춤(게임초) — 30 → 15 (2026-08-11: 순찰을 조금 더 활발하게).
   * 실제 멈춤은 이 값의 0.5~1.5배 난수라 7.5~22.5초다(전원이 한 박자로 움직이지 않게 남겨 둔다).
   * 산수: 순찰 속도 = 16.67 × 0.45 = 7.5m/게임초, 한 구간 평균 150~180m → 걷는 시간 20~24초.
   *   멈춤 15초면 걷는 시간이 더 길어지면서도 계속 움직이는 개미굴처럼 보이지 않는다.
   * ⚠ 더 조용하게 하려면 이 값을 더 올리거나 GARRISON_PATROL_R(200m)을 줄여 한 구간을
   *   짧게 만든다 — 서 있는 비율은 '멈춤 ÷ (멈춤 + 걷는 시간)' 이라 두 손잡이가 같이 정한다. */
  GARRISON_PATROL_PAUSE: 15,
  /* 2026-08-20: 압구정 시작 혼잡과 첫 공성 목표 불명확을 줄인다. 임시값 — G-8 측정에서 확정. */
  START_WU_SPAWN_MIN_M: 520,
  START_WU_SPAWN_MAX_M: 700,
  TUTORIAL_SIDE_UNITS: 8,                 // 플레이어·영웅 포함 진영별 총 부대 수
  TUTORIAL_FORCE_RETREAT_REAL_SEC: 80,    // 실시간 초 — 미완료 공성을 정리하기 시작
  TUTORIAL_MAX_REAL_SEC: 90,              // 실시간 초 — 메시지 확인으로 멈춘 시간은 제외
  TUTORIAL_RETREAT_REAL_SEC: 5,           // 실시간 초
  TUTORIAL_CAPTURE_REAL_SEC: 5,           // 실시간 초
  TUTORIAL_SIEGE_MESSAGE_DELAY_REAL_SEC: 5, // 실시간 초 — 전투 시작 뒤 첫 대사까지
  TUTORIAL_START_ZOOM: 17.2,              // 임시값 — 시작 주인공이 식별되는 줌, G-8 측정에서 확정
  TUTORIAL_START_LOOK_AHEAD_M: 60,        // 카메라를 주인공에서 성 쪽으로 미는 거리(m)
  INTRO_IDLE_START_SEC: 12,               // 실시간 초 — 메인 페이지를 방치하면 새 게임으로
  /* 영웅 (2026-08-07) — 진영당 1부대. 수비대도 야전부대도 아닌 제3의 갈래다.
   * 자기 영지의 **국경 동**을 잇는 선을 왕복하다가, 영지 안에서 교전·침입이 나면 달려간다. */
  HERO_TROOPS: 225,        // 2026-08-12 사용자 지시: 영웅 체력(병력) 300에서 25% 감축
  HERO_RESPAWN: 900,       // 전멸 후 부활 대기(게임초) — 수비대(1800)의 절반
  HERO_PATROL_SPEED: 0.75, // 순찰 이동 배수 — 수비대(0.45)보다 빠르다(영지 전체를 돈다)
  HERO_RESPOND_SPEED: 1.2, // 지원 이동 배수 — 순찰보다 확연히 빨라야 '달려온' 것으로 읽힌다
  HERO_RESPOND_R: 2500,    // 지원 반응 반경(m) — 이 안의 아군 교전·침입군에 반응
  HERO_HOLD: 12,           // 지원 지점 도착 후 버티는 시간(게임초) — 끝나면 순찰 복귀
  HERO_SCAN: 2,            // 위협 재탐색 주기(실시간 초) — 매 프레임 전 부대를 훑지 않는다
  HERO_CRIT_C: 1.4,        // 치명타 확률 배수 (TYPE_MOD.hero)
  HERO_CRIT_M: 1.25,       // 치명타 피해 배수
  /* 공격력·방어력 배수 — 일반 병사의 2배 (2026-08-08 사용자 지시).
   * ⚠ TYPE_MOD 가 아니라 여기 있는 이유: TYPE_MOD 는 hp·치명타 축이고, 공/방은
   *   squad.js 의 atkMul·defMul 이 주인이다. 영웅만의 값을 TYPE_MOD 에 끼워 넣으면
   *   두 축이 섞여 "왜 세졌는지"를 못 찾는다(그 파일 주석이 경계하는 그 상황).
   * ⚠ squad.js(0-diff)는 이 키를 **직접 안 읽는다** — spawnHero 가 부대에 심어 주고
   *   공유 파일은 `(this.heroAtk || 1)` 로 곱하기만 한다(도사·학당과 같은 방식).
   *   그래서 이 키가 없는 부모판이 NaN 이 되지 않는다. */
  HERO_ATK_MUL: 2,
  HERO_DEF_MUL: 2,
  HERO_TALK_R: 130,        // 2026-08-25 — 장군 말 걸기 거리(m). 도사와 같은 값으로 시작한다
  HERO_TALK_CD: 90,        // 2026-08-25 — 같은 장군 재대화 대기(게임초). 보상이 없어 짧게 둔다
  TOWN_PER_DONG: 1,         // 2026-08-19: 동별 마을사람 수, 0이면 전역 배치를 끈다
  AMBIENT_NPC_MIN_GAP: 140, // 2026-08-20: 특정 권역의 주민 겹침 완화 — 임시값, G-8 측정에서 확정
  TOWN_NPC_TALK_CD: 180,    // 2026-08-22 — 주민 연속 클릭으로 선물을 쌓지 못하게 개체별로 잠근다.
  TOWN_NPC_TALK_R: 90,      // 2026-08-25 — 시작 줌에서 서로 닿는 두 그림 사이 거리까지 대화가 닿게 한다.
  SUPPORT_NPC_TALK_R: 90,   // 2026-08-25 — 지원 NPC도 주민과 같은 그림 기준으로 말을 건다.
  SUPPORT_NPC_TALK_CD: 90,  // 2026-08-25 — 선물 없는 지원 NPC의 대사 되풀이를 짧게 막는다.
  TOWN_NPC_TALK_CLOSE_MUL: 1.4, // 2026-08-22 — 열린 창은 말 걸기 거리보다 멀리서 닫아 경계 깜빡임을 막는다.
  NPC_GIFT_MID_RATE: 0.25,  // 2026-08-22 — 주민은 초반 성장선이라 하급 위주이며 상급은 주지 않는다.
  NPC_GOLD_MIN: 1,          // 2026-08-22 — 행상 군자금도 관리자 화면에서 범위를 조절한다.
  NPC_GOLD_MAX: 3,
  /* 도사 (2026-08-07) — 진영당 2명. **싸우지 않는다**(부대가 아니라 지도 위 인물이다).
   * 아군 도사에게 다가가면 무작위 축복 하나, 말을 걸면 노잣돈. 적국 도사는 달아나 못 잡는다.
   * ⚠ 축복 배수는 squad.js 가 TUNE 을 직접 읽지 않는다 — js/npcs.js 가 계산해 넣는다(0-diff 보호). */
  SAGE_PER_KINGDOM: 2,     // 진영당 도사 수
  SAGE_ATK: 0.05,          // 축복: 공격력 +5%
  SAGE_MOVE: 0.03,         // 축복: 이동속도 +3%
  SAGE_DEF: 0.05,          // 축복: 방어력 +5%
  SAGE_BUFF_TIME: 120,     // 축복 지속(게임초)
  SAGE_MEET_R: 55,         // 이 거리 안에 들면 축복을 준다(m) — 가까이 다가가야 발동
  SAGE_MEET_CD: 180,       // 같은 도사에게 또 받기까지(게임초)
  SAGE_TALK_R: 130,        // 말 걸 수 있는 거리(m) — 밖에서 누르면 '너무 멀다'
  MOB_TALK_R: 90,          // 도적·탈주병이 말을 거는 거리(m) — 도사(130)보다 짧다
  MOB_TALK_CD: 6,          // 게임초 — 소굴에서 여럿이 동시에 떠드는 것을 막는 전역 대기
  MOB_TALK_MS: 4200,       // 몹 말풍선 표시 시간(실시간 ms) — 배속과 무관. 병사(2600)보다 길다: 몹 대사가 더 길다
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
  FRONTLINE_RADIUS: 1000, // 전선 급행 판정 반경(m) — 목적지가 최근 전투 위치에서 이 안이면 ×3
  FRONTLINE_LINGER: 90,   // 최근 전투 위치를 급행 판정에 유지하는 시간(게임초, 화면 표식 없음)
  // 이동수단
  // 2026-08-24 — 지상 행군과 구별되도록 나룻배만 5배속으로 올린다. 정박은 실시간 20초 그대로다.
  FERRY_SPEED_MUL: 5, FERRY_DWELL: 20, CARAVAN_SPEED_MUL: 0.5,
  ROUTE_HAN_SAMPLE_M: 20, // 도로 경로가 한강 본류에 들어가는지 검사하는 표본 간격
  // 적 배회 부대
  ROAM_ENEMY_TROOPS: 100,
  // 지방성/병영 보상 (신규)
  VILLAGE_GOLD: 10, VILLAGE_RADIUS: 200, VILLAGE_COOLDOWN: 1800,
  // 특수 아이템 (병영 보상 · 설계 예정)
  SPECIAL_SPAWN_HOURS: 2, SPECIAL_LIFE_HOURS: 1, SPECIAL_DUD_PCT: 50,
  // 적국 도시 공격 (신규) — 성 체력 = 수비군 병력
  CITY_ATTACK_CD_HOURS: 3, CITY_HP: 175, // (CITY_DEF_MUL 폐기 — 수비군 병력 방식으로 대체됨)
  // 무역상 이용 반경 · 후퇴 비용 · 인삼(봇짐 획득) (신규)
  TRADE_RADIUS: 300,        // 무역상 상점 이용 반경(m) — 클수록 열기 쉬움
  FLEE_GRACE: 3,            // 도망 직후 재교전 유예(게임초) — 0 이면 사거리 안이라 즉시 다시 붙어 도망이 불가능하다
  PLAYER_RETREAT_DISTANCE: 180, // 병력 30% 자동 퇴각 때 주인공이 달아나는 거리(m)
  ENEMY_RETREAT_GONE_SEC: 5, // 적 부대가 퇴각 모션을 보인 뒤 사라질 때까지(게임초)
  REVIVE_PANEL_DELAY_MS: 350,   // 퇴각·전멸 확정 뒤 부활 안내가 뜨기까지(실시간 ms)
  MAP_TIP_CLICK_HIDE_MS: 1200,  // 지도 설명 패널을 클릭한 뒤 자동으로 숨기는 시간(실시간 ms)
  TROOP_CHATTER_CD: 45,         // 같은 아군 부대의 다음 발화 판정까지(게임초)
  TROOP_CHATTER_CHANCE: 0.25,   // 쿨다운이 지난 뒤 판정당 발화 확률
  TROOP_CHATTER_MS: 2600,       // 병사 말풍선 표시 시간(실시간 ms)
  /* 인삼(🌿) — 이동속도만 올린다. 2026-08-06 개편으로 홍삼(🫚)을 흡수했다.
   * ⚠ 옛 인삼의 '배속(timescale)' 효과는 폐지됐다. 배속 상태는 메뉴 버튼만 관리한다 —
   *   아이템이 세상 전체의 시간을 건드리면 다른 모든 지속시간이 같이 왜곡됐다.
   * 🫚 홍삼은 아이템 자체를 없앤 게 아니라 **비워 둔 것**이다(추후 다른 축으로 부활 예정). */
  GINSENG_MOVE_MUL: 4.55,   // 2026-08-18: 기본·질주와 함께 종전 ×3.5에서 1.3배 상향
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
  /* 공력(🔵 파란 바) — 네 스킬이 최대 공력의 일정 비율을 spendMp()로 소모한다. */
  MP_MAX: 100,              // 공력 최대치
  MP_START: 50,             // 2026-08-22 — 만땅 시작은 초반 공력 부족을 느끼지 못해 최대치의 절반으로 조정
  START_MP_POTION: 10,      // 새 게임 시작 시 공력 물약 (소) 지급 수
  START_HEAL_POTION: 10,    // 새 게임 시작 시 고급 탕약(부상병 회복) 지급 수 — item_defs의 hold가 상한이다
  MP_REGEN: 1,              // 2026-08-22 — 3은 쿨다운 5게임초 동안 스킬 비용보다 많이 회복했다
  MP_ON_KILL: 3,            // 2026-08-22 — 10은 처치 한 번이 스킬 한 발을 통째로 환급했다
  SKILL1_MP_COST: 0.1,      // 스킬1 공력 비용 — 최대 공력의 비율
  SKILL1_DMG_MUL: 2.5,      // 스킬1 일대일 피해 — 실제 평타 피해의 배수
  SKILL1_COOLDOWN: 5,       // 전 병종 스킬1 재사용 대기시간(게임초)
  SKILL2_MP_COST: 0.1,      // 스킬2 공력 비용 — 최대 공력의 비율
  SKILL2_DMG_MUL: 2.5,      // 스킬2 광역 피해 — 실제 평타 피해의 배수
  /* 2026-08-26 — 60m는 창병·기병·마창병의 평타보다 좁고 줌17에서 붙어 보이는 적도 놓쳤다.
   * 가장 긴 마창병 평타 120m보다 넓게 올려 광역기 역할을 되찾는다. */
  SKILL2_RADIUS: 140,       // 스킬2 광역 피해 반경(m) — 플레이어 전용
  /* 2026-08-26 — 적군까지 같은 반경을 쓰면 난이도가 조용히 두 배 이상 뛰므로 옛 60m에 남긴다. */
  ENEMY_SKILL2_RADIUS: 60,
  SKILL2_COOLDOWN: 5,       // 전 병종 스킬2 재사용 대기시간(게임초)
  ENEMY_SKILL_COOLDOWN_MUL: 2, // 적군 스킬 빈도 — 플레이어 재사용 시간의 배수
  ENEMY_SKILL_DAMAGE_MUL: 0.7, // 적군 스킬 피해 — 같은 플레이어 스킬 피해의 배수
  SKILL3_MP_COST: 0.1,      // 스킬3 공력 비용 — 임시값, G-8 측정에서 확정
  SKILL3_DMG_MUL: 2.5,      // 스킬3 연속기 총 피해 — 실제 평타 피해의 배수
  SKILL3_HITS: 2,           // 스킬3 연속 타격 횟수
  SKILL3_HIT_GAP_MS: 140,   // 스킬3 연속 타격 사이 간격(실시간 ms) — 0이면 옛날처럼 동시에 떨어진다
  SKILL3_COOLDOWN: 5,       // 전 병종 스킬3 재사용 대기시간(게임초) — 임시값, G-8 측정에서 확정
  SKILL4_MP_COST: 0.1,      // 스킬4 공력 비용 — 임시값, G-8 측정에서 확정
  SKILL4_MUL: 1.5,          // 스킬4 공·방·치명타 확률·치명타 배율
  SKILL4_DURATION_MS: 60000,// 스킬4 지속시간(실시간 ms) — 배속과 무관한 실제 1분
  SKILL4_COOLDOWN: 5,       // 전 병종 스킬4 재사용 대기시간(게임초) — 임시값, G-8 측정에서 확정
  SKILL_CAST_SHAKE_PX: 5.5, // 2026-08-20: 기존 타격 흔들림을 스킬 발동에도 재사용 — 임시값, G-8 측정에서 확정
  // 2026-08-20: 스킬 성격별 발동 흔들림 배수이며 0이면 흔들지 않는다.
  SKILL1_CAST_SHAKE_MUL: 1,
  SKILL2_CAST_SHAKE_MUL: 2,
  SKILL3_CAST_SHAKE_MUL: 1,
  SKILL4_CAST_SHAKE_MUL: 1,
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
  // 국제상인
  CARAVAN_WAIT_RANGE: 500,  // 이 거리 안에서 부른 경우에만 상단이 정차(m)
  // 몹 (신규) — 플레이어 주변을 배회하는 야수·도적. 클릭해서 사냥, 처치 시 드롭
  /* 아래 시작 사냥 링·신규 야수 수치는 모두 임시값이며 G-8 측정에서 확정. */
  MOB_HUNT_RING1_RADIUS: 450, // 시작점 근거리 링 바깥 반경(m)
  MOB_HUNT_RING2_RADIUS: 1100, // 시작점 중거리 링 바깥 반경(m)
  MOB_HUNT_RING3_RADIUS: 1800, // 시작점 원거리 링 바깥 반경(m) — 신규 스폰 없음
  MOB_FROG_SHORE_GAP: 15,    // 개구리와 수면 경계 사이 육지 여유(m)
  MOB_RAT_COUNT: 1,          // 2026-08-18: 공원에 바글거리지 않게 한 마리만 유지
  MOB_RAT_HP: 6,             // 쥐 체력
  MOB_RAT_GOLD: 1,           // 쥐 드롭 금
  MOB_FROG_COUNT: 4,         // 시작점 물가 개구리 정원
  MOB_FROG_HP: 10,           // 개구리 체력
  MOB_FROG_GOLD: 2,          // 개구리 드롭 금
  MOB_SNAKE_COUNT: 1,        // 2026-08-18: 공원에 바글거리지 않게 한 마리만 유지
  MOB_SNAKE_HP: 10,          // 뱀 체력
  MOB_SNAKE_GOLD: 2,         // 뱀 드롭 금
  MOB_BEE_COUNT: 3,          // 시작점 중거리 벌 정원
  MOB_BEE_HP: 8,             // 벌 체력
  MOB_BEE_GOLD: 2,           // 벌 드롭 금
  MOB_BEE_SPEED_MUL: 1.8,    // 벌 배회·추격 속도 배수
  MOB_LEOPARD_COUNT: 1,      // 시작점 중거리 표범 정원
  MOB_LEOPARD_HP: 45,        // 표범 체력
  MOB_LEOPARD_GOLD: 5,       // 표범 드롭 금
  MOB_LEOPARD_DMG: 3,        // 표범 반격 피해
  /* 연속 습격 수치는 모두 임시값이며 G-8 측정에서 확정. */
  CONTINUOUS_RAID_IDLE_SEC: 90,
  CONTINUOUS_RAID_WARNING_SEC: 4,
  CONTINUOUS_RAID_GROUP_MIN: 3,
  CONTINUOUS_RAID_GROUP_MAX: 5,
  CONTINUOUS_RAID_COOLDOWN_SEC: 120,
  CONTINUOUS_RAID_GOLD_BONUS: 18,
  CONTINUOUS_RAID_MAX_ACTIVE: 1,
  CONTINUOUS_RAID_RING_MAX: 2,
  /* 밈 투어 체크리스트 — 모두 임시값이며 G-8 측정에서 확정. */
  QUEST_TOUR_REWARD_CAPTURE: 8,
  QUEST_TOUR_REWARD_WEAPON: 10,
  QUEST_TOUR_REWARD_ACADEMY: 12,
  QUEST_TOUR_REWARD_CONTRACT: 15,
  QUEST_TOUR_REWARD_SAGE: 12,
  QUEST_TOUR_REWARD_SIEGE: 200,
  QUEST_TOUR_CONTRACT_COUNT: 3,
  QUEST_TOUR_CONTRACT_RING_MAX: 2,
  QUEST_TOUR_CONTRACT_RADIUS_M: 1800,
  QUEST_TOUR_CONTRACT_RETRY_SEC: 2,
  QUEST_TOUR_MARKER_SIZE_PX: 52,
  QUEST_TOUR_MARKER_PULSE_MS: 900,
  /* 2026-08-21 — 만렙 공성이 데모 3~4분 안에 끝나도록 지방성 수치와 분리한다. */
  SIEGE_ARRIVE_M: 260,        // 성에서 이 거리 안에 들면 공성 개시
  SIEGE_FINAL_HP: 112,        // 최종 성 수비군 병력 — 2026-08-22 사용자 확정
  SIEGE_CAPTURE_SEC: 5,       // 함락 후 땅이 바뀌기까지(게임초)
  SIEGE_REQUIRE_HERO: 1,      // 1이면 적 대장군까지 처치해야 함락
  SIEGE_WARP_M: 420,          // 공성 버튼 순간이동 도착 거리(성에서 · 우리 본성 쪽)
  SIEGE_ALLY_SQUADS: 6,       // 아군 원군 부대 수 — 0이면 혼자 친다
  SIEGE_ALLY_TROOPS: 100,     // 원군 부대당 병력
  SIEGE_RESET_ON_DEATH: 1,    // 1이면 주인공 이탈 시 공성을 초기화하고 다시 연다
  SIEGE_CAPITAL_LOCK: 1,      // 1이면 라이벌 본성을 플레이어 일반 점령으로 못 먹는다
  MOB_BEAST_COUNT: 12,      // 유지할 야수 수 — 기존 9 대비 약 33% 증가
  MOB_BANDIT_COUNT: 5,      // 유지할 도적·탈주병 수 — 기존 4 대비 약 25%, 전체 몹은 약 31% 증가
  MOB_MERIT: 0.25,          // 소굴 몹 1명당 전과 — 적 부대는 1, 몹 40명은 전과 10
  MOB_SPAWN_MIN: 200,       // 플레이어 기준 생성 최소 반경(m)
  MOB_SPAWN_MAX: 1100,      // 생성 최대 반경(m) — 700이면 좁은 링에만 몰려 주변이 텅 빈다
  MOB_WU_SPREAD_MUL: 1.25,  // 2026-08-20: 압구정 본토의 좁은 육지 후보를 주변 동까지 분산 · G-8 측정에서 확정
  MOB_LAIR_SPAWN_MIN: 80,   // 도적·탈주병이 소굴에서 떨어져 나오는 최소 거리(m)
  MOB_LAIR_SPAWN_MAX: 260,  // 소굴 주변 생성 반경(m) — MOB_WANDER까지 더해져도 소굴권 안에 머문다
  MOB_LAIR_LIFE_MIN: 240,   // 소굴이 한 자리에 머무는 최소 시간(게임초)
  MOB_LAIR_LIFE_MAX: 420,   // 소굴이 한 자리에 머무는 최대 시간(게임초)
  MOB_LAIR_RESPAWN: 45,     // 철수·파괴 후 다른 곳에 다시 차릴 때까지(게임초)
  MOB_LAIR_HP: 60,          // 목책 체력 — 공격해 부술 수 있다
  MOB_LAIR_CASTLE_GAP: 450, // 모든 성(동 거점)에서 이 거리 이상 떨어진 곳에만 소굴 생성(m)
  MOB_MIN_GAP: 150,         // 몹끼리 최소 간격(m) — 뭉치지 않게
  MOB_FIXED_SPAWN_RETRY_MS: 1000, // 자리 탐색 실패 뒤 재시도 간격(실시간 ms) — 배속과 무관한 성능 보호
  MOB_DESPAWN: 2000,        // 이 거리보다 멀어지면 사라지고 근처에 새로 생성(m)
  MOB_WANDER: 120,          // 제자리 배회 반경(m)
  /* 배회 목적지에 닿은 뒤 쉬는 시간(게임초) — 2026-08-08 신설(사용자 지시).
   * 예전엔 쉬는 자리가 아예 없어 몹이 **쉼 없이** 걸었다(수비대 순찰과 같은 증상).
   * 실제 멈춤은 이 값의 0.5~1.5배 난수. ⚠ mob.js 는 `TUNE.MOB_PAUSE || 0` 으로 읽는다 —
   *   이 키가 없는 부모판에서는 0 이 되어 옛 동작 그대로 돈다(undefined 곱셈 방지). */
  MOB_PAUSE: 12.5,          // 재출발 빈도 2배(기존 25의 절반) — 임시값, G-8 측정에서 확정
  MOB_SPEED_MUL: 0.22,      // 배회 이동 속도(기준 속도 대비) — 느긋하게
  MOB_RESPAWN: 90,          // 처치 후 재등장까지(게임초)
  MOB_HUNT_RADIUS: 60,      // 교전 개시 거리(m) — 이 안에 들면 서로 공방 시작
  /* 2026-08-26 — 16m는 줌17에서 링 지름이 34px뿐이라 몹 폭(74~85px)에 완전히 묻혔다.
   * 산개가 목적인 값이 산개를 못 시키고 있었다. 기존 상한(MOB_HUNT_RADIUS×0.5=30m)까지 올린다. */
  MOB_CHASE_SPREAD_M: 30,   // 추격 시 플레이어 둘레 산개 반경(m) — 0이면 한 점으로 추격
  MOB_CHASE_SPEED_MUL: 0.8, // 교전 중 추격 속도(기준 속도 대비) — 배회보다 빠름
  MOB_LEASH: 400,           // 제자리에서 이만큼 멀어지면 추격 포기하고 귀환(m)
  MOB_DUEL_INTERVAL: 0.9,   // 몹 전투 공방 간격(게임초)
  MOB_PLAYER_DMG: 4,        // 플레이어 1타가 몹 체력에 주는 피해 (공격 배수 적용 전)
  MOB_HP_DOG: 10,           // 들개 체력 (=병사 10명분)
  MOB_HP_WOLF: 20,          // 늑대 체력
  MOB_HP_DESERTER: 25,      // 탈주병 체력
  MOB_HP_BANDIT: 30,        // 도적 체력
  BEAST_GOLD: 1,            // 야수 드롭: 금(냥)
  BEAST_GINSENG: 1,         // 야수 드롭: 인삼(개)
  BEAST_DMG: 1.8,           // 야수 반격 1타 피해(병력, 방어 배수 적용 전)
  BANDIT_GOLD: 3,           // 도적·탈주병 드롭: 금(냥)
  BANDIT_GINSENG: 1,        // 도적·탈주병 드롭: 인삼(개)
  BANDIT_DMG: 3.4,          // 도적 반격 1타 피해(병력)
  // 몬스터(요괴 — 돈깨비) 2026-08-18. 야수·도적과 **다른 갈래**라 값도 따로 둔다.
  MOB_HP_DOKKAEBI: 140,     // 2026-08-20 사용자 지시: 돈깨비·돈깨비왕 기본 체력 2배
  MOB_MONSTER_COUNT: 4,     // 돈깨비 순찰 편대 수 — 4국에 편대 1개씩, 편대마다 왕 1 + 수행 2
  MONSTER_GOLD: 8,          // 몬스터 드롭: 금(냥) — 도적(3)의 두 배 넘게
  MONSTER_GINSENG: 0,       // 몬스터 드롭: 인삼(개) — 요괴는 약초를 안 물고 다닌다
  MONSTER_DMG: 8,           // 2026-08-20 사용자 지시: 돈깨비·돈깨비왕 공격력 2배
  /* 돈깨비 편대 순찰 — 임시값, G-8 측정에서 확정. 체력·피해는 위 기존 돈깨비 값을 쓴다. */
  DOKKAEBI_RAID_ESCORTS: 2, DOKKAEBI_RAID_PATROL_SPEED_MUL: 0.35,
  DOKKAEBI_RAID_FORMATION_GAP_M: 70, DOKKAEBI_RAID_COMBAT_GAP_M: 50, // 2026-08-26: 24m는 그림 폭보다 좁아 수행이 왕 뒤에 숨었다
  /* 외곽 편대 전용 간격 — 던전 규격 그림(왕 실물 198px·수행 123px)이라 수도 편대(왕 78px)의 값으로는
   * 어느 줌에서도 겹친다. 줌17에서 150m=158px 로 (198+123)/2=160px 문턱을 겨우 넘긴다. */
  OUTSKIRT_RAID_FORMATION_GAP_M: 150,
  DOKKAEBI_RAID_ESCORT_SCALE: 0.7, DOKKAEBI_RAID_ARRIVAL_M: 10,      // 수행은 왕의 70%
  DOKKAEBI_RAID_SIZE_MUL: 1.3, DOKKAEBI_RAID_TOP_ITEM_RATE: 0.1,    // 편대 전체 표시 130% · 최상급 드롭 10%
  DOKKAEBI_RAID_PAUSE_SEC: 30, DOKKAEBI_RAID_RESPAWN_SEC: 900,
  /* 2026-08-25 — 던전 최고층보다 강한 외곽 순찰 시작값이며 G-8 측정에서 확정한다.
   * SIZE_MUL 1.34 = 돈깨비왕의 정확히 2.00배(실측 161.5px 대 80.8px).
   * 이 값 하나가 최종 크기가 아니다 — style.css 의 하드코딩 1.7 과 곱해지고,
   * 외곽 편대는 상자 높이도 던전 보정 139.7px(수도 편대는 72px)이라 두 겹으로 커진다.
   * 1.7 로 두면 왕의 2.54배가 되어 지도를 가린다. */
  OUTSKIRT_RAID_TEAMS: 2, OUTSKIRT_RAID_POWER_MUL: 3.2, OUTSKIRT_RAID_SIZE_MUL: 1.34,
  /* 토허족 침입 2026-08-26 — 전투가 아니라 재난이라 체력·공격력이 없다.
   * 주기는 전부 게임초라 배속을 따라간다. 피해는 목표국 부대의 현재 병력 기준 %. */
  TOHEO_FIRST_DELAY_SEC: 150,   // 2026-08-26 — 옛 300. 예선 플레이가 짧아 5분이면 못 보고 끝난다
  TOHEO_SMALL_PERIOD_SEC: 300,  // 소규모 주기
  TOHEO_BIG_PERIOD_SEC: 900,    // 대규모 주기 — 겹치면 대규모가 이긴다
  TOHEO_SMALL_RIDERS: 8,        // 소규모 기병 수(족장 포함)
  TOHEO_BIG_RIDERS: 12,         // 대규모 기병 수(족장 포함)
  TOHEO_SMALL_PCT: 15,          // 소규모 병력 감소 %
  TOHEO_BIG_PCT: 30,            // 대규모 병력 감소 %
  TOHEO_MARCH_SEC: 20,          // 행진 시간(게임초) — 피해도 이 구간에 고르게 나뉜다
  TOHEO_MARCH_SPAN_M: 2600,     // 중심에서 앞뒤로 뻗는 직선 길이 — 지도 밖에서 들어와 밖으로 빠진다
  TOHEO_SMALL_PASS_M: 150,      // 소규모가 플레이어 옆을 스치는 거리
  TOHEO_COL_GAP_M: 150,         // 좌우 열 간격 — 상용 줌에서 기병 시트가 겹치지 않게 한다
  TOHEO_ROW_GAP_M: 170,         // 앞뒤 줄 간격
  TOHEO_COLS: 4,                // 횡대 열 수 — 넓고 얕아야 쓸고 가는 대형으로 읽힌다
  /* 목표국 추첨 — 옛 판은 '영토 1위 하나'만 골라, 시작 영토 16/14/11/9 로는 동률이 날 일이 없어
   * 잠실만 계속 맞았다(무작위 가지가 발동하지 않았다). 이제 영토수^BIAS 가중 추첨을 쓴다. */
  TOHEO_TARGET_BIAS: 2,         // 쏠림 지수 — 0=무작위 · 1=영토 비례 · 2=1위 쏠림(권장) · 클수록 1위 고정에 가까워진다
  TOHEO_REPEAT_MUL: 0.35,       // 직전에 친 나라의 가중치 배수 — 같은 곳이 내리 두 번 맞는 그림을 줄인다
  TOHEO_SHAKE_PX: 6,            // 등장 순간 화면 흔들림 — hit_fx 의 흔들림 계통을 그대로 쓴다
  TOHEO_CAM_SEC: 4,             // 대규모 시선 이동 시간(실시간 초) — 이 동안 추적 카메라를 멈춘다
  TOHEO_CAM_FLY_MS: 900,        // 시선이 옮겨가는 데 걸리는 시간(실시간 ms)
  MOB_LAIR_ITEM_DROP: 0.55, // 소굴 일반몹 장비 드롭률 — 초반 성장 경로라 야외몹보다 높다
  // 우두머리 몹 — 같은 종류의 강화 변종 (우두머리 들개/늑대, 탈주병/도적 우두머리)
  MOB_BOSS_PCT: 0.22,       // 생성 시 우두머리로 나올 확률 (0.22 = 22%)
  MOB_ATK_MUL: 1.575,       // 2026-08-22 — 돈깨비에도 곱는 전역값이므로 이번 야수·도적 종별 상향에서는 유지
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
  ACADEMY_COST_1: 15, ACADEMY_COST_2: 25, ACADEMY_COST_3: 40, // 다음 연구 단계별 비용(냥)
  ACADEMY_TIME: 45,         // 연구 소요(게임초)
  ACADEMY_MAX: 3,           // 항목당 최대 연구 단계 — 3회에 확실한 성장
  ACADEMY_TACTICS_INC: 0.05,   // 병법 1회당 이동속도 증가율
  ACADEMY_FORMATION_INC: 0.05, // 진법 1회당 공격속도 증가율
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
   * 인삼이 이미 ×4.55(=+355%)라 장착 상한(+100%)에 걸리면 옮기는 순간 조용히 크게 줄어든다. */
  POTION_MUL_MAX: 3,

  /* 전장의 안개 (2026-08-07 신설) — **표시 전용**이다. 게임 로직은 안개를 모른다(js/fog.js 주석) */
  /* 2026-08-08: **기본은 끔**(사용자 결정). 안개는 만들어 두되 늘 켜 두지는 않는다 —
   * 판을 처음 보는 사람에게 가려진 화면부터 보이면 무엇을 하는 게임인지 알기 어렵다.
   * 켜는 것은 개발자 모드 상단의 [🌫 안개] 한 번이면 되고, 켠 값은 tune_override.js 에 남는다.
   * ⚠ 끄면 tickFog 가 캔버스를 즉시 지우고 마커를 전부 되살린다(코드는 그대로 산다). */
  FOG_ON: 0,                // 1=켬 · 0=끔(즉시 전부 걷힌다)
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
    ['ENGAGE_RANGE', '근접 교전 거리', 'm — 보병·창병·영웅이 서로 닿는 거리(궁병은 ARCHER_RANGE)'],
    ['AI_REACT_AFTER_BATTLE', '전투 후 반응', '초 — 전투가 끝난 적이 다시 판단하기까지'],
    ['ARCHER_RANGE', '궁병 사거리', 'm — 근접의 3배. 붙으면 불리하니 쏘고 빠지는 병종이다'],
    ['SPEAR_RANGE', '창병 사거리', 'm — 근접의 1.5배. 리치가 긴 병기라 먼저 닿는다'],
    ['DUEL_INTERVAL', '결투 간격', '게임초 — 작을수록 전투 빠름'],
    ['DUEL_DAMAGE', '결투 1회 사상자', '명'],
    ['HEAL_INTERVAL', '야전 부상병 회복 주기', '게임초 — 이 간격마다 1명 복귀'],
    ['PERMA_RATE', '피해 중 영구 손실 비율', '0.35 = 영구 손실 35% · 나머지는 부상병'],
    ['HIT_FLASH_MS', '피격 흰 플래시', '실시간 ms — 맞은 순간 내부 캐릭터가 밝아지는 시간'],
    ['HIT_KNOCKBACK_PX', '피격 넉백', 'px — 맞은 반대 방향으로 내부 캐릭터만 밀리는 거리'],
    ['HIT_FLOAT_LIMIT_PER_SEC', '피해 숫자 상한', '개/실시간 초 — 플레이어 교전 전체 합계'],
    ['TARGET_RING_SIZE_PX', '공격 대상 링 크기', 'px — 플레이어가 공격 중인 대상의 내부 표식'],
    ['TARGET_RING_PULSE_MS', '공격 대상 링 맥동', '실시간 ms — 작을수록 빠름'],
    ['TARGET_HP_SCALE', '공격 대상 체력바 배율', '× — 지정 대상 하나만 확대'],
    ['BATTLE_PAIR_RING_SIZE_PX', '교전쌍 링 크기', 'px — 혼전 슬롯 아래에서 같은 쌍은 같은 색'],
    ['BATTLE_PAIR_HUE_BASE', '교전쌍 첫 색상', '0~359 — HSL 색상각'],
    ['BATTLE_PAIR_HUE_STEP', '교전쌍 색상 간격', '색상각 — 인접 쌍을 구분'],
    ['BATTLE_IDLE_BRIGHTNESS', '비교전 병사 밝기', '0~1 — 전투가 있을 때 플레이어 외 비교전 병사'],
    ['BATTLE_IDLE_SATURATION', '비교전 병사 채도', '0~1 — 투명도는 바꾸지 않는다'],
    ['FACE_FLIP_DEADZONE_PX', '교전 방향 유지 구간', 'px — 상대와 화면 X 차이가 이 값보다 작으면 현재 방향 유지'],
    ['FACE_FLIP_HOLD_MS', '교전 방향 재반전 잠금', '실시간 ms — 한 번 뒤집으면 이 시간 동안 다시 못 뒤집는다(팔랑거림 차단)'],
    ['FACE_FLIP_CONFIRM_MS', '교전 방향 확인 지연', '실시간 ms — 반대 방향이 이 시간 동안 끊기지 않고 유지돼야만 뒤집는다'],
    ['FACE_FLIP_MOVE_PX', '행군 반전 최소 이동', 'px/틱 — 이동 반전은 좌우 이동량이 이보다 커야만 판단(세로 행군 노이즈 무시)'],
    ['CROWD_EASE_MS', '혼전 슬롯 이동 완화', '실시간 ms — 슬롯 편입·해제 때만 내부 캐릭터와 지면 원반을 부드럽게 이동'],
    ['CROWD_CLAMP_X_PX', '혼전 슬롯 가로 한계', '화면 px — 슬롯 배정 시 중심에서 허용할 최대 간격'],
    ['CROWD_CLAMP_Y_PX', '혼전 슬롯 세로 한계', '화면 px — 30부대 8행을 서로 다른 좌표로 유지'],
    ['CROWD_SPREAD_MAX', '혼전 분산 최대 인원', '2=끔(기본 — 전원 실제 위치로 그림). 되살리려면 12 정도'],
    ['GANG_FALLOFF', '협공 2번째 피해', '0.8 = 두 번째 공격 피해 ×0.8'],
    ['GANG_FALLOFF_THIRD', '협공 3번째+ 피해', '0.5 = 세 번째 이후 공격 피해 ×0.5'],
    ['HUNT_RANGE', '적 추격 거리', 'm'],
    ['PLAYER_TARGET_LEASH', '내 타겟 추격 해제 거리', 'm — 적 부대·몹이 이보다 멀어지면 자동 이동과 타겟 해제'],
    ['BATTLE_BREAK_RANGE', '교전 해제 거리', 'm — 이보다 벌어지면 전투가 끊긴다(교전거리의 1.5배)'],
    ['CRIT_CHANCE', '치명타 확률', '0.2 = 5번 중 1번 (아이템으로 곱해서 올린다)'],
    ['CRIT_MUL', '치명타 배수', '2 = 피해 2배 (아이템으로 0.1씩 더한다)'],
    ['CRIT_CHANCE_MAX', '치명타 확률 상한', '0.35 = 10번 중 3~4번 — 아이템을 아무리 쌓아도 여기까지'],
    ['DODGE_BASE', '기본 회피 확률', '0.03 = 100번 중 3번 — 맞는 쪽이 굴려 그 공격을 무력화'],
    ['DODGE_MAX', '회피 확률 상한', '0.6 = 10번 중 6번 — 아이템을 아무리 쌓아도 여기까지'],
    ['CRIT_MUL_MAX', '치명타 배수 상한', '2.5 = 피해 2.5배 — 아이템을 아무리 쌓아도 여기까지'],
    ['ARC_ATK', '궁병 공격 배수', '0.75 = 공격 -25% (일방 사격의 대가)'],
    ['ARC_STATIONARY_SEC', '궁병 제자리 사격 유예', '게임초 — 같은 자리에서 이 시간 뒤 공격 감소'],
    ['ARC_STATIONARY_ATK_MUL', '궁병 제자리 공격 배수', '0.55 = 유예 뒤 공격력 55%'],
    ['ARC_STATIONARY_RESET_M', '궁병 자리 이동 판정', 'm — 이 거리 이상 움직이면 즉시 원래 공격력'],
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
    ['PLAYER_BASE_MOVE_MUL', '주인공 기본 이동 배수', '× — 임시 테스트, 인삼 중에는 인삼 배수로 대체 · G-8 측정에서 확정'],
    ['FLEE_GRACE', '도망 유예', '게임초 — 이탈 직후 재교전 차단(0이면 도망 불가)'],
    ['PLAYER_RETREAT_DISTANCE', '주인공 자동 퇴각 거리', 'm — 병력 30% 이하에서 부활 안내 전 달아나는 거리'],
    ['ENEMY_RETREAT_GONE_SEC', '적군 퇴각 소멸 시간', '게임초 — 퇴각 모션을 보인 뒤 사라질 때까지'],
    ['REVIVE_PANEL_DELAY_MS', '부활 안내 지연', '실시간 ms — 퇴각·전멸 확정 뒤 패널 표시까지'],
    ['MAP_TIP_CLICK_HIDE_MS', '지도 설명 클릭 후 숨김', '실시간 ms — 마커를 클릭한 뒤 툴팁 자동 닫힘'],
  ]},
  { cat: 'combat', title: '⌨ WASD 조작', note: '임시값 — 원판과 나란히 비교해 G-8 측정에서 확정.', items: [
    ['WASD_SPRINT_MUL', 'Shift 질주 배수', '×'],
    ['WASD_ATK_RANGE', '좌클릭 근접 거리', 'm — 보병·창병. 궁병은 ARCHER_RANGE 사용'],
    ['ARROW_BOW_FORWARD', '화살 발사점', '× 걷기 칸 폭 — 0=몸 중심 · 기병 실측 0.276'],
    ['WASD_ATK_ARC', '좌클릭 공격 각도', '도 — 360이면 전방위'],
    ['WASD_ATK_CD', '좌클릭 공격 간격', '실시간 초'],
    ['WASD_ATK_SQUAD_MUL', '좌클릭 부대 피해 배수', '× — 부대에만 적용(몹은 그대로). 0.5 = 1타 2명 → 1명'],
    ['WASD_SWING_FALLOFF_2', '부채꼴 2번째 대상 피해', '0.6 = 두 번째로 가까운 적은 ×0.6'],
    ['WASD_SWING_FALLOFF_3', '부채꼴 3번째+ 대상 피해', '0.35 = 세 번째 이후는 ×0.35'],
    ['WASD_CAM_K', '추적 카메라 감쇠', '클수록 주인공을 빠르게 따라감'],
    ['WASD_ROT_DPS', 'Q·E 카메라 회전', '도/실시간 초'],
    ['WASD_ZOOM_MIN', 'WASD 최소 줌', 'MapLibre 줌 단계'],
    ['WASD_ZOOM_MAX', 'WASD 최대 줌', 'MapLibre 줌 단계'],
    ['WASD_PITCH_MAX', 'WASD 최대 기울기', '도 — 지도 maxPitch 이하'],
    ['WASD_SPEED_MUL', 'WASD 이동 배수', '× — 본편 이동속도 사슬 뒤에 적용'],
    ['WASD_CAM_GRAB_DELAY_MS', '추적 카메라 시작 지연', '실시간 ms — 시작 flyTo 연출 뒤에 카메라를 잡음'],
    ['WASD_CAM_YIELD_MAX_MS', '지도 연출 양보 상한', '실시간 ms — flyTo가 끝나지 않아도 이후 추적을 복구'],
    ['STAMINA_MAX_SEC', '기본 스태미너', '실시간 초 — 아이템·연구 확장 전 기본 최대치'],
    ['STAMINA_DRAIN_PER_SEC', '질주 소모', '실시간 초당 스태미너'],
    ['STAMINA_REGEN_PER_SEC', '스태미너 회복', '실시간 초당 — 질주하지 않을 때'],
  ]},
  { cat: 'world', title: '💬 아군 병사 말풍선', items: [
    ['TROOP_CHATTER_CD', '발화 판정 간격', '게임초 — 같은 부대가 다음 대사를 판정하기까지'],
    ['TROOP_CHATTER_CHANCE', '발화 확률', '0.25 = 판정 한 번당 25%'],
    ['TROOP_CHATTER_MS', '말풍선 표시 시간', '실시간 ms — 배속과 무관'],
  ]},
  { cat: 'world', title: '🕳 던전 · 지하 1층', note: '임시값 — B1 동선과 전투 영상 측정 후 G-8에서 확정.', items: [
    ['DUNGEON_EXPEDITION_STRENGTH_MUL', '원정대 강도', '× — 지상 야전부대 병력 기준'],
    ['DUNGEON_EXPEDITION_COUNT', '원정대 수', '부대 — 자기 국을 뺀 3국'],
    ['DUNGEON_FIXED_ZOOM', '던전 고정 줌', 'MapLibre 줌 단계'],
    ['DUNGEON_WASD_SPEED_MUL', '던전 WASD 이동 배수', '× — BASE_SPEED 기준, 지상 주인공 배수와 독립 · G-8 측정에서 확정'],
    ['DUNGEON_FADE_MS', '입퇴장 암전', '실시간 ms — 들어갈 때와 나올 때 각각'],
    ['DUNGEON_MOB_DENSITY', '던전 몹 밀도', '× — 층 표의 기본 배치에 곱함'],
    ['DUNGEON_MOB_SPEED_MUL', '던전 몹 이동 배수', '× — 지상 값 기준. 던전 방이 좁아 지상 속도면 안 움직여 보인다'],
    ['DUNGEON_TOP_BUFF_ITEMS', '최상층 확정 상급 버프템', '개 — 장비와 별도. 탑 최상층도 같은 키를 쓴다'],
    ['DUNGEON_FAIL_EXIT_OFFSET_M', '실패 배출 거리', 'm — 자기 국 입구 밖쪽'],
    ['DUNGEON_GATE_RADIUS_M', '입구 이용 반경', 'm'],
    ['DUNGEON_WALL_CLEARANCE_M', '벽 앞 여유', 'm — 충돌 지점 전에 멈추는 거리'],
    ['DUNGEON_CHECK_MS', '층 클리어 확인', '실시간 ms'],
    ['DUNGEON_B3_POWER_MUL', '지하 3층 몹 체력 배수', '× — B2는 층 표에 1.3 고정'],
    ['DUNGEON_B4_POWER_MUL', '지하 4층 몹 체력 배수', '× — 최하층'],
    ['MOB_HP_GANGSI', '강시 체력', '병사 명분'],
    ['MOB_HP_SKELETON', '해골 체력', '병사 명분'],
    ['MOB_HP_DOKKAEBI_EARTH', '땅 도깨비 체력', '병사 명분 — 지하 2층'],
    ['MOB_HP_DOKKAEBI_POT', '솥 진 뚱도깨비 체력', '병사 명분 — 지하 3층'],
    ['MOB_HP_DOKKAEBI_ICE', '얼음 도깨비 체력', '병사 명분 — 탑 2층'],
    ['MOB_HP_DOKKAEBI_FAT', '붉은 뚱도깨비 체력', '병사 명분 — 탑 2층'],
    ['MOB_HP_DOKKAEBI_SAGE', '도깨비 술사 체력', '병사 명분 — 탑 3층'],
    ['MOB_HP_DOKKAEBI_GENERAL', '도깨비 장수 체력', '병사 명분 — 탑 3층 · 왕 다음'],
  ]},
  { cat: 'world', title: '🗼 던전 · 탑던전', note: '임시값 — 실제 플레이 측정 후 확정.', items: [
    ['TOWER_MOB_POWER_MUL', '탑 도깨비 체력 배수', '× — 층 표 기본 체력에 곱함'],
    ['TOWER_T2_POWER_MUL', '탑 2층 몹 체력 배수', '× — 층 표 기본 체력에 곱함'],
    ['TOWER_T3_POWER_MUL', '탑 3층 몹 체력 배수', '× — 꼭대기'],
    ['TOWER_EXPEDITION_STRENGTH_MUL', '세뇌군 강도', '× — 지상 야전부대 병력 기준'],
    ['TOWER_EXPEDITION_COUNT', '세뇌군 부대 수', '부대 — 한 국에서만 나온다'],
  ]},
  { cat: 'world', title: '⛏ 외곽 자원 채집', note: '제작 기능은 아직 미개방. 임시값 — G-8 측정에서 확정.', items: [
    ['FARMING_NODE_COUNT', '자원 배치 수', '개 — 52동의 외곽 후보에 서로 떨어뜨려 배치'],
    ['FARMING_HITS_MIN', '채집 최소 타격', '회'],
    ['FARMING_HITS_MAX', '채집 최대 타격', '회'],
    ['FARMING_HIT_RANGE', '채집 타격 거리', 'm — 궁병은 자기 사거리가 더 길면 그 값을 사용'],
    ['FARMING_DROP_COUNT', '완료당 조각', '개'],
    ['FARMING_RESPAWN', '자원 재생성', '게임초'],
    ['FARMING_BUFF_ITEM_DROP', '채집 부산물 버프템 확률', '0.08 — 하급만. 0이면 재료 조각만 나온다'],
  ]},
  { cat: 'combat', title: '💥 타격 피드백 4등급', note: '임시값 — G-8 측정에서 확정. 1 일반 · 2 치명타 · 3 격파 · 4 우두머리/장군/성문 격파.', items: [
    ['HIT_FX_STOP_1_MS', '1단 히트스톱', '실시간 ms'],
    ['HIT_FX_STOP_2_MS', '2단 히트스톱', '실시간 ms'],
    ['HIT_FX_STOP_3_MS', '3단 히트스톱', '실시간 ms'],
    ['HIT_FX_STOP_4_MS', '4단 히트스톱', '실시간 ms'],
    ['HIT_FX_SHAKE_1_PX', '1단 지도 흔들림', 'px'],
    ['HIT_FX_SHAKE_2_PX', '2단 지도 흔들림', 'px'],
    ['HIT_FX_SHAKE_3_PX', '3단 지도 흔들림', 'px'],
    ['HIT_FX_SHAKE_4_PX', '4단 지도 흔들림', 'px'],
    ['HIT_FX_FLASH_1_ALPHA', '1단 화면 섬광', '알파 0~1'],
    ['HIT_FX_FLASH_2_ALPHA', '2단 화면 섬광', '알파 0~1'],
    ['HIT_FX_FLASH_3_ALPHA', '3단 화면 섬광', '알파 0~1'],
    ['HIT_FX_FLASH_4_ALPHA', '4단 화면 섬광', '알파 0~1'],
    ['HIT_FX_DAMAGE_1_SCALE', '1단 피해 숫자', '×'],
    ['HIT_FX_DAMAGE_2_SCALE', '2단 피해 숫자', '×'],
    ['HIT_FX_DAMAGE_3_SCALE', '3단 피해 숫자', '×'],
    ['HIT_FX_DAMAGE_4_SCALE', '4단 피해 숫자', '×'],
    ['HIT_FX_SHAKE_DECAY_PX_PER_SEC', '흔들림 선형 감쇠', 'px/실시간 초'],
    ['HIT_FX_FLASH_DECAY_PER_SEC', '섬광 선형 감쇠', '알파/실시간 초'],
    ['MOB_HIT_RECOIL_PX', '몹 피격 반동', 'px — 맞은 방향으로 밀렸다 돌아온다 · 임시값, G-8 측정에서 확정'],
    ['HIT_FX_ZOOM_PUNCH', '4단 줌 펀치', '배율 증가분 — 0.015 = 1.5% · 4단(우두머리/장군/성문)에만 · 임시값, G-8 측정에서 확정'],
    ['HIT_FX_ZOOM_DECAY_PER_SEC', '줌 펀치 감쇠', '초당 배율 감소 — 0.06이면 약 0.25초에 소멸 · 임시값, G-8 측정에서 확정'],
    ['HIT_SPARK_LIMIT_PER_SEC', '타격 스파크 상한', '개/실시간 초 — 20배속 DOM 폭주 방지'],
    ['SKILL1_RING_M', '스킬1 발동 링', 'm — 전용 반경 함수가 없을 때 사용'],
    ['SKILL3_RING_M', '스킬3 발동 링', 'm — 전용 반경 함수가 없을 때 사용'],
  ]},
  { cat: 'combat', title: '📜 손절부인 안내 배너', items: [
    ['ADVISOR_SHOW_SEC', '배너 표시 시간', '실시간 초 — 클릭하면 즉시 닫힘'],
    ['ADVISOR_GAP_SEC', '배너 최소 간격', '게임초 — 안내가 연달아 겹치지 않게 대기'],
    ['ADVISOR_INTRO_DELAY_SEC', '입성 안내 대기', '게임초 — 본게임 입성 뒤 첫 안내까지'],
    ['ADVISOR_MERIT_TIP_SEC', '전과 안내 시점', '게임초 — 이 시간이 지나고 아직 승급 전이면 뜬다'],
    ['ADVISOR_MP_TIP_PCT', '공력 안내 문턱', '% — 현재 공력이 최대치의 이 비율 미만일 때'],
    ['ADVISOR_INJURED_TIP', '부상병 조언 문턱', '명 — 이 인원 이상이면 치료소를 권한다'],
    ['ADVISOR_RESEARCH_TIP_GOLD', '개발 조언 문턱', '냥 — 이만큼 모이면 연구를 권한다(1단계 15냥)'],
  ]},
  { cat: 'world', title: '⚔️ 성 공격 상단 알림', items: [
    ['SIEGE_ALERT_SEC', '알림 표시 시간', '실시간 초 — 이 시간 뒤 스스로 사라진다'],
  ]},
  { cat: 'world', title: '🐎 토허족 침입', note: '전투가 아닌 재난 이벤트. 주기·행진은 게임초(배속 연동), 카메라만 실시간.', items: [
    ['TOHEO_FIRST_DELAY_SEC', '첫 침입 대기', '게임초 — 이 시각 전에는 오지 않는다'],
    ['TOHEO_SMALL_PERIOD_SEC', '소규모 주기', '게임초'],
    ['TOHEO_BIG_PERIOD_SEC', '대규모 주기', '게임초 — 겹치면 대규모가 이긴다'],
    ['TOHEO_SMALL_RIDERS', '소규모 기병 수', '족장 포함'],
    ['TOHEO_BIG_RIDERS', '대규모 기병 수', '족장 포함'],
    ['TOHEO_SMALL_PCT', '소규모 병력 감소', '% — 목표국 부대의 현재 병력 기준'],
    ['TOHEO_BIG_PCT', '대규모 병력 감소', '% — 목표국 부대의 현재 병력 기준'],
    ['TOHEO_MARCH_SEC', '행진 시간', '게임초 — 피해가 이 구간에 고르게 나뉜다'],
    ['TOHEO_MARCH_SPAN_M', '행진 직선 길이', 'm — 중심에서 앞뒤로'],
    ['TOHEO_SMALL_PASS_M', '소규모 통과 거리', 'm — 플레이어 옆을 스치는 거리'],
    ['TOHEO_TARGET_BIAS', '목표 쏠림 지수', '영토수^이 값 · 0=무작위 1=비례 2=1위쏠림'],
    ['TOHEO_REPEAT_MUL', '연속 타격 배수', '직전 목표의 가중치 배수 — 0.35면 65% 깎는다'],
    ['TOHEO_COL_GAP_M', '좌우 열 간격', 'm'],
    ['TOHEO_ROW_GAP_M', '앞뒤 줄 간격', 'm'],
    ['TOHEO_COLS', '횡대 열 수', '개 — 넓을수록 쓸고 가는 느낌. 4가 12기·8기 모두 줄이 고르다'],
    ['TOHEO_SHAKE_PX', '등장 화면 흔들림', 'px'],
    ['TOHEO_CAM_SEC', '대규모 시선 이동', '실시간 초 — 이 동안 추적 카메라가 멈춘다'],
    ['TOHEO_CAM_FLY_MS', '시선 이동 속도', '실시간 ms'],
  ]},
  { cat: 'combat', title: '🔊 효과음', items: [
    ['SFX_MAX_PER_SEC', '효과음 초당 상한', '종류별 개/실시간 초 — 대규모 전투 연속음을 제한'],
    ['SFX_HIT_VOLUME', '타격음 크기', '0~1'],
    ['SFX_HIT_FREQ', '타격음 기준음', 'Hz'],
    ['SFX_HIT_MS', '타격음 길이', '실시간 ms'],
    ['SFX_COIN_VOLUME', '동전음 크기', '0~1'],
    ['SFX_COIN_FREQ', '동전음 기준음', 'Hz'],
    ['SFX_COIN_MS', '동전음 길이', '실시간 ms'],
    ['SFX_CAPTURE_VOLUME', '점령음 크기', '0~1'],
    ['SFX_CAPTURE_FREQ', '점령음 기준음', 'Hz'],
    ['SFX_CAPTURE_MS', '점령음 길이', '실시간 ms'],
    ['SFX_FILE_VOLUME', '파일 전투음 크기', '0~1 · 녹음 타격음 전용 · 임시값, G-8 측정에서 확정'],
    ['SFX_BOSS_PITCH', '우두머리 재생 피치', '× — 같은 몹 음원을 낮게 재생 · 임시값, G-8 측정에서 확정'],
    ['SFX_HIT_PITCH_JITTER', '타격음 피치 지터', '0~1 · ±비율로 매번 흔든다 — 0.08이면 ±8% · 임시값, G-8 측정에서 확정'],
    ['SFX_BOW_HIT_DELAY_MS', '궁병 명중음 지연', '실시간 ms — 화살 화면 이동 .32초와 맞춤'],
    ['SFX_CROWD_BED_VOLUME', '공성 군중 베드 크기', '0~1 · 임시값, G-8 측정에서 확정'],
    ['SFX_CROWD_SURGE_VOLUME', '공성 함성 크기', '0~1 · 공성 시작 1회 · 임시값, G-8 측정에서 확정'],
    ['SFX_CROWD_CROSSFADE_SEC', '군중 루프 교차 시간', '실시간 초 · 끝과 시작을 겹치는 시간'],
    ['SFX_CROWD_NEAR_PX', '근접 군중음 화면 거리', 'px · 화면 중심에서 공성 지점까지'],
    ['SFX_SIEGE_IDLE_STOP_MS', '공성 군중음 종료 유예', '실시간 ms · 마지막 공성 타격 뒤 정지'],
    ['SFX_UI_VOLUME', 'UI 클릭·패널음 크기', '0~1 · 버튼 89곳 공통 · 임시값, 귀로 확정'],
    ['SFX_FLOW_VOLUME', '거래·성장음 크기', '0~1 · 구매·연구완료·전직·아이템'],
    ['SFX_CINE_VOLUME', '연출 스팅어 크기', '0~1 · 성 함락·승리·패배·퀘스트'],
    ['SFX_ALERT_VOLUME', '알림·NPC음 크기', '0~1 · 조언배너·습격경보·대화·던전'],
    ['SFX_UI_MIN_GAP_MS', 'UI 클릭음 최소 간격', '실시간 ms · 연타·중첩 요소 이중재생 방지'],
    ['SFX_UI_PITCH_JITTER', 'UI음 피치 흔들기', '0~0.2 · 0.06=±6% · 0이면 고정 · 같은 파일 반복 피로를 줄인다'],
    ['SFX_STREAK_VOLUME', '연속 상한가 소리 크기', '0~1 · 임시값, G-8 측정에서 확정'],
    ['SFX_STREAK_FREQ', '연속 상한가 기준음', 'Hz · 임시값, G-8 측정에서 확정'],
    ['SFX_STREAK_MS', '연속 상한가 소리 길이', '실시간 ms · 임시값, G-8 측정에서 확정'],
  ]},
  { cat: 'combat', title: '🎵 배경음악', items: [
    ['BGM_VOLUME', '배경음악 크기', '0~1 · 임시값, 사용자가 귀로 확정'],
    ['BGM_CROSSFADE_SEC', '곡 전환 교차 시간', '실시간 초'],
    ['BGM_PRELOAD_SEC', '다음 곡 선행 로드', '실시간 초 · 현재 곡 종료 전'],
    ['BGM_INTRO_FANFARE_SEC', '오프닝 팡파르 보장 시간', '실시간 초 · 0 이하면 오프닝(인트로+카드) 내내 안 끊는다'],
  ]},
  { cat: 'combat', title: '📈 연속 상한가', note: '임시값 — G-8 측정에서 확정. 유지 시간은 도로를 걸어 다음 몹까지 가는 시간을 견디는 게임초다.', items: [
    ['KILL_STREAK_WINDOW_SEC', '연쇄 유지 시간', '게임초 — 다음 처치가 없으면 0으로 초기화'],
    ['KILL_STREAK_STEP_1', '1단계 필요 처치', '회'],
    ['KILL_STREAK_STEP_2', '2단계 필요 처치', '회'],
    ['KILL_STREAK_STEP_3', '3단계 필요 처치', '회'],
    ['KILL_STREAK_GOLD_BONUS_1', '1단계 금 보너스', '0.1 = +10%'],
    ['KILL_STREAK_GOLD_BONUS_2', '2단계 금 보너스', '0.25 = +25%'],
    ['KILL_STREAK_GOLD_BONUS_3', '3단계 금 보너스', '0.5 = +50%'],
    ['KILL_STREAK_DROP_BONUS_1', '1단계 드롭률 보너스', '0.25 = 기존 확률 ×1.25'],
    ['KILL_STREAK_DROP_BONUS_2', '2단계 드롭률 보너스', '0.5 = 기존 확률 ×1.5'],
    ['KILL_STREAK_DROP_BONUS_3', '3단계 드롭률 보너스', '1 = 기존 확률 ×2'],
    ['KILL_STREAK_FLOAT_LIMIT_PER_SEC', '단계 표시 초당 상한', '개/실시간 초 — 피해 숫자와 같은 도배 방지'],
    ['KILL_STREAK_FLOAT_MS', '단계 표시 지속', '실시간 ms'],
    ['KILL_STREAK_FLOAT_Y_PX', '단계 표시 높이', 'px — 처치 지점 위'],
  ]},
  { cat: 'combat', title: '🔵 공력 (스킬 자원)', items: [
    ['MP_MAX', '공력 최대치', '스킬을 쓰는 데 드는 자원 — 보병 스킬1은 최대치의 10% 소모'],
    ['MP_START', '시작 공력', '새 게임 시작 시 — 50이면 최대치의 절반'],
    ['START_MP_POTION', '시작 공력 물약', '개 — 공력 물약 (소), 소지 상한 10개'],
    ['MP_REGEN', '회복 속도', '게임초당 — 1이면 0에서 100까지 100게임초'],
    ['MP_ON_KILL', '처치 보상', '몹·적 부대 처치당 공력 — 0이면 보상 없음'],
    ['SKILL1_MP_COST', '스킬1 공력 비용', '최대 공력 비율 — 0.1이면 최대치의 10%'],
    ['SKILL1_DMG_MUL', '스킬1 일대일 피해', '실제 평타 피해 배수 — 2.5면 평타의 2.5배'],
    ['SKILL1_COOLDOWN', '스킬1 재사용', '게임초 — 발동 후 다시 쓸 수 있을 때까지'],
    ['SKILL2_MP_COST', '스킬2 공력 비용', '최대 공력 비율 — 0.1이면 최대치의 10%'],
    ['SKILL2_DMG_MUL', '스킬2 광역 피해', '실제 평타 피해 배수'],
    ['SKILL2_RADIUS', '스킬2 광역 반경', 'm — 주변의 적 부대와 몹 모두 피해'],
    ['ENEMY_SKILL2_RADIUS', '적군 스킬2 광역 반경', 'm — 플레이어와 분리. 올리면 난이도가 급히 오른다'],
    ['SKILL2_COOLDOWN', '스킬2 재사용', '게임초 — 발동 후 다시 쓸 수 있을 때까지'],
    ['ENEMY_SKILL_COOLDOWN_MUL', '적군 스킬 재사용 배수', '2면 플레이어보다 사용 빈도 절반'],
    ['ENEMY_SKILL_DAMAGE_MUL', '적군 스킬 피해 배수', '0.7이면 같은 플레이어 스킬 피해의 70%'],
    ['SKILL3_MP_COST', '스킬3 공력 비용', '최대 공력 비율 — 0.1이면 최대치의 10%'],
    ['SKILL3_DMG_MUL', '스킬3 연속기 총 피해', '두 타격을 합친 실제 평타 피해 배수'],
    ['SKILL3_HITS', '스킬3 연속 타격 수', '회 — 기본 2연속'],
    ['SKILL3_HIT_GAP_MS', '스킬3 타격 간격', '실시간 ms — 숫자가 겹치지 않고 연속기로 보이게'],
    ['SKILL3_COOLDOWN', '스킬3 재사용', '게임초 — 발동 후 다시 쓸 수 있을 때까지'],
    ['SKILL4_MP_COST', '스킬4 공력 비용', '최대 공력 비율 — 0.1이면 최대치의 10%'],
    ['SKILL4_MUL', '스킬4 강화 배수', '공격·방어·치명타 확률·치명타 배율 공통 배수'],
    ['SKILL4_DURATION_MS', '스킬4 지속시간', '실시간 ms — 60000이면 실제 1분'],
    ['SKILL4_COOLDOWN', '스킬4 재사용', '게임초 — 발동 후 다시 쓸 수 있을 때까지'],
    ['SKILL_CAST_SHAKE_PX', '스킬 발동 지도 흔들림', 'px — 스킬 발동 흔들림의 기준 세기'],
    ['SKILL1_CAST_SHAKE_MUL', '스킬1 발동 흔들림 배수', '× — 0이면 끔'],
    ['SKILL2_CAST_SHAKE_MUL', '스킬2 발동 흔들림 배수', '× — 0이면 끔'],
    ['SKILL3_CAST_SHAKE_MUL', '스킬3 발동 흔들림 배수', '× — 0이면 끔'],
    ['SKILL4_CAST_SHAKE_MUL', '스킬4 발동 흔들림 배수', '× — 0이면 끔'],
  ]},
  { cat: 'combat', title: '⭐ 전직·기병', items: [
    ['ELITE_MUL', '특임대 공/방 배수', '×(공·방 각각)'],
    ['MOUNT_ATK_BONUS', '기병 공격 보너스', '0.3 = +30%'],
    ['MOUNT_SPEED_MUL', '기병 이동 배수', '×'],
    ['CAV_ATK_RANGE_MUL', '기병 근접 사거리 배수', '× — 보병·창병에만 적용. 1.6이면 50m → 80m'],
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
    ['HERO_ATK_MUL', '영웅 공격력 배수', '× 일반 병사 대비'],
    ['HERO_DEF_MUL', '영웅 방어력 배수', '× 일반 병사 대비'],
    ['HERO_TALK_R', '말 걸기 거리', 'm — 아군 장군에게 말을 걸 수 있는 거리'],
    ['HERO_TALK_CD', '같은 장군 재대화 대기', '게임초 — 보상은 없다'],
  ]},
  { cat: 'terr', title: '🎯 시작 위치 · 첫 공성', note: '임시값 — G-8 측정에서 확정. 공성 시간은 메시지 패널을 읽는 동안 정지한다.', items: [
    ['START_WU_SPAWN_MIN_M', '압구정 시작 최소 거리', 'm — 주요거점 중심 기준'],
    ['START_WU_SPAWN_MAX_M', '압구정 시작 최대 거리', 'm — 주요거점 중심 기준'],
    ['TUTORIAL_SIDE_UNITS', '첫 공성 진영별 부대 수', '부대 — 플레이어·영웅 포함'],
    ['TUTORIAL_FORCE_RETREAT_REAL_SEC', '첫 공성 정리 시작', '실시간 초'],
    ['TUTORIAL_MAX_REAL_SEC', '첫 공성 최대 시간', '실시간 초'],
    ['TUTORIAL_RETREAT_REAL_SEC', '첫 공성 퇴각 시간', '실시간 초'],
    ['TUTORIAL_CAPTURE_REAL_SEC', '첫 공성 점령 연출', '실시간 초'],
    ['TUTORIAL_SIEGE_MESSAGE_DELAY_REAL_SEC', '첫 공성 첫 대사 지연', '실시간 초'],
    ['TUTORIAL_START_ZOOM', '첫 공성 시작 줌', '지도 줌 — 주인공 식별 크기'],
    ['TUTORIAL_START_LOOK_AHEAD_M', '첫 공성 카메라 앞보기', 'm — 주인공에서 성 방향'],
    ['INTRO_IDLE_START_SEC', '메인 페이지 자동 진행', '실시간 초 — 방치하면 새 게임으로'],
  ]},
  { cat: 'terr', title: '🏘 비전투 NPC', items: [
    ['TOWN_PER_DONG', '동별 마을사람 수', '명 — 0이면 마을사람 없음'],
    ['AMBIENT_NPC_MIN_GAP', '비전투 NPC 등장 최소 간격', 'm — 가능한 범위에서 도사·주민끼리 띄움'],
    ['TOWN_NPC_TALK_CD', '같은 주민 재대화 대기', '게임초 — 주민 1명마다 따로 적용'],
    ['TOWN_NPC_TALK_R', '주민 말 걸기 거리', 'm — 도사와 따로'],
    ['SUPPORT_NPC_TALK_R', '지원 NPC 말 걸기 거리', 'm — 책사·보급병·군악대·투석기'],
    ['SUPPORT_NPC_TALK_CD', '같은 지원 NPC 재대화 대기', '게임초'],
    ['TOWN_NPC_TALK_CLOSE_MUL', '대화창 닫힘 거리 배수', '× 말 걸기 거리 — 이만큼 멀어지면 자동으로 닫힌다'],
    ['NPC_GIFT_MID_RATE', '주민 중급 선물 확률', '0.25 = 25% — 나머지는 하급'],
    ['NPC_GOLD_MIN', '행상 군자금 최소', '냥'],
    ['NPC_GOLD_MAX', '행상 군자금 최대', '냥'],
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
    ['FRONTLINE_RADIUS', '전선 급행 반경', 'm — 목적지가 전선에서 이 안이면 급행 (현재 미사용 — 전선 급행 아이템 연결 대기)'],
    ['FRONTLINE_LINGER', '전선 유지 시간', '게임초 — 최근 전투 위치의 급행 판정 유지 (현재 미사용 — 전선 급행 아이템 연결 대기)'],
  ]},

  /* ═══════════ 무기·상점 ═══════════ */
  { cat: 'weapon', title: '🗡 무기 8등급 — 공격 배수', items: [
    ['WEAPON_T1_ATK', '1등급 연습용', '1.00 = 보정 없음(시작 지급)'],
    ['WEAPON_T2_ATK', '2등급 죽(竹)', '1.08 = +8% — 무역상'],
    ['WEAPON_T3_ATK', '3등급 뼈(骨)', '1.15 = +15% — 국제상인'],
    ['WEAPON_T4_ATK', '4등급 청동', '1.22 = +22% — 국제무역상'],
    ['WEAPON_T5_ATK', '5등급 철', '1.30 = +30% — 미개방(던전 예정)'],
    ['WEAPON_T6_ATK', '6등급 강철', '1.40 = +40% — 미개방'],
    ['WEAPON_T7_ATK', '7등급 제련', '1.52 = +52% — 미개방'],
    ['WEAPON_T8_ATK', '8등급 강화제련', '1.65 = +65% — 미개방'],
  ]},
  { cat: 'weapon', title: '💰 무기 가격', items: [
    ['WEAPON_T2_PRICE', '2등급 가격', '냥 — 무역상'],
    ['WEAPON_T3_PRICE', '3등급 가격', '냥 — 국제상인'],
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
  { cat: 'build', title: '🏰 성 표시 크기', note: '눈으로 맞추는 값 — 시작 줌(15.3)의 크기는 이 값과 무관하게 고정이다.', items: [
    ['CASTLE_ZOOM_EXP', '성 줌 민감도', '지수 — 1.0=지도와 같이 커짐(옛 값) · 0.35=다른 건물과 동일 · 낮출수록 줌인해도 덜 커짐'],
  ]},
  { cat: 'build', title: '🏗 건물 공통 (연구)', items: [
    ['BUILDING_MODE', '버프 발동 방식', '', 'enum', ['지속형 — 10초 주둔 → 지속시간 동안 어디서든',
      '범위형 — 건물 반경 안에 있는 동안만', '영구형 — 연구만 끝나면 항상']],
    ['RESEARCH_TIME', '연구 소요', '게임초 — 45초 뒤 한 단계 완성'],
    ['RESEARCH_COST_1', 'Lv.1 연구비', '냥'],
    ['RESEARCH_COST_2', 'Lv.2 연구비', '냥'],
    ['RESEARCH_COST_3', 'Lv.3 연구비', '냥'],
  ]},
  { cat: 'build', title: '📦 병참기지', items: [
    ['DEPOT_MUL', '신속보급 · 병력 (기본)', '1.1 = +10%'],
    ['DEPOT_MUL_1', '└ Lv.1', '1.2 = 병력 ×1.2'], ['DEPOT_MUL_2', '└ Lv.2', '1.35 = 병력 ×1.35'], ['DEPOT_MUL_3', '└ Lv.3', '1.5 = 병력 ×1.5'],
    ['DEPOT_DEF_BONUS', '갑옷수선 · 방어 (기본)', '0.03 = +3%'],
    ['DEPOT_DEF_1', '└ Lv.1', '0.06 = +6%'], ['DEPOT_DEF_2', '└ Lv.2', '0.10 = +10%'], ['DEPOT_DEF_3', '└ Lv.3', '0.15 = +15%'],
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
    ['TRAIN_DEF_1', '└ Lv.1', '0.06 = +6%'], ['TRAIN_DEF_2', '└ Lv.2', '0.10 = +10%'], ['TRAIN_DEF_3', '└ Lv.3', '0.15 = +15%'],
    ['TRAIN_ATK_BONUS', '전투훈련 · 공격 (기본)', '0.03 = +3%'],
    ['TRAIN_ATK_1', '└ Lv.1', '0.06 = +6%'], ['TRAIN_ATK_2', '└ Lv.2', '0.10 = +10%'], ['TRAIN_ATK_3', '└ Lv.3', '0.15 = +15%'],
    ['TRAIN_CRIT', '진법훈련 · 치명타 확률 (기본)', '0.02 = +2%p — 20% 상한을 넘는 유일한 길'],
    ['TRAIN_CRIT_1', '└ Lv.1', '0.04 = +4%p'], ['TRAIN_CRIT_2', '└ Lv.2', '0.07 = +7%p'], ['TRAIN_CRIT_3', '└ Lv.3', '0.10 = +10%p'],
    ['TRAIN_BUFF', '버프 지속', '게임초'],
    ['TRAIN_DWELL', '발동 주둔시간', '게임초'],
  ]},
  { cat: 'build', title: '🏥 치료소', items: [
    ['CLINIC_BONUS', '의서보급 · 공/방 (기본)', '0.03 = +3%'],
    ['CLINIC_AD_1', '└ Lv.1', '0.06 = +6%'], ['CLINIC_AD_2', '└ Lv.2', '0.10 = +10%'], ['CLINIC_AD_3', '└ Lv.3', '0.15 = +15%'],
    ['TONIC_COST', '탕약 복용비 (기본)', '냥 — 약재강화가 이걸 깎는다'],
    ['TONIC_COST_1', '└ Lv.1', '3냥'], ['TONIC_COST_2', '└ Lv.2', '2냥'], ['TONIC_COST_3', '└ Lv.3', '1냥'],
    ['CLINIC_BUFF', '버프 지속', '게임초'],
  ]},
  { cat: 'build', title: '📚 학당 (영구 연구)', items: [
    ['ACADEMY_RADIUS', '학당 이용 반경', 'm'],
    ['ACADEMY_COST_1', 'Lv.1 연구비', '15냥 (대치는 12냥)'],
    ['ACADEMY_COST_2', 'Lv.2 연구비', '25냥 (대치는 20냥)'],
    ['ACADEMY_COST_3', 'Lv.3 연구비', '40냥 (대치는 32냥)'],
    ['ACADEMY_TIME', '연구 소요 시간', '게임초 — 기본 45, 대치 35'],
    ['ACADEMY_MAX', '항목당 최대 단계', '3회 — 무한 인플레 방지'],
    ['ACADEMY_TACTICS_INC', '병법 1회 이속 증가', '0.05 = +5% (대치는 +5.2%)'],
    ['ACADEMY_FORMATION_INC', '진법 1회 공속 증가', '0.05 = +5%'],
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
    ['CAPTURE_RATE', '초당 점령 상승', '가중치1 기준 — 구청 안에서는 부대당 가중치 3'],
    ['CAPTURE_PLAYER_W', '주인공 점령 가산', '수비 1부대 = 3 — 0이면 옛 동작'],
    ['CAPTURE_DECAY_RATE', '점령도 감소', '초당 — 공격이 끊겼을 때. 상승값보다 크면 잠깐 밀려도 다 녹는다'],
    ['CAPTURE_PUSHBACK_RATE', '수비 되돌림', '초당/가중치 — 수비가 공격을 넘어선 만큼 점령도를 깎는다'],
    ['OFFICE_RADIUS', '거점 영향 반경', 'm(안에서 ×3)'],
    ['OFFICE_HEAL_RADIUS', '성 회복 반경', 'm — 아군 성 부상병 일괄 회복'],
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
    ['ROUTE_HAN_SAMPLE_M', '한강 경로 검사 간격', 'm — 도로가 한강 본류에 들어가면 clamp 직선으로 유지'],
  ]},
  { cat: 'move', title: '🐫 국제상인', items: [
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
  { cat: 'item', title: '🎒 아이템 · 가방/드롭/매입', note: '⚠ 아이템의 티어·종류·수치는 사람이 관리하는 item_defs.js 표에 있다. 여기는 "그것을 얼마나 자주 떨어뜨리고 얼마에 사고파는가" 만 정한다.', items: [
    ['BAG_SLOTS', '인벤토리 칸', '칸 — 무기·장착품·소모품을 다 합쳐 센다'],
    ['START_HEAL_POTION', '시작 고급 탕약', '개 — 부상병 회복. item_defs의 hold(10)를 넘으면 잘린다'],
    ['MOB_ITEM_DROP', '야외 몹 장비 드롭률', '0.32 = 처치당 32% — 임시값, G-8 측정에서 확정'],
    ['MOB_RING1_ITEM_DROP', '링1 T1 장비 드롭률', '0.55 = 쥐·개구리·뱀 전용 — 임시값, G-8 측정에서 확정'],
    ['RECRUIT_BOOK_DROP', '모병책 별도 드롭률', '0.25 = 장비와 별개로 처치당 25% — 임시값, G-8 측정에서 확정'],
    ['RECRUIT_BOOK_FULL_CD', '모병책 가득 참 안내 대기', '게임초 — 같은 안내를 다시 띄우기까지'],
    ['BUFF_ITEM_DROP', '버프템 별도 드롭률', '0.15 = 모병책·공력 제외 소모품 — 임시값, G-8 측정에서 확정'],
    ['MP_POTION_DROP', '공력 물약 몹 드롭률', '0.22 = 처치당 22% — 버프템 추첨과 별개 굴림'],
    ['MP_POTION_SQUAD_DROP', '공력 물약 부대 드롭률', '0.3 = 적 부대 격파 3~4번에 1개'],
    ['MP_POTION_CITY', '성 함락 확정 공력 물약', '개 — 굴림 없이 확정'],
    ['SQUAD_BUFF_ITEM_DROP', '부대 격파 버프템 확률', '0.2 = 적 부대 격파 5번에 1번 — 던전 원정대도 같다'],
    ['SQUAD_BUFF_T3_RATE', '└ 그중 중급 비율', '0.25'],
    ['SQUAD_BUFF_T6_RATE', '└ 그중 상급 비율', '0.05 — 중급보다 먼저 판정한다'],
    ['CITY_BUFF_ITEMS', '성 함락 확정 상급 버프템', '개 — 굴림 없이 확정'],
    ['MOB_ITEM_T2_SHARE', '링1 중급 스냅 굴림', '0 = 폐지(2026-08-18) — 링1은 순수 하급'],
    ['BOSS_ITEM_T3_RATE', '우두머리 3티어 확률', '0.03 = 3% — 우두머리는 나머지 확률로 2티어'],
    ['BOSS_ITEM_T4_RATE', '우두머리 4티어 확률', '0.005 = 0.5%'],
    ['ITEM_SELL_T1', '1티어 매입가', '냥'],
    ['ITEM_SELL_T2', '2티어 매입가', '냥'],
    ['ITEM_SELL_T3', '3티어 매입가', '냥'],
    ['ITEM_SELL_T4', '4티어 매입가', '냥'],
    ['ITEM_SELL_T5', '5티어 매입가', '냥'],
    ['ITEM_SELL_T6', '6티어 매입가', '냥'],
    ['ITEM_SELL_BUY_RATIO', '매입가 상한 배수', '× 구매가 — 등급표와 낮은 쪽을 쓴다'],
    ['CARAVAN_ITEM_TIER', '떠돌이 판매 티어', '티어 — 떠돌이는 검·창·활만 판매'],
    ['CARAVAN_ITEM_PRICE', '떠돌이 아이템 값', '냥'],
    ['CASTLE_ITEM_MAX_TIER', '성 상점 장비 최고 티어', '티어 — 비무기 공격·방어 장비만 진열'],
    ['RECRUIT_MAX_STACK', '고급모병서 누적 상한', '개 — 1개당 병력 상한 +5%'],
    ['START_BUCK', '시작 보유 불', '불 — 아직 벌 곳도 쓸 곳도 없다(그릇만)'],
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
  { cat: 'mob', title: '💬 도적·탈주병 말대꾸', note: '소굴에 다가가면 가장 가까운 하나가 한 줄 던진다. 대사표는 js/npcs.js 의 MOB_TALK_LINES.', items: [
    ['MOB_TALK_R', '말 거는 거리', 'm — 도사(130m)보다 짧다'],
    ['MOB_TALK_CD', '다음 대사까지', '게임초 — 여럿이 동시에 떠드는 것을 막는다'],
    ['MOB_TALK_MS', '말풍선 표시 시간', '실시간 ms — 배속과 무관'],
  ]},
  { cat: 'mob', title: '🧭 몹 · 시작 사냥 링', note: '임시값 — G-8 측정에서 확정. 링은 본게임에서 고른 시작 동을 중심으로 고정되고, 개구리만 반경 대신 물가를 따른다.', items: [
    ['MOB_HUNT_RING1_RADIUS', '링1 바깥 반경', 'm — 쥐·개구리·뱀 근거리(개구리는 물가 우선)'],
    ['MOB_HUNT_RING2_RADIUS', '링2 바깥 반경', 'm — 벌·멧돼지 중거리'],
    ['MOB_HUNT_RING3_RADIUS', '링3 바깥 반경', 'm — 기존 소굴·수비대 구간, 신규 스폰 없음'],
    ['MOB_FROG_SHORE_GAP', '개구리 물가 간격', 'm — 수면 폴리곤 경계에서 육지 쪽 거리'],
    ['MOB_RAT_COUNT', '쥐 수', '마리 — 공원 고정·비선공'],
    ['MOB_RAT_HP', '쥐 체력', '병사 명분'],
    ['MOB_RAT_GOLD', '쥐 드롭 금', '냥'],
    ['MOB_FROG_COUNT', '개구리 수', '마리 — 물가 비선공'],
    ['MOB_FROG_HP', '개구리 체력', '병사 명분'],
    ['MOB_FROG_GOLD', '개구리 드롭 금', '냥'],
    ['MOB_SNAKE_COUNT', '뱀 수', '마리 — 공원 고정·비선공'],
    ['MOB_SNAKE_HP', '뱀 체력', '병사 명분'],
    ['MOB_SNAKE_GOLD', '뱀 드롭 금', '냥'],
    ['MOB_BEE_COUNT', '벌 수', '마리 — 링2'],
    ['MOB_BEE_HP', '벌 체력', '병사 명분'],
    ['MOB_BEE_GOLD', '벌 드롭 금', '냥'],
    ['MOB_BEE_SPEED_MUL', '벌 이동속도', '× — 야수 공통 배회·추격 속도에 곱함'],
    ['MOB_LEOPARD_COUNT', '표범 수', '마리 — 링2 희소'],
    ['MOB_LEOPARD_HP', '표범 체력', '병사 명분'],
    ['MOB_LEOPARD_GOLD', '표범 드롭 금', '냥'],
    ['MOB_LEOPARD_DMG', '표범 반격 피해', '명/1타'],
  ]},
  { cat: 'mob', title: '📉 몹 · 연속 습격', note: '임시값 — G-8 측정에서 확정. 무전투 방치 경고 뒤 링1·2 몹이 한 무리만 몰려온다.', items: [
    ['CONTINUOUS_RAID_IDLE_SEC', '무전투 경고 대기', '게임초'],
    ['CONTINUOUS_RAID_WARNING_SEC', '경고 뒤 출발', '게임초'],
    ['CONTINUOUS_RAID_GROUP_MIN', '습격 최소 규모', '마리'],
    ['CONTINUOUS_RAID_GROUP_MAX', '습격 최대 규모', '마리'],
    ['CONTINUOUS_RAID_COOLDOWN_SEC', '습격 재개 쿨다운', '게임초'],
    ['CONTINUOUS_RAID_GOLD_BONUS', '전원 격퇴 보너스', '냥'],
    ['CONTINUOUS_RAID_MAX_ACTIVE', '최대 동시 습격', '0=끔 · 1=한 무리'],
    ['CONTINUOUS_RAID_RING_MAX', '습격 허용 바깥 링', '2=링1·2까지만'],
  ]},
  { cat: 'world', title: '📋 밈 투어 체크리스트', note: '임시값 — G-8 측정에서 확정. 진행은 저장하지 않는 15분 데모 세션 전용이다.', items: [
    ['QUEST_TOUR_REWARD_CAPTURE', '첫 동 점령 보상', '냥'],
    ['QUEST_TOUR_REWARD_WEAPON', '무기 구입 보상', '냥'],
    ['QUEST_TOUR_REWARD_ACADEMY', '학당 연구 보상', '냥'],
    ['QUEST_TOUR_REWARD_CONTRACT', '표시 무리 소탕 보상', '냥'],
    ['QUEST_TOUR_REWARD_SAGE', '거사 강화 보상', '냥'],
    ['QUEST_TOUR_REWARD_SIEGE', '본성 함락 보상', '냥'],
    ['QUEST_TOUR_CONTRACT_COUNT', '계약 물량 규모', '마리'],
    ['QUEST_TOUR_CONTRACT_RING_MAX', '계약 허용 바깥 링', '2=링1·2까지만'],
    ['QUEST_TOUR_CONTRACT_RADIUS_M', '계약 물량 검색 반경', 'm — 시작 사냥 링1·2'],
    ['QUEST_TOUR_CONTRACT_RETRY_SEC', '계약 재탐색 간격', '게임초'],
    ['QUEST_TOUR_MARKER_SIZE_PX', '계약 마커 크기', 'px'],
    ['QUEST_TOUR_MARKER_PULSE_MS', '계약 마커 맥박', '실시간 ms'],
    ['SIEGE_ARRIVE_M', '공성 개시 거리', 'm — 성에 이만큼 다가가면 수비군이 선다'],
    ['SIEGE_FINAL_HP', '최종 성 수비군 병력', '명 — 2026-08-22 사용자 확정값'],
    ['SIEGE_CAPTURE_SEC', '함락 후 점령 지연', '게임초'],
    ['SIEGE_REQUIRE_HERO', '대장군까지 처치 요구', '0=수비군만 · 1=대장군도'],
    ['SIEGE_WARP_M', '공성 순간이동 도착 거리', 'm — 성에서 우리 본성 쪽으로'],
    ['SIEGE_ALLY_SQUADS', '아군 원군 부대 수', '부대 — 보→궁→창 순환 · 0이면 혼자'],
    ['SIEGE_ALLY_TROOPS', '원군 부대당 병력', '명'],
    ['SIEGE_RESET_ON_DEATH', '이탈 시 공성 초기화', '0=끔 · 1=수비군·원군 재소환 후 재도전'],
    ['SIEGE_CAPITAL_LOCK', '라이벌 본성 일반 점령 금지', '0=끔 · 1=공성으로만'],
  ]},
  { cat: 'mob', title: '🐺 몹 · 동물 (기존 야수)', note: '⚠ 여우·곰·표범의 체력·드롭·출현빈도는 data.js의 MOB_TYPES에 직접 박혀 있어 여기서 조절되지 않는다(개체별 편차를 표 한 줄로 두려는 설계 — mobStat 참조). 신규 4종은 위 시작 사냥 링에서 별도 조절한다. 아래 값은 늑대와 기존 야수 공통 기본값이다. ⚠ 들개는 2026-08-08에 표에서 뺐다 — 아래 들개 체력은 지금 아무 데도 안 쓰인다(되살릴 때를 위해 남겨 둔 값).', items: [
    ['MOB_BEAST_COUNT', '기존 야수 수', '마리 — 늑대·여우·곰·표범'],
    ['MOB_HP_DOG', '들개 체력 (미사용)', '병사 명분 — 들개는 현재 안 나온다'],
    ['MOB_HP_WOLF', '늑대 체력', '병사 명분'],
    ['BEAST_GOLD', '야수 드롭 금', '냥 (개체 오버라이드 없을 때)'],
    ['BEAST_GINSENG', '야수 드롭 인삼', '개'],
    ['BEAST_DMG', '야수 반격 피해', '명/1타 (0=무손실)'],
  ]},
  { cat: 'mob', title: '👺 레이드 · 돈깨비 순찰대', note: '왕 1명과 좌우 수행 2명이 한 편대다. 네 편대가 반포·압구정·잠실·대치에서 출발해 무작위 순서로 순회한다. 한 명을 치면 같은 편대 전원이 반격하며, 체력·피해는 아래 돈깨비 값과 몹 전역 배수를 함께 쓴다.', items: [
    ['MOB_HP_DOKKAEBI', '돈깨비 체력', '병사 명분 — 돈깨비왕은 우두머리 배수 추가'],
    ['MOB_MONSTER_COUNT', '순찰 편대 수', '팀 — 기본 4팀'],
    ['DOKKAEBI_RAID_ESCORTS', '왕의 수행 수', '명/팀 — 기본 좌우 2명'],
    ['DOKKAEBI_RAID_PATROL_SPEED_MUL', '순찰 이동 배수', '기준 이동속도 배수'],
    ['DOKKAEBI_RAID_FORMATION_GAP_M', '왕-수행 간격', 'm — 수도 편대'],
    ['OUTSKIRT_RAID_FORMATION_GAP_M', '외곽 편대 왕-수행 간격', 'm — 던전 규격 그림이라 더 벌려야 안 겹친다'],
    ['DOKKAEBI_RAID_COMBAT_GAP_M', '전투 중 왕-수행 간격', 'm — 수행이 반격 사거리 안에서 좌우 보좌'],
    ['DOKKAEBI_RAID_ESCORT_SCALE', '수행 표시 배율', '왕 대비 배수 — 0.7이면 70%'],
    ['DOKKAEBI_RAID_SIZE_MUL', '편대 전체 표시 배율', '기존 크기 대비 — 1.3이면 130%'],
    ['DOKKAEBI_RAID_TOP_ITEM_RATE', '최상급 아이템 드롭률', '0.1 = 돈깨비 1명 처치당 10%'],
    ['DOKKAEBI_RAID_ARRIVAL_M', '순회지 도착 판정', 'm'],
    ['DOKKAEBI_RAID_PAUSE_SEC', '순회지 체류', '게임초'],
    ['DOKKAEBI_RAID_RESPAWN_SEC', '전멸 뒤 재등장', '게임초'],
    ['MONSTER_GOLD', '몬스터 드롭 금', '냥'],
    ['MONSTER_GINSENG', '몬스터 드롭 인삼', '개'],
    ['MONSTER_DMG', '몬스터 반격 피해', '명/1타 (0=무손실)'],
  ]},
  { cat: 'mob', title: '🏔 외곽 순찰 · 최상급 도깨비', note: '던전에만 있던 최상급 넷(장수·술사·얼음·상한)이 던전 입구 4곳과 탑 4곳을 잇는 둘레 27.8km 고리를 돈다. 목적은 "저기 뭔가 있네"라 눈에 띄는 크기가 중요하다.', items: [
    ['OUTSKIRT_RAID_TEAMS', '외곽 편대 수', '개 — 고리 위에 동시에 도는 편대'],
    ['OUTSKIRT_RAID_POWER_MUL', '외곽 편대 강도', '× — 체력과 피해에 함께 곱한다. 탑 꼭대기가 2.6'],
    ['OUTSKIRT_RAID_SIZE_MUL', '외곽 편대 표시 크기', '× — 1.34면 돈깨비왕의 2배. style.css 1.7·상자 139.7px 과 곱해진다'],
  ]},
  { cat: 'mob', title: '🥷 몹 · 사람 (도적·탈주병)', items: [
    ['MOB_BANDIT_COUNT', '도적 수', '명 — 도적·탈주병, 소굴 주변에만 생성'],
    ['MOB_MERIT', '소굴 몹 전과', '1명당 — 0.25면 40명=전과10'],
    ['MOB_LAIR_SPAWN_MIN', '소굴 생성 최소 거리', 'm'],
    ['MOB_LAIR_SPAWN_MAX', '소굴 생성 최대 거리', 'm'],
    ['MOB_LAIR_LIFE_MIN', '소굴 체류 최소', '게임초 — 지나면 철수'],
    ['MOB_LAIR_LIFE_MAX', '소굴 체류 최대', '게임초'],
    ['MOB_LAIR_RESPAWN', '소굴 재등장', '게임초 — 철수·파괴 후 다른 위치'],
    ['MOB_LAIR_HP', '소굴 목책 체력', '피해 — 0보다 커야 공격 가능'],
    ['MOB_LAIR_CASTLE_GAP', '소굴-성 최소 거리', 'm — 성 근처 생성 금지'],
    ['MOB_HP_BANDIT', '도적 체력', '병사 명분'],
    ['MOB_HP_DESERTER', '탈주병 체력', '병사 명분'],
    ['BANDIT_GOLD', '도적 드롭 금', '냥'],
    ['BANDIT_GINSENG', '도적 드롭 인삼', '개'],
    ['BANDIT_DMG', '도적 반격 피해', '명/1타 (0=무손실)'],
    ['MOB_LAIR_ITEM_DROP', '소굴 일반몹 장비 드롭률', '0.55 = 처치당 55% — 임시값, G-8 측정에서 확정'],
  ]},
  { cat: 'mob', title: '⚙ 몹 · 공통 규칙 (배치·교전)', items: [
    ['MOB_SPAWN_MIN', '생성 최소 반경', 'm'],
    ['MOB_SPAWN_MAX', '생성 최대 반경', 'm'],
    ['MOB_WU_SPREAD_MUL', '압구정 몹 분산 반경', '× — 압구정 본토에서만 생성 링을 넓힘'],
    ['MOB_MIN_GAP', '몹끼리 최소 간격', 'm — 뭉침 방지'],
    ['MOB_FIXED_SPAWN_RETRY_MS', '고정 정원 재시도', '실시간 ms — 빈자리 탐색 실패 시 CPU 재시도 간격'],
    ['MOB_DESPAWN', '소멸 거리', 'm — 멀어지면 근처에 재배치'],
    ['MOB_WANDER', '배회 반경', 'm'],
    ['MOB_PAUSE', '배회 후 멈춤', '게임초 — 12.5는 기존 25 대비 재출발 빈도 2배 · G-8 측정에서 확정'],
    ['MOB_SPEED_MUL', '배회 속도', '×(기준 속도 대비)'],
    ['MOB_RESPAWN', '재등장', '게임초'],
    ['MOB_HUNT_RADIUS', '교전 개시 거리', 'm — 궁병은 2배 리치'],
    ['MOB_CHASE_SPREAD_M', '추격 산개 반경', 'm — 0이면 한 점에 몰림 · 교전 거리의 절반으로 자동 제한'],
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
  /* ⚠ 좀도둑은 2026-08-08 사용자 지시로 MOB_TYPES 에서 뺐다 — 아래 노브는 **지금 아무것도
   *   안 바꾼다**(되살릴 때를 위해 남겨 둔 값). 키 자체를 지우지 않는 이유: mob.js(0-diff)가
   *   MOB_THIEF_ESCAPE·SPEED_MUL·RESPAWN 을 직접 읽는다 — 지우면 undefined 가 섞인다. */
  { cat: 'mob', title: '🦹 몹 · 좀도둑 (도망형 · 현재 미사용)', items: [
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
    ['CITY_HP', '성 수비군 병력(체력)', '명 — 클수록 함락 어려움'],
    ['CITY_ATTACK_CD_HOURS', '함락 후 재공격 불가', '실시간 시간'],
  ]},
  { cat: 'world', title: '🎁 특수 아이템 (설계 예정)', items: [
    ['SPECIAL_SPAWN_HOURS', '소환 주기', '실시간 시간'],
    ['SPECIAL_LIFE_HOURS', '소환 후 소멸', '실시간 시간'],
    ['SPECIAL_DUD_PCT', '꽝 확률', '% (0~100)'],
  ]},
];
if (typeof window !== 'undefined') { window.TUNE_DEFAULTS = TUNE_DEFAULTS; window.TUNE_GROUPS = TUNE_GROUPS; }
