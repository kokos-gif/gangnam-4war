/* ===================================================================
 * 첫 출정 튜토리얼 — 병종 선택, 적 영웅 공성 목표, 조작 유도, 본게임 국가 선택·승계.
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
// 2026-08-20: 첫 공성은 적 영웅 처치 뒤 적군 후퇴를 보여주고, 미처치여도 실전 진행 90초 안에 요약으로 넘긴다.
const TUTORIAL_MAX_SEC = typeof TUNE === 'object' ? (TUNE.TUTORIAL_MAX_REAL_SEC ?? 90) : 90;
const TUTORIAL_FORCE_RETREAT_SEC = typeof TUNE === 'object' ? (TUNE.TUTORIAL_FORCE_RETREAT_REAL_SEC ?? 80) : 80;
const TUTORIAL_RETREAT_SEC = typeof TUNE === 'object' ? (TUNE.TUTORIAL_RETREAT_REAL_SEC ?? 5) : 5;
const TUTORIAL_CAPTURE_SEC = typeof TUNE === 'object' ? (TUNE.TUTORIAL_CAPTURE_REAL_SEC ?? 5) : 5;
const TUTORIAL_SIEGE_MESSAGE_DELAY_REAL_SEC = typeof TUNE === 'object'
  ? (TUNE.TUTORIAL_SIEGE_MESSAGE_DELAY_REAL_SEC ?? 5) : 5;
const TUTORIAL_START_ZOOM = typeof TUNE === 'object' ? (TUNE.TUTORIAL_START_ZOOM ?? 17.2) : 17.2;
const TUTORIAL_START_LOOK_AHEAD_M = typeof TUNE === 'object'
  ? (TUNE.TUTORIAL_START_LOOK_AHEAD_M ?? 60) : 60;
const TUTORIAL_SIDE_UNITS = Math.max(4, Math.min(15, Math.floor(
  typeof TUNE === 'object' ? (TUNE.TUTORIAL_SIDE_UNITS ?? 8) : 8)));
const TUTORIAL_HERO_TROOPS = 150;
const TUTORIAL_HERO_DUEL_FRONT_M = 205;
const TUTORIAL_HERO_DUEL_HALF_GAP_M = 34;
const TUTORIAL_GUIDE_SEC = 10;
const TUTORIAL_QUICK_KEYS = ['ginseng', 'jerky', 'recruit_book_c', 'mp_potion_s', 'herbal_decoction'];
const TUTORIAL_TYPE_CAT = { inf: 'sword', arc: 'bow', spear: 'spear' };
const TUTORIAL_KINGDOM = 'wu';
/* 2026-08-24 — 국가 카드에서 고른 네 진영 모두 첫 출정을 열기 위해
 * 서로 마주보는 두 쌍으로 정했다. 전투 흐름은 이 표의 상대·국가 값만 읽는다. */
const TUTORIAL_BATTLES = {
  wu:  { target: '잠실동',   enemy: 'shu' },
  shu: { target: '압구정동', enemy: 'wu' },
  wei: { target: '대치동',   enemy: 'jin' },
  jin: { target: '반포동',   enemy: 'wei' },
};
const TUTORIAL_ATTACK_ARC = [-105, -88, -70, -52, -35, -18, 2, 20, 39, 58, 76, 94, 112];
const TUTORIAL_DEFEND_ARC = [-118, -92, -73, -48, -27, -7, 16, 34, 55, 79, 103, 125, -58, 68];
/* 2026-08-24 — 공성 대사의 세 화자를 압구정 인물 대장과 같은 이름으로 맞춘다.
 * 2026-08-25 — 같은 얼굴이 세 번 나오지 않도록 화자마다 그림과 배치 키를 준다. */
const TUTORIAL_SIEGE_MESSAGES = Object.freeze([
  Object.freeze({ trigger: 'start', speaker: '추매장군 포모(怖慕)', text: '공포에 물러나지 마라!',
    art: 'img/ui/tutorial/tutorial_siege_message_sample.png', artKey: 'po' }),
  Object.freeze({ trigger: 'engaged', speaker: '청약장군 국평(國坪)', text: '나의 대규모 공급을 받으시오!',
    art: 'img/ui/general/jam_ge.webp', artKey: 'guk' }),
  Object.freeze({ trigger: 'half-hp', speaker: '국장도사 고숙피(高宿疲)', text: '내 수급을 받으시오!',
    art: 'img/ui/tutorial/sample2.png', artKey: 'go' }),
]);

let tutorialState = null;
let tutorialPickKingdom = TUTORIAL_KINGDOM;
let tutorialPickType = null;
let tutorialSelectedStartType = 'inf';
let tutorialSkipLayoutWatching = false;
let tutorialSkipLayoutObserver = null;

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
function tutorialRetreatReady(elapsed) { return elapsed >= TUTORIAL_RETREAT_SEC; }
/* 2026-08-24(2차) — **정보창이 맨 아래, 건너뛰기가 그 위**다(사용자 지시로 순서를 뒤집었다).
 * 옛 판은 반대여서 읽을 글이 버튼 높이만큼 떠 있었다.
 * 정보창은 글자 수에 따라 한 줄~세 줄로 키가 변하므로, 위에 서는 쪽이 그 키를 읽어 비켜야 한다. */
function tutorialSkipBottomPx(guideTop, viewportH, gap = 8) {
  const h = Number(viewportH) || 0;
  const t = Number(guideTop);
  if (!Number.isFinite(t) || t <= 0) return null;   // null = CSS 기본 바닥에 맡긴다
  return Math.max(14, Math.ceil(h - t + gap));
}
function tutorialPositionSkip() {
  const guide = document.getElementById('tutorial-guide');
  const skip = document.getElementById('tutorial-battle-skip');
  if (!skip) return;
  /* 정보창이 없거나 숨었으면 변수를 지워 CSS 의 하단 더미 바닥(--tutorial-stack-bottom)에 맡긴다.
   * 0px 같은 값을 억지로 넣으면 좁은 화면에서 빠른칸에 깔린다. */
  if (!guide || guide.classList.contains('hidden')) {
    skip.style.removeProperty('--tutorial-skip-bottom');
    return;
  }
  const px = tutorialSkipBottomPx(guide.getBoundingClientRect().top, window.innerHeight);
  if (px == null) skip.style.removeProperty('--tutorial-skip-bottom');
  else skip.style.setProperty('--tutorial-skip-bottom', `${px}px`);
}
/* 2026-08-25 — 화면 폭과 안내문 높이가 바뀌어도 건너뛰기가 정보창 위에 머물도록 다시 잰다. */
function tutorialWatchSkipLayout() {
  if (!tutorialSkipLayoutWatching) {
    window.addEventListener('resize', tutorialPositionSkip, { passive: true });
    tutorialSkipLayoutWatching = true;
  }
  const guide = document.getElementById('tutorial-guide');
  if (!tutorialSkipLayoutObserver && guide && typeof ResizeObserver === 'function') {
    tutorialSkipLayoutObserver = new ResizeObserver(tutorialPositionSkip);
    tutorialSkipLayoutObserver.observe(guide);
  }
}
function tutorialStopSkipLayoutWatch() {
  if (tutorialSkipLayoutWatching) {
    window.removeEventListener('resize', tutorialPositionSkip);
    tutorialSkipLayoutWatching = false;
  }
  if (tutorialSkipLayoutObserver) {
    tutorialSkipLayoutObserver.disconnect();
    tutorialSkipLayoutObserver = null;
  }
}
function tutorialModeActive() { return !!(tutorialState && tutorialState.active); }
function tutorialAiPairAllowed(a, b) {
  if (!tutorialModeActive() || !tutorialState.enemyHero || tutorialState.enemyHero.tutorialObjectiveEngaged) return true;
  if (a !== tutorialState.enemyHero && b !== tutorialState.enemyHero) return true;
  const duelAlly = tutorialState.guideEnemyAlly;
  return !!(duelAlly && ((a === tutorialState.enemyHero && b === duelAlly)
    || (b === tutorialState.enemyHero && a === duelAlly)));
}
function tutorialSiegeMessageActive() {
  return !!(tutorialModeActive() && tutorialState.phase === 'battle' && tutorialState.siegeMessageOpen);
}
function tutorialHideSiegeMessage() {
  const overlay = document.getElementById('tutorial-siege-message');
  if (overlay) {
    overlay.classList.add('hidden');
    overlay.setAttribute('aria-hidden', 'true');
  }
  if (tutorialState) tutorialState.siegeMessageOpen = false;
}
function tutorialShowSiegeMessage(message) {
  if (!message || !tutorialModeActive() || tutorialState.phase !== 'battle') return false;
  const overlay = document.getElementById('tutorial-siege-message');
  if (!overlay) return false;
  /* 2026-08-25 — 화자마다 그림과 글상자 배치를 함께 바꾼다. */
  const art = overlay.querySelector('.tutorial-siege-message-art');
  if (art && message.art) art.src = message.art;
  const panel = overlay.querySelector('.tutorial-siege-message-panel');
  if (panel) {
    panel.classList.remove('art-po', 'art-guk', 'art-go');
    panel.classList.add('art-' + (message.artKey || 'po'));
  }
  document.getElementById('tutorial-siege-message-speaker').textContent = message.speaker;
  document.getElementById('tutorial-siege-message-text').textContent = message.text;
  tutorialState.siegeMessageOpen = true;
  overlay.setAttribute('aria-hidden', 'false');
  overlay.classList.remove('hidden');
  const next = document.getElementById('tutorial-siege-message-next');
  if (next && typeof next.focus === 'function') next.focus({ preventScroll: true });
  return true;
}
function tutorialSiegeMessageReady(index, state = tutorialState) {
  if (!state) return false;
  if (index === 0) return (Number(state.elapsed) || 0) >= TUTORIAL_SIEGE_MESSAGE_DELAY_REAL_SEC;
  if (state.pendingRetreatReason) return true;
  const hero = state.enemyHero;
  if (index === 1) return !!(hero && hero.tutorialObjectiveEngaged);
  if (index === 2) {
    const troops = Number(hero && hero.troops);
    const maxTroops = Number(hero && hero.maxTroops);
    return maxTroops > 0 && troops <= maxTroops * 0.5;
  }
  return false;
}
function tutorialMaybeShowSiegeMessage() {
  if (!tutorialModeActive() || tutorialState.phase !== 'battle' || tutorialState.siegeMessageOpen) return false;
  const index = tutorialState.siegeMessageIndex || 0;
  const message = TUTORIAL_SIEGE_MESSAGES[index];
  if (!message || !tutorialSiegeMessageReady(index)) return false;
  tutorialState.siegeMessageIndex = index + 1;
  return tutorialShowSiegeMessage(message);
}
/* 튜토리얼 공성은 두 지정국만 싸우는 조작·전투 설명판이다. 비동기 생성이 늦게 끝나
 * 제3국 부대가 enemies에 들어와도 전투 시작점과 튜토리얼 AI 양쪽에서 제외한다. */
function tutorialBattleParticipant(s) {
  if (!tutorialModeActive()) return true;
  if (!s) return false;
  if (s === player) return true;
  return !!(s.tutorialUnit
    && (s.kingdom === tutorialState.kingdom || s.kingdom === tutorialState.enemyKingdom));
}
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
  document.getElementById('tutorial-skip-btn').addEventListener('click', async () => {
    /* 2026-08-26 — 훈련을 건너뛴 사람도 조작 안내 없이 본게임에 떨어지지 않게 한다. */
    if (typeof showControlsGuideBeforeTutorial === 'function') await showControlsGuideBeforeTutorial();
    tutorialMarkDone(null);
    tutorialShowAddress();
  });
  document.getElementById('tutorial-battle-skip').addEventListener('click', () => tutorialSkipBattle());
  document.getElementById('tutorial-siege-message-next').addEventListener('click', tutorialHideSiegeMessage);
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

async function tutorialBeginPicked() {
  if (!tutorialPickKingdom || !tutorialPickType) return;
  tutorialSetStartType(tutorialPickType);
  const begin = document.getElementById('tutorial-begin-btn');
  if (begin) begin.disabled = true;
  try {
    /* 2026-08-24 — 인트로가 지도를 기다리지 않고 먼저 뜨므로 빠르게 누른 출정도
     * 지도 레이어·거점 초기화가 끝난 뒤 시작한다. load 이벤트만 기다리면 async 레이어가 덜 끝난다. */
    if (typeof waitForAppMapReady === 'function') await waitForAppMapReady();
    const cfg = tutorialBattleConfig(tutorialPickKingdom);
    if (!cfg || !KINGDOMS[cfg.enemy] || !CAPITAL_POS[KINGDOMS[cfg.enemy].capital]) return;
    /* 2026-08-26 — 조작 카드를 닫는 키가 첫 전투 입력으로 새지 않게 전장 생성 전에 기다린다. */
    if (typeof showControlsGuideBeforeTutorial === 'function') await showControlsGuideBeforeTutorial();
    document.getElementById('tutorial-overlay').classList.add('hidden');
    const target = CAPITAL_POS[KINGDOMS[cfg.enemy].capital].slice();
    const towardHome = bearingBetween(target, CAPITAL_POS[KINGDOMS[tutorialPickKingdom].capital]);
    const pos = offsetPoint(target, 420, towardHome);
    await startGame(`${cfg.target.replace(/동$/, '')}성 전장`, pos, false, null,
      { tutorial: true, kingdom: tutorialPickKingdom, type: tutorialPickType });
  } finally {
    if (begin) begin.disabled = false;
  }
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
function tutorialCaptureFormationPos(index, count) {
  const arc = count > 1 ? -58 + (116 * index / (count - 1)) : 0;
  return tutorialSiegePos(tutorialState.target, tutorialState.homeBearing, 95 + (index % 2) * 28, arc);
}
function tutorialSiegeSector(arcOffset) {
  return arcOffset < -36 ? -1 : arcOffset > 36 ? 1 : 0;
}
function tutorialLayoutSample(arcs, radii, count) {
  const limit = Math.min(arcs.length, radii.length);
  const n = Math.max(0, Math.min(limit, Math.floor(count)));
  if (!n) return [];
  if (n === 1) {
    const index = Math.floor((limit - 1) / 2);
    return [{ arc: arcs[index], radius: radii[index] }];
  }
  return Array.from({ length: n }, (_, i) => {
    const index = Math.round(i * (limit - 1) / (n - 1));
    return { arc: arcs[index], radius: radii[index] };
  });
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
    siegeMessageIndex: 0, siegeMessageOpen: false, pendingRetreatReason: null,
    captureMarker: null, summaryIndex: 0, previousTargetOwner: guFaction(cfg.target),
  };
  tutorialHideSiegeMessage();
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
  potionBag = { herbal_decoction: 2, mp_potion_s: 1 };
  if (typeof addPotion !== 'function' || addPotion('recruit_book_c', 3) < 1) potionBag.recruit_book_c = 3;
  quickBar = new Array(QUICK_SLOTS).fill(null);
  TUTORIAL_QUICK_KEYS.slice(0, QUICK_ITEM_KEYS.length).forEach((key, i) => {
    if (TIMED_ITEMS[key]) quickBar[(typeof QUICK_ITEM_START === 'number' ? QUICK_ITEM_START : 4) + i] = key;
  });
  const weapons = tutorialWeaponIds(options.type);
  bag = {};
  if (weapons[0] && ITEM_BY_ID[weapons[0]]) player.equipItem(ITEM_BY_ID[weapons[0]]);
  for (const id of weapons.slice(1)) bag[id] = 1;

  const allyLineCount = TUTORIAL_SIDE_UNITS - 2;
  const enemyLineCount = TUTORIAL_SIDE_UNITS - 1;
  const allyTypes = [], enemyTypes = [];
  for (let i = 0; i < allyLineCount; i++) allyTypes.push(rand(['inf', 'arc', 'spear']));
  for (let i = 0; i < enemyLineCount; i++) enemyTypes.push(rand(['inf', 'arc', 'spear']));
  const allied = [], foes = [];
  // 공격군은 잠실성 서쪽을 중심으로 약 217도 반원을 만들고, 수비군은 성 안팎에 불규칙하게 선다.
  // 양측의 각도·반경을 다르게 둬 같은 횡선의 1:1 대진으로 수렴하지 않게 한다.
  const attackRadius = [305, 278, 326, 292, 255, 314, 272, 330, 286, 310, 265, 322, 296];
  const defendRadius = [128, 82, 154, 104, 176, 72, 142, 96, 164, 118, 78, 148, 112, 186];
  const attackLayout = tutorialLayoutSample(TUTORIAL_ATTACK_ARC, attackRadius, allyLineCount);
  const defendLayout = tutorialLayoutSample(TUTORIAL_DEFEND_ARC, defendRadius, enemyLineCount);
  for (let i = 0; i < attackLayout.length; i++) {
    const layout = attackLayout[i];
    const unit = tutorialCreateUnit(options.kingdom, allyTypes[i],
      tutorialSiegePos(target, homeBearing, layout.radius, layout.arc),
      `아${i + 1}`, RANKS[0].troops, false);
    unit.tutorialSector = tutorialSiegeSector(layout.arc);
    unit.sageAtk = 1.08;
    unit.sageDef = 1.08;
    allied.push(unit);
  }
  // 2026-08-20: 영웅 결투를 공격군 앞 전선으로 당겨 시작 화면에서 바로 보이고 공격 지정 거리 안에 둔다.
  const heroDuelCenter = offsetPoint(target, TUTORIAL_HERO_DUEL_FRONT_M, homeBearing);
  const allyHero = tutorialCreateUnit(options.kingdom, 'hero',
    offsetPoint(heroDuelCenter, TUTORIAL_HERO_DUEL_HALF_GAP_M, homeBearing - 90),
    heroFullName(options.kingdom, 0), TUTORIAL_HERO_TROOPS, true);
  allyHero.tutorialSector = 0;
  allyHero.sageAtk = 1.08;
  allyHero.sageDef = 1.08;
  allied.push(allyHero);
  for (let i = 0; i < defendLayout.length; i++) {
    const layout = defendLayout[i];
    const unit = tutorialCreateUnit(cfg.enemy, enemyTypes[i],
      tutorialSiegePos(target, homeBearing, layout.radius, layout.arc),
      `적${i + 1}`, RANKS[0].troops, false);
    unit.tutorialSector = tutorialSiegeSector(layout.arc);
    foes.push(unit);
  }
  const enemyHero = tutorialCreateUnit(cfg.enemy, 'hero',
    offsetPoint(heroDuelCenter, TUTORIAL_HERO_DUEL_HALF_GAP_M, homeBearing + 90),
    heroFullName(cfg.enemy, 0), TUTORIAL_HERO_TROOPS, true);
  enemyHero.tutorialSector = 0;
  enemyHero.tutorialObjective = true;
  // 2026-08-20: 공성 목표 처치 사슬이 끊기지 않게 자동 패주 없이 끝까지 싸운다.
  enemyHero.tutorialNoAutoRetreat = true;
  enemyHero.el.classList.add('tutorial-objective');
  foes.push(enemyHero);
  tutorialState.enemyHero = enemyHero;
  tutorialState.enemyInitial = foes.reduce((sum, s) => sum + s.troops, 0);

  // 2026-08-20: 목표 영웅은 아군 영웅과 전면 결투 중인 상태로 보여 플레이어가 즉시 협공하게 한다.
  tutorialState.guideEnemy = enemyHero;
  tutorialState.guideEnemyAlly = allyHero;
  startBattle(allyHero, enemyHero);
  const openingPairs = [[0, 1], [2, 3], [4, 5]]
    .filter(([ai, fi]) => allied[ai] && foes[fi]);
  for (const [ai, fi] of openingPairs) startBattle(allied[ai], foes[fi]);
  const sage1 = tutorialCreateSage(options.kingdom, 0, tutorialSiegePos(target, homeBearing, 355, -18), sageName(options.kingdom, 0));
  const sage2 = tutorialCreateSage(options.kingdom, 1, tutorialSiegePos(target, homeBearing, 338, 55), sageName(options.kingdom, 1));
  tutorialState.sages.push(sage1, sage2);

  // 2026-08-20: 성 중심 대신 주인공 쪽을 잡아 첫 화면에서 조작 캐릭터를 바로 식별하게 한다.
  map.flyTo({
    center: offsetPoint(player.pos, TUTORIAL_START_LOOK_AHEAD_M, bearingBetween(player.pos, target)),
    zoom: TUTORIAL_START_ZOOM, pitch: 45, duration: 1600,
  });
  document.getElementById('tutorial-battle-skip').classList.remove('hidden');
  tutorialPositionSkip();
  document.getElementById('save-btn').disabled = true;
  document.getElementById('hud-addr').textContent = `${cfg.target.replace(/동$/, '')}성 전투`;
  document.querySelectorAll('.speed-btn').forEach(b => { b.disabled = +b.dataset.s !== 1; });
  setSpeed(1);
  tutorialStartGuide();
  renderQuick(); renderInventory(); updateHUD();
  log(`⚔️ 첫 출정 — 아군 ${TUTORIAL_SIDE_UNITS}부대와 적군 ${TUTORIAL_SIDE_UNITS}부대가 ${cfg.target.replace(/동$/, '')}성 앞에서 교전 중입니다`, 't-win');
  log('✨ 초진의 기세 — 튜토리얼 동안 공격력·방어력 +30%, 병력 10명 아래로 감소하지 않습니다', 't-win');
}

const TUTORIAL_GUIDES = [
  { id: 'attack', title: '공성 목표', text: '붉은 표시의 적 영웅을 공격하세요.', enemy: true, objective: true },
  { id: 'ginseng', title: 'Q · 인삼', text: '인삼을 먹으면 한동안 이동이 훨씬 빨라집니다. E 육포는 같은 방식으로 공격이 빨라집니다.', quick: 0 },
  { id: 'heal', title: 'R · 모병책', text: '병력이 줄면 R — 빠진 병력 일부를 그 자리에서 바로 다시 모읍니다.', quick: 2, needsInjury: true },
  { id: 'bag', title: '가방', text: '부대 탭을 열면 장비와 물약을 관리할 수 있습니다.', selector: '.ptab[data-tab="unit"]' },
  { id: 'equip', title: '무기 교체', text: '가방의 무기를 한 번 누르면 설명, 두 번 누르면 장착합니다.', itemTier: 2 },
  { id: 'mp', title: 'T · 공력 물약', text: '공력이 부족하면 T — 물약이 공력을 즉시 채웁니다. 가득 차 있으면 소모되지 않습니다.', quick: 3 },
];

function tutorialClearPulse() {
  document.querySelectorAll('.tutorial-pulse').forEach(el => el.classList.remove('tutorial-pulse'));
  document.querySelectorAll('.tutorial-click-through').forEach(el => el.classList.remove('tutorial-click-through'));
  if (tutorialState) tutorialState.guide = null;
}
function tutorialStartGuide() {
  if (!tutorialModeActive()) return;
  tutorialWatchSkipLayout();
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
  tutorialPositionSkip();
}
function tutorialAdvanceGuide(action, detail) {
  if (!tutorialModeActive() || tutorialState.phase !== 'battle') return;
  const step = TUTORIAL_GUIDES[tutorialState.guideIndex];
  if (!step) return;
  const matches = step.id === action
    || (step.id === 'ginseng' && action === 'quick' && detail === 'ginseng')
    || (step.id === 'heal' && action === 'quick' && detail === 'recruit_book_c')
    || (step.id === 'bag' && action === 'bag')
    || (step.id === 'equip' && action === 'equip')
    || (step.id === 'mp' && action === 'quick' && detail === 'mp_potion_s');
  if (!matches) return;
  tutorialNextGuide();
}
function tutorialNextGuide() {
  tutorialState.guideIndex++;
  if (tutorialState.guideIndex >= TUTORIAL_GUIDES.length) {
    tutorialClearPulse();
    document.getElementById('tutorial-guide').classList.add('hidden');
    tutorialPositionSkip();
    tutorialStopSkipLayoutWatch();
    return;
  }
  tutorialShowGuide(TUTORIAL_GUIDES[tutorialState.guideIndex]);
}
function tutorialNoteAttack(enemy) {
  if (!tutorialModeActive() || enemy !== tutorialState.enemyHero) return;
  enemy.tutorialObjectiveEngaged = true;
  document.getElementById('tutorial-guide-text').textContent = '적 영웅을 쓰러뜨리면 적군이 후퇴한 뒤 성을 점령합니다.';
  tutorialPositionSkip();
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
  const participants = enemies.filter(s => tutorialBattleParticipant(s));
  const allied = participants.filter(s => s.kingdom === playerKingdom && s.state !== 'dead' && s.state !== 'retreat');
  const foes = participants.filter(s => s.kingdom === tutorialState.enemyKingdom
    && s.state !== 'dead' && s.state !== 'retreat');
  const objectiveLocked = tutorialState.enemyHero && !tutorialState.enemyHero.tutorialObjectiveEngaged;
  const playerFights = battles.filter(b => b.a === player || b.b === player).length;
  for (const s of participants) {
    if (s.state !== 'idle' || inAnyBattle(s)) continue;
    if (objectiveLocked && s === tutorialState.enemyHero) continue;
    let targets = s.kingdom === playerKingdom ? foes : allied.slice();
    if (objectiveLocked && s.kingdom === playerKingdom) targets = targets.filter(t => t !== tutorialState.enemyHero);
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
  const allied = enemies.filter(x => tutorialBattleParticipant(x)
    && x.kingdom === playerKingdom && x.state !== 'dead' && x.state !== 'retreat');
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
  if (tutorialState.phase === 'battle' && tutorialState.enemyHero
      && (tutorialState.enemyHero.state === 'dead'
        || tutorialState.enemyHero.state === 'retreat'
        || tutorialState.enemyHero.troops <= 0)) {
    tutorialFinishAtEnemyHero();
    return;
  }
  if (tutorialMaybeShowSiegeMessage()) return;
  // 프레임 지연이나 퇴각 경로 문제로도 90초를 넘기지 않는다. 요약 카드 열림이 시간 계약의 끝이다.
  if (tutorialState.elapsed >= TUTORIAL_MAX_SEC && tutorialState.phase === 'battle') {
    tutorialQueueRetreat('time-limit');
    return;
  }
  if (tutorialState.phase === 'battle') {
    tutorialTickRetreatingUnits(gdt);
    tutorialTickArmies(gdt);
    tutorialPressBattles(gdt);
    for (const s of tutorialState.sages) tutorialHealSage(s, gdt);
    const step = TUTORIAL_GUIDES[tutorialState.guideIndex];
    if (step && (!step.objective
        || (tutorialState.enemyHero && tutorialState.enemyHero.tutorialObjectiveEngaged))) {
      // 부상 안내는 실제 부상자가 생길 때까지 기다리되, 전체 전투는 절대 멈추지 않는다.
      if (!step.needsInjury || player.injured >= 1) tutorialState.guideElapsed += dt;
      if (tutorialState.guideElapsed >= TUTORIAL_GUIDE_SEC) tutorialNextGuide();
    }
    const activeEnemies = enemies.filter(s => s.kingdom === tutorialState.enemyKingdom
      && s.state !== 'dead' && s.state !== 'retreat').length;
    if (tutorialShouldRetreat(tutorialState.elapsed, activeEnemies)) {
      tutorialQueueRetreat(activeEnemies <= 0 ? 'enemy-cleared' : 'time-limit');
    }
  } else if (tutorialState.phase === 'retreat') {
    const foes = enemies.filter(s => s.kingdom === tutorialState.enemyKingdom && s.state !== 'dead');
    for (const s of foes) {
      if (tutorialMoveActor(s, s.tutorialRetreatTo, BASE_SPEED * 3.2 * gdt)) tutorialVanishUnit(s, '공성전 퇴각');
    }
    const allied = enemies.filter(s => s.kingdom === playerKingdom && s.state === 'idle');
    for (const s of allied) {
      if (s.tutorialCaptureTo) tutorialMoveActor(s, s.tutorialCaptureTo, BASE_SPEED * 3.2 * gdt);
    }
    if (tutorialRetreatReady(tutorialState.phaseElapsed)) tutorialBeginCapture();
  } else if (tutorialState.phase === 'capture') {
    tutorialTickRetreatingUnits(gdt);
    if (tutorialState.phaseElapsed >= TUTORIAL_CAPTURE_SEC) tutorialShowSummary();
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
  tutorialHideSiegeMessage();
  tutorialState.phase = 'retreat'; tutorialState.phaseElapsed = 0;
  tutorialState.retreatReason = reason || 'time-limit';
  tutorialEmitEvent(reason === 'time-limit' ? 'tutorial-final-retreat' : 'tutorial-enemy-cleared');
  tutorialClearPulse();
  document.getElementById('tutorial-guide').classList.add('hidden');
  tutorialPositionSkip();
  tutorialStopSkipLayoutWatch();
  const foes = enemies.filter(s => s.kingdom === tutorialState.enemyKingdom && s.state !== 'dead');
  for (const s of foes) {
    endBattlesOf(s); s.path = null; s.state = 'retreat'; s.el.classList.add('retreating');
    s.tutorialRetreatTo = offsetPoint(s.pos, 950, tutorialState.enemyBearing + (Math.random() * 22 - 11));
  }
  const allied = enemies.filter(x => x.kingdom === playerKingdom && x.state !== 'dead');
  allied.forEach((s, index) => {
    endBattlesOf(s);
    s.state = 'idle';
    s.tutorialCaptureTo = tutorialCaptureFormationPos(index, allied.length);
  });
  if (player) {
    endBattlesOf(player); player.attackTarget = null; player.stop(); player.state = 'idle';
  }
  clearTargetRing();
  const banner = document.getElementById('tutorial-victory');
  banner.textContent = '적군이 퇴각합니다'; banner.classList.remove('hidden');
  setTimeout(() => banner.classList.add('hidden'), 3500);
  log('🏳 적군이 전열을 무너뜨리고 성 뒤로 퇴각합니다', 't-win');
}
function tutorialFinishQueuedRetreat() {
  if (!tutorialModeActive() || tutorialState.phase !== 'battle'
      || tutorialState.siegeMessageOpen
      || tutorialState.siegeMessageIndex < TUTORIAL_SIEGE_MESSAGES.length) return false;
  const reason = tutorialState.pendingRetreatReason;
  if (!reason) return false;
  tutorialState.pendingRetreatReason = null;
  if (reason === 'enemy-hero') tutorialEmitEvent('tutorial-enemy-hero-defeated');
  tutorialBeginRetreat(reason);
  return true;
}
function tutorialQueueRetreat(reason) {
  if (!tutorialModeActive() || tutorialState.phase !== 'battle') return false;
  if (!tutorialState.pendingRetreatReason || reason === 'enemy-hero') {
    tutorialState.pendingRetreatReason = reason || 'time-limit';
  }
  if (tutorialMaybeShowSiegeMessage()) return true;
  return tutorialFinishQueuedRetreat();
}
function tutorialFinishAtEnemyHero() {
  if (!tutorialModeActive() || tutorialState.phase !== 'battle') return;
  tutorialQueueRetreat('enemy-hero');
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
  if (typeof updateCapitalLabels === 'function') updateCapitalLabels();
  document.getElementById('hud-addr').textContent = `${tutorialState.targetName.replace(/동$/, '')}성 점령`;
  const el = document.createElement('div'); el.className = 'tutorial-capture-marker'; el.textContent = '🏯';
  tutorialState.captureMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(tutorialState.target).addTo(map);
  const banner = document.getElementById('tutorial-victory');
  banner.textContent = `📈 신고가 갱신! — ${tutorialState.targetName.replace(/동$/, '')}성 입성`;
  banner.classList.remove('hidden');
  log(`📈 ${tutorialState.targetName.replace(/동$/, '')}성 신고가 갱신 — 입성했습니다!`, 't-win');
  tutorialMarkDone(tutorialState.type);
}

const TUTORIAL_SUMMARY_CARDS = [
  { id: 'tutorial-territory', title: '영토와 성',
    text: '성을 점령하면 그 동네가 내 땅이 됩니다. 땅이 넓어질수록 순위가 올라갑니다.' },
  { id: 'tutorial-assist', title: '이동·전투·협공',
    text: (typeof wasdMode === 'function' && wasdMode())
      ? 'W A S D 로 움직이고 Shift 로 달립니다. 좌클릭하면 앞쪽의 적이 한꺼번에 맞습니다. 아군 곁으로 적을 끌어오면 같이 싸워 줍니다.'
      : '지도를 눌러 이동하고 적을 눌러 공격합니다. 아군 곁으로 적을 끌어오면 같이 싸워 줍니다.' },
  { id: 'tutorial-items', title: '아이템·상점·장비',
    text: '가방에서 장비를 두 번 누르면 입습니다. 소모품은 아래 빠른칸으로 끌어 놓고 Q E R T 로 씁니다. 숫자 1 2 3 4 는 스킬입니다.' },
  { id: 'tutorial-save', title: '저장과 목표',
    text: '메뉴에서 저장할 수 있습니다. 성을 하나씩 늘려 강남 네 나라 가운데 1등이 되세요.' },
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
  tutorialHideSiegeMessage();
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
  tutorialStopSkipLayoutWatch();
  tutorialHideSiegeMessage();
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
  tutorialHideSiegeMessage();
  document.getElementById('tutorial-guide').classList.add('hidden');
  tutorialPositionSkip();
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
  document.body.classList.remove('tutorial-mode');
  document.querySelectorAll('.speed-btn').forEach(b => { b.disabled = false; });
  document.getElementById('save-btn').disabled = false;
  tutorialState.active = false;
  tutorialShowAddress();
}
