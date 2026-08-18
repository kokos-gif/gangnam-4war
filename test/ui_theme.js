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
assert(css.includes('--wide-info-frame-image: none'), '확정 전 단일 프레임은 이미지 없음이어야 합니다');
assert(css.includes('border-image-source: var(--wide-info-frame-image)'), '단일 프레임 변수가 공통 틀에 연결되지 않았습니다');
assert(css.includes('--wide-info-safe-x: 8.6%'));
assert(css.includes('--wide-info-safe-top: 7.03%'));
assert(css.includes('--wide-info-safe-bottom: 8.6%'));
assert(css.includes('pointer-events: none'));
assert(css.includes('border-image-slice: 270 330 330 330 fill'), '공통 9-slice 경계');
assert(css.includes('.game-ui-frame::before'), '범용 프레임 규칙');
assert(!source.includes('createElement'), '패널별 장식 DOM을 만들면 안 됨');
assert(!source.includes('localStorage'), '폐기한 테마 선택값을 저장하면 안 됨');
assert(!source.includes('data-wide-frame-theme'), '폐기한 테마 버튼 배선이 남았습니다');

for (const selector of ['#hud', '#menu-pop', '#tutorial-overlay > .tutorial-box',
  '#tutorial-summary > .tutorial-box', '#tutorial-guide', '#tutorial-victory', '#shop',
  '#armory', '#academy', '#building', '#chat', '#gameover-overlay > .start-box']) {
  assert(source.includes(`'${selector}'`), `${selector}: 범용 프레임 대상에서 누락`);
}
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
