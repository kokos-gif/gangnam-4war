/* ===================================================================
 * 서울 점령전 — sites.js: 상점·상단·지원군·시장·나룻배·연구
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* ==================== 상점 (고정 무역지점 + 국제상인) ==================== */
let castleShopGu = null;
let castleShopPromptGu = null;
function closeCastleShopPrompt() {
  castleShopPromptGu = null;
  const panel = document.getElementById('castle-shop-confirm');
  if (panel) panel.classList.add('hidden');
}
function clearCastleShop() { castleShopGu = null; closeCastleShopPrompt(); }
function castleShopOwnedByPlayer(gu) {
  return !!(player && gu && typeof guFaction === 'function' && guFaction(gu) === playerKingdom);
}
function denyEnemyCastleShop(gu) {
  const pos = GU_OFFICE[gu] || (player && player.pos);
  if (pos && typeof floatText === 'function') floatText(pos, '🔒 적 성 상점 이용 불가');
  log('🔒 적 성의 상점은 이용할 수 없습니다', 't-info');
}
function requestCastleShop(gu) {
  if (!player || !GU_OFFICE[gu] || haversine(player.pos, GU_OFFICE[gu]) > TRADE_RADIUS) return false;
  if (!castleShopOwnedByPlayer(gu)) { denyEnemyCastleShop(gu); return false; }
  castleShopPromptGu = gu;
  const panel = document.getElementById('castle-shop-confirm');
  const name = document.getElementById('castle-shop-confirm-name');
  if (!panel || !name) return false;
  name.textContent = `${dongShort(gu)}성 상점`;
  panel.classList.remove('hidden');
  return true;
}
function initCastleShopPrompt() {
  const panel = document.getElementById('castle-shop-confirm');
  if (!panel || panel.dataset.bound === '1') return;
  panel.dataset.bound = '1';
  const close = () => closeCastleShopPrompt();
  document.getElementById('castle-shop-confirm-close').addEventListener('click', close);
  document.getElementById('castle-shop-cancel').addEventListener('click', close);
  document.getElementById('castle-shop-enter').addEventListener('click', () => {
    const gu = castleShopPromptGu;
    closeCastleShopPrompt();
    if (!player || !gu || !GU_OFFICE[gu] || haversine(player.pos, GU_OFFICE[gu]) > TRADE_RADIUS) {
      log('🏰 성에서 멀어져 상점을 열 수 없습니다', 't-info');
      return;
    }
    if (!castleShopOwnedByPlayer(gu)) { denyEnemyCastleShop(gu); return; }
    openCastleShop(gu);
  });
}
function tickCastleShopPrompt() {
  if (castleShopPromptGu && (!player || !GU_OFFICE[castleShopPromptGu]
      || !castleShopOwnedByPlayer(castleShopPromptGu)
      || haversine(player.pos, GU_OFFICE[castleShopPromptGu]) > TRADE_RADIUS)) closeCastleShopPrompt();
}
function nearestCastleShop() {
  if (!player || !castleShopGu || !GU_OFFICE[castleShopGu]) return null;
  if (!castleShopOwnedByPlayer(castleShopGu)) { clearCastleShop(); return null; }
  const pos = GU_OFFICE[castleShopGu];
  if (haversine(player.pos, pos) > TRADE_RADIUS) { clearCastleShop(); return null; }
  return { gu: castleShopGu, pos };
}
function castleShopStock() {
  if (typeof ITEM_POOL === 'undefined') return [];
  const top = typeof TUNE === 'object' ? (TUNE.CASTLE_ITEM_MAX_TIER ?? 3) : 3;
  return ITEM_POOL.filter(d => itemTier(d) >= 1 && itemTier(d) <= top
    && !ITEM_CAT_TYPE[itemCat(d)] && d.stats && (d.stats.atk || d.stats.def));
}
function nearestTradeStation() {
  if (!player) return null;
  let best = null, bestD = Infinity;
  for (const [gu, st] of Object.entries(TRADE_STATIONS)) {
    const d = haversine(player.pos, st.pos);
    if (d < bestD) { bestD = d; best = { gu, ...st, dist: d }; }
  }
  return best && best.dist <= TRADE_RADIUS ? best : null;
}
/* 지금 떠 있는 국제무역상이 이용 반경 안에 있는지 (없으면 null).
 * 국제무역상은 상시 상점이 아니라 주기 이벤트다 — 아래 tickWorldPost 참조. */
function nearestWorldPost() {
  if (!player || !worldPost.marker) return null;
  if (guFaction(worldPost.gu) !== player.kingdom) return null; // 머무는 동이 적에게 넘어간 순간 닫힌다
  if (haversine(player.pos, worldPost.pos) > WORLD_RADIUS) return null;
  return { gu: worldPost.gu, pos: worldPost.pos, name: worldPost.name };
}
/* 지금 열 수 있는 상점 결정. 성은 직접 눌러 연 상점만 우선하고,
 * 그 밖에는 국제무역상 4등급 > 국제상인 3등급 > 고정 무역상 2등급 순이다. */
function activeShop() {
  const castle = nearestCastleShop();
  if (castle) return { kind: 'castle', title: `${dongShort(castle.gu)}성 상점`, tier: 0, gu: castle.gu };
  const w = nearestWorldPost();
  if (w) return { kind: 'world', title: `${w.name} 국제무역상`, tier: WORLD_TIER };
  if (player && nearestCaravanDist() < CARAVAN_RADIUS) {
    return { kind: 'caravan', title: '월가상단(月街)', tier: CARAVAN_TIER };
  }
  const st = nearestTradeStation();
  // 적국 무역지점에서는 사지 못한다 (아군 지역에서만). 국제상인·국제무역상은
  // 머무는 동이 적에게 넘어가면 이미 닫히므로 여기서 또 막지 않는다.
  if (st && onOwnLand(st.pos || player.pos)) return { kind: 'trade', title: tradeName(st.name), tier: TRADE_TIER };
  return null;
}
/* 상점 아이콘 — 그림이 있으면 그림, 없으면 이모지. 가방(hud.js)과 같은 규칙이다. */
function shopIconHTML(def, fallback) {
  const png = def && def.png
    ? (typeof itemPngPath === 'function' ? itemPngPath(def) : def.png)
    : '';
  const icon = (def && def.icon) || fallback || '💠';
  /* 2026-08-25 — 그림 로드 실패 때 인벤토리처럼 이모지로 교체하도록 폴백을 실어 보낸다. */
  if (png) return '<img class="shop-icon shop-png" src="' + png + '" alt=""'
    + ' data-fallback="' + icon.replace(/"/g, '&quot;') + '" loading="lazy">';
  return '<span class="shop-icon">' + icon + '</span>';
}
function renderShop() {
  const shop = activeShop();
  document.getElementById('gold-amt').textContent = player ? player.gold : 0;
  document.getElementById('shop-sub').textContent = shop ? shop.title : '';
  const box = document.getElementById('shop-items');
  box.innerHTML = '';
  if (!shop) return;
  // 무기는 등급만 저장하므로 이 상점의 등급을 3병종으로 펼쳐 보여준다. 성은 비무기만 판다.
  for (const it of (shop.kind === 'castle' ? [] : weaponItems(shop.tier))) {
    const mine = player && it.type === player.type;
    const owned = player && player.weaponTier >= shop.tier;
    const canBuy = player && mine && !owned && player.gold >= it.price;
    const row = document.createElement('div');
    row.className = 'shop-item' + (mine ? '' : ' dim');
    row.innerHTML = `
      ${shopIconHTML(it, it.icon)}
      <span class="shop-info"><b>${it.name}</b><small>${it.desc}</small></span>
      <button class="shop-buy" data-id="${it.id}" ${canBuy ? '' : 'disabled'}>
        ${owned ? (player.weaponTier > shop.tier ? '상위 등급 보유' : '보유중') : mine ? it.price + '냥' : '병종 불일치'}
      </button>`;
    box.appendChild(row);
  }
  /* ── 국제상인만 파는 유니크 아이템 (2026-08-08) ──
   * 무기 계열(검·창·활)의 정해진 티어만 진열한다. 방패는 공용 드롭품이라 상단 무기 목록에는
   * 섞지 않는다 — 목록의 단일 출처는 data.js 다.
   * ⚠ 내 병종이 못 쓰는 것도 **보여 준다**(잠금). 안 보이면 상점에 물건이 하나뿐인 줄 안다. */
  if (shop.kind === 'caravan' && typeof ITEM_POOL !== 'undefined') {
    const tier = TUNE.CARAVAN_ITEM_TIER;
    const stock = ITEM_POOL.filter(d => itemTier(d) === tier && ITEM_CAT_TYPE[itemCat(d)]);
    for (const d of stock) {
      const price = itemBuyPrice(d);
      const mine = player && itemUsable(d, player.type);
      const have = player && player.weaponItem && player.weaponItem.id === d.id;
      const canBuy = player && mine && !have && price > 0 && player.gold >= price && !bagFull();
      const row = document.createElement('div');
      row.className = 'shop-item' + (mine ? '' : ' dim');
      row.innerHTML = `
        ${shopIconHTML(d, '💠')}
        <span class="shop-info"><b>${d.name}</b><small>${itemStatText(d.stats) || ''} · <span class="shop-tier">${ITEM_CAT_NAME[itemCat(d)]} ${itemTierLabel(d)}</span></small></span>
        <button class="shop-buy-item" data-id="${d.id}" ${canBuy ? '' : 'disabled'}>
          ${!mine ? itemWhyNot(d, player.type) : have ? '장착 중' : !price ? '판매 안 함' : bagFull() ? '가방 가득' : price + '냥'}
        </button>`;
      box.appendChild(row);
    }
  }
  /* ── 버프템·회복약 — 무역상 1·3등급 · 국제상인 3·6등급 · 국제무역상 6등급 ──
   * 2026-08-22 — 장비와 달리 potionBag 으로 들어가며, 실제 효과가 등록된 것만 판다. */
  /* 2026-08-26 — castle 이 빠져 있어 성 상점에서만 소모품을 못 샀다.
   * 성은 가장 자주 들르는 곳이라 하급·중급 회복 수단이 여기 있어야 한다. */
  const potionTiers = { castle: [1, 3], trade: [1, 3], caravan: [3, 6], world: [6] }[shop.kind];
  if (potionTiers && typeof POTION_DEFS !== 'undefined') {
    const stock = POTION_DEFS.filter(d => !d.permaAll && potionTiers.includes(itemTier(d))
      && typeof TIMED_ITEMS === 'object' && TIMED_ITEMS[d.id]);
    if (stock.length) {
      const head = document.createElement('div');
      head.className = 'shop-sep';
      head.textContent = '🧪 버프템·회복약';
      box.appendChild(head);
      for (const d of stock) {
        const c = TIMED_ITEMS[d.id];
        const price = itemBuyPrice(d);
        const held = typeof potionCount === 'function' ? potionCount(c) : 0;
        const cap = typeof tval === 'function' ? (tval(c, 'max') || 0) : 0;
        const full = cap > 0 && held >= cap;
        const canBuy = player && price > 0 && player.gold >= price && !full;
        const row = document.createElement('div');
        row.className = 'shop-item';
        row.innerHTML = `
          ${shopIconHTML(d, '🧪')}
          <span class="shop-info"><b>${d.name}</b><small>${potionEffectText(c)} · <span class="shop-tier">${itemTierLabel(d)}</span>${cap ? ` · ${held}/${cap}개` : ''}</small></span>
          <button class="shop-buy-potion" data-id="${d.id}" ${canBuy ? '' : 'disabled'}>
            ${!price ? '판매 안 함' : full ? '더 못 지님' : price + '냥'}
          </button>`;
        box.appendChild(row);
      }
    }
  }
  /* ── 모든 성 상점 — 하급·중급 비무기 공격·방어 장비 ──
   * 현재 아이템 규격에는 체력 키가 없어 방어력이 생존 축을 맡는다. 그래서 방패·도장처럼
   * atk/def가 있는 공용 장비만 진열하고 검·창·활은 기존 무역상에 남긴다. */
  if (shop.kind === 'castle') {
    for (const d of castleShopStock()) {
      const price = itemBuyPrice(d);
      const room = (typeof bag === 'object' && bag[d.id] > 0) || !bagFull();
      const canBuy = player && price > 0 && player.gold >= price && room;
      const row = document.createElement('div');
      row.className = 'shop-item';
      row.innerHTML = `
        ${shopIconHTML(d, '🏰')}
        <span class="shop-info"><b>${d.name}</b><small>${itemStatText(d.stats) || ''} · <span class="shop-tier">${ITEM_CAT_NAME[itemCat(d)]} ${itemTierLabel(d)}</span></small></span>
        <button class="shop-buy-item" data-id="${d.id}" ${canBuy ? '' : 'disabled'}>
          ${!price ? '판매 안 함' : !room ? '가방 가득' : price + '냥'}
        </button>`;
      box.appendChild(row);
    }
  }
  /* ── 팔기 — 모든 상점이 장비 가방과 버프템 가방을 함께 매입한다.
   * 장착 중인 장비는 bag에 없으므로 목록에도 없다(팔고 나서 알면 늦다). ── */
  if (typeof bag === 'object' && typeof itemSellPrice === 'function') {
    const sellable = bagKinds().map(id => ({ d: ITEM_BY_ID[id], n: bag[id], potion: false }))
      .concat(Object.keys((typeof potionBag === 'object' && potionBag) || {})
        .filter(id => potionBag[id] > 0)
        .map(id => ({ d: POTION_BY_ID[id], n: potionBag[id], potion: true })))
      .filter(x => x.d && itemSellPrice(x.d) > 0);
    if (sellable.length) {
      const head = document.createElement('div');
      head.className = 'shop-sep';
      head.textContent = '💰 팔기 — 가방·버프템';
      box.appendChild(head);
      for (const { d, n, potion } of sellable) {
        const price = itemSellPrice(d);
        const row = document.createElement('div');
        row.className = 'shop-item';
        row.innerHTML = `
          ${shopIconHTML(d, '💠')}
          <span class="shop-info"><b>${d.name}</b><small><span class="shop-tier">${ITEM_CAT_NAME[itemCat(d)]} ${itemTierLabel(d)}</span> · ${n}개 보유</small></span>
          <button class="${potion ? 'shop-sell-potion' : 'shop-sell'}" data-id="${d.id}">${price}냥에 팔기</button>`;
        box.appendChild(row);
      }
    }
  }
  box.querySelectorAll('img.shop-png').forEach(im => {
    if (typeof wireItemImageFallback === 'function') {
      wireItemImageFallback(im, im.dataset.fallback || '💠', 'shop-icon');
    }
  });
  box.querySelectorAll('.shop-buy:not([disabled])').forEach(b => {
    b.addEventListener('click', () => buyItem(b.dataset.id));
  });
  box.querySelectorAll('.shop-buy-item:not([disabled])').forEach(b => {
    b.addEventListener('click', () => buyUniqueItem(b.dataset.id));
  });
  box.querySelectorAll('.shop-buy-potion:not([disabled])').forEach(b => {
    b.addEventListener('click', () => buyPotionItem(b.dataset.id));
  });
  box.querySelectorAll('.shop-sell').forEach(b => {
    b.addEventListener('click', () => sellUniqueItem(b.dataset.id));
  });
  box.querySelectorAll('.shop-sell-potion').forEach(b => {
    b.addEventListener('click', () => sellPotionItem(b.dataset.id));
  });
}
/** 국제상인·성에서 아이템을 산다 — 산 것은 **가방으로** 간다(끼는 것은 사람이 고른다) */
function buyUniqueItem(id) {
  const shop = activeShop();
  if (!shop || !player || (shop.kind !== 'caravan' && shop.kind !== 'castle')) return;
  const d = ITEM_BY_ID[id];
  const price = itemBuyPrice(d);
  const allowed = shop.kind === 'castle'
    ? castleShopStock().some(x => x.id === id)
    : d && itemTier(d) === TUNE.CARAVAN_ITEM_TIER && itemUsable(d, player.type);
  if (!d || !allowed) return;
  if (price <= 0) return;
  if (player.gold < price) return;
  if (!bagAdd(d.id)) { log('🎒 가방이 가득 찼습니다 — 쓰지 않는 것을 먼저 파세요', 't-info'); return; }
  player.gold -= price;
  log(`${shop.kind === 'castle' ? '🏰' : '💠'} [${d.name}] 구매! ${itemStatText(d.stats) || ''} — 가방에서 눌러 장착 (남은 돈 ${player.gold}냥)`, 't-win');
  floatText(player.pos, `${shop.kind === 'castle' ? '🏰' : '💠'} ${d.name}!`, true);
  if (typeof playEtcSound === 'function') playEtcSound('buyCoin');
  renderShop(); updateHUD(); renderInventory();
}
/** 버프템을 산다 — 장비와 달리 potionBag 으로 간다(addPotion 이 상한까지 알아서 자른다). */
function buyPotionItem(id) {
  const shop = activeShop();
  const d = typeof POTION_BY_ID === 'object' ? POTION_BY_ID[id] : null;
  if (!shop || !d || !player) return;
  const potionTiers = { castle: [1, 3], trade: [1, 3], caravan: [3, 6], world: [6] }[shop.kind];
  if (d.permaAll || !potionTiers || !potionTiers.includes(itemTier(d))) return;
  const price = itemBuyPrice(d);
  if (!(price > 0) || player.gold < price) return;
  if (typeof addPotion !== 'function' || addPotion(id, 1) < 1) {
    log(`${TRADE_ICON} [${d.name}]을(를) 더 지닐 수 없습니다`, 't-info');
    return;
  }
  player.gold -= price;
  log(`${TRADE_ICON} [${d.name}] 구매 — ${price}냥`, 't-win');
  if (typeof playEtcSound === 'function') playEtcSound('buyCoin');
  updateHUD();
  if (typeof renderInventory === 'function') renderInventory();
  renderShop();
}
/** 가방의 아이템을 판다 — 한 번에 한 개. 장착 중인 것은 애초에 목록에 없다. */
function sellUniqueItem(id) {
  if (!activeShop() || !player) return;
  const d = ITEM_BY_ID[id], price = itemSellPrice(d);
  if (!d || price <= 0) return;
  if (!bagTake(id)) return;
  player.gold += price;
  log(`💰 [${d.name}] 판매 — +${price}냥 (보유 ${player.gold}냥)`, 't-win');
  if (typeof playEtcSound === 'function') playEtcSound('buyCoin');
  renderShop(); updateHUD(); renderInventory();
}
/** 버프템 가방의 아이템을 판다 — addPotion은 실제 증감량을 돌려주므로 -1을 한 번만 적용한다. */
function sellPotionItem(id) {
  if (!activeShop() || !player) return;
  const d = typeof POTION_BY_ID === 'object' ? POTION_BY_ID[id] : null;
  const price = itemSellPrice(d);
  if (!d || price <= 0 || typeof potionBag !== 'object' || !(potionBag[id] > 0)) return;
  let removed = false;
  if (typeof addPotion === 'function' && typeof TIMED_ITEMS === 'object' && TIMED_ITEMS[id]) {
    removed = addPotion(id, -1) === -1;
  } else {
    const before = potionBag[id];
    potionBag[id] = Math.max(0, before - 1);
    removed = potionBag[id] === before - 1;
  }
  if (!removed) return;
  player.gold += price;
  log(`💰 [${d.name}] 판매 — +${price}냥 (보유 ${player.gold}냥)`, 't-win');
  if (typeof playEtcSound === 'function') playEtcSound('buyCoin');
  renderShop(); updateHUD(); renderInventory();
}
function buyItem(id) {
  const shop = activeShop();
  if (!shop || !player) return;
  const it = weaponItems(shop.tier).find(x => x.id === id);
  if (!it || it.type !== player.type) return;
  if (!weaponOf(it.tier).open) return;        // 미개방 등급(5~8)은 어떤 경로로도 못 산다
  if (player.weaponTier >= it.tier) return;   // 같거나 상위 등급 보유 — 되사기 방지
  if (player.gold < it.price) {
    if (typeof playEtcSound === 'function') playEtcSound('uiDeny');
    return;
  }
  player.gold -= it.price;
  player.weaponTier = it.tier;                // 등급만 갈아끼운다 (이름은 병종따라 자동)
  if (typeof questTourEvent === 'function') questTourEvent('weapon');
  log(`${it.icon} [${it.name}] 구매! ${it.tier}등급 · 공격력 ${pctUp(weaponOf(it.tier).atk)} (남은 돈 ${player.gold}냥)`, 't-win');
  floatText(player.pos, `${it.icon} ${it.name}!`, true);
  if (typeof playEtcSound === 'function') playEtcSound('buyCoin');
  renderShop();
  updateHUD();
}
function openShop(castleGu = null) {
  castleShopGu = castleGu && GU_OFFICE[castleGu] ? castleGu : null;
  if (!activeShop()) { log(`${TRADE_ICON} 성·중개무역상(지하철역)·월가상단(🐫)·국제무역상에 가까이 가세요`, 't-info'); return; }
  renderShop();
  const panel = document.getElementById('shop');
  const wasHidden = panel.classList.contains('hidden');
  panel.classList.remove('hidden');
  if (wasHidden && typeof playEtcSound === 'function') playEtcSound('uiOpen');
}
function openCastleShop(gu) {
  if (!castleShopOwnedByPlayer(gu)) { denyEnemyCastleShop(gu); return false; }
  openShop(gu);
  return true;
}

/* ==================== 국제무역상 (주기 이벤트 — 아군 땅에 잠깐 선다) ====================
 * 舊: 4국 수도 상권에 고정 상점 4개. 항상 있으니 4등급 무기는 '언제든 가면 사는 것'이었다.
 * 新(2026-07-30): WORLD_CYCLE(기본 30분)마다 한 번, 내 영토의 랜덤한 동에 나타나
 *   WORLD_STAY(기본 5분)만 머물고 떠난다 → 4등급은 '때를 맞춰 달려가는 기회'가 된다.
 * 자리: 그 동에 실측 상권(WORLD_POST)이 있으면 그 좌표·이름을 그대로 쓰고, 없으면 동 중심에서
 *   조금 떨어진 곳을 고른다(내 영역 안 + 한강 아님 — 수비대 배치와 같은 판정).
 * ⚠ WORLD_POST 표는 남긴다 — combat.js __testbed(양판 0-diff)가 이 이름을 참조한다. */
const WORLD_CYCLE = TUNE.WORLD_CYCLE; // 등장 주기(게임초)
const WORLD_STAY = TUNE.WORLD_STAY;   // 체류 시간(게임초)
// ⚠ nextAt 기본값을 0으로 두면 안 된다 — 지도 load가 늦거나 실패해 initWorldPosts()가 못 돌 때
//   tickWorldPost가 gameTime>=0으로 보고 시작 직후 상단을 띄운다(실측에서 실제로 발생).
const worldPost = { gu: null, pos: null, name: '', el: null, marker: null, until: 0, nextAt: TUNE.WORLD_CYCLE };
function initWorldPosts() {
  worldPost.nextAt = WORLD_CYCLE; // 시작 직후엔 없다 — 첫 등장은 한 주기 뒤
  log(`${WORLD_ICON} 국제무역상은 ${Math.round(WORLD_CYCLE / 60)}분마다 아군 영토 어딘가에 ${Math.round(WORLD_STAY / 60)}분간 나타납니다`, 't-info');
}
function worldSpot(gu) { // 그 동 안에서 상단이 설 자리
  if (WORLD_POST[gu]) return { pos: WORLD_POST[gu].pos.slice(), name: WORLD_POST[gu].name };
  const base = Math.random() * 360;
  for (const d of [220, 170, 130, 90]) {
    for (const da of [0, 40, -40, 90, -90, 140, -140, 180]) {
      const p = offsetPoint(GU_OFFICE[gu], d, base + da);
      if (inOwnArea(gu, p) && !nearHanRiver(p)) return { pos: p, name: `${dongShort(gu)} 장터` };
    }
  }
  return { pos: offsetPoint(GU_OFFICE[gu], 80, base), name: `${dongShort(gu)} 장터` };
}
function spawnWorldPost() {
  const mine = Object.keys(GU_OFFICE).filter(gu => gu !== '용산구' && guFaction(gu) === playerKingdom);
  if (!mine.length) { worldPost.nextAt = gameTime + 60; return; } // 내 땅이 하나도 없으면 1분 뒤 재시도
  const gu = mine[Math.floor(Math.random() * mine.length)];
  const spot = worldSpot(gu);
  const el = document.createElement('div');
  el.className = 'world-marker';
  // 그래픽은 옛 공용 마차(item 시트 행0 열0) — 전용 스프라이트는 추후 교체
  el.innerHTML = `<div class="bldg-sprite caravan-sprite"></div>`
    + `<span class="world-label">${spot.name} 국제무역상</span>`;
  setSprite(el.querySelector('.caravan-sprite'), 'item', 0, 0);
  el.addEventListener('click', ev => {
    ev.stopPropagation();
    if (!player || !worldPost.pos) return;
    if (haversine(player.pos, worldPost.pos) > WORLD_RADIUS) { commandMove(worldPost.pos.slice(), WORLD_ICON); return; }
    openShop();
  });
  Object.assign(worldPost, {
    gu, pos: spot.pos, name: spot.name, el,
    marker: new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(spot.pos).addTo(map),
    until: gameTime + WORLD_STAY,
    nextAt: gameTime + WORLD_CYCLE, // 다음 등장은 '이번 등장 기준' — 체류가 길어도 주기는 일정
  });
  addTip(el, () => `${WORLD_ICON} ${spot.name} 국제무역상\n`
    + `${WORLD_TIER}등급 무기 — ${weaponNameOf(WORLD_TIER, 'inf')}·${weaponNameOf(WORLD_TIER, 'arc')}·${weaponNameOf(WORLD_TIER, 'spear')}\n`
    + `공격력 ${pctUp(weaponOf(WORLD_TIER).atk)} · ${weaponOf(WORLD_TIER).price}냥\n`
    + `⏳ 약 ${Math.max(1, Math.ceil((worldPost.until - gameTime) / 60))}분 뒤 떠납니다`, spot.pos);
  log(`${WORLD_ICON} 국제무역상이 ${dongShort(gu)}에 도착 — ${Math.round(WORLD_STAY / 60)}분간만 머뭅니다 (${WORLD_TIER}등급 무기)`, 't-win');
}
function removeWorldPost(reason) {
  if (worldPost.marker) worldPost.marker.remove();
  Object.assign(worldPost, { gu: null, pos: null, name: '', el: null, marker: null, until: 0 });
  if (reason) log(`${WORLD_ICON} 국제무역상이 떠났습니다 — ${reason}`, 't-info');
}
function tickWorldPost() {
  if (worldPost.marker) {
    if (gameTime >= worldPost.until) { removeWorldPost(`다음 등장까지 약 ${Math.round(WORLD_CYCLE / 60)}분`); return; }
    // 머무는 중에 그 동이 적에게 넘어가면 함께 떠난다 (적진에서 4등급을 팔지 않는다)
    if (guFaction(worldPost.gu) !== playerKingdom) removeWorldPost('그 땅이 적에게 넘어갔습니다');
    return;
  }
  if (gameTime >= worldPost.nextAt) spawnWorldPost();
}

/* ==================== 국제상인 (강남 4국 순환, 2대 반대편 운행) ==================== */
const caravans = []; // { progress, marker, el }
let caravanPath = null;
function initCaravan() {
  const loop = TRADE_LOOP.concat([TRADE_LOOP[0]]); // 순환 폐곡선 (4국 대순환)
  caravanPath = buildPath(loop);
  // 2대: 순환선 정반대 지점에서 출발 (progress 0, 절반)
  for (const startFrac of [0, 0.5]) {
    const el = document.createElement('div');
    el.className = 'caravan-marker';
    el.innerHTML = `<div class="international-merchant-sprite"></div><span class="caravan-label">월가상단(月街)</span>`;
    const cv = { progress: caravanPath.total * startFrac, marker: null, el, waitUntil: 0 };
    // 반경 안이면 상점, 멀면 💰 깃발 꽂고 행군 — 이때 상단은 CARAVAN_WAIT 동안 멈춰서 기다린다
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (!player) return;
      if (nearestCaravanDist() < CARAVAN_RADIUS) { openShop(); return; }
      const here = pointAlong(caravanPath, cv.progress).slice();
      commandMove(here, '💰');
      if (haversine(player.pos, here) < CARAVAN_WAIT_RANGE) {
        cv.waitUntil = gameTime + CARAVAN_WAIT;
        log(`💰 월가상단이 ${CARAVAN_WAIT}초간 기다립니다 — 도착 후 클릭하면 상점`, 't-win');
      } else {
        log(`💰 월가상단을 향해 이동 — ${CARAVAN_WAIT_RANGE}m 밖이라 상단은 계속 이동합니다`, 't-info');
      }
    });
    // ⚠ anchor는 반드시 'bottom' — 'center'로 두면 줌아웃에서 상단이 남쪽(경기도)으로 밀려 보인다.
    //   표시 상자가 121px이고 transform-origin이 bottom center라, 줌아웃(--bs 0.4)에서
    //   그림이 '박스 아래쪽'으로 수축한다. anchor가 center면 그 아래쪽이 실제 좌표보다
    //   수십 px 남쪽이고, 전국 줌아웃에서는 큰 거리 오차로 보인다 (실제 신고된 현상).
    //   다른 건물 마커는 전부 bottom이라 이 문제가 없었다.
    cv.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat(pointAlong(caravanPath, cv.progress)).addTo(map);
    addTip(el, `🐫 월가상단(月街) (강남 4국 대순환)\n`
      + `${CARAVAN_TIER}등급 무기 — ${weaponNameOf(CARAVAN_TIER, 'inf')}·${weaponNameOf(CARAVAN_TIER, 'arc')}·${weaponNameOf(CARAVAN_TIER, 'spear')}\n`
      + `공격력 ${pctUp(weaponOf(CARAVAN_TIER).atk)} · ${weaponOf(CARAVAN_TIER).price}냥\n클릭 → 멀면 이동, 가까우면 상점`);
    caravans.push(cv);
  }
}
// 플레이어와 가장 가까운 상단까지 거리
function nearestCaravanDist() {
  if (!caravanPath || !player) return Infinity;
  let best = Infinity;
  for (const c of caravans) best = Math.min(best, haversine(player.pos, pointAlong(caravanPath, c.progress)));
  return best;
}
function tickCaravan(gdt) {
  if (!caravanPath) return;
  for (const c of caravans) {
    const waiting = gameTime < c.waitUntil;
    if (!waiting) { // 유저가 부른 동안엔 제자리에서 대기
      c.progress += BASE_SPEED * CARAVAN_SPEED_MUL * gdt; // 행군 절반 속도 — 추격 가능
      if (c.progress >= caravanPath.total) c.progress -= caravanPath.total;
      c.marker.setLngLat(pointAlong(caravanPath, c.progress));
      // 진행 방향 반전: 낙타 아트 기본=오른쪽 향함 → 서쪽으로 갈 때 내부 시트만 좌우반전
      const dd = 8;
      const pa = pointAlong(caravanPath, Math.max(0, c.progress - dd));
      const pb = pointAlong(caravanPath, Math.min(caravanPath.total, c.progress + dd));
      c.el.classList.toggle('sail-left', (pb[0] - pa[0]) < 0);
    }
    const lab = c.el.querySelector('.caravan-label');
    if (lab) lab.textContent = waiting ? `월가상단 대기 ${Math.ceil(c.waitUntil - gameTime)}초` : '월가상단(月街)';
    c.el.classList.toggle('waiting', waiting);
  }
  // 멀어지면 상점 자동 닫힘
  if (!document.getElementById('shop').classList.contains('hidden') && !activeShop()) {
    document.getElementById('shop').classList.add('hidden');
  }
}

/* ==================== 지원군 지역 (경기·인천) ==================== */
/* (supportFlagSVG는 폐기·삭제됨 — 깃발 대신 지방성 vill.png 스프라이트 사용) */
/* ⚠ 시즌0 미참조 — 지우지 말 것 (2026-07-29 점검 E, 보존 판정)
 * 아래 CITY_HALL·POLICE_POS(각 33곳)는 initSupportFlags가 SUPPORT_GEO.features를 돌며
 * 읽는데, 강남판은 그 배열이 비어 있어(gangnam_dong.js) 한 번도 참조되지 않는다.
 * 죽은 데이터처럼 보이지만 ① 전부 OSM 실측·교차검증 좌표이고 ② 경기 지원군 계층
 * (PRIDE_STRATEGY 2절 ④ '동경')의 존치 여부가 아직 미결이다(같은 문서 8절 각주:
 * "다음 세션에서 확정 필요"). 되살릴 때는 SUPPORT_GEO만 채우면 그대로 동작한다. */
// 경기·인천 시청/군청 실제 좌표 (지방성 위치 — bbox 중심 대신 청사에 세움)
const CITY_HALL = {
  '고양시': [126.8320, 37.6584], '파주시': [126.7799, 37.7601], '김포시': [126.7157, 37.6152],
  '양주시': [127.0459, 37.7852], '동두천시': [127.0606, 37.9036], '연천군': [127.0748, 38.0965],
  '의정부시': [127.0338, 37.7383], '포천시': [127.2003, 37.8949], '가평군': [127.5096, 37.8315],
  '남양주시': [127.2165, 37.6360], '구리시': [127.1296, 37.5943], '하남시': [127.2149, 37.5393],
  '양평군': [127.4875, 37.4917], '여주시': [127.6370, 37.2983],
  '부천시': [126.7660, 37.5035], '광명시': [126.8665, 37.4787], '시흥시': [126.8031, 37.3800],
  '안산시': [126.8309, 37.3219], '화성시': [126.8314, 37.1994], '평택시': [127.1128, 36.9921],
  '강화군': [126.4880, 37.7469], '인천': [126.7052, 37.4563],
  '성남시': [127.1266, 37.4200], '수원시': [127.0287, 37.2636], '과천시': [126.9877, 37.4292],
  '안양시': [126.9568, 37.3943], '군포시': [126.9353, 37.3616], '의왕시': [126.9682, 37.3448],
  '용인시': [127.1776, 37.2411], '오산시': [127.0775, 37.1499], '이천시': [127.4350, 37.2721],
  '광주시': [127.2551, 37.4292], '안성시': [127.2798, 37.0080],
};
// 각 지방도시 경찰서 실좌표 (지방군영 위치) — OSM Nominatim 실측, 시청 25km 이내 교차검증
const POLICE_POS = {
  '양평군': [127.485, 37.48225], '가평군': [127.51505, 37.82548], '연천군': [127.07375, 38.0983],
  '여주시': [127.63575, 37.29397], '포천시': [127.21821, 37.88765], '양주시': [127.05172, 37.77913],
  '광주시': [127.2396, 37.40844], '화성시': [126.82195, 37.1913], '김포시': [126.68138, 37.63729],
  '안성시': [127.25134, 36.99833], '이천시': [127.43475, 37.27348], '파주시': [126.7786, 37.75373],
  '용인시': [127.19823, 37.23458], '하남시': [127.22448, 37.52318], '의왕시': [126.97385, 37.34518],
  '군포시': [126.93609, 37.36051], '시흥시': [126.78789, 37.37623], '오산시': [127.08221, 37.15367],
  '남양주시': [127.21603, 37.59058], '구리시': [127.12905, 37.58722], '과천시': [126.98998, 37.42932],
  '고양시': [126.82958, 37.6283], '안산시': [126.82924, 37.3217], '동두천시': [127.04649, 37.91026],
  '평택시': [127.091, 36.99475], '광명시': [126.86782, 37.47415], '부천시': [126.82452, 37.46848],
  '안양시': [126.9528, 37.38984], '의정부시': [127.03398, 37.74343], '성남시': [127.12757, 37.44192],
  '수원시': [127.03999, 37.26516], '강화군': [126.48691, 37.74724], '인천': [126.70739, 37.44196],
};
/* 읍·면 행정복지센터 (upmyun.png 배치) — 색=부모 시·군 진영. k: wei/shu/wu.
 * upmyun.png 열: 0=백제·1=고구려·2=신라 (UPMYUN_COL). 좌표 OSM 지오코딩 + 폴리곤(supportAt) 검증 (옛 부모 시트 · 시즌0 미사용) */
const UPMYUN_COL = { shu: 0, wei: 1, wu: 2, jin: 1 }; // jin=파랑 열 재사용
const UPMYUN = {}; // 시즌0: 읍·면 지원 시스템 비활성 (맵이 좁아 불필요 — 데이터만 비움)
const upmyunCd = {}; // 읍·면명 → 재수령 가능 gameTime
/* 부락 지원품 — 아군 읍·면에 도착해 클릭하면 금 + 인삼. 인삼은 GINSENG_MAX개까지만 보유 */
function claimUpmyun(name, o) {
  if (!player || player.state === 'dead') return;
  if (o.k !== playerKingdom) { log(`🏘 ${name}은(는) ${KINGDOMS[o.k].label} 영토 — 아군 읍·면에서만 지원품을 받습니다`, 't-info'); return; }
  if (haversine(player.pos, o.pos) > TUNE.UPMYUN_RADIUS) {
    commandMove(o.pos.slice(), '🏘');
    log(`🏘 ${name}으로 이동 — 도착 후 클릭하면 부락 지원품 수령`, 't-info');
    return;
  }
  if (upmyunCd[name] && gameTime < upmyunCd[name]) {
    log(`🏘 ${name} 부락은 이미 지원했습니다 — ${Math.ceil((upmyunCd[name] - gameTime) / 60)}분 뒤 재수령`, 't-info');
    return;
  }
  upmyunCd[name] = gameTime + TUNE.UPMYUN_COOLDOWN;
  const gold = addGold(TUNE.UPMYUN_GOLD);
  const before = player.ginseng || 0;
  player.ginseng = Math.min(TUNE.GINSENG_MAX, before + TUNE.UPMYUN_GINSENG);
  const got = player.ginseng - before; // 최대치 초과분은 버려짐
  floatText(player.pos, `🎁 부락 지원품 +${gold}냥`, true);
  log(`🎁 ${name} 부락 지원품! +${gold}냥 · 🌿인삼 +${got}개 (보유 ${player.ginseng}/${TUNE.GINSENG_MAX})`
    + (got < TUNE.UPMYUN_GINSENG ? ' — 인삼 최대치라 일부만 수령' : ''), 't-win');
  updateHUD();
}
function initUpmyun() {
  for (const [name, o] of Object.entries(UPMYUN)) {
    const K = KINGDOMS[o.k]; if (!K) continue;
    const el = document.createElement('div');
    el.className = 'upmyun-marker';
    el.innerHTML = `<div class="bldg-sprite upmyun-sprite u${UPMYUN_COL[o.k]}"></div><span class="upmyun-label" style="border-color:${K.color}">${name}</span>`;
    el.addEventListener('click', ev => { ev.stopPropagation(); claimUpmyun(name, o); });
    new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(o.pos).addTo(map);
    addTip(el, `🏘 ${name} (${K.label} 영토 · 읍·면 행정복지센터)\n아군이면 클릭 → 부락 지원품 `
      + `(${TUNE.UPMYUN_GOLD}냥 + 🌿인삼 ${TUNE.UPMYUN_GINSENG}개 · ${Math.round(TUNE.UPMYUN_COOLDOWN / 60)}분마다)`, o.pos);
  }
}
const SUPPORT_MIN_SEP = 380; // 지방성(시청)과 지방군영(경찰서)이 이보다 가까우면 군영을 바깥으로 밀어 겹침 방지(m)
/* 지방성·병영 런타임 상태 + 신규 시스템(방문 보상·특수아이템·도시 공격) */
const supportSites = [];   // { city, kingdom, castlePos, barrPos }
const villageCd = {};      // city → 지방성 재보상 가능 gameTime
const barrackCd = {};      // city → 병영 재시도 가능 gameTime
const cityAttackCd = {};   // city → 재공격 가능 실시간(ms)
let specialNextAt = 0;     // 다음 특수아이템 소환 실시간(ms)
let specialWindowUntil = 0;// 현재 특수아이템 획득 가능 마감 실시간(ms)
let specialClaimed = false;// 이번 창에서 이미 획득했는지
function initSupportFlags() {
  const cityK = {};
  for (const f of SUPPORT_GEO.features) cityK[f.properties.city] = f.properties.kingdom;
  Object.keys(cityK).forEach((city) => {
    const k = cityK[city];
    if (!k || !KINGDOMS[k]) return;
    const hallPos = CITY_HALL[city] || SUPPORT_CENTERS[city];
    if (!hallPos) return;
    const color = KINGDOMS[k].color;
    const short = city.replace(/[시군]$/, ''); // 평택시 → 평택, 인천 → 인천
    const vN = BLDG_COL[k];                      // 건물 3종 = 진영 시트(0=고구려 파랑·1=백제 초록·2=신라 빨강) (옛 부모 시트 · 시즌0 미사용)

    // 지방군영 위치(경찰서) — 시청과 너무 가까우면 바깥으로 밀어 겹침 방지
    let barrPos = POLICE_POS[city] ? POLICE_POS[city].slice() : null;
    if (barrPos) {
      const d = haversine(hallPos, barrPos);
      if (d < SUPPORT_MIN_SEP) {
        const brg = d > 5 ? bearingBetween(hallPos, barrPos) : 45;
        barrPos = offsetPoint(hallPos, SUPPORT_MIN_SEP, brg);
      }
    }
    const site = { city, kingdom: k, castlePos: hallPos.slice(), barrPos };
    supportSites.push(site);
    // 아군/적군 판정은 출정 후에야 정해지므로(초기화는 출정 전) 클릭·툴팁 시점에 동적으로 한다.
    const allyTip = (label, mineTxt, foeTxt) => () =>
      site.kingdom === playerKingdom ? `🏯 ${label} · 아군\n${mineTxt}` : `⚔ ${label} · 적군\n${foeTxt}`;
    const bindSite = (el, pos, kind, mineTxt) => {
      el.addEventListener('click', ev => {
        ev.stopPropagation();
        // 아군: 성=클릭 수령(멀면 진군) · 군영=이동(도착하면 자동 보급) / 적군: 공격
        if (site.kingdom !== playerKingdom) attackCity(site, kind);
        else if (kind === '성') claimVillage(site);
        else commandMove(pos.slice());
      });
      addTip(el, allyTip(`${kind === '성' ? short + '성' : short + '군영'} (${KINGDOMS[k].label})`, mineTxt,
        `클릭 → 공격 (수비군 ${TUNE.CITY_HP}명 · 공격 후 ${TUNE.CITY_ATTACK_CD_HOURS}시간 재공격 불가)\n`
        + `⚠ 세력권(${TUNE.VILLAGE_RADIUS}m) 안에서는 공/방 -${Math.round(TUNE.VILLAGE_DEBUFF * 100)}%`));
    };

    // 지방성 (vill.png 3종) — 시청/군청. 아군=방문 시 본군 지원(금), 적군=클릭 공격
    const castle = document.createElement('div');
    castle.className = 'vill-marker';
    castle.innerHTML = `<div class="bldg-sprite vill-sprite v${vN}"></div><span class="vill-label" style="border-color:${color}">${short}성</span>`;
    new maplibregl.Marker({ element: castle, anchor: 'bottom' }).setLngLat(hallPos).addTo(map);
    bindSite(castle, hallPos, '성', `클릭 → 진군, 도착 후 클릭하면 지원 수령 — ${TUNE.VILLAGE_GOLD}냥 + 공/방 `
      + `+${Math.round(TUNE.VILLAGE_BUFF_BONUS * 100)}% ${Math.round(villageBuffDuration(hallPos) / 60)}분 `
      + `(서울에서 멀수록 김 · ${Math.round(TUNE.VILLAGE_COOLDOWN / 60)}분마다)`);

    // 지방군영 (vill_barr.png 3종) — 경찰서. 아군=특수 물자, 적군=클릭 공격
    if (barrPos) {
      const barr = document.createElement('div');
      barr.className = 'barr-marker';
      barr.innerHTML = `<div class="bldg-sprite barr-sprite b${vN}"></div><span class="barr-label" style="border-color:${color}">${short}군영</span>`;
      new maplibregl.Marker({ element: barr, anchor: 'bottom' }).setLngLat(barrPos).addTo(map);
      bindSite(barr, barrPos, '군영', `방문하면 보급 — ${TUNE.BARRACK_GOLD}냥 + 🌿인삼 ${TUNE.BARRACK_GINSENG}개 `
        + `(${Math.round(TUNE.VILLAGE_COOLDOWN / 60)}분마다) · 유니크 보급품은 ${TUNE.SPECIAL_SPAWN_HOURS}시간마다 소환(꽝 있음)`);
    }
  });
}
const cityDefenders = {}; // city → 성 수비군 Squad (전투로 함락). 성 체력 = 수비군 병력
/* 적국 지방 도시 공격 (표현: '공격'). 성엔 수비군(CITY_HP명)이 지키며, 일반 전투로 깎는다.
 * 1개 부대(100명)로는 벅차다(수비군이 5배). 철회·후퇴 자유(무료). 함락 시 쿨다운 */
function attackCity(site, kind) {
  if (!player || ['dead', 'retreat', 'ferry'].includes(player.state)) return;
  const target = kind === '성' ? site.castlePos : site.barrPos;
  if (!target) return;
  const now = Date.now();
  if (cityAttackCd[site.city] && now < cityAttackCd[site.city]) {
    log(`⛔ ${site.city}은(는) 함락 후 방어 재정비 중 — ${Math.ceil((cityAttackCd[site.city] - now) / 60000)}분 뒤 재공격 가능`, 't-info');
    return;
  }
  if (haversine(player.pos, target) > 1200) { // 멀면 진군 먼저
    commandMove(target.slice(), '⚔');
    log(`⚔ ${site.city} ${kind}으로 진군 — 도착(1.2km 이내) 후 다시 클릭하면 공격 개시`, 't-info');
    return;
  }
  if (player.state === 'battle') { log('⚔️ 이미 교전 중입니다', 't-battle'); return; }
  // 성 수비군 소환(없으면) — 성 체력 = CITY_HP. 성의 병종에 맞춰 방어
  let d = cityDefenders[site.city];
  if (!d || d.state === 'dead') {
    // guShort는 서울 '구' 전용 — 지방 도시는 시/군 접미사를 떼서 '수원 수비군' 형태로
    d = new Squad('enemy', 'inf', target.slice(), `${site.city.replace(/[시군]$/, '')} 수비군`, TUNE.CITY_HP, site.kingdom);
    d.garrison = site.city;      // 이동 AI 없음 (고정 방어)
    d.cityDefender = site.city;  // 성 수비군 표식 (함락 처리)
    d.revealed = true; d.renderChar();
    enemies.push(d);
    cityDefenders[site.city] = d;
    log(`⚔ ${site.city} ${kind} 공격 개시! 수비군 ${TUNE.CITY_HP}명 — 1개 부대로는 벅차다 (철회·후퇴 무료)`, 't-battle');
  }
  commandAttack(d); // 수비군 타겟팅 → 접근 시 자동 교전
}
/* 아군 지방성(금+거리비례 버프)·병영(금·인삼·유니크) 방문 보상 + 유니크 소환 창 (플레이어 전용) */
function tickSupport() {
  if (!player || ['dead', 'retreat', 'ferry', 'battle'].includes(player.state)) return;
  // 시즌0은 SUPPORT_GEO가 빈 데이터라 지방성·군영이 0개다. 가드가 없으면 아래 특수물자
  // 타이머만 돌아 SPECIAL_SPAWN_HOURS마다 "군영을 방문해 확인하세요"라는 갈 곳 없는
  // 안내가 로그에 찍힌다(유령 방송). 부모판은 33개 도시가 있어 이 가드가 no-op.
  if (!supportSites.length) return;
  const now = Date.now();
  if (specialNextAt === 0) specialNextAt = now + TUNE.SPECIAL_SPAWN_HOURS * 3600 * 1000;
  if (now >= specialNextAt) { // 특수 물자 소환 창 열기
    specialWindowUntil = now + TUNE.SPECIAL_LIFE_HOURS * 3600 * 1000;
    specialNextAt = now + TUNE.SPECIAL_SPAWN_HOURS * 3600 * 1000;
    specialClaimed = false;
    log('✨ 유니크 보급품이 지방 군영에 도착했습니다 — 아군 군영을 방문해 확인하세요', 't-win');
  }
  for (const s of supportSites) {
    if (s.kingdom !== playerKingdom) {
      // 적국 성 반경 진입 = 적진 압박. 공/방 -VILLAGE_DEBUFF 일괄(거리 무관), 머무는 동안 갱신
      if (haversine(player.pos, s.castlePos) < TUNE.VILLAGE_RADIUS) {
        const fresh = !player.villageDebuffOn;
        player.villageDebuffUntil = gameTime + TUNE.VILLAGE_DEBUFF_DUR;
        if (fresh) {
          floatText(player.pos, `⚠ 적진! 공/방 -${Math.round(TUNE.VILLAGE_DEBUFF * 100)}%`, false);
          log(`⚠ ${s.city}성(적국) 세력권 — 공/방 -${Math.round(TUNE.VILLAGE_DEBUFF * 100)}%`, 't-info');
        }
      }
      continue; // 적 도시의 보상은 없음 (성·군영 모두 공격 대상)
    }
    // 아군 성 버프는 자동 수령이 아니라 '가서 클릭' — claimVillage는 성 마커 클릭에서 호출
    if (s.barrPos && haversine(player.pos, s.barrPos) < TUNE.VILLAGE_RADIUS
        && (!barrackCd[s.city] || gameTime > barrackCd[s.city])) {
      barrackCd[s.city] = gameTime + TUNE.VILLAGE_COOLDOWN;
      claimBarracks(s.city);
    }
  }
}
/* ---------- 아군 지방성: 거리 비례 버프 ----------
 * 버프 종류는 모든 성이 동일(공/방 +VILLAGE_BUFF_BONUS). 지속만 서울에서 먼 성일수록 길다
 * (근거리 10분 → 원거리 30분, 사이는 거리 비례). ※ 기본 셋팅 — 세부 수치는 추후 조정 */
const SEOUL_CENTER = [126.9780, 37.5665]; // 서울시청 — 거리 기준점
function villageBuffDuration(pos) {
  const km = haversine(pos, SEOUL_CENTER) / 1000;
  const span = Math.max(1, TUNE.VILLAGE_BUFF_FAR_KM - TUNE.VILLAGE_BUFF_NEAR_KM);
  const t = Math.max(0, Math.min(1, (km - TUNE.VILLAGE_BUFF_NEAR_KM) / span));
  return TUNE.VILLAGE_BUFF_MIN + t * (TUNE.VILLAGE_BUFF_MAX - TUNE.VILLAGE_BUFF_MIN);
}
/* 아군 성 클릭 → 멀면 진군, VILLAGE_RADIUS 안이면 수령 (자동 수령 아님) */
function claimVillage(s) {
  if (!player || player.state === 'dead') return;
  if (s.kingdom !== playerKingdom) return; // 적국 성은 공격 대상 — 보상 없음
  if (haversine(player.pos, s.castlePos) > TUNE.VILLAGE_RADIUS) {
    commandMove(s.castlePos.slice(), '🏯');
    log(`🏯 ${s.city}성으로 진군 — 도착 후 클릭하면 지원 수령`, 't-info');
    return;
  }
  if (villageCd[s.city] && gameTime < villageCd[s.city]) {
    log(`🏯 ${s.city}성은 이미 지원했습니다 — ${Math.ceil((villageCd[s.city] - gameTime) / 60)}분 뒤 재수령`, 't-info');
    return;
  }
  villageCd[s.city] = gameTime + TUNE.VILLAGE_COOLDOWN;
  const gold = addGold(TUNE.VILLAGE_GOLD);
  const dur = villageBuffDuration(s.castlePos);
  // 남은 버프보다 긴 경우에만 갱신 (먼 성의 긴 버프가 가까운 성 방문으로 깎이지 않게)
  const until = gameTime + dur;
  if (until > player.villageUntil) player.villageUntil = until;
  const pct = Math.round(TUNE.VILLAGE_BUFF_BONUS * 100);
  const min = Math.round(dur / 60);
  floatText(player.pos, `🏯 ${s.city}성 지원 +${gold}냥`, true);
  log(`🏯 ${s.city}성이 본군을 지원합니다 — +${gold}냥 · 공/방 +${pct}% ${min}분 (거리 비례)`, 't-win');
  updateHUD();
}
/* ---------- 아군 지방군영: 보급 (금·인삼 + 유니크 아이템) ---------- */
/* 유니크 아이템 = 추후 지정(무기 · 랜덤 요소). 여기에 등록만 하면 인벤토리에 자동 노출된다.
 * 형식: { icon, name, desc, atk? } — atk를 넣으면 전투 반영은 별도 연결 필요 */
/* ⚠ UNIQUE_ITEMS 는 2026-08-08 로 js/data.js 로 옮겼다 — 에셋 툴이 적어 주는 item_defs.js 를
 *   읽는 표이고, 헌법상 **표는 data.js**다(엔진 파일엔 해석기만). 여기서는 쓰기만 한다. */
function claimBarracks(city) {
  const gold = addGold(TUNE.BARRACK_GOLD);
  const before = player.ginseng || 0;
  player.ginseng = Math.min(TUNE.GINSENG_MAX, before + TUNE.BARRACK_GINSENG);
  const gin = player.ginseng - before;
  floatText(player.pos, `📦 ${city} 군영 보급 +${gold}냥`, true);
  log(`📦 ${city} 군영 보급! +${gold}냥 · 🌿인삼 +${gin}개 (보유 ${player.ginseng}/${TUNE.GINSENG_MAX})`
    + (gin < TUNE.BARRACK_GINSENG ? ' — 인삼 최대치라 일부만 수령' : ''), 't-win');
  tryUniqueDrop(city);
  updateHUD();
}
/* 유니크 보급품 시도 — 특수 물자 소환 창(SPECIAL_*)이 열려 있을 때만. 목록이 비면 안내만 */
function tryUniqueDrop(city) {
  if (Date.now() > specialWindowUntil || specialClaimed) return;
  specialClaimed = true;
  if (Math.random() * 100 < TUNE.SPECIAL_DUD_PCT) {
    floatText(player.pos, '💥 꽝!', false);
    log(`💥 ${city} 군영 유니크 보급품 — 꽝! (다음 소환 기회에)`, 't-info');
    return;
  }
  if (!UNIQUE_ITEMS.length) { // 아직 아이템 미지정 — 자리만 잡아둔 상태
    log(`✨ ${city} 군영에서 유니크 보급품 발견! — 아이템 목록은 추후 지정 (현재 미획득)`, 't-info');
    return;
  }
  /* 2026-08-15 — 여기만 옛 '즉시 장착' 길로 남아 있었다. 이번 시즌 제외 계열을 끼우고
   * 끼고 있던 장비를 말없이 버리던 자리라, mobLootDrop과 같은 가방 경유로 맞춘다. */
  // 유통 티어가 1·3·6뿐이라 >=4 필터는 자동으로 상급 전용 경로가 된다.
  const pool = ITEM_POOL.filter(d => itemTier(d) >= 4);
  const d = rand(pool.length ? pool : ITEM_POOL);
  if (!bagAdd(d.id)) {
    log(`🎒 가방이 가득 차 ${city} 군영 보급품을 못 받았습니다 — 쓰지 않는 것을 상점에 파세요`, 't-info');
    return;
  }
  floatText(player.pos, `✨ ${d.name}!`, true);
  log(`✨ ${city} 군영에서 유니크 [${d.name}] 획득 (${itemTierLabel(d)}) — ${itemStatText(d.stats) || '(수치 없음)'}`
    + (itemUsable(d, player.type) ? ' · 가방에서 눌러 장착' : ` · ${itemWhyNot(d, player.type)}이라 팔 물건입니다`), 't-win');
  renderInventory();
}

/* ==================== 전통시장 · 무기창고 (SUB BUILDING) ==================== */
/* 전통시장 — 각 구의 실제 전통시장 좌표 (OSM Overpass 실측, 용산=중립 제외).
 * 이전에는 병참에서 420m 오프셋한 가짜 좌표라, 병참↔구청 간격이 좁은 구(노원 등)에서
 * 시장이 구청 위에 정확히 겹쳐 찍혔다. 실좌표 전환으로 해소.
 * 선정 기준: 구 경계 내부(seoul_gu 폴리곤 검증) + 기존 거점 전체와 최대 이격
 *            (최소 388m·평균 1.1km 확보) + OSM amenity=marketplace 우선. */
const MARKET_POS = {
  // 3구 실좌표만 재활용 — 소속 동 폴리곤 검증 완료 (신사시장 실소재지=압구정동)
  '압구정동': { pos: [127.02841, 37.53229], name: '신사시장' },
  '방배동':   { pos: [126.98896, 37.49211], name: '이수중앙시장' },
  '마천동':   { pos: [127.15039, 37.49805], name: '마천시장' },
};
// 무기창고: 진영당 1개 — 병종 변경(UNIT_CHANGE_COST냥). 진영별 이미지 (jin=파랑+색조)
const ARMORY_POS = {
  '반포동':   { pos: offsetPoint(DONG_CENTER['반포동'], 420, 200), k: 'wei' },
  '압구정동': { pos: offsetPoint(DONG_CENTER['압구정동'], 420, 250), k: 'wu' },
  '잠실동':   { pos: offsetPoint(DONG_CENTER['잠실동'], 420, 30), k: 'shu' },
  '대치동':   { pos: [127.0668, 37.50972], k: 'jin' }, // 강남경찰서 실좌표 (대치동)
};
const MARKET_RADIUS = 150; // 전통시장/무기창고 이용 반경(m)
function initSubBuildings() {
  // 전통시장 — 각 구의 실제 시장 좌표(MARKET_POS). 아이템 판매는 추후 등록
  for (const [gu, m] of Object.entries(MARKET_POS)) {
    const pos = m.pos;
    const el = document.createElement('div');
    el.className = 'market-marker';
    el.innerHTML = `<div class="market-sprite"></div><span class="market-label">${m.name}</span>`;
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (player && haversine(player.pos, pos) <= MARKET_RADIUS) {
        // 적국 시장에서는 사고팔 수 없다 (아군 지역에서만)
        if (!onOwnLand(pos)) log(`🏪 ${m.name} — 적국 시설은 이용할 수 없습니다`, 't-info');
        else log(`🏪 ${m.name} — 아이템 판매 준비 중(추후 등록)`, 't-info');
      }
      else commandMove(pos.slice(), '🏪');
    });
    new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(pos).addTo(map);
    addTip(el, `🏪 ${m.name} (${guShort(gu)}성 전통시장)\n아이템 판매 — 추후 등록 예정`);
  }
  // 무기창고 — 주요거점 3구 경찰서. 병종 변경
  for (const [gu, o] of Object.entries(ARMORY_POS)) {
    const el = document.createElement('div');
    el.className = 'armory-marker';
    el.innerHTML = `<div class="armory-sprite armory-${o.k}"></div><span class="armory-label" style="border-color:${KINGDOMS[o.k].color}">${guShort(gu)} 무기창고</span>`;
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (!player) return;
      if (haversine(player.pos, o.pos) <= MARKET_RADIUS) {
        // 적국 무기창고에서는 병종을 바꿀 수 없다 (아군 지역에서만)
        if (!onOwnLand(o.pos)) { log(`🛠 ${guShort(gu)} 무기창고 — 적국 시설은 이용할 수 없습니다`, 't-info'); return; }
        openArmory();
      }
      else { commandMove(o.pos.slice(), '🛠'); log(`🛠 ${guShort(gu)} 무기창고로 이동 — 도착 후 클릭하면 병종 변경`, 't-info'); }
    });
    new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(o.pos).addTo(map);
    addTip(el, `🛠 ${guShort(gu)} 무기창고 (${KINGDOMS[o.k].label})\n병종 변경 — ${TUNE.UNIT_CHANGE_COST}냥 (보병/궁병/창병)`);
  }
}
function openArmory() {
  if (!player) return;
  if (!Object.values(ARMORY_POS).some(o => haversine(player.pos, o.pos) <= MARKET_RADIUS)) { log('🛠 무기창고에 가까이 가세요', 't-info'); return; }
  renderArmory();
  const panel = document.getElementById('armory');
  const wasHidden = panel.classList.contains('hidden');
  panel.classList.remove('hidden');
  if (wasHidden && typeof playEtcSound === 'function') playEtcSound('uiOpen');
}
function renderArmory() {
  document.getElementById('armory-gold').textContent = player ? player.gold : 0;
  const box = document.getElementById('armory-items'); box.innerHTML = '';
  // ⚠ .npc 갈래(영웅)는 상점에 안 판다 — 병종 전환으로 대장군이 될 수는 없다
  for (const [t, info] of Object.entries(TYPES)) {
    if (info.npc) continue;
    const cur = player && player.type === t;
    const canBuy = player && !cur && player.gold >= TUNE.UNIT_CHANGE_COST && player.state !== 'battle';
    const row = document.createElement('div');
    row.className = 'shop-item' + (cur ? ' dim' : '');
    row.innerHTML = `<span class="shop-icon">${info.icon}</span>
      <span class="shop-info"><b>${info.name}</b><small>${cur ? '현재 병종' : '이 병종으로 변경'}</small></span>
      <button class="shop-buy" data-t="${t}" ${canBuy ? '' : 'disabled'}>${cur ? '보유중' : TUNE.UNIT_CHANGE_COST + '냥'}</button>`;
    box.appendChild(row);
  }
  box.querySelectorAll('.shop-buy:not([disabled])').forEach(b => b.addEventListener('click', () => changeUnitType(b.dataset.t)));
}
function changeUnitType(t) {
  if (!player || player.type === t || !TYPES[t] || player.gold < TUNE.UNIT_CHANGE_COST || player.state === 'battle') return;
  player.gold -= TUNE.UNIT_CHANGE_COST;
  player.type = t;
  const stashedWeapon = typeof stashIncompatibleWeaponForType === 'function'
    ? stashIncompatibleWeaponForType(t) : null;
  // ⚠ 병종이 바뀌면 최대 병력도 다시 계산해야 한다. 안 하면 창병(240)으로 병력을 채우고
  //   궁병으로 갈아타 240명짜리 궁병을 만드는 구멍이 생긴다(5냥이면 된다).
  player.recalcMax();  // 병종이 바뀌면 체력 배수도 바뀐다
  player.renderChar(); player.renderGauge(); updateHUD();
  floatText(player.pos, `🛠 ${TYPES[t].name} 전환!`, true);
  log(`🛠 병종 변경 완료! → ${player.typeName} (−${TUNE.UNIT_CHANGE_COST}냥, 남은 ${player.gold}냥)`, 't-win');
  if (stashedWeapon) log(`🎽 [${stashedWeapon.name}]은(는) 새 병종이 쓸 수 없어 가방으로 이동 · 기본 무기 자동 장착`, 't-info');
  renderArmory();
}

/* ==================== 나룻배 (한강 수상 이동) ==================== */
/* 나룻배 2척 — 남쪽/북쪽 뱃길이 서로 겹치지 않는 항로를 각자 왕복하고,
 * 각 나루터에서 FERRY_DWELL(현재 20게임초) 정차한다 (정차 중에 승·하선) */
const ferries = [];
function initFerry() {
  FERRY_ROUTES.forEach((route, r) => {
    const docks = FERRY_DOCKS.filter(d => d.route === r);
    const f = {
      route: r, name: route.name, short: route.short, docks,
      path: buildPath(FERRY_LANES[r]), // 나루터 직선이 아니라 한강 유로를 따라간다
      progress: 0, dir: 1, targetDock: null, dwellUntil: 0, atDock: -1,
    };
    const el = document.createElement('div');
    el.className = 'ferry-marker';
    // 나룻배 = 공통 단일 이미지(Boat_Bcasl-900.png, 진영무관). 시트 스프라이트 아님 → CSS .ferry-sprite에서 배경 지정
    el.innerHTML = `<div class="bldg-sprite ferry-sprite"></div><span class="ferry-label">${route.short} 나룻배</span>`;
    f.el = el;
    f.labelEl = el.querySelector('.ferry-label');
    // anchor 'bottom' — 상단과 같은 이유(줌아웃 시 남쪽으로 밀림). .bldg-sprite는 전부 bottom 기준이다.
    f.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(FERRY_LANES[r][0]).addTo(map);
    addTip(el, `⛵ ${route.name} 나룻배 (정원 ${FERRY_CAPACITY})\n${route.short} 나루터 ${docks.length}곳을 왕복 · 각 나루 ${FERRY_DWELL}초 정차\n승선 시 ${FERRY_SPEED_MUL}배속 (남쪽·북쪽 뱃길 항로는 서로 다름)`);
    ferries.push(f);

    docks.forEach((d, i) => {
      const dk = document.createElement('div');
      dk.className = 'dock-marker';
      dk.innerHTML = `<div class="dock-sprite"></div><span class="dock-label">${d.name}</span>`;
      dk.addEventListener('click', ev => {
        ev.stopPropagation();
        if (!player) return;
        if (player.state === 'ferry' && player.ferryRef === f) {
          f.targetDock = i;
          log(`⛵ ${d.name}에서 하선 예정`, 't-info');
        } else if (player.state === 'ferry') {
          log(`⛵ ${d.name}은(는) ${route.short} 항로 — 지금 탄 배는 다른 항로입니다`, 't-info');
        } else {
          commandMove(d.pos.slice()); // 나루터로 걸어가기
          log(`${DOCK_ICON} ${d.name}로 이동 — ${route.short} 나룻배가 정차하면 자동 승선`, 't-info');
        }
      });
      new maplibregl.Marker({ element: dk, anchor: 'bottom' }).setLngLat(d.pos).addTo(map);
      addTip(dk, `⚓ ${d.name} (${route.name})\n클릭 → 이곳으로 이동(또는 같은 항로 승선 중이면 하선 지정)`);
    });
  });
  // 북쪽 뱃길은 반대쪽 끝에서 출발 — 두 배가 항상 서로 다른 구간에 있도록
  if (ferries[1]) { ferries[1].progress = ferries[1].path.total; ferries[1].dir = -1; }
}
function ferryPos(f) { return pointAlong(f.path, f.progress); }
function dockNearFerry(f) {
  const fp = ferryPos(f);
  for (let i = 0; i < f.docks.length; i++) {
    // 강변 선착장은 항로(강 중심)에서 멀어 개별 도달반경 r을 둔다(없으면 기본 90m)
    if (haversine(fp, f.docks[i].pos) < (f.docks[i].r || FERRY_DOCK_RADIUS)) return i;
  }
  return -1;
}
function tickFerry(gdt) {
  for (const f of ferries) tickOneFerry(f, gdt);
}
function tickOneFerry(f, gdt) {
  if (!f.path) return;
  const dockIdx = dockNearFerry(f);
  // 나루터 진입 → 정차 시작 (같은 나루에서 중복 발동 방지)
  if (dockIdx >= 0 && dockIdx !== f.atDock) {
    f.atDock = dockIdx;
    // 정차는 실시간 기준(ms) — 게임시간으로 두면 배속만큼 초가 빨리 깎여 안내 초와 체감이 어긋난다
    f.dwellUntil = Date.now() + FERRY_DWELL * 1000;
  } else if (dockIdx < 0) {
    f.atDock = -1;
  }
  const dwelling = Date.now() < f.dwellUntil;
  if (!dwelling) { // 정차 중이 아닐 때만 전진 (왕복 핑퐁)
    f.progress += BASE_SPEED * FERRY_SPEED_MUL * gdt * f.dir;
    if (f.progress >= f.path.total) { f.progress = f.path.total; f.dir = -1; }
    if (f.progress <= 0) { f.progress = 0; f.dir = 1; }
  }
  const fp = ferryPos(f);
  f.marker.setLngLat(fp);
  // 진행 방향에 맞춰 배 좌우 반전 (아트 기본은 뱃머리=왼쪽/서쪽). 헌법 1조: 반전 transform은 내부 .ferry-sprite에만
  const dd = 8;
  const pa = pointAlong(f.path, Math.max(0, f.progress - dd));
  const pb = pointAlong(f.path, Math.min(f.path.total, f.progress + dd));
  const headEast = (pb[0] - pa[0]) * f.dir >= 0; // 진행방향 경도 증가 = 동쪽
  f.el.classList.toggle('sail-left', headEast); // 배 아트 기본=왼쪽(뱃머리 좌) → 동쪽 갈 때 좌우반전
  const riding = player && player.state === 'ferry' && player.ferryRef === f;
  f.el.classList.toggle('docked', dwelling);
  f.labelEl.textContent = dwelling
    ? `${f.short} 정차 ${Math.ceil((f.dwellUntil - Date.now()) / 1000)}초`
    : `${f.short} 나룻배 ${riding ? 1 : 0}/${FERRY_CAPACITY}`;

  if (!player || player.state === 'dead') return;
  if (riding) {
    // 탑승 중: 배를 따라 이동
    player.pos = fp.slice();
    player.marker.setLngLat(fp);
    player.shadowMarker.setLngLat(fp);
    // 목적 나루터 도착 → 하선 (목적지 미지정 시 종점에서 자동 하선)
    const atEnd = f.progress <= 0 || f.progress >= f.path.total;
    if ((f.targetDock !== null && dockIdx === f.targetDock) || (f.targetDock === null && atEnd)) {
      player.state = 'idle';
      player.ferryRef = null;
      f.targetDock = null;
      player.ferryCd = gameTime + 45; // 하선 후 45게임초간 재승선 방지 (즉시 재탑승 루프 차단)
      player.guName = guAt(player.pos);
      log(`⛵ ${dockIdx >= 0 ? f.docks[dockIdx].name : '나루터'}에서 하선했습니다`, 't-win');
    }
  } else if (!player.ferryRef && dwelling && dockIdx >= 0
             && ['idle', 'moving'].includes(player.state)
             && (!player.ferryCd || gameTime > player.ferryCd)
             && haversine(player.pos, f.docks[dockIdx].pos) < DOCK_BOARD_RADIUS) {
    // 정차 중인 배 + 나루터 반경 안 대기 → 자동 승선
    player.stop();
    player.state = 'ferry';
    player.ferryRef = f;
    f.targetDock = null;
    log(`⛵ [${f.docks[dockIdx].name}] ${f.name} 승선! 내릴 나루터(${f.short} 항로)를 클릭하세요`, 't-win');
  }
}

/* ==================== 학당 (주요 학원가) — 영구 연구 (강남 전용) ==================== */
const academyPending = {}; // key → {done(gameTime), inc, bonusKey} · 슬롯 추가해도 자동 대응
/* ---------- 진행 중 연구 저장/복원 (app.js 세이브가 호출) ----------
 * 연구비는 startResearch에서 '선불'로 빠지므로 저장 대상에서 빠지면 금만 사라진다.
 * 저장은 절대시각(done)이 아니라 '남은 초'로 — gameTime은 페이지를 새로 열면 0부터
 * 다시 세므로 절대시각을 그대로 담으면 복원 즉시 완성되거나 영영 안 끝난다.
 * 표(ACADEMY_RESEARCH)에 슬롯을 추가해도 이 두 함수는 그대로 동작한다. */
function academySnapshot() {
  const o = {};
  for (const [key, p] of Object.entries(academyPending)) o[key] = Math.max(0, Math.round(p.done - gameTime));
  return o;
}
function academyRestore(saved) {
  for (const k of Object.keys(academyPending)) delete academyPending[k]; // 직전 판의 연구 잔재 제거
  for (const [key, remain] of Object.entries(saved || {})) {
    if (!ACADEMY_RESEARCH[key]) continue;   // 표에서 없어진 항목(구 저장본) 무시
    const r = academySpec(key);             // 진영 오버라이드 반영 (대치 특전)
    if (r.soon) continue;                   // 예약 슬롯으로 되돌린 항목 무시
    academyPending[key] = { done: gameTime + Math.max(0, +remain || 0), inc: r.inc, bonusKey: r.bonusKey };
  }
}
function initAcademy() {
  for (const [k, a] of Object.entries(ACADEMY_POS)) {
    const el = document.createElement('div');
    el.className = 'train-marker academy-marker'; // 훈련도감 스프라이트 임시 재사용 (추후 전용 아트)
    el.innerHTML = `<div class="bldg-sprite train-sprite"></div><span class="train-label" style="border-color:${KINGDOMS[k].color}">📚 ${a.label || guShort(a.gu)} 일타학당</span>`;
    setSprite(el.querySelector('.train-sprite'), 'academy', 0, k);
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      if (!player) return;
      if (player.kingdom !== k) { log(`📚 ${a.name} 일타학당 — 적국 일타학당에서는 배울 수 없습니다`, 't-info'); return; }
      if (haversine(player.pos, a.pos) <= ACADEMY_RADIUS) { openAcademy(); return; }
      commandMove(a.pos.slice(), '📚');
      log(`📚 ${a.name} 일타학당으로 이동 — 도착(${ACADEMY_RADIUS}m 이내) 후 다시 클릭하면 연구`, 't-info');
    });
    new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(a.pos).addTo(map);
    addTip(el, () => `📚 ${a.name} 일타학당 (${KINGDOMS[k].label})\n병법(이속)·진법(공속)을 금으로 연구 — 효과 영구 누적\n`
      + (k === 'jin' ? '🎓 대치 일타학당 특전: 더 싸고 빠르다 (학원가 원탑)\n' : '')
      + `자기 진영 일타학당에서만 이용 가능`);
  }
}
function openAcademy() {
  const box = document.getElementById('academy-items'); box.innerHTML = '';
  const panel = document.getElementById('academy');
  const wasHidden = panel.classList.contains('hidden');
  panel.classList.remove('hidden');
  if (wasHidden && typeof playEtcSound === 'function') playEtcSound('uiOpen');
  document.getElementById('academy-gold').textContent = player ? player.gold : 0;
  for (const key of Object.keys(ACADEMY_RESEARCH)) {
    const r = academySpec(key);
    const row = document.createElement('div');
    row.className = 'shop-item' + (r.soon ? ' dim' : '');
    if (r.soon) { // 예약 슬롯 — 표에 수치를 채우면 바로 활성화된다
      row.innerHTML = `<span>${r.icon} <b>${r.name}</b> — ${r.stat}</span><span style="color:#8b95a8">🔒 준비중</span>`;
      box.appendChild(row); continue;
    }
    const bonus = player[r.bonusKey] || 0;
    const lv = academyLevel(key), maxed = lv >= r.max;
    const cost = academyCost(key);
    const pend = academyPending[key];
    const state = pend
      ? `⏳ 연구중 — ${Math.max(0, Math.ceil(pend.done - gameTime))}초 후 완성`
      : maxed
        ? `<span style="color:#4fc98a;font-weight:700">✔ 최대 단계</span>`
        : `<button class="mini-btn gold" data-k="${key}">연구 ${cost}냥 · ${Math.round(r.time / 60 * 10) / 10}분</button>`;
    row.innerHTML = `<span>${r.icon} <b>${r.name}</b> — ${r.stat} +${(r.inc * 100).toFixed(2)}% 영구`
      + ` <i style="color:#8b95a8">(Lv.${lv}/${r.max} · 현재 +${(bonus * 100).toFixed(2)}%)</i></span><span>${state}</span>`;
    box.appendChild(row);
  }
  box.querySelectorAll('button[data-k]').forEach(b => b.addEventListener('click', () => startResearch(b.dataset.k)));
}
/* 연구 단계 — 상한(max) 판정용. 누적 보너스를 1회 증가분으로 나눠 역산한다
 * (대치 오버라이드로 inc가 달라도 자기 진영 기준 단계가 나온다) */
document.addEventListener('DOMContentLoaded', () => {
  const x = document.getElementById('building-close');
  if (x) x.addEventListener('click', () => document.getElementById('building').classList.add('hidden'));
});
function academyLevel(key) {
  const r = academySpec(key);
  if (!player || !r.inc) return 0;
  return Math.round((player[r.bonusKey] || 0) / r.inc);
}
function startResearch(key) {
  const r = academySpec(key);
  if (!r || r.soon || academyPending[key]) return; // 예약 슬롯은 아직 연구 불가
  // 무한 반복 연구로 이속·공속이 인플레되는 것을 막는다 (스타크래프트 업그레이드 3단계와 같은 취지)
  if (academyLevel(key) >= r.max) { log(`${r.icon} [${r.name}]은 이미 최대 단계(Lv.${r.max})입니다`, 't-info'); return; }
  const cost = academyCost(key);
  if (player.gold < cost) { log(`💰 연구 비용 ${cost}냥이 부족합니다 (보유 ${player.gold}냥)`, 't-info'); return; }
  player.gold -= cost;
  academyPending[key] = { done: gameTime + r.time, inc: r.inc, bonusKey: r.bonusKey };
  log(`${r.icon} [${r.name}] 연구 시작! ${Math.round(r.time / 60 * 10) / 10}분 후 ${r.stat} +${(r.inc * 100).toFixed(2)}% (영구)`, 't-win');
  updateHUD(); openAcademy(); // 패널 갱신
}
/* ==================== 거점 건물 연구 (병참·훈련도감·치료소) ====================
 * 학당과 같은 계약이라 코드도 같은 모양으로 간다 — 연구는 플레이어에게 쌓이고(레벨),
 * 진행 중인 연구는 buildingPending 에 남아 시간이 지나면 완성된다.
 * ⚠ 학당의 academyPending 과 **따로** 둔 이유: 키가 겹칠 수 있고(둘 다 'tactics' 를 쓴다),
 *   섞으면 학당 연구가 건물 연구를 덮어쓴다. */
const buildingPending = {};   // "건물.트랙" → { done, b, t }
function bKey(b, t) { return `${b}.${t}`; }
function buildingSnapshot() {
  const o = {};
  for (const [k, p] of Object.entries(buildingPending)) o[k] = Math.max(0, Math.round(p.done - gameTime));
  return o;
}
function buildingRestore(saved) {
  for (const k of Object.keys(buildingPending)) delete buildingPending[k]; // 직전 판의 잔재 제거
  for (const [k, remain] of Object.entries(saved || {})) {
    const [b, t] = k.split('.');
    if (!BUILDING_RESEARCH[b] || !BUILDING_RESEARCH[b].tracks[t]) continue; // 표에서 없어진 항목 무시
    buildingPending[k] = { done: gameTime + Math.max(0, +remain || 0), b, t };
  }
}
let openBuildingKind = null;
function openBuilding(kind) {
  openBuildingKind = kind;
  const B = BUILDING_RESEARCH[kind];
  const box = document.getElementById('building-items'); box.innerHTML = '';
  const panel = document.getElementById('building');
  const wasHidden = panel.classList.contains('hidden');
  panel.classList.remove('hidden');
  if (wasHidden && typeof playEtcSound === 'function') playEtcSound('uiOpen');
  document.getElementById('building-title').textContent = `${B.icon} ${B.name} · 연구`;
  document.getElementById('building-gold').textContent = player ? player.gold : 0;
  document.getElementById('building-mode').textContent =
    `· 버프 발동 ${BUILDING_MODE_NAMES[buildingMode()]}`;
  for (const t of Object.keys(B.tracks)) {
    const tr = B.tracks[t], lv = bLv(kind, t), max = bMax(kind, t), pend = buildingPending[bKey(kind, t)];
    const row = document.createElement('div');
    row.className = 'shop-item';
    const maxed = lv >= max;
    const next = tr.vals()[Math.min(lv + 1, tr.vals().length - 1)];
    const state = pend
      ? `⏳ 연구중 — ${Math.max(0, Math.ceil(pend.done - gameTime))}초 후 완성`
      : maxed
        ? `<span style="color:#4fc98a;font-weight:700">✔ 최대 단계</span>`
        : `<button class="mini-btn gold" data-t="${t}">Lv.${lv + 1} ${bCost(lv + 1)}냥 · ${Math.round(TUNE.RESEARCH_TIME / 60 * 10) / 10}분</button>`;
    row.innerHTML = `<span>${tr.icon} <b>${tr.name}</b> — ${tr.stat} <b style="color:#ffcf3a">${tr.fmt(bVal(kind, t))}</b>`
      + ` <i style="color:#8b95a8">(Lv.${lv}/${max}${maxed ? '' : ` → ${tr.fmt(next)}`})</i>`
      + (tr.note ? `<br><i style="color:#8b95a8;font-size:11px">${tr.note}</i>` : '')
      + `</span><span>${state}</span>`;
    box.appendChild(row);
  }
  box.querySelectorAll('button[data-t]').forEach(b =>
    b.addEventListener('click', () => startBuildingResearch(kind, b.dataset.t)));
}
function startBuildingResearch(kind, t) {
  if (!player) return;
  const key = bKey(kind, t);
  if (buildingPending[key]) return;
  const lv = bLv(kind, t), max = bMax(kind, t);
  const tr = BUILDING_RESEARCH[kind].tracks[t];
  if (lv >= max) { log(`${tr.icon} [${tr.name}]은 이미 최대 단계(Lv.${max})입니다`, 't-info'); return; }
  const cost = bCost(lv + 1);
  if (player.gold < cost) { log(`💰 연구 비용 ${cost}냥이 부족합니다 (보유 ${player.gold}냥)`, 't-info'); return; }
  player.gold -= cost;
  buildingPending[key] = { done: gameTime + TUNE.RESEARCH_TIME, b: kind, t };
  log(`${tr.icon} [${tr.name}] Lv.${lv + 1} 연구 시작! ${Math.round(TUNE.RESEARCH_TIME / 60 * 10) / 10}분 후 완성`, 't-win');
  updateHUD(); openBuilding(kind);
}
function tickBuildingResearch() {
  if (!player) return;
  for (const key of Object.keys(buildingPending)) {
    const p = buildingPending[key];
    if (!p || gameTime < p.done) continue;
    delete buildingPending[key];
    const tr = BUILDING_RESEARCH[p.b].tracks[p.t];
    player[tr.key] = (player[tr.key] || 0) + 1;
    /* ⚠ 병참 신속보급은 **최대 병력**을 바꾼다 — 연구가 끝난 순간 다시 계산하지 않으면
     *   다음에 병참을 밟을 때까지 옛 상한이 남는다(돈은 냈는데 안 오르는 조용한 고장). */
    player.recalcMax(); player.renderGauge();
    floatText(player.pos, `${tr.icon} ${tr.name} Lv.${player[tr.key]}!`, true);
    log(`${tr.icon} [${tr.name}] 연구 완료 — Lv.${player[tr.key]}/${bMax(p.b, p.t)} · ${tr.stat} ${tr.fmt(bVal(p.b, p.t))}`, 't-win');
    if (typeof playEtcSound === 'function') playEtcSound('researchDone');
    if (!document.getElementById('building').classList.contains('hidden') && openBuildingKind === p.b)
      openBuilding(p.b);
    updateHUD();
  }
}
function tickAcademy() {
  if (!player) return;
  for (const key of Object.keys(academyPending)) {
    const p = academyPending[key];
    if (!p || gameTime < p.done) continue;
    delete academyPending[key];
    const r = ACADEMY_RESEARCH[key];
    player[p.bonusKey] = (player[p.bonusKey] || 0) + p.inc; // 슬롯이 늘어도 이 한 줄로 누적된다
    const total = player[p.bonusKey];
    const lv = academyLevel(key), spec = academySpec(key);
    floatText(player.pos, `${r.icon} ${r.name} 완성!`, true);
    log(`${r.icon} [${r.name}] 연구 완료 (Lv.${lv}/${spec.max}) — ${r.stat} 영구 +${(p.inc * 100).toFixed(2)}%`
      + ` (누적 +${(total * 100).toFixed(2)}%)${lv >= spec.max ? ' · 최대 단계 도달!' : ''}`, 't-win');
    if (typeof playEtcSound === 'function') playEtcSound('researchDone');
    if (typeof questTourEvent === 'function') questTourEvent('academy');
    if (!document.getElementById('academy').classList.contains('hidden')) openAcademy();
  }
}

/* ==================== sites 공개 수명주기 ====================
 * app/loop가 개별 기능을 하나씩 알지 않게 한다. 새 거점을 추가할 때 이 두 목록만 고치면
 * 초기화나 틱 호출을 조용히 빠뜨리지 않는다. */
function initSites() {
  initCastleShopPrompt();
  initMobLairs();
  initFerry();
  initCaravan();
  initAcademy();
  initSupportFlags();
  initUpmyun();
  initSubBuildings();
  initWorldPosts();
}
function tickSites(gdt, dt) {
  tickCastleShopPrompt();
  tickMobLairs();
  tickFerry(gdt);
  tickCaravan(gdt);
  tickWorldPost();
  tickAcademy();
  tickBuildingResearch();
  tickSupport(gdt, dt);
}
