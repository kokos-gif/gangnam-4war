/* ===================================================================
 * 장착창 (2026-08-08) — 강남 전용. 부모판엔 이 파일이 없다.
 *
 * 사람 형상 좌우에 장착 칸이 붙는 디아블로식 창이다. **칸 목록이 이 파일의 표 하나**이고,
 * 부위를 늘릴 때는 아래 `DOLL_SLOTS` 에 한 줄만 넣으면 된다 —
 * index.html 도, 사람 그림도 손대지 않는다(칸은 표 순서대로 좌우로 반씩 갈라 붙는다).
 *
 * ⚠ 사람 그림은 아직 없다. `style.css` 의 `--doll-img` 한 줄에 url 을 넣으면 들어온다
 *   (규격은 그 주석에 적혀 있다). 그림이 없으면 실루엣 자리표시가 뜬다 — 고장이 아니다.
 * ⚠ 지금 **실제로 차는 칸은 둘뿐이다**(무기·장신구). 나머지는 잠긴 칸으로 남는다.
 *   숨기지 않는 이유: 앞으로 뭐가 생기는지 보이는 편이 "빈 칸이 고장인가"보다 낫다.
 * =================================================================== */
'use strict';

/* 표 — 부위를 늘리려면 여기 한 줄. `live` 가 false 면 잠긴 칸(자물쇠)이다.
 * ⚠ 이번 시즌 제외된 계통(쌍검·도끼·방패)은 `live: false` 로 자리만 잡아 둔다. */
const DOLL_SLOTS = [
  { key: 'weapon',  name: '무기',   live: true },
  { key: 'helm',    name: '투구',   live: false },
  { key: 'armor',   name: '갑옷',   live: false },
  { key: 'shield',  name: '방패',   live: false },
  { key: 'boots',   name: '신발',   live: false },
  { key: 'trinket', name: '장신구', live: true },
];

/** 칸 하나가 지금 무엇을 담고 있는지 — 여기 한 곳만 보면 된다.
 *  ⚠ 새 부위를 실제로 쓰기 시작하면 이 함수에 분기를 하나 더한다(표에는 live: true). */
function dollContent(key) {
  if (!player) return null;
  if (key === 'weapon') {
    return {
      icon: (typeof WEAPON_ICON === 'object' && WEAPON_ICON[player.type]) || '🗡',
      name: player.weaponName,
      desc: `${player.weaponTier}등급 · 공격 ${typeof pctUp === 'function' ? pctUp(player.weapon.atk) : ''}`,
    };
  }
  if (key === 'trinket' && player.unique) {
    const u = player.unique;
    return {
      icon: u.icon || '💠',
      png: (typeof itemPngPath === 'function' ? itemPngPath(u) : u.png) || '',
      name: u.name,
      desc: ((typeof itemStatText === 'function' && itemStatText(u.stats)) || u.desc || '')
        + (typeof unequipToBag === 'function' ? '\n클릭하면 벗어서 가방으로' : ''),
      use: typeof unequipToBag === 'function' ? (() => unequipToBag()) : null,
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
  if (sig === dollSig && box.children.length === DOLL_SLOTS.length) return;
  dollSig = sig;

  box.innerHTML = '';
  items.forEach(({ s, c }, i) => {
    const cell = document.createElement('div');
    /* 표 순서대로 앞의 절반은 왼쪽 줄, 뒤의 절반은 오른쪽 줄. 부위를 늘리면 자동으로 갈린다. */
    cell.className = 'doll-slot ' + (i < half ? 'side-l' : 'side-r');
    cell.dataset.slot = s.key;
    if (!s.live) {
      cell.classList.add('locked');
      cell.title = `${s.name} — 추후 추가`;
      const lab = document.createElement('span');
      lab.className = 'doll-lab'; lab.textContent = s.name;
      cell.appendChild(lab);
    } else if (c) {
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
    box.appendChild(cell);
  });
}
