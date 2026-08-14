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
  '공성으로 이동',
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
    && questTourRankReady() && player && !['dead', 'retreat', 'ferry'].includes(player.state));
}
function siegeTravelActive() {
  return !!questTourState.siegeStarted;
}

function questTourBindUI() {
  const btn = document.getElementById('quest-siege-btn');
  if (!btn || btn.dataset.questBound) return;
  btn.dataset.questBound = '1';
  btn.addEventListener('click', questTourBeginSiege);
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
  const sig = [questTourState.step, questTourState.completed.join(''), rankReady,
    questTourState.siegeStarted, questTourState.contractDefeated,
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
  btn.textContent = questTourState.siegeStarted ? '공성 진군 중' : '[공성으로 이동]';
  btn.title = questTourState.step < 5 ? '앞선 호재부터 순서대로 완료하세요'
    : rankReady ? '가장 가까운 적 주요거점을 목표로 진군합니다' : '특임대 달성 뒤 열립니다';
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
  player.siegeTarget = target.capital;
  questTourEvent('siege');
  if (typeof commandMove === 'function') commandMove(target.pos.slice(), '🏯');
  if (typeof log === 'function') {
    log(`🏯 공성으로 이동 — ${target.capital.replace(/동$/, '')}성 목표 지정! 기존 공성 전투로 진군합니다`, 't-siege');
  }
  questTourRender(true);
  return true;
}

function resetQuestTour() {
  questTourClearContract();
  if (player && player.siegeTarget) delete player.siegeTarget;
  questTourState.active = false;
  questTourState.step = 0;
  questTourState.completed = Array(QUEST_TOUR_OBJECTIVES.length).fill(false);
  questTourState.contractDefeated = 0;
  questTourState.contractRetryAt = 0;
  questTourState.serial = 0;
  questTourState.siegeStarted = false;
  questTourState.siegeTarget = null;
  questTourState.renderSig = '';
  questTourRender(true);
}
function startQuestTour() {
  if (!player || (typeof tutorialModeActive === 'function' && tutorialModeActive())) return false;
  questTourState.active = true;
  questTourRender(true);
  return true;
}
function tickQuestTour() {
  if (!questTourState.active) return;
  if (questTourState.step === 3) {
    questTourEnsureContract();
    questTourRefreshContractMarker();
  }
  questTourRender();
}

document.addEventListener('DOMContentLoaded', questTourBindUI);
