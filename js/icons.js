/* ===================================================================
 * 6×6 생성 아이콘 — 화면의 이모지 글꼴을 36개 투명 PNG로 치환한다.
 * 원본은 한 장만 생성하고 img/ui/icons 에 209×209px로 균등 절단했다.
 * 문자열 데이터는 공유 계약 때문에 그대로 받아도 되며, DOM에 나타나는 순간 이 파일이
 * 의미가 같은 그림으로 바꾼다(2026-08-12 사용자 지시).
 * =================================================================== */
'use strict';

const GAME_ICON_IDS = Object.freeze([
  'infantry', 'archer', 'spear', 'horse', 'hero', 'battle',
  'defense', 'impact', 'speed', 'target', 'warning', 'retreat',
  'herb', 'jerky', 'potion', 'medicine', 'coin', 'treasure',
  'fortress', 'clinic', 'academy', 'training', 'depot', 'shop',
  'caravan', 'ferry', 'dock', 'sage', 'dialogue', 'navigation',
  'wolf', 'fox', 'bear', 'leopard', 'bandit', 'deserter',
]);

// 변형 선택자(U+FE0F)는 조회 전에 제거한다. 같은 뜻의 장식 문자는 한 그림을 공유한다.
const GAME_ICON_ALIASES = Object.freeze({
  '⚠': 'warning', '🚨': 'warning', '⛔': 'warning', '✋': 'warning', '❓': 'warning', '📣': 'warning',
  '⚔': 'battle', '🗡': 'infantry', '🏹': 'archer', '🔱': 'spear', '🐎': 'horse', '🐴': 'horse',
  '🏵': 'hero', '👑': 'hero', '⭐': 'hero', '🏆': 'hero', '🎉': 'hero',
  '🛡': 'defense', '🔒': 'defense', '💥': 'impact', '🔥': 'impact', '☠': 'impact',
  '⚡': 'speed', '💨': 'speed', '⏳': 'speed',
  '🎯': 'target', '✔': 'target', '👁': 'target', '🎮': 'target',
  '🏳': 'retreat', '🌿': 'herb', '🫚': 'herb', '🥓': 'jerky', '🧪': 'potion', '🔵': 'potion',
  '🎒': 'medicine', '🎽': 'medicine', '❤': 'medicine', '🩺': 'medicine',
  '💰': 'coin', '🪙': 'coin', '🎁': 'treasure', '💠': 'treasure', '✨': 'treasure',
  '🏰': 'fortress', '🏯': 'fortress', '🏘': 'fortress', '🏚': 'fortress',
  '🏥': 'clinic', '📚': 'academy', '🎓': 'academy', '🏫': 'academy', '📜': 'academy',
  '📖': 'academy', '📐': 'academy', '💾': 'academy', '📂': 'academy',
  '🏟': 'training', '🏋': 'training', '💪': 'training',
  '📦': 'depot', '🛠': 'depot', '🔧': 'depot', '🏗': 'depot', '⚙': 'depot',
  '🏪': 'shop', '🐫': 'caravan', '⛵': 'ferry', '⚓': 'dock',
  '🧙': 'sage', '🌀': 'sage', '💬': 'dialogue', '🤝': 'dialogue',
  '🚩': 'navigation', '📍': 'navigation', '🗺': 'navigation', '🧭': 'navigation',
  '↔': 'navigation', '⬆': 'navigation', '⬇': 'navigation', '🌫': 'navigation',
  '🐺': 'wolf', '🦊': 'fox', '🐻': 'bear', '🐆': 'leopard',
  '🥷': 'bandit', '🦹': 'bandit', '🪖': 'deserter', '💀': 'deserter',
  '👥': 'infantry',
});

const GAME_ICON_SET = new Set(GAME_ICON_IDS);
const GAME_ICON_SEGMENTER = typeof Intl !== 'undefined' && Intl.Segmenter
  ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : null;
const GAME_ICON_PICTOGRAPH = /\p{Extended_Pictographic}/u;

function gameIconIdForGrapheme(grapheme) {
  return GAME_ICON_ALIASES[String(grapheme || '').replace(/\uFE0F/g, '')] || null;
}
function gameIconPath(id) {
  return GAME_ICON_SET.has(id) ? `img/ui/icons/${id}.png?v=20260812-icons2` : '';
}
function gameIconSegments(value) {
  const text = String(value == null ? '' : value);
  return GAME_ICON_SEGMENTER ? Array.from(GAME_ICON_SEGMENTER.segment(text), x => x.segment) : Array.from(text);
}
function gameIconNode(id) {
  const img = document.createElement('img');
  img.className = `game-icon game-icon-${id}`;
  img.src = gameIconPath(id);
  img.alt = '';
  img.draggable = false;
  img.setAttribute('aria-hidden', 'true');
  return img;
}
function gameIconPlainText(value) {
  return gameIconSegments(value).filter(g => !GAME_ICON_PICTOGRAPH.test(g)).join('')
    .replace(/\uFE0F/g, '').replace(/\s{2,}/g, ' ').trim();
}
function gameIconizeTextNode(node) {
  const parent = node && node.parentElement;
  if (!node || !parent || /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(parent.tagName)) return;
  const parts = gameIconSegments(node.nodeValue);
  if (!parts.some(g => GAME_ICON_PICTOGRAPH.test(g))) return;
  const frag = document.createDocumentFragment();
  let plain = '';
  const flush = () => { if (plain) { frag.appendChild(document.createTextNode(plain)); plain = ''; } };
  for (const g of parts) {
    const id = gameIconIdForGrapheme(g);
    if (id) { flush(); frag.appendChild(gameIconNode(id)); }
    else if (!GAME_ICON_PICTOGRAPH.test(g)) plain += g;
  }
  flush();
  node.replaceWith(frag);
}
function gameIconizeAttributes(el) {
  if (!el || el.nodeType !== 1) return;
  for (const attr of ['title', 'aria-label']) {
    const old = el.getAttribute(attr);
    if (old && GAME_ICON_PICTOGRAPH.test(old)) el.setAttribute(attr, gameIconPlainText(old));
  }
}
function gameIconizeTree(root) {
  if (!root) return;
  if (root.nodeType === 3) { gameIconizeTextNode(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) gameIconizeAttributes(root);
  if (root.querySelectorAll) root.querySelectorAll('[title],[aria-label]').forEach(gameIconizeAttributes);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(gameIconizeTextNode);
}
function initGameIcons() {
  if (typeof document === 'undefined' || !document.body) return;
  gameIconizeTree(document.body);
  if (typeof MutationObserver === 'undefined') return;
  const config = { childList: true, characterData: true, subtree: true, attributes: true,
    attributeFilter: ['title', 'aria-label'] };
  const observer = new MutationObserver(records => {
    observer.disconnect(); // 우리가 넣는 img와 텍스트 조각을 다시 관찰하지 않는다.
    for (const record of records) {
      if (record.type === 'characterData') gameIconizeTextNode(record.target);
      else if (record.type === 'attributes') gameIconizeAttributes(record.target);
      else record.addedNodes.forEach(gameIconizeTree);
    }
    observer.observe(document.body, config);
  });
  observer.observe(document.body, config);
}

if (typeof document !== 'undefined' && typeof document.createTreeWalker === 'function') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initGameIcons, { once: true });
  else queueMicrotask(initGameIcons);
}
