/* ===================================================================
 * 서울 점령전 — squad.js (3/10): 캐릭터 SVG/PNG + Squad 클래스(이동·회복·거점 버프·퇴각·사망)
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* ==================== 캐릭터 SVG (귀여운 3D 느낌 치비) ==================== */
function charSVG(type, faction, hidden, mounted) {
  const armor = faction === 'player' ? '#4a7fd6' : '#d64a4a';
  const armorDark = faction === 'player' ? '#2f5fb3' : '#a93030';
  if (hidden) {
    // 미확인 적: 대면 전까지 병종 숨김
    return `<svg class="char" width="44" height="50" viewBox="0 0 44 50">
      <defs><radialGradient id="hg" cx="35%" cy="30%"><stop offset="0%" stop-color="#9aa2b0"/><stop offset="100%" stop-color="#5c6470"/></radialGradient></defs>
      <path d="M8 30 Q8 8 22 8 Q36 8 36 30 L36 42 Q22 47 8 42 Z" fill="url(#hg)" stroke="#3c424d" stroke-width="1.5"/>
      <ellipse cx="22" cy="26" rx="9" ry="8" fill="#2c313a"/>
      <text x="22" y="31" text-anchor="middle" font-size="13" font-weight="900" fill="#ffd75e">?</text>
    </svg>`;
  }
  // 보병·궁병·창병·영웅은 PNG 스프라이트 사용 — 기병은 c-cav 로 걷기·공격 시트만 갈아낀다.
  // ⚠ 영웅 그림은 판별 데이터라 이 목록에만 이름이 있고, 실제 그림은 style.css 의 --hero-sheet 가 진영별로 고른다.
  //   영웅이 없는 판(부모 서울판)은 hero 타입 부대를 아예 안 만들므로 이 줄이 타지 않는다.
  if (['inf', 'arc', 'spear', 'hero'].includes(type))
    return `<div class="char-png c-${type}${mounted && type !== 'hero' ? ' c-cav' : ''}"></div>`;
  const uid = faction + '-' + type;
  const defs = `<defs>
    <radialGradient id="sk-${uid}" cx="35%" cy="30%"><stop offset="0%" stop-color="#ffe9cf"/><stop offset="100%" stop-color="#f5c99a"/></radialGradient>
    <linearGradient id="am-${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${armor}"/><stop offset="100%" stop-color="${armorDark}"/></linearGradient>
  </defs>`;
  const shadow = ''; // 그림자는 지면 정렬 ground-disc 마커가 담당 (3D 접지감)
  const body = `<rect x="14" y="27" width="16" height="15" rx="6" fill="url(#am-${uid})" stroke="${armorDark}" stroke-width="1"/>`;
  const legs = `<rect x="16.5" y="40" width="4.5" height="6" rx="2" fill="#6b4a2f"/><rect x="23" y="40" width="4.5" height="6" rx="2" fill="#6b4a2f"/>`;
  const head = `<circle cx="22" cy="16" r="11" fill="url(#sk-${uid})" stroke="#d9a86f" stroke-width=".8"/>`;
  const helmet = `<path d="M11 15 Q11 4 22 4 Q33 4 33 15 L33 13 Q33 10 30 10 L14 10 Q11 10 11 13 Z" fill="url(#am-${uid})" stroke="${armorDark}" stroke-width="1"/>
    <circle cx="22" cy="4.5" r="2" fill="#ffd75e"/>`;
  const face = `<circle cx="18" cy="17" r="1.5" fill="#2c2c2c"/><circle cx="26" cy="17" r="1.5" fill="#2c2c2c"/>
    <circle cx="15.5" cy="20" r="1.8" fill="rgba(255,120,120,.45)"/><circle cx="28.5" cy="20" r="1.8" fill="rgba(255,120,120,.45)"/>
    <path d="M20 21.5 Q22 23 24 21.5" stroke="#2c2c2c" stroke-width="1" fill="none" stroke-linecap="round"/>`;
  let weapon = '';
  if (type === 'inf') { // 보병: 검 + 방패
    weapon = `<g transform="rotate(20 36 30)"><rect x="35" y="14" width="2.6" height="16" rx="1.3" fill="#dfe4ea" stroke="#9aa2b0" stroke-width=".6"/>
      <rect x="32.5" y="29" width="7.6" height="2.4" rx="1.2" fill="#c8942e"/><rect x="35.5" y="31" width="1.8" height="5" rx="0.9" fill="#8a5a28"/></g>
      <circle cx="8" cy="33" r="5.5" fill="${armorDark}" stroke="#ffd75e" stroke-width="1.4"/><circle cx="8" cy="33" r="1.6" fill="#ffd75e"/>`;
  } else if (type === 'arc') { // 궁병: 활
    weapon = `<path d="M36 16 Q44 30 36 44" stroke="#8a5a28" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <line x1="36" y1="16" x2="36" y2="44" stroke="#e8e8e8" stroke-width="1"/>
      <line x1="30" y1="30" x2="41" y2="30" stroke="#c8942e" stroke-width="1.6"/><path d="M41 30 L37.5 27.8 L37.5 32.2 Z" fill="#dfe4ea"/>`;
  } else { // 창병: 장창
    weapon = `<line x1="37" y1="46" x2="37" y2="8" stroke="#8a5a28" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M37 1 L33.5 9 L40.5 9 Z" fill="#dfe4ea" stroke="#9aa2b0" stroke-width=".6"/>
      <rect x="35" y="9" width="4" height="2" fill="#c8942e"/>`;
  }
  // 기병: 말 위에 탄 모습 — 발밑에 말 실루엣을 깔고 다리를 가림
  const horse = mounted ? `<g opacity="0.95">
    <ellipse cx="22" cy="45" rx="15" ry="4" fill="rgba(0,0,0,.12)"/>
    <path d="M7 44 Q6 34 12 33 L31 33 Q37 33 38 40 L38 45 L34 45 L33 40 L30 45 L26 45 L26 40 L18 40 L18 45 L14 45 L13 40 L11 45 Z" fill="#6b4a2f" stroke="#4a3320" stroke-width="1"/>
    <path d="M5 36 Q3 33 5 30 Q8 32 9 35 Z" fill="#4a3320"/></g>` : '';
  const legsOut = mounted ? '' : legs; // 기병은 다리 대신 말
  return `<svg class="char" width="46" height="50" viewBox="0 0 44 50">${defs}${shadow}${horse}${weapon}${legsOut}${body}${head}${helmet}${face}</svg>`;
}

/* ==================== 부대(Squad) ==================== */
// 2026-08-20: 배속 전투에서 전멸 마커가 겹쳐 보이지 않도록 실시간 기준으로 짧게 치운다.
const SQUAD_GONE_FADE_REAL_MS = 200;
const SQUAD_GONE_REMOVE_REAL_MS = 250;
let combatFloatWindowAt = 0, combatFloatCount = 0;
function resetCombatFeedbackState() {
  combatFloatWindowAt = 0; combatFloatCount = 0;
}
function allowCombatFloat() {
  const now = performance.now();
  if (now - combatFloatWindowAt >= 1000) { combatFloatWindowAt = now; combatFloatCount = 0; }
  const limit = Math.max(0, Math.floor(typeof TUNE === 'object' ? (TUNE.HIT_FLOAT_LIMIT_PER_SEC ?? 4) : 4));
  if (combatFloatCount >= limit) return false;
  combatFloatCount++;
  return true;
}
// 2026-08-15: 사람·동물 타격 숫자를 공격력 기준으로 통일하고 ±10% 폭을 준다.
function rollCombatShownDamage(attackPower, criticalMultiplier = 1, roll = Math.random) {
  const base = Math.max(0, Number(attackPower) || 0);
  const random01 = Math.min(1, Math.max(0, Number(roll()) || 0));
  const critMul = Math.max(1, Number(criticalMultiplier) || 1);
  return Math.max(0, Math.round(base * critMul * (0.9 + random01 * 0.2)));
}
function showCombatDamage(pos, attackPower, crit = false, criticalMultiplier = 1, scale = 1) {
  const shown = rollCombatShownDamage(attackPower, crit ? criticalMultiplier : 1);
  floatText(pos, `-${shown}`, false, true, scale, crit);
  return shown;
}
function routeEntersHanRiver(coords) {
  if (typeof pointInHanRiver !== 'function' || !Array.isArray(coords)) return false;
  const sampleM = Math.max(1, Number(typeof TUNE === 'object' ? (TUNE.ROUTE_HAN_SAMPLE_M ?? 20) : 20));
  for (let i = 1; i < coords.length; i++) {
    const from = coords[i - 1], to = coords[i];
    const steps = Math.max(1, Math.ceil(haversine(from, to) / sampleM));
    for (let n = 0; n <= steps; n++) {
      const t = n / steps;
      if (pointInHanRiver([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t])) return true;
    }
  }
  return false;
}

class Squad {
  constructor(faction, type, pos, name, troops, kingdom) {
    this.faction = faction;          // 'player' | 'enemy'
    this.kingdom = kingdom || null;  // 소속 국가 (wei/shu/wu)
    this.type = type;                // inf | arc | spear
    this.pos = pos.slice();
    this.name = name;
    this.maxTroops = troops;
    this.troops = troops;
    this.revealed = true; // 은폐 규칙 폐지(2026-07-30) — '?' 마커 전면 제거, 모든 부대 병종 공개 (사용자 결정·舊헌법 5조 개정)
    this.state = 'idle';             // idle | moving | battle | retreat | dead
    this.path = null; this.vel = null; this.progress = 0; this.speedMul = 1;
    this.duelCd = 0; this.aiCd = Math.random() * 4;
    this.skill1ReadyAt = 0;          // 전 병종 스킬1 재사용 가능 gameTime
    this.skill2ReadyAt = 0;          // 전 병종 스킬2 재사용 가능 gameTime
    this.skill3ReadyAt = 0;          // 전 병종 스킬3 재사용 가능 gameTime
    this.skill4ReadyAt = 0;          // 전 병종 스킬4 재사용 가능 gameTime
    this.enemySkillReadyAt = 0;      // 적군 스킬1·2 공용 재사용 가능 gameTime
    /* 스태미너는 실시간 초 단위다. bonus·mul은 이후 아이템/연구가 붙을 자리이며,
     * 지금은 주인공만 기본 3초로 시작한다. */
    this.staminaMaxBonus = 0;
    this.staminaMaxMul = 1;
    this.stamina = this.faction === 'player' ? this.staminaMax : 0;
    this.combatMotionTimer = null;   // 이전 모션 타이머가 새 모션 클래스를 지우지 않게 한 곳에서 관리
    this.injured = 0;                // 부상병 (10초당 1명 복귀, 구청에서 일괄 회복)
    this.permaLost = 0;              // 영구 손실 (피해의 20%)
    this.healTimer = 0;
    this.elite = false;              // 특임대(전직) 여부
    this.mounted = false;            // 기병 전직 여부 (기마훈련소)
    this.troopChatterAt = 0;         // 다음 병사 발화 판정의 기준 시각(게임초)
    this.troopBubbleUntil = 0;       // 현재 말풍선 만료 시각(실시간 ms)
    this.attackTarget = null;        // 좌클릭 타겟팅 대상
    this.retreatGrace = 0;           // 임의 후퇴 직후 재교전 유예(게임초)
    this.retreatGoneAt = 0;          // 적 퇴각 소멸 시각(gameTime)
    this.depotDwell = 0;             // 병참기지 주둔 누적(게임초)
    this.depotGu = null;             // 현재 주둔 중인 병참기지 구
    this.buffUntil = 0;              // 병력 배수 버프 만료 시각(gameTime)
    // (buffMul 폐기 2026-08-05 — 배수는 연구 단계에서 나온다. 같은 값을 두 곳에 두면 어긋난다)
    this.horseCharge = false;        // 말 아이템: 점령지 내 즉시 이동 1회
    this.gold = START_GOLD;          // 소지금(냥)
    this.weaponTier = 0;             // 무기 등급 0~8 (0=맨손). 이름은 병종에 따라 자동
    this.weaponTierEquipped = true;  // 기본 등급 무기도 무기 칸에서 벗어 가방으로 내릴 수 있다
    this.weaponItem = null;          // ITEM_DEFS의 검·활·창 — 장신구와 분리된 무기 칸
    this.shieldItem = null;          // ITEM_DEFS의 방패 — 무기·장신구와 분리된 방패 칸
    this.helmItem = null;            // ITEM_DEFS의 투구 — 전 병종 공용 투구 칸
    this.armorItem = null;           // ITEM_DEFS의 갑옷 — 전 병종 공용 갑옷 칸
    this.trinketItem1 = null;        // ITEM_DEFS의 도장·지도 등 공용 장신구 첫째 칸
    this.trinketItem2 = null;        // ITEM_DEFS의 도장·지도 등 공용 장신구 둘째 칸
    this.trainUntil = 0;             // 훈련도감 방어 버프 만료(gameTime)
    this.trainDwell = 0;             // 훈련도감 주둔 누적(게임초)
    this.clinicUntil = 0;            // 치료소 공/방 버프 만료(gameTime)
    this.medUntil = 0;               // 봇짐(의약품) 공/방 버프 만료 — 치료소와 **따로** 센다
    this.clinicDwell = 0;            // 치료소 주둔 누적(게임초)
    this.garrison = null;            // 수비대 소속 구 (null=일반 부대)
    /* 영웅 부대인가 — 수비대도 야전부대도 아닌 제3의 갈래다(진영당 1). 자기 영지 안만 돈다.
     * ⚠ 이 판(강남)에만 있다. 부모 서울판에선 늘 undefined 라 `!e.hero` 검사가 전부 참이 되어
     *   기존 동작 그대로다 — 그래서 0-diff 를 깨지 않고 이 파일에 둘 수 있다. */
    this.hero = false;
    this.baseMax = troops;           // 버프 전 최대 병력 (버프 해제 시 복귀 기준)
    this.ginseng = faction === 'player' ? TUNE.START_GINSENG : 0; // 인삼 (이동속도 — 舊 홍삼 흡수)
    this.jerky = faction === 'player' ? TUNE.START_JERKY : 0;     // 육포 (공격속도)
    this.villageUntil = 0;           // 아군 지방성 버프 만료(gameTime) — 공/방 +VILLAGE_BUFF_BONUS
    this.villageDebuffUntil = 0;     // 적국 지방성 디버프 만료(gameTime) — 공/방 -VILLAGE_DEBUFF
    this.recalcMax();                // 병종 체력 배수 반영 (창병 ×1.2 · 궁병 ×0.9)
    this.troops = this.maxTroops;    // 시작은 만원 — 배수를 얹은 **뒤라야** 맞는다
    this.buildMarker();
    // 같은 진영이 한 덩어리 색면처럼 보이지 않도록 100%·95%·90% 중 하나를 생성 때 한 번만 고른다.
    // CSS 변수 하나라 틱마다 계산하지 않으며 이미지 복제도 없다.
    this.toneStep = Math.floor(Math.random() * 3) * 5;
    this.el.style.setProperty('--unit-tone', (1 - this.toneStep / 100).toFixed(2));
  }
  get typeName() {
    if (this.mounted) return TYPES[this.type].mountName;      // 기병/마창병/마궁수
    return this.elite ? TYPES[this.type].eliteName : TYPES[this.type].name;
  }
  // 무기 — 등급만 들고 있고 이름·배수는 WEAPON_TIERS 표에서 병종에 맞춰 꺼낸다
  get weapon() { return this.weaponTierEquipped === false ? { atk: 1 } : weaponOf(this.weaponTier); }
  get weaponName() {
    if (this.weaponItem) return this.weaponItem.name;
    return this.weaponTierEquipped === false ? '맨손' : weaponNameOf(this.weaponTier, this.type);
  }
  // 전투 배수 — 특임대 공/방 ×1.25, 기병 공격 +30%, 무기 등급(1~8), 훈련도감 방 +30%
  /* 건물 버프가 켜져 있나 — **판정은 여기 한 곳뿐이다.**
   * 예전엔 같은 모양의 판정이 네 군데(clinicOn·trained·depotOn·recalcMax)에 흩어져 있었다.
   * 모드를 바꿀 수 있게 되면 흩어진 판정은 반드시 한 곳을 빠뜨린다.
   *   0 지속형 — 10초 주둔 → 만료시각까지 어디서든 (예전 방식)
   *   1 범위형 — 건물 반경 안에 있는 동안만. 단 **타이머도 함께 본다** — 지속형에서 켜 둔 채
   *              모드를 바꿨거나, 앞으로 건물 밖에서 받은 시한부 버프가 조용히 죽지 않게.
   *              (봇짐은 이제 medUntil 로 따로 센다 — 아래 medOn)
   *   2 영구형 — 항상. 이 모드에선 연구를 안 해도 기본 버프가 늘 켜져 있다.
   * ⚠ AI 는 어느 모드에서도 건물 버프를 못 받는다(기존 규칙 — tick* 이 플레이어 전용이었다). */
  buffOn(kind) {
    if (this.faction !== 'player') return false;
    const mode = buildingMode();
    if (mode === 2) return true;
    const until = { depot: 'buffUntil', train: 'trainUntil', clinic: 'clinicUntil' }[kind];
    const timed = !!(this[until] && gameTime < this[until]);
    return mode === 1 ? (timed || this.inBuildingRange(kind)) : timed;
  }
  /** 범위형 판정 — 아군 땅에 있는 그 건물의 반경 안인가 */
  inBuildingRange(kind) {
    const gu = this.guName || guAt(this.pos);
    if (!gu || gu === '용산구' || !onOwnLand(this.pos, gu)) return false;
    // ⚠ 표에 실좌표가 있는 구역만 — 없으면 폴백 좌표(중심 오프셋)로 '유령 건물'이 발동한다
    const table = { depot: DEPOT_POS, train: TRAIN_POS, clinic: CLINIC_POS }[kind];
    if (!table || !table[gu]) return false;
    const at = { depot: depotPos, train: trainPos, clinic: clinicPos }[kind](gu);
    return haversine(this.pos, at) < buildingRadius(kind);
  }
  get clinicOn() { return this.buffOn('clinic'); }
  /* 봇짐 버프 — 건물이 아니라 아이템이라 buffOn(모드 판정)을 타지 않는다.
   * ⚠ 예전엔 clinicUntil 을 재활용했는데, 그러면 치료소 '의서보급' 연구 단계가 봇짐의
   *   효과까지 정해 버린다(건물 하향이 아이템 하향으로 새는 길). 채널을 갈랐다. */
  get medOn() { return !!(this.medUntil && gameTime < this.medUntil); }
  get villageOn() { return this.villageUntil && gameTime < this.villageUntil; }              // 아군 성 버프
  get villageDebuffOn() { return this.villageDebuffUntil && gameTime < this.villageDebuffUntil; } // 적국 성 디버프
  get villageMul() { // 성 보정: 아군 +BONUS / 적국 -DEBUFF (둘 다 걸리면 곱해짐)
    return (this.villageOn ? 1 + TUNE.VILLAGE_BUFF_BONUS : 1) * (this.villageDebuffOn ? 1 - TUNE.VILLAGE_DEBUFF : 1);
  }
  /* ---------- 아이템 배수 보정 (이속·공속·공격·방어 네 축 공통) ----------
   * 장착한 아이템의 수치가 여기로 들어온다. 0.05 = +5%.
   * ⚠ 상한을 **이 한 곳**에서만 건다 — 축마다 걸면 아이템이 늘 때 하나를 빠뜨리고,
   *   그 축만 조용히 뚫린다(치명타·회피와 같은 규약).
   * ⚠ 아래쪽은 -0.9 에서 멈춘다. 아이템이 벌점을 줄 수는 있어야 하지만(무거운 갑옷 =
   *   이속 -10%), -1 이하가 되면 배수가 0/음수가 돼 부대가 아예 안 움직이거나
   *   피해가 뒤집힌다. 수치를 잘못 적었을 때 판이 깨지는 대신 세지기만 하게 막는다. */
  itemMul(bonus) {
    return 1 + Math.max(-0.9, Math.min(TUNE.ITEM_MUL_MAX, bonus || 0));
  }
  /* ---------- 복용 중인 소모품(물약) ----------
   * 장착과 **같은 7축**을 잠깐 켠다. 축마다 여기 한 줄씩 걸어 두면, 앞으로 물약을
   * 몇 개를 등록하든 이 파일은 다시 안 고친다 — 그게 이 자리의 존재 이유다.
   * (인삼·육포는 아직 옛 전역을 쓴다. 두 길은 서로 곱해지므로 같이 켜도 맞다.)
   * ⚠ 물약은 **플레이어의 것**이다 — 적·몹에는 안 걸린다.
   * ⚠ POTION_ON 은 판별 파일(data.js)에 산다. 없는 판(부모)에서도 돌게 typeof 로 본다.
   * ⚠ 상한이 장착과 다른 이유: 인삼이 ×4.55(=+355%)라 장착 상한(+100%)에 걸리면
   *   옮기는 순간 조용히 반토막 난다. 잠깐 켜졌다 꺼지는 값이라 더 후해도 된다. */
  potionOn(axis) {
    if (this.faction !== 'player') return null;
    if (typeof POTION_ON === 'undefined' || !POTION_ON) return null;
    const b = POTION_ON[axis];
    return (b && b.until > Date.now()) ? b : null;
  }
  potionMul(axis) {
    const b = this.potionOn(axis);
    return b ? 1 + Math.max(-0.9, Math.min(TUNE.POTION_MUL_MAX, b.v || 0)) : 1;
  }
  potionAdd(axis) {
    const b = this.potionOn(axis);
    return b ? (b.v || 0) : 0;
  }
  get atkMul() {
    return (this.elite ? ELITE_MUL : 1) * (this.mounted ? 1 + MOUNT_ATK_BONUS : 1)
      * this.weapon.atk * (this.clinicOn ? 1 + bVal('clinic', 'book') : 1)
      * (this.medOn ? 1 + MED_BONUS : 1)                          // 봇짐 (아이템 · 건물과 별개)
      * (this.buffOn('train') ? 1 + bVal('train', 'combat') : 1)   // 훈련도감 전투훈련 (신설)
      * (this.sageAtk || 1)                                        // 도사 축복 (npcs.js — 없는 판은 undefined→1)
      * (this.heroAtk || 1)                                        // 대장군 (territory.js spawnHero — 없는 판은 undefined→1)
      * (this.arcStillMul || 1)                                    // 2026-08-22 — 강남 전용 궁병 틱 값이며 부모판은 undefined→1
      * (typeMod(this.type).atk || 1)                               // 병종 공격 배수 (없는 판은 undefined→1)
      * this.itemMul(this.atkBonus)                                // 장착 아이템
      * this.potionMul('atk')                                      // 복용 중인 물약
      * (this.faction === 'player' && typeof playerSkill4Multiplier === 'function' ? playerSkill4Multiplier() : 1)
      * (this.goldPillMul || 1)                                    // 2026-08-26 — 황금환약 영구 배수, 없는 판은 undefined→1
      * this.villageMul;
  }
  // 기병 이동 배수 (경로 지시 시점에 고정) × 학당 병법 영구 보너스(tacticsBonus — 학당 없는 판은 0)
  /* ⚠ sage* 는 **TUNE 키를 안 쓴다** — 값은 이 파일 밖(강남 js/npcs.js)에서 계산해 넣고,
   *   여기는 곱하기만 한다. 학당의 tacticsBonus 와 같은 방식이고 같은 이유다: 공유 파일이
   *   새 TUNE 키를 읽기 시작하면 그 키가 없는 부모판이 undefined 곱셈으로 조용히 NaN 이 된다. */
  get moveMul() { return (this.mounted ? MOUNT_SPEED_MUL : 1) * (1 + (this.tacticsBonus || 0)) * (this.sageMove || 1) * this.itemMul(this.moveBonus) * this.potionMul('move') * (this.goldPillMul || 1); }
  /* 주인공 기본 이동과 인삼 — 행군 도중 복용·만료돼도 tick에서 즉시 바뀐다.
   * 인삼 ×4.55는 기본 ×2.925 위에 곱하지 않고 대체한다. NPC 부대는 두 배수 모두 받지 않는다. */
  get moveBoost() {
    if (this.faction !== 'player') return 1;
    if (ginsengUntil > Date.now())
      return typeof TUNE === 'object' ? (TUNE.GINSENG_MOVE_MUL ?? 4.55) : 4.55;
    return typeof TUNE === 'object' ? (TUNE.PLAYER_BASE_MOVE_MUL ?? 2.925) : 2.925;
  }
  get staminaMax() {
    const base = typeof TUNE === 'object' ? (TUNE.STAMINA_MAX_SEC ?? 3) : 3;
    return Math.max(0, (base + (Number(this.staminaMaxBonus) || 0))
      * Math.max(0, Number(this.staminaMaxMul) || 1));
  }
  /* Shift를 계속 누른 채 0이 되면 손을 뗄 때까지 회복하지 않는다.
   * 그렇지 않으면 0↔아주 작은 값 사이에서 질주가 매 프레임 깜빡인다. */
  tickStamina(realDt, wantsSprint) {
    if (this.faction !== 'player' || !(realDt > 0)) return false;
    const max = this.staminaMax;
    if (!Number.isFinite(this.stamina)) this.stamina = max;
    this.stamina = Math.max(0, Math.min(max, this.stamina));
    if (wantsSprint) {
      if (this.stamina <= 0) return false;
      const drain = typeof TUNE === 'object' ? (TUNE.STAMINA_DRAIN_PER_SEC ?? 1) : 1;
      this.stamina = Math.max(0, this.stamina - Math.max(0, drain) * realDt);
      return true;
    }
    const regen = typeof TUNE === 'object' ? (TUNE.STAMINA_REGEN_PER_SEC ?? 1) : 1;
    this.stamina = Math.min(max, this.stamina + Math.max(0, regen) * realDt);
    return false;
  }
  /* 병참 병기수선이 주는 이동속도 — 영구형에서는 이 트랙 자체가 이속을 담당하고,
   * 지속·범위형에서는 Lv.3 을 찍었을 때만 덤(DEPOT_SPD_TOP)이 붙는다.
   * ⚠ 모드가 바뀌면 이 트랙이 올리는 대상이 바뀐다 — 안 그러면 지속형이 아닐 때 60냥이 헛된다. */
  get depotSpeedBonus() {
    if (!this.buffOn('depot')) return 0;
    if (buildingMode() === 2) return bVal('depot', 'upkeep');
    return bLv('depot', 'upkeep') >= 3 ? TUNE.DEPOT_SPD_TOP : 0;
  }
  /* 공격속도(육포) — 때리는 빈도만 올린다. 피해량(atkMul)과 무관.
   * × 학당 진법 영구 보너스(formationBonus — 학당 없는 판은 0) */
  get atkSpeedMul() { return (this.faction === 'player' && jerkyUntil > Date.now() ? TUNE.JERKY_ATK_SPEED : 1) * (1 + (this.formationBonus || 0)) * this.itemMul(this.atkSpeedBonus) * this.potionMul('atkspd') * (this.goldPillMul || 1); }
  /* ---------- 치명타 ----------
   * 아이템 보정은 두 칸(critChanceBonus·critMulBonus)에만 들어온다. 기본값 0이면
   * 아무 일도 안 일어나므로, 아이템이 아직 없어도 이 코드는 그대로 돌아간다.
   *   critChanceBonus  덧셈 — 0.05 면 10% → 15% (확률에 %p 로 더한다)
   *   critMulBonus     덧셈 — 0.1 이면 1.5배 → 1.6배
   * ⚠ **2026-08-08: 확률 보정을 곱연산에서 덧셈으로 바꿨다**(사용자 결정 '1 = 1%').
   *   곱연산이면 기본 10% 에 +5% 를 줘도 10.5% 라, 사람이 화면에 적은 '5'와 게임에서
   *   일어나는 일이 어긋난다. 일곱 축을 전부 '적은 % 만큼 그 축에 더해진다'로 통일했다.
   *   ⚠ 아무도 critChanceBonus 를 채우지 않던 시절에 바꾼 것이라 기존 밸런스는 그대로다
   *     (부모판도 동일 — 이 값은 여전히 0 이다).
   * ⚠ 상한(TUNE.CRIT_*_MAX)은 **여기 한 곳**에서만 건다. 아이템 쪽에서 걸면
   *   아이템이 늘 때마다 상한 검사가 흩어지고, 하나를 빠뜨리면 조용히 뚫린다. */
  get critChance() {
    const base = Math.min(TUNE.CRIT_CHANCE_MAX,
      TUNE.CRIT_CHANCE * typeMod(this.type).critC + (this.critChanceBonus || 0) + this.potionAdd('critc'));
    /* ⚠ 훈련도감 진법훈련은 **상한 밖**에서 더한다 — 상한을 넘는 유일한 길이다(사용자 결정).
     *   상한 안에 넣으면 아이템으로 이미 20% 인 사람에게 진법훈련 180냥이 아무 일도 안 하고,
     *   조용히 버려진다. 버프라 15분이면 꺼지므로 영구 인플레도 아니다. */
    const total = base + (this.buffOn('train') ? bVal('train', 'tactics') : 0);
    const skillMul = this.faction === 'player' && typeof playerSkill4Multiplier === 'function'
      ? playerSkill4Multiplier() : 1;
    return Math.min(1, total * skillMul);
  }
  get critMul() {
    const base = Math.min(TUNE.CRIT_MUL_MAX,
      TUNE.CRIT_MUL * typeMod(this.type).critM + (this.critMulBonus || 0) + this.potionAdd('critm'));
    const skillMul = this.faction === 'player' && typeof playerSkill4Multiplier === 'function'
      ? playerSkill4Multiplier() : 1;
    return Math.min(TUNE.CRIT_MUL_MAX, base * skillMul);
  }
  /** 이 부대가 n 만큼 때릴 때 — 치명타를 굴려 {dmg, crit} 을 돌려준다.
      때리는 쪽이 굴린다(맞는 쪽 loseTroop 이 아니다) — 아이템은 공격자의 것이다. */
  critRoll(n) {
    if (Math.random() >= this.critChance) return { dmg: n, crit: false };
    return { dmg: Math.max(1, Math.round(n * this.critMul)), crit: true };
  }
  /* ---------- 회피 ----------
   * 치명타의 거울이다: 치명타는 **때리는 쪽**이 굴려 피해를 키우고, 회피는 **맞는 쪽**이
   * 굴려 그 공격을 통째로 없앤다(깎는 게 아니라 0 이다 — '무력화').
   * 아이템 보정은 dodgeBonus 한 칸에만 들어온다. 기본값 0이면 아무 일도 안 일어나므로
   * 아이템이 아직 없어도 이 코드는 그대로 돌아간다(critChanceBonus 와 같은 방식).
   *   dodgeBonus  덧셈 — 0.12 면 기본 3% + 12% = 15%
   * ⚠ 상한(TUNE.DODGE_MAX)은 **여기 한 곳**에서만 건다. 아이템 쪽에서 걸면 아이템이 늘
   *   때마다 상한 검사가 흩어지고, 하나를 빠뜨리면 조용히 뚫린다. */
  get dodgeChance() {
    return Math.min(TUNE.DODGE_MAX, TUNE.DODGE_BASE + (this.dodgeBonus || 0) + this.potionAdd('dodge'));
  }
  /* ---------- 아이템 장착 ----------
   * 아이템 하나를 끼우고, 그 수치를 위 보정 칸 일곱 개로 **옮겨 적는다.**
   *
   * ⚠ 왜 게터가 아이템을 직접 안 읽나 — 게터는 전투 중 초당 수백 번 돌고, 아이템은
   *   주울 때만 바뀐다. 바뀔 때 한 번 옮겨 두면 게터는 숫자 한 칸만 보면 된다.
   *   무엇보다 **보정 칸이 아이템 전용이 아니다** — 도사 축복·학당처럼 다른 출처가
   *   같은 칸을 쓸 수 있어야 하는데, 게터가 아이템을 직접 읽으면 그 길이 막힌다.
   * ⚠ 표(ITEM_DEFS)의 열쇠 이름과 보정 칸 이름이 다른 것은 일부러다 — 표는 사람이
   *   툴에서 적는 이름(atk·def…)이고, 칸은 엔진 이름(atkBonus…)이다. 옮겨 적는 자리가
   *   여기 하나뿐이라, 표 이름이 바뀌어도 고칠 곳은 이 함수뿐이다.
   * ⚠ **null 을 주면 전부 0 으로 돌아간다.** 뺐는데 수치가 남는 것이 가장 찾기 어려운
   *   버그다(아이템을 버렸는데 세다). 그래서 '해제'를 별도 함수로 두지 않는다. */
  equipItem(def, preferredSlot = '') {
    if (!def) {
      this.weaponItem = null;
      this.shieldItem = null;
      this.helmItem = null;
      this.armorItem = null;
      this.trinketItem1 = null;
      this.trinketItem2 = null;
    } else {
      const slot = typeof itemEquipSlot === 'function' ? itemEquipSlot(def) : 'trinket';
      if (slot === 'weapon') { this.weaponItem = def; this.weaponTierEquipped = false; }
      else if (slot === 'shield') this.shieldItem = def;
      else if (slot === 'helm') this.helmItem = def;
      else if (slot === 'armor') this.armorItem = def;
      else {
        const target = preferredSlot === 'trinket2' ? 'trinketItem2'
          : preferredSlot === 'trinket1' ? 'trinketItem1'
            : !this.trinketItem1 ? 'trinketItem1' : !this.trinketItem2 ? 'trinketItem2' : 'trinketItem1';
        this[target] = def;
      }
    }
    Squad.prototype.refreshItemBonuses.call(this);
  }
  unequipItem(slot) {
    const key = slot === 'weapon' ? 'weaponItem' : slot === 'shield' ? 'shieldItem'
      : slot === 'helm' ? 'helmItem' : slot === 'armor' ? 'armorItem'
        : slot === 'trinket2' ? 'trinketItem2' : 'trinketItem1';
    const had = this[key];
    this[key] = null;
    Squad.prototype.refreshItemBonuses.call(this);
    return had;
  }
  refreshItemBonuses() {
    const defs = [this.weaponItem, this.shieldItem, this.helmItem, this.armorItem,
      this.trinketItem1, this.trinketItem2].filter(Boolean);
    const sum = key => defs.reduce((n, d) => n + (((d.stats || {})[key]) || 0), 0);
    this.moveBonus = sum('move');
    this.atkSpeedBonus = sum('atkspd');
    this.atkBonus = sum('atk');
    this.defBonus = sum('def');
    this.critChanceBonus = sum('critc');
    this.critMulBonus = sum('critm');
    this.dodgeBonus = sum('dodge');
  }
  get defMul() {
    return (this.elite ? ELITE_MUL : 1)
      * (this.buffOn('train') ? 1 + bVal('train', 'stamina') : 1)   // 훈련도감 체력강화
      * (this.clinicOn ? 1 + bVal('clinic', 'book') : 1)            // 치료소 의서보급
      * (this.buffOn('depot') ? 1 + bVal('depot', 'armor') : 1)     // 병참 갑옷수선
      * (this.medOn ? 1 + MED_BONUS : 1)                            // 봇짐 (아이템 · 건물과 별개)
      * (this.sageDef || 1)                                         // 도사 축복 (npcs.js — 없는 판은 undefined→1)
      * (this.heroDef || 1)                                         // 대장군 (territory.js spawnHero — 없는 판은 undefined→1)
      * this.itemMul(this.defBonus)                                 // 장착 아이템
      * this.potionMul('def')                                       // 복용 중인 물약
      * (this.faction === 'player' && typeof playerSkill4Multiplier === 'function' ? playerSkill4Multiplier() : 1)
      * (this.goldPillMul || 1)                                     // 2026-08-26 — 황금환약 영구 배수, 없는 판은 undefined→1
      * this.villageMul;
  }
  /* 화면 전투 숫자용 공격력 총합 — 실제 병력 차감 공식과 분리한다.
   * 병력과 atkMul만 읽으므로 무기·정예·기병·버프·아이템은 atkMul 정본을 그대로 따른다. */
  get attackTotal() { return Math.max(0, Math.round(this.troops * this.atkMul)); }
  /* 최대 병력 재계산 — **병력 상한을 바꾸는 길은 여기 하나뿐이다.**
   * ⚠ baseMax 는 언제나 '병종 배수를 얹기 전' 계급표의 숫자다(100·150·200).
   *   배수를 얹은 값을 baseMax 에 넣으면 저장→복원·부활 때마다 다시 곱해져 병력이
   *   끝없이 불어난다. 실제로 loop.js 가 baseMax = maxTroops 로 덮어쓰고 있었다.
   * ⚠ 병참 버프는 인자로 받지 않고 자기 상태(buffUntil)를 직접 읽는다 —
   *   인자로 받으면 병종 변경처럼 '버프와 무관한 호출' 에서 버프가 조용히 날아간다.
   * ⚠ 생성자에서도 불린다. 그때 buffUntil 은 0 이라 gameTime 을 아예 안 읽는다(단축평가). */
  recalcMax() {
    // 병참 버프 배수는 연구 단계(bVal)에서 나온다 — buffMul 이라는 사본은 두지 않는다
    const mul = this.buffOn('depot') ? bVal('depot', 'supply') : 1;
    /* recruitMul = 고급모병서(소모품)로 영구히 올린 상한 배수. **밖에서 꽂아 주는 칸**이라
     * 이 파일은 그 아이템의 존재를 모른다 — sageDef·heroAtk 와 같은 규약이고, 그래야
     * 그 계통이 없는 판(부모)에서 undefined → 1 로 조용히 없던 일이 된다. */
    this.maxTroops = Math.max(1, Math.round(this.baseMax * typeMod(this.type).hp * mul * (this.recruitMul || 1)));
    if (this.troops > this.maxTroops) this.troops = this.maxTroops; // 줄어든 상한 밖으로 새지 않게
  }
  /* 임시 병참 버프를 뺀 실제 보존 상한 — 저장·주소 변경에서 이 값을 쓴다.
   * baseMax 로 자르면 창병 체력 배수와 고급모병서 영구 증가분까지 함께 사라진다. */
  get permanentMaxTroops() {
    return Math.max(1, Math.round(this.baseMax * typeMod(this.type).hp * (this.recruitMul || 1)));
  }
  /** 부상병을 활동 병력으로 옮긴다. 상한 밖 인원은 삭제하지 않고 부상 상태로 남긴다. */
  recoverInjured(want = Infinity) {
    const room = Math.max(0, this.maxTroops - this.troops);
    const n = Math.min(Math.floor(this.injured), Math.floor(want), room);
    if (n < 1) return 0;
    this.injured -= n;
    this.troops += n;
    return n;
  }
  get retreatThreshold() { return Math.ceil(this.maxTroops * 0.3); }
  get engageRange() {
    const base = TYPES[this.type].range || ENGAGE_RANGE;
    const cavRangeMul = typeof TUNE === 'object' ? (TUNE.CAV_ATK_RANGE_MUL ?? 1) : 1;
    // 2026-08-22 — 마궁수는 고유 사거리를 유지하고, 키 없는 부모판은 1배로 지나간다.
    const mul = this.mounted && cavRangeMul > 1 ? cavRangeMul : 1;
    return this.type === 'arc' ? base : base * mul;
  }

  buildMarker() {
    const el = document.createElement('div');
    el.className = `unit p-${this.faction}${this.kingdom ? ' f-' + this.kingdom : ''}`; // f-{나라}: 진영별 아트(style.css가 그림 매핑)
    // 발이 좌표점(그림자 원반)에 닿도록 캐릭터를 맨 아래에 — 이름표는 머리 위로
    // unit-inner: maplibre가 마커 루트의 transform을 직접 제어하므로
    // 줌 스케일(--us)은 내부 래퍼에 적용 (기준점: 발 = bottom center)
    el.innerHTML = `
      <div class="unit-inner">
        ${this.faction === 'player' ? '<img class="player-position-marker" src="img/ui/marker.png" alt="" aria-hidden="true" draggable="false">' : ''}
        ${this.faction === 'player' ? '<div class="troop-bubble hidden" aria-live="polite"></div>' : ''}
        <div class="battle-pair-ring" aria-hidden="true"></div>
        <div class="name-tag"></div>
        <div class="gauge"><div class="gauge-fill"></div><div class="troops-label"></div></div>
        <div class="char-wrap"></div>
      </div>`;
    this.el = el;
    this.renderChar();
    this.renderGauge();
    // 소속 국가 색으로 이름표 표시
    if (this.kingdom && KINGDOMS[this.kingdom]) {
      el.querySelector('.name-tag').style.background = KINGDOMS[this.kingdom].color;
    }
    // 적 부대: 호버 시 공격 마크(⚔) + 좌클릭으로 공격 타겟팅
    if (this.faction === 'enemy') {
      el.classList.add('enemy-unit');
      // 아군 수비대(내 진영 소속)는 공격 커서·붉은 글로우를 띄우지 않는다 (ally-unit이 CSS에서 덮음).
      // 주소 변경으로 소속이 바뀌면 loop.js의 소속변경 정리가 이 클래스를 다시 맞춘다.
      if (this.kingdom && this.kingdom === playerKingdom) el.classList.add('ally-unit');
      el.addEventListener('click', (ev) => {
        ev.stopPropagation(); // 지도 이동 클릭과 분리
        // 첫 출정 안내는 '적 부대를 눌렀다'는 입력 자체를 기록한다. 전투 중 가세 거리 때문에
        // commandAttack 이 명령을 거부하더라도 버튼 유도는 사용자의 올바른 클릭을 인정한다.
        if (typeof tutorialNoteAttack === 'function') tutorialNoteAttack(this);
        commandAttack(this);
      });
    }
    // 지면에 깔리는 그림자 원반 — pitchAlignment:'map'으로 3D 기울여도 땅에 밀착
    // (스케일용 내부 래퍼: 마커 루트 transform은 maplibre 소유)
    const discRoot = document.createElement('div');
    discRoot.innerHTML = `<div class="ground-disc"></div>`;
    this.shadowMarker = new maplibregl.Marker({
      element: discRoot, pitchAlignment: 'map', rotationAlignment: 'map',
    }).setLngLat(this.pos).addTo(map);
    this.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat(this.pos).addTo(map);
  }
  // 생성 후 소속이 정해지는 부대(플레이어)의 진영 아트·이름표를 맞춘다.
  // f-{나라} 클래스는 buildMarker에서 한 번만 붙으므로, kingdom을 나중에 대입하면 여기서 다시 맞춰야 한다.
  setKingdom(k) {
    this.kingdom = k;
    if (!this.el) return;
    for (const kk in KINGDOMS) this.el.classList.remove('f-' + kk);
    if (k) this.el.classList.add('f-' + k);
    if (k && KINGDOMS[k]) this.el.querySelector('.name-tag').style.background = KINGDOMS[k].color;
    this.renderNameTag();
  }
  renderNameTag() {
    if (!this.el) return;
    const tag = this.el.querySelector('.name-tag');
    const nation = this.kingdom && KINGDOMS[this.kingdom]
      ? KINGDOMS[this.kingdom].label.split(' ')[0] : '아군';
    if (this.faction === 'player') {
      tag.textContent = `[${nation}-${this.typeName}]`;
      return;
    }
    if (this.type === 'hero') {
      /* 2026-08-24 — 직함만 표시하면 고유 이름이 사라지므로 대장군의 전체 이름을 쓴다. */
      tag.textContent = this.name || `${nation} 장군`;
      return;
    }
    const mount = this.mounted ? '🐎' : '';
    const type = this.revealed ? `${mount}${TYPES[this.type].icon} ${this.typeName}` : '❓ 미확인';
    tag.textContent = `${this.name} · ${type}`;
  }
  renderChar() {
    this.el.querySelector('.char-wrap').innerHTML = `<div class="hit-react">${charSVG(this.type, this.faction, !this.revealed, this.mounted)}</div>`;
    this.renderNameTag();
    this.el.classList.toggle('mounted', this.mounted);
  }
  playHitReaction(attacker = null) {
    const w = this.el && this.el.querySelector('.hit-react');
    if (!w) return;
    const px = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.HIT_KNOCKBACK_PX ?? 3) : 3));
    let direction = this.el.classList.contains('flip') ? 1 : -1;
    if (attacker && attacker.pos) direction = screenXOf(this.pos) >= screenXOf(attacker.pos) ? 1 : -1;
    w.style.setProperty('--hit-x', `${direction * px}px`);
    w.style.setProperty('--hit-ms', `${Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.HIT_FLASH_MS ?? 80) : 80))}ms`);
    w.classList.remove('hit');
    void w.offsetWidth;
    w.classList.add('hit');
    if (this.hitReactionTimer) clearTimeout(this.hitReactionTimer);
    this.hitReactionTimer = setTimeout(() => {
      if (w) w.classList.remove('hit');
      this.hitReactionTimer = null;
    }, Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.HIT_FLASH_MS ?? 80) : 80)));
  }
  renderGauge() {
    const pct = Math.max(0, this.troops / this.maxTroops * 100);
    this.el.querySelector('.gauge-fill').style.width = pct + '%';
    this.el.querySelector('.troops-label').textContent = `${Math.max(0, this.troops)}명`;
  }
  strike(targetPos, targetSquad = null) { // 공격 모션 (창·검 동일 런지, 궁병은 화살 발사 추가)
    /* 한 부대가 여러 battle에 걸리면 같은 틱에 strike()가 교전 수만큼 호출된다.
     * 모션을 매번 재시작하면 궁병은 화살을 동시에 여러 발 쏘고, 마지막 상대가 방향까지
     * 덮어쓴다. 진행 중인 한 타격은 한 대상으로 끝까지 재생한다(2026-08-12 실측). */
    if (this.combatMotionTimer) return false;
    this.playCombatMotion('strike', targetPos, 380, targetSquad);
    if (this.type === 'arc' && targetPos) {
      if (typeof playCombatAttackSound === 'function') playCombatAttackSound(this, targetSquad, 'shot');
      fireArrow(this.pos, targetPos, this, targetSquad);
    }
    return true;
  }
  /* 스킬 시트의 공통 시각 연결점. 피해·공력 판정은 combat.js 한 곳에서 처리한다. */
  castSkill(n, targetPos, targetSquad = null) {
    if (this.combatMotionTimer) return false;
    if (this.type !== 'inf' && this.type !== 'spear' && this.type !== 'arc') {
      if (n === 1) this.playCombatMotion('strike', targetPos, 380, targetSquad);
      return false;
    }
    this.playCombatMotion(`skill${n}`, targetPos, this.skillMotionMs(n), targetSquad);
    return true;
  }
  skill1(targetPos, targetSquad = null) { return this.castSkill(1, targetPos, targetSquad); }
  skill2(targetPos, targetSquad = null) { return this.castSkill(2, targetPos, targetSquad); }
  skill3(targetPos, targetSquad = null) { return this.castSkill(3, targetPos, targetSquad); }
  skill4(targetPos = null, targetSquad = null) { return this.castSkill(4, targetPos, targetSquad); }
  /* 스킬 모션 클래스가 붙어 있는 시간(ms) — style.css 의 --char-sk{n} **하나만** 따라간다.
   * 숫자를 여기 박으면 훈련장에서 속도를 바꿨을 때 그림만 빨라지고 클래스는 옛 길이로 남아,
   * 재생이 끝난 뒤 걷기 그림으로 돌아갔다가 클래스가 늦게 떨어진다(그 사이가 눈에 띈다).
   * +30ms 는 원래 있던 여유다(.56s ↔ 590ms). 부모판에는 이 변수가 없으므로(스킬 CSS 미이전)
   * 그때는 폴백 .56s 를 쓴다 — 이 파일은 양판 공유라 부모에서도 그대로 돌아야 한다. */
  skillMotionMs(skillNo) {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(`--char-sk${skillNo}`).trim();
    const n = parseFloat(raw);
    const ms = isFinite(n) && n > 0 ? (raw.endsWith('ms') ? n : n * 1000) : 560;
    return ms + 30;
  }
  playCombatMotion(kind, targetPos, duration, targetSquad = null) {
    const w = this.el.querySelector('.char-wrap');
    if (!w) return;
    w.classList.remove('strike', 'skill1', 'skill2', 'skill3', 'skill4');
    void w.offsetWidth; // 리플로우로 애니메이션 재시작
    w.classList.add(kind);
    // 대상 방향으로 몸 돌리기
    if (targetPos) {
      let left;
      if (targetSquad && typeof squadFacesLeft === 'function') {
        left = squadFacesLeft(this, targetSquad, true);
      } else {
        /* 2026-08-21 — 빈 공간을 바로 위아래로 겨누면 화면 X 차이가 1px 안팎이라
         * 매 공격마다 방향이 뒤집혔다. 데드존 안에서는 지금 방향을 유지한다. */
        const dx = screenXOf(targetPos) - screenXOf(this.pos);
        const dead = Math.max(0, Number(typeof TUNE === 'object'
          ? (TUNE.FACE_FLIP_DEADZONE_PX ?? 8) : 8));
        left = Math.abs(dx) < dead ? this.el.classList.contains('flip') : dx < 0;
      }
      this.el.classList.toggle('flip', left);
    }
    if (this.combatMotionTimer) clearTimeout(this.combatMotionTimer);
    /* 2026-08-21 — hit-stop은 CSS 애니메이션 시계를 멈추지만 setTimeout은 계속 간다.
     * 멈춘 만큼 기다리지 않으면 강한 타격일수록 공격 시트가 일찍 잘려 걷기 첫 칸으로 튄다. */
    const finish = () => {
      const wait = (this.hitStopUntil || 0) - performance.now();
      if (wait > 0) {
        this.combatMotionTimer = setTimeout(finish, wait + 16);
        return;
      }
      if (w) w.classList.remove(kind);
      this.combatMotionTimer = null;
    };
    this.combatMotionTimer = setTimeout(finish, duration);
  }
  reveal(quiet) { // quiet: AI끼리의 교전 — 플레이어 정보전 로그를 남기지 않는다
    if (!this.revealed) {
      this.revealed = true;
      this.renderChar();
      if (!quiet) log(`👁 적 부대 [${this.name}] 병종 확인: ${TYPES[this.type].name}!`, 't-battle');
    }
  }
  /* 이동 명령 — 내부 이동은 즉시 시작하되, 임시 직선 경로선은 화면에 그리지 않는다.
   * 진짜 도로 경로가 왔을 때만 한 번 표시하며 실패·한강 횡단이면 내부 직선 폴백을 유지한다. */
  async moveTo(dest, speedMul = 1) {
    /* ⚠ 'battle' 이 여기 없으면 **도망이 조용히 실패한다**(2026-08-08). 교전 중 이동은
     *   combat.js 의 commandMove 가 fleeFromBattle 로 전투를 먼저 끊고 부르지만,
     *   그 사이 한 프레임이라도 battle 로 남아 있으면 이 검사에 걸려 아무 일도 안 일어난다.
     *   ⚠ 'dead' · 'ferry' 는 여전히 막힌다 — 죽은 부대와 승선 중인 배는 걸어다니면 안 된다. */
    if (!['idle', 'moving', 'retreat', 'battle'].includes(this.state)) return;
    const routeFrom = this.pos.slice();
    const target = typeof clampMoveBeforeHan === 'function'
      ? clampMoveBeforeHan(routeFrom, dest)
      : dest.slice();
    const seq = this.moveSeq = (this.moveSeq || 0) + 1;
    this.path = buildPath([routeFrom, target.slice()]);
    this.progress = 0;
    this.speedMul = speedMul;
    this.state = this.state === 'retreat' ? 'retreat' : 'moving';
    this.el.classList.add('walking');
    // 이전 명령의 도로선만 즉시 지운다. 목적지 깃발과 실제 행군은 이미 시작됐으므로
    // 외부 응답 전 잠깐 보이던 직선 → 도로선 2단계 탐색 연출이 사라진다.
    if (this.faction === 'player') drawPlayerRoute(null);

    if (typeof fetchRoute !== 'function') return target;
    const route = await fetchRoute(routeFrom, target);
    // 대기 중 새 명령·전투·승선·사망으로 상황이 바뀌면 늦게 온 경로를 버린다.
    if (seq !== this.moveSeq || !['moving', 'retreat'].includes(this.state)) return target;
    // 폴백 직선은 뒤늦게 경로선으로 표시하지 않는다. 다리로 건너는 도로도 금지하고
    // 한강 횡단은 기존 나룻배 상태만 담당한다.
    if (route.fallback || routeEntersHanRiver(route.coords)) return target;
    const walked = this.progress || 0;
    const rest = [];
    let acc = 0;
    for (let i = 1; i < route.coords.length; i++) {
      acc += haversine(route.coords[i - 1], route.coords[i]);
      if (acc > walked) rest.push(route.coords[i].slice());
    }
    const coords = [this.pos.slice(), ...(rest.length ? rest : [target.slice()])];
    this.path = buildPath(coords);
    this.progress = 0;
    if (this.faction === 'player') drawPlayerRoute(coords);
    return target;
  }
  stop() {
    this.path = null;
    this.vel = null;
    this.el.classList.remove('walking');
    if (this.state === 'moving') this.state = 'idle';
    if (this.faction === 'player') drawPlayerRoute(null);
  }
  hideTroopBubble() {
    const bubble = this.el && this.el.querySelector('.troop-bubble');
    if (bubble) { bubble.textContent = ''; bubble.classList.add('hidden'); }
    this.troopBubbleUntil = 0;
  }
  showTroopChatter(text) {
    if (this.faction !== 'player' || !['idle', 'moving'].includes(this.state)) return false;
    const bubble = this.el && this.el.querySelector('.troop-bubble');
    const line = String(text || '').trim().slice(0, 80);
    if (!bubble || !line) return false;
    bubble.textContent = line;
    bubble.classList.remove('hidden');
    const ms = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.TROOP_CHATTER_MS ?? 2600) : 2600));
    this.troopBubbleUntil = Date.now() + ms;
    return true;
  }
  requestTroopChatter() {
    let spoken = false;
    const detail = {
      version: 1,
      reason: this.state === 'moving' ? 'march' : 'idle',
      speaker: { name: this.name, kingdom: this.kingdom || null, type: this.type, mounted: !!this.mounted },
      speak: text => { spoken = this.showTroopChatter(text) || spoken; },
    };
    // 2026-08-22 — 나중에 생성기를 붙이면 이 이벤트만 받으면 된다. 아래 배열은 그때도 폴백으로 남는다.
    if (typeof CustomEvent === 'function' && typeof document !== 'undefined'
        && typeof document.dispatchEvent === 'function') {
      document.dispatchEvent(new CustomEvent('gangnam:troop-chatter', { detail }));
    }
    const lines = typeof TROOP_CHATTER_LINES !== 'undefined' ? TROOP_CHATTER_LINES : [];
    if (!spoken && lines.length) detail.speak(lines[Math.floor(Math.random() * lines.length)]);
    return spoken;
  }
  tickTroopChatter() {
    if (this.faction !== 'player') return;
    if (this.troopBubbleUntil && Date.now() >= this.troopBubbleUntil) this.hideTroopBubble();
    if (!['idle', 'moving'].includes(this.state)) { this.hideTroopBubble(); return; }
    const nowGameSec = typeof gameTime === 'number' ? gameTime : 0;
    const cdGameSec = Math.max(0,
      Number(typeof TUNE === 'object' ? (TUNE.TROOP_CHATTER_CD ?? 45) : 45));
    if (nowGameSec - this.troopChatterAt < cdGameSec) return;
    this.troopChatterAt = nowGameSec;
    const chance = Math.max(0, Math.min(1,
      Number(typeof TUNE === 'object' ? (TUNE.TROOP_CHATTER_CHANCE ?? 0.25) : 0.25)));
    if (Math.random() < chance) this.requestTroopChatter();
  }
  tick(gdt) { // gdt: 게임시간 dt(초)
    if (this.faction === 'player') this.tickTroopChatter();
    if (this.state === 'dead') return;
    /* 2026-08-21 — 퇴각 경로가 외부 입력이나 늦은 응답으로 사라지면 즉시 정리한다.
     * 튜토리얼 퇴각은 path 없이 전용 틱이 좌표를 옮기므로 제외한다. */
    if (this.state === 'retreat' && !this.path && !this.tutorialRetreatTo) {
      this.vanish('퇴로 상실'); return;
    }
    if (this.state === 'retreat' && this.retreatGoneAt && !this.tutorialRetreatTo
        && gameTime >= this.retreatGoneAt) { this.vanish('도주 완료'); return; }
    if (this.path && (this.state === 'moving' || this.state === 'retreat')) {
      const prev = this.pos.slice();
      // 주인공 기본 이동·인삼은 moveBoost에서 매 틱 선택한다 — 복용·만료 중에도 경로를 다시 찍을 필요가 없다.
      // ⚠ 병종 이동속도는 **여기**서 곱한다. moveMul 에 넣으면 이동명령 인자로만 들어가는데
      //   적 AI 는 전부 moveTo(목적지, 1) 로 불러서 적 궁병만 안 빨라진다(실측).
      this.progress += BASE_SPEED * gdt * this.speedMul * this.moveBoost
        * typeMod(this.type).speed * (1 + this.depotSpeedBonus)
        * (this.state === 'retreat' ? 3 : 1);
      this.pos = pointAlong(this.path, this.progress).slice();
      this.marker.setLngLat(this.pos);
      this.shadowMarker.setLngLat(this.pos);
      // 진행 방향에 따라 좌우 반전 (화면 x 기준 — 지도 회전 시에도 보이는 대로 맞음)
      // 2026-08-14: ±0.02px 직접 토글 대신 노이즈 문턱과 방향 잠금을 쓴다.
      const dxs = screenXOf(this.pos) - screenXOf(prev);
      if (!this.combatMotionTimer) applyMarchFlip(this, dxs);
      if (this.progress >= this.path.total) {
        const wasRetreat = this.state === 'retreat';
        this.stop();
        if (wasRetreat) this.vanish('도주 완료');
        else if (this.faction === 'player') {
          if (destMarker) { destMarker.remove(); destMarker = null; }
          setFrontBadge(false);
        }
      }
    }
  }
  /* ⌨ WASD 속도 적분 — rAF(60Hz)에서 부른다. 호출자는 js/wasd_move.js 의 frame() 뿐이다.
   * ⚠ loop 의 tick(50ms=20Hz)에 넣었더니 추적 카메라(60Hz)와 박자가 어긋나 캐릭터가
   *   뚝뚝 끊겨 보였다(2026-08-18 실기 확인). 그래서 적분만 rAF로 돌아왔다 —
   *   속도 사슬·한강 clamp 는 본편 것 그대로다. gdt = 실시간 dt × timescale(배속 반영).
   * 2026-08-18 — battle 은 제외하지 않는다. WASD 판은 넓어진 50m 교전 안에서도 직접 걷고,
   * combat.js closeIn 은 WASD 플레이어를 건드리지 않아 위치 주인이 겹치지 않는다. */
  tickVel(gdt) {
    if (!this.vel || gdt <= 0) return;
    if (['dead', 'retreat', 'ferry'].includes(this.state)) return;
    const prev = this.pos.slice();
    const mps = BASE_SPEED * this.moveBoost * typeMod(this.type).speed
      * (1 + this.depotSpeedBonus) * (TUNE.WASD_SPEED_MUL ?? 1)
      * (this.vel.sprint ? (TUNE.WASD_SPRINT_MUL ?? 3) : 1);
    const dist = mps * gdt;
    let next = [
      prev[0] + this.vel.east * dist / mPerDegLng(prev[1]),
      prev[1] + this.vel.north * dist / M_PER_DEG_LAT,
    ];
    if (typeof clampMoveBeforeHan === 'function') next = clampMoveBeforeHan(prev, next);
    this.pos = next;
    this.marker.setLngLat(next);
    this.shadowMarker.setLngLat(next);
    if (this.faction === 'player' && typeof guAt === 'function') this.guName = guAt(next);
    if (!this.combatMotionTimer) applyMarchFlip(this, screenXOf(next) - screenXOf(prev));
  }
  loseTroop(n = 1, crit = false, attacker = null, shownDamage = null) {
    /* 테스트용 무적 — 플레이어 부대만. 병력 감소·부상·후퇴·전멸을 통째로 건너뛴다.
     * 여기 한 곳이면 되는 이유: 결투(combat.js)·몹 반격(mob.js)·수비 피해가
     * 전부 loseTroop 으로 모인다(실측: 호출 5곳 전부). 길목이 하나라 새는 데가 없다.
     * 적·몹은 그대로 죽는다 — 그림을 보려고 켜는 값이지 이기려고 켜는 값이 아니다. */
    if (TUNE.INVINCIBLE && this.faction === 'player') {
      /* 켜져 있다는 걸 화면이 말해야 한다 — 안 그러면 '적이 약한가?' 로 착각하고
       * 밸런스를 잘못 읽는다. 다만 **타격마다 띄우면 안 된다**(2026-08-05 실측 신고):
       * 무적이면 부대가 죽지도 물러나지도 않아 전투가 끝나지 않는데, 거기에 20배속이
       * 겹치면 막힌 타격마다 map.project() + DOM 하나 + 1초 타이머가 쉬지 않고 쌓여
       * 화면이 멈춘다. 알려야 할 것은 '무적이 켜져 있다'는 사실 하나지 맞은 횟수가 아니다.
       * (로그는 40줄 상한이 있어 이쪽은 안 쌓인다 — 범인은 이 뜬금없는 글자였다.) */
      const now = Date.now();
      if (now - (this._invinAt || 0) >= 1000) { this._invinAt = now; floatText(this.pos, '무적', false, true); }
      return;
    }
    /* 첫 출정 보호선 — 필드가 없는 본게임·부모판에서는 완전히 기존 동작이다.
     * 피해와 부상은 정상 발생시키되 지정 병력 아래로만 내려가지 않게 한다. */
    if (this.tutorialFloor) {
      n = Math.min(n, Math.max(0, this.troops - this.tutorialFloor));
      if (!(n > 0)) return;
    }
    /* 회피 — 굴려서 피하면 이 공격은 없던 일이 된다(피해 0 · 부상 0).
     * ⚠ 여기(loseTroop)에 두는 이유: 결투·궁병 일제사·다구리·몹 반격이 전부 여기로 모인다.
     *   때리는 쪽마다 넣으면 네 곳이 되고, 나중에 한 곳을 빠뜨리면 그 공격만 조용히 못 피한다.
     * ⚠ 글자를 **더** 띄우지 않는다 — 원래 뜨던 피해 숫자를 '회피' 로 바꿔 다는 것뿐이다.
     *   무적 표시가 20배속에서 화면을 멈추게 했던 것과 같은 계열의 사고를 피한다. */
    if (Math.random() < this.dodgeChance) { floatText(this.pos, '회피', false, true); return; }
    const hitGrade = typeof hitFxGradeForSquad === 'function'
      ? hitFxGradeForSquad(attacker, this, n, crit) : 1;
    this.playHitReaction(attacker);
    if (typeof playPlayerHitFeedback === 'function') playPlayerHitFeedback(attacker, this, hitGrade);
    this.troops -= n;
    // 피해의 20%는 영구 손실, 80%는 부상병 (부상병은 시간/구청 회복 가능)
    if (this.faction === 'player') {
      this.permaLost += n * PERMA_RATE;
      this.injured += n * (1 - PERMA_RATE);
    }
    this.renderGauge();
    /* 피해 숫자는 플레이어가 맞거나 플레이어가 때린 대상에만 표시한다(2026-08-12 사용자 지시).
     * AI끼리 전부 띄우면 대규모 전투에서 숫자가 화면을 덮는다. 표시값은 실제 사상자 n이 아니라
     * 공격자의 병력×atkMul인 공격력 총합이며, 실제 병력 차감 밸런스는 바꾸지 않는다. */
    if ((this.faction === 'player' || (attacker && attacker.faction === 'player')) && allowCombatFloat()) {
      const attackPower = shownDamage == null
        ? (attacker && Number.isFinite(attacker.attackTotal) ? attacker.attackTotal : n)
        : shownDamage;
      const criticalMultiplier = attacker && Number.isFinite(attacker.critMul) ? attacker.critMul : 1;
      const scale = typeof hitFxDamageScale === 'function' ? hitFxDamageScale(hitGrade) : 1;
      showCombatDamage(this.pos, attackPower, crit, criticalMultiplier, scale);
    }
    if (this.troops <= 0) { this.die(); return; }
    if (this.troops <= this.retreatThreshold && this.state !== 'retreat' && !this.tutorialNoAutoRetreat) this.startRetreat();
  }
  tickHeal(gdt) { // 플레이어 전용 회복 (전투 중 제외)
    if (this.faction !== 'player' || ['dead', 'retreat', 'battle'].includes(this.state)) return;
    if (this.injured < 1) return;
    // 아군 소유 구청 근처 → 부상병 일괄 회복
    const gu = this.guName || guAt(this.pos);
    const castleHealR = typeof OFFICE_HEAL_RADIUS === 'number' ? OFFICE_HEAL_RADIUS : OFFICE_RADIUS;
    if (gu && guFaction(gu) === playerKingdom && GU_OFFICE[gu]
        && haversine(this.pos, GU_OFFICE[gu]) < castleHealR) {
      const heal = this.recoverInjured();
      if (heal >= 1) {
        this.renderGauge();
        floatText(this.pos, `+${heal} 치료`, true, true);
        log(`🏥 ${guShort(gu)}성에서 부상병 ${heal}명 일괄 회복!`, 't-win');
      }
      return;
    }
    // 야전 자연 회복: 10초당 1명
    this.healTimer += gdt;
    if (this.healTimer >= HEAL_INTERVAL) {
      const heal = this.recoverInjured(1);
      if (!heal) return;
      this.healTimer = 0;
      this.renderGauge();
      floatText(this.pos, '+1', true, true);
    }
  }
  /* 탕약 복용 — 치료소 '탕약연구' 를 끝내면 **어디서든** 부상병을 즉시 일괄 치료한다.
   * 기존 무료 치료(아군 성·치료소 도착·봇짐)는 그대로 남는다 — 파는 것은 '치료' 가 아니라
   * **그 자리까지 돌아가는 시간**이다. 적진 깊이 들어갔을 때 값을 한다. */
  drinkTonic() {
    if (this.faction !== 'player') return false;
    if (!tonicUnlocked()) { log('🏥 탕약은 치료소에서 [탕약연구] 를 마쳐야 씁니다', 't-info'); return false; }
    const heal = Math.min(Math.floor(this.injured), Math.max(0, this.maxTroops - this.troops));
    if (heal < 1) { log('🏥 치료할 부상병이 없습니다', 't-info'); return false; }
    const cost = tonicCost();
    if (this.gold < cost) { log(`💰 탕약 ${cost}냥이 부족합니다 (보유 ${this.gold}냥)`, 't-info'); return false; }
    this.gold -= cost;
    this.recoverInjured(heal);
    this.renderGauge();
    floatText(this.pos, `🏥 +${heal} 치료`, true, true);
    log(`🏥 탕약 복용 — 부상병 ${heal}명 즉시 회복 (−${cost}냥, 남은 ${this.gold}냥)`, 't-win');
    updateHUD();
    return true;
  }
  /* 병참 버프 켜기(지속형 전용). 배수는 인자로 받지 않는다 — 연구 단계에서 나오므로
   * (bVal) 여기로 들고 오면 같은 값이 두 곳에 생겨 반드시 어긋난다. */
  applyBuff(duration, label) {
    this.buffUntil = gameTime + duration;   // recalcMax 가 이 값을 읽으므로 **먼저** 세운다
    this.recalcMax();
    this.troops = this.maxTroops;   // 완전 충원 (부상병도 합류)
    this.injured = 0;
    this.renderGauge();
    floatText(this.pos, label, true);
  }
  tickDepot(gdt) { // 병참기지 (플레이어 전용)
    if (this.faction !== 'player') return;
    if (this.buffUntil && gameTime > this.buffUntil) {   // 지속형에서만 타이머가 돈다
      this.buffUntil = 0;
      log('⏳ 보급 효과 종료 — 병력 원상 복귀', 't-info');
    }
    /* 켜짐/꺼짐이 바뀌면 최대 병력을 다시 계산한다.
     * ⚠ 범위형에서는 **걸어 다니기만 해도** 켜졌다 꺼졌다 하는데, 아무도 recalcMax 를
     *   불러 주지 않으면 병력 상한이 옛 값으로 남는다(조용한 고장). 여기가 그 유일한 감시자다. */
    const on = this.buffOn('depot');
    if (on !== this._depotWas) { this._depotWas = on; this.recalcMax(); this.renderGauge(); }
    if (['dead', 'retreat'].includes(this.state)) { this.depotDwell = 0; this.depotGu = null; return; }
    const gu = this.guName || guAt(this.pos);
    // DEPOT_POS에 실좌표가 있는 구역만 — 테이블에 없는 구역에서 폴백 좌표(중심 오프셋)로
    // 마커 없는 '유령 병참'이 발동하는 결함 방지 (강남판 감사에서 발견, 양판 공통 패치)
    // 적국 병참에서는 보급받지 못한다 (아군 지역에서만) — 판정은 onOwnLand 한 곳뿐
    const atDepot = gu && DEPOT_POS[gu] && haversine(this.pos, depotPos(gu)) < buildingRadius('depot')
      && onOwnLand(this.pos, gu);
    if (!atDepot) { this.depotDwell = 0; this.depotGu = null; return; }
    if (this.depotGu !== gu) { this.depotGu = gu; this.depotDwell = 0; }
    /* 주둔 완료의 의미는 모드마다 다르다:
     *   지속형 — 버프 타이머를 켠다 + 완전 충원
     *   범위형·영구형 — 버프는 이미 조건으로 켜지므로 **완전 충원만** 한다.
     * 충원을 끝까지 발동형으로 남기는 이유: 영구형에서도 병참에 갈 이유가 남아야 하고,
     * 영구손실을 되돌리는 사실상 유일한 수단이 이것이기 때문이다(사용자 결정). */
    if (buildingMode() === 0 && this.buffUntil) return;  // 지속형: 버프 중이면 재발동 안 함
    if (buildingMode() !== 0 && this.injured < 1 && this.troops >= this.maxTroops) return; // 충원할 게 없다
    this.depotDwell += gdt;
    if (this.depotDwell < DEPOT_DWELL) return;
    this.depotDwell = 0;
    if (buildingMode() === 0) {
      this.applyBuff(bVal('depot', 'upkeep'), '보급 완료!');
      log(`${DEPOT_ICON} [${depotName(gu)}] 보급 완료! ${Math.round(bVal('depot', 'upkeep') / 60)}분간`
        + ` 병력 ×${bVal('depot', 'supply')}(${this.maxTroops}명) + 방어 +${(bVal('depot', 'armor') * 100).toFixed(1)}%`, 't-win');
    } else {
      this.recalcMax();
      this.troops = this.maxTroops; this.injured = 0; this.renderGauge();
      floatText(this.pos, '완전 충원!', true);
      log(`${DEPOT_ICON} [${depotName(gu)}] 완전 충원 — 병력 ${this.maxTroops}명`, 't-win');
    }
  }
  tickTrain(gdt) { // 훈련도감 10초 주둔 → 15분간 방어력 +30% (플레이어 전용)
    if (this.faction !== 'player') return;
    // 버프 만료 처리
    if (this.trainUntil && gameTime > this.trainUntil) {
      this.trainUntil = 0;
      log('⏳ 훈련 효과 종료 — 방어력 원상 복귀', 't-info');
    }
    if (['dead', 'retreat'].includes(this.state)) { this.trainDwell = 0; return; }
    // 경계에 걸쳐 있어도 잡히도록 실존 훈련도감(TRAIN_POS)만 전수 확인 — 폴백 유령 방지
    let atCamp = null;
    for (const gu of Object.keys(TRAIN_POS)) {
      if (gu === '용산구') continue; // 중립 — 시설 좌표가 있어도 사용 불가
      if (haversine(this.pos, trainPos(gu)) < buildingRadius('train')
          && onOwnLand(this.pos, gu)) { atCamp = gu; break; }
    }
    if (!atCamp) { this.trainDwell = 0; return; }
    if (buildingMode() !== 0) return; // 범위·영구형은 훈련 타이머가 없다 — 조건만으로 켜진다
    if (this.trainUntil) return; // 이미 방어 버프 중이면 재발동 안 함
    this.trainDwell += gdt;
    if (this.trainDwell >= TRAIN_DWELL) {
      this.trainDwell = 0;
      this.trainUntil = gameTime + TRAIN_BUFF;
      const d = (bVal('train', 'stamina') * 100).toFixed(1), a = (bVal('train', 'combat') * 100).toFixed(1);
      floatText(this.pos, `방어 +${d}% 공격 +${a}%!`, true);
      log(`🏟️ [${guShort(atCamp)} 훈련도감 · ${trainPlace(atCamp)}] 훈련 완료! ${Math.round(TRAIN_BUFF / 60)}분간`
        + ` 방어 +${d}% · 공격 +${a}% · 치명타 +${(bVal('train', 'tactics') * 100).toFixed(0)}%`, 't-win');
    }
  }
  tickClinic(gdt) { // 치료소(종합병원): 즉시 부상병 치료 + 10초 주둔 시 공/방 +10% (플레이어 전용)
    if (this.faction !== 'player') return;
    if (this.clinicUntil && gameTime > this.clinicUntil) {
      this.clinicUntil = 0;
      log('⏳ 치료소 효과 종료 — 공/방 원상 복귀', 't-info');
    }
    if (['dead', 'retreat'].includes(this.state)) { this.clinicDwell = 0; return; }
    let atClinic = null;
    for (const gu of Object.keys(CLINIC_POS)) { // 실존 치료소만 — 폴백 유령 방지
      if (gu === '용산구') continue; // 중립 (현 데이터엔 없음 — 훈련도감과 규칙 통일)
      if (haversine(this.pos, clinicPos(gu)) < buildingRadius('clinic')
          && onOwnLand(this.pos, gu)) { atClinic = gu; break; }
    }
    if (!atClinic) { this.clinicDwell = 0; return; }
    // 부상병은 도착 즉시 일괄 치료
    if (this.injured >= 1) {
      const heal = this.recoverInjured();
      if (heal >= 1) {
        this.renderGauge();
        floatText(this.pos, `+${heal} 치료`, true, true);
        log(`🏥 [${clinicName(atClinic)}] 부상병 ${heal}명 일괄 치료!`, 't-win');
      }
    }
    if (buildingMode() !== 0) return; // 범위·영구형은 치료소 타이머가 없다 — 조건만으로 켜진다
    if (this.clinicUntil) return; // 이미 버프 중이면 재발동 안 함
    this.clinicDwell += gdt;
    if (this.clinicDwell >= CLINIC_DWELL) {
      this.clinicDwell = 0;
      this.clinicUntil = gameTime + CLINIC_BUFF;
      const b = (bVal('clinic', 'book') * 100).toFixed(1);
      floatText(this.pos, `공/방 +${b}%!`, true);
      log(`🏥 [${clinicName(atClinic)}] ${Math.round(CLINIC_BUFF / 60)}분간 공격력·방어력 +${b}%`, 't-win');
    }
  }
  stableAt() {
    for (const s of Object.values(STABLE_POS)) {
      if (haversine(this.pos, s.pos) < STABLE_RADIUS) return s;
    }
    return null;
  }
  cavalryAdvance() { // 2026-08-20: 주둔 타이머 대신 훈련소 반경의 명시적 버튼으로 전직한다.
    if (this.faction !== 'player' || this.mounted) return false;
    const atStable = this.stableAt();
    if (!atStable) { log('🐎 기병으로 전직은 기마훈련소 가까이에서 사용할 수 있습니다', 't-info'); return false; }
    if (['battle', 'dead', 'retreat', 'ferry'].includes(this.state)) {
      log('🐎 지금 상태에서는 기병으로 전직할 수 없습니다', 't-info'); return false;
    }
    if (!this.elite) {
      log(`🐎 [${atStable.name} 기마훈련소] 기병으로 전직은 특임대(200명)부터 가능합니다`, 't-info');
      return false;
    }
    this.mounted = true;
    this.renderChar();
    const speed = MOUNT_SPEED_MUL.toFixed(2).replace(/0$/, '').replace(/\.$/, '');
    const attack = Math.round(MOUNT_ATK_BONUS * 100);
    floatText(this.pos, `🐎 ${TYPES[this.type].mountName} 전직!`, true);
    log(`🐎 [${atStable.name} 기마훈련소] 기병으로 전직! ${TYPES[this.type].mountName} — 이동 ×${speed} · 공격력 +${attack}%`, 't-win');
    updateHUD();
    return true;
  }
  startRetreat() {
    endBattlesOf(this);
    this.state = 'retreat';
    this.el.classList.add('retreating');
    log(`🏳 [${this.name}] 병력 30% 이하! 퇴각 → 도망!`, 't-battle');
    // 주인공은 부활 안내를 오래 기다리지 않게 짧게 이탈한다. 적 부대는 기존 1.5km 도주 유지.
    const foe = this.faction === 'player'
      ? enemies.filter(e => e.state !== 'dead' && e.kingdom !== playerKingdom) // 아군 수비대에서 도망치지 않는다
          .sort((a, b) => haversine(this.pos, a.pos) - haversine(this.pos, b.pos))[0]
      : player;
    const brg = foe ? bearingBetween(foe.pos, this.pos) : Math.random() * 360;
    const retreatM = this.faction === 'player'
      ? (typeof TUNE === 'object' ? (TUNE.PLAYER_RETREAT_DISTANCE ?? 180) : 180)
      : 1500;
    let dest = offsetPoint(this.pos, retreatM, brg + (Math.random() * 40 - 20));
    // 적 부대는 서울 밖으로만 나가지 않게 한다. 플레이어 영토 쪽 퇴각도 침공 중에는 허용된다.
    if (this.faction === 'enemy') {
      dest = safeEnemyDest(this.pos, dest);
      if (!guAt(dest)) dest = CAPITAL_POS[KINGDOMS[this.kingdom].capital].slice();
    }
    this.moveTo(dest, 1);
    this.retreatGoneAt = this.faction === 'enemy'
      ? gameTime + (typeof TUNE === 'object' ? (TUNE.ENEMY_RETREAT_GONE_SEC ?? 5) : 5)
      : 0;
    if (this.faction === 'player') {
      drawPlayerRoute(null);
      log('💨 아군 부대가 전장에서 이탈 중...', 't-battle');
    }
  }
  vanish(reason) {
    this.state = 'dead';
    this.el.style.transition = `opacity ${SQUAD_GONE_FADE_REAL_MS}ms`;
    this.el.style.opacity = '0';
    if (this.faction === 'player') {
      log(`💨 [${this.name}] ${reason} — 가까운 성에서 재정비합니다`, 't-battle');
      gameOver('부대가 퇴각했습니다', '병력이 30% 이하로 떨어져 전장에서 이탈했습니다.');
      return;
    }
    setTimeout(() => { this.marker.remove(); this.shadowMarker.remove(); }, SQUAD_GONE_REMOVE_REAL_MS);
    log(`💨 [${this.name}] ${reason} — 부대 소멸`, 't-battle');
    onEnemyGone(this, { defeated: false, playerJoined: false });
  }
  die() {
    const playerJoined = typeof playerJoinedEnemyBattle === 'function' && playerJoinedEnemyBattle(this);
    endBattlesOf(this);
    this.state = 'dead';
    this.el.style.transition = `opacity ${SQUAD_GONE_FADE_REAL_MS}ms`;
    this.el.style.opacity = '0';
    log(`☠ [${this.name}] 전멸!`, 't-battle');
    if (this.faction === 'player') {
      gameOver('부대가 전멸했습니다', '남은 병력이 없어 전장에서 이탈했습니다.');
      return;
    }
    setTimeout(() => { this.marker.remove(); this.shadowMarker.remove(); }, SQUAD_GONE_REMOVE_REAL_MS);
    onEnemyGone(this, { defeated: true, playerJoined });
  }
}
