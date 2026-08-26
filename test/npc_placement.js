/* 2026-08-19: 병사 NPC 16명·마을사람 37명 배치와 수상 회피 계약을 고정한다. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const { loadGameJoined, TERRITORY_FILES, ITEM_FILES, ROOT } = require('./_load');

const G = loadGameJoined(TERRITORY_FILES.concat(['js/npcs.js']), `({
  TUNE, NPC_LOOKS, KINGDOMS, guAt, nearHanRiver, haversine,
  supportNpcArtOf, townNpcArtOf, blockAmbientNpcMapClick,
  sageLinesFilled: Object.values(SAGE_LINES).every(pair => pair.length === 2 && pair.every(pool => pool.length >= 1)),
  sageTalkArtPaths: ['wei', 'shu', 'wu', 'jin']
    .flatMap(kingdom => [0, 1].map(slot => sageTalkArtOf({ kingdom, slot }))),
  heroLinesFilled: Object.values(HERO_LINES)
    .every(pair => pair.length === 2 && pair.every(pool => pool.length === 5)),
  heroTalkArtPaths: ['wei', 'shu', 'wu', 'jin'].map(kingdom => heroTalkArtOf({ kingdom })),
  heroNames: ['wei', 'shu', 'wu', 'jin']
    .flatMap(kingdom => [0, 1].map(slot => heroFullName(kingdom, slot))),
  sageLineCycleProbe() {
    const pool = SAGE_LINES.wei[0];
    const before = pool.slice();
    try {
      pool.splice(0, pool.length, '첫째', '둘째');
      const sage = { kingdom: 'wei', slot: 0 };
      return [sageLineFor(sage), sageLineFor(sage), sageLineFor(sage)];
    } finally { pool.splice(0, pool.length, ...before); }
  },
  heroTalkProbe() {
    const oldPlayer = player, oldKingdom = playerKingdom, oldTime = gameTime;
    const oldAmbient = ambientNpcs, oldSages = sages, oldOpen = openNpcTalk;
    const oldLog = log, oldFloat = floatText;
    const oldHeroes = { ...heroes }, oldCapitalHeroes = { ...capitalHeroes };
    const opened = [];
    const el = { classList: { add() {}, remove() {} } };
    const origin = [127, 37];
    const border = { hero: true, kingdom: 'wei', questHero: false, state: 'idle',
      name: heroFullName('wei', 0), pos: offsetPoint(origin, 60, 90), el };
    const capital = { hero: true, kingdom: 'wei', questHero: true, state: 'idle',
      name: heroFullName('wei', 1), pos: offsetPoint(origin, 90, 90), el };
    const enemy = { hero: true, kingdom: 'shu', questHero: false, state: 'idle',
      name: heroFullName('shu', 0), pos: offsetPoint(origin, 10, 90), el };
    try {
      player = { state: 'idle', pos: origin.slice() };
      playerKingdom = 'wei'; gameTime = 1000; ambientNpcs = []; sages = [];
      for (const key of Object.keys(heroes)) delete heroes[key];
      for (const key of Object.keys(capitalHeroes)) delete capitalHeroes[key];
      heroes.wei = border; heroes.shu = enemy; capitalHeroes.wei = capital;
      openNpcTalk = data => {
        opened.push({ name: data.name, line: data.line, art: data.art || '', giftText: data.giftText || '' });
        return true;
      };
      log = () => {}; floatText = () => ({});

      const nearest = nearestTalkableNpc();
      border.state = 'battle';
      const whileBorderBattles = nearestTalkableNpc();
      border.state = 'idle';
      const foreign = heroTalk(enemy);
      const first = npcTalkTo(border);
      const cooling = npcTalkTo(border);
      const capitalFirst = npcTalkTo(capital);
      gameTime = 1090;
      const second = npcTalkTo(border);
      return {
        nearest: nearest && nearest.name,
        whileBorderBattles: whileBorderBattles && whileBorderBattles.name,
        foreign, first, cooling, capitalFirst, second, opened,
        talkAt: border.heroTalkAt, lineIdx: border.heroLineIdx,
      };
    } finally {
      player = oldPlayer; playerKingdom = oldKingdom; gameTime = oldTime;
      ambientNpcs = oldAmbient; sages = oldSages; openNpcTalk = oldOpen;
      log = oldLog; floatText = oldFloat;
      for (const key of Object.keys(heroes)) delete heroes[key];
      for (const key of Object.keys(capitalHeroes)) delete capitalHeroes[key];
      Object.assign(heroes, oldHeroes); Object.assign(capitalHeroes, oldCapitalHeroes);
    }
  },
  openNpcTalkSource: String(openNpcTalk),
  closeNpcTalkSource: String(closeNpcTalk),
  supportRoles: SUPPORT_NPC_ROLES.map(r => r.key),
  supportNames: SUPPORT_NPC_ROLES.map(r => r.name),
  townKinds: TOWN_NPC_KINDS.map(r => r.key),
  townNames: TOWN_NPC_KINDS.map(r => r.name),
  spawnAmbientSource: String(spawnAmbientNpc),
  snapshot(perDong) {
    TUNE.TOWN_PER_DONG = perDong;
    spawnAllSages();
    return {
      sages: sages.length,
      sageSlots: sages.map(s => s.slot),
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
  nearestTalkProbe() {
    const oldPlayer = player, oldAmbient = ambientNpcs, oldSages = sages, oldKingdom = playerKingdom;
    const origin = [127, 37];
    const el = { classList: { add() {}, remove() {} } };
    try {
      playerKingdom = 'shu';
      player = { state: 'idle', pos: origin.slice() };
      ambientNpcs = [
        { scope: 'town', name: '주민', pos: offsetPoint(origin, 80, 90), el },
        { scope: 'support', kingdom: 'shu', kind: 'supply', name: '지원병',
          pos: offsetPoint(origin, 70, 90), el },
      ];
      sages = [
        { kingdom: 'wei', name: '적국 도사', pos: offsetPoint(origin, 5, 90), el },
        { kingdom: 'shu', name: '아군 도사', pos: offsetPoint(origin, 60, 90), el },
      ];
      const closest = nearestTalkableNpc();
      sages[1].pos = offsetPoint(origin, 140, 90);
      const withoutSage = nearestTalkableNpc();
      ambientNpcs = [
        { scope: 'support', kingdom: 'shu', kind: 'missing', name: '빈 지원병',
          pos: offsetPoint(origin, 10, 90), el },
      ];
      sages = [];
      const emptySupport = nearestTalkableNpc();
      player.state = 'dead';
      return { closest: closest && closest.name, withoutSage: withoutSage && withoutSage.name,
        emptySupport: emptySupport && emptySupport.name, whileDead: nearestTalkableNpc() };
    } finally {
      player = oldPlayer; ambientNpcs = oldAmbient; sages = oldSages; playerKingdom = oldKingdom;
    }
  },
})`);

const ToheoG = loadGameJoined(TERRITORY_FILES.concat(['js/toheo.js']), `({
  riderKinds: TOHEO_KINDS.slice(),
  formationTune: { cols: TUNE.TOHEO_COLS, colGap: TUNE.TOHEO_COL_GAP_M, rowGap: TUNE.TOHEO_ROW_GAP_M },
  formationProbe(count) {
    const oldMap = map;
    try {
      map = {};
      return toheoSpawnRiders({ heading: 0, from: [127, 37], to: [127.01, 37] }, count)
        .map(rider => ({ lat: rider.lat, back: rider.back }));
    } finally { map = oldMap; }
  },
  strikeProbe() {
    const playerSq = { troops: 100, injured: 2, faction: 'player', dead: false, gauge: 0,
      renderGauge() { this.gauge++; } };
    const lastSq = { troops: 2, injured: 0, faction: 'enemy', dead: false, gauge: 0,
      renderGauge() { this.gauge++; } };
    const playerLost = toheoStrike(playerSq, 15);
    const lastLost = toheoStrike(lastSq, 100);
    return { playerLost, playerTroops: playerSq.troops, injured: playerSq.injured,
      playerGauge: playerSq.gauge, lastLost, lastTroops: lastSq.troops, lastGauge: lastSq.gauge };
  },
  routeProbe() {
    const oldPlayer = player;
    try {
      player = { pos: [127.03, 37.51] };
      const small = toheoMarchLine('shu', false);
      const big = toheoMarchLine('shu', true);
      return {
        smallPassM: haversine(player.pos, small.center),
        smallSpanM: haversine(small.from, small.center),
        bigCenterM: haversine(big.center, toheoAnchor('shu')),
        bigSpanM: haversine(big.center, big.to),
      };
    } finally { player = oldPlayer; }
  },
  sequenceProbe() {
    const squads = Array.from({ length: 4 }, () => ({
      troops: 100, injured: 0, faction: 'enemy', dead: false, gauge: 0,
      renderGauge() { this.gauge++; },
    }));
    try {
      toheoState.raid = {
        big: false, kingdom: 'shu',
        line: { heading: 225, from: [127, 37], to: [127.01, 37.01] },
        riders: [], progress: 0, lost: 0, struck: 0, marchSec: 20, pct: 15, queue: squads,
      };
      advanceToheoRaid(5);
      const quarter = squads.map(s => s.troops);
      advanceToheoRaid(5);
      const half = squads.map(s => s.troops);
      return { quarter, half, struck: toheoState.raid.struck, lost: toheoState.raid.lost };
    } finally { toheoState.raid = null; }
  },
  resetProbe() {
    let removed = 0;
    toheoState.elapsed = 777;
    toheoState.camHoldUntil = 999;
    toheoState.raid = { riders: [{ marker: { remove() { removed++; } } }] };
    resetToheoRuntimeState();
    return { removed, elapsed: toheoState.elapsed, smallAt: toheoState.smallAt,
      bigAt: toheoState.bigAt, camHoldUntil: toheoState.camHoldUntil, raid: toheoState.raid };
  },
})`);

const GiftG = loadGameJoined(ITEM_FILES.concat(['js/hud.js', 'js/water.js', 'js/territory.js', 'js/npcs.js']), `({
  giftKinds: { ...TOWN_NPC_GIFT_KIND },
  butcherGiftDef: () => {
    const d = POTION_BY_ID[BUTCHER_GIFT_ID];
    return d ? { id: d.id, tier: itemTier(d), axis: d.axis } : null;
  },
  giftTierProbe: roll => townNpcGiftTier(() => roll),
  potionPoolProbe: (kind, tier) => townNpcPotionPool(kind, tier).map(d => ({ id: d.id, tier: itemTier(d), recruit: !!d.recruitPct, mp: !!d.mp })),
  smithPoolProbe: (tier, type) => townNpcSmithPool(tier, type).map(d => ({ id: d.id, tier: itemTier(d), usable: itemUsable(d, type) })),
  rawMeatProbe: () => {
    const d = ITEM_BY_ID.raw_meat;
    return { exists: !!d, slot: itemEquipSlot(d), usable: itemUsable(d, 'inf'), price: itemSellPrice(d),
      icon: d && d.icon, png: itemPngPath(d) };
  },
  giftProbe: (kind, type = 'inf', rolls = [0.9, 0]) => {
    const oldPlayer = player, oldBag = bag, oldPotionBag = potionBag, oldLog = log, oldFloat = floatText;
    const oldUpdate = updateHUD, oldRender = renderInventory, oldSlots = TUNE.BAG_SLOTS;
    let i = 0;
    try {
      player = { type, state: 'idle', pos: [127, 37.5], gold: 0, ginseng: 0, jerky: 0,
        weaponItem: null, shieldItem: null, helmItem: null, armorItem: null, trinketItem1: null, trinketItem2: null };
      bag = {}; potionBag = {}; TUNE.BAG_SLOTS = 99;
      log = () => {}; floatText = () => ({}); updateHUD = () => {}; renderInventory = () => {};
      registerPotions();
      const result = townNpcGiveGift({ kind, name: kind, pos: player.pos }, () => rolls[i++] ?? 0);
      return { result, bag: { ...bag }, potions: { ...potionBag }, gold: player.gold,
        itemUsable: result.itemId && ITEM_BY_ID[result.itemId] ? itemUsable(ITEM_BY_ID[result.itemId], type) : null };
    } finally {
      player = oldPlayer; bag = oldBag; potionBag = oldPotionBag; log = oldLog; floatText = oldFloat;
      updateHUD = oldUpdate; renderInventory = oldRender; TUNE.BAG_SLOTS = oldSlots;
    }
  },
  cooldownProbe: () => {
    const oldPlayer = player, oldBag = potionBag, oldLog = log, oldFloat = floatText;
    const oldUpdate = updateHUD, oldRender = renderInventory, oldTime = gameTime;
    let i = 0;
    try {
      player = { type: 'inf', state: 'idle', pos: [127, 37.5], gold: 0, ginseng: 0, jerky: 0,
        weaponItem: null, shieldItem: null, helmItem: null, armorItem: null, trinketItem1: null, trinketItem2: null };
      potionBag = {}; log = () => {}; floatText = () => ({}); updateHUD = () => {}; renderInventory = () => {};
      registerPotions(); gameTime = 1000;
      const npc = { scope: 'town', kind: 'porter', name: '임장꾼', pos: player.pos.slice(), talkAt: -1e9 };
      const rng = () => [0, 0.9, 0, 0][i++] ?? 0;
      townNpcTalk(npc, rng);
      const first = { ...potionBag };
      townNpcTalk(npc, rng);
      return { first, second: { ...potionBag }, talkAt: npc.talkAt };
    } finally {
      player = oldPlayer; potionBag = oldBag; log = oldLog; floatText = oldFloat;
      updateHUD = oldUpdate; renderInventory = oldRender; gameTime = oldTime;
    }
  },
  foreignLandProbe: () => {
    const oldPlayer = player, oldBag = bag, oldPotionBag = potionBag, oldLog = log, oldFloat = floatText;
    const oldUpdate = updateHUD, oldRender = renderInventory, oldTime = gameTime;
    const oldOwnLand = onOwnLand, oldOpen = openNpcTalk;
    const opened = [];
    try {
      player = { type: 'inf', state: 'idle', pos: [127, 37.5], gold: 0, ginseng: 0, jerky: 0,
        weaponItem: null, shieldItem: null, helmItem: null, armorItem: null, trinketItem1: null, trinketItem2: null };
      bag = {}; potionBag = {}; log = () => {}; floatText = () => ({});
      updateHUD = () => {}; renderInventory = () => {}; openNpcTalk = data => opened.push(data);
      registerPotions(); gameTime = 1000;
      let own = false;
      onOwnLand = () => own;
      const npc = { scope: 'town', kind: 'porter', name: '임장꾼', pos: player.pos.slice(), talkAt: -1e9 };
      const before = { bag: { ...bag }, potions: { ...potionBag }, gold: player.gold, talkAt: npc.talkAt };
      const foreignReturned = townNpcTalk(npc, () => 0.9);
      const foreign = { returned: foreignReturned, opened: opened.at(-1), bag: { ...bag },
        potions: { ...potionBag }, gold: player.gold, talkAt: npc.talkAt };
      own = true;
      const ownReturned = townNpcTalk(npc, () => 0.9);
      const allied = { returned: ownReturned, opened: opened.at(-1), bag: { ...bag },
        potions: { ...potionBag }, gold: player.gold, talkAt: npc.talkAt };
      return { before, foreign, allied, foreignLines: [...TOWN_NPC_FOREIGN_LINES] };
    } finally {
      player = oldPlayer; bag = oldBag; potionBag = oldPotionBag; log = oldLog; floatText = oldFloat;
      updateHUD = oldUpdate; renderInventory = oldRender; gameTime = oldTime;
      onOwnLand = oldOwnLand; openNpcTalk = oldOpen;
    }
  },
  talkDistanceProbe: () => {
    const oldPlayer = player, oldTime = gameTime, oldAmbient = ambientNpcs, oldActor = npcTalkActor;
    const oldLog = log, oldFloat = floatText, oldUpdate = updateHUD, oldRender = renderInventory;
    const oldGet = document.getElementById;
    const classes = new Set(['hidden']);
    const classList = {
      add: name => classes.add(name), remove: name => classes.delete(name),
      contains: name => classes.has(name),
      toggle: (name, force) => force ? classes.add(name) : classes.delete(name),
    };
    const node = () => ({
      dataset: {}, classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
      style: { setProperty() {} }, addEventListener() {}, setAttribute() {}, textContent: '',
    });
    const nodes = {
      'npc-talk': { ...node(), classList },
      'npc-talk-name': node(), 'npc-talk-portrait': node(), 'npc-talk-body': node(),
      'npc-talk-gift': node(), 'npc-talk-close': node(), 'npc-talk-thanks': node(),
    };
    const origin = [127, 37];
    const npc = { scope: 'town', kind: 'merchant', name: '나락행상', pos: origin.slice(), talkAt: -1e9 };
    try {
      document.getElementById = id => nodes[id] || null;
      log = () => {}; floatText = () => ({}); updateHUD = () => {}; renderInventory = () => {};
      ambientNpcs = []; npcTalkActor = null; gameTime = 1000;
      player = { type: 'inf', state: 'idle', pos: offsetPoint(origin, 100, 90), gold: 0 };
      const farReturn = townNpcTalk(npc, () => 0);
      const far = { returned: farReturn, hidden: classes.has('hidden'), gold: player.gold };

      player.pos = offsetPoint(origin, 60, 90);
      const nearReturn = townNpcTalk(npc, () => 0);
      const near = { returned: nearReturn, hidden: classes.has('hidden'), sageArt: classes.has('sage-art') };

      player.pos = offsetPoint(origin, 130, 90);
      tickAmbientNpcs(0);
      const closedAt130 = classes.has('hidden');

      player.pos = offsetPoint(origin, 60, 90);
      townNpcTalk(npc, () => 0);
      player.pos = offsetPoint(origin, 100, 90);
      tickAmbientNpcs(0);
      return { far, near, closedAt130, openAt100: !classes.has('hidden') };
    } finally {
      player = oldPlayer; gameTime = oldTime; ambientNpcs = oldAmbient; npcTalkActor = oldActor;
      log = oldLog; floatText = oldFloat; updateHUD = oldUpdate; renderInventory = oldRender;
      document.getElementById = oldGet;
    }
  },
  supportTalkProbe: () => {
    const oldPlayer = player, oldKingdom = playerKingdom, oldTime = gameTime;
    const oldOpen = openNpcTalk, oldLog = log, oldFloat = floatText;
    const opened = [];
    const npc = { scope: 'support', kingdom: 'shu', kind: 'scholar', name: '책사',
      pos: [127, 37], talkAt: -1e9 };
    try {
      player = { state: 'idle', pos: npc.pos.slice(), gold: 7 };
      playerKingdom = 'shu'; gameTime = 1000;
      openNpcTalk = data => { opened.push({ line: data.line, giftText: data.giftText || '' }); return true; };
      log = () => {}; floatText = () => ({});
      const own = supportNpcTalk(npc, () => 0);
      const cooling = supportNpcTalk(npc, () => 0);
      gameTime = 1090;
      playerKingdom = 'wei';
      const foreign = supportNpcTalk(npc, () => 0);
      return { own, cooling, foreign, opened, talkAt: npc.talkAt, gold: player.gold };
    } finally {
      player = oldPlayer; playerKingdom = oldKingdom; gameTime = oldTime;
      openNpcTalk = oldOpen; log = oldLog; floatText = oldFloat;
    }
  },
  sageTalkProbe: () => {
    const oldPlayer = player, oldKingdom = playerKingdom, oldTime = gameTime;
    const oldOpen = openNpcTalk, oldLog = log, oldFloat = floatText, oldUpdate = updateHUD;
    const opened = [];
    const sage = { kingdom: 'wei', slot: 0, name: SAGE_NAMES.wei[0],
      pos: [127, 37], talkAt: -1e9, lineIdx: 0 };
    try {
      player = { state: 'idle', pos: sage.pos.slice(), gold: 0 };
      playerKingdom = 'wei'; gameTime = 1000;
      openNpcTalk = data => {
        opened.push({ line: data.line, art: data.art || '', giftText: data.giftText || '' });
        return true;
      };
      log = () => {}; floatText = () => ({}); updateHUD = () => {};
      sageTalk(sage);
      const firstGold = player.gold;
      sageTalk(sage);
      return { opened, firstGold, afterCoolingGold: player.gold,
        talkAt: sage.talkAt, lineIdx: sage.lineIdx };
    } finally {
      player = oldPlayer; playerKingdom = oldKingdom; gameTime = oldTime;
      openNpcTalk = oldOpen; log = oldLog; floatText = oldFloat; updateHUD = oldUpdate;
    }
  },
})`);

assert.deepStrictEqual(Array.from(G.supportRoles), ['canon', 'drum', 'scholar', 'supply']);
assert.deepStrictEqual(Array.from(G.supportNames), ['불장투석기', '군악대', '책사', '배달의보급병']);
assert.deepStrictEqual(Array.from(G.townKinds),
  ['farmer', 'farmwife', 'porter', 'maiden', 'merchant', 'smith', 'fisher', 'butcher']);
assert.deepStrictEqual(Array.from(G.townNames),
  ['서학농부', '장투아낙', '임장꾼', '공모주 모', '나락행상', '물타기대장장이', '저점어부', '큰손백정']);
const sageTalkArtPaths = [
  'img/ui/dosa/dosa_jaechohwan.webp', 'img/ui/dosa/dosa_bandeung.webp',
  'img/ui/dosa/dosa_silgeoju.webp', 'img/ui/dosa/dosa_mayongsung.webp',
  'img/ui/dosa/dosa_gosukpi.webp', 'img/ui/dosa/dosa_nasutak.webp',
  'img/ui/dosa/dosa_jindo.webp', 'img/ui/dosa/dosa_ipkyul.webp',
];
assert.deepStrictEqual(Array.from(G.sageTalkArtPaths), sageTalkArtPaths,
  '도사·거사 여덟 자리와 대화창 그림의 순서가 어긋났다');
assert.strictEqual(new Set(G.sageTalkArtPaths).size, 8, '도사 대화창 그림이 중복 배선됐다');
const heroTalkArtPaths = [
  'img/ui/general/banpo_ge.webp', 'img/ui/general/jam_ge.webp',
  'img/ui/general/ap_ge.webp', 'img/ui/general/dae_ge.webp',
];
const heroNames = [
  '호가장군 초품아(楚品兒)', '금리장군 한은(韓垠)',
  '분양장군 완판(完販)', '신축장군 청약(淸約)',
  '추매장군 포모(怖慕)', '청약장군 국평(國坪)',
  '학군장군 선행(先行)', '수학장군 정시(鄭時)',
];
assert.deepStrictEqual(Array.from(G.heroTalkArtPaths), heroTalkArtPaths,
  '네 진영 장군 대화창 그림 순서가 어긋났다');
assert.strictEqual(new Set(G.heroTalkArtPaths).size, 4,
  '진영당 한 장씩 쓰는 장군 그림이 중복 배선됐다');
assert.deepStrictEqual(Array.from(G.heroNames), heroNames,
  '장군 대사표 자리와 화면 이름의 순서가 어긋났다');
assert(G.heroLinesFilled, '장군 여덟 자리 중 확정 대사 다섯 줄이 비어 있다');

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
assert.deepStrictEqual(Array.from(one.sageSlots), [0, 1, 0, 1, 0, 1, 0, 1],
  '도사·거사 개체에 대사표 슬롯이 남지 않았다');
assert(G.sageLinesFilled, '도사·거사 대사표 여덟 자리 중 빈 자리가 있다');
assert.deepStrictEqual(Array.from(G.sageLineCycleProbe()), ['첫째', '둘째', '첫째'],
  '도사 대사가 만날 때마다 순서대로 순환하지 않는다');
const heroTalk = JSON.parse(JSON.stringify(G.heroTalkProbe()));
assert.strictEqual(heroTalk.nearest, heroNames[0],
  '더 가까운 적국 장군을 제외하고 가장 가까운 아군 장군을 고르지 않는다');
assert.strictEqual(heroTalk.whileBorderBattles, heroNames[1],
  '교전 중인 장군을 제외한 본성 순찰 장군으로 후보가 넘어가지 않는다');
assert(!heroTalk.foreign && heroTalk.first && !heroTalk.cooling && heroTalk.capitalFirst && heroTalk.second,
  '장군 대화의 적국 차단·첫 대화·90게임초 쿨다운·재대화가 함께 동작하지 않는다');
assert.deepStrictEqual(heroTalk.opened, [
  { name: heroNames[0], line: '전군, 학군부터 지켜라! 호가는 그다음 문제다.',
    art: heroTalkArtPaths[0], giftText: '' },
  { name: heroNames[1], line: '전군 속도를 늦춰라. 이자가 오르면 행군도 길어진다.',
    art: heroTalkArtPaths[0], giftText: '' },
  { name: heroNames[0], line: '저 초등학교를 사수하라. 성문보다 저 담장이 더 귀하다.',
    art: heroTalkArtPaths[0], giftText: '' },
], '같은 진영 장군 둘이 같은 그림·서로 다른 이름과 대사를 쓰지 않는다');
assert.strictEqual(heroTalk.talkAt, 1090, '장군 재대화 시간이 게임초로 기록되지 않았다');
assert.strictEqual(heroTalk.lineIdx, 2, '장군 대사가 쿨다운 실패 때 건너뛰거나 순서대로 돌지 않는다');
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
assert.deepStrictEqual({ ...G.nearestTalkProbe() },
  { closest: '아군 도사', withoutSage: '지원병', emptySupport: null, whileDead: null },
  '근접 말 걸기가 적국 도사를 제외한 가장 가까운 한 명을 고르지 않는다');

const off = G.snapshot(0).ambient;
assert.strictEqual(off.filter(n => n.scope === 'support').length, 16);
assert.strictEqual(off.filter(n => n.scope === 'town').length, 0);
let clickStops = 0;
G.blockAmbientNpcMapClick({ stopPropagation() { clickStops++; } });
assert.strictEqual(clickStops, 1, '비전투 NPC 클릭이 지도 이동으로 버블링된다');
assert(G.spawnAmbientSource.includes('blockAmbientNpcMapClick(ev, npc)'),
  '비전투 NPC 마커에 지도 클릭 차단기가 연결되지 않았다');
assert(G.spawnAmbientSource.includes("scope === 'town'") || String(G.blockAmbientNpcMapClick).includes("scope === 'town'"),
  '마을사람 클릭이 주민 대화로 연결되지 않았다');
assert(!G.spawnAmbientSource.includes('commandMove'), '비전투 NPC 클릭에 이동 기능이 연결됐다');
assert(!G.spawnAmbientSource.includes('sage-ally'), '마을사람에 아군 표시가 연결됐다');

assert.deepStrictEqual(Object.keys(GiftG.giftKinds).sort(), Array.from(G.townKinds).sort(),
  '마을사람 8종 중 선물 종류가 빠졌다');
assert.deepStrictEqual([GiftG.giftTierProbe(0), GiftG.giftTierProbe(0.25)], [3, 1],
  '주민 선물의 중급 확률 경계가 틀렸다');
for (const type of ['inf', 'arc', 'spear']) {
  for (const tier of [1, 3]) {
    const pool = GiftG.smithPoolProbe(tier, type);
    assert(pool.length > 0 && pool.every(d => d.tier === tier && d.usable),
      `${type} 병종의 ${tier}등급 대장장이 선물에 장착 불가 아이템이 섞였다`);
  }
  assert.deepStrictEqual(Array.from(GiftG.smithPoolProbe(6, type)), [], '대장장이가 상급 장비를 선물한다');
}
for (const kind of ['farmer', 'peach', 'mp']) {
  const pool = [1, 3].flatMap(tier => Array.from(GiftG.potionPoolProbe(kind, tier)));
  assert(pool.length > 0 && pool.every(d => [1, 3].includes(d.tier)), `${kind} 주민 선물에 상급이 섞였다`);
  if (kind === 'farmer') assert(pool.every(d => !d.recruit && !d.mp), '농부가 모병책이나 공력 물약을 준다');
}
const meat = GiftG.rawMeatProbe();
assert(meat.exists && meat.slot === null && !meat.usable && meat.price > 0 && meat.icon === '🥩',
  '생고기가 장착 불가·판매 가능 재료로 배선되지 않았다');
assert(!fs.existsSync(path.join(ROOT, meat.png)) && G.openNpcTalkSource.includes("--npc-talk-icon"),
  '그림 없는 주민 선물의 이모지 폴백이나 대화 초상화 아이콘 배선이 없다');
const butcherDef = GiftG.butcherGiftDef();
assert(butcherDef && butcherDef.id === 'premium_animal_meat'
    && butcherDef.tier === 6 && butcherDef.axis === 'atk',
  '푸주한 육포는 기존 상급 동물고기의 6등급·공격력 효과를 그대로 써야 한다');
const butcherGift = GiftG.giftProbe('butcher');
assert(butcherGift.result.success && butcherGift.result.itemId === 'premium_animal_meat'
    && butcherGift.potions.premium_animal_meat === 1 && Object.keys(butcherGift.bag).length === 0,
  '푸주한 선물이 상급 동물고기로 지급되거나 물약칸으로 들어가지 않는다');
for (const kind of G.townKinds) {
  const gift = GiftG.giftProbe(kind);
  assert(gift.result.success, `${kind} 주민 선물 지급이 실패했다: ${gift.result.giftText}`);
  if (kind === 'smith') assert(gift.itemUsable, '대장장이 선물이 플레이어 병종과 맞지 않는다');
}
const cooldown = GiftG.cooldownProbe();
assert.deepStrictEqual(cooldown.second, cooldown.first, '같은 주민을 연속 클릭했는데 선물이 또 지급됐다');
const foreignLand = GiftG.foreignLandProbe();
assert(foreignLand.foreign.returned && foreignLand.foreign.opened.giftText === '',
  '적국 주민 대화창이 열리지 않거나 선물 문구가 비어 있지 않다');
assert(foreignLand.foreignLines.includes(foreignLand.foreign.opened.line),
  '적국 주민이 선물을 주지 않는 이유를 말하지 않는다');
assert.deepStrictEqual(foreignLand.foreign.bag, foreignLand.before.bag, '적국 주민이 장비 선물을 지급했다');
assert.deepStrictEqual(foreignLand.foreign.potions, foreignLand.before.potions, '적국 주민이 버프템 선물을 지급했다');
assert.strictEqual(foreignLand.foreign.gold, foreignLand.before.gold, '적국 주민이 금을 지급했다');
assert.strictEqual(foreignLand.foreign.talkAt, foreignLand.before.talkAt, '적국 대화가 선물 쿨다운을 걸었다');
assert(foreignLand.allied.returned && foreignLand.allied.opened.giftText
    && Object.values(foreignLand.allied.potions).some(n => n > 0),
  '적국 땅을 점령한 직후 주민 선물을 곧바로 받을 수 없다');
assert.strictEqual(foreignLand.allied.talkAt, 1000, '아군 땅 주민 선물 쿨다운이 기록되지 않았다');
const talkDistance = GiftG.talkDistanceProbe();
assert(!talkDistance.far.returned && talkDistance.far.hidden && talkDistance.far.gold === 0,
  '90m 밖 주민 대화가 열리거나 선물을 지급했다');
assert(talkDistance.near.returned && !talkDistance.near.hidden && !talkDistance.near.sageArt,
  '90m 안 주민 대화가 열리지 않거나 도사 그림 모드가 주민 창에 번졌다');
assert(talkDistance.closedAt130, '열린 주민 대화창이 126m 밖에서 닫히지 않았다');
assert(talkDistance.openAt100, '90~126m 히스테리시스 구간에서 주민 대화창이 닫혔다');
const supportTalk = JSON.parse(JSON.stringify(GiftG.supportTalkProbe()));
assert(supportTalk.own && !supportTalk.cooling && supportTalk.foreign,
  '지원 NPC의 아군 대화·90초 재대화 제한·적국 대화가 함께 동작하지 않는다');
assert.deepStrictEqual(supportTalk.opened, [
  { line: '모두가 아는 호재라면 적군도 벌써 알고 있소.', giftText: '' },
  { line: '남의 나라 장수에게 내어 줄 말은 없소.', giftText: '' },
], '지원 NPC 대사창이 열리지 않거나 적국 지원 NPC가 선물을 준다');
assert.strictEqual(supportTalk.talkAt, 1090, '지원 NPC 재대화 시간이 기록되지 않았다');
assert.strictEqual(supportTalk.gold, 7, '지원 NPC 대화가 돈을 지급했다');
const sageTalk = JSON.parse(JSON.stringify(GiftG.sageTalkProbe()));
assert.strictEqual(sageTalk.opened.length, 2, '도사 첫 대화나 쿨다운 대화창이 열리지 않았다');
assert.strictEqual(sageTalk.opened[0].line, '재건축은 기다리는 자의 것이나 내 수염이 먼저 재건축되겠소.',
  '도사 대화창이 확정 대사표 첫 줄을 쓰지 않는다');
assert.strictEqual(sageTalk.opened[0].art, sageTalkArtPaths[0], '구축도사 그림이 잘못 배선됐다');
assert.strictEqual(sageTalk.opened[0].giftText, `노잣돈 ${sageTalk.firstGold}냥을 받았소.`,
  '도사 노잣돈 안내가 대사 아래에 붙지 않는다');
assert(sageTalk.firstGold > 0 && sageTalk.afterCoolingGold === sageTalk.firstGold && sageTalk.talkAt === 1000,
  '도사 쿨다운 중에 노잣돈을 다시 지급한다');
assert.strictEqual(sageTalk.opened[1].line, '노잣돈은 아까 주지 않았나.',
  '도사 쿨다운 중 안내창 문구가 없다');
assert.strictEqual(sageTalk.opened[1].art, sageTalkArtPaths[0],
  '도사 쿨다운 창에서 인물 그림이 사라진다');

for (const role of G.supportRoles) {
  for (const color of Object.values(colorByKingdom)) {
    assert(fs.existsSync(path.join(ROOT, 'img', 'sheet', 'npc', 'support', `aux_${color}_${role}_walking_sheet_A.png`)));
  }
}
for (const kind of G.townKinds) {
  assert(fs.existsSync(path.join(ROOT, 'img', 'sheet', 'npc', 'town', `npc_${kind}_walking_sheet_A.png`)));
}
for (const rel of sageTalkArtPaths) {
  assert(!/\s/.test(rel), `도사 대화창 그림 파일명에 공백이 있다: ${rel}`);
  assert(fs.existsSync(path.join(ROOT, rel)), `도사 대화창 그림이 없다: ${rel}`);
}
for (const rel of heroTalkArtPaths) {
  assert(!/\s/.test(rel), `장군 대화창 그림 파일명에 공백이 있다: ${rel}`);
  assert(fs.existsSync(path.join(ROOT, rel)), `장군 대화창 그림이 없다: ${rel}`);
}

for (const key of ['aux-canon', 'aux-drum', 'aux-scholar', 'aux-supply',
  'town-farmer', 'town-farmwife', 'town-porter', 'town-maiden',
  'town-merchant', 'town-smith', 'town-fisher', 'town-butcher']) {
  assert(G.NPC_LOOKS[key] && G.NPC_LOOKS[key].charClass === 'npc' && G.NPC_LOOKS[key].sheetVar === 'npc');
}

const css = readSrc(path.join(ROOT, 'style.css'));
const html = readSrc(path.join(ROOT, 'index.html'));
const npcSource = readSrc(path.join(ROOT, 'js/npcs.js'));
const tuneSource = readSrc(path.join(ROOT, 'tune_defaults.js'));
const toheoSource = readSrc(path.join(ROOT, 'js/toheo.js'));
const hudSource = readSrc(path.join(ROOT, 'js/hud.js'));
const loopSource = readSrc(path.join(ROOT, 'js/loop.js'));
const siegeAlertSource = readSrc(path.join(ROOT, 'js/siege_alert.js'));
assert(html.includes('id="npc-talk"') && html.includes('id="npc-talk-portrait"') && html.includes('id="npc-talk-thanks"'));
assert(css.includes('#npc-talk-portrait::before') && css.includes('#npc-talk-actions button'));
/* 2026-08-25 — 주민·지원 NPC 초상화가 걷기 시트 첫 칸과 이모지 폴백을 함께 유지한다. */
assert(/#npc-talk:not\(\.sage-art\) #npc-talk-portrait \{[^}]*background-size: 1141px auto/.test(css)
    && /background-position: -19px -8px/.test(css),
  'NPC 초상화가 걷기 시트 첫 칸을 가리키지 않는다');
assert(/#npc-talk:not\(\.sage-art\) \{ width: min\(430px/.test(css)
    && /#npc-talk:not\(\.sage-art\) #npc-talk-content \{ grid-template-columns: 104px 1fr/.test(css),
  '초상화만 키워 본문 폭이 줄었거나 글자가 오른쪽으로 이동하지 않았다');
assert(/portraitSheet/.test(npcSource) && /has-sheet/.test(npcSource)
    && npcSource.includes("style.setProperty('--npc-portrait-sheet', portraitSheet || 'none')"),
  'openNpcTalk가 초상화 시트를 받거나 이전 시트를 지우지 못한다');
assert(/portraitSheet:\s*\(townNpcArtOf\(npc\.kind\) \|\| \{\}\)\.walk \|\| ''/.test(npcSource)
    && /portraitSheet:\s*\(supportNpcArtOf\(npc\.kingdom, npc\.kind\) \|\| \{\}\)\.walk \|\| ''/.test(npcSource),
  '마을·지원 NPC 중 한쪽의 초상화 시트 배선이 빠졌다');
assert(/#npc-talk:not\(\.sage-art\) #npc-talk-portrait\.has-sheet::before \{ content: none/.test(css)
    && /#npc-talk-portrait::before \{ content: var\(--npc-talk-icon/.test(css),
  '시트가 있을 때 이모지를 숨기거나 시트가 없을 때 폴백하는 규칙이 없다');
assert(/#npc-talk\.game-ui-frame\.sage-art \{[^}]*width:\s*min\(1030px, calc\(100vw - 24px\)\)[^}]*aspect-ratio:\s*1681 \/ 936/.test(css),
  '도사·장군 대화창이 16:9 원본 비율과 1030px 화면 안전 폭을 유지하지 않는다');
assert(/#npc-talk\.game-ui-frame\.sage-art #npc-talk-head \{[^}]*inset:\s*30% 8% auto 57%[^}]*font-size:\s*clamp\(19px, 2\.1vw, 24px\)[^}]*line-height:\s*1\.25/.test(css)
    && /#npc-talk\.game-ui-frame\.sage-art #npc-talk-content \{[^}]*inset:\s*37% 8% 35% 57%/.test(css)
    && /#npc-talk\.game-ui-frame\.sage-art #npc-talk-actions \{[^}]*inset:\s*auto 8% 25% 57%/.test(css),
  '도사·장군 그림 12종의 확대 글자 안전 구역이 바뀌었다');
assert(/#npc-talk\.game-ui-frame\.sage-art #npc-talk-portrait \{ display:\s*none; \}/.test(css),
  '도사 그림 모드에서 이모지 초상화 칸이 그림 위에 남는다');
assert(/#npc-talk\.game-ui-frame\.sage-art \{[^}]*background:[^;}]*var\(--sage-art\)[^;}]*!important/.test(css)
    && /#npc-talk\.game-ui-frame\.sage-art::before \{ display:\s*none; \}/.test(css),
  '범용 액자 테마가 도사 원화 배경이나 가장자리 액자를 다시 덮는다');
assert(G.openNpcTalkSource.includes("art = ''")
    && G.openNpcTalkSource.includes("classList.toggle('sage-art', !!art)")
    && G.openNpcTalkSource.includes("style.setProperty('--sage-art'"),
  '도사 그림 인자가 대화창 배경과 전용 클래스에 연결되지 않았다');
assert(G.closeNpcTalkSource.includes("classList.remove('sage-art')"),
  '도사 창을 닫은 뒤 그림 모드 클래스가 남는다');
assert(/function sageArtOf\(k, i\)/.test(npcSource) && /function sageTalkArtOf\(sage\)/.test(npcSource),
  '지도 도사 시트와 대화창 그림 선택기가 이름 충돌로 합쳐졌다');
assert(/function heroTalkArtOf\(h\)/.test(npcSource) && /function heroSlotOf\(h\)/.test(npcSource)
    && /function heroTalk\(h\)/.test(npcSource),
  '장군 그림 선택·대사 자리·근접 대화 배선 중 빠진 것이 있다');
assert(/d\.speaker\.role !== 'hero'/.test(npcSource)
    && /\[heroes\[k\], capitalHeroes\[k\]\]/.test(npcSource)
    && /for \(const k of Object\.keys\(heroes\)\) consider\(heroes\[k\]\)/.test(npcSource)
    && /for \(const k of Object\.keys\(capitalHeroes\)\) consider\(capitalHeroes\[k\]\)/.test(npcSource),
  '본성 장군 클릭 대사나 아군 장군 두 종류의 근접 후보 배선이 빠졌다');
assert(css.includes('.unit .char-wrap, .sage-marker .char-wrap, .ambient-npc-marker .char-wrap'));
assert(css.includes('.unit.walking .char-png.c-npc'));
assert(css.includes('.ambient-npc-marker.walking .char-png.c-npc'));
assert(css.includes('.ambient-npc-marker.flip.walking .char-png.c-npc'));
assert(css.includes('to   { background-position-x: calc(var(--sheet-frame) * -8); }'));
assert(/--merch-k:\s*1\.6/.test(css), '국제상인이 아직 1.6배로 커지지 않았다');
assert(/internationalMerchantWalk[\s\S]{0,180}var\(--merch-k\)/.test(css),
  '국제상인 걷기 키프레임이 크기 배수를 따라가지 않는다');
assert(/--cav-idle-frame:\s*2/.test(css), '기병 대기 자세가 걷기 시트 2번 칸이 아니다');
assert(npcSource.includes('const SAGE_LINES') && npcSource.includes("d.speaker.role !== 'sage'")
    && npcSource.includes('s.slot = i'),
  '도사 대사표·공급자·슬롯 배선 중 빠진 것이 있다');
assert(!npcSource.includes('ITEM_BY_ID.raw_meat') && npcSource.includes('BUTCHER_GIFT_ID'),
  '푸주한이 아직 생고기 재료를 주거나 선물 ID가 한 곳으로 모이지 않았다');
/* 2026-08-25 — 근접 대화 단추·거리·지원 NPC의 계약을 함께 고정한다. */
assert(/function nearestTalkableNpc\(/.test(npcSource) && /function npcTalkTo\(/.test(npcSource)
    && /function tickNpcCue\(/.test(npcSource),
  '근접 말 걸기 배선이 없어 마커를 정확히 겨냥해야만 대화가 된다');
assert(/ev\.code !== 'KeyF'/.test(npcSource), '말 걸기 단축키 F가 없다');
assert(html.includes('id="npc-cue"'), '근접 말 걸기 단추가 index.html에 없다');
assert(/#npc-cue \{[^}]*z-index:\s*505/.test(css),
  '말 걸기 단추가 매 프레임 깊이가 바뀌는 지도 마커 아래로 내려간다');
assert(/TOWN_NPC_TALK_R:\s*90\b/.test(tuneSource),
  '주민 말 걸기 거리가 시작 줌에서 그림보다 좁다');
assert(/SUPPORT_NPC_TALK_R:\s*90\b/.test(tuneSource) && /SUPPORT_NPC_TALK_CD:/.test(tuneSource),
  '지원 NPC 말 걸기 값이 TUNE에 없다');
assert(/HERO_TALK_R:\s*130\b/.test(tuneSource) && /HERO_TALK_CD:\s*90\b/.test(tuneSource)
    && /\['HERO_TALK_R',/.test(tuneSource) && /\['HERO_TALK_CD',/.test(tuneSource),
  '장군 말 걸기 거리·재대화 값이 TUNE과 관리자 표에 함께 없다');
assert(/\['SUPPORT_NPC_TALK_R',/.test(tuneSource) && /\['SUPPORT_NPC_TALK_CD',/.test(tuneSource),
  '지원 NPC 말 걸기 값이 관리자 조절 항목에 없다');
assert(/function supportNpcTalk\(/.test(npcSource), '지원 NPC 말 걸기가 없다');
assert(/npc\.scope === 'support'\) supportNpcTalk\(npc\)/.test(npcSource),
  '지원 NPC 클릭이 대화로 이어지지 않는다');
/* 2026-08-25 — 대사 없는 지원 NPC의 눌리지 않는 근접 단추를 막는다. */
assert(/function npcHasLine\(/.test(npcSource) && /if \(!npcHasLine\(actor\)\) return;/.test(npcSource),
  '대사 없는 상대에게도 근접 단추가 뜬다 — 눌러도 아무 일이 없어 고장으로 보인다');
assert(/canon: Object\.freeze\(\[\s*'/.test(npcSource)
    && /drum: Object\.freeze\(\[\s*'/.test(npcSource)
    && /scholar: Object\.freeze\(\[\s*'/.test(npcSource)
    && /supply: Object\.freeze\(\[\s*'/.test(npcSource),
  '지원 NPC 4종 대사표가 비어 있다');
assert(/const SUPPORT_NPC_FOREIGN_LINES = Object\.freeze\(\[\s*'/.test(npcSource),
  '적국 지원 NPC가 할 말이 없다');
assert(/\.ambient-npc-marker \{[^}]*cursor:\s*pointer/.test(css),
  '주민·지원 NPC가 눌러도 되는 커서를 쓰지 않는다');
assert(/function resetNpcCue\(/.test(npcSource)
    && /document\.removeEventListener\('keydown', npcCueKeydown\)/.test(npcSource)
    && /function clearAmbientNpcs\(\) \{\s*resetNpcCue\(\)/.test(npcSource),
  'NPC 재배치 뒤 근접 대화의 전역 키 리스너나 강조 상태가 남는다');
assert(html.includes('style.css?v=20260826-goldbox3x')
    && html.includes('tune_defaults.js?v=20260826-siege1')
    && html.includes('js/npcs.js?v=20260826-sfx1'),
  'NPC·상인 스타일 캐시 표식이 함께 갱신되지 않았다');
assert(html.includes('id="siege-alert" class="siege-alert hidden"'),
  '성 공격 상단 알림 자리가 있어야 한다');
assert(/if \(cls !== 't-siege'\) return;\s*if \(typeof siegeAlertPush === 'function'\) siegeAlertPush\(msg\);\s*const t/.test(hudSource),
  '알림 띠 판단부가 기존 요소 유무와 관계없이 상단 배너를 함께 불러야 한다');
assert(siegeAlertSource.includes('el.textContent =') && !siegeAlertSource.includes('innerHTML'),
  '성 공격 상단 배너는 textContent 로만 써야 한다');
assert(/\.siege-alert \{[^}]*pointer-events:\s*none/.test(css)
    && !/\.siege-alert\b[^\{]*\{[^}]*white-space:\s*nowrap/.test(css)
    && /@keyframes siegeAlertIn \{[\s\S]*from \{[^}]*translateX\(-50%\)[^}]*\}[\s\S]*to\s+\{[^}]*translateX\(-50%\)/.test(css),
  '상단 배너는 문장을 자르거나 지도 클릭을 막지 않고 애니메이션 중에도 중앙을 지켜야 한다');
assert(loopSource.includes("if (typeof resetSiegeAlert === 'function') resetSiegeAlert();")
    && tuneSource.includes('SIEGE_ALERT_SEC: 6')
    && tuneSource.includes("['SIEGE_ALERT_SEC', '알림 표시 시간'"),
  '새 판 알림 초기화 또는 실시간 표시 시간 TUNE 배선이 빠졌다');

/* 2026-08-26 — 토허족은 전투 대상이 아닌 순차 병력 재난이다. */
const toheoStrike = ToheoG.strikeProbe();
assert.deepStrictEqual(JSON.parse(JSON.stringify(toheoStrike)), {
  playerLost: 15, playerTroops: 85, injured: 17, playerGauge: 1,
  lastLost: 1, lastTroops: 1, lastGauge: 1,
}, '토허족 피해가 현재 병력 비율·전량 부상·최소 1명 규칙을 지키지 않는다');
const toheoRoute = ToheoG.routeProbe();
assert(Math.abs(toheoRoute.smallPassM - 150) < 1
    && Math.abs(toheoRoute.smallSpanM - 2600) < 1
    && toheoRoute.bigCenterM < 0.01
    && Math.abs(toheoRoute.bigSpanM - 2600) < 1,
  '소규모 150m 통과 또는 대규모 수도 관통 직선이 깨졌다');
const toheoSequence = JSON.parse(JSON.stringify(ToheoG.sequenceProbe()));
assert.deepStrictEqual(toheoSequence.quarter, [85, 100, 100, 100],
  '행진 1/4 지점에서 여러 부대 피해가 한꺼번에 적용된다');
assert.deepStrictEqual(toheoSequence.half, [85, 85, 100, 100],
  '행진 진행률에 맞춰 피해가 한 부대씩 순차 적용되지 않는다');
assert.strictEqual(toheoSequence.struck, 2);
assert.strictEqual(toheoSequence.lost, 30);
assert.deepStrictEqual(JSON.parse(JSON.stringify(ToheoG.resetProbe())), {
  removed: 1, elapsed: 0, smallAt: 150, bigAt: 900, camHoldUntil: 0, raid: null,
}, '새 게임 초기화가 행렬 마커·게임초 타이머·카메라 보류를 남긴다');
assert.deepStrictEqual(Array.from(ToheoG.riderKinds), ['saber', 'spear', 'mace', 'bow']);
assert.deepStrictEqual(JSON.parse(JSON.stringify(ToheoG.formationTune)), {
  cols: 4, colGap: 150, rowGap: 170,
}, '토허족 횡대 TUNE 값이 바뀌었다');
const toheoFormation = JSON.parse(JSON.stringify(ToheoG.formationProbe(12)));
assert.deepStrictEqual(toheoFormation.map(r => r.lat),
  [0, -225, -75, 75, 225, -225, -75, 75, 225, -225, -75, 75],
  '토허족 4열 횡대가 좌우 대칭으로 펼쳐지지 않는다');
assert.deepStrictEqual(toheoFormation.map(r => r.back),
  [0, 170, 170, 170, 170, 340, 340, 340, 340, 510, 510, 510],
  '토허족 12기가 족장+4+4+3의 넓고 얕은 줄로 배치되지 않는다');
for (const kind of ['bow', 'chief', 'mace', 'saber', 'spear']) {
  assert(fs.existsSync(path.join(ROOT, 'img', 'sheet', 'npc', 'toheo', `toheo_big_${kind}_walking_sheet_A.png`)),
    `토허족 ${kind} 배포 시트가 없다`);
}
const advisorScriptAt = html.indexOf('<script src="js/advisor.js?v=20260826-siege1"></script>');
const toheoScriptAt = html.indexOf('<script src="js/toheo.js?v=20260826-fast1"></script>');
const siegeScriptAt = html.indexOf('<script src="js/siege_alert.js?v=20260826-siege1"></script>');
const vodScriptAt = html.indexOf('<script src="js/vodcheat.js?v=20260826-siege1"></script>');
assert(advisorScriptAt >= 0 && toheoScriptAt > advisorScriptAt
    && siegeScriptAt > toheoScriptAt && vodScriptAt > siegeScriptAt,
  '토허족·성 공격 알림·촬영 치트 스크립트 순서가 깨졌다');
assert(/\.toheo-marker \{[^}]*pointer-events:\s*none/.test(css)
    && /--sheet-frame:\s*117\.13px/.test(css)
    && /--sheet-h:\s*93\.02px/.test(css),
  '토허족 시트 칸 규격 또는 지도 클릭 통과가 빠졌다');
assert(!/\n\s*loseTroop\(/.test(toheoSource)
    && !/mobs\.push\(/.test(toheoSource)
    && !/floatText\(/.test(toheoSource)
    && !/MOB_TYPES\s*[.[]/.test(toheoSource),
  '토허족이 전투·몹·피해 숫자 계통에 들어갔다');

console.log('✓ NPC 배치: 병사 16 · 마을사람 37 · 수상 0 · TOWN_PER_DONG=0 차단');
