/* 교체형 인게임 프레임 — 같은 9-slice 규칙과 이미지 URL 하나를 모든 패널이 공유한다. */
(() => {
  'use strict';

  /* v1은 와이드 창 일부에만 붙던 시험판 값이다. 범용 프레임은 수묵부터 새로 시작한다. */
  const STORAGE_KEY = 'gangnam-wide-info-theme-v2';
  const THEMES = Object.freeze({
    /* 이 변수는 frame-themes.css 안에서 소비되므로 URL도 그 파일 기준이다. */
    jade: "url('./01_jade_hanji.png')",
    'war-camp': "url('./02_three_kingdoms_war_camp.png')",
    'ink-scroll': "url('./03_ink_strategy_scroll.png')",
  });
  const root = document.documentElement;
  const themeButtons = Array.from(document.querySelectorAll('[data-wide-frame-theme]'));

  function storedTheme() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return THEMES[value] ? value : 'ink-scroll';
    } catch (_) {
      return 'ink-scroll';
    }
  }

  function applyTheme(theme, persist) {
    const next = THEMES[theme] ? theme : 'ink-scroll';
    /* 테마 전환이 바꾸는 CSS 변수는 이 하나뿐이다. */
    root.style.setProperty('--wide-info-frame-image', THEMES[next]);
    themeButtons.forEach((button) => {
      const selected = button.dataset.wideFrameTheme === next;
      button.classList.toggle('on', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, next); } catch (_) { /* 저장 불가 환경은 현재 탭만 적용 */ }
    }
  }

  themeButtons.forEach((button) => {
    button.addEventListener('click', () => applyTheme(button.dataset.wideFrameTheme, true));
  });
  applyTheme(storedTheme(), false);

  /* 인트로(#start-overlay)는 의도적으로 제외한다. 대상 추가는 이 목록 한 곳에서만 한다. */
  const FRAME_TARGETS = [
    '#hud',
    '#menu-pop',
    '.frame-theme-row',
    '#tutorial-overlay > .tutorial-box',
    '#tutorial-summary > .tutorial-box',
    '#tutorial-guide',
    '#tutorial-victory',
    '#shop',
    '#armory',
    '#academy',
    '#building',
    '#chat',
    '#gameover-overlay > .start-box',
  ].join(', ');
  document.querySelectorAll(FRAME_TARGETS).forEach((panel) => panel.classList.add('game-ui-frame'));
})();
