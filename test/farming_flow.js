#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const { loadGameJoined, TERRITORY_FILES, ROOT } = require('./_load');

const G = loadGameJoined(TERRITORY_FILES.concat(['js/farming.js', 'js/save.js']), `({
  types: FARMING_TYPES.map(d => ({ ...d })),
  plan: farmingPlacementPlan().map(p => ({ dong: p.dong, pos: p.pos.slice(), faction: p.faction, radial: p.radial, type: { ...p.type } })),
  medianDongRadius: Object.values(GU_OFFICE).map(p => haversine(FARMING_WORLD_CENTER, p)).sort((a, b) => a - b)[Math.floor(Object.keys(GU_OFFICE).length / 2)],
  startPos: GU_OFFICE[KINGDOMS.wu.capital].slice(),
  guAt, guFaction, nearHanRiver, haversine, TUNE,
  goals: farmingPlacementPlan().map((p, i) => farmingHitGoal(p.type.id + ':' + p.dong + ':' + i)),
  approachProbe() {
    const p = farmingPlacementPlan()[0];
    player = { type: 'inf' };
    const stop = farmingApproachPoint(p);
    return { dong: p.dong, stop, distance: haversine(stop, p.pos) };
  },
  hitProbe() {
    const node = { hits: 0, hitGoal: 4, depleted: false };
    const seq = [farmingRecordHit(node, true), farmingRecordHit(node, true), farmingRecordHit(node, true)];
    const full = farmingRecordHit(node, false), held = node.hits;
    const mined = farmingRecordHit(node, true);
    return { seq, full, held, mined, hits: node.hits, depleted: node.depleted };
  },
  materialProbe() {
    resetMaterialBag();
    const first = materialAdd('iron_ore', 1), stacked = materialAdd('iron_ore', 2);
    const unknown = materialAdd('not_a_resource', 1);
    return { first, stacked, unknown, count: materialBag.iron_ore };
  },
  saveProbe() {
    const saved = normalizeGameSave({
      v: 1, addr: { name: '채집 시험', pos: [127.045, 37.507] }, kingdom: 'wei',
      char: { type: 'inf', rankIdx: 0, baseMax: 100, troops: 100 },
      materials: { iron_ore: 2 },
    });
    return saved && saved.materials && saved.materials.iron_ore;
  },
  initProbe() {
    map = { project: () => ({ x: 0, y: 0 }) };
    return initFarming().length;
  },
})`);

assert.deepStrictEqual(Array.from(G.types, d => d.name),
  ['철광석', '홍옥', '홍옥석', '백수정', '옥석', '금광석', '고급수정', '용암석', '영혼석']);
assert.deepStrictEqual(Array.from(G.types, d => `${d.row},${d.col}`),
  ['0,0', '0,1', '0,2', '1,0', '1,1', '1,2', '2,0', '2,1', '2,2']);
assert.deepStrictEqual(Array.from(G.types, d => d.groundPadPct),
  [11, 11, 11, 18, 18, 18, 21, 21, 21]);
assert.strictEqual(G.plan.length, 18, '기본 자원 노드는 18개여야 한다');
assert.strictEqual(new Set(G.plan.map(p => p.dong)).size, G.plan.length, '한 동에 자원 노드가 겹쳤다');
for (const type of G.types) {
  assert.strictEqual(G.plan.filter(p => p.type.id === type.id).length, 2, `${type.name}이 2개가 아니다`);
}
for (const p of G.plan) {
  assert.strictEqual(G.guAt(p.pos), p.dong, `${p.type.name}/${p.dong}가 자기 동 밖이다`);
  assert(!G.nearHanRiver(p.pos), `${p.type.name}/${p.dong}가 물 위다`);
}
const factionCounts = Object.fromEntries(['wei', 'wu', 'shu', 'jin'].map(faction =>
  [faction, G.plan.filter(p => p.faction === faction).length]));
assert(Math.max(...Object.values(factionCounts)) - Math.min(...Object.values(factionCounts)) <= 1,
  `자원 노드가 4국에 균등하지 않다: ${JSON.stringify(factionCounts)}`);
assert(G.plan.some(p => G.haversine(p.pos, G.startPos) <= 1000),
  '압구정 시작권 1km 안에 바로 발견할 자원 노드가 없다');
let minGap = Infinity;
for (let i = 0; i < G.plan.length; i++) for (let j = i + 1; j < G.plan.length; j++)
  minGap = Math.min(minGap, G.haversine(G.plan[i].pos, G.plan[j].pos));
assert(minGap >= 450, `자원 노드 최소 간격이 너무 좁다: ${minGap.toFixed(1)}m`);

assert(G.goals.every(n => n === 4 || n === 5));
assert(G.goals.includes(4) && G.goals.includes(5), '4회·5회 노드가 모두 있어야 한다');
const approach = G.approachProbe();
assert.strictEqual(G.guAt(approach.stop), approach.dong);
assert(approach.distance > 0 && approach.distance < G.TUNE.FARMING_HIT_RANGE,
  '이동 명령이 자원과 겹치거나 타격 거리 밖에 멈춘다');
const hit = G.hitProbe();
assert.deepStrictEqual(Array.from(hit.seq), ['hit', 'hit', 'hit']);
assert.deepStrictEqual({ full: hit.full, held: hit.held, mined: hit.mined, hits: hit.hits, depleted: hit.depleted },
  { full: 'full', held: 3, mined: 'mined', hits: 4, depleted: true });
const material = G.materialProbe();
assert.strictEqual(material.first, true);
assert.strictEqual(material.stacked, true);
assert.strictEqual(material.unknown, false);
assert.strictEqual(material.count, 3);
assert.strictEqual(G.saveProbe(), 2, '채집 조각이 저장본 정규화에서 사라진다');
assert.strictEqual(G.initProbe(), 18, '지도 초기화에서 자원 마커 18개를 만들지 못했다');

function pngSize(file) {
  const b = fs.readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
for (const file of ['metal.png', 'small_metal.png']) {
  const full = path.join(ROOT, 'img', 'farming', file);
  assert(fs.existsSync(full), `${file}이 게임 자산 폴더에 없다`);
  assert.deepStrictEqual(pngSize(full), [1254, 1254], `${file}은 418px 3×3 시트가 아니다`);
}

const index = readSrc(path.join(ROOT, 'index.html'));
const css = readSrc(path.join(ROOT, 'style.css'));
const app = readSrc(path.join(ROOT, 'js', 'app.js'));
const loop = readSrc(path.join(ROOT, 'js', 'loop.js'));
const wasd = readSrc(path.join(ROOT, 'js', 'wasd_move.js'));
const save = readSrc(path.join(ROOT, 'js', 'save.js'));
const farming = readSrc(path.join(ROOT, 'js', 'farming.js'));
assert(index.includes('js/farming.js?v=20260823-buffdrop'));
assert(index.includes('style.css?v=20260825-tutorart1'));
assert(index.includes('js/preheat.js?v=20260826-preheat1'));
assert(index.includes('js/loop.js?v=20260826-preheat1'));
assert(index.indexOf('js/territory.js') < index.indexOf('js/farming.js'));
assert(index.indexOf('js/farming.js') < index.indexOf('js/save.js'));
assert(css.includes("url('img/farming/metal.png')") && css.includes("url('img/farming/small_metal.png')"));
const markerRule = /\.farming-marker\s*\{([^}]*)\}/.exec(css);
assert(markerRule && !/\bposition\s*:/.test(markerRule[1]) && !/\btransform\s*:/.test(markerRule[1]),
  'MapLibre 채집 마커 루트가 position 또는 transform을 덮어쓴다');
assert(css.includes('.farming-node-anchor')
  && css.includes('transform: translateY(var(--farming-pad, 0%));'));
const nodeSpriteRule = /\.farming-node-sprite\s*\{([^}]*)\}/.exec(css);
assert(nodeSpriteRule && /width:\s*60%/.test(nodeSpriteRule[1])
  && /height:\s*60%/.test(nodeSpriteRule[1]) && /margin:\s*20%/.test(nodeSpriteRule[1]),
  '채굴 광석 그림은 클릭 영역 안에서 원래 크기의 60%여야 한다');
assert(farming.includes("el.dataset.depthLayer = '0'")
  && farming.includes("anchor.className = 'farming-node-anchor'"));
assert(app.includes('initFarming()') && app.includes('materials: typeof materialBag'));
assert(loop.includes('tickFarming(gdt)') && loop.includes('resetFarmingRuntime(true)'));
assert(save.includes('materials: savePlainObject(raw.materials)'));
assert(wasd.includes("kind: 'resource'") && wasd.includes('hitFarmingNode(h.foe)'));

console.log(`외곽 자원 채집 — 9종 · ${G.plan.length}개 · 최소 간격 ${Math.round(minGap)}m · 검사 완료`);
