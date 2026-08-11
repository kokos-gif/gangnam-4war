/* ===================================================================
 * 첫 출정 튜토리얼 — 첫 실행 국가/병종 선택, 15 대 15 전투, 조작 유도, 본게임 승계.
 * 실제 캠페인 영토·저장 데이터와 섞지 않고 loop.js 의 튜토리얼 갈래에서만 돈다.
 * =================================================================== */
'use strict';

// 기존 저장 유무와 관계없이 이번 튜토리얼을 한 번 보여준다.
// 개발 실측 때 기록된 v1 완료값도 새 사용자 흐름을 가리지 않도록 버전을 분리한다.
const TUTORIAL_DONE_KEY = 'tutorialDone_v2';
const TUTORIAL_FORCE_KEY = 'tutorialForce_v2';
const TUTORIAL_TYPE_KEY = 'startType_v1';
const TUTORIAL_CARRY_KEY = 'tutorialCarry_v1';
const TUTORIAL_REWARD_KEY = 'tutorialReward_v1';
const TUTORIAL_MAX_SEC = 210;
const TUTORIAL_FORCE_RETREAT_SEC = 190;
const TUTORIAL_EARLY_RATIO = 0.2;
const TUTORIAL_HERO_TROOPS = 200;
const TUTORIAL_GUIDE_SEC = 15;
const TUTORIAL_QUICK_KEYS = ['ginseng', 'jerky', 'herbal_medicine', 'herbal_decoction', 'premium_herbal_pill'];
const TUTORIAL_TYPE_CAT = { inf: 'sword', arc: 'bow', spear: 'spear' };
const TUTORIAL_BATTLES = {
  wei: { target: '논현동', enemy: 'wu' },
  wu:  { target: '잠원동', enemy: 'wei' },
  shu: { target: '대치동', enemy: 'jin' },
  jin: { target: '삼성동', enemy: 'wu' },
};

let tutorialState = null;
let tutorialPickKingdom = null;
let tutorialPickType = null;
let tutorialSelectedStartType = 'inf';

function tutorialSafeGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function tutorialSafeSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) {}
}
function tutorialSafeRemove(key) {
  try { localStorage.removeItem(key); } catch (e) {}
}
function tutorialBattleConfig(k) { return TUTORIAL_BATTLES[k] || null; }
function tutorialQuickKeys() { return TUTORIAL_QUICK_KEYS.slice(); }
function tutorialWeaponIds(type) {
  const cat = TUTORIAL_TYPE_CAT[type];
  if (!cat || typeof UNIQUE_ITEMS === 'undefined') return [];
  return [1, 2, 3].map(tier => {
    const d = UNIQUE_ITEMS.find(x => itemCat(x) === cat && itemTier(x) === tier);
    return d ? d.id : null;
  }).filter(Boolean);
}
function tutorialShouldRetreat(elapsed, aliveTroops, initialTroops) {
  if (elapsed >= TUTORIAL_FORCE_RETREAT_SEC) return true;
  return initialTroops > 0 && aliveTroops / initialTroops <= TUTORIAL_EARLY_RATIO;
}
function tutorialModeActive() { return !!(tutorialState && tutorialState.active); }
function tutorialPulseQuickIndex() {
  return tutorialModeActive() && tutorialState.guide ? tutorialState.guide.quick : -1;
}
function tutorialPulseItem(id) {
  return !!(tutorialModeActive() && tutorialState.guide && tutorialState.guide.item === id);
}
function tutorialNewGameType(options) {
  if (options && options.type && TYPES[options.type] && !TYPES[options.type].npc) return options.type;
  const carry = tutorialReadCarry();
  const type = carry && carry.type ? carry.type : tutorialSelectedStartType;
  return TYPES[type] && !TYPES[type].npc ? type : 'inf';
}
function tutorialReadCarry() {
  const raw = tutorialSafeGet(TUTORIAL_CARRY_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { tutorialSafeRemove(TUTORIAL_CARRY_KEY); return null; }
}
function tutorialApplyMainCarry() {
  const carry = tutorialReadCarry();
  if (!carry || !player) return null;
  const type = carry.type || player.type;
  const id = tutorialWeaponIds(type)[1];
  if (id && typeof bagAdd === 'function') bagAdd(id, 1);
  tutorialSafeRemove(TUTORIAL_CARRY_KEY);
  if (id) tutorialSafeSet(TUTORIAL_REWARD_KEY, '1');
  if (id && ITEM_BY_ID[id]) log(`🎁 첫 출정 보상 — 2티어 무기 [${ITEM_BY_ID[id].name}]을 가방에 넣었습니다`, 't-win');
  return id || null;
}

function tutorialSetStartType(type) {
  if (!TYPES[type] || TYPES[type].npc) return;
  tutorialSelectedStartType = type;
  tutorialSafeSet(TUTORIAL_TYPE_KEY, type);
  document.querySelectorAll('.start-type-btn').forEach(b => b.classList.toggle('selected', b.dataset.type === type));
}
function tutorialShowAddress() {
  document.getElementById('tutorial-overlay').classList.add('hidden');
  document.getElementById('tutorial-summary').classList.add('hidden');
  document.getElementById('start-overlay').classList.remove('hidden');
  tutorialSetStartType(tutorialSelectedStartType);
}
function tutorialMarkDone(type) {
  tutorialSafeSet(TUTORIAL_DONE_KEY, '1');
  // 설정의 '다시 보기'는 연습만 반복한다. 첫 보상은 아직 받지 않았고 대기 보상도 없을 때 한 번만 만든다.
  if (tutorialSafeGet(TUTORIAL_REWARD_KEY) !== '1' && !tutorialSafeGet(TUTORIAL_CARRY_KEY)) {
    tutorialSafeSet(TUTORIAL_CARRY_KEY, JSON.stringify({ type: type || null, rewardTier: 2 }));
  }
  if (type) tutorialSetStartType(type);
}

function initTutorialUI() {
  const savedType = tutorialSafeGet(TUTORIAL_TYPE_KEY);
  tutorialSelectedStartType = TYPES[savedType] && !TYPES[savedType].npc ? savedType : 'inf';
  tutorialSetStartType(tutorialSelectedStartType);

  document.querySelectorAll('.start-type-btn').forEach(b => b.addEventListener('click', () => tutorialSetStartType(b.dataset.type)));
  document.querySelectorAll('.kingdom-choice').forEach(b => b.addEventListener('click', () => {
    tutorialPickKingdom = b.dataset.k;
    document.querySelectorAll('.kingdom-choice').forEach(x => x.classList.toggle('selected', x === b));
    const c = tutorialBattleConfig(tutorialPickKingdom);
    document.getElementById('tutorial-nation-step').classList.add('hidden');
    document.getElementById('tutorial-type-step').classList.remove('hidden');
    document.getElementById('tutorial-battle-desc').textContent =
      `${KINGDOMS[tutorialPickKingdom].label}군으로 ${c.target.replace(/동$/, '')}성 앞 전투에 참가합니다.`;
  }));
  document.querySelectorAll('.type-choice').forEach(b => b.addEventListener('click', () => {
    tutorialPickType = b.dataset.type;
    document.querySelectorAll('.type-choice').forEach(x => x.classList.toggle('selected', x === b));
    document.getElementById('tutorial-begin-btn').disabled = false;
  }));
  document.getElementById('tutorial-back-btn').addEventListener('click', () => {
    document.getElementById('tutorial-type-step').classList.add('hidden');
    document.getElementById('tutorial-nation-step').classList.remove('hidden');
  });
  document.getElementById('tutorial-begin-btn').addEventListener('click', tutorialBeginPicked);
  document.getElementById('tutorial-skip-btn').addEventListener('click', () => {
    tutorialMarkDone(null);
    tutorialShowAddress();
  });
  document.getElementById('tutorial-battle-skip').addEventListener('click', () => tutorialSkipBattle());
  document.getElementById('tutorial-summary-skip').addEventListener('click', tutorialLeaveForMain);
  document.getElementById('tutorial-summary-next').addEventListener('click', tutorialNextSummary);
  document.getElementById('tutorial-replay-btn').addEventListener('click', () => {
    if (player && !confirm('현재 게임을 벗어나 튜토리얼을 다시 시작할까요? 저장하지 않은 진행은 사라집니다.')) return;
    tutorialSafeSet(TUTORIAL_FORCE_KEY, '1');
    location.reload();
  });
  document.addEventListener('keydown', tutorialHotkey);

  // 자동 재출정·저장 불러오기가 이미 게임을 시작했다면 시작 화면을 덮지 않는다.
  if (typeof running !== 'undefined' && (running || player)) return;
  const forced = tutorialSafeGet(TUTORIAL_FORCE_KEY) === '1';
  if (forced) tutorialSafeRemove(TUTORIAL_FORCE_KEY);
  if (!forced && tutorialSafeGet(TUTORIAL_DONE_KEY) === '1') tutorialShowAddress();
  else document.getElementById('tutorial-overlay').classList.remove('hidden');
}

function tutorialBeginPicked() {
  if (!tutorialPickKingdom || !tutorialPickType) return;
  tutorialSetStartType(tutorialPickType);
  const start = () => {
    document.getElementById('tutorial-overlay').classList.add('hidden');
    const cfg = tutorialBattleConfig(tutorialPickKingdom);
    const target = DONG_CENTER[cfg.target].slice();
    const towardHome = bearingBetween(target, CAPITAL_POS[KINGDOMS[tutorialPickKingdom].capital]);
    const pos = offsetPoint(target, 420, towardHome);
    startGame(`${cfg.target.replace(/동$/, '')}성 전장`, pos, false, null,
      { tutorial: true, kingdom: tutorialPickKingdom, type: tutorialPickType });
  };
  if (map && typeof map.loaded === 'function' && !map.loaded() && typeof map.once === 'function') map.once('load', start);
  else start();
}

function tutorialClearWorld() {
  if (player) { endBattlesOf(player); player.marker.remove(); player.shadowMarker.remove(); }
  for (const e of enemies) { endBattlesOf(e); e.marker.remove(); e.shadowMarker.remove(); }
  enemies = [];
  battles.forEach(b => b.marker.remove()); battles = [];
  frontlines.forEach(f => f.marker.remove()); frontlines = [];
  clearTargetRing();
  if (destMarker) { destMarker.remove(); destMarker = null; }
  if (tutorialState) {
    for (const s of tutorialState.sages || []) s.marker.remove();
    if (tutorialState.captureMarker) tutorialState.captureMarker.remove();
  }
}

function tutorialLinePos(center, homeBearing, depth, lateral) {
  return offsetPoint(offsetPoint(center, depth, homeBearing), lateral, homeBearing + 90);
}
function tutorialCreateUnit(kingdom, type, pos, name, troops, hero) {
  const s = new Squad('enemy', type, pos, name, troops, kingdom);
  s.tutorialUnit = true;
  s.tutorialNoAutoRetreat = true;
  s.tutorialFloor = 1;
  if (hero) {
    s.hero = true; s.heroAtk = TUNE.HERO_ATK_MUL; s.heroDef = TUNE.HERO_DEF_MUL;
    s.el.classList.add('hero-unit');
  }
  if (kingdom === playerKingdom) s.el.classList.add('ally-unit');
  enemies.push(s);
  return s;
}
function tutorialCreateSage(kingdom, index, pos, name) {
  const art = typeof sageArtOf === 'function' ? sageArtOf(kingdom, index) : null;
  const el = document.createElement('div');
  el.className = 'sage-marker sage-ally' + (art ? ' sage-art' : '');
  el.innerHTML = `<div class="unit-inner"><div class="name-tag"></div><div class="char-wrap">`
    + (art ? '<div class="char-png c-sage"></div>' : '<div class="sage-emoji">🧙</div>') + '</div></div>';
  el.querySelector('.name-tag').textContent = name;
  el.style.setProperty('--sage-color', KINGDOMS[kingdom].color);
  if (art) { el.style.setProperty('--sage-sheet', art.walk); el.style.setProperty('--sage-heal-sheet', art.heal); }
  const s = { kingdom, pos: pos.slice(), name, el, healCd: 2 + index * 4, index };
  s.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(s.pos).addTo(map);
  return s;
}

function tutorialPopulateBattle(options) {
  const cfg = tutorialBattleConfig(options.kingdom);
  const target = DONG_CENTER[cfg.target].slice();
  const homeBearing = bearingBetween(target, CAPITAL_POS[KINGDOMS[options.kingdom].capital]);
  const enemyBearing = (homeBearing + 180) % 360;
  tutorialState = {
    active: true, phase: 'battle', elapsed: 0, phaseElapsed: 0, kingdom: options.kingdom,
    enemyKingdom: cfg.enemy, type: options.type, targetName: cfg.target, target, homeBearing,
    enemyBearing, enemyInitial: 0, sages: [], guide: null, guideIndex: 0, guideElapsed: 0,
    captureMarker: null, summaryIndex: 0,
  };
  document.body.classList.add('tutorial-mode');

  player.tutorialUnit = true;
  player.tutorialNoAutoRetreat = true;
  player.tutorialFloor = 10;
  player.tutorialEnemyCap = 3;
  player.sageAtk = 1.3;
  player.sageDef = 1.3;
  player.ginseng = 5;
  player.jerky = 5;
  potionBag = { herbal_medicine: 3, herbal_decoction: 2, premium_herbal_pill: 1 };
  quickBar = new Array(QUICK_SLOTS).fill(null);
  TUTORIAL_QUICK_KEYS.forEach((key, i) => { if (TIMED_ITEMS[key]) quickBar[i] = key; });
  const weapons = tutorialWeaponIds(options.type);
  bag = {};
  if (weapons[0] && ITEM_BY_ID[weapons[0]]) player.equipItem(ITEM_BY_ID[weapons[0]]);
  for (const id of weapons.slice(1)) bag[id] = 1;

  const allyTypes = [], enemyTypes = [];
  for (let i = 0; i < 13; i++) allyTypes.push(rand(['inf', 'arc', 'spear']));
  for (let i = 0; i < 14; i++) enemyTypes.push(rand(['inf', 'arc', 'spear']));
  const allied = [], foes = [];
  // 첫 다섯 교전은 200m 간격, 후속 부대도 빈 슬롯에 세운다. 90m 궁병 사거리보다 넓어
  // 옆 줄 상대를 잘못 물고 중앙 한 점으로 몰리지 않는다.
  const engagedLateral = [-400, -200, 0, 200, 400];
  const reserveLateral = [-600, -500, -300, -100, 100, 300, 500, 600, 700];
  for (let i = 0; i < 13; i++) {
    const front = i < 5;
    const lateral = front ? engagedLateral[i] : reserveLateral[i - 5];
    const depth = front ? 255 : 340 + ((i - 5) % 2) * 75;
    allied.push(tutorialCreateUnit(options.kingdom, allyTypes[i], tutorialLinePos(target, homeBearing, depth, lateral),
      `아${i + 1}`, RANKS[0].troops, false));
  }
  const allyHero = tutorialCreateUnit(options.kingdom, 'hero', tutorialLinePos(target, homeBearing, 305, -245),
    HERO_NAME[options.kingdom], TUTORIAL_HERO_TROOPS, true);
  allied.push(allyHero);
  for (let i = 0; i < 14; i++) {
    const front = i < 5;
    const lateral = front ? engagedLateral[i] : reserveLateral[i - 5];
    const depth = front ? 220 : 125 - ((i - 5) % 2) * 75;
    foes.push(tutorialCreateUnit(cfg.enemy, enemyTypes[i], tutorialLinePos(target, homeBearing, depth, lateral),
      `적${i + 1}`, RANKS[0].troops, false));
  }
  const enemyHero = tutorialCreateUnit(cfg.enemy, 'hero', tutorialLinePos(target, homeBearing, 155, 245),
    HERO_NAME[cfg.enemy], TUTORIAL_HERO_TROOPS, true);
  foes.push(enemyHero);
  tutorialState.enemyInitial = foes.reduce((sum, s) => sum + s.troops, 0);

  // 전선 슬롯별 상대를 먼저 정한다. 상대가 쓰러지기 전에는 가장 가까운 중앙 부대로
  // 갈아타지 않으므로 대형전투에서도 여러 교전점이 남는다.
  for (let i = 0; i < 13; i++) {
    allied[i].tutorialOpponent = foes[i];
    foes[i].tutorialOpponent = allied[i];
  }
  foes[13].tutorialOpponent = allyHero;
  allyHero.tutorialOpponent = enemyHero;
  enemyHero.tutorialOpponent = allyHero;
  for (let i = 0; i < 5; i++) startBattle(allied[i], foes[i]);
  tutorialState.guideEnemy = foes[0]; // 중앙 성·마커에 가리지 않는 바깥 교전선
  tutorialState.guideEnemyAlly = allied[0];
  const sage1 = tutorialCreateSage(options.kingdom, 0, tutorialLinePos(target, homeBearing, 390, -45), '전담 치료 도사');
  const sage2 = tutorialCreateSage(options.kingdom, 1, tutorialLinePos(target, homeBearing, 320, 220), '지원 치료 도사');
  tutorialState.sages.push(sage1, sage2);

  map.flyTo({ center: tutorialLinePos(target, homeBearing, 235, 0), zoom: 15.35, pitch: 45, duration: 1600 });
  document.getElementById('tutorial-battle-skip').classList.remove('hidden');
  document.getElementById('save-btn').disabled = true;
  document.getElementById('change-addr-btn').disabled = true;
  document.getElementById('hud-addr').textContent = `${cfg.target.replace(/동$/, '')}성 전투`;
  document.querySelectorAll('.speed-btn').forEach(b => { b.disabled = +b.dataset.s !== 1; });
  setSpeed(1);
  tutorialStartGuide();
  renderQuick(); renderInventory(); updateHUD();
  log(`⚔️ 첫 출정 — 아군 15부대와 적군 15부대가 ${cfg.target.replace(/동$/, '')}성 앞에서 교전 중입니다`, 't-win');
  log('✨ 초진의 기세 — 튜토리얼 동안 공격력·방어력 +30%, 병력 10명 아래로 감소하지 않습니다', 't-win');
}

const TUTORIAL_GUIDES = [
  { id: 'attack', title: '전투에 합류', text: '빨간 테두리의 적 부대를 눌러 아군 전투에 가세하세요.', enemy: true },
  { id: 'ginseng', title: '1 · 인삼', text: '인삼은 이동속도를 ×3으로 높입니다. 속도는 더 곱해지지 않고 지속시간이 최대 5분까지 누적됩니다.', quick: 0 },
  { id: 'jerky', title: '2 · 육포', text: '육포는 공격속도를 ×1.5로 높이며 지속시간이 누적됩니다.', quick: 1 },
  { id: 'heal', title: '3 · 한약첩', text: '부상병이 생기면 3번이나 빠른칸을 눌러 15명을 즉시 복귀시킬 수 있습니다.', quick: 2, needsInjury: true },
  { id: 'bag', title: '가방', text: '부대 탭을 열면 장비와 물약을 관리할 수 있습니다.', selector: '.ptab[data-tab="unit"]' },
  { id: 'equip', title: '무기 교체', text: '가방의 무기를 한 번 누르면 설명, 더블클릭하면 장착합니다.', itemTier: 2 },
  { id: 'decoction', title: '4 · 고급 탕약', text: '고급 탕약은 10초 동안 매초 부상병 3명을 복귀시킵니다.', quick: 3 },
  { id: 'pill', title: '5 · 고급 환약', text: '고급 환약은 전사자 10명을 되살립니다. 받을 효과가 없으면 소모되지 않습니다.', quick: 4 },
];

function tutorialClearPulse() {
  document.querySelectorAll('.tutorial-pulse').forEach(el => el.classList.remove('tutorial-pulse'));
  document.querySelectorAll('.tutorial-click-through').forEach(el => el.classList.remove('tutorial-click-through'));
  if (tutorialState) tutorialState.guide = null;
}
function tutorialStartGuide() {
  if (!tutorialModeActive()) return;
  tutorialState.guideIndex = 0;
  tutorialShowGuide(TUTORIAL_GUIDES[0]);
}
function tutorialShowGuide(step) {
  tutorialClearPulse();
  tutorialState.guideElapsed = 0;
  tutorialState.guide = { id: step.id, quick: Number.isFinite(step.quick) ? step.quick : -1, item: null };
  if (step.itemTier) tutorialState.guide.item = tutorialWeaponIds(tutorialState.type)[step.itemTier - 1] || null;
  const guide = document.getElementById('tutorial-guide');
  document.getElementById('tutorial-guide-title').textContent = step.title;
  document.getElementById('tutorial-guide-text').textContent = step.text;
  guide.classList.remove('hidden');
  if (step.enemy && tutorialState.guideEnemy && tutorialState.guideEnemy.state !== 'dead') {
    tutorialState.guideEnemy.el.classList.add('tutorial-pulse');
    // 같은 좌표에서 싸우는 아군 그림이 클릭을 가로채지 않게 안내 중에만 통과시킨다.
    if (tutorialState.guideEnemyAlly) tutorialState.guideEnemyAlly.el.classList.add('tutorial-click-through');
  }
  if (step.selector) { const el = document.querySelector(step.selector); if (el) el.classList.add('tutorial-pulse'); }
  renderQuick(); renderInventory();
}
function tutorialAdvanceGuide(action, detail) {
  if (!tutorialModeActive() || tutorialState.phase !== 'battle') return;
  const step = TUTORIAL_GUIDES[tutorialState.guideIndex];
  if (!step) return;
  const matches = step.id === action
    || (step.id === 'ginseng' && action === 'quick' && detail === 'ginseng')
    || (step.id === 'jerky' && action === 'quick' && detail === 'jerky')
    || (step.id === 'heal' && action === 'quick' && detail === 'herbal_medicine')
    || (step.id === 'bag' && action === 'bag')
    || (step.id === 'equip' && action === 'equip');
  if (!matches) return;
  tutorialNextGuide();
}
function tutorialNextGuide() {
  tutorialState.guideIndex++;
  if (tutorialState.guideIndex >= TUTORIAL_GUIDES.length) {
    tutorialClearPulse();
    document.getElementById('tutorial-guide').classList.add('hidden');
    return;
  }
  tutorialShowGuide(TUTORIAL_GUIDES[tutorialState.guideIndex]);
}
function tutorialNoteAttack(enemy) {
  if (tutorialModeActive() && enemy && enemy.kingdom !== playerKingdom) tutorialAdvanceGuide('attack', enemy);
}
function tutorialNoteAction(action, detail) { tutorialAdvanceGuide(action, detail); }

function tutorialHotkey(e) {
  if (!player || e.ctrlKey || e.altKey || e.metaKey) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
  let idx = -1;
  if (/^Digit[1-5]$/.test(e.code)) idx = +e.code.slice(-1) - 1;
  else if (/^Numpad[1-5]$/.test(e.code)) idx = +e.code.slice(-1) - 1;
  if (idx < 0 || !quickBar[idx] || !TIMED_ITEMS[quickBar[idx]]) return;
  e.preventDefault();
  const key = quickBar[idx], before = potionCount(TIMED_ITEMS[key]);
  useTimedItem(key);
  if (potionCount(TIMED_ITEMS[key]) < before) tutorialNoteAction('quick', key);
}

function tutorialMoveActor(actor, dest, meters) {
  const d = haversine(actor.pos, dest);
  if (d < 1) { actor.el.classList.remove('walking'); return true; }
  const prev = actor.pos.slice();
  actor.pos = offsetPoint(actor.pos, Math.min(d, meters), bearingBetween(actor.pos, dest));
  actor.marker.setLngLat(actor.pos);
  if (actor.shadowMarker) actor.shadowMarker.setLngLat(actor.pos);
  actor.el.classList.add('walking');
  actor.el.classList.toggle('flip', facesLeft(prev, actor.pos));
  return d <= meters;
}
function tutorialNearest(unit, list) {
  let best = null, bd = Infinity;
  for (const s of list) {
    if (!s || s.state === 'dead' || s.state === 'retreat') continue;
    const d = haversine(unit.pos, s.pos);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
function tutorialTickArmies(gdt) {
  const allied = enemies.filter(s => s.kingdom === playerKingdom && s.state !== 'dead' && s.state !== 'retreat');
  const foes = enemies.filter(s => s.kingdom !== playerKingdom && s.state !== 'dead' && s.state !== 'retreat');
  const playerFights = battles.filter(b => b.a === player || b.b === player).length;
  for (const s of enemies) {
    if (s.state !== 'idle' || inAnyBattle(s)) continue;
    let targets = s.kingdom === playerKingdom ? foes : allied.slice();
    if (s.kingdom !== playerKingdom && playerFights < (player.tutorialEnemyCap || 3)) targets = targets.concat(player);
    const assigned = s.tutorialOpponent;
    const t = assigned && assigned.state !== 'dead' && assigned.state !== 'retreat'
      ? assigned : tutorialNearest(s, targets);
    if (!t) continue;
    const stop = Math.max(s.engageRange, t.engageRange) * 0.82;
    if (haversine(s.pos, t.pos) > stop) tutorialMoveActor(s, t.pos, BASE_SPEED * .82 * gdt * typeMod(s.type).speed);
  }
}
function tutorialHealSage(s, gdt) {
  s.healCd -= gdt;
  const allied = enemies.filter(x => x.kingdom === playerKingdom && x.state !== 'dead' && x.state !== 'retreat');
  let target = player;
  if (s.index === 1) target = allied.sort((a, b) => a.troops / a.maxTroops - b.troops / b.maxTroops)[0] || player;
  const follow = offsetPoint(target.pos, 42, s.index ? 90 : 250);
  if (haversine(s.pos, follow) > 55) tutorialMoveActor(s, follow, BASE_SPEED * 1.1 * gdt);
  if (s.healCd > 0 || haversine(s.pos, target.pos) > 130) return;
  s.healCd = 8;
  let healed = 0;
  if (target === player) healed = player.recoverInjured(5);
  else {
    healed = Math.min(5, Math.max(0, target.maxTroops - target.troops));
    target.troops += healed;
  }
  if (healed > 0) {
    target.renderGauge();
    floatText(target.pos, `🧙 +${healed} 치료`, true, true);
    if (typeof sageHealMotion === 'function') sageHealMotion(s);
  }
}

function tickTutorial(gdt, dt) {
  if (!tutorialModeActive()) return;
  tutorialState.elapsed += dt;
  tutorialState.phaseElapsed += dt;
  if (tutorialState.phase === 'battle') {
    tutorialTickArmies(gdt);
    for (const s of tutorialState.sages) tutorialHealSage(s, gdt);
    const step = TUTORIAL_GUIDES[tutorialState.guideIndex];
    if (step) {
      // 부상 안내는 실제 부상자가 생길 때까지 기다리되, 전체 전투는 절대 멈추지 않는다.
      if (!step.needsInjury || player.injured >= 1) tutorialState.guideElapsed += dt;
      if (tutorialState.guideElapsed >= TUTORIAL_GUIDE_SEC) tutorialNextGuide();
    }
    const alive = enemies.filter(s => s.kingdom === tutorialState.enemyKingdom && s.state !== 'dead')
      .reduce((sum, s) => sum + Math.max(0, s.troops), 0);
    if (tutorialShouldRetreat(tutorialState.elapsed, alive, tutorialState.enemyInitial)
        || tutorialState.elapsed >= TUTORIAL_MAX_SEC) tutorialBeginRetreat();
  } else if (tutorialState.phase === 'retreat') {
    const foes = enemies.filter(s => s.kingdom === tutorialState.enemyKingdom && s.state !== 'dead');
    for (const s of foes) {
      if (tutorialMoveActor(s, s.tutorialRetreatTo, BASE_SPEED * 3.2 * gdt)) s.vanish('훈련 퇴각');
    }
    const allied = enemies.filter(s => s.kingdom === playerKingdom && s.state === 'idle');
    for (const s of allied) tutorialMoveActor(s, tutorialLinePos(tutorialState.target, tutorialState.homeBearing, 85, 0), BASE_SPEED * gdt);
    if (tutorialState.phaseElapsed >= 15 || !foes.length) tutorialBeginCapture();
  } else if (tutorialState.phase === 'capture' && tutorialState.phaseElapsed >= 5) {
    tutorialShowSummary();
  }
}

function tutorialBeginRetreat() {
  if (!tutorialModeActive() || tutorialState.phase !== 'battle') return;
  tutorialState.phase = 'retreat'; tutorialState.phaseElapsed = 0;
  tutorialClearPulse();
  document.getElementById('tutorial-guide').classList.add('hidden');
  const foes = enemies.filter(s => s.kingdom === tutorialState.enemyKingdom && s.state !== 'dead');
  for (const s of foes) {
    endBattlesOf(s); s.path = null; s.state = 'retreat'; s.el.classList.add('retreating');
    s.tutorialRetreatTo = offsetPoint(s.pos, 950, tutorialState.enemyBearing + (Math.random() * 22 - 11));
  }
  for (const s of enemies.filter(x => x.kingdom === playerKingdom && x.state !== 'dead')) { endBattlesOf(s); s.state = 'idle'; }
  if (player) { endBattlesOf(player); player.state = 'idle'; }
  const banner = document.getElementById('tutorial-victory');
  banner.textContent = '적군이 퇴각합니다'; banner.classList.remove('hidden');
  setTimeout(() => banner.classList.add('hidden'), 3500);
  log('🏳 적군이 전열을 무너뜨리고 성 뒤로 퇴각합니다', 't-win');
}
function tutorialBeginCapture() {
  if (tutorialState.phase === 'capture') return;
  tutorialState.phase = 'capture'; tutorialState.phaseElapsed = 0;
  const el = document.createElement('div'); el.className = 'tutorial-capture-marker'; el.textContent = '🏯';
  tutorialState.captureMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(tutorialState.target).addTo(map);
  const banner = document.getElementById('tutorial-victory');
  banner.textContent = '전투 승리 — 성을 확보했습니다'; banner.classList.remove('hidden');
  log(`🏯 ${tutorialState.targetName.replace(/동$/, '')}성을 확보했습니다!`, 't-win');
  tutorialMarkDone(tutorialState.type);
}

const TUTORIAL_SUMMARY_CARDS = [
  { id: 'tutorial-territory', title: '영토와 성', text: '지도 위 성은 각 나라의 영토를 지킵니다. 적 수비대를 물리치고 성을 점령하면 전선과 순위가 달라집니다.' },
  { id: 'tutorial-assist', title: '이동·전투·협공', text: '지도를 눌러 이동하고 적 부대를 눌러 공격합니다. 적을 아군 가까이 유인하면 주변 아군이 함께 싸웁니다.' },
  { id: 'tutorial-items', title: '아이템·상점·장비', text: '가방에서 장비를 교체하고 소모품을 빠른칸에 배치할 수 있습니다. 앞의 다섯 칸은 숫자키 1~5로 사용합니다.' },
  { id: 'tutorial-save', title: '저장과 목표', text: '메뉴에서 캐릭터와 재산을 저장할 수 있습니다. 성을 확보하고 전과를 쌓아 강남의 대장 자리를 노리세요.' },
];
function tutorialRenderSummary() {
  const c = TUTORIAL_SUMMARY_CARDS[tutorialState.summaryIndex];
  document.getElementById('tutorial-summary-title').textContent = c.title;
  const card = document.getElementById('tutorial-summary-card');
  card.dataset.narrationId = c.id;
  card.textContent = c.text;
  document.getElementById('tutorial-summary-next').textContent =
    tutorialState.summaryIndex === TUTORIAL_SUMMARY_CARDS.length - 1 ? '본게임 시작' : '다음';
}
function tutorialShowSummary() {
  if (!tutorialModeActive() || tutorialState.phase === 'summary') return;
  tutorialState.phase = 'summary'; tutorialState.phaseElapsed = 0; tutorialState.summaryIndex = 0;
  document.getElementById('tutorial-victory').classList.add('hidden');
  document.getElementById('tutorial-battle-skip').classList.add('hidden');
  document.getElementById('tutorial-summary').classList.remove('hidden');
  tutorialRenderSummary();
}
function tutorialNextSummary() {
  if (!tutorialModeActive()) return;
  if (tutorialState.summaryIndex >= TUTORIAL_SUMMARY_CARDS.length - 1) { tutorialLeaveForMain(); return; }
  tutorialState.summaryIndex++;
  tutorialRenderSummary();
}
function tutorialSkipBattle() {
  if (!tutorialModeActive()) return;
  tutorialMarkDone(tutorialState.type);
  tutorialLeaveForMain();
}
function tutorialLeaveForMain() {
  if (tutorialModeActive() && !tutorialSafeGet(TUTORIAL_DONE_KEY)) tutorialMarkDone(tutorialState.type);
  tutorialClearPulse();
  document.getElementById('tutorial-guide').classList.add('hidden');
  document.getElementById('tutorial-battle-skip').classList.add('hidden');
  document.getElementById('tutorial-victory').classList.add('hidden');
  document.getElementById('tutorial-summary').classList.add('hidden');
  tutorialClearWorld();
  if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
  running = false; lastTs = null; player = null;
  ginsengUntil = 0; jerkyUntil = 0; POTION_ON = {}; potionBag = {}; bag = {};
  HEAL_OVER = { until: 0, rate: 0, carry: 0 };
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('view-btns').classList.add('hidden');
  document.getElementById('chat').classList.add('hidden');
  document.body.classList.remove('tutorial-mode');
  document.querySelectorAll('.speed-btn').forEach(b => { b.disabled = false; });
  document.getElementById('save-btn').disabled = false;
  document.getElementById('change-addr-btn').disabled = false;
  tutorialState.active = false;
  tutorialShowAddress();
}
