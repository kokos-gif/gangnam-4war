/* ===================================================================
 * 서울 점령전 — hud.js (5/10): HUD·금(addGold)·인삼/육포(TIMED_ITEMS)·인벤토리·부대 정보창
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* ==================== HUD ==================== */
/* 직전 프레임에 교전 중이었나 — 교전이 '시작되는 순간'을 잡으려고 둔다(updateHUD 참조).
 * 상태 자체를 보면 매 프레임 참이라 패널을 접을 수가 없어진다. */
let hudWasInBattle = false;
/* 탕약 버튼 — 치료소 [탕약연구] 를 마쳐야 나타난다. 부상병이 없거나 돈이 모자라면 잠긴다.
 * ⚠ 잠글 때 **이유를 버튼에 적는다.** 회색으로만 두면 '고장인가?' 로 읽힌다. */
function updateTonicBtn() {
  const btn = document.getElementById('tonic-btn');
  if (!btn || !player) return;
  if (typeof tonicUnlocked !== 'function' || !tonicUnlocked()) { btn.classList.add('hidden'); return; }
  btn.classList.remove('hidden');
  const heal = Math.floor(player.injured), cost = tonicCost();
  const ok = heal >= 1 && player.gold >= cost;
  btn.disabled = !ok;
  btn.textContent = heal < 1 ? '탕약 (부상 없음)'
    : player.gold < cost ? `탕약 ${cost}냥 (돈 부족)`
    : `탕약 ${heal}명 · ${cost}냥`;
}
function updateCavalryAdvanceBtn() {
  const buttons = document.querySelectorAll('.stable-advance-btn');
  if (!buttons.length) return;
  const stable = player && typeof player.stableAt === 'function' ? player.stableAt() : null;
  buttons.forEach(btn => {
    const ownStable = !btn.dataset.kingdom || btn.dataset.kingdom === playerKingdom;
    const visible = !!(player && !player.mounted && stable && ownStable
      && stable === STABLE_POS[playerKingdom]);
    btn.classList.toggle('hidden', !visible);
    if (!visible) return;
    const stateBlocked = ['dead', 'retreat', 'ferry', 'battle'].includes(player.state);
    btn.disabled = !player.elite || stateBlocked;
    btn.textContent = !player.elite ? '🐎 기병으로 전직 (특임대 필요)'
      : stateBlocked ? '🐎 기병으로 전직 (지금 사용 불가)' : '🐎 기병으로 전직';
    btn.title = `${stable.name} 기마훈련소에서 버튼을 눌러 기병으로 전직합니다`;
  });
}
function updateHUD() {
  if (!player) return;
  if (typeof updateKillStreakHUD === 'function') updateKillStreakHUD();
  const pct = Math.max(0, player.troops / player.maxTroops * 100);
  document.getElementById('hud-gauge-fill').style.width = pct + '%';
  // 공력(파란 바) — 상단 빠른칸의 세 스킬이 함께 쓴다.
  const mpFill = document.getElementById('hud-mp-fill');
  if (mpFill) mpFill.style.width = Math.max(0, playerMp / mpMax() * 100) + '%';
  const mpTxt = document.getElementById('hud-mp');
  if (mpTxt) mpTxt.textContent = `${Math.floor(playerMp)} / ${mpMax()}`;
  // 스태미너(초록 바) — 실시간 초. Shift 질주만 소모하며 멈추면 회복한다.
  const staminaMax = Math.max(0.001, Number(player.staminaMax) || 3);
  const stamina = Math.max(0, Math.min(staminaMax,
    Number.isFinite(player.stamina) ? player.stamina : staminaMax));
  const staminaFill = document.getElementById('hud-stamina-fill');
  if (staminaFill) staminaFill.style.width = (stamina / staminaMax * 100) + '%';
  const staminaTxt = document.getElementById('hud-stamina');
  if (staminaTxt) staminaTxt.textContent = `${stamina.toFixed(1)} / ${staminaMax.toFixed(1)}`;
  // 계급 단계 — 디아블로의 레벨 자리. 계급 이름은 글자라 원 안에 안 들어간다.
  const lv = document.getElementById('prof-level');
  if (lv) lv.textContent = (player.rankIdx || 0) + 1;
  renderBuffSlots();
  const inj = Math.floor(player.injured), lost = Math.round(player.permaLost);
  if (typeof updateTonicBtn === 'function') updateTonicBtn();
  updateCavalryAdvanceBtn();
  let troopsTxt = `${Math.max(0, player.troops)} / ${player.maxTroops}`;
  if (inj > 0 || lost > 0) troopsTxt += ` (부상 ${inj} · 손실 ${lost})`;
  document.getElementById('hud-troops').textContent = troopsTxt;
  document.getElementById('hud-rank').textContent = player.rank;
  let typeTxt = `${player.mounted ? '🐎' : ''}${TYPES[player.type].icon} ${player.typeName}`;
  // ⚠ 아래 주석의 경고가 정작 이 줄에 안 지켜져 있었다(2026-08-07 감사): '5배' 는 전선급행(×3)이
  //   겹칠 때 얘기고 평상시 이동은 MOUNT_SPEED_MUL = ×1.67 이다. 3곳이 다 거짓말하고 있었다.
  // ⚠ MOUNT_ATK_BONUS 는 배수(1.3)가 아니라 보너스분(0.3)이라 pctOf 를 쓴다.
  //   pctUp 을 쓰면 (0.3-1)*100 = "+-70%" 가 나온다(2026-08-07 실측으로 잡음).
  if (player.mounted) typeTxt += ` 🐎×${MOUNT_SPEED_MUL.toFixed(2).replace(/0$/, '')}·+${pctOf(MOUNT_ATK_BONUS)}`;
  if (player.weaponTierEquipped !== false && player.weaponTier > 1) typeTxt += ` ⚔${pctUp(player.weapon.atk)}`;
  /* ⚠ 여기 숫자를 글자로 박지 말 것. 2026-08-05 건물 연구로 값이 3~7.5% 로 바뀌었는데
   *   칩은 옛 '+30%'·'+10%' 를 그대로 말하고 있었다 — 밸런스를 잘못 읽게 하는 종류다.
   *   조건도 buffOn 으로 통일한다(옛 조건은 지속형 전용이라 범위·영구형에선 안 떴다). */
  if (player.buffOn('train')) typeTxt += ` 🛡+${pctOf(bVal('train', 'stamina'))}`
    + ` ⚔+${pctOf(bVal('train', 'combat'))} 💥+${(bVal('train', 'tactics') * 100).toFixed(0)}%`;
  if (player.clinicOn) typeTxt += ` 🏥+${pctOf(bVal('clinic', 'book'))}`;
  if (player.medOn) typeTxt += ` 🎒+${Math.round(MED_BONUS * 100)}%`;
  if (player.villageOn) typeTxt += ` 🏯+${Math.round(TUNE.VILLAGE_BUFF_BONUS * 100)}% ${Math.ceil((player.villageUntil - gameTime) / 60)}분`;
  if (player.villageDebuffOn) typeTxt += ` ⚠-${Math.round(TUNE.VILLAGE_DEBUFF * 100)}% ${Math.ceil((player.villageDebuffUntil - gameTime) / 60)}분`;
  // 병참 칩 — 조건이 buffUntil(지속형 전용)이라 범위·영구형에선 켜져 있어도 안 떴다.
  if (player.buffOn('depot')) typeTxt += ` ⚡×${bVal('depot', 'supply')}`
    + (player.buffUntil ? ` ${Math.ceil((player.buffUntil - gameTime) / 60)}분` : '');
  if (player.horseCharge) typeTxt += ' 🐴';
  if (player.state === 'ferry') typeTxt += ' ⛵승선중';
  document.getElementById('hud-type').textContent = typeTxt;
  document.getElementById('hud-gold').textContent = player.gold;
  /* 두 번째 화폐 '불' — 있을 때만 보인다. 이 칸이 없는 판(부모)에서는 통째로 건너뛴다. */
  const buckWrap = document.getElementById('hud-buck-wrap');
  if (buckWrap) {
    const b = player.buck || 0;
    buckWrap.classList.toggle('hidden', !(b > 0));
    const be = document.getElementById('hud-buck');
    if (be) be.textContent = b;
  }
  /* ⚠ 후퇴 버튼은 없어졌다(2026-08-08 도망 전환) — 이제 도망은 **지도를 클릭해 이동**하는 것이라
   *   전투가 시작될 때 패널을 펴 줄 이유도 함께 사라졌다. 옛 자동 펼침은 '후퇴 버튼이 저 안에
   *   있어서' 있던 장치였다. 손이 가는 곳이 지도로 옮겨졌으니 화면을 건드리지 않는다. */
  /* ⚡ 전투력 탭이 열려 있으면 여기서 다시 그린다 — 육포·인삼·버프가 켜지고 꺼지는 것이
   * 숫자에 실시간으로 반영돼야 한다. 실제 DOM 쓰기는 값이 바뀐 프레임에만 일어난다(renderPower 의 서명). */
  if (typeof panelTab !== 'undefined' && panelTab === 'power') renderPower();
  // 먹는 아이템 단축창: 보유 수 표시, 0이면 비활성 + 남은 효과 시간 요약
  // ⚠ 버튼 id 는 표의 key 에서 만든다(q-ginseng · q-jerky). 표에 줄을 더하면 버튼도
  //   index.html 에 같은 규칙으로 하나 넣으면 된다 — key 별 분기를 다시 만들지 말 것.
  const quick = [];
  for (const [key, c] of Object.entries(TIMED_ITEMS)) {
    /* 舊 단축 버튼(q-{key})은 빠른칸 격자로 대체됐다(2026-08-08). 버튼이 남아 있는 판
     * (부모)에서는 그대로 갱신되고, 없는 판에서는 조용히 넘어간다 — 0-diff 파일이라
     * 어느 쪽에서도 죽으면 안 된다. */
    const btn = document.getElementById('q-' + key);
    const remain = timedRemainMs(key);
    if (btn) {
      btn.textContent = `${c.name} ${potionCount(c)}`;
      btn.disabled = !(potionCount(c) > 0) || player.state === 'dead';
      btn.classList.toggle('on', remain > 0);
    }
    if (remain > 0) quick.push(`${c.icon}${potionEffectText(c)} ${Math.ceil(remain / 1000)}초`);
  }
  const skill4Remain = typeof playerSkill4RemainMs === 'function' ? playerSkill4RemainMs() : 0;
  if (skill4Remain > 0) quick.push(`🔥전투 강화 ×${TUNE.SKILL4_MUL ?? 1.5} ${Math.ceil(skill4Remain / 1000)}초`);
  const qb = document.getElementById('quick-buffs');
  if (qb) qb.textContent = quick.length ? quick.join(' · ') : '활성 버프 없음';
  // 항상 펼쳐진 본문 중 현재 선택된 탭만 갱신한다 — 안 보이는 탭 DOM 을 매 프레임
  // 쓰는 것이 2026-08-05 감사에서 잡힌 종류의 낭비다(점령 라벨 건과 같은 교훈).
  /* 빠른칸(강남 전용 quick.js)은 **상시 띠**라 패널과 무관하게 매 프레임 그린다(2026-08-08 리뷰).
   * renderInventory 꼬리에만 두면 다른 탭 선택 + 가방 서명 이른 반환에 걸려 시작 직후
   * 빈 격자로 남고 남은시간·효과 테두리가 멈춘다. 내용이 그대로면 renderQuick 안의
   * 서명 검사가 DOM 을 건너뛴다 · 부모엔 파일이 없어 typeof 로 막는다(0-diff). */
  if (typeof renderQuick === 'function') renderQuick();
  if (panelTab === 'unit') { renderUnitInfo(); renderInventory(); }
}

/* ==================== 공력 (스킬 자원 · 프로필의 파란 바) ====================
 * 모든 스킬은 spendMp() 한 곳을 통해 소모한다 — 부족할 때 부분 차감되지 않는다. */
function mpMax() { return TUNE.MP_MAX; }
function tickMp(gdt) {
  if (!player || player.state === 'dead') return;
  playerMp = Math.min(mpMax(), playerMp + TUNE.MP_REGEN * gdt);
}
function canSpendMp(n) { return playerMp >= n; }
/* 스킬이 부를 창구. 모자라면 아무것도 안 쓰고 false 를 준다(부분 차감 금지). */
function spendMp(n) {
  if (!canSpendMp(n)) return false;
  playerMp -= n;
  return true;
}
function addMp(n) { playerMp = Math.max(0, Math.min(mpMax(), playerMp + n)); }
/** 플레이어 처치 보상 공력 — 키가 없는 부모판에서는 0이라 옛 동작 그대로다. */
function rewardPlayerKillMp() {
  const raw = typeof TUNE === 'object' ? (TUNE.MP_ON_KILL ?? 0) : 0;
  const reward = Number.isFinite(Number(raw)) ? Math.max(0, Number(raw)) : 0;
  const before = playerMp;
  if (reward > 0) addMp(reward);
  return playerMp - before;
}

/* ==================== 버프 4칸 (프로필 바 아래) ====================
 * 축 하나 = 칸 하나. 새 축이 생기면 **이 표에 한 줄만** 넣으면 칸·툴팁·켜짐표시가 따라온다
 * (소비템의 TIMED_ITEMS 와 같은 방식).
 * ⚠ 지금 게임에 실제로 있는 값만 읽는다. "아이템 예정"인 방어·치명도 건물 연구로
 *   이미 값이 들어오므로 빈 칸이 아니다. 아이템이 생기면 sources 에 줄만 더한다. */
const BUFF_SLOTS = [
  {
    key: 'speed', icon: '🌿', name: '속도',
    sources: () => {
      const s = [];
      const r = timedRemainMs('ginseng');
      if (r > 0) s.push(`🌿 이동 ×${TUNE.GINSENG_MOVE_MUL} ${Math.ceil(r / 1000)}초`);
      if (player && player.mounted) s.push(`🐎 기병 이동 ×${MOUNT_SPEED_MUL.toFixed(2).replace(/0$/, '')}`);
      return s;
    },
  },
  {
    key: 'atk', icon: '⚔', name: '공격',
    sources: () => {
      const s = [];
      if (jerkyUntil > Date.now()) s.push(`🥓 공격속도 ×${TUNE.JERKY_ATK_SPEED} ${Math.ceil((jerkyUntil - Date.now()) / 1000)}초`);
      if (player && player.buffOn('train')) s.push(`🏫 훈련도감 공격 +${pctOf(bVal('train', 'combat'))}`);
      if (player && player.medOn) s.push(`🎒 봇짐 +${Math.round(MED_BONUS * 100)}%`);
      if (player && player.mounted) s.push(`🐎 기병 +${Math.round(TUNE.MOUNT_ATK_BONUS * 100)}%`);
      return s;
    },
  },
  {
    key: 'def', icon: '🛡', name: '방어',
    sources: () => {
      const s = [];
      if (player && player.buffOn('train')) s.push(`🏫 훈련도감 방어 +${pctOf(bVal('train', 'stamina'))}`);
      if (player && player.clinicOn) s.push(`🏥 본전치료소 +${pctOf(bVal('clinic', 'book'))}`);
      if (player && player.medOn) s.push(`🎒 봇짐 +${Math.round(MED_BONUS * 100)}%`);
      if (player && player.villageDebuffOn) s.push(`⚠ 적진 -${Math.round(TUNE.VILLAGE_DEBUFF * 100)}%`);
      return s;
    },
  },
  {
    key: 'crit', icon: '💥', name: '치명',
    sources: () => {
      const s = [];
      if (player && player.buffOn('train')) s.push(`🏫 진법훈련 +${(bVal('train', 'tactics') * 100).toFixed(0)}%`);
      return s;
    },
  },
];
/* 칸 4개를 한 번 만들고, 이후에는 켜짐/꺼짐과 툴팁만 바꾼다 — 매 프레임 다시 만들지 않는다. */
let buffSig = '';
function renderBuffSlots() {
  const box = document.getElementById('buff-slots');
  if (!box) return;
  if (box.children.length !== BUFF_SLOTS.length) {
    box.innerHTML = '';
    for (const b of BUFF_SLOTS) {
      const el = document.createElement('div');
      el.className = 'buff-slot';
      el.dataset.key = b.key;
      el.innerHTML = `<span class="buff-icon">${b.icon}</span>`;
      box.appendChild(el);
    }
    buffSig = '';
  }
  const states = BUFF_SLOTS.map(b => b.sources());
  const sig = states.map(s => s.join(',')).join('|');
  if (sig === buffSig) return; // 안 바뀌었으면 DOM 을 안 건드린다
  buffSig = sig;
  BUFF_SLOTS.forEach((b, i) => {
    const el = box.children[i];
    const on = states[i].length > 0;
    el.classList.toggle('on', on);
    el.title = `${b.icon} ${b.name}\n` + (on ? states[i].join('\n') : '(효과 없음)');
  });
}

/* ---------- 금 (상한 GOLD_MAX) ---------- */
// 금 획득은 전부 이 함수를 거친다 — 상한 초과분은 버려지고, 실제 획득량을 반환
function addGold(n) {
  if (!player) return 0;
  const before = player.gold;
  player.gold = Math.max(0, Math.min(TUNE.GOLD_MAX, before + n));
  return player.gold - before;
}

/* ---------- 배속 (×1 버튼) ----------
 * ⚠ 2026-08-06 개편 이후 **배속을 바꾸는 것은 이 버튼뿐이다.** 옛 인삼이 배속을 건드렸는데,
 *   아이템이 세상의 시간을 바꾸면 다른 모든 지속시간이 함께 왜곡돼 읽을 수 없었다. */
function setSpeed(s) {
  timescale = s;
  document.querySelectorAll('.speed-btn').forEach(x => x.classList.toggle('active', +x.dataset.s === s));
  updateTonicBtn();
}

/* ---------- 인삼(🌿 이동속도) · 육포(🥓 공격속도) ----------
 * 누적형 소모품 표 — 여기 한 줄이 인벤토리·단축창·툴팁·버프칸을 전부 만든다.
 * ⚠ 2026-08-06 개편: 홍삼(🫚)이 인삼에 흡수됐다. 인삼은 이제 배속이 아니라 **이동속도**다.
 *   그래서 인삼도 특수 취급을 그만두고 이 표로 들어왔다(useGinseng·tickGinseng·
 *   ginsengPrevSpeed 가 통째로 사라졌다 — 축이 같으면 코드도 같아야 한다).
 *   홍삼은 표에서 빠졌을 뿐 폐기가 아니다 — 다른 축으로 부활할 때 여기 한 줄로 돌아온다. */
const TIMED_ITEMS = {
  ginseng: {
    icon: '🌿', name: '인삼', field: 'ginseng', axis: '이동속도',
    png: 'img/item/buff/ginseng/high_quality_ginseng.png',
    mul: 'GINSENG_MOVE_MUL', dur: 'GINSENG_DURATION', stack: 'GINSENG_STACK_MAX', max: 'GINSENG_MAX',
    get: () => ginsengUntil, set: v => { ginsengUntil = v; },
  },
  jerky: {
    icon: '🥓', name: '육포', field: 'jerky', axis: '공격속도',
    png: 'img/item/buff/etc/premium_animal_meat.png',
    mul: 'JERKY_ATK_SPEED', dur: 'JERKY_DURATION', stack: 'JERKY_STACK_MAX', max: 'JERKY_MAX',
    get: () => jerkyUntil, set: v => { jerkyUntil = v; },
  },
};
/* ---------- item_defs.js에 등록한 소모품을 위 표에 합류시킨다 ----------
 * 인삼·육포는 한 줄이 전역·player 필드·TUNE 4키를 갖는다. 그건 2종이라 됐던 방식이고,
 * 물약 30종이면 TUNE 240키가 된다. 그래서 **소모품은 값을 표에 직접 들고**
 * 개수는 가방 하나(potionBag)에, 남은 시간은 축 한 칸(POTION_ON)에 담는다.
 * 표의 모양은 똑같으므로 인벤토리·툴팁·복용·만료가 **그대로 돌아간다** — 늘어나는 것은 줄뿐이다.
 * ⚠ 값은 TUNE 키 이름(문자열)일 수도, 표에 적은 숫자일 수도 있다. tval이 그걸 흡수한다.
 *   이 한 함수가 있어야 인삼·육포와 item_defs의 줄이 같은 코드로 돈다. */
function tval(c, key) { const v = c[key]; return typeof v === 'string' ? TUNE[v] : v; }
function potionCount(c) {
  if (!player) return 0;
  return c.field ? (player[c.field] || 0) : ((potionBag && potionBag[c.id]) || 0);
}
function potionTake(c, n) {
  if (c.field) player[c.field] = Math.max(0, (player[c.field] || 0) + n);
  else potionBag[c.id] = Math.max(0, (potionBag[c.id] || 0) + n);
}
/** item_defs.js 의 물약 목록을 TIMED_ITEMS 로 옮긴다 — 게임 시작 시 한 번. */
function registerPotions() {
  if (typeof POTION_DEFS === 'undefined') return 0;
  let n = 0;
  for (const d of POTION_DEFS) {
    if (TIMED_ITEMS[d.id]) continue;                  // 손으로 쓴 줄이 이긴다(인삼·육포 보호)
    const axis = d.axis;
    /* 즉시형(부상병 회복·사망자 복구·병력 상한·현지 모병·공력 회복)은 **켤 축이 없다** — 축이 없다고 버리면
     * 표에 등록한 탕약·모병책이 게임에서 조용히 사라진다(2026-08-08 신설).
     * ⚠ 이 키들이 없는 판(부모)에서는 전부 undefined → inst 가 거짓이라 옛 동작 그대로다. */
    const inst = { healRate: d.healRate || 0, healInj: d.healInj || 0, revive: d.revive || 0,
      maxUp: d.maxUp || 0, recruitPct: d.recruitPct || 0, mp: d.mp || 0, permaAll: d.permaAll || 0 };
    const hasInst = !!(inst.healRate || inst.healInj || inst.revive || inst.maxUp
      || inst.recruitPct || inst.mp || inst.permaAll);
    if (!axis && !hasInst) continue;                  // 축도 즉시효과도 없으면 아무 일도 못 한다
    const mulAxis = POTION_MUL_AXES.includes(axis);
    TIMED_ITEMS[d.id] = {
      id: d.id, icon: d.icon || '🧪', name: d.name, png: itemPngPath(d),
      axis: POTION_AXIS_NAME[axis] || axis, potionAxis: axis, mulAxis,
      // 값은 TUNE 키가 아니라 **표에 적힌 숫자**다 — tval 이 둘 다 읽는다
      mul: d.v, dur: d.dur, stack: d.stack, max: d.hold, inst: hasInst ? inst : null,
      get: () => (axis && POTION_ON[axis] && POTION_ON[axis].id === d.id) ? POTION_ON[axis].until : 0,
      /* 2026-08-22 — 같은 축을 다시 먹으면 시간은 잇고, 더 센 효과는 약한 물약에 덮이지 않게 한다. */
      set: v => {
        if (!axis) return;
        if (!v) { if (POTION_ON[axis] && POTION_ON[axis].id === d.id) delete POTION_ON[axis]; return; }
        const cur = POTION_ON[axis];
        const strong = cur && cur.until > Date.now() && (cur.v || 0) > (d.v || 0);
        POTION_ON[axis] = strong
          ? { until: Math.max(cur.until, v), v: cur.v, id: cur.id }
          : { until: v, v: d.v, id: d.id };
      },
    };
    n++;
  }
  return n;
}
function timedRemainMs(key) {
  const c = TIMED_ITEMS[key], now = Date.now();
  return c.get() > now ? c.get() - now : 0;
}
function useTimedItem(key) {
  const c = TIMED_ITEMS[key];
  if (!player || !(potionCount(c) > 0) || player.state === 'dead') return;
  /* 즉시형은 여기서 갈라진다 — 아래 누적 검사는 **지속형 잣대**라(지속 0초면 cap 0),
   * 그대로 두면 멀쩡한 모병서가 "이미 최대 누적"으로 막힌다.
   * ⚠ 축과 즉시효과를 둘 다 적은 물약은 즉시효과만 쓴다(툴 화면에도 그렇게 적혀 있다).
   * ⚠ applyInstantPotion 은 이 판에만 있다(data.js) — 없는 판에는 inst 자체가 안 생긴다. */
  if (c.inst && typeof applyInstantPotion === 'function') {
    if (!applyInstantPotion(c)) return;   // 아무 효과도 못 냈으면 **소모하지 않는다**(인삼 누적 상한과 같은 규칙)
    potionTake(c, -1);
    updateHUD(); renderInventory();
    return;
  }
  const cap = tval(c, 'dur') * tval(c, 'stack') * 1000;
  const remain = timedRemainMs(key);
  // 누적 상한이면 복용하지 않는다 — 아이템이 그냥 소모되는 낭비 방지 (인삼과 동일 규칙)
  if (remain >= cap - 1000) {
    log(`${c.icon} ${c.name} 효과가 이미 최대 누적(${tval(c, 'stack')}개 · ${Math.round(cap / 60000)}분)입니다`, 't-info');
    return;
  }
  potionTake(c, -1);
  c.set(Date.now() + Math.min(cap, remain + tval(c, 'dur') * 1000));
  const left = Math.ceil(timedRemainMs(key) / 1000);
  const eff = potionEffectText(c);
  floatText(player.pos, `${c.icon} ${c.name}! ${eff}`, true);
  log(`${c.icon} ${c.name} 복용! ${eff} — 남은 효과 ${left}초 (보유 ${potionCount(c)}개)`, 't-win');
  updateHUD(); renderInventory();
}
function tickTimedItems() {
  const now = Date.now();
  for (const [key, c] of Object.entries(TIMED_ITEMS)) {
    if (c.get() && now >= c.get()) {
      c.set(0);
      log(`${c.icon} ${c.name} 효과 종료 — ${c.axis} 복귀`, 't-info');
      updateHUD(); renderInventory();
    }
  }
}
/* 소모품 획득 — 보유 상한을 넘지 않게 하고 실제 획득량을 반환 */
function addTimedItem(key, n) {
  const c = TIMED_ITEMS[key];
  if (!player) return 0;
  const before = potionCount(c);
  potionTake(c, Math.min(n, Math.max(0, tval(c, 'max') - before)));
  return potionCount(c) - before;
}

/* ---------- 인벤토리 (부대 정보창 하단) ----------
 * 장착 구성은 무기·방패·장신구 둘이다. 소모품은 클릭하면 사용된다.
 * 기본 무기는 장착 중에는 위 무기 칸에만 보이고, 벗으면 가방 한 칸으로 내려온다.
 * ⚠ 2026-08-06: 홍삼을 인삼에 합치면서 10칸 → 6칸. 지금 실제로 찰 수 있는 것은
 *   무기·유니크·인삼·육포 넷이고 나머지 둘은 앞으로 채울 자리다(빈 칸이 정상). */
/* ⚠ 칸 수는 TUNE 이 정한다(2026-08-08, 가방 신설). 그 키가 없는 판(부모)에서는 6칸 그대로다 —
 *   0-diff 공유 파일이 새 TUNE 키를 직접 읽을 때의 NaN 사고를 이 `|| 6` 이 막는다. */
const INV_SLOTS = (typeof TUNE === 'object' && TUNE.BAG_SLOTS) || 6;
function inventoryItems() {
  if (!player) return [];
  const list = [];
  /* 장착 아이템 — 무기·방패·투구·갑옷은 독립 칸, 나머지는 장신구 두 칸이다. 그림이 있으면 그림,
   * 없으면 이모지. itemStatText·itemPngPath는 data.js에 있어 없는 판에서도 돌게 막는다. */
  const equippedIds = new Set();
  for (const [equipSlot, u] of [['weapon', player.weaponItem],
                                ['shield', player.shieldItem],
                                ['helm', player.helmItem],
                                ['armor', player.armorItem],
                                ['trinket1', player.trinketItem1],
                                ['trinket2', player.trinketItem2]]) {
    if (!u) continue;
    const stat = (typeof itemStatText === 'function' && itemStatText(u.stats)) || '';
    const bagCopies = !equippedIds.has(u.id) && typeof bag === 'object' ? (bag[u.id] || 0) : 0;
    equippedIds.add(u.id);
    list.push({
      icon: u.icon || '💠',
      png: (typeof itemPngPath === 'function' ? itemPngPath(u) : u.png) || '',
      name: u.name,
      kind: { weapon: '무기 장착 중', shield: '방패 장착 중', helm: '투구 장착 중', armor: '갑옷 장착 중',
        trinket1: '장신구 1 장착 중', trinket2: '장신구 2 장착 중' }[equipSlot],
      itemId: u.id, equipped: true, count: 1 + bagCopies,
      desc: (stat || u.desc || '') + (stat ? '\n장착 중 — 이 수치가 지금 부대에 적용되고 있습니다' : '')
        + (bagCopies ? `\n같은 아이템 ${bagCopies}개는 가방에 보관 중` : '')
        + (typeof unequipToBag === 'function' ? '\n더블클릭하면 벗어서 가방으로' : ''),
      use: typeof unequipToBag === 'function' ? (() => unequipToBag(equipSlot)) : null,
    });
  }
  /* 1등급 이상 등급 무기를 벗으면 가방의 한 칸으로 내려온다. ITEM_DEFS 물건은 아니므로
   * bag 객체에 가짜 ID를 섞지 않고 이 행 하나로만 보관 상태를 나타낸다. */
  if (player.weaponTierEquipped === false && player.weaponTier >= 1) {
    const baseName = weaponNameOf(player.weaponTier, player.type);
    list.push({
      icon: (typeof WEAPON_ICON === 'object' && WEAPON_ICON[player.type]) || '🗡',
      name: baseName, kind: '가방', count: 1,
      desc: `${player.weaponTier}등급 · 공격 ${pctUp(weaponOf(player.weaponTier).atk)}\n더블클릭하면 무기 칸에 장착합니다`,
      use: typeof equipTierWeaponFromBag === 'function' ? (() => equipTierWeaponFromBag()) : null,
    });
  }
  // 인삼·육포 (표에 등록된 순서대로 자동 노출)
  for (const [key, c] of Object.entries(TIMED_ITEMS)) {
    if (!(potionCount(c) > 0)) continue;
    list.push({
      icon: c.icon, png: c.png || '', name: c.name, kind: '버프템', count: potionCount(c), qkey: key,
      // 즉시형은 '지속·누적' 이라는 개념이 없다 — 지속형 문구를 그대로 쓰면 거짓말이 된다
      desc: c.inst
        ? `클릭하면 사용 — ${potionEffectText(c)}\n먹는 즉시 한 번 일어납니다 · 보유 최대 ${tval(c, 'max')}개`
        : `클릭하면 복용 — 1개당 ${tval(c, 'dur')}초 · ${potionEffectText(c)}`
          + `\n최대 ${tval(c, 'stack')}개 누적(${Math.round(tval(c, 'dur') * tval(c, 'stack') / 60)}분) · 보유 최대 ${tval(c, 'max')}개`,
      use: () => useTimedItem(key),
    });
  }
  /* 가방에 든 장착 아이템 — **이 판에만 있는 계통**이라 typeof 로 막는다(부모엔 bag 이 없다).
   * 같은 것은 한 칸에 겹쳐 숫자로 세고, 내 병종이 못 끼는 것은 잠가서 이유를 적는다.
   * ⚠ 못 끼는 것을 숨기지 않는 이유: 숨기면 "주웠다는데 어디 갔지"가 되고, 그건 팔 물건이다. */
  if (typeof bag === 'object' && typeof ITEM_BY_ID === 'object') {
    for (const id of Object.keys(bag)) {
      const d = ITEM_BY_ID[id];
      if (!d || !(bag[id] > 0)) continue;
      if ((player.weaponItem && player.weaponItem.id === id)
          || (player.shieldItem && player.shieldItem.id === id)
          || (player.helmItem && player.helmItem.id === id)
          || (player.armorItem && player.armorItem.id === id)
          || (player.trinketItem1 && player.trinketItem1.id === id)
          || (player.trinketItem2 && player.trinketItem2.id === id)) continue; // 장착품과 가방 복사본은 위 장착 칸에서 합산
      const ok = typeof itemUsable === 'function' ? itemUsable(d, player.type) : true;
      const why = ok ? '' : (typeof itemWhyNot === 'function' ? itemWhyNot(d, player.type) : '착용 불가');
      const price = typeof itemSellPrice === 'function' ? itemSellPrice(d) : 0;
      list.push({
        icon: d.icon || '💠', png: (typeof itemPngPath === 'function' ? itemPngPath(d) : d.png) || '',
        name: d.name, kind: ok ? '가방' : why, itemId: id, count: bag[id], locked: !ok,
        desc: ((typeof itemStatText === 'function' && itemStatText(d.stats)) || '')
          + (ok ? '\n더블클릭하면 장착합니다' : `\n${why} — 낄 수 없습니다 (상점에 팔 수 있습니다)`)
          + (price ? `\n상점 매입가 ${price}냥` : ''),
        use: ok && typeof equipFromBag === 'function' ? (() => equipFromBag(id)) : null,
      });
    }
  }
  if (typeof farmingInventoryItems === 'function') list.push(...farmingInventoryItems());
  return list;
}
let invSig = ''; // 마지막으로 그린 인벤 내용 — 안 바뀌었으면 DOM 을 다시 쓰지 않는다
/** 그림이 아직 없거나 경로가 잘못돼도 깨진 아이콘 대신 원래 이모지를 남긴다. */
function wireItemImageFallback(im, icon, className) {
  im.addEventListener('error', () => {
    const fallback = document.createElement('span');
    fallback.className = `${className} item-image-fallback`;
    fallback.style.setProperty('--item-fallback-icon', JSON.stringify(icon || '🧪'));
    fallback.setAttribute('aria-label', '아이템 그림 없음');
    im.replaceWith(fallback);
  }, { once: true });
}
function renderInventory() {
  const grid = document.getElementById('inv-grid');
  if (!grid) return;
  const list = inventoryItems();
  const pulseItem = typeof tutorialModeActive === 'function' && tutorialModeActive() && tutorialState && tutorialState.guide
    ? tutorialState.guide.item : null;
  const sig = `guide:${pulseItem || ''}|` + list.map(i => `${i.icon}${i.png || ''}${i.name}${i.count || ''}${i.locked ? 'L' : ''}${i.equipped ? 'E' : ''}`).join('|');
  // 장착창(강남 전용 doll.js)은 제 서명으로 스스로 건너뛰므로 가방 서명의 이른 반환보다 먼저 부른다
  if (typeof renderDoll === 'function') renderDoll();
  if (sig === invSig && grid.children.length === INV_SLOTS) return;
  invSig = sig;
  grid.innerHTML = '';
  for (let i = 0; i < INV_SLOTS; i++) {
    const slot = document.createElement('div');
    slot.className = 'inv-slot';
    const it = list[i];
    if (it) {
      slot.classList.add('filled');
      if (it.use) slot.classList.add('usable');
      if (it.locked) slot.classList.add('locked');       // 병종이 못 끼는 것 — 회색 + 자물쇠
      if (it.equipped) slot.classList.add('equipped');   // 지금 끼고 있는 것 — 테두리로 구분
      const pulseKey = it.itemId || it.qkey;
      if (pulseKey && typeof tutorialPulseItem === 'function' && tutorialPulseItem(pulseKey)) slot.classList.add('tutorial-pulse');
      /* 빠른칸으로 끌어다 놓기 — 먹는 것(qkey 가 있는 줄)만 끌린다. 무기·유니크는 안 끌린다
       * (빠른칸은 '쓰는 것' 자리라 장착품을 올리면 눌렀을 때 할 일이 없다).
       * ⚠ 빠른칸이 없는 판(부모)에서는 qkey 가 애초에 안 붙어 이 블록이 조용히 넘어간다. */
      if (it.qkey) {
        slot.draggable = true;
        slot.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', it.qkey);
          e.dataTransfer.effectAllowed = 'move';
        });
      }
      slot.title = `${it.name} (${it.kind})\n${it.desc}`;
      /* 그림이 있으면 그림칸, 없으면 글자칸. 경로는 우리 표에서만 오므로 src 로 안전하다
       * (사용자 입력이 아니다 — 헌법 5조는 유저 입력 표시에 걸리는 규칙). */
      if (it.sprite) {
        const sp = document.createElement('span');
        sp.className = 'inv-icon inv-material-sprite';
        sp.style.setProperty('--farming-x', `${it.sprite.col * 50}%`);
        sp.style.setProperty('--farming-y', `${it.sprite.row * 50}%`);
        sp.setAttribute('role', 'img'); sp.setAttribute('aria-label', it.name);
        slot.appendChild(sp);
      } else if (it.png) {
        const im = document.createElement('img');
        im.className = 'inv-icon inv-png'; im.src = it.png; im.alt = it.name;
        wireItemImageFallback(im, it.icon, 'inv-icon');
        slot.appendChild(im);
      } else {
        const ic = document.createElement('span');
        ic.className = 'inv-icon'; ic.textContent = it.icon;
        slot.appendChild(ic);
      }
      if (it.count > 1) {
        const c = document.createElement('span');
        c.className = 'inv-count'; c.textContent = it.count;
        slot.appendChild(c);
      }
      slot.addEventListener('click', () => {
        const detail = document.getElementById('inv-detail');
        if (detail) detail.textContent = `${it.name} · ${it.kind} — ${String(it.desc || '').replace(/\n/g, ' · ')}`;
      });
      if (it.use) slot.addEventListener('dblclick', () => {
        const before = it.qkey && TIMED_ITEMS[it.qkey] ? potionCount(TIMED_ITEMS[it.qkey]) : null;
        it.use();
        const used = before === null || potionCount(TIMED_ITEMS[it.qkey]) < before;
        if (used && typeof tutorialNoteAction === 'function') tutorialNoteAction(it.itemId ? 'equip' : 'quick', it.itemId || it.qkey);
      });
    }
    grid.appendChild(slot);
  }
  const cnt = document.getElementById('inv-count');
  if (cnt) cnt.textContent = `${list.length} / ${INV_SLOTS}`;
}

/* ==================== 통합 정보 패널 ====================
 * 舊 HUD·로그·부대정보·서열 네 창이 여기로 합쳐졌다(2026-08-06).
 * 상시 띠 아래 [인벤토리][전투력][전황] 본문은 항상 펼쳐 두고 탭 내용만 바꾼다.
 * ⚠ 그림(액자)은 CSS 변수가 갖는다. 여기서 이미지 경로를 다루지 말 것 —
 *   에셋 교체가 style.css 네 줄로 끝나야 한다는 것이 이 설계의 계약이다. */
let panelTab = 'unit';   // 마지막으로 본 탭

function setPanelTab(tab) {
  panelTab = tab;
  document.querySelectorAll('.ptab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.ptab-page').forEach(p => p.classList.toggle('on', p.dataset.page === tab));
  if (tab === 'unit') {
    renderUnitInfo(true); renderInventory();
    if (typeof tutorialNoteAction === 'function') tutorialNoteAction('bag', 'unit');
  }
  if (tab === 'power') renderPower();
}
/* ⚡ 전투력 탭 — 계산은 강남 전용 js/power.js 가 한다(부모판엔 없으므로 typeof 로 막는다).
 * 이 파일은 **그리기만** 한다: 공식이 두 곳에 있으면 반드시 한쪽이 낡는다. */
let powerSig = ''; // 마지막으로 그린 전투력 내용 — 안 바뀌었으면 DOM 을 다시 쓰지 않는다
function renderPower() {
  const el = document.getElementById('power-body');
  if (!el) return;
  if (typeof powerReport !== 'function') { el.textContent = ''; return; }
  const r = powerReport();
  if (!r) { el.textContent = '부대가 없습니다'; powerSig = ''; return; }
  const rel = typeof powerRelative === 'function' ? powerRelative() : null;
  const mul = (n) => '×' + (Math.round(n * 100) / 100);
  /* ⚠ 이 함수는 이제 **매 틱** 불린다(updateHUD). 육포·인삼처럼 시간이 지나면 꺼지는 것까지
   *   숫자에 실려야 하기 때문이다 — 예전엔 탭을 여는 순간(setPanelTab)에만 그려서
   *   육포를 먹어도 전투력이 그대로였다(2026-08-08 사용자 보고).
   *   대신 값이 안 바뀐 프레임에는 innerHTML 을 건드리지 않는다(인벤·부대정보와 같은 서명 방식). */
  const sig = JSON.stringify([r.power, r.troops, r.rows.map(x => x.mul),
    r.sources.map(s => s.icon + s.name + (s.bad ? '!' : '')), rel && rel.ratio, rel && rel.n]);
  if (sig === powerSig) return;
  powerSig = sig;
  el.innerHTML =
    `<div class="power-big"><span class="power-num">${r.power.toLocaleString()}</span>` +
    `<span class="power-unit">전투력</span></div>` +
    (rel && rel.ratio
      ? `<div class="power-rel ${rel.ratio >= 1 ? 'up' : 'down'}">적 야전 부대 중앙값의 <b>${(Math.round(rel.ratio * 10) / 10)}배</b>` +
        ` <span class="tiny">(기준 ${rel.mid.toLocaleString()} · ${rel.n}부대)</span></div>`
      : '') +
    `<div class="power-rows">` +
      `<div class="power-row"><span>👥 병력</span><b>${r.troops.toLocaleString()}명</b></div>` +
      r.rows.map(x => `<div class="power-row"><span>${x.icon} ${x.name}</span><b>${mul(x.mul)}</b></div>`).join('') +
    `</div>` +
    `<div class="power-src">` +
      (r.sources.length
        ? r.sources.map(s => `<span class="pchip${s.bad ? ' bad' : ''}">${s.icon} ${s.name}</span>`).join('')
        : `<span class="tiny">아직 붙은 것이 없습니다 — 무기를 사고 성에 머물면 오릅니다</span>`) +
    `</div>` +
    `<div class="tiny">공격·방어·치명타·공격속도는 <b>곱해진다</b> — 한쪽만 올리는 것보다 고루 올리는 편이 크게 오른다.</div>`;
}
function openPanel(tab) {
  if (!document.getElementById('panel-body')) return;
  setPanelTab(tab || panelTab);
  try { localStorage.setItem('panelTab', panelTab); } catch (e) {}
}

/* ---------- [부대] 탭 본문 ----------
 * ⚠ 매 프레임 불린다. 내용이 그대로면 innerHTML 을 건드리지 않는다. */
let unitSig = '';
function renderUnitInfo(force) {
  const el = document.getElementById('info-body');
  if (!el || !player) return;
  const nr = nextRank();
  const remain = nr ? Math.max(0, nr.need - wins) : null;
  const weaponText = player.weaponItem
    ? `${player.weaponItem.name}(${itemTierLabel(player.weaponItem)} · ${itemStatText(player.weaponItem.stats) || '수치 없음'})`
    : player.weaponTier >= 1 && player.weaponTierEquipped !== false
      ? `${weaponNameOf(player.weaponTier, player.type)}(${player.weaponTier}등급 ${pctUp(player.weapon.atk)})`
      : '맨손';
  const html = `
    <p><b>${player.rank}</b> · ${player.mounted ? '🐎' : ''}${TYPES[player.type].icon} ${player.typeName}${player.mounted ? ' <span class="elite-tag">기병</span>' : player.elite ? ' <span class="elite-tag">특임</span>' : ''}</p>
    <p>병력 ${Math.max(0, player.troops)} / ${player.maxTroops}
       (부상 ${Math.floor(player.injured)} · 영구손실 ${Math.round(player.permaLost)})</p>
    <p>${player.gold}냥 · ${weaponText}${player.mounted ? ` · 기병(이동 ×${MOUNT_SPEED_MUL.toFixed(2).replace(/0$/, '')}·공 +${pctOf(MOUNT_ATK_BONUS)})` : ''}</p>
    <p>${nr ? `다음 승급 [${nr.elite ? TYPES[player.type].eliteName + ' 전직' : nr.name}]까지 <b>전과 ${meritText(remain)}</b> 남음`
        : player.elite && !player.mounted ? '🐎 기마훈련소에서 기병 전직 가능' : '최고 계급 달성 🏆'}</p>`;
  if (!force && html === unitSig) return;
  unitSig = html;
  el.innerHTML = html;
}

/* ---------- 로그 티커 ----------
 * log() 가 부른다. ⚔전투·🏆승리만 띠에 흘린다 — 로그 호출부가 136곳이라
 * 전부 흘리면 ×20 배속에서 글자가 스쳐 지나가 읽을 수 없다. */
/* 알림 띠 — **성 공격만** 흐른다(2026-08-07 사용자 결정).
 * 전에는 교전(t-battle)·승리(t-win)까지 흘렸는데, 로그를 부르는 곳이 140곳이라
 * ×20 배속에서는 읽기 전에 지나갔다. 지나간 줄을 모아 두던 [기록] 탭도 같이 없앴다
 * (60줄이 쌓여도 정보가 아니었다 — 그 자리는 이제 ⚡전투력이다).
 * ⚠ 여기를 다시 넓히지 말 것. 기준이 하나(성)여야 띠가 신호로 남는다. */
function tickerPush(msg, cls) {
  if (cls !== 't-siege') return;
  if (typeof siegeAlertPush === 'function') siegeAlertPush(msg);
  const t = document.getElementById('ticker-line');
  if (!t) return;
  t.textContent = msg;
  t.className = cls;
  t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); // 애니메이션 재시작
}

/* 패널 조작 배선 — app.js 의 initUI 에서 한 번 부른다 */
function initPanel() {
  document.querySelectorAll('.ptab').forEach(b => {
    b.addEventListener('click', () => openPanel(b.dataset.tab));
  });
  /* 2026-08-25 — 지도 마커에서 장착창으로 옮긴 전직 버튼에 클릭을 한 번 배선한다. */
  document.querySelectorAll('#panel-body .stable-advance-btn').forEach(btn => {
    btn.addEventListener('click', ev => {
      ev.stopPropagation();
      if (player && typeof player.cavalryAdvance === 'function') player.cavalryAdvance();
    });
  });
  try {
    const saved = localStorage.getItem('panelTab');
    // 아는 탭 이름만 받는다 — 낯선 값이 들어오면(옛 버전·오타) 어느 탭도 active 가 안 돼
    // 패널을 열어도 본문이 빈 채로 남는다
    // ⚠ 'log' 는 2026-08-07 에 없어졌다 — 옛 저장값이 남아 있어도 빈 탭이 열리지 않게 뺀다
    if (saved && ['unit', 'war', 'power'].includes(saved)) panelTab = saved;
  } catch (e) {}
  openPanel(panelTab);
  document.addEventListener('keydown', playerHotkey);
}

/* 본게임 조작의 정본. 튜토리얼은 성공한 조작을 콜백으로 관찰만 한다. */
function playerHotkey(e) {
  if (typeof player === 'undefined' || !player || e.ctrlKey || e.altKey || e.metaKey) return;
  if (typeof gameplayInputBlocked === 'function' && gameplayInputBlocked()) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
  const skillNo = ({ Digit1: 1, Numpad1: 1, Digit2: 2, Numpad2: 2,
    Digit3: 3, Numpad3: 3, Digit4: 4, Numpad4: 4 })[e.code];
  if (skillNo) {
    const use = globalThis[`usePlayerSkill${skillNo}`];
    if (typeof use !== 'function') return;
    e.preventDefault();
    use();
    return;
  }
  /* 2026-08-18 — 빠른칸은 Q/E/R/T. WASD판의 Q/E 키보드 회전은 폐기하고
   * 마우스 드래그 회전만 남겨 두 입력이 한 키를 함께 먹지 않게 한다. */
  const idx = ({ KeyQ: 0, KeyE: 1, KeyR: 2, KeyT: 3 })[e.code];
  if (!Number.isInteger(idx) || typeof quickBar === 'undefined' || typeof TIMED_ITEMS === 'undefined') return;
  const slot = (typeof QUICK_ITEM_START === 'number' ? QUICK_ITEM_START : 4) + idx;
  if (!quickBar[slot] || !TIMED_ITEMS[quickBar[slot]] || typeof useTimedItem !== 'function') return;
  e.preventDefault();
  const key = quickBar[slot];
  const before = typeof potionCount === 'function' ? potionCount(TIMED_ITEMS[key]) : null;
  useTimedItem(key);
  if (before !== null && typeof potionCount === 'function' && potionCount(TIMED_ITEMS[key]) < before
      && typeof tutorialNoteAction === 'function') tutorialNoteAction('quick', key);
}
