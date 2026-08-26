/* ===================================================================
 * 빠른칸 (2026-08-08) — 강남 전용. 부모판엔 이 파일이 없다.
 *
 * 맵 상단 중앙의 8칸(4칸 × 2줄)이다. 윗줄은 스킬1·2·3·4 자동 등록,
 * 아랫줄은 인벤토리에서 **끌어다 놓는** Q/E/R/T 아이템 칸이다. 빈 칸은 빈 액자로
 * 남는다 — 칸 수가 내용물에 따라 변하면 손이 기억한 자리가 바뀌기 때문이다.
 *
 * ⚠ 아이템 칸에 저장하는 것은 `TIMED_ITEMS` 의 열쇠뿐이고, 그 열쇠로 hud.js 의
 *   `useTimedItem` 을 부른다. 그래서 툴에서 물약이 몇 종 늘어나든 여기는 안 고친다.
 * ⚠ 배치는 세이브에 들어간다(`app.js` 의 `quickBar`). 안 넣으면 불러올 때마다 초기화된다.
 * =================================================================== */
'use strict';

const QUICK_SKILL_SLOTS = 4;
const QUICK_ITEM_START = QUICK_SKILL_SLOTS;
const QUICK_ITEM_KEYS = ['Q', 'E', 'R', 'T'];
const QUICK_SLOTS = QUICK_SKILL_SLOTS + QUICK_ITEM_KEYS.length;
/** 윗줄은 스킬 예약칸이라 null, 아랫줄만 TIMED_ITEMS 열쇠를 저장한다. */
let quickBar = new Array(QUICK_SLOTS).fill(null);

/** 2026-08-23 — 튜토리얼에서 배운 T 공력 물약이 본게임에서도 같은 자리에 있어야 한다.
 *  R은 사용자 지시로 고급 탕약(부상병 회복)을 기본 배치한다.
 *  물약 표 전체를 자동 배치하지 않아 새 물약이 생겨도 사용자가 잡은 자리를 보존한다. */
const QUICK_DEFAULT_KEYS = ['ginseng', 'jerky', 'herbal_decoction', 'mp_potion_s'];
function quickDefaults() {
  quickBar = new Array(QUICK_SLOTS).fill(null);
  QUICK_DEFAULT_KEYS.slice(0, QUICK_ITEM_KEYS.length).forEach((k, i) => {
    if (k && typeof TIMED_ITEMS === 'object' && TIMED_ITEMS[k]) quickBar[QUICK_ITEM_START + i] = k;
  });
}
/** 세이브에서 되살린다. 옛 10칸 저장본은 유효 아이템을 순서대로 아랫줄에 이관한다. */
function quickRestore(arr) {
  quickBar = new Array(QUICK_SLOTS).fill(null);
  if (!Array.isArray(arr)) return;
  const validItem = k => k && typeof TIMED_ITEMS === 'object' && TIMED_ITEMS[k];
  const legacyInSkillRow = arr.slice(0, QUICK_ITEM_START).some(validItem);
  if (arr.length === QUICK_SLOTS && !legacyInSkillRow) {
    for (let i = QUICK_ITEM_START; i < QUICK_SLOTS; i++) {
      const k = arr[i];
      if (k && typeof TIMED_ITEMS === 'object' && TIMED_ITEMS[k]) quickBar[i] = k;
    }
    return;
  }
  const valid = arr.filter((k, i, all) => validItem(k) && all.indexOf(k) === i)
    .slice(0, QUICK_ITEM_KEYS.length);
  valid.forEach((k, i) => { quickBar[QUICK_ITEM_START + i] = k; });
}
/** 같은 것이 두 칸에 걸리지 않게 — 옮길 때는 원래 자리를 비운다(자리 맞바꿈). */
function quickPut(idx, key) {
  if (idx < QUICK_ITEM_START || idx >= QUICK_SLOTS) return;
  const from = quickBar.indexOf(key);
  if (from === idx) return;
  if (from >= 0) quickBar[from] = quickBar[idx];   // 맞바꿈 — 끌어온 자리에 원래 있던 것을 넣는다
  quickBar[idx] = key;
  renderQuick();
}

let quickSig = '';
function quickSkillState(slot) {
  const rows = [
    { name: '강타', use: 'usePlayerSkill1', remain: 'playerSkill1CooldownRemain',
      title: `크게 휘두르기 · 대상이 있으면 공격력 ×${typeof TUNE === 'object' ? (TUNE.SKILL1_DMG_MUL ?? 2.5) : 2.5}` },
    { name: '범위', use: 'usePlayerSkill2', remain: 'playerSkill2CooldownRemain',
      title: `주변 ${typeof TUNE === 'object' ? (TUNE.SKILL2_RADIUS || 60) : 60}m 모든 적 동시 타격` },
    { name: '연속기', use: 'usePlayerSkill3', remain: 'playerSkill3CooldownRemain',
      title: `${typeof TUNE === 'object' ? (TUNE.SKILL3_HITS || 2) : 2}연속 빠른 공격 · 총 피해 ×${typeof TUNE === 'object' ? (TUNE.SKILL3_DMG_MUL ?? 2.5) : 2.5}` },
    { name: '강화', use: 'usePlayerSkill4', remain: 'playerSkill4CooldownRemain',
      title: `실제 1분간 공격·방어·치명타 계열 ×${typeof TUNE === 'object' ? (TUNE.SKILL4_MUL ?? 1.5) : 1.5}` },
  ];
  const row = rows[slot];
  if (!row) return null;
  const remainFn = globalThis[row.remain];
  const cd = typeof remainFn === 'function' ? remainFn() : 0;
  const active = slot === 3 && typeof playerSkill4RemainMs === 'function'
    ? Math.ceil(playerSkill4RemainMs() / 1000) : 0;
  return { ...row, cd, active };
}

function renderQuick() {
  const grid = document.getElementById('quick-grid');
  if (!grid || typeof TIMED_ITEMS !== 'object') return;
  /* 2026-08-25 — 스킬4 강화 지속 오라. 버프 상태의 단일 출처는 playerSkill4RemainMs 이고
   * 여기는 매 틱 도는 비공유 자리라, 만료·새게임·마커 재생성 모두 다음 틱에 저절로 맞는다. */
  if (typeof playerSkill4RemainMs === 'function'
      && typeof player !== 'undefined' && player && player.el) {
    player.el.classList.toggle('skill4-on', playerSkill4RemainMs() > 0);
  }
  /* 서명 — 개수·남은시간(초)까지 넣는다. 매 프레임 불리므로 값이 그대로면 DOM 을 안 건드린다
   * (인벤토리·부대정보와 같은 방식 — 20배속에서 DOM 을 다시 쓰면 화면이 멈춘다). */
  const guidePulse = typeof tutorialPulseQuickIndex === 'function' ? tutorialPulseQuickIndex() : -1;
  const skillSig = [0, 1, 2, 3].map(i => {
    const s = quickSkillState(i);
    return `${Math.ceil(s.cd)}:${s.active}`;
  }).join('|');
  const skillType = typeof player !== 'undefined' && player
    && ['inf', 'arc', 'spear'].includes(player.type) ? player.type : 'inf';
  const sig = `type:${skillType}|guide:${guidePulse}|skills:${skillSig}|` + quickBar.map(k => {
    if (!k || !TIMED_ITEMS[k]) return '.';
    const c = TIMED_ITEMS[k];
    const n = typeof potionCount === 'function' ? potionCount(c) : 0;
    const r = typeof timedRemainMs === 'function' ? Math.ceil(timedRemainMs(k) / 1000) : 0;
    return `${k}:${n}:${r}`;
  }).join('|');
  if (sig === quickSig && grid.children.length === QUICK_SLOTS) return;
  quickSig = sig;
  grid.dataset.skillType = skillType;

  grid.innerHTML = '';
  for (let i = 0; i < QUICK_SLOTS; i++) {
    const cell = document.createElement('div');
    cell.className = 'q-slot';
    cell.dataset.idx = i;
    const skill = i < QUICK_SKILL_SLOTS ? quickSkillState(i) : null;
    const itemIdx = i - QUICK_ITEM_START;
    const key = i >= QUICK_ITEM_START ? quickBar[i] : null;
    const c = key && TIMED_ITEMS[key];
    const hotkey = i < QUICK_SKILL_SLOTS ? String(i + 1) : QUICK_ITEM_KEYS[itemIdx];
    if (hotkey) {
      const hot = document.createElement('span');
      hot.className = 'q-hotkey'; hot.textContent = hotkey;
      cell.appendChild(hot);
    }
    if (guidePulse === itemIdx && i >= QUICK_ITEM_START) {
      cell.classList.add('tutorial-pulse');
    }
    if (i < QUICK_SKILL_SLOTS) {
      cell.classList.add('skill');
      if (!skill) {
        cell.classList.add('skill-empty');
      } else {
        cell.classList.add('filled', `skill-${i + 1}`);
        if (skill.active > 0) cell.classList.add('on');
        const name = document.createElement('span');
        name.className = 'q-skill-name'; name.textContent = skill.name;
        cell.appendChild(name);
        const timer = skill.active || Math.ceil(skill.cd);
        if (timer > 0) {
          const t = document.createElement('span');
          t.className = 'q-timer'; t.textContent = timer;
          cell.appendChild(t);
        }
        cell.title = `${skill.name} — ${skill.title}\n단축키 ${i + 1}`;
        cell.addEventListener('click', () => {
          const use = globalThis[skill.use];
          if (typeof use === 'function') use();
        });
      }
    } else if (c) {
      const n = typeof potionCount === 'function' ? potionCount(c) : 0;
      const remain = typeof timedRemainMs === 'function' ? timedRemainMs(key) : 0;
      cell.classList.add('filled');
      if (remain > 0) cell.classList.add('on');       // 효과가 걸려 있는 동안 — 초록 테두리
      if (!(n > 0)) cell.classList.add('empty-stock'); // 다 떨어진 것 — 자리는 지키고 흐리게
      cell.draggable = true;
      cell.title = `${c.name} — 보유 ${n}개`
        + (remain > 0 ? `\n효과 ${Math.ceil(remain / 1000)}초 남음` : '')
        + `\n단축키 ${QUICK_ITEM_KEYS[itemIdx]}`
        + '\n클릭하면 사용 · 끌어서 자리 옮기기 · 격자 밖에 놓으면 해제';
      if (c.png) {
        const im = document.createElement('img');
        im.className = 'q-png'; im.src = c.png; im.alt = c.name;
        if (typeof wireItemImageFallback === 'function') wireItemImageFallback(im, c.icon, 'q-icon');
        cell.appendChild(im);
      } else {
        const ic = document.createElement('span');
        ic.className = 'q-icon'; ic.textContent = c.icon || '🧪';
        cell.appendChild(ic);
      }
      const cnt = document.createElement('span');
      cnt.className = 'q-count'; cnt.textContent = n;
      cell.appendChild(cnt);
      if (remain > 0) {
        const t = document.createElement('span');
        t.className = 'q-timer'; t.textContent = Math.ceil(remain / 1000);
        cell.appendChild(t);
      }
      cell.addEventListener('click', () => {
        if (typeof useTimedItem !== 'function') return;
        const before = typeof potionCount === 'function' ? potionCount(c) : 0;
        useTimedItem(key);
        if (typeof tutorialNoteAction === 'function' && typeof potionCount === 'function' && potionCount(c) < before) {
          tutorialNoteAction('quick', key);
        }
      });
      cell.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', key);
        e.dataTransfer.effectAllowed = 'move';
      });
      /* 격자 밖에 놓으면 해제(2026-08-08 리뷰) — 등록의 반대 동작이 없으면 칸이 차는 순간 갇힌다.
       * dropEffect 'none' = 어느 칸도 안 받았다(칸끼리 옮김은 'move').
       * ⚠ Esc 취소도 'none' 이라 같이 비워진다 — 구분할 신호가 없어 감수한다(다시 끌어오면 된다). */
      cell.addEventListener('dragend', (e) => {
        if (e.dataTransfer.dropEffect === 'none' && quickBar[i] === key) {
          quickBar[i] = null; renderQuick();
        }
      });
    } else {
      cell.title = '빈 칸 — 가방에서 끌어다 놓으세요';
    }
    if (i >= QUICK_ITEM_START) {
      /* 받는 쪽은 빈 칸이든 찬 칸이든 똑같이 받는다(찬 칸에 놓으면 자리 맞바꿈). */
      cell.addEventListener('dragover', (e) => { e.preventDefault(); cell.classList.add('drop'); });
      cell.addEventListener('dragleave', () => cell.classList.remove('drop'));
      cell.addEventListener('drop', (e) => {
        e.preventDefault(); cell.classList.remove('drop');
        const k = e.dataTransfer.getData('text/plain');
        if (k && TIMED_ITEMS[k]) quickPut(i, k);
      });
    }
    grid.appendChild(cell);
  }
}
