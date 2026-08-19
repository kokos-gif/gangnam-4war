/* 교체형 인게임 프레임 — 같은 9-slice 규칙과 이미지 URL 하나를 모든 패널이 공유한다. */
(() => {
  'use strict';
  /* 2026-08-18 — 선택형 테마를 폐기하고 단일 프레임 틀만 유지한다.
   * 그래픽 에셋이 완성되면 frame-themes.css 한 곳에서 이미지만 지정한다. */
  const FRAME_TARGETS = [
    '#hud',
    '#menu-pop',
    '#tutorial-overlay > .tutorial-box',
    '#tutorial-summary > .tutorial-box',
    /* #tutorial-guide 는 뺀다 — 540x29 짜리 얇은 띠라 테두리 두께가 높이를 넘어
     * 글자가 사라진다(실측 2026-08-19). 창이 아니라 화면 위 안내 문구다. */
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
