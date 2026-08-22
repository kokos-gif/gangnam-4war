/* ===================================================================
 * 장착창 (2026-08-08) — 강남 전용. 부모판엔 이 파일이 없다.
 *
 * 사람 형상 좌우에 장착 칸이 붙는 디아블로식 창이다. **칸 목록이 이 파일의 표 하나**이고,
 * 부위를 늘릴 때는 아래 `DOLL_SLOTS` 에 한 줄만 넣으면 된다 —
 * index.html 도, 사람 그림도 손대지 않는다(칸은 표 순서대로 좌우로 반씩 갈라 붙는다).
 *
 * ⚠ 사람 그림은 아직 없다. `style.css` 의 `--doll-img` 한 줄에 url 을 넣으면 들어온다
 *   (규격은 그 주석에 적혀 있다). 그림이 없으면 실루엣 자리표시가 뜬다 — 고장이 아니다.
 * ⚠ 실제 장착 부위는 무기·투구·갑옷·방패·장신구 둘이다.
 * =================================================================== */
'use strict';

/* 표 — 왼쪽 기둥은 앞 절반, 오른쪽 기둥은 뒤 절반이다. */
const DOLL_SLOTS = [
  { key: 'weapon',   name: '무기',      live: true },
  { key: 'helm',     name: '투구',      live: true },
  { key: 'armor',    name: '갑옷',      live: true },
  { key: 'shield',   name: '방패',      live: true },
  { key: 'trinket1', name: '장신구 1', live: true },
  { key: 'trinket2', name: '장신구 2', live: true },
];

/** 칸 하나가 지금 무엇을 담고 있는지 — 여기 한 곳만 보면 된다.
 *  ⚠ 새 부위를 실제로 쓰기 시작하면 이 함수에 분기를 하나 더한다(표에는 live: true). */
function dollContent(key) {
  if (!player) return null;
  if (key === 'weapon') {
    if (player.weaponItem) {
      const w = player.weaponItem;
      return {
        icon: w.icon || ((typeof WEAPON_ICON === 'object' && WEAPON_ICON[player.type]) || '🗡'),
        png: (typeof itemPngPath === 'function' ? itemPngPath(w) : w.png) || '',
        name: w.name,
        desc: ((typeof itemStatText === 'function' && itemStatText(w.stats)) || w.desc || '')
          + (typeof unequipToBag === 'function' ? '\n클릭하면 벗어서 가방으로' : ''),
        use: typeof unequipToBag === 'function' ? (() => unequipToBag('weapon')) : null,
      };
    }
    if (player.weaponTier < 1) return { icon: '✊', name: '맨손', desc: '맨손' };
    if (player.weaponTierEquipped === false) return null;
    return {
      icon: (typeof WEAPON_ICON === 'object' && WEAPON_ICON[player.type]) || '🗡',
      name: weaponNameOf(player.weaponTier, player.type),
      desc: `${player.weaponTier}등급 · 공격 ${typeof pctUp === 'function' ? pctUp(player.weapon.atk) : ''}`,
      use: typeof unequipToBag === 'function' ? (() => unequipToBag('weapon')) : null,
    };
  }
  if (key === 'shield' && player.shieldItem) {
    const s = player.shieldItem;
    return {
      icon: s.icon || '🛡',
      png: (typeof itemPngPath === 'function' ? itemPngPath(s) : s.png) || '',
      name: s.name,
      desc: ((typeof itemStatText === 'function' && itemStatText(s.stats)) || s.desc || '')
        + (typeof unequipToBag === 'function' ? '\n클릭하면 벗어서 가방으로' : ''),
      use: typeof unequipToBag === 'function' ? (() => unequipToBag('shield')) : null,
    };
  }
  if ((key === 'helm' || key === 'armor') && player[key === 'helm' ? 'helmItem' : 'armorItem']) {
    const u = player[key === 'helm' ? 'helmItem' : 'armorItem'];
    return {
      icon: u.icon || (key === 'helm' ? '🪖' : '🥋'),
      png: (typeof itemPngPath === 'function' ? itemPngPath(u) : u.png) || '',
      name: u.name,
      desc: ((typeof itemStatText === 'function' && itemStatText(u.stats)) || u.desc || '')
        + (typeof unequipToBag === 'function' ? '\n클릭하면 벗어서 가방으로' : ''),
      use: typeof unequipToBag === 'function' ? (() => unequipToBag(key)) : null,
    };
  }
  if ((key === 'trinket1' || key === 'trinket2') && player[key === 'trinket2' ? 'trinketItem2' : 'trinketItem1']) {
    const u = player[key === 'trinket2' ? 'trinketItem2' : 'trinketItem1'];
    return {
      icon: u.icon || '💠',
      png: (typeof itemPngPath === 'function' ? itemPngPath(u) : u.png) || '',
      name: u.name,
      desc: ((typeof itemStatText === 'function' && itemStatText(u.stats)) || u.desc || '')
        + (typeof unequipToBag === 'function' ? '\n클릭하면 벗어서 가방으로' : ''),
      use: typeof unequipToBag === 'function' ? (() => unequipToBag(key)) : null,
    };
  }
  return null;
}

let dollSig = '';
function renderDoll() {
  const box = document.getElementById('doll-slots');
  if (!box) return;
  const half = Math.ceil(DOLL_SLOTS.length / 2);
  const items = DOLL_SLOTS.map(s => ({ s, c: s.live ? dollContent(s.key) : null }));
  const sig = items.map(({ s, c }) => `${s.key}:${c ? c.name : ''}`).join('|');
  if (sig === dollSig && box.querySelectorAll('.doll-slot').length === DOLL_SLOTS.length) return;
  dollSig = sig;

  box.innerHTML = '';
  /* 세로 두 기둥 — flex 한 통에 order/auto 마진으로 가르면 안 된다. 줄 짜기가 마진 분배보다
   * 먼저라 6칸이 윗줄 4·아랫줄 2 로 접혔다(2026-08-08 실측: 윗줄 x=0·63·126·198). */
  const colL = document.createElement('div'), colR = document.createElement('div');
  colL.className = 'doll-col'; colR.className = 'doll-col';
  box.appendChild(colL); box.appendChild(colR);
  items.forEach(({ s, c }, i) => {
    const cell = document.createElement('div');
    cell.className = 'doll-slot';
    cell.dataset.slot = s.key;
    if (c) {
      cell.classList.add('filled');
      cell.title = `${s.name}: ${c.name}\n${c.desc || ''}`;
      if (c.png) {
        const im = document.createElement('img');
        im.className = 'doll-png'; im.src = c.png; im.alt = c.name;
        cell.appendChild(im);
      } else {
        const ic = document.createElement('span');
        ic.className = 'doll-icon'; ic.textContent = c.icon;
        cell.appendChild(ic);
      }
      if (c.use) { cell.classList.add('usable'); cell.addEventListener('click', () => c.use()); }
    } else {
      cell.title = `${s.name} — 비어 있음`;
      const lab = document.createElement('span');
      lab.className = 'doll-lab'; lab.textContent = s.name;
      cell.appendChild(lab);
    }
    /* 표 앞 절반 왼쪽 기둥 · 뒤 절반 오른쪽 기둥 — 부위를 늘리면 자동으로 갈린다 */
    (i < half ? colL : colR).appendChild(cell);
  });
}
