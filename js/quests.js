/* ===================================================================
 * 강남 4국지 — quests.js : 15분 밈 투어 체크리스트
 *
 * 새 행동을 만들지 않고 점령·구매·연구·사냥·축복·이동의 기존 성공 지점만 기록한다.
 * 진행은 데모 세션 전용이며 저장본에는 넣지 않는다.
 * =================================================================== */
'use strict';

const QUEST_TOUR_OBJECTIVES = [
  '첫 동 점령하기',
  '장터에서 무기 사기',
  '학당 연구 1건 완료',
  '표시된 적 부대 모두 처치',
  '거사에게 회복·강화 받기',
  '적 본성 함락',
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
  allies: [],
  siegeHomeBearing: 0,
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
  /* 2026-08-22 — 공성 자물쇠는 특임대와 기병 조건만 남긴다. */
  return !!(questTourState.active && !questTourState.siegeStarted
    && questTourRankReady() && player && player.mounted
    && player.state !== 'battle'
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
  const battling = !!(player && player.state === 'battle');
  const sig = [questTourState.step, questTourState.completed.join(''), rankReady, mounted,
    questTourState.siegeStarted, questTourState.siegePhase, questTourState.contractDefeated,
    questTourState.contractMembers.size, battling].join('|');
  if (!force && sig === questTourState.renderSig) return;
  questTourState.renderSig = sig;
  list.innerHTML = QUEST_TOUR_OBJECTIVES.map((label, i) => {
    const done = questTourState.completed[i];
    const count = i === 3 && !done
      ? ` <small>${questTourState.contractDefeated}/${questTourContractGoal()}</small>` : '';
    return `<li class="${done ? 'done' : ''}">`
      + `<span>${done ? '✓' : '·'}</span>${label}${count}`
      + `<em>+${questTourReward(i)}냥</em></li>`;
  }).join('');
  btn.classList.remove('hidden');
  btn.disabled = !questTourCanSiege();
  const phaseLabels = { march: '공성 진군 중', siege: '본성 교전 중', capture: '점령 확정 중' };
  btn.textContent = phaseLabels[questTourState.siegePhase]
    || (questTourState.completed[5] ? '본성 함락 완료' : '[공성으로 이동]');
  const need = [];
  if (!rankReady) need.push('특임대');
  if (!mounted) need.push('기병 전직');
  if (battling) need.push('교전 종료');
  btn.title = questTourState.completed[5] ? '이미 적 본성을 함락했습니다'
    : need.length ? `남은 조건: ${need.join(' · ')}`
    : `${questTourSiegeTargetName()}으로 순간이동해 공성을 시작합니다`;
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
    floatText(player.pos, `📋 보상 +${received}냥`, true);
  }
  if (typeof playEtcSound === 'function') playEtcSound('questStep');
}
function questTourComplete(index) {
  /* 2026-08-22 — 앞 목표를 건너뛰어도 완료를 인정하고 step 은 완료 개수로만 쓴다. */
  if (!questTourState.active || !(index >= 0 && index < QUEST_TOUR_OBJECTIVES.length)
      || questTourState.completed[index]) return false;
  questTourState.completed[index] = true;
  questTourState.step = questTourState.completed.filter(Boolean).length;
  if (index === 3) questTourClearContract();
  questTourAward(index);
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
  /* 2026-08-24 — 평균 좌표는 흩어진 적 사이의 빈 땅을 가리켜 가장 가까운 실제 적을 따른다. */
  if (typeof player === 'undefined' || !player || !Array.isArray(player.pos)) return live[0].pos.slice();
  let best = live[0];
  let bestD = Infinity;
  for (const m of live) {
    const d = haversine(player.pos, m.pos);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best.pos.slice();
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
    el.innerHTML = '<div class="quest-contract-inner"><b>📋</b><span>남은 적 부대 <i class="quest-contract-count"></i></span></div>';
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
  if (!questTourState.active || questTourState.completed[3] || !player || typeof mobs === 'undefined') return false;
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
  if (!mob || !questTourState.contractMembers.has(mob) || questTourState.completed[3]) return false;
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
  /* 2026-08-22 리뷰 — 수비 진영은 원래 주인이 아니라 지금 그 성을 가진 진영이다.
   * 제3국이 먼저 뺏은 성에 옛 주인의 수비군·대장군을 세우면 안 된다. */
  const candidates = Object.entries(KINGDOMS).filter(([k, info]) => k !== 'neutral' && k !== playerKingdom
      && info && info.capital && Array.isArray(CAPITAL_POS[info.capital]))
    .map(([k, info]) => {
      const owner = (typeof guOwner === 'object' ? guOwner[info.capital] : null) || k;
      return { kingdom: owner, capital: info.capital, pos: CAPITAL_POS[info.capital].slice(), owner };
    })
    .filter(x => x.owner !== playerKingdom)
    .sort((a, b) => haversine(from, a.pos) - haversine(from, b.pos));
  return candidates[0] || null;
}
function questTourRivalCapital() {
  const rk = typeof RIVAL_KINGDOM === 'object' ? RIVAL_KINGDOM[playerKingdom] : null;
  const info = rk && typeof KINGDOMS === 'object' ? KINGDOMS[rk] : null;
  const cap = info && info.capital;
  if (!cap || !Array.isArray(CAPITAL_POS[cap])) return null;
  const owner = (typeof guOwner === 'object' ? guOwner[cap] : null) || rk;
  if (owner === playerKingdom) return null;
  return { kingdom: owner, capital: cap, pos: CAPITAL_POS[cap].slice(), owner };
}
function questTourSiegeTarget() {
  return questTourRivalCapital() || questTourNearestEnemyCapital();
}
function questTourSiegeTargetName() {
  const t = questTourSiegeTarget();
  return t ? `${t.capital.replace(/동$/, '')}성` : '적 본성';
}
function questTourCapitalLocked(guName) {
  if (questTourTune('SIEGE_CAPITAL_LOCK', 1) < 1) return false;
  if (questTourState.completed[5]) return false;
  const rk = typeof RIVAL_KINGDOM === 'object' ? RIVAL_KINGDOM[playerKingdom] : null;
  const info = rk && typeof KINGDOMS === 'object' ? KINGDOMS[rk] : null;
  return !!(info && info.capital === guName);
}
function questTourAllyName(i) {
  const k = KINGDOMS[playerKingdom] ? KINGDOMS[playerKingdom].label.split(' ')[0] : '아군';
  return `${k} 원군 제${i + 1}대`;
}
function questTourSpawnAllies(target, homeBearing, warpM) {
  questTourClearAllies();
  const n = Math.max(0, Math.round(questTourTune('SIEGE_ALLY_SQUADS', 6)));
  const troops = Math.max(1, Math.round(questTourTune('SIEGE_ALLY_TROOPS', 100)));
  const kinds = ['inf', 'arc', 'spear'];
  for (let i = 0; i < n; i++) {
    const arc = n > 1 ? -50 + (100 * i / (n - 1)) : 0;
    const pos = offsetPoint(target.pos, warpM + (i % 2) * 40, homeBearing + arc);
    const s = new Squad('enemy', kinds[i % kinds.length], pos,
      questTourAllyName(i), troops, playerKingdom);
    s.siegeAlly = true;
    s.revealed = true;
    s.renderChar();
    enemies.push(s);
    questTourState.allies.push(s);
  }
  if (n && typeof log === 'function') log(`🚩 원군 ${n}개 부대가 합류했습니다`, 't-win');
}
function questTourClearAllies() {
  for (const s of questTourState.allies) {
    if (!s) continue;
    if (typeof endBattlesOf === 'function') endBattlesOf(s);
    s.state = 'dead';
    s.marker.remove();
    s.shadowMarker.remove();
    const i = enemies.indexOf(s);
    if (i >= 0) enemies.splice(i, 1);
  }
  questTourState.allies = [];
}
function questTourBeginSiege() {
  if (!questTourCanSiege()) return false;
  const target = questTourSiegeTarget();
  if (!target) {
    if (typeof log === 'function') log('🏯 진군할 적 본성이 없습니다', 't-info');
    return false;
  }
  const rival = questTourRivalCapital();
  questTourState.siegeStarted = true;
  questTourState.siegeTarget = target;
  questTourState.siegePhase = 'march';

  /* 2026-08-22 — 긴 도보 대신 성 앞에서 원군과 합류할 거리로 이동시킨다. */
  const homeCap = KINGDOMS[playerKingdom] && KINGDOMS[playerKingdom].capital;
  const homeBearing = homeCap && Array.isArray(CAPITAL_POS[homeCap])
    ? bearingBetween(target.pos, CAPITAL_POS[homeCap]) : 0;
  const warpM = Math.max(120, questTourTune('SIEGE_WARP_M', 420));
  const warp = offsetPoint(target.pos, warpM, homeBearing);
  questTourState.siegeHomeBearing = homeBearing;

  if (typeof endBattlesOf === 'function') endBattlesOf(player);
  player.moveSeq = (player.moveSeq || 0) + 1;
  player.path = null;
  player.progress = 0;
  player.speedMul = 1;
  player.attackTarget = null;
  player.state = 'idle';
  player.pos = warp.slice();
  if (typeof guAt === 'function') player.guName = guAt(player.pos);
  player.marker.setLngLat(player.pos);
  player.shadowMarker.setLngLat(player.pos);
  if (destMarker) { destMarker.remove(); destMarker = null; }
  if (typeof drawPlayerRoute === 'function') drawPlayerRoute(null);
  if (typeof clearTargetRing === 'function') clearTargetRing();
  if (map && typeof map.jumpTo === 'function') map.jumpTo({ center: player.pos });

  questTourSpawnAllies(target, homeBearing, warpM);

  const castle = `${target.capital.replace(/동$/, '')}성`;
  if (typeof log === 'function') {
    if (!rival) log(`🏯 ${castle}으로 목표를 바꿉니다 — 라이벌 본성은 이미 우리 땅입니다`, 't-info');
    log(`🏯 ${castle} 앞에 도착했습니다 — 원군과 함께 진군합니다`, 't-siege');
  }
  if (typeof commandMove === 'function') commandMove(target.pos.slice(), '🏯');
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
  if (hero && hero.state !== 'dead') hero.siegeHold = t.pos.slice();
  const castle = `${t.capital.replace(/동$/, '')}성`;
  if (typeof floatText === 'function') floatText(t.pos, `⚔️ ${castle} 공성 개시!`, false);
  if (typeof log === 'function') log(`⚔️ ${castle} 공성 개시! 수비군 ${hp}명이 성문을 지킵니다`, 't-siege');
  if (typeof commandAttack === 'function') commandAttack(d);
  questTourRender(true);
  return true;
}

/* 공성 중인 목표 본성의 진영이면 대장군을 묶어 둘 좌표를 준다.
 * territory.js 의 spawnHero 가 부활 직후 다시 묶는 데 쓴다 — 2026-08-22 리뷰:
 * 부활한 대장군은 siegeHold 가 없어 순찰로 떠났고, 승리 조건이 매 틱 heroes[k] 를
 * 다시 읽으므로 공성이 영원히 안 끝났다.
 * ⚠ 'siege' 단계만 본다. 'march' 는 questTourBeginAssault 가 어차피 걸고,
 *   'capture' 는 questTourBeginCapture 가 방금 풀어 준 참이라 다시 묶으면 안 된다. */
function questTourSiegeHoldFor(kingdom) {
  const t = questTourState.siegeTarget;
  if (!t || !kingdom || t.kingdom !== kingdom) return null;
  if (questTourState.siegePhase !== 'siege') return null;
  return t.pos.slice();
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
  if (typeof playEtcSound === 'function') playEtcSound('castleFall');
  const hero = typeof heroes === 'object' ? heroes[t.kingdom] : null;
  if (hero) hero.siegeHold = null;
  questTourClearAllies();
  if (typeof log === 'function') log('🚩 원군이 본대로 복귀합니다', 't-info');
  questTourRender(true);
  return true;
}

function questTourSiegeReset(reason) {
  if (!questTourState.siegeStarted || questTourState.completed[5]) return false;
  if (!['march', 'siege', 'capture'].includes(questTourState.siegePhase)) return false;
  /* 2026-08-22 리뷰 — 노브가 0이어도 정리는 한다. 안 하면 siegePhase 가 'siege' 로
   * 굳어 siegeTravelActive() 가 던전 입장·연속 습격을 영구 차단하고 공성 BGM 이 계속
   * 돈다. 이 노브가 끄는 것은 '재도전 개방'뿐이다. */
  const retry = questTourTune('SIEGE_RESET_ON_DEATH', 1) >= 1;
  const t = questTourState.siegeTarget;
  questTourClearAllies();
  const d = questTourState.siegeDefender;
  if (d) {
    if (typeof endBattlesOf === 'function') endBattlesOf(d);
    d.state = 'dead';
    d.marker.remove();
    d.shadowMarker.remove();
    const i = enemies.indexOf(d);
    if (i >= 0) enemies.splice(i, 1);
    if (t && typeof cityDefenders === 'object' && cityDefenders[t.capital] === d) {
      delete cityDefenders[t.capital];
    }
  }
  const hero = t && typeof heroes === 'object' ? heroes[t.kingdom] : null;
  if (hero) {
    hero.siegeHold = null;
    if (hero.state !== 'dead') {
      hero.injured = 0;
      hero.permaLost = 0;
      if (typeof hero.recalcMax === 'function') hero.recalcMax();
      hero.troops = hero.maxTroops;
      if (typeof hero.renderGauge === 'function') hero.renderGauge();
    }
  }
  questTourState.siegeStarted = !retry;
  questTourState.siegeTarget = null;
  questTourState.siegePhase = 'none';
  questTourState.siegeDefender = null;
  questTourState.siegeCaptureAt = 0;
  questTourState.siegeHomeBearing = 0;
  if (typeof log === 'function') {
    log(retry
      ? `🏯 공성이 무산되었습니다 (${reason}) — 다시 도전할 수 있습니다`
      : `🏯 공성이 무산되었습니다 (${reason})`, 't-info');
  }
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
  if (title) title.textContent = `${castle} 함락 — 강남 4국지`;
  if (card) card.textContent = '정규대에서 시작해 특임대로 올라서고, 장비를 갖추고, 기병으로 전직해 적의 본성을 함락했습니다. 이 땅은 이제 아군 영토입니다. 남은 세 나라가 아직 지도 위에 있습니다. 천하를 얻어도 잔금은 남는다.';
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
  questTourClearAllies();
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
  questTourState.allies = [];
  questTourState.siegeHomeBearing = 0;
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
  if (!questTourState.completed[3]) {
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
