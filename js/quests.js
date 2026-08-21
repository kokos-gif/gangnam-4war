/* ===================================================================
 * 강남 4국 대장전 — quests.js : 15분 밈 투어 체크리스트
 *
 * 새 행동을 만들지 않고 점령·구매·연구·사냥·축복·이동의 기존 성공 지점만 기록한다.
 * 진행은 데모 세션 전용이며 저장본에는 넣지 않는다.
 * =================================================================== */
'use strict';

const QUEST_TOUR_OBJECTIVES = [
  '첫 동 물건 잡기',
  '장터에서 무기 매수',
  '학당 연구 상장',
  '표시 물량 전량 정리',
  '거사에게 회복·호재 받기',
  '적 주요거점 함락',
];
const QUEST_TOUR_EVENTS = ['capture', 'weapon', 'academy', 'contract', 'sage', 'siege'];
const QUEST_TOUR_REWARD_KEYS = [
  'QUEST_TOUR_REWARD_CAPTURE', 'QUEST_TOUR_REWARD_WEAPON', 'QUEST_TOUR_REWARD_ACADEMY',
  'QUEST_TOUR_REWARD_CONTRACT', 'QUEST_TOUR_REWARD_SAGE', 'QUEST_TOUR_REWARD_SIEGE',
];

const questTourState = {
  active: false,
  step: 0,
  completed: Array(QUEST_TOUR_OBJECTIVES.length).fill(false),
  contractId: 0,
  contractDefeated: 0,
  contractMembers: new Set(),
  contractMarker: null,
  contractRetryAt: 0,
  serial: 0,
  siegeStarted: false,
  siegeTarget: null,
  siegePhase: 'none',
  siegeDefender: null,
  siegeCaptureAt: 0,
  renderSig: '',
};

function questTourTune(key, dflt) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? dflt) : dflt;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : dflt;
}
function questTourReward(index) {
  return Math.max(0, Math.round(questTourTune(QUEST_TOUR_REWARD_KEYS[index], 0)));
}
function questTourRankReady() {
  return !!(player && typeof RANKS !== 'undefined'
    && player.rankIdx >= RANKS.length - 1);
}
function questTourCanSiege() {
  return !!(questTourState.active && questTourState.step === 5 && !questTourState.siegeStarted
    && questTourRankReady() && player && player.mounted
    && !(typeof dungeonActive === 'function' && dungeonActive())
    && !['dead', 'retreat', 'ferry'].includes(player.state));
}
function siegeTravelActive() {
  return ['march', 'siege', 'capture'].includes(questTourState.siegePhase);
}
function siegeBgmActive() { return questTourState.siegePhase === 'siege'; }

function questTourBindUI() {
  const btn = document.getElementById('quest-siege-btn');
  if (btn && !btn.dataset.questBound) {
    btn.dataset.questBound = '1';
    btn.addEventListener('click', questTourBeginSiege);
  }
  const close = document.getElementById('siege-ending-close');
  if (close && !close.dataset.questBound) {
    close.dataset.questBound = '1';
    close.addEventListener('click', questTourHideEnding);
  }
}
function questTourRender(force = false) {
  const root = document.getElementById('quest-tour');
  const list = document.getElementById('quest-tour-list');
  const btn = document.getElementById('quest-siege-btn');
  if (!root || !list || !btn) return;
  questTourBindUI();
  const visible = questTourState.active
    && !(typeof tutorialModeActive === 'function' && tutorialModeActive());
  root.classList.toggle('hidden', !visible);
  if (!visible) return;
  const rankReady = questTourRankReady();
  const mounted = !!(player && player.mounted);
  const sig = [questTourState.step, questTourState.completed.join(''), rankReady, mounted,
    questTourState.siegeStarted, questTourState.siegePhase, questTourState.contractDefeated,
    questTourState.contractMembers.size].join('|');
  if (!force && sig === questTourState.renderSig) return;
  questTourState.renderSig = sig;
  list.innerHTML = QUEST_TOUR_OBJECTIVES.map((label, i) => {
    const done = questTourState.completed[i];
    const current = !done && questTourState.step === i;
    const locked = !done && !current;
    const count = i === 3 && current
      ? ` <small>${questTourState.contractDefeated}/${questTourContractGoal()}</small>` : '';
    return `<li class="${done ? 'done' : current ? 'current' : 'locked'}">`
      + `<span>${done ? '✓' : current ? '◆' : '·'}</span>${label}${count}`
      + `<em>+${questTourReward(i)}냥</em></li>`;
  }).join('');
  btn.classList.toggle('hidden', !rankReady);
  btn.disabled = !questTourCanSiege();
  const phaseLabels = { march: '공성 진군 중', siege: '주요거점 교전 중', capture: '점령 확정 중' };
  btn.textContent = phaseLabels[questTourState.siegePhase]
    || (questTourState.siegeStarted ? '주요거점 함락 완료' : '[공성으로 이동]');
  if (questTourState.step < 5) btn.title = '앞선 호재부터 순서대로 완료하세요';
  else if (!rankReady) btn.title = '특임대 달성 뒤 열립니다';
  else if (!mounted) btn.title = '기마훈련소에서 [기마대전진]으로 기병 전직해야 열립니다';
  else btn.title = '가장 가까운 적 주요거점으로 진군해 성을 칩니다';
}

function questTourAward(index) {
  const planned = questTourReward(index);
  let received = planned;
  if (typeof addGold === 'function') received = addGold(planned);
  else if (player) player.gold = (player.gold || 0) + planned;
  if (typeof log === 'function') {
    log(`📋 밈 투어 ${index + 1}/${QUEST_TOUR_OBJECTIVES.length} 완료 — ${QUEST_TOUR_OBJECTIVES[index]} · +${received}냥`, 't-win');
  }
  if (player && typeof floatText === 'function' && typeof map !== 'undefined' && map) {
    floatText(player.pos, `📋 호재 +${received}냥`, true);
  }
}
function questTourComplete(index) {
  if (!questTourState.active || index !== questTourState.step || questTourState.completed[index]) return false;
  questTourState.completed[index] = true;
  questTourState.step = index + 1;
  if (index === 3) questTourClearContract();
  questTourAward(index);
  if (index === 2) questTourEnsureContract(true);
  questTourRender(true);
  if (typeof updateHUD === 'function') updateHUD();
  return true;
}
function questTourEvent(kind) {
  const index = QUEST_TOUR_EVENTS.indexOf(kind);
  return index >= 0 && questTourComplete(index);
}

function questTourContractGoal() {
  return Math.max(1, Math.floor(questTourTune('QUEST_TOUR_CONTRACT_COUNT', 3)));
}
function questTourContractCandidate(mob) {
  const ring = mob && mob.type ? Number(mob.type.spawnRing) : 0;
  const ringMax = Math.max(1, Math.floor(questTourTune('QUEST_TOUR_CONTRACT_RING_MAX', 2)));
  const radius = Math.max(0, questTourTune('QUEST_TOUR_CONTRACT_RADIUS_M', 1800));
  return !!(player && mob && !mob.dead && !mob.isLair && ring >= 1 && ring <= ringMax
    && !mob.continuousRaidId && !mob.questContractId
    && haversine(player.pos, mob.pos) <= radius);
}
function questTourContractPoint() {
  const live = [...questTourState.contractMembers].filter(m => m && !m.dead && Array.isArray(m.pos));
  if (!live.length) return null;
  return live.reduce((p, m) => [p[0] + m.pos[0] / live.length, p[1] + m.pos[1] / live.length], [0, 0]);
}
function questTourRefreshContractMarker() {
  const pos = questTourContractPoint();
  if (!pos) {
    if (questTourState.contractMarker) questTourState.contractMarker.remove();
    questTourState.contractMarker = null;
    return;
  }
  if (typeof maplibregl === 'undefined' || typeof map === 'undefined' || !map) return;
  if (!questTourState.contractMarker) {
    const el = document.createElement('div');
    el.className = 'quest-contract-marker';
    el.style.setProperty('--quest-contract-size', `${Math.max(1, questTourTune('QUEST_TOUR_MARKER_SIZE_PX', 52))}px`);
    el.style.setProperty('--quest-contract-pulse', `${Math.max(1, questTourTune('QUEST_TOUR_MARKER_PULSE_MS', 900))}ms`);
    // MapLibre가 위치 transform을 쓰는 루트는 정지시키고, 맥박 연출은 내부 래퍼만 담당한다.
    el.innerHTML = '<div class="quest-contract-inner"><b>📋</b><span>표시 물량 <i class="quest-contract-count"></i></span></div>';
    questTourState.contractMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat(pos).addTo(map);
  } else {
    questTourState.contractMarker.setLngLat(pos);
  }
  const root = questTourState.contractMarker.getElement && questTourState.contractMarker.getElement();
  const count = root && root.querySelector('.quest-contract-count');
  if (count) count.textContent = String(Math.max(0, questTourContractGoal() - questTourState.contractDefeated));
}
function questTourUnmarkMob(mob) {
  if (!mob) return;
  mob.questContractId = 0;
  if (mob.el) mob.el.classList.remove('quest-contract-mob');
}
function questTourClearContract() {
  for (const mob of questTourState.contractMembers) questTourUnmarkMob(mob);
  questTourState.contractMembers.clear();
  questTourState.contractId = 0;
  if (questTourState.contractMarker) questTourState.contractMarker.remove();
  questTourState.contractMarker = null;
}
function questTourEnsureContract(force = false) {
  if (!questTourState.active || questTourState.step !== 3 || !player || typeof mobs === 'undefined') return false;
  if (!force && gameTime < questTourState.contractRetryAt) return false;
  questTourState.contractRetryAt = gameTime
    + Math.max(0, questTourTune('QUEST_TOUR_CONTRACT_RETRY_SEC', 2));
  const need = Math.max(0, questTourContractGoal() - questTourState.contractDefeated
    - questTourState.contractMembers.size);
  if (!need) { questTourRefreshContractMarker(); return true; }
  if (!questTourState.contractId) questTourState.contractId = ++questTourState.serial;
  const picked = mobs.filter(questTourContractCandidate)
    .sort((a, b) => haversine(player.pos, a.pos) - haversine(player.pos, b.pos))
    .slice(0, need);
  for (const mob of picked) {
    mob.questContractId = questTourState.contractId;
    mob.el.classList.add('quest-contract-mob');
    questTourState.contractMembers.add(mob);
  }
  questTourRefreshContractMarker();
  questTourRender();
  return picked.length > 0;
}
function questTourMobDefeated(mob) {
  if (!mob || !questTourState.contractMembers.has(mob) || questTourState.step !== 3) return false;
  questTourState.contractMembers.delete(mob);
  questTourUnmarkMob(mob);
  questTourState.contractDefeated++;
  if (questTourState.contractDefeated >= questTourContractGoal()) questTourEvent('contract');
  else questTourEnsureContract(true);
  questTourRender(true);
  return true;
}
function questTourMobRemoved(mob) {
  if (!mob || !questTourState.contractMembers.has(mob)) return false;
  questTourState.contractMembers.delete(mob);
  questTourUnmarkMob(mob);
  questTourState.contractRetryAt = gameTime;
  questTourRefreshContractMarker();
  questTourRender(true);
  return true;
}

function questTourNearestEnemyCapital(from = player && player.pos) {
  if (!Array.isArray(from) || typeof KINGDOMS === 'undefined' || typeof CAPITAL_POS === 'undefined') return null;
  const candidates = Object.entries(KINGDOMS).filter(([k, info]) => k !== 'neutral' && k !== playerKingdom
      && info && info.capital && Array.isArray(CAPITAL_POS[info.capital]))
    .map(([k, info]) => ({ kingdom: k, capital: info.capital, pos: CAPITAL_POS[info.capital].slice(),
      owner: typeof guOwner === 'object' ? guOwner[info.capital] : k }))
    .filter(x => x.owner !== playerKingdom)
    .sort((a, b) => haversine(from, a.pos) - haversine(from, b.pos));
  return candidates[0] || null;
}
function questTourBeginSiege() {
  if (!questTourCanSiege()) return false;
  const target = questTourNearestEnemyCapital();
  if (!target) {
    if (typeof log === 'function') log('🏯 진군할 적 주요거점이 없습니다', 't-info');
    return false;
  }
  questTourState.siegeStarted = true;
  questTourState.siegeTarget = target;
  questTourState.siegePhase = 'march';
  if (typeof commandMove === 'function') commandMove(target.pos.slice(), '🏯');
  if (typeof log === 'function') {
    log(`🏯 공성 진군 — ${target.capital.replace(/동$/, '')}성 목표 지정! 성 가까이 가면 공격을 시작합니다`, 't-siege');
  }
  questTourRender(true);
  return true;
}

function questTourBeginAssault() {
  const t = questTourState.siegeTarget;
  if (!t || questTourState.siegePhase !== 'march') return false;
  questTourState.siegePhase = 'siege';
  const hp = Math.max(1, Math.round(questTourTune('SIEGE_FINAL_HP', 320)));
  const d = new Squad('enemy', 'inf', t.pos.slice(),
    `${t.capital.replace(/동$/, '')}성 수비군`, hp, t.kingdom);
  d.garrison = t.capital;
  d.cityDefender = t.capital;
  d.revealed = true;
  d.renderChar();
  enemies.push(d);
  cityDefenders[t.capital] = d;
  questTourState.siegeDefender = d;
  const hero = typeof heroes === 'object' ? heroes[t.kingdom] : null;
  if (hero && hero.state !== 'dead' && typeof hero.moveTo === 'function') hero.moveTo(t.pos.slice(), 1);
  const castle = `${t.capital.replace(/동$/, '')}성`;
  if (typeof floatText === 'function') floatText(t.pos, `⚔️ ${castle} 공성 개시!`, false);
  if (typeof log === 'function') log(`⚔️ ${castle} 공성 개시! 수비군 ${hp}명이 성문을 지킵니다`, 't-siege');
  if (typeof commandAttack === 'function') commandAttack(d);
  questTourRender(true);
  return true;
}

function questTourSiegeVictoryReady() {
  const d = questTourState.siegeDefender;
  if (d && d.state !== 'dead' && d.troops > 0) return false;
  if (questTourTune('SIEGE_REQUIRE_HERO', 0) < 1) return true;
  const t = questTourState.siegeTarget;
  const hero = t && typeof heroes === 'object' ? heroes[t.kingdom] : null;
  return !hero || hero.state === 'dead' || hero.troops <= 0;
}

function questTourBeginCapture() {
  const t = questTourState.siegeTarget;
  if (!t || questTourState.siegePhase !== 'siege') return false;
  questTourState.siegePhase = 'capture';
  questTourState.siegeCaptureAt = gameTime + Math.max(0, questTourTune('SIEGE_CAPTURE_SEC', 5));
  const radius = Math.max(50, questTourTune('SIEGE_ARRIVE_M', 260));
  const nearby = typeof enemies !== 'undefined' && Array.isArray(enemies) ? enemies : [];
  for (const enemy of nearby) {
    if (enemy && enemy.state !== 'dead' && enemy.state !== 'retreat'
        && Array.isArray(enemy.pos) && haversine(enemy.pos, t.pos) <= radius
        && typeof enemy.startRetreat === 'function') enemy.startRetreat();
  }
  const castle = `${t.capital.replace(/동$/, '')}성`;
  if (typeof floatText === 'function') floatText(t.pos, `🏯 ${castle} 함락!`, true);
  if (typeof log === 'function') log(`🏯 ${castle} 함락! 적군이 물러납니다`, 't-win');
  questTourRender(true);
  return true;
}

function questTourShowEnding() {
  const t = questTourState.siegeTarget;
  if (!t) return false;
  questTourState.siegePhase = 'ending';
  const castle = `${t.capital.replace(/동$/, '')}성`;
  const root = document.getElementById('siege-ending');
  const title = document.getElementById('siege-ending-title');
  const card = document.getElementById('siege-ending-card');
  if (title) title.textContent = `${castle} 함락 — 강남 4국 대장전`;
  if (card) card.textContent = '정규대에서 시작해 특임대로 올라서고, 장비를 갖추고, 기병으로 전직해 적의 주요거점을 함락했습니다. 이 땅은 이제 아군 영토입니다. 남은 세 나라가 아직 지도 위에 있습니다.';
  if (root) root.classList.remove('hidden');
  const myTower = typeof towerGateOf === 'function' ? towerGateOf(playerKingdom) : null;
  if (typeof log === 'function' && myTower) {
    log(`🗼 ${myTower.gu}의 ${myTower.name}이 열려 있습니다 — 도깨비 소굴에서 최상급 장비를 노려 보세요`, 't-info');
  }
  questTourRender(true);
  return true;
}

function questTourHideEnding() {
  const root = document.getElementById('siege-ending');
  if (root) root.classList.add('hidden');
  if (questTourState.siegePhase === 'ending') questTourState.siegePhase = 'none';
  questTourRender(true);
}

function resetQuestTour() {
  questTourClearContract();
  questTourHideEnding();
  questTourState.active = false;
  questTourState.step = 0;
  questTourState.completed = Array(QUEST_TOUR_OBJECTIVES.length).fill(false);
  questTourState.contractDefeated = 0;
  questTourState.contractRetryAt = 0;
  questTourState.serial = 0;
  questTourState.siegeStarted = false;
  questTourState.siegeTarget = null;
  questTourState.siegePhase = 'none';
  questTourState.siegeDefender = null;
  questTourState.siegeCaptureAt = 0;
  questTourState.renderSig = '';
  questTourRender(true);
}
function startQuestTour() {
  if (!player || (typeof tutorialModeActive === 'function' && tutorialModeActive())) return false;
  questTourState.active = true;
  questTourRender(true);
  /* 2026-08-21 — 시작 화면 안의 탑을 놓치지 않도록 선택 국가의 동 이름으로 안내한다. */
  const myTower = typeof towerGateOf === 'function' ? towerGateOf(playerKingdom) : null;
  if (myTower) {
    log(`🗼 우리 ${myTower.gu}에 ${myTower.name}가 있습니다 — 도깨비 소굴 · 최상급 장비`, 't-info');
  }
  return true;
}
function tickQuestTour() {
  if (!questTourState.active) return;
  if (questTourState.step === 3) {
    questTourEnsureContract();
    questTourRefreshContractMarker();
  }
  if (questTourState.siegePhase === 'march') {
    const t = questTourState.siegeTarget;
    const arrive = Math.max(50, questTourTune('SIEGE_ARRIVE_M', 260));
    if (t && player && haversine(player.pos, t.pos) <= arrive) questTourBeginAssault();
  } else if (questTourState.siegePhase === 'siege' && questTourSiegeVictoryReady()) {
    questTourBeginCapture();
  } else if (questTourState.siegePhase === 'capture'
      && gameTime >= questTourState.siegeCaptureAt) {
    const t = questTourState.siegeTarget;
    if (t && typeof captureGu === 'function') captureGu(t.capital, playerKingdom);
    questTourEvent('siege');
    questTourShowEnding();
  }
  questTourRender();
}

document.addEventListener('DOMContentLoaded', questTourBindUI);
