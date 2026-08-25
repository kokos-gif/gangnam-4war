#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const html = readSrc(path.join(ROOT, 'index.html'));
const css = readSrc(path.join(ROOT, 'img/ui/wide_frames/frame-themes.css'));
const source = readSrc(path.join(ROOT, 'js/wide_frame_theme.js'));
const mainCss = readSrc(path.join(ROOT, 'style.css'));
const sitesSource = readSrc(path.join(ROOT, 'js/sites.js'));
const territorySource = readSrc(path.join(ROOT, 'js/territory.js'));
const menuSource = readSrc(path.join(ROOT, 'js/uimenu.js'));

// 2026-08-24 — 빠른칸은 HUD 옆에 서고 건너뛰기는 그 폭 계산에서 독립한다.
assert(mainCss.includes('--hud-right: calc(12px + var(--panel-w))'), '상단 UI 단일 출처가 없다');
assert(mainCss.includes('--dock-w: calc(var(--q-cols)'), '빠른칸 폭 계산이 변수로 안 빠졌다');
assert(!mainCss.includes('--dock-half'), '건너뛰기에 죽은 조작창 중심 계산이 남았다');
assert(/#action-dock \{[^}]*left:\s*calc\(var\(--hud-right\) \+ var\(--ui-gap\)\)/.test(mainCss),
  '빠른칸이 HUD 옆으로 이동하지 않았다');
assert(mainCss.includes('padding: var(--dock-pad)'), '빠른칸 여백이 변수가 아니다');
assert(/:root\s*\{[^}]*--dock-pad:\s*14px/.test(css),
  '액자 여백 14px 이 :root 까지 안 올라가 --dock-w 가 12px 어긋난다');
assert(!/#action-dock\.game-ui-frame\s*\{[^}]*padding:\s*14px/.test(css),
  '빠른칸 여백이 아직 두 곳에 적혀 있다');
assert(mainCss.includes('@media (max-width: 1100px)'), '퀘스트창 우하단 전환이 없다');
assert(mainCss.includes('@media (max-width: 980px)'), '빠른칸 좌측 정렬 전환이 없다');
assert(mainCss.includes('@media (max-width: 620px)'), '아주 좁은 창의 빠른칸 하단 전환이 없다');
/* 2026-08-25 — 넓은 화면과 720px 높이에서도 선택 무대 내용 사이 여백을 남긴다. */
assert(mainCss.includes('height: min(660px, 80vh)'),
  '선택 무대가 아직 70vh라 넓은 화면에서 내용이 넘친다');
assert(/#pick-stage \{[^}]*padding:\s*clamp\(16px, 2\.4vh, 28px\) 4%/.test(mainCss),
  '선택 무대 상하 여백이 화면 가로폭 기준 %다');
assert(!/@media \(max-height: 700px\)[\s\S]*?#pick-stage \{ height: 78vh; \}/.test(mainCss),
  '짧은 창 규칙이 새 기본 높이보다 무대를 줄인다');
assert(mainCss.includes('max-height: calc(100vh - var(--compact-dock-reserve) - 24px)'),
  '아주 좁은 창에서 HUD가 하단 빠른칸을 덮는다');
/* 2026-08-24(2차) — 건너뛰기 하나만 올리면 안 된다. 순서를 뒤집어 정보창이 맨 아래로 갔으므로
 * **하단 더미 전체**(정보창 + 그 위 건너뛰기)를 빠른칸 위로 올린다. */
assert(mainCss.includes('--tutorial-stack-bottom: calc(var(--compact-dock-reserve) + 20px)'),
  '좁은 화면에서 튜토리얼 하단 더미가 빠른칸을 덮는다');
assert(mainCss.includes('max-height: calc(100vh - 24px)'), 'HUD 가 화면 밖으로 넘친다');
/* 2026-08-25 — 사람 형상 설치. 자리표시 글자가 남으면 그림 위에 겹쳐 보인다. */
assert(mainCss.includes("--doll-img: url('img/ui/ui_hunan.webp')"), '장착창 사람 그림이 안 걸렸다');
assert(!mainCss.includes("content: '인물 그림 자리'"), '자리표시 글자가 그림 위에 남아 있다');
assert(/#doll-figure \{[^}]*width: 128px; height: 200px/.test(mainCss),
  '그림 상자를 좁히면 contain 이 투명 여백까지 맞추느라 인물이 같이 줄어든다(실측 75→59px)');
assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'ui_hunan.webp')), '사람 그림 파일이 없다');
assert(mainCss.includes('#panel-ticker.off, #quest-tour.off'), '퀘스트 표시 토글 규칙이 없다');
assert(html.includes('id="quest-toggle"'), '퀘스트 표시 버튼이 없다');
assert(menuSource.includes("wire('quest-toggle', 'quest-tour')"), '퀘스트 토글이 안 배선됐다');
{
  const viewStart = html.indexOf('<div id="view-btns"');
  const questStart = html.indexOf('<section id="quest-tour"', viewStart);
  const questEnd = html.indexOf('</section>', questStart);
  const viewEnd = html.indexOf('</div>', questEnd);
  assert(viewStart >= 0 && questStart > viewStart && questEnd > questStart && viewEnd > questEnd,
    '퀘스트창이 #view-btns 밖으로 옮겨졌다 — 여닫이가 놓친다');
}

assert(!html.includes('data-wide-frame-theme'), '폐기한 3종 테마 선택 버튼이 남았습니다');
assert(!html.includes('정보창 테마'), '폐기한 테마 선택 문구가 남았습니다');
/* 2026-08-19 계약 변경 — 그림과 9분할 숫자는 에셋 툴이 img/ui/frame-vars.css 에 적는다.
 * 이 파일에 숫자를 하드코딩하면 그림 크기와 어긋나 가운데가 사라진다(실제로 그랬다:
 * 3840x2160 기준 270/330 이 적혀 있는데 놓인 파일은 960x437 이었다). */
assert(!/--wide-info-frame-image:\s*none/.test(css), '그림 지정은 툴이 쓰는 frame-vars.css 몫입니다');
assert(!/border-image-slice:\s*\d/.test(css), '9분할 숫자를 여기 박으면 그림 크기와 어긋납니다');
assert(css.includes('border-image-source: var(--wide-info-frame-image'), '단일 프레임 변수가 공통 틀에 연결되지 않았습니다');
assert(css.includes('border-image-slice: var(--wide-info-frame-slice'), '분할값이 변수로 열려 있어야 합니다');
assert(css.includes('border-image-width: var(--wide-info-frame-width'), '테두리 두께가 변수로 열려 있어야 합니다');
/* 채우는 방식도 그림에 딸린 성질이다 — 변에 장식이 든 액자를 stretch 로 늘리면
 * 창이 넓을수록 장식이 뭉갠다(2026-08-22 실측). 툴이 고르게 열어 둔다. */
assert(css.includes('border-image-repeat: var(--wide-info-frame-repeat'), '채우는 방식이 변수로 열려 있어야 합니다');
assert(html.includes('img/ui/frame-vars.css'), '툴이 쓰는 규격 CSS 를 안 읽고 있습니다');
assert(css.includes('--wide-info-safe-x: 8.6%'));
assert(css.includes('--wide-info-safe-top: 7.03%'));
assert(css.includes('--wide-info-safe-bottom: 8.6%'));
assert(css.includes('pointer-events: none'));
assert(css.includes('.game-ui-frame::before'), '범용 프레임 규칙');
assert(css.includes(':where(#start-overlay > .game-ui-frame, #quest-tour.game-ui-frame) { position: relative; }'),
  '시작·퀘스트 액자가 자기 창이 아닌 바깥 부모를 기준으로 그려진다');
/* 2026-08-23 — 액자는 두 파일 한 쌍이다: frame-themes.css 가 var() 로 읽고
 * frame-vars.css 에 에셋 툴이 숫자를 적는다. 한 쪽만 바뀌면 이미 판 사람이
 * 옛 파일의 옛 값을 잡고 있게 된다 — 둘의 버전을 같은 값으로 묶어 반쪽 갱신을 막는다.
 * ⚠ 둘 중 어느 CSS 를 고치든 index.html 의 두 줄과 이 리터럴을 같이 올린다. */
const FRAME_CACHE_V = '20260824-fontstage1';
assert(html.includes(`img/ui/frame-vars.css?v=${FRAME_CACHE_V}`), '프레임 규격 CSS 캐시가 갱신되지 않았다');
assert(html.includes(`img/ui/wide_frames/frame-themes.css?v=${FRAME_CACHE_V}`),
  '액자 CSS 두 장의 캐시 버전이 어긋난다 — 한 쪽만 갱신하면 새 규격에 옛 그림이 붙는다');
assert(css.includes('#hud.game-ui-frame .bar-txt { font-size: var(--fs-sm);'),
  '액자 CSS가 HUD 글씨 토큰을 생 px로 다시 덮는다');
assert(!source.includes('createElement'), '패널별 장식 DOM을 만들면 안 됨');
assert(!source.includes('localStorage'), '폐기한 테마 선택값을 저장하면 안 됨');
assert(!source.includes('data-wide-frame-theme'), '폐기한 테마 버튼 배선이 남았습니다');

for (const selector of ['#hud', '#menu-pop', '#tutorial-overlay > .tutorial-box',
  '#tutorial-summary > .tutorial-box', '#tutorial-victory', '#shop',
  '#armory', '#academy', '#building', '#quest-tour', '#action-dock', '#start-overlay > .start-box', '#gameover-overlay > .start-box',
  '#siege-ending > .tutorial-box', '#npc-talk', '#dungeon-confirm', '#castle-shop-confirm']) {
  assert(source.includes(`'${selector}'`), `${selector}: 범용 프레임 대상에서 누락`);
}
/* 540x29 짜리 얇은 띠 — 테두리 두께가 높이를 넘어 글자가 사라진다 */
assert(!source.includes("'#tutorial-guide'"), '#tutorial-guide 는 액자 대상이 아닙니다');
assert(!source.includes("'.frame-theme-row'"), '폐기한 테마 행이 프레임 대상에 남았습니다');
/* 2026-08-23 — 뒤집은 결정. 액자가 .start-box 의 먹 테두리와 겹쳐 빼 뒀었는데,
 * .game-ui-frame 이 outline·box-shadow 를 눌러 주므로 이제 겹치지 않는다. */
assert(source.includes("'#start-overlay > .start-box'"), '시작 화면이 프레임 대상에서 빠졌습니다');

const renderShopSource = sitesSource.slice(sitesSource.indexOf('function renderShop()'),
  sitesSource.indexOf('function buyUniqueItem('));
const shopIconSource = sitesSource.slice(sitesSource.indexOf('function shopIconHTML('),
  sitesSource.indexOf('function renderShop()'));
assert(sitesSource.includes('function shopIconHTML(def, fallback)'), '상점 PNG/이모지 공용 헬퍼가 없다');
assert.strictEqual((renderShopSource.match(/\$\{shopIconHTML\(/g) || []).length, 5,
  '상점의 구매·판매 아이템 다섯 갈래가 PNG 헬퍼를 함께 쓰지 않는다');
assert(!renderShopSource.includes('<span class="shop-icon">'), '상점 아이템 행에 하드코딩 이모지가 남았다');
const shopIconContext = { itemPngPath: def => def.png || `img/item/${def.id}.png` };
vm.runInNewContext(`${shopIconSource}; result = {
  fallback: shopIconHTML({ id: 'weapon', icon: '⚔' }, '💠'),
  png: shopIconHTML({ id: 'potion', png: 'img/item/potion.png' }, '🧪')
};`, shopIconContext);
assert(shopIconContext.result.fallback.includes('<span class="shop-icon">⚔</span>')
    && !shopIconContext.result.fallback.includes('<img'),
  'png 없는 무기 파생 객체가 존재하지 않는 자동 경로를 만들어 이모지 폴백을 잃었다');
assert(shopIconContext.result.png.includes('<img class="shop-icon shop-png"'),
  'png가 있는 아이템이 상점 그림으로 렌더되지 않는다');
assert(shopIconContext.result.png.includes('data-fallback="🧪"')
    && renderShopSource.includes("querySelectorAll('img.shop-png')")
    && renderShopSource.includes("wireItemImageFallback(im, im.dataset.fallback || '💠', 'shop-icon')"),
  '상점 그림 실패를 이모지로 바꾸는 폴백이 배선되지 않았다');
assert(mainCss.includes('.shop-png { width: 34px; height: 34px; object-fit: contain; }'),
  '상점 PNG 크기·비율 규칙이 없다');
const shopCss = (mainCss.match(/#shop\s*\{([^}]+)\}/) || [])[1] || '';
const shopItemsCss = (mainCss.match(/#shop-items\s*\{([^}]+)\}/) || [])[1] || '';
const shopItemCss = (mainCss.match(/^\.shop-item\s*\{([^}]+)\}/m) || [])[1] || '';
const shopInfoCss = (mainCss.match(/^\.shop-info\s*\{([^}]+)\}/m) || [])[1] || '';
assert(shopCss.includes('max-height: calc(100vh - 40px)') && shopCss.includes('display: flex'),
  '상점 패널이 화면 높이 안에서 머리 고정 flex 레이아웃을 쓰지 않는다');
assert(shopItemsCss.includes('overflow-y: auto')
    && shopItemsCss.includes('repeat(auto-fill, minmax(280px, 1fr))'),
  '상점 목록이 세로 스크롤 가능한 가로 다열 레이아웃이 아니다');
assert(shopItemCss.includes('min-width: 0') && shopItemCss.includes('overflow: hidden'),
  '상점 행이 좁은 칸 안에서 내용 넘침을 막지 않는다');
assert(shopInfoCss.includes('min-width: 0'), '상점 설명이 flex 최소 너비 때문에 판매 버튼을 밖으로 민다');
assert(mainCss.includes('.shop-info b { overflow-wrap: anywhere; word-break: keep-all; }'),
  '긴 아이템 이름의 안전한 줄바꿈 규칙이 없다');
assert(mainCss.includes('#shop-head { flex: 0 0 auto; }'), '상점 닫기 버튼이 있는 머리줄이 스크롤에 밀릴 수 있다');
assert(!html.includes('id="cavalry-advance-btn"'), '기병 전직 버튼이 HUD 빠른칸에 중복으로 남아 있다');
assert(html.includes('class="stable-advance-btn hidden"'),
  '전직 버튼이 장착창에 없다');
const unitPageHtml = html.slice(html.indexOf('data-page="unit"'), html.indexOf('data-page="power"'));
const powerPageHtml = html.slice(html.indexOf('data-page="power"'), html.indexOf('data-page="war"'));
assert(unitPageHtml.includes('id="promote-btn"') && !powerPageHtml.includes('id="promote-btn"')
    && !html.includes('class="hud-row btn-row"'),
  '승급 버튼이 장착창으로 옮겨지지 않았거나 전투력 탭에 빈 줄이 남았다');
assert(!territorySource.includes('stable-advance-btn'),
  '기마훈련소 마커에 옛 전직 버튼이 남아 있다 — 두 개가 되면 하나는 늘 가려진다');
const stableButtonCss = (mainCss.match(/\.ptab-page \.stable-advance-btn,\s*\.ptab-page #promote-btn\s*\{([^}]+)\}/) || [])[1] || '';
assert(stableButtonCss.includes('cursor: pointer') && stableButtonCss.includes('width: 100%'),
  '장착창 전직·승급 버튼이 한 줄 버튼 모양이 아니다');
assert(mainCss.includes('.ptab-page #promote-btn:disabled') && !stableButtonCss.includes('white-space: nowrap'),
  '승급 버튼의 비활성 스타일이 없거나 긴 승급 문구가 강제로 한 줄에 갇힌다');
const troopBubbleCss = (mainCss.match(/\.troop-bubble\s*\{([^}]+)\}/) || [])[1] || '';
assert(troopBubbleCss.includes('pointer-events: none') && troopBubbleCss.includes('z-index: 8'),
  '병사 말풍선이 부대 조작을 막거나 이름표 아래로 깔릴 수 있다');
assert(mainCss.includes('.troop-bubble::after') && mainCss.includes('.far-zoom .unit .troop-bubble'),
  '병사 말풍선 꼬리 또는 원거리 줌 숨김 규칙이 없다');

const sellPotionSource = sitesSource.slice(sitesSource.indexOf('function sellPotionItem('),
  sitesSource.indexOf('function buyItem('));
assert(renderShopSource.includes('shop-sell-potion'), '버프템 팔기 버튼이 장비 판매와 분리되지 않았다');
assert(sellPotionSource.includes('addPotion(id, -1) === -1'),
  'addPotion의 실제 증감량 반환 규약으로 버프템 한 개를 빼지 않는다');

class ShopElement {
  constructor() { this.children = []; this.innerHTML = ''; this.textContent = ''; this.className = ''; }
  appendChild(child) { this.children.push(child); }
  querySelectorAll() { return []; }
}
const shopElements = {
  'gold-amt': new ShopElement(), 'shop-sub': new ShopElement(), 'shop-items': new ShopElement(),
};
const sellGear = { id: 'sell_gear', name: '판매 장비', cat: 'shield', tier: 1, sell: 7 };
const equippedGear = { id: 'equipped_gear', name: '장착 장비', cat: 'shield', tier: 1, sell: 7 };
const castleGear = { id: 'castle_gear', name: '성 장비', cat: 'shield', tier: 1, buy: 10, sell: 7 };
const sellPotion = { id: 'sell_potion', name: '판매 버프템', cat: 'buff', tier: 1, sell: 5 };
const recruitBook = { id: 'recruit_book_c', name: '모병책 (하급)', cat: 'buff', tier: 1, sell: 5, recruitPct: 0.25 };
let potionRemoveCalls = 0;
const shopContext = {
  document: {
    getElementById: id => shopElements[id],
    createElement: () => new ShopElement(),
  },
  player: { gold: 20, type: 'inf', weaponTier: 0, weaponItem: equippedGear },
  bag: { sell_gear: 1 },
  potionBag: { sell_potion: 2, recruit_book_c: 1 },
  ITEM_BY_ID: { sell_gear: sellGear, equipped_gear: equippedGear, castle_gear: castleGear },
  POTION_BY_ID: { sell_potion: sellPotion, recruit_book_c: recruitBook },
  ITEM_CAT_NAME: { shield: '방패', buff: '버프' },
  TIMED_ITEMS: { sell_potion: {}, recruit_book_c: {} },
  activeShop: () => ({ kind: 'castle', title: '시험 성 상점', tier: 0 }),
  weaponItems: () => [], castleShopStock: () => [castleGear],
  itemBuyPrice: d => (d && d.buy) || 0, itemSellPrice: d => (d && d.sell) || 0,
  itemCat: d => d.cat, itemTier: d => d.tier, itemTierLabel: d => `${d.tier}티어`,
  itemStatText: () => '', itemPngPath: d => d.png || '', bagFull: () => false,
  bagKinds: () => Object.keys(shopContext.bag).filter(id => shopContext.bag[id] > 0),
  addPotion: (id, n) => {
    potionRemoveCalls++;
    shopContext.potionBag[id] = Math.max(0, (shopContext.potionBag[id] || 0) + n);
    return n;
  },
  renderInventory: () => {}, updateHUD: () => {}, log: () => {},
};
vm.runInNewContext(`${shopIconSource}\n${renderShopSource}\n${sellPotionSource}\nrenderShop();`, shopContext);
const castleShopHtml = shopElements['shop-items'].children.map(el => el.innerHTML).join('\n');
assert(castleShopHtml.includes('class="shop-sell" data-id="sell_gear"'),
  '성 상점 팔기 목록에 장비가 없다');
assert(castleShopHtml.includes('class="shop-sell-potion" data-id="sell_potion"'),
  '성 상점 팔기 목록에 버프템이 없다');
assert(castleShopHtml.includes('data-id="recruit_book_c"'), '모병책이 기본 판매 목록에서 빠졌다');
assert(!castleShopHtml.includes('장착 장비'), '장착 중인 장비가 팔기 목록에 나타났다');
shopContext.sellPotionItem('sell_potion');
assert.strictEqual(shopContext.potionBag.sell_potion, 1, '버프템 판매가 수량을 정확히 1 줄이지 않는다');
assert.strictEqual(shopContext.player.gold, 25, '버프템 판매가 itemSellPrice만큼 금을 늘리지 않는다');
assert.strictEqual(potionRemoveCalls, 1, '버프템 판매가 addPotion을 중복 호출한다');

class FakeClassList {
  constructor() { this.values = new Set(); }
  add(name) { this.values.add(name); }
}
const panels = Array.from({ length: 3 }, () => ({ classList: new FakeClassList() }));
let selected = '';
const context = {
  document: {
    querySelectorAll(selector) { selected = selector; return panels; },
  },
};
vm.runInNewContext(source, context);
assert(selected.includes('#hud') && selected.includes('#gameover-overlay > .start-box'));
for (const panel of panels) assert(panel.classList.values.has('game-ui-frame'));

/* 2026-08-25 — 노잣돈 줄은 금화 그림으로 보상임을 드러내야 한다. */
assert(mainCss.includes('#npc-talk-gift::before') && mainCss.includes('img/item/etc/coin_a_01.webp'),
  '노잣돈 줄에 엽전 그림이 없다');

/* 2026-08-25 — 장비 15종의 확정 밈 이름과 한자, 상점 이름줄을 함께 고정한다. */
const itemDefsSource = fs.readFileSync(path.join(__dirname, '..', 'item_defs.js'), 'utf8');
for (const n of ['보유세공 단검(保有稅工)', '양도세공 검(讓渡稅工)', '재초환격의 검(再超還擊)',
                 '분담궁(分擔弓)', '고점의 활(高點)', '상투잡이 궁',
                 '등기의 창(登記)', '똘똘한 창', '신고가의 창(新高價)',
                 '조합의 도장(組合)', '취득의 옥세(取得玉稅)', '종부의 옥세(玉稅)',
                 '한강지도(漢江)', '다주택의 지도(多住宅)', '신고가의 지도(新高價)']) {
  assert(itemDefsSource.includes(`"${n}"`), `장비 밈 이름이 사라졌다: ${n}`);
}
assert(/\.shop-info b \{[^}]*word-break: keep-all/.test(mainCss),
  '상점 이름줄에 keep-all 이 없다 — 한자 괄호가 한복판에서 갈린다');
assert(html.includes('id="intro-epigraph"') && /#intro-epigraph\s*\{/.test(mainCss),
  '인트로 격언 자리가 없다');

console.log('ui_theme: single placeholder frame · no selector/persistence · intro framed OK');
