/* ===================================================================
 * 빠른칸 (2026-08-08) — 강남 전용. 부모판엔 이 파일이 없다.
 *
 * 상시 띠에 있는 10칸(5칸 × 2줄)이다. 인벤토리에서 **끌어다 놓아** 등록하고,
 * 칸을 누르면 쓴다. 빈 칸은 빈 액자로 남는다 — 칸 수가 내용물에 따라 변하면
 * 손이 기억한 자리가 매번 바뀌기 때문이다(사용자 결정).
 *
 * ⚠ 이 파일은 **무엇을 쓰는지 모른다.** 칸에 저장하는 것은 `TIMED_ITEMS` 의 열쇠뿐이고,
 *   그 열쇠로 hud.js 의 `useTimedItem` 을 부른다. 그래서 툴에서 물약이 몇 종 늘어나든
 *   여기는 한 글자도 안 고쳐도 된다.
 * ⚠ 배치는 세이브에 들어간다(`app.js` 의 `quickBar`). 안 넣으면 불러올 때마다 초기화된다.
 * =================================================================== */
'use strict';

const QUICK_SLOTS = (typeof TUNE === 'object' && TUNE.QUICK_SLOTS) || 10;
/** 칸마다 TIMED_ITEMS 의 열쇠 또는 null. 길이는 항상 QUICK_SLOTS 로 고정된다. */
let quickBar = new Array(QUICK_SLOTS).fill(null);

/** 처음 시작할 때 기본으로 올려 두는 것 — 손으로 쓴 두 줄(인삼·육포)만.
 *  ⚠ 툴에서 등록한 물약을 여기 자동으로 넣지 않는다. 그러면 물약이 늘어날 때마다
 *    사용자가 잡아 둔 자리가 밀린다 — 자리는 사용자 것이다. */
function quickDefaults() {
  quickBar = new Array(QUICK_SLOTS).fill(null);
  const seed = ['ginseng', 'jerky'].filter(k => typeof TIMED_ITEMS === 'object' && TIMED_ITEMS[k]);
  seed.forEach((k, i) => { quickBar[i] = k; });
}
/** 세이브에서 되살린다 — 지금 표에 없는 열쇠(툴에서 뺀 물약)는 조용히 버린다. */
function quickRestore(arr) {
  quickBar = new Array(QUICK_SLOTS).fill(null);
  if (!Array.isArray(arr)) return;
  for (let i = 0; i < Math.min(arr.length, QUICK_SLOTS); i++) {
    const k = arr[i];
    if (k && typeof TIMED_ITEMS === 'object' && TIMED_ITEMS[k]) quickBar[i] = k;
  }
}
/** 같은 것이 두 칸에 걸리지 않게 — 옮길 때는 원래 자리를 비운다(자리 맞바꿈). */
function quickPut(idx, key) {
  if (idx < 0 || idx >= QUICK_SLOTS) return;
  const from = quickBar.indexOf(key);
  if (from === idx) return;
  if (from >= 0) quickBar[from] = quickBar[idx];   // 맞바꿈 — 끌어온 자리에 원래 있던 것을 넣는다
  quickBar[idx] = key;
  renderQuick();
}

let quickSig = '';
function renderQuick() {
  const grid = document.getElementById('quick-grid');
  if (!grid || typeof TIMED_ITEMS !== 'object') return;
  /* 서명 — 개수·남은시간(초)까지 넣는다. 매 프레임 불리므로 값이 그대로면 DOM 을 안 건드린다
   * (인벤토리·부대정보와 같은 방식 — 20배속에서 DOM 을 다시 쓰면 화면이 멈춘다). */
  const guidePulse = typeof tutorialPulseQuickIndex === 'function' ? tutorialPulseQuickIndex() : -1;
  const sig = `guide:${guidePulse}|` + quickBar.map(k => {
    if (!k || !TIMED_ITEMS[k]) return '.';
    const c = TIMED_ITEMS[k];
    const n = typeof potionCount === 'function' ? potionCount(c) : 0;
    const r = typeof timedRemainMs === 'function' ? Math.ceil(timedRemainMs(k) / 1000) : 0;
    return `${k}:${n}:${r}`;
  }).join('|');
  if (sig === quickSig && grid.children.length === QUICK_SLOTS) return;
  quickSig = sig;

  grid.innerHTML = '';
  for (let i = 0; i < QUICK_SLOTS; i++) {
    const cell = document.createElement('div');
    cell.className = 'q-slot';
    cell.dataset.idx = i;
    const key = quickBar[i], c = key && TIMED_ITEMS[key];
    const hotkeys = ['Q', 'W', 'E', 'R'];
    if (i < hotkeys.length) {
      const hot = document.createElement('span');
      hot.className = 'q-hotkey'; hot.textContent = hotkeys[i];
      cell.appendChild(hot);
    }
    if (typeof tutorialPulseQuickIndex === 'function' && tutorialPulseQuickIndex() === i) {
      cell.classList.add('tutorial-pulse');
    }
    if (c) {
      const n = typeof potionCount === 'function' ? potionCount(c) : 0;
      const remain = typeof timedRemainMs === 'function' ? timedRemainMs(key) : 0;
      cell.classList.add('filled');
      if (remain > 0) cell.classList.add('on');       // 효과가 걸려 있는 동안 — 초록 테두리
      if (!(n > 0)) cell.classList.add('empty-stock'); // 다 떨어진 것 — 자리는 지키고 흐리게
      cell.draggable = true;
      cell.title = `${c.name} — 보유 ${n}개`
        + (remain > 0 ? `\n효과 ${Math.ceil(remain / 1000)}초 남음` : '')
        + (i < hotkeys.length ? `\n단축키 ${hotkeys[i]}` : '')
        + '\n클릭하면 사용 · 끌어서 자리 옮기기 · 격자 밖에 놓으면 해제';
      if (c.png) {
        const im = document.createElement('img');
        im.className = 'q-png'; im.src = c.png; im.alt = c.name;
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
      /* 격자 밖에 놓으면 해제(2026-08-08 리뷰) — 등록의 반대 동작이 없으면 10칸이 차는 순간 갇힌다.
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
    /* 받는 쪽은 빈 칸이든 찬 칸이든 똑같이 받는다(찬 칸에 놓으면 자리 맞바꿈). */
    cell.addEventListener('dragover', (e) => { e.preventDefault(); cell.classList.add('drop'); });
    cell.addEventListener('dragleave', () => cell.classList.remove('drop'));
    cell.addEventListener('drop', (e) => {
      e.preventDefault(); cell.classList.remove('drop');
      const k = e.dataTransfer.getData('text/plain');
      if (k && TIMED_ITEMS[k]) quickPut(i, k);
    });
    grid.appendChild(cell);
  }
}
