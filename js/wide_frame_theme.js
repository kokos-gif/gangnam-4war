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
    /* 2026-08-23 추가 — 지도 위에 늘 떠 있는 창인데 혼자 액자가 없어서,
     * 다른 창이 한지·나무로 바뀐 뒤로 여기만 밋밋해 보였다. */
    '#quest-tour',
    '#action-dock',
    '#gameover-overlay > .start-box',
    /* 2026-08-23 — 본성 함락 카드. 형제 둘(#tutorial-overlay·#tutorial-summary)은
     * 같은 .tutorial-box 인데 이것만 빠져 있었다. 게임의 결말 화면이다. */
    '#siege-ending > .tutorial-box',
    /* 2026-08-23 — 확인·대화 상자 셋. 셋 다 예전 액자(먹 outline 2px + 금 inset 3px)를
     * 들고 있어 다른 창이 나무 액자로 바뀐 뒤로 여기만 톤이 갈렸다.
     * .game-ui-frame 이 outline·box-shadow 를 0 으로 누르므로 저절로 갈린다. */
    '#npc-talk',
    '#dungeon-confirm',
    '#castle-shop-confirm',
    /* 2026-08-23 — 시작 화면도 액자로. 2026-08-19 에는 빼 뒀던 자리다:
     * .start-box 가 스스로 먹 테두리 + 금 속선을 갖고 있어 액자와 겹쳤기 때문이다.
     * 지금은 .game-ui-frame 이 outline·box-shadow 를 0 으로 눌러 겹치지 않는다. */
    '#start-overlay > .start-box',
  ].join(', ');
  document.querySelectorAll(FRAME_TARGETS).forEach((panel) => panel.classList.add('game-ui-frame'));
})();
