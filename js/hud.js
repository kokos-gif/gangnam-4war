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
  if (!document.getElementById('info-pop').classList.contains('hidden')) renderInventory();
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
function renderInventory() {
  const grid = document.getElementById('inv-grid');
  if (!grid) return;
  const list = inventoryItems();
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

/* ---------- 우클릭 부대 정보창 ---------- */
function toggleInfoPop(x, y) {
  const pop = document.getElementById('info-pop');
  if (!pop.classList.contains('hidden')) { pop.classList.add('hidden'); return; }
  if (!player) return;
  const nr = nextRank();
  const remain = nr ? Math.max(0, nr.need - wins) : null;
  document.getElementById('info-body').innerHTML = `
    <p><b>🎖 ${player.rank}</b> · ${player.mounted ? '🐎' : ''}${TYPES[player.type].icon} ${player.typeName}${player.mounted ? ' <span class="elite-tag">기병</span>' : player.elite ? ' <span class="elite-tag">특임</span>' : ''}</p>
    <p>병력 ${Math.max(0, player.troops)} / ${player.maxTroops}
       (부상 ${Math.floor(player.injured)} · 영구손실 ${Math.round(player.permaLost)})</p>
    <p>💰 ${player.gold}냥 · ${player.weaponName}(${player.weaponTier}등급 ${pctUp(player.weapon.atk)})${player.mounted ? ' · 기병(이동5배·공+30%)' : ''}</p>
    <p>처치(퇴각시킨) 부대: <b>${wins}</b></p>
    <p>${nr ? `다음 승급 [${nr.elite ? TYPES[player.type].eliteName + ' 전직' : nr.name}]까지 <b>${remain}부대</b> 남음`
        : player.elite && !player.mounted ? '🐎 기마훈련소에서 기병 전직 가능' : '최고 계급 달성 🏆'}</p>`;
  renderInventory();
  pop.style.left = Math.min(x, innerWidth - 300) + 'px';
  pop.style.top = Math.max(8, Math.min(y, innerHeight - 400)) + 'px'; // 인벤토리 높이만큼 여유
  pop.classList.remove('hidden');
}
