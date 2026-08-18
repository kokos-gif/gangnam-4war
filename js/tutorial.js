/* ===================================================================
 * 첫 출정 튜토리얼 — 병종 선택, 15 대 15 전투, 조작 유도, 본게임 국가 선택·승계.
 * 실제 캠페인 영토·저장 데이터와 섞지 않고 loop.js 의 튜토리얼 갈래에서만 돈다.
 * =================================================================== */
'use strict';

// 기존 저장 유무와 관계없이 이번 튜토리얼을 한 번 보여준다.
// 개발 실측 때 기록된 v1 완료값도 새 사용자 흐름을 가리지 않도록 버전을 분리한다.
const TUTORIAL_DONE_KEY = 'tutorialDone_v3';
const TUTORIAL_FORCE_KEY = 'tutorialForce_v3';
const TUTORIAL_TYPE_KEY = 'startType_v1';
const TUTORIAL_CARRY_KEY = 'tutorialCarry_v1';
const TUTORIAL_REWARD_KEY = 'tutorialReward_v1';
// 2026-08-12 사용자 지시: 전체 튜토리얼 3분→2분, 튜토리얼 영웅 체력도 25% 감축.
// 전투 100초 + 퇴각 15초 + 점령 5초 = 요약 화면까지 최대 120초다.
const TUTORIAL_MAX_SEC = 120;
const TUTORIAL_FORCE_RETREAT_SEC = 100;
const TUTORIAL_HERO_TROOPS = 150;
const TUTORIAL_HERO_DUEL_SOUTH_M = 35;
const TUTORIAL_HERO_DUEL_HALF_GAP_M = 42;
const TUTORIAL_GUIDE_SEC = 10;
const TUTORIAL_QUICK_KEYS = ['ginseng', 'jerky', 'herbal_medicine', 'herbal_decoction', 'premium_herbal_pill'];
const TUTORIAL_TYPE_CAT = { inf: 'sword', arc: 'bow', spear: 'spear' };
const TUTORIAL_KINGDOM = 'wu';
const TUTORIAL_BATTLES = { wu: { target: '잠실동', enemy: 'shu' } };
const TUTORIAL_ATTACK_ARC = [-105, -88, -70, -52, -35, -18, 2, 20, 39, 58, 76, 94, 112];
const TUTORIAL_DEFEND_ARC = [-118, -92, -73, -48, -27, -7, 16, 34, 55, 79, 103, 125, -58, 68];

let tutorialState = null;
let tutorialPickKingdom = TUTORIAL_KINGDOM;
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
// 세션마다 재노출은 의도 — 대회 심사 첫 방문 기준(2026-08-12).
function tutorialSessionGet(key) {
  try { return sessionStorage.getItem(key); } catch (e) { return null; }
}
function tutorialSessionSet(key, value) {
  try { sessionStorage.setItem(key, value); } catch (e) {}
}
function tutorialBattleConfig(k) { return TUTORIAL_BATTLES[k] || null; }
function tutorialQuickKeys() { return TUTORIAL_QUICK_KEYS.slice(); }
function tutorialWeaponIds(type) {
  const cat = TUTORIAL_TYPE_CAT[type];
  if (!cat || typeof UNIQUE_ITEMS === 'undefined') return [];
  return [1, 3, 6].map(tier => {
    const d = UNIQUE_ITEMS.find(x => itemCat(x) === cat && itemTier(x) === tier);
    return d ? d.id : null;
  }).filter(Boolean);
}
function tutorialShouldRetreat(elapsed, activeEnemyCount) {
  return elapsed >= TUTORIAL_FORCE_RETREAT_SEC || activeEnemyCount <= 0;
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
  if (id && ITEM_BY_ID[id]) log(`🎁 첫 출정 보상 — ${itemTierLabel(ITEM_BY_ID[id])} 무기 [${ITEM_BY_ID[id].name}]을 가방에 넣었습니다`, 't-win');
  return id || null;
}

function tutorialSetStartType(type) {
  if (!TYPES[type] || TYPES[type].npc) return;
  tutorialSelectedStartType = type;
  tutorialSafeSet(TUTORIAL_TYPE_KEY, type);
}
function tutorialShowAddress() {
  document.getElementById('tutorial-overlay').classList.add('hidden');
  document.getElementById('tutorial-summary').classList.add('hidden');
  document.getElementById('start-overlay').classList.remove('hidden');
  tutorialSetStartType(tutorialSelectedStartType);
}
function tutorialMarkDone(type) {
  tutorialSessionSet(TUTORIAL_DONE_KEY, '1');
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

  // 2026-08-13: 첫 화면에서도 공성 시작 버튼이 죽어 보이지 않도록 저장 병종(기본 보병)을 선선택한다.
  tutorialPickType = tutorialSelectedStartType;
  document.querySelectorAll('.type-choice').forEach(b =>
    b.classList.toggle('selected', b.dataset.type === tutorialPickType));
  document.getElementById('tutorial-begin-btn').disabled = false;

  document.querySelectorAll('.type-choice').forEach(b => b.addEventListener('click', () => {
    tutorialPickType = b.dataset.type;
    document.querySelectorAll('.type-choice').forEach(x => x.classList.toggle('selected', x === b));
    document.getElementById('tutorial-begin-btn').disabled = false;
  }));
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
  // 자동 재출정·저장 불러오기가 이미 게임을 시작했다면 시작 화면을 덮지 않는다.
  if (typeof running !== 'undefined' && (running || player)) return;
  const forced = tutorialSafeGet(TUTORIAL_FORCE_KEY) === '1';
  if (forced) tutorialSafeRemove(TUTORIAL_FORCE_KEY);
  if (!forced && tutorialSessionGet(TUTORIAL_DONE_KEY) === '1') tutorialShowAddress();
  else document.getElementById('tutorial-overlay').classList.remove('hidden');
}

function tutorialBeginPicked() {
  if (!tutorialPickKingdom || !tutorialPickType) return;
  tutorialSetStartType(tutorialPickType);
  const start = () => {
    const cfg = tutorialBattleConfig(tutorialPickKingdom);
    if (!cfg || !KINGDOMS[cfg.enemy] || !CAPITAL_POS[KINGDOMS[cfg.enemy].capital]) return;
    document.getElementById('tutorial-overlay').classList.add('hidden');
    const target = CAPITAL_POS[KINGDOMS[cfg.enemy].capital].slice();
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
  battles = [];
  frontlines = [];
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
function tutorialSiegePos(center, homeBearing, radius, arcOffset) {
  return offsetPoint(center, radius, homeBearing + arcOffset);
}
function tutorialSiegeSector(arcOffset) {
  return arcOffset < -36 ? -1 : arcOffset > 36 ? 1 : 0;
}
function tutorialCreateUnit(kingdom, type, pos, name, troops, hero) {
  const s = new Squad('enemy', type, pos, name, troops, kingdom);
  s.tutorialUnit = true;
  s.startRetreat = function () { tutorialStartUnitRetreat(this); };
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
  const target = CAPITAL_POS[KINGDOMS[cfg.enemy].capital].slice();
  const homeBearing = bearingBetween(target, CAPITAL_POS[KINGDOMS[options.kingdom].capital]);
  const enemyBearing = (homeBearing + 180) % 360;
  tutorialState = {
    active: true, phase: 'battle', elapsed: 0, phaseElapsed: 0, kingdom: options.kingdom,
    enemyKingdom: cfg.enemy, type: options.type, targetName: cfg.target, target, homeBearing,
    enemyBearing, enemyInitial: 0, sages: [], guide: null, guideIndex: 0, guideElapsed: 0,
    captureMarker: null, summaryIndex: 0, previousTargetOwner: guFaction(cfg.target),
  };
  document.body.classList.add('tutorial-mode');

  player.tutorialUnit = true;
  player.tutorialNoAutoRetreat = true;
  player.tutorialFloor = 10;
  player.tutorialEnemyCap = 3;
  player.tutorialSector = 0;
  player.sageAtk = 1.3;
  player.sageDef = 1.3;
  player.ginseng = 5;
  player.jerky = 5;
  potionBag = { herbal_medicine: 3, herbal_decoction: 2, premium_herbal_pill: 1 };
  quickBar = new Array(QUICK_SLOTS).fill(null);
  TUTORIAL_QUICK_KEYS.slice(0, QUICK_ITEM_KEYS.length).forEach((key, i) => {
    if (TIMED_ITEMS[key]) quickBar[(typeof QUICK_ITEM_START === 'number' ? QUICK_ITEM_START : 4) + i] = key;
  });
  const weapons = tutorialWeaponIds(options.type);
  bag = {};
  if (weapons[0] && ITEM_BY_ID[weapons[0]]) player.equipItem(ITEM_BY_ID[weapons[0]]);
  for (const id of weapons.slice(1)) bag[id] = 1;

  const allyTypes = [], enemyTypes = [];
  for (let i = 0; i < 13; i++) allyTypes.push(rand(['inf', 'arc', 'spear']));
  for (let i = 0; i < 14; i++) enemyTypes.push(rand(['inf', 'arc', 'spear']));
  const allied = [], foes = [];
  // 공격군은 잠실성 서쪽을 중심으로 약 217도 반원을 만들고, 수비군은 성 안팎에 불규칙하게 선다.
  // 양측의 각도·반경을 다르게 둬 같은 횡선의 1:1 대진으로 수렴하지 않게 한다.
  const attackRadius = [305, 278, 326, 292, 255, 314, 272, 330, 286, 310, 265, 322, 296];
  const defendRadius = [128, 82, 154, 104, 176, 72, 142, 96, 164, 118, 78, 148, 112, 186];
  for (let i = 0; i < 13; i++) {
    const unit = tutorialCreateUnit(options.kingdom, allyTypes[i],
      tutorialSiegePos(target, homeBearing, attackRadius[i], TUTORIAL_ATTACK_ARC[i]),
      `아${i + 1}`, RANKS[0].troops, false);
    unit.tutorialSector = tutorialSiegeSector(TUTORIAL_ATTACK_ARC[i]);
    unit.sageAtk = 1.08;
    unit.sageDef = 1.08;
    allied.push(unit);
  }
  // 2026-08-14: 확대된 성의 북서쪽에 결투 중점이 잡히면 성 스프라이트가 영웅 둘을 덮는다.
  // 성 남쪽 전면에 중점을 두고 좌우로 세워, 자연 깊이 정렬에서도 영웅이 성보다 앞에 보이게 한다.
  const heroDuelCenter = offsetPoint(target, TUTORIAL_HERO_DUEL_SOUTH_M, 180);
  const allyHero = tutorialCreateUnit(options.kingdom, 'hero',
    offsetPoint(heroDuelCenter, TUTORIAL_HERO_DUEL_HALF_GAP_M, 270),
    HERO_NAME[options.kingdom], TUTORIAL_HERO_TROOPS, true);
  allyHero.tutorialSector = 0;
  allyHero.sageAtk = 1.08;
  allyHero.sageDef = 1.08;
  allied.push(allyHero);
  for (let i = 0; i < 14; i++) {
    const unit = tutorialCreateUnit(cfg.enemy, enemyTypes[i],
      tutorialSiegePos(target, homeBearing, defendRadius[i], TUTORIAL_DEFEND_ARC[i]),
      `적${i + 1}`, RANKS[0].troops, false);
    unit.tutorialSector = tutorialSiegeSector(TUTORIAL_DEFEND_ARC[i]);
    foes.push(unit);
  }
  const enemyHero = tutorialCreateUnit(cfg.enemy, 'hero',
    offsetPoint(heroDuelCenter, TUTORIAL_HERO_DUEL_HALF_GAP_M, 90),
    HERO_NAME[cfg.enemy], TUTORIAL_HERO_TROOPS, true);
  enemyHero.tutorialSector = 0;
  foes.push(enemyHero);
  tutorialState.enemyInitial = foes.reduce((sum, s) => sum + s.troops, 0);

  // 서로 엇갈린 각도의 다섯 교전을 먼저 붙여 진입 궤적이 교차하게 한다. 이후에는 가까운 적과
  // 협공하므로 고정된 1:1 줄이 아니라 성 둘레의 난전으로 이어진다.
  const openingPairs = [[1, 2], [3, 12], [5, 6], [7, 4], [9, 10]];
  for (const [ai, fi] of openingPairs) startBattle(allied[ai], foes[fi]);
  // 영웅끼리 직접 맞붙여 같은 방향으로 허공을 치지 않고 서로 바라보며 결투한다.
  startBattle(allyHero, enemyHero);
  tutorialState.guideEnemy = foes[2];
  tutorialState.guideEnemyAlly = allied[1];
  const sage1 = tutorialCreateSage(options.kingdom, 0, tutorialSiegePos(target, homeBearing, 355, -18), '전담 치료 도사');
  const sage2 = tutorialCreateSage(options.kingdom, 1, tutorialSiegePos(target, homeBearing, 338, 55), '지원 치료 도사');
  tutorialState.sages.push(sage1, sage2);

  map.flyTo({ center: tutorialSiegePos(target, homeBearing, 105, 0), zoom: 15.55, pitch: 45, duration: 1600 });
  document.getElementById('tutorial-battle-skip').classList.remove('hidden');
  document.getElementById('save-btn').disabled = true;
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
  { id: 'ginseng', title: 'Q · 인삼', text: '인삼은 이동속도를 ×4.55로 높입니다. 전선 급행과는 별개이며 지속시간은 최대 5분까지 누적됩니다.', quick: 0 },
  { id: 'jerky', title: 'E · 육포', text: '육포는 공격속도를 ×1.5로 높이며 지속시간이 누적됩니다.', quick: 1 },
  { id: 'heal', title: 'R · 한약첩', text: '부상병이 생기면 R이나 빠른칸을 눌러 15명을 즉시 복귀시킬 수 있습니다.', quick: 2, needsInjury: true },
  { id: 'bag', title: '가방', text: '부대 탭을 열면 장비와 물약을 관리할 수 있습니다.', selector: '.ptab[data-tab="unit"]' },
  { id: 'equip', title: '무기 교체', text: '가방의 무기를 한 번 누르면 설명, 더블클릭하면 장착합니다.', itemTier: 2 },
  { id: 'decoction', title: 'T · 고급 탕약', text: '고급 탕약은 10초 동안 매초 부상병 3명을 복귀시킵니다.', quick: 3 },
  { id: 'pill', title: '빠른칸 교체 · 고급 환약', text: '가방의 고급 환약을 T칸으로 끌어 교체한 뒤 사용하세요. 병력 10명을 보충하며 받을 효과가 없으면 소모되지 않습니다.', quick: 3, itemKey: 'premium_herbal_pill' },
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
  if (step.itemKey) tutorialState.guide.item = step.itemKey;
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
    || (step.id === 'equip' && action === 'equip')
    || (step.id === 'decoction' && action === 'quick' && detail === 'herbal_decoction')
    || (step.id === 'pill' && action === 'quick' && detail === 'premium_herbal_pill');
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

/* keepFacing: 교전 중 전선 압축(tutorialPressBattles)처럼 '이동은 하되 몸은 계속 상대를
 * 보는' 이동. 여기서 flip 을 덮으면 loop.js 가 먼저 돌린 faceCurrentBattleFoes(상대 방향)를
 * 매 틱 이동 방향으로 도로 덮어써 — 양 진영 전원이 성 쪽 한 방향만 보게 된다(2026-08-12 실측). */
/* showWalk=false: 전선 압축처럼 걷기 속도의 8%로 스미는 이동은 걷기 사이클을 켜지 않는다.
 * 몸은 거의 제자리인데 다리만 전속 걷기로 파닥이는 "제자리 문워크"(발 부들부들)가 되기 때문.
 * 교전 중 몸통 연출(타격·대기)은 전투 계통이 갖고, 여기는 좌표만 민다(2026-08-14 실측 수정). */
function tutorialMoveActor(actor, dest, meters, keepFacing = false, showWalk = true) {
  const d = haversine(actor.pos, dest);
  if (d < 1) { if (showWalk) actor.el.classList.remove('walking'); return true; }
  const prev = actor.pos.slice();
  actor.pos = offsetPoint(actor.pos, Math.min(d, meters), bearingBetween(actor.pos, dest));
  actor.marker.setLngLat(actor.pos);
  if (actor.shadowMarker) actor.shadowMarker.setLngLat(actor.pos);
  if (showWalk) actor.el.classList.add('walking');
  if (!keepFacing) applyMarchFlip(actor, screenXOf(actor.pos) - screenXOf(prev));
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
function tutorialVanishUnit(s, reason) {
  if (!s || s.state === 'dead') return;
  endBattlesOf(s);
  s.state = 'dead';
  s.el.style.transition = 'opacity .7s';
  s.el.style.opacity = '0';
  setTimeout(() => { s.marker.remove(); s.shadowMarker.remove(); }, 750);
  log(`💨 [${s.name}] ${reason}`, 't-battle');
}
function tutorialStartUnitRetreat(s) {
  if (!tutorialModeActive() || !s || s.state === 'retreat' || s.state === 'dead') return;
  endBattlesOf(s);
  s.path = null;
  s.state = 'retreat';
  s.el.classList.add('retreating');
  const allied = s.kingdom === tutorialState.kingdom;
  const bearing = allied ? tutorialState.homeBearing : tutorialState.enemyBearing;
  s.tutorialRetreatTo = offsetPoint(s.pos, 820, bearing + (Math.random() * 32 - 16));
  log(`🏳 [${s.name}] 병력 30% 이하 — 전장에서 퇴각합니다`, 't-battle');
}
function tutorialTickRetreatingUnits(gdt) {
  for (const s of enemies) {
    if (s.state !== 'retreat' || !s.tutorialRetreatTo) continue;
    if (tutorialMoveActor(s, s.tutorialRetreatTo, BASE_SPEED * 3.2 * gdt)) tutorialVanishUnit(s, '퇴각 완료');
  }
}
function tutorialPressStep(s, foe, maxStep) {
  const hold = Math.min(s.engageRange, foe.engageRange) * 0.82;
  return Math.min(maxStep, Math.max(0, haversine(s.pos, foe.pos) - hold));
}
function tutorialPressBattles(gdt) {
  const step = BASE_SPEED * 0.08 * gdt;
  for (const b of battles) {
    const mid = [(b.a.pos[0] + b.b.pos[0]) / 2, (b.a.pos[1] + b.b.pos[1]) / 2];
    if (haversine(mid, tutorialState.target) <= 72) continue;
    for (const s of [b.a, b.b]) {
      if (s === player || !s.tutorialUnit || s.state !== 'battle') continue;
      const foe = s === b.a ? b.b : b.a;
      const safeStep = tutorialPressStep(s, foe, step);
      // 싸우면서 밀리되 상대를 통과하지 않고, 걷기 사이클도 켜지 않는다(showWalk=false — 발 부들부들 방지)
      if (safeStep > 0) tutorialMoveActor(s, tutorialState.target, safeStep, true, false);
    }
  }
}
function tutorialTickArmies(gdt) {
  const allied = enemies.filter(s => s.kingdom === playerKingdom && s.state !== 'dead' && s.state !== 'retreat');
  const foes = enemies.filter(s => s.kingdom !== playerKingdom && s.state !== 'dead' && s.state !== 'retreat');
  const playerFights = battles.filter(b => b.a === player || b.b === player).length;
  for (const s of enemies) {
    if (s.state !== 'idle' || inAnyBattle(s)) continue;
    let targets = s.kingdom === playerKingdom ? foes : allied.slice();
    if (s.kingdom !== playerKingdom && playerFights < (player.tutorialEnemyCap || 3)) targets = targets.concat(player);
    const sectorTargets = targets.filter(t => (t.tutorialSector || 0) === (s.tutorialSector || 0));
    const t = tutorialNearest(s, sectorTargets.length ? sectorTargets : targets);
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
  // 프레임 지연이나 퇴각 경로 문제로도 2분을 넘기지 않는다. 요약 카드 열림이 시간 계약의 끝이다.
  if (tutorialState.elapsed >= TUTORIAL_MAX_SEC && tutorialState.phase !== 'summary') {
    if (tutorialState.phase === 'battle') tutorialBeginRetreat('time-limit');
    if (tutorialState.phase === 'retreat') tutorialBeginCapture();
    if (tutorialState.phase === 'capture') tutorialShowSummary();
    return;
  }
  if (tutorialState.phase === 'battle') {
    tutorialTickRetreatingUnits(gdt);
    tutorialTickArmies(gdt);
    tutorialPressBattles(gdt);
    for (const s of tutorialState.sages) tutorialHealSage(s, gdt);
    const step = TUTORIAL_GUIDES[tutorialState.guideIndex];
    if (step) {
      // 부상 안내는 실제 부상자가 생길 때까지 기다리되, 전체 전투는 절대 멈추지 않는다.
      if (!step.needsInjury || player.injured >= 1) tutorialState.guideElapsed += dt;
      if (tutorialState.guideElapsed >= TUTORIAL_GUIDE_SEC) tutorialNextGuide();
    }
    const activeEnemies = enemies.filter(s => s.kingdom === tutorialState.enemyKingdom
      && s.state !== 'dead' && s.state !== 'retreat').length;
    if (tutorialShouldRetreat(tutorialState.elapsed, activeEnemies)) {
      tutorialBeginRetreat(activeEnemies <= 0 ? 'enemy-cleared' : 'time-limit');
    }
  } else if (tutorialState.phase === 'retreat') {
    const foes = enemies.filter(s => s.kingdom === tutorialState.enemyKingdom && s.state !== 'dead');
    for (const s of foes) {
      if (tutorialMoveActor(s, s.tutorialRetreatTo, BASE_SPEED * 3.2 * gdt)) tutorialVanishUnit(s, '공성전 퇴각');
    }
    const allied = enemies.filter(s => s.kingdom === playerKingdom && s.state === 'idle');
    for (const s of allied) tutorialMoveActor(s, tutorialLinePos(tutorialState.target, tutorialState.homeBearing, 85, 0), BASE_SPEED * gdt);
    if (tutorialState.phaseElapsed >= 15 || !foes.length) tutorialBeginCapture();
  } else if (tutorialState.phase === 'capture' && tutorialState.phaseElapsed >= 5) {
    tutorialShowSummary();
  }
}

function tutorialEmitEvent(id) {
  if (typeof CustomEvent !== 'function' || !document || typeof document.dispatchEvent !== 'function') return;
  document.dispatchEvent(new CustomEvent('gangnam:tutorial-event', {
    detail: { id, elapsed: tutorialState.elapsed, target: tutorialState.targetName },
  }));
}
function tutorialBeginRetreat(reason) {
  if (!tutorialModeActive() || tutorialState.phase !== 'battle') return;
  tutorialState.phase = 'retreat'; tutorialState.phaseElapsed = 0;
  tutorialState.retreatReason = reason || 'time-limit';
  tutorialEmitEvent(reason === 'time-limit' ? 'tutorial-final-retreat' : 'tutorial-enemy-cleared');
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
  // 연습 전장의 잠실성만 압구정군 성으로 바꿔 점령 결과를 즉시 보여준다.
  // 실제 캠페인 영토는 본게임 국가 선택 화면으로 나갈 때 원래 소유권으로 되돌린다.
  if (guState[tutorialState.targetName]) guState[tutorialState.targetName].owner = tutorialState.kingdom;
  guOwner[tutorialState.targetName] = tutorialState.kingdom;
  updateGuPaint();
  updateLegend();
  const el = document.createElement('div'); el.className = 'tutorial-capture-marker'; el.textContent = '🏯';
  tutorialState.captureMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(tutorialState.target).addTo(map);
  const banner = document.getElementById('tutorial-victory');
  banner.textContent = '전투 승리 — 성을 확보했습니다'; banner.classList.remove('hidden');
  log(`🏯 ${tutorialState.targetName.replace(/동$/, '')}성을 확보했습니다!`, 't-win');
  tutorialMarkDone(tutorialState.type);
}

const TUTORIAL_SUMMARY_CARDS = [
  { id: 'tutorial-territory', title: '영토와 성', text: '지도 위 성은 각 나라의 영토를 지킵니다. 적 수비대를 물리치고 성을 점령하면 전선과 순위가 달라집니다.' },
  { id: 'tutorial-assist', title: '이동·전투·협공',
    text: (typeof wasdMode === 'function' && wasdMode())
      ? 'W·A·S·D 로 이동하고(Shift 질주) 좌클릭으로 공격합니다. 앞쪽 부채꼴 안의 적은 한 번에 맞습니다. 적을 아군 가까이 유인하면 주변 아군이 함께 싸웁니다.'
      : '지도를 눌러 이동하고 적 부대를 눌러 공격합니다. 적을 아군 가까이 유인하면 주변 아군이 함께 싸웁니다.' },
  { id: 'tutorial-items', title: '아이템·상점·장비', text: '가방에서 장비를 교체하고 소모품을 빠른칸에 배치할 수 있습니다. Q/E/R/T는 빠른칸 아이템, 숫자 1/2/3은 스킬을 사용합니다.' },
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
function tutorialResetRuntimeState() {
  // 새 전역 상태는 튜토리얼 종료 후 본게임에 새어 나오지 않도록 여기에 등록한다.
  ginsengUntil = 0; jerkyUntil = 0; POTION_ON = {}; potionBag = {}; bag = {};
  HEAL_OVER = { until: 0, rate: 0, carry: 0 };
  if (typeof resetKillStreak === 'function') resetKillStreak();
  if (typeof resetContinuousRaid === 'function') resetContinuousRaid();
  if (typeof resetDokkaebiRaidPatrol === 'function') resetDokkaebiRaidPatrol();
  if (typeof resetHitFx === 'function') resetHitFx();
  if (typeof resetQuestTour === 'function') resetQuestTour();
  if (typeof resetCombatFeedbackState === 'function') resetCombatFeedbackState();
  if (typeof resetPlayerSkills === 'function') resetPlayerSkills();
  if (typeof resetGameAudioTransient === 'function') resetGameAudioTransient();
}
function tutorialLeaveForMain() {
  if (tutorialModeActive() && !tutorialSessionGet(TUTORIAL_DONE_KEY)) tutorialMarkDone(tutorialState.type);
  tutorialClearPulse();
  document.getElementById('tutorial-guide').classList.add('hidden');
  document.getElementById('tutorial-battle-skip').classList.add('hidden');
  document.getElementById('tutorial-victory').classList.add('hidden');
  document.getElementById('tutorial-summary').classList.add('hidden');
  if (tutorialState && tutorialState.targetName && tutorialState.previousTargetOwner) {
    const oldOwner = tutorialState.previousTargetOwner;
    if (guState[tutorialState.targetName]) guState[tutorialState.targetName].owner = oldOwner;
    guOwner[tutorialState.targetName] = oldOwner;
    legendPrevTop = null;
    updateGuPaint();
    updateLegend();
  }
  tutorialClearWorld();
  if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
  running = false; lastTs = null; player = null;
  tutorialResetRuntimeState();
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('view-btns').classList.add('hidden');
  document.getElementById('chat').classList.add('hidden');
  document.body.classList.remove('tutorial-mode');
  document.querySelectorAll('.speed-btn').forEach(b => { b.disabled = false; });
  document.getElementById('save-btn').disabled = false;
  tutorialState.active = false;
  tutorialShowAddress();
}
