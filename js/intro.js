/* ===================================================================
 * intro.js — 메인 페이지 · 인트로
 *
 * 하는 일은 넷뿐이다: 덮는다 / 버튼을 배선한다 / 마우스에 배경을 민다 /
 * 방치하면 새 게임으로 넘긴다.
 * 흐름 자체는 건드리지 않는다 — [새 게임]은 인트로를 숨기기만 하고,
 * 그 밑에 tutorial.js 가 이미 띄워 둔 화면이 그대로 드러난다.
 * =================================================================== */
'use strict';

/* 2026-08-24 — 방치 자동 시작은 사용자 입력이 0건이라 브라우저가 오디오를 열어 주지 않는다.
 * 인트로·카드 화면이 무음으로 지나가며 pointermove도 사용자 활성화가 아니라 못 살린다.
 * 손으로 [새 게임]을 누르면 정상이다. */
const INTRO_IDLE_SEC = typeof TUNE === 'object' ? (TUNE.INTRO_IDLE_START_SEC ?? 12) : 12;
const INTRO_MENU_IN_SEC = 2.95;     /* style.css 의 #intro-menu 등장 완료 시각과 같다
                                       (2.5s 지연 + 0.45s) — 캘리가 다 쓰인 뒤다 */
const INTRO_PAR_BG = 15;            /* 배경이 마우스를 따라 미는 최대 px */
const INTRO_PAR_LOGO = 8;           /* 로고는 반대로, 더 적게 — 깊이가 생긴다 */
const INTRO_IDLE_CANCEL = ['pointermove', 'pointerdown', 'keydown', 'wheel'];

let introIdleTimer = null;
let introParRaf = 0, introParNX = 0, introParNY = 0;

function introCancelIdle() {
  if (introIdleTimer) { clearTimeout(introIdleTimer); introIdleTimer = null; }
  const bar = document.getElementById('intro-auto');
  if (bar) bar.classList.add('off');
  INTRO_IDLE_CANCEL.forEach(t => window.removeEventListener(t, introCancelIdle, true));
}

function introApplyParallax() {
  introParRaf = 0;
  const bg = document.getElementById('intro-bg');
  const wrap = document.getElementById('intro-logo-wrap');
  if (bg) bg.style.transform =
    `translate3d(${(-introParNX * INTRO_PAR_BG).toFixed(1)}px, ${(-introParNY * INTRO_PAR_BG * .7).toFixed(1)}px, 0)`;
  if (wrap) wrap.style.transform =
    `translate3d(${(introParNX * INTRO_PAR_LOGO).toFixed(1)}px, ${(introParNY * INTRO_PAR_LOGO * .7).toFixed(1)}px, 0)`;
}
function introOnMove(e) {
  introParNX = (e.clientX / window.innerWidth - .5) * 2;
  introParNY = (e.clientY / window.innerHeight - .5) * 2;
  if (!introParRaf) introParRaf = requestAnimationFrame(introApplyParallax);
}
function introOnKeydown(e) {
  const overlay = document.getElementById('intro-overlay');
  if (!overlay || overlay.classList.contains('hidden')) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); introNewGame(); }
}
function introNewGame() {
  introClose();
  if (typeof pickShow === 'function') pickShow();
}
async function introContinue() {
  const cont = document.getElementById('intro-continue-btn');
  if (cont) cont.disabled = true;
  try {
    if (typeof window.loadSavedGame === 'function') await window.loadSavedGame();
    introClose();
  } finally {
    if (cont) cont.disabled = false;
  }
}

function introClose() {
  introCancelIdle();
  window.removeEventListener('pointermove', introOnMove);
  window.removeEventListener('keydown', introOnKeydown);
  if (introParRaf) { cancelAnimationFrame(introParRaf); introParRaf = 0; }
  const el = document.getElementById('intro-overlay');
  if (el) el.classList.add('hidden');
  if (typeof syncGameBgmPool === 'function') syncGameBgmPool();
}

/* 2026-08-24 — 첫 사용자 제스처 뒤에 인트로를 열어 붓글씨와 팡파르를 함께 시작한다. */
function introArm() {
  window.removeEventListener('keydown', introArmOnKey, true);
  const gate = document.getElementById('intro-gate');
  if (gate) gate.classList.add('hidden');
  introRun();
}
function introArmOnKey(e) {
  if (e.key === 'Tab') return;
  introArm();
}
function initIntro() {
  const overlay = document.getElementById('intro-overlay');
  if (!overlay) return;
  if (typeof running !== 'undefined' && (running || player)) return;
  const gate = document.getElementById('intro-gate');
  const armed = typeof gameAudioContext !== 'undefined'
    && gameAudioContext && gameAudioContext.state === 'running';
  if (!gate || armed) { introRun(); return; }
  gate.classList.remove('hidden');
  gate.addEventListener('pointerdown', introArm, { once: true });
  window.addEventListener('keydown', introArmOnKey, true);
}

function introRun() {
  const overlay = document.getElementById('intro-overlay');
  if (!overlay) return;

  const cont = document.getElementById('intro-continue-btn');
  const info = document.getElementById('intro-save-info');
  const has = typeof window.hasSavedGame === 'function' && window.hasSavedGame();
  if (has) {
    cont.classList.remove('hidden');
    const src = document.getElementById('save-info');
    if (src && info) info.textContent = src.textContent;
  }

  document.getElementById('intro-new-btn').onclick = introNewGame;
  cont.onclick = introContinue;
  /* 엔터·스페이스는 새 게임 — 버튼에 초점이 없어도 듣는다 */
  window.removeEventListener('keydown', introOnKeydown);
  window.addEventListener('keydown', introOnKeydown);

  /* 움직임을 줄이라고 한 사용자에겐 시차도 붙이지 않는다 */
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!still) window.addEventListener('pointermove', introOnMove, { passive: true });

  /* 남은 시간을 막대로 보여 준다 — CSS 가 이 변수만큼 줄인다 */
  overlay.style.setProperty('--intro-auto-sec', INTRO_IDLE_SEC + 's');

  overlay.classList.remove('hidden');
  if (typeof syncGameBgmPool === 'function') syncGameBgmPool();

  /* 2026-08-24 — 새 게임 뒤 카드가 빈칸으로 펼쳐지지 않도록 인트로 동안 받는다. */
  if (typeof Image === 'function') {
    ['ban', 'ap', 'jam', 'dae'].forEach(k => {
      new Image().src = `img/ui/intro/cards/${k}.webp`;
      new Image().src = `img/ui/intro/cards/${k}_f.webp`;
    });
    new Image().src = 'img/ui/intro/pick_bg.webp';
  }

  /* 2026-08-24 — 버튼이 다 뜬 뒤부터 방치 시간을 센다.
     ⚠ 사람이 화면 앞에 있다는 신호(마우스·키·휠)가 오면 취소하고 되살리지 않는다. */
  introIdleTimer = setTimeout(introNewGame, (INTRO_MENU_IN_SEC + INTRO_IDLE_SEC) * 1000);
  INTRO_IDLE_CANCEL.forEach(t => window.addEventListener(t, introCancelIdle, true));
}
