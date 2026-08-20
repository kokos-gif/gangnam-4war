/* 2026-08-19: 병사 NPC 16명·마을사람 37명 배치와 수상 회피 계약을 고정한다. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { loadGameJoined, TERRITORY_FILES, ROOT } = require('./_load');

const G = loadGameJoined(TERRITORY_FILES.concat(['js/npcs.js']), `({
  TUNE, NPC_LOOKS, KINGDOMS, guAt, nearHanRiver, haversine,
  supportNpcArtOf, townNpcArtOf, blockAmbientNpcMapClick,
  supportRoles: SUPPORT_NPC_ROLES.map(r => r.key),
  townKinds: TOWN_NPC_KINDS.map(r => r.key),
  spawnAmbientSource: String(spawnAmbientNpc),
  snapshot(perDong) {
    TUNE.TOWN_PER_DONG = perDong;
    spawnAllSages();
    return {
      sages: sages.length,
      ambient: ambientNpcs.map(n => ({
        scope: n.scope, kingdom: n.kingdom, dong: n.dong, kind: n.kind,
        pos: n.pos.slice(), art: n.el.className.includes('npc-art'),
      })),
      townDongs: townDongNames(),
      allDongCount: SEOUL_GU.features.length,
    };
  },
  auditMovement(steps) {
    map = { project: p => ({ x: p[0], y: p[1] }) };
    const bad = [];
    for (let i = 0; i < steps; i++) {
      tickAmbientNpcs(1);
      for (const n of ambientNpcs) {
        const dong = n.scope === 'support' ? KINGDOMS[n.kingdom].capital : n.dong;
        if (nearHanRiver(n.pos) || guAt(n.pos) !== dong) bad.push({ scope: n.scope, dong, kind: n.kind, pos: n.pos.slice() });
      }
    }
    return bad.slice(0, 10);
  },
})`);

assert.deepStrictEqual(Array.from(G.supportRoles), ['canon', 'drum', 'scholar', 'supply']);
assert.deepStrictEqual(Array.from(G.townKinds),
  ['farmer', 'farmwife', 'porter', 'maiden', 'merchant', 'smith', 'fisher', 'butcher']);

const colorByKingdom = { wei: 'blue', shu: 'green', wu: 'red', jin: 'yellow' };
for (const [kingdom, color] of Object.entries(colorByKingdom)) {
  for (const role of G.supportRoles) {
    const art = G.supportNpcArtOf(kingdom, role);
    assert(art && art.walk.includes(`aux_${color}_${role}_walking_sheet_A.png`));
  }
}
for (const kind of G.townKinds) {
  const art = G.townNpcArtOf(kind);
  assert(art && art.walk.includes(`npc_${kind}_walking_sheet_A.png`));
}

const one = G.snapshot(1);
const supports = one.ambient.filter(n => n.scope === 'support');
const towns = one.ambient.filter(n => n.scope === 'town');
assert.strictEqual(one.sages, 8);
assert.strictEqual(supports.length, 16);
assert.strictEqual(towns.length, 37);
assert.strictEqual(new Set(one.townDongs).size, 37);
assert.strictEqual(one.allDongCount, 52);
const formerOuter = new Set([
  '이촌동', '서빙고동', '동빙고동', '한남동', '옥수동', '금호동', '행당동', '응봉동',
  '성수동1가', '성수동2가', '자양동', '구의동', '광장동', '사당동', '흑석동',
]);
assert(one.townDongs.some(n => formerOuter.has(n)), '마을사람 37명이 기존 중심 37동에만 다시 몰렸다');
assert(one.ambient.every(n => n.art), '설치된 NPC 중 그림 폴백으로 떨어진 개체가 있다');
for (const n of supports) {
  assert.strictEqual(G.guAt(n.pos), G.KINGDOMS[n.kingdom].capital, `${n.kingdom}/${n.kind}가 수도 동 밖이다`);
  assert(!G.nearHanRiver(n.pos), `${n.kingdom}/${n.kind}가 한강 위다`);
}
for (const kingdom of Object.keys(colorByKingdom)) {
  const group = supports.filter(n => n.kingdom === kingdom);
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) {
      assert(G.haversine(group[i].pos, group[j].pos) >= G.TUNE.AMBIENT_NPC_MIN_GAP - 0.01,
        `${kingdom} 병사 NPC ${group[i].kind}/${group[j].kind}가 너무 빽빽하다`);
    }
  }
}
for (const n of towns) {
  assert.strictEqual(G.guAt(n.pos), n.dong, `${n.dong}/${n.kind}가 자기 동 밖이다`);
  assert(!G.nearHanRiver(n.pos), `${n.dong}/${n.kind}가 한강 위다`);
}
assert.deepStrictEqual(Array.from(G.auditMovement(800)), [], '배회 중 자기 동 밖이나 한강 위를 밟은 NPC가 있다');

const off = G.snapshot(0).ambient;
assert.strictEqual(off.filter(n => n.scope === 'support').length, 16);
assert.strictEqual(off.filter(n => n.scope === 'town').length, 0);
let clickStops = 0;
G.blockAmbientNpcMapClick({ stopPropagation() { clickStops++; } });
assert.strictEqual(clickStops, 1, '비전투 NPC 클릭이 지도 이동으로 버블링된다');
assert(G.spawnAmbientSource.includes("addEventListener('click', blockAmbientNpcMapClick)"),
  '비전투 NPC 마커에 지도 클릭 차단기가 연결되지 않았다');
assert(!G.spawnAmbientSource.includes('sageTalk') && !G.spawnAmbientSource.includes('commandMove'),
  '비전투 NPC 클릭에 대화나 이동 기능이 연결됐다');
assert(!G.spawnAmbientSource.includes('sage-ally'), '마을사람에 아군 표시가 연결됐다');

for (const role of G.supportRoles) {
  for (const color of Object.values(colorByKingdom)) {
    assert(fs.existsSync(path.join(ROOT, 'img', 'sheet', 'npc', 'support', `aux_${color}_${role}_walking_sheet_A.png`)));
  }
}
for (const kind of G.townKinds) {
  assert(fs.existsSync(path.join(ROOT, 'img', 'sheet', 'npc', 'town', `npc_${kind}_walking_sheet_A.png`)));
}

for (const key of ['aux-canon', 'aux-drum', 'aux-scholar', 'aux-supply',
  'town-farmer', 'town-farmwife', 'town-porter', 'town-maiden',
  'town-merchant', 'town-smith', 'town-fisher', 'town-butcher']) {
  assert(G.NPC_LOOKS[key] && G.NPC_LOOKS[key].charClass === 'npc' && G.NPC_LOOKS[key].sheetVar === 'npc');
}

const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
assert(css.includes('.unit .char-wrap, .sage-marker .char-wrap, .ambient-npc-marker .char-wrap'));
assert(css.includes('.unit.walking .char-png.c-npc'));
assert(css.includes('.ambient-npc-marker.walking .char-png.c-npc'));
assert(css.includes('.ambient-npc-marker.flip.walking .char-png.c-npc'));
assert(css.includes('to   { background-position-x: calc(var(--sheet-frame) * -8); }'));

console.log('✓ NPC 배치: 병사 16 · 마을사람 37 · 수상 0 · TOWN_PER_DONG=0 차단');
