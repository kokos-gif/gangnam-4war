'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { loadGameJoined, ITEM_FILES } = require('./_load');

const tutorialSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'tutorial.js'), 'utf8');
assert(tutorialSource.includes("const TUTORIAL_DONE_KEY = 'tutorialDone_v2'"));
assert(!tutorialSource.includes("tutorialSafeGet('gangnamSave_v1')"));

const g = loadGameJoined(ITEM_FILES.concat(['js/tutorial.js']), `({
  configs: Object.fromEntries(['wei','wu','shu','jin'].map(k => [k, tutorialBattleConfig(k)])),
  quick: tutorialQuickKeys(),
  weapons: Object.fromEntries(['inf','arc','spear'].map(t => [t, tutorialWeaponIds(t)])),
  shouldRetreat: tutorialShouldRetreat,
  potions: Object.fromEntries(POTION_DEFS.map(p => [p.id, p])),
  constants: { hero: TUTORIAL_HERO_TROOPS, force: TUTORIAL_FORCE_RETREAT_SEC, max: TUTORIAL_MAX_SEC }
})`);

assert.deepStrictEqual(JSON.parse(JSON.stringify(g.configs)), {
  wei: { target: '논현동', enemy: 'wu' },
  wu: { target: '잠원동', enemy: 'wei' },
  shu: { target: '대치동', enemy: 'jin' },
  jin: { target: '삼성동', enemy: 'wu' },
});
assert.deepStrictEqual(Array.from(g.quick), [
  'ginseng', 'jerky', 'herbal_medicine', 'herbal_decoction', 'premium_herbal_pill',
]);
assert.deepStrictEqual(Array.from(g.weapons.inf), ['worn_dagger', 'dagger', 'silver_dagger']);
assert.deepStrictEqual(Array.from(g.weapons.arc), ['bamboo_bow', 'oak_bow', 'bone_bow']);
assert.deepStrictEqual(Array.from(g.weapons.spear), ['wooden_spear', 'iron_spear', 'sharp_spear']);
assert.strictEqual(g.constants.hero, 200);
assert.strictEqual(g.constants.force, 190);
assert.strictEqual(g.constants.max, 210);
assert.strictEqual(g.shouldRetreat(189, 201, 1000), false);
assert.strictEqual(g.shouldRetreat(189, 200, 1000), true);
assert.strictEqual(g.shouldRetreat(190, 900, 1000), true);
assert.strictEqual(g.potions.herbal_medicine.healInj, 15);
assert.strictEqual(g.potions.herbal_decoction.healRate, 3);
assert.strictEqual(g.potions.herbal_decoction.dur, 10);
assert.strictEqual(g.potions.premium_herbal_pill.revive, 10);

console.log('tutorial_flow: 24 assertions passed');
