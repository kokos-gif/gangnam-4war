#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'img/ui/wide_frames/frame-themes.css'), 'utf8');
const source = fs.readFileSync(path.join(ROOT, 'js/wide_frame_theme.js'), 'utf8');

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
assert(html.includes('img/ui/frame-vars.css'), '툴이 쓰는 규격 CSS 를 안 읽고 있습니다');
assert(css.includes('--wide-info-safe-x: 8.6%'));
assert(css.includes('--wide-info-safe-top: 7.03%'));
assert(css.includes('--wide-info-safe-bottom: 8.6%'));
assert(css.includes('pointer-events: none'));
assert(css.includes('.game-ui-frame::before'), '범용 프레임 규칙');
assert(!source.includes('createElement'), '패널별 장식 DOM을 만들면 안 됨');
assert(!source.includes('localStorage'), '폐기한 테마 선택값을 저장하면 안 됨');
assert(!source.includes('data-wide-frame-theme'), '폐기한 테마 버튼 배선이 남았습니다');

for (const selector of ['#hud', '#menu-pop', '#tutorial-overlay > .tutorial-box',
  '#tutorial-summary > .tutorial-box', '#tutorial-victory', '#shop',
  '#armory', '#academy', '#building', '#chat', '#gameover-overlay > .start-box']) {
  assert(source.includes(`'${selector}'`), `${selector}: 범용 프레임 대상에서 누락`);
}
/* 540x29 짜리 얇은 띠 — 테두리 두께가 높이를 넘어 글자가 사라진다 */
assert(!source.includes("'#tutorial-guide'"), '#tutorial-guide 는 액자 대상이 아닙니다');
assert(!source.includes("'.frame-theme-row'"), '폐기한 테마 행이 프레임 대상에 남았습니다');
assert(!source.includes("'#start-overlay"), '인트로 화면에 프레임이 연결됨');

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

console.log('ui_theme: single placeholder frame · no selector/persistence · intro exclusion OK');
