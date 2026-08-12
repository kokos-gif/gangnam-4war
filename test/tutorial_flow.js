'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { loadGameJoined, ITEM_FILES } = require('./_load');

const tutorialSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'tutorial.js'), 'utf8');
const indexSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const squadSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'squad.js'), 'utf8');
const styleSource = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');
const combatSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'combat.js'), 'utf8');
assert(tutorialSource.includes("const TUTORIAL_DONE_KEY = 'tutorialDone_v3'"));
assert(!tutorialSource.includes("tutorialSafeGet('gangnamSave_v1')"));
assert(tutorialSource.includes('sessionStorage.setItem(key, value)'));
assert(tutorialSource.includes("tutorialSessionGet(TUTORIAL_DONE_KEY) === '1'"));
assert(!tutorialSource.includes('tutorialSafeSet(TUTORIAL_DONE_KEY'));
assert(!indexSource.includes('id="tutorial-nation-step"'));
assert(indexSource.includes('실제 소속은 훈련 뒤 고를 국가로 결정됩니다.'));
assert(!indexSource.includes('id="addr-input"'));
assert.strictEqual((indexSource.match(/class="main-kingdom-btn"/g) || []).length, 4);

const g = loadGameJoined(ITEM_FILES.concat(['js/tutorial.js']), `({
  config: tutorialBattleConfig(TUTORIAL_KINGDOM),
  attackArc: TUTORIAL_ATTACK_ARC,
  defendArc: TUTORIAL_DEFEND_ARC,
  quick: tutorialQuickKeys(),
  weapons: Object.fromEntries(['inf','arc','spear'].map(t => [t, tutorialWeaponIds(t)])),
  shouldRetreat: tutorialShouldRetreat,
  potions: Object.fromEntries(POTION_DEFS.map(p => [p.id, p])),
  constants: { hero: TUTORIAL_HERO_TROOPS, force: TUTORIAL_FORCE_RETREAT_SEC, max: TUTORIAL_MAX_SEC },
  balance: { melee: TUNE.ENGAGE_RANGE, archer: TUNE.ARCHER_RANGE, critChance: TUNE.CRIT_CHANCE, critMul: TUNE.CRIT_MUL }
})`);

assert.deepStrictEqual(JSON.parse(JSON.stringify(g.config)), { target: '잠실동', enemy: 'shu' });
assert.strictEqual(g.attackArc.length, 13);
assert.strictEqual(g.defendArc.length, 14);
assert(Math.max(...g.attackArc) - Math.min(...g.attackArc) >= 200);
assert.deepStrictEqual(Array.from(g.quick), [
  'ginseng', 'jerky', 'herbal_medicine', 'herbal_decoction', 'premium_herbal_pill',
]);
assert.deepStrictEqual(Array.from(g.weapons.inf), ['worn_dagger', 'dagger', 'silver_dagger']);
assert.deepStrictEqual(Array.from(g.weapons.arc), ['bamboo_bow', 'oak_bow', 'bone_bow']);
assert.deepStrictEqual(Array.from(g.weapons.spear), ['wooden_spear', 'iron_spear', 'sharp_spear']);
assert.strictEqual(g.constants.hero, 200);
assert.strictEqual(g.constants.force, 180);
assert.strictEqual(g.constants.max, 180);
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.balance)), { melee: 30, archer: 90, critChance: 0.2, critMul: 2 });
assert.strictEqual(g.shouldRetreat(179, 1), false);
assert.strictEqual(g.shouldRetreat(179, 0), true);
assert.strictEqual(g.shouldRetreat(180, 15), true);
assert(tutorialSource.includes("'tutorial-final-retreat'"));
assert(tutorialSource.includes('s.startRetreat = function () { tutorialStartUnitRetreat(this); }'));
assert(!tutorialSource.includes('tutorialOpponent'));
assert(tutorialSource.includes('tutorialSiegeSector'));
assert(tutorialSource.includes('startBattle(allyHero, enemyHero);'));
assert(tutorialSource.includes('guOwner[tutorialState.targetName] = tutorialState.kingdom;'));
assert(squadSource.includes('Math.floor(Math.random() * 3) * 5'));
assert(styleSource.includes('brightness(var(--unit-tone, 1))'));
assert(styleSource.includes('--char-scale: 1.45;'));
assert(styleSource.includes('--mob-h: 72px;'));
assert(styleSource.includes('scaleX(-1) scale(1.09)'));
assert(styleSource.includes('--arc-atk-h: 52px; --arc-atk-frame: 67.6px;'));
assert(styleSource.includes('--spr-atk-h: 52px; --spr-atk-frame: 67.6px;'));
assert(styleSource.includes('background-position: 0 bottom;'));
assert(styleSource.includes('var(--arc-atk-frame, var(--sheet-frame)) * -4'));
assert(styleSource.includes('var(--spr-atk-frame, var(--sheet-frame)) * -4'));
assert(indexSource.includes('data-tab="unit">인벤토리</button>'));
assert(indexSource.includes('js/combat.js?v=20260812-frontline1'));
assert(styleSource.includes('max-height: min(620px, calc(100vh - 390px))'));
assert(!styleSource.includes('.frontline-ring'));
assert(!combatSource.includes("el.className = 'frontline-ring'"));
assert(combatSource.includes('frontlines.push({ pos: pos.slice(), expire: gameTime + FRONTLINE_LINGER })'));
assert(combatSource.includes('if (frontlines.length > 64)'));
assert(!tutorialSource.includes("querySelectorAll('.start-type-btn')"));
assert(styleSource.includes('.float-text.combat'));
assert(styleSource.includes('font-size: 48px;'));
assert.strictEqual(g.potions.herbal_medicine.healInj, 15);
assert.strictEqual(g.potions.herbal_decoction.healRate, 3);
assert.strictEqual(g.potions.herbal_decoction.dur, 10);
assert.strictEqual(g.potions.premium_herbal_pill.revive, 10);

console.log('tutorial_flow: 54 assertions passed');
