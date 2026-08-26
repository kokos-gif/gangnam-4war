/* ===================================================================
 * 조작 안내 카드 — 강남 전용 (2026-08-26)
 * 튜토리얼 전에는 아무 키·확인·바깥 클릭으로 닫힐 때까지 시작을 보류한다.
 * 메뉴에서는 언제든 다시 열며, 본게임은 카드 뒤에서 그대로 돈다.
 * =================================================================== */
'use strict';

let controlsGuideTutorialPromise = null;
let controlsGuideTutorialResolve = null;

function showControlsGuide() {
  const ov = document.getElementById('controls-guide');
  if (!ov) return false;
  ov.classList.remove('hidden');
  ov.setAttribute('aria-hidden', 'false');
  ov.focus({ preventScroll: true });
  return true;
}

function hideControlsGuide() {
  const ov = document.getElementById('controls-guide');
  if (ov) {
    ov.classList.add('hidden');
    ov.setAttribute('aria-hidden', 'true');
  }
  if (controlsGuideTutorialResolve) {
    const done = controlsGuideTutorialResolve;
    controlsGuideTutorialResolve = null;
    controlsGuideTutorialPromise = null;
    done();
  }
}

/** tutorial.js 가 전장을 만들기 전에 기다린다. 닫는 데 쓴 키는 게임 입력으로 넘기지 않는다. */
function showControlsGuideBeforeTutorial() {
  if (!showControlsGuide()) return Promise.resolve();
  if (!controlsGuideTutorialPromise) {
    controlsGuideTutorialPromise = new Promise(resolve => { controlsGuideTutorialResolve = resolve; });
  }
  return controlsGuideTutorialPromise;
}

(() => {
  const ov = document.getElementById('controls-guide');
  if (!ov) return;
  const ok = document.getElementById('controls-guide-ok');
  if (ok) ok.addEventListener('click', hideControlsGuide);
  ov.addEventListener('click', e => { if (e.target === ov) hideControlsGuide(); });
  ov.addEventListener('keydown', e => {
    if (ov.classList.contains('hidden')) return;
    e.preventDefault();
    e.stopPropagation();
    hideControlsGuide();
  });
  const btn = document.getElementById('controls-guide-btn');
  if (btn) btn.addEventListener('click', () => {
    showControlsGuide();
    const pop = document.getElementById('menu-pop');
    if (pop) pop.classList.add('hidden');
  });
})();
