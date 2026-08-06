/* ===================================================================
 * 서울 점령전 — hud.js (5/10): HUD·금(addGold)·인삼/홍삼/육포(TIMED_ITEMS)·인벤토리·부대 정보창
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → mob → sites → app
 * =================================================================== */
'use strict';

/* ==================== HUD ==================== */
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
  btn.textContent = heal < 1 ? '🏥 탕약 (부상 없음)'
    : player.gold < cost ? `🏥 탕약 ${cost}냥 (돈 부족)`
    : `🏥 탕약 ${heal}명 · ${cost}냥`;
}
function updateHUD() {
  if (!player) return;
  const pct = Math.max(0, player.troops / player.maxTroops * 100);
  document.getElementById('hud-gauge-fill').style.width = pct + '%';
  // 공력(파란 바) — 스킬 자원. 소모처가 생기기 전까지는 가득 찬 채로 있다.
  const mpFill = document.getElementById('hud-mp-fill');
  if (mpFill) mpFill.style.width = Math.max(0, playerMp / mpMax() * 100) + '%';
  const mpTxt = document.getElementById('hud-mp');
  if (mpTxt) mpTxt.textContent = `${Math.floor(playerMp)} / ${mpMax()}`;
  // 계급 단계 — 디아블로의 레벨 자리. 계급 이름은 글자라 원 안에 안 들어간다.
  const lv = document.getElementById('prof-level');
  if (lv) lv.textContent = (player.rankIdx || 0) + 1;
  renderBuffSlots();
  const inj = Math.floor(player.injured), lost = Math.round(player.permaLost);
  if (typeof updateTonicBtn === 'function') updateTonicBtn();
  let troopsTxt = `${Math.max(0, player.troops)} / ${player.maxTroops}`;
  if (inj > 0 || lost > 0) troopsTxt += ` (부상 ${inj} · 손실 ${lost})`;
  document.getElementById('hud-troops').textContent = troopsTxt;
  document.getElementById('hud-rank').textContent = `🎖 ${player.rank}`;
  let typeTxt = `${player.mounted ? '🐎' : ''}${TYPES[player.type].icon} ${player.typeName}`;
  if (player.mounted) typeTxt += ' 🐎5배·+30%';
  if (player.weaponTier > 1) typeTxt += ` ⚔${pctUp(player.weapon.atk)}`;
  /* ⚠ 여기 숫자를 글자로 박지 말 것. 2026-08-05 건물 연구로 값이 3~7.5% 로 바뀌었는데
   *   칩은 옛 '+30%'·'+10%' 를 그대로 말하고 있었다 — 밸런스를 잘못 읽게 하는 종류다.
   *   조건도 buffOn 으로 통일한다(옛 조건은 지속형 전용이라 범위·영구형에선 안 떴다). */
  if (player.buffOn('train')) typeTxt += ` 🛡+${pctOf(bVal('train', 'stamina'))}`
    + ` ⚔+${pctOf(bVal('train', 'combat'))} 💥+${(bVal('train', 'tactics') * 100).toFixed(0)}%p`;
  if (player.clinicOn) typeTxt += ` 🏥+${pctOf(bVal('clinic', 'book'))}`;
  if (player.medOn) typeTxt += ` 🎒+${Math.round(MED_BONUS * 100)}%`;
  if (player.villageOn) typeTxt += ` 🏯+${Math.round(TUNE.VILLAGE_BUFF_BONUS * 100)}% ${Math.ceil((player.villageUntil - gameTime) / 60)}분`;
  if (player.villageDebuffOn) typeTxt += ` ⚠-${Math.round(TUNE.VILLAGE_DEBUFF * 100)}% ${Math.ceil((player.villageDebuffUntil - gameTime) / 60)}분`;
  // 병참 칩 — 조건이 buffUntil(지속형 전용)이라 범위·영구형에선 켜져 있어도 안 떴다.
  if (player.buffOn('depot')) typeTxt += ` ⚡×${bVal('depot', 'supply')}`
    + (player.buffUntil ? ` ${Math.ceil((player.buffUntil - gameTime) / 60)}분` : '');
  if (player.horseCharge) typeTxt += ' 🐴';
  if (ginsengUntil) typeTxt += ` 🌿배속×${TUNE.GINSENG_TIMESCALE} ${Math.ceil((ginsengUntil - Date.now()) / 1000)}초`;
  if (player.state === 'ferry') typeTxt += ' ⛵승선중';
  document.getElementById('hud-type').textContent = typeTxt;
  document.getElementById('hud-gold').textContent = player.gold;
  // 후퇴 버튼: 교전 중 + 후퇴 비용 보유 시 활성화
  const rbtn = document.getElementById('retreat-btn');
  if (rbtn) rbtn.disabled = player.state !== 'battle' || player.gold < TUNE.RETREAT_COST;
  // 먹는 아이템 단축창: 보유 수 표시, 0이면 비활성 + 남은 효과 시간 요약
  const gbtn = document.getElementById('ginseng-btn');
  if (gbtn) {
    gbtn.textContent = `🌿 인삼 ${player.ginseng || 0}`;
    gbtn.disabled = !(player.ginseng > 0) || player.state === 'dead';
    gbtn.classList.toggle('on', !!ginsengUntil);
  }
  const quick = [];
  if (ginsengUntil) quick.push(`🌿×${TUNE.GINSENG_TIMESCALE} ${Math.ceil((ginsengUntil - Date.now()) / 1000)}초`);
  for (const [key, c] of Object.entries(TIMED_ITEMS)) {
    const btn = document.getElementById(key === 'red' ? 'q-red' : 'q-jerky');
    const remain = timedRemainMs(key);
    if (btn) {
      btn.textContent = `${c.icon} ${c.name} ${player[c.field] || 0}`;
      btn.disabled = !(player[c.field] > 0) || player.state === 'dead';
      btn.classList.toggle('on', remain > 0);
    }
    if (remain > 0) quick.push(`${c.icon}${c.axis}×${TUNE[c.mul]} ${Math.ceil(remain / 1000)}초`);
  }
  const qb = document.getElementById('quick-buffs');
  if (qb) qb.textContent = quick.length ? quick.join(' · ') : '(클릭해 복용 — 배속/이동속도/공격속도는 각각 별개)';
  // 펼쳐진 탭만 갱신한다. 접혀 있으면 아무것도 안 그린다 — 안 보이는 DOM 을 매 프레임
  // 쓰는 것이 2026-08-05 감사에서 잡힌 종류의 낭비다(점령 라벨 건과 같은 교훈).
  if (panelTab === 'unit' && panelOpen()) { renderUnitInfo(); renderInventory(); }
}

/* ==================== 공력 (스킬 자원 · 프로필의 파란 바) ====================
 * 스킬 시스템이 오면 **여기 말고 spendMp() 를 부르면 된다** — 바·수치·상한은 이미 붙어 있다.
 * 지금은 소모처가 없어 늘 가득 찬다. 미완이 아니라 예정된 상태다(사용자 결정 2026-08-06). */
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
      if (redUntil > Date.now()) s.push(`🫚 이동 ×${TUNE.REDGINSENG_MOVE_MUL} ${Math.ceil((redUntil - Date.now()) / 1000)}초`);
      if (ginsengUntil) s.push(`🌿 배속 ×${TUNE.GINSENG_TIMESCALE} ${Math.ceil((ginsengUntil - Date.now()) / 1000)}초`);
      if (player && player.mounted) s.push('🐎 기병 이동 5배');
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
      if (player && player.clinicOn) s.push(`🏥 치료소 +${pctOf(bVal('clinic', 'book'))}`);
      if (player && player.medOn) s.push(`🎒 봇짐 +${Math.round(MED_BONUS * 100)}%`);
      if (player && player.villageDebuffOn) s.push(`⚠ 적진 -${Math.round(TUNE.VILLAGE_DEBUFF * 100)}%`);
      return s;
    },
  },
  {
    key: 'crit', icon: '💥', name: '치명',
    sources: () => {
      const s = [];
      if (player && player.buffOn('train')) s.push(`🏫 진법훈련 +${(bVal('train', 'tactics') * 100).toFixed(0)}%p`);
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

/* ---------- 인삼(🌿): 배속 부스트 (최대 GINSENG_STACK_MAX개 누적) ---------- */
function setSpeed(s) {
  timescale = s;
  document.querySelectorAll('.speed-btn').forEach(x => x.classList.toggle('active', +x.dataset.s === s));
  updateTonicBtn();
}
function ginsengCapMs() { return TUNE.GINSENG_DURATION * TUNE.GINSENG_STACK_MAX * 1000; }
function useGinseng() {
  if (!player || !(player.ginseng > 0) || player.state === 'dead') return;
  const now = Date.now();
  const remain = ginsengUntil > now ? ginsengUntil - now : 0;
  const cap = ginsengCapMs();
  // 누적 상한(5분)에 닿았으면 복용하지 않는다 — 인삼이 그냥 소모되는 낭비 방지.
  // 1초 여유: 직전 복용으로 remain이 cap에 딱 찼어도 경과 밀리초 때문에 통과하던 문제 방지
  if (remain >= cap - 1000) {
    log(`🌿 인삼 효과가 이미 최대 누적(${TUNE.GINSENG_STACK_MAX}개 · ${Math.round(cap / 60000)}분)입니다`, 't-info');
    return;
  }
  player.ginseng--;
  if (!ginsengUntil) ginsengPrevSpeed = timescale; // 첫 복용분만 원래 배속 기억(추가 복용은 시간 누적)
  ginsengUntil = now + Math.min(cap, remain + TUNE.GINSENG_DURATION * 1000);
  setSpeed(TUNE.GINSENG_TIMESCALE);
  const left = Math.ceil((ginsengUntil - now) / 1000);
  floatText(player.pos, `🌿 인삼! 배속 ×${TUNE.GINSENG_TIMESCALE}`, true);
  log(`🌿 인삼 복용! 배속 ×${TUNE.GINSENG_TIMESCALE} — 남은 효과 ${left}초 (보유 ${player.ginseng}개)`, 't-win');
  updateHUD(); renderInventory();
}
function tickGinseng() {
  if (!ginsengUntil || Date.now() < ginsengUntil) return;
  ginsengUntil = 0;
  setSpeed(ginsengPrevSpeed);
  log(`🌿 인삼 효과 종료 — 배속 ×${ginsengPrevSpeed} 복귀`, 't-info');
  updateHUD();
}

/* ---------- 홍삼(🫚 이동속도) · 육포(🥓 공격속도) ----------
 * 인삼과 같은 '누적형 소모품'이지만 올리는 축이 다르다(배속/이동속도/공격속도).
 * 새 소모품을 추가할 때는 이 표에 한 줄만 넣으면 인벤토리·단축창·툴팁이 자동으로 따라온다. */
const TIMED_ITEMS = {
  red: {
    icon: '🫚', name: '홍삼', field: 'redGinseng', axis: '이동속도',
    mul: 'REDGINSENG_MOVE_MUL', dur: 'REDGINSENG_DURATION', stack: 'REDGINSENG_STACK_MAX', max: 'REDGINSENG_MAX',
    get: () => redUntil, set: v => { redUntil = v; },
  },
  jerky: {
    icon: '🥓', name: '육포', field: 'jerky', axis: '공격속도',
    mul: 'JERKY_ATK_SPEED', dur: 'JERKY_DURATION', stack: 'JERKY_STACK_MAX', max: 'JERKY_MAX',
    get: () => jerkyUntil, set: v => { jerkyUntil = v; },
  },
};
function timedRemainMs(key) {
  const c = TIMED_ITEMS[key], now = Date.now();
  return c.get() > now ? c.get() - now : 0;
}
function useTimedItem(key) {
  const c = TIMED_ITEMS[key];
  if (!player || !(player[c.field] > 0) || player.state === 'dead') return;
  const cap = TUNE[c.dur] * TUNE[c.stack] * 1000;
  const remain = timedRemainMs(key);
  // 누적 상한이면 복용하지 않는다 — 아이템이 그냥 소모되는 낭비 방지 (인삼과 동일 규칙)
  if (remain >= cap - 1000) {
    log(`${c.icon} ${c.name} 효과가 이미 최대 누적(${TUNE[c.stack]}개 · ${Math.round(cap / 60000)}분)입니다`, 't-info');
    return;
  }
  player[c.field]--;
  c.set(Date.now() + Math.min(cap, remain + TUNE[c.dur] * 1000));
  const left = Math.ceil(timedRemainMs(key) / 1000);
  floatText(player.pos, `${c.icon} ${c.name}! ${c.axis} ×${TUNE[c.mul]}`, true);
  log(`${c.icon} ${c.name} 복용! ${c.axis} ×${TUNE[c.mul]} — 남은 효과 ${left}초 (보유 ${player[c.field]}개)`, 't-win');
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
  const before = player[c.field] || 0;
  player[c.field] = Math.min(TUNE[c.max], before + n);
  return player[c.field] - before;
}

/* ---------- 인벤토리 (부대 정보창 하단 10칸) ----------
 * 슬롯 구성: 무기 · 갑옷(추후) · 버프템(인삼). 소모품은 클릭하면 사용된다. */
const INV_SLOTS = 10;
function inventoryItems() {
  if (!player) return [];
  const list = [];
  // 무기는 1등급(연습용)부터 항상 들고 있으므로 무조건 노출된다
  list.push({
    icon: WEAPON_ICON[player.type], name: player.weaponName, kind: '무기',
    desc: `${player.weaponTier}등급 / ${WEAPON_MAX_TIER}등급 · 공격 ${pctUp(player.weapon.atk)}`
      + (player.weaponTier < WEAPON_MAX_TIER ? `\n다음 등급: ${weaponNameOf(player.weaponTier + 1, player.type)}` : '\n최고 등급'),
  });
  if (player.armor) list.push({ icon: '🛡', name: player.armor.name, kind: '갑옷', desc: player.armor.desc || '' });
  if (player.unique) list.push({ icon: player.unique.icon || '💠', name: player.unique.name, kind: '유니크', desc: player.unique.desc || '' });
  if (player.ginseng > 0) {
    list.push({
      icon: '🌿', name: '인삼', kind: '버프템', count: player.ginseng,
      desc: `클릭하면 복용 — 1개당 ${TUNE.GINSENG_DURATION}초 · 배속 ×${TUNE.GINSENG_TIMESCALE}`
        + `\n최대 ${TUNE.GINSENG_STACK_MAX}개 누적(${Math.round(TUNE.GINSENG_DURATION * TUNE.GINSENG_STACK_MAX / 60)}분) · 보유 최대 ${TUNE.GINSENG_MAX}개`,
      use: useGinseng,
    });
  }
  // 홍삼·육포 (표에 등록된 순서대로 자동 노출)
  for (const [key, c] of Object.entries(TIMED_ITEMS)) {
    if (!(player[c.field] > 0)) continue;
    list.push({
      icon: c.icon, name: c.name, kind: '버프템', count: player[c.field],
      desc: `클릭하면 복용 — 1개당 ${TUNE[c.dur]}초 · ${c.axis} ×${TUNE[c.mul]}`
        + `\n최대 ${TUNE[c.stack]}개 누적(${Math.round(TUNE[c.dur] * TUNE[c.stack] / 60)}분) · 보유 최대 ${TUNE[c.max]}개`,
      use: () => useTimedItem(key),
    });
  }
  return list;
}
let invSig = ''; // 마지막으로 그린 인벤 내용 — 안 바뀌었으면 DOM 을 다시 쓰지 않는다
function renderInventory() {
  const grid = document.getElementById('inv-grid');
  if (!grid) return;
  const list = inventoryItems();
  const sig = list.map(i => `${i.icon}${i.name}${i.count || ''}`).join('|');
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
      slot.title = `${it.name} (${it.kind})\n${it.desc}`;
      const ic = document.createElement('span');
      ic.className = 'inv-icon'; ic.textContent = it.icon;
      slot.appendChild(ic);
      if (it.count > 1) {
        const c = document.createElement('span');
        c.className = 'inv-count'; c.textContent = it.count;
        slot.appendChild(c);
      }
      if (it.use) slot.addEventListener('click', () => it.use());
    }
    grid.appendChild(slot);
  }
  const cnt = document.getElementById('inv-count');
  if (cnt) cnt.textContent = `${list.length} / ${INV_SLOTS}`;
}

/* ==================== 통합 정보 패널 ====================
 * 舊 HUD·로그·부대정보·서열 네 창이 여기로 합쳐졌다(2026-08-06).
 * 구조는 2층이다 — 상시 띠는 절대 안 접히고, 탭 본문만 접힌다.
 *   [부대] 무기·부상·승급·인벤   [전황] 4국 서열   [기록] 로그 전문
 * ⚠ 그림(액자)은 CSS 변수가 갖는다. 여기서 이미지 경로를 다루지 말 것 —
 *   에셋 교체가 style.css 네 줄로 끝나야 한다는 것이 이 설계의 계약이다. */
let panelTab = 'unit';   // 마지막으로 본 탭
let logUnread = 0;       // [기록] 을 안 보는 동안 쌓인 줄 수

function panelOpen() {
  const body = document.getElementById('panel-body');
  return !!body && !body.classList.contains('collapsed');
}
function setPanelTab(tab) {
  panelTab = tab;
  document.querySelectorAll('.ptab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.ptab-page').forEach(p => p.classList.toggle('on', p.dataset.page === tab));
  if (tab === 'unit') { renderUnitInfo(true); renderInventory(); }
  if (tab === 'log') {
    clearLogBadge();
    // 숨겨진 동안 쌓인 줄은 스크롤이 0 에 머문다(display:none 이면 scrollHeight 가 0 이라
    // log() 의 자동 스크롤이 헛돈다) — 여는 순간 맨 아래(최신)로 내린다. 감사 2026-08-06.
    const lg = document.getElementById('log');
    if (lg) lg.scrollTop = lg.scrollHeight;
  }
}
function openPanel(tab) {
  const body = document.getElementById('panel-body');
  if (!body) return;
  body.classList.remove('collapsed');
  document.getElementById('panel-toggle').textContent = '▴';
  setPanelTab(tab || panelTab);
  try { localStorage.setItem('panelTab', panelTab); } catch (e) {}
}
function collapsePanel() {
  const body = document.getElementById('panel-body');
  if (!body) return;
  body.classList.add('collapsed');
  document.getElementById('panel-toggle').textContent = '▾';
}
/* 같은 탭을 다시 누르면 접힌다 — 열기와 닫기가 같은 버튼이라 손이 헤매지 않는다 */
function togglePanel(tab) {
  if (panelOpen() && panelTab === tab) collapsePanel();
  else openPanel(tab);
}

/* ---------- [부대] 탭 본문 ----------
 * ⚠ 매 프레임 불린다. 내용이 그대로면 innerHTML 을 건드리지 않는다. */
let unitSig = '';
function renderUnitInfo(force) {
  const el = document.getElementById('info-body');
  if (!el || !player) return;
  const nr = nextRank();
  const remain = nr ? Math.max(0, nr.need - wins) : null;
  const html = `
    <p><b>🎖 ${player.rank}</b> · ${player.mounted ? '🐎' : ''}${TYPES[player.type].icon} ${player.typeName}${player.mounted ? ' <span class="elite-tag">기병</span>' : player.elite ? ' <span class="elite-tag">특임</span>' : ''}</p>
    <p>병력 ${Math.max(0, player.troops)} / ${player.maxTroops}
       (부상 ${Math.floor(player.injured)} · 영구손실 ${Math.round(player.permaLost)})</p>
    <p>💰 ${player.gold}냥 · ${player.weaponName}(${player.weaponTier}등급 ${pctUp(player.weapon.atk)})${player.mounted ? ' · 기병(이동5배·공+30%)' : ''}</p>
    <p>${nr ? `다음 승급 [${nr.elite ? TYPES[player.type].eliteName + ' 전직' : nr.name}]까지 <b>${remain}부대</b> 남음`
        : player.elite && !player.mounted ? '🐎 기마훈련소에서 기병 전직 가능' : '최고 계급 달성 🏆'}</p>`;
  if (!force && html === unitSig) return;
  unitSig = html;
  el.innerHTML = html;
}

/* ---------- 로그 티커 ----------
 * log() 가 부른다. ⚔전투·🏆승리만 띠에 흘린다 — 로그 호출부가 136곳이라
 * 전부 흘리면 ×20 배속에서 글자가 스쳐 지나가 읽을 수 없다. */
function tickerPush(msg, cls) {
  if (cls === 't-battle' || cls === 't-win') {
    const t = document.getElementById('ticker-line');
    if (t) {
      t.textContent = msg;
      t.className = cls;
      t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); // 애니메이션 재시작
    }
  }
  if (panelOpen() && panelTab === 'log') return; // 보고 있으면 배지 안 올린다
  logUnread++;
  const b = document.getElementById('log-badge');
  if (b) { b.textContent = logUnread > 99 ? '99+' : logUnread; b.classList.remove('hidden'); }
}
function clearLogBadge() {
  logUnread = 0;
  const b = document.getElementById('log-badge');
  if (b) b.classList.add('hidden');
}

/* 패널 조작 배선 — app.js 의 initUI 에서 한 번 부른다 */
function initPanel() {
  document.querySelectorAll('.ptab').forEach(b => {
    b.addEventListener('click', () => togglePanel(b.dataset.tab));
  });
  const tg = document.getElementById('panel-toggle');
  if (tg) tg.addEventListener('click', () => (panelOpen() ? collapsePanel() : openPanel()));
  try {
    const saved = localStorage.getItem('panelTab');
    // 아는 탭 이름만 받는다 — 낯선 값이 들어오면(옛 버전·오타) 어느 탭도 active 가 안 돼
    // 패널을 열어도 본문이 빈 채로 남는다
    if (saved && ['unit', 'war', 'log'].includes(saved)) panelTab = saved;
  } catch (e) {}
  setPanelTab(panelTab); // 접힌 채로 탭만 표시해 둔다
}
