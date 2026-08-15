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
const assets = [
  '01_jade_hanji.png',
  '02_three_kingdoms_war_camp.png',
  '03_ink_strategy_scroll.png',
];

const assetDir = path.join(ROOT, 'img/ui/wide_frames');
const missingAssets = assets.filter(name => !fs.existsSync(path.join(assetDir, name)));
if (missingAssets.length) {
  console.log(`SKIP: 테마 그림이 아직 없습니다 — 그림 검사와 프레임 연결 검사를 건너뜁니다: ${missingAssets.join(', ')}`);
} else {
  for (const name of assets) {
    const png = fs.readFileSync(path.join(assetDir, name));
    assert.strictEqual(png.toString('ascii', 1, 4), 'PNG', `${name}: PNG 아님`);
    assert.strictEqual(png.readUInt32BE(16), 3840, `${name}: 폭`);
    assert.strictEqual(png.readUInt32BE(20), 2160, `${name}: 높이`);
    assert.strictEqual(png[25], 6, `${name}: RGBA color type`);
  }
  assert(css.includes('border-image-source: var(--wide-info-frame-image)'), '공통 9-slice 이미지 변수');
}

const themeNames = Array.from(html.matchAll(/data-wide-frame-theme="([^"]+)"/g), match => match[1]);
assert.deepStrictEqual(themeNames, ['jade', 'war-camp', 'ink-scroll']);
assert(css.includes("--wide-info-frame-image: url('./03_ink_strategy_scroll.png')"), '수묵 우선 기본 테마');
assert(css.includes('--wide-info-safe-x: 8.6%'));
assert(css.includes('--wide-info-safe-top: 7.03%'));
assert(css.includes('--wide-info-safe-bottom: 8.6%'));
assert(css.includes('pointer-events: none'));
assert(css.includes('border-image-slice: 270 330 330 330 fill'), '공통 9-slice 경계');
assert(css.includes('.game-ui-frame::before'), '범용 프레임 규칙');
assert(!source.includes('createElement'), '패널별 장식 DOM을 만들면 안 됨');

function openingTag(id) {
  const match = html.match(new RegExp(`<[^>]+id="${id}"[^>]*>`));
  assert(match, `${id}: DOM 없음`);
  return match[0];
}
for (const selector of ['#hud', '#menu-pop', '.frame-theme-row', '#tutorial-overlay > .tutorial-box',
  '#tutorial-summary > .tutorial-box', '#shop', '#armory', '#academy', '#building', '#chat',
  '#gameover-overlay > .start-box']) {
  assert(source.includes(`'${selector}'`), `${selector}: 범용 테마 대상에서 누락`);
}
assert(!source.includes("'#start-overlay"), '인트로 화면에 테마가 연결됨');

class FakeClassList {
  constructor() { this.values = new Set(); }
  toggle(name, on) { if (on) this.values.add(name); else this.values.delete(name); }
}
function fakeButton(theme) {
  return {
    dataset: { wideFrameTheme: theme }, classList: new FakeClassList(), attrs: {}, listeners: {},
    setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener(name, fn) { this.listeners[name] = fn; },
  };
}
const buttons = ['jade', 'war-camp', 'ink-scroll'].map(fakeButton);
const styleWrites = [];
const saved = new Map();
const context = {
  document: {
    documentElement: { style: { setProperty: (name, value) => styleWrites.push([name, value]) } },
    querySelectorAll: selector => selector === '[data-wide-frame-theme]' ? buttons : [],
  },
  localStorage: {
    getItem: key => saved.get(key) || null,
    setItem: (key, value) => saved.set(key, value),
  },
  window: { addEventListener() {} },
  console,
};
vm.runInNewContext(source, context);
assert.deepStrictEqual(styleWrites[0], [
  '--wide-info-frame-image',
  "url('./03_ink_strategy_scroll.png')",
]);
assert.strictEqual(buttons[2].attrs['aria-pressed'], 'true');
buttons[2].listeners.click();
assert.strictEqual(saved.get('gangnam-wide-info-theme-v2'), 'ink-scroll');
assert.strictEqual(styleWrites.length, 2, '테마 선택은 CSS 변수 한 번만 기록해야 함');
assert.strictEqual(styleWrites[1][0], '--wide-info-frame-image');

console.log('ui_theme: 3 themes · one shared 9-slice · persistence/intro exclusion OK');
