/* ===================================================================
 * 서울 점령전 — combat.js (4/10): 부대 전투(결투·상성·공격속도)·전선·타겟팅·임의후퇴·이동명령·적 AI·디버그
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* ==================== 전투 ==================== */
let lastAiWarScan = 0; // AI 대 AI 교전 스캔 스로틀 (스트레스 테스트 100+부대에서 O(n²) 매 틱 방지)
/* 보통 AI는 부대당 교전 1건만 맡는다. 단, 유휴 대장군은 이미 싸우는 아군에게
 * 증원으로 붙을 수 있어야 한다 — 영웅이 enemies 배열 뒤에 생성되는 구조라 바깥 루프에서
 * 전투 중인 앞쪽 부대를 먼저 건너뛰면, 눈앞의 적을 보고도 서 있는 장면이 생겼다. */
function squadKingdom(s) {
  return s && s.faction === 'player' ? playerKingdom : (s && s.kingdom);
}
function pairInBattle(a, b) {
  return battles.some(x => (x.a === a && x.b === b) || (x.a === b && x.b === a));
}
function playerBattleCount() {
  return player ? battles.filter(b => b.a === player || b.b === player).length : 0;
}
function playerBattleCapReached() {
  return !!(player && player.tutorialEnemyCap && playerBattleCount() >= player.tutorialEnemyCap);
}
function combatParticipantAllowed(s) {
  return typeof tutorialBattleParticipant !== 'function' || tutorialBattleParticipant(s);
}
function canStartAiPair(a, b) {
  if (typeof tutorialAiPairAllowed === 'function' && !tutorialAiPairAllowed(a, b)) return false;
  const aBusy = a.state === 'battle', bBusy = b.state === 'battle';
  if (pairInBattle(a, b) || (aBusy && bBusy)) return false;
  if (!aBusy && !bBusy) return true;
  /* 이미 싸우는 부대의 **아군**만 증원으로 붙는다. 예전에는 영웅만 예외라서, 적이 플레이어를
   * 아군 수비대 앞으로 끌고 와도 수비대가 구경만 했다. 반대로 아무 진영이나 끼워 주면
   * 제3국이 엉뚱한 편을 돕는 삼파전이 되므로, 기존 교전 상대와 같은 진영인지 확인한다. */
  const busy = aBusy ? a : b, helper = aBusy ? b : a;
  const helperK = squadKingdom(helper);
  return !!helperK && battles.some(x => {
    if (x.a !== busy && x.b !== busy) return false;
    const foe = x.a === busy ? x.b : x.a;
    return squadKingdom(foe) === helperK;
  });
}
function tryStartBattles() {
  // 플레이어 교전 (승선·후퇴 이탈 중엔 없음)
  if (player && !['dead', 'retreat', 'ferry'].includes(player.state) && !(player.retreatGrace > 0)) {
    for (const e of enemies) {
      if (playerBattleCapReached()) break; // 첫 출정은 최대 3부대만 주인공에게 붙는다(없는 판은 항상 false)
      if (!combatParticipantAllowed(e)) continue;
      if (e.state === 'dead' || e.state === 'retreat') continue;
      if (e.kingdom === playerKingdom) continue; // 아군 수비대와는 싸우지 않는다 (아군 동에도 수비대가 선다)
      /* ⚠ 2026-08-08: '이미 전투 중인 적은 건너뛴다'를 뺐다 — 그게 **적끼리 싸우는 데
       *   끼어들 수 없던** 이유였다. 플레이어는 원래 다중 교전이 되므로(아래 gangDmg 주석),
       *   같은 적을 향한 전투가 이미 있는지만 막으면 된다(같은 상대와 두 번 붙는 중복 방지).
       * ⚠ AI 는 여전히 부대당 1건이다(아래 tryStartBattles 의 AI 구간) — 풀면 여럿이
       *   플레이어를 둘러싸 손쓸 새 없이 녹는다. */
      if (battles.some(b => (b.a === player && b.b === e) || (b.b === player && b.a === e))) continue;
      const dist = haversine(player.pos, e.pos);
      // 전투 시작은 **긴 쪽** 기준이다 — 궁병이 150m 에서 먼저 걸 수 있어야 '선제 사격'이 된다.
      // 실제로 때릴 수 있는지는 duel() 이 자기 사거리로 다시 판정한다(비대칭 전투).
      const range = Math.max(player.engageRange, e.engageRange);
      if (dist <= range) startBattle(player, e);
    }
  }
  // AI 대 AI 교전 — 진영이 다른 부대가 사거리에서 만나면 싸운다 (캠페인의 핵심:
  // 이게 없으면 AI 점령전이 무혈 산책이 되고 세계가 정지해 보인다).
  // 아군 수비대(kingdom === playerKingdom)도 enemies 배열에 있으므로 이 판정에 함께 걸린다
  // → 적이 내 성으로 밀고 오면 내 수비대가 실제로 맞선다.
  const now = performance.now();
  if (now - lastAiWarScan < 700) return;
  lastAiWarScan = now;
  const alive = enemies.filter(e => combatParticipantAllowed(e)
    && e.state !== 'dead' && e.state !== 'retreat');
  for (let i = 0; i < alive.length; i++) {
    const a = alive[i];
    for (let j = i + 1; j < alive.length; j++) {
      const b = alive[j];
      if (!canStartAiPair(a, b) || a.kingdom === b.kingdom) continue;
      if (a.garrison && b.garrison) continue; // 이웃 성 수비대끼리 영구 대치 방지
      if (haversine(a.pos, b.pos) <= Math.max(a.engageRange, b.engageRange)) { startBattle(a, b); break; }
    }
  }
}
let lastAiWarLog = 0; // AI전 로그 스로틀 — 전선이 커지면 교전 개시가 분당 수십 건이라 전부 찍으면 도배
/* 2026-08-14: 같은 스캔·공성 배치에서 열린 교전이 timer 0으로 한 박자에 공격하던 것을 흩는다.
 * 게임초 위상을 0 중심으로 배분해 첫 공격의 평균 대기시간과 이후 공격 주기는 그대로 둔다. */
function battleStartTimer() {
  return (Math.random() - 0.5) * DUEL_INTERVAL;
}
function startBattle(a, b) {
  if (!a || !b || a === b || pairInBattle(a, b)
      || !combatParticipantAllowed(a) || !combatParticipantAllowed(b)) return null;
  const aHadBattle = inAnyBattle(a), bHadBattle = inAnyBattle(b);
  a.stop(); b.stop();
  a.patrolTo = b.patrolTo = null; // 순찰 중이었다면 목표 해제 — 전투가 끝나면 새로 뽑는다
  a.state = 'battle'; b.state = 'battle';
  for (const [s, hadBattle] of [[a, aHadBattle], [b, bHadBattle]]) {
    if (!hadBattle && s.faction !== 'player' && playerSkill1Allowed(s)) {
      s.enemySkillReadyAt = gameTime + enemySkillCooldown();
    }
  }
  a.lastFoe = b; b.lastFoe = a; // 처치 귀속 — AI가 잡은 부대에 플레이어 승수를 주지 않기 위함
  const pvp = a.faction === 'player' || b.faction === 'player';
  const mid = [(a.pos[0] + b.pos[0]) / 2, (a.pos[1] + b.pos[1]) / 2];
  const battle = { a, b, timer: battleStartTimer() };
  battles.push(battle);
  // 전투 등록 순간부터 서로 바라본다. 다음 틱의 방향 교정 전에 선제 타격이 나오면
  // 이전 이동 방향으로 한 번 공격해 전원이 한쪽만 보는 것처럼 보인다(2026-08-12 실측).
  // 이미 싸우는 부대는 최초 교전 상대를 계속 본다. 협공자가 새로 붙을 때마다 방향을
  // 덮으면 공격 모션 중 가장 늦게 등록된 상대 쪽으로 전원이 돌아선다(2026-08-12 실측).
  if (!aHadBattle) a.el.classList.toggle('flip', squadFacesLeft(a, b, true));
  if (!bHadBattle) b.el.classList.toggle('flip', squadFacesLeft(b, a, true));
  addFrontline(mid);
  // 궁병 선제 사격 (리치 우위) — 메커니즘은 양쪽 동일, 로그는 플레이어 관련 전투만
  const archers = [a, b].filter(s => s.type === 'arc');
  for (const ar of archers) {
    const target = ar === a ? b : a;
    // 이미 다른 교전에 선제 사격 중이면 새로 붙은 상대에게 같은 화살·피해를 복제하지 않는다.
    if (ar.strike(target.pos, target) === false) continue; // 구판 Squad.strike(undefined 반환)도 기존 동작 유지
    if (pvp) log(`🏹 [${ar.name}] 궁병 선제 사격!`, 't-battle');
    const c = ar.critRoll(1);
    target.loseTroop(c.dmg, c.crit, ar);
  }
  if (pvp) {
    b.reveal(); // 대면 → 적 병종 공개
    const rel = relation(a.type, b.type);
    log(`⚔️ 교전 개시! [${a.name}] ${TYPES[a.type].name} vs [${b.name}] ${TYPES[b.type].name} ${rel}`, 't-battle');
  } else {
    a.reveal(true); b.reveal(true); // AI끼리 붙으면 병종이 드러난다 (조용히 — 정보전 로그 없음)
    const now = performance.now();
    if (now - lastAiWarLog > 8000) {
      lastAiWarLog = now;
      const where = guAt(mid);
      log(`💥 ${KINGDOMS[a.kingdom].label.split(' ')[0]}군 vs ${KINGDOMS[b.kingdom].label.split(' ')[0]}군${where ? ` — ${where} 교전` : ' 교전'} 발발!`, 't-info');
    }
  }
  return battle;
}
/* 협공 감쇠 — 한 부대에 여러 전투가 동시에 물리면 2번째·3번째 공격자의 피해를 나눠 받는다.
 * 없으면 포위당하는 순간 받는 피해가 공격자 수만큼 그대로 곱해져, 무슨 일이 벌어졌는지
 * 알아채기 전에 녹는다. 다중 교전은 플레이어만 하므로(AI는 부대당 1건) 이 감쇠도 사실상
 * 플레이어를 위한 것이다 — 포위는 여전히 불리하되 즉사는 아니게 만드는 것이 목적.
 * ⚠ 순서 기준은 battles 배열 순서 = 교전이 시작된 순서다. 먼저 붙은 쪽이 제 몫을 다 때린다. */
function gangMul(target, battle) {
  const mine = battles.filter(b => b.a === target || b.b === target);
  if (mine.length <= 1) return 1;
  const i = mine.indexOf(battle);
  if (i <= 0) return 1;
  const second = typeof TUNE.GANG_FALLOFF === 'number' ? TUNE.GANG_FALLOFF : 0.6;
  // 부모판처럼 새 키가 없는 환경은 기존 제곱 규칙으로 조용히 돌아간다.
  const third = typeof TUNE.GANG_FALLOFF_THIRD === 'number'
    ? TUNE.GANG_FALLOFF_THIRD : second * second;
  return i === 1 ? second : third;
}
/* 감쇠를 먹인 피해 — 병력은 정수라 반올림하고, 최소 1은 남긴다(공짜 타격이 되면 안 된다) */
function gangDmg(dmg, target, battle) {
  const m = gangMul(target, battle);
  return m === 1 ? dmg : Math.max(1, Math.round(dmg * m));
}
function relation(t1, t2) {
  if (TYPES[t1].beats === t2) return '(아군 상성 우위!)';
  if (TYPES[t2].beats === t1) return '(아군 상성 불리...)';
  return '(동등)';
}
function inAnyBattle(sq) {
  return battles.some(b => b.a === sq || b.b === sq);
}
function removeBattle(b) {
  battles = battles.filter(x => x !== b);
  // 다른 전투가 남아있지 않은 쪽만 전투 해제 (다중 교전 시 상태 꼬임 방지)
  for (const s of [b.a, b.b]) {
    if (s.state === 'battle' && !inAnyBattle(s)) { s.state = 'idle'; s.el.classList.remove('walking'); }
  }
  syncPlayerTargetIndicator();
  syncBattleFocusVisuals();
}
/* 각자 가장 가까운 적을 따로 고르면 A→B, B→C가 되어 바로 붙은 A·B가 같은 방향을 본다.
 * 먼저 가까운 전투부터 **서로 짝을 확정**하고, 홀로 남은 협공자만 가까운 짝에 붙인다.
 * 한 몸으로 여러 방향을 볼 수 없는 다대다 혼전에서 상호 마주보기를 최대화하는 정본이다. */
function battleEdges(source = battles) {
  const edges = [];
  for (let i = 0; i < source.length; i++) {
    const b = source[i];
    if (!b || !b.a || !b.b) continue;
    if (b.a.state !== 'battle' || b.b.state !== 'battle') continue;
    edges.push({ a: b.a, b: b.b, battle: b, d: haversine(b.a.pos, b.b.pos), i });
  }
  edges.sort((x, y) => x.d - y.d || x.i - y.i);
  return edges;
}
function nearestBattleFoes(source = battles) {
  const nearest = new Map();
  const consider = (s, foe, d) => {
    if (!s || !foe || s.state !== 'battle' || foe.state === 'dead' || foe.state === 'retreat') return;
    const old = nearest.get(s);
    if (!old || d < old.d) nearest.set(s, { foe, d });
  };
  for (const e of battleEdges(source)) {
    consider(e.a, e.b, e.d); consider(e.b, e.a, e.d);
  }
  return nearest;
}
function pairedBattleFoes(source = battles) {
  const focus = new Map(), edges = battleEdges(source);
  const assign = (s, foe, e) => { focus.set(s, { foe, d: e.d, battle: e.battle }); s._focusFoe = foe; };
  /* 2026-08-14: 지난 틱의 짝이 아직 살아 있는 간선이면 거리 순위와
   * 무관하게 그대로 잇는다. 혼전에서는 closeIn 이동으로 거리 순위가 매 틱 뒤집혀,
   * 가까운 순 재매칭만으로는 짝이 계속 셔플된다. 짝 셔플이 좌우 반전 반복(팔랑임)·
   * 접근 방향 왕복·혼전 슬롯 재배정(순간이동)의 공통 뿌리다 — 하류(반전 게이트·슬롯)만
   * 고정해서는 안 잡혔다. 짝은 전투가 끝나야(사망·도주·해제) 풀린다 — 그때는 간선
   * 자체가 사라져 아래 재매칭이 새 짝을 뽑는다. */
  for (const e of edges) {
    if (focus.has(e.a) || focus.has(e.b)) continue;
    if (e.a._focusFoe === e.b && e.b._focusFoe === e.a) { assign(e.a, e.b, e); assign(e.b, e.a, e); }
  }
  // 1차: 양쪽 모두 비어 있는 가장 가까운 간선부터 상호 짝을 만든다.
  for (const e of edges) {
    if (focus.has(e.a) || focus.has(e.b)) continue;
    assign(e.a, e.b, e); assign(e.b, e.a, e);
  }
  // 2차: 수적 우세로 남은 부대는 가장 가까운 기존 교전 상대를 지원한다.
  // 지난 틱과 같은 상대의 간선이 남아 있으면 짝 셔플을 막기 위해 그쪽을 먼저 잇는다.
  /* 2026-08-14: 단 **자기 사거리에 닿을 때만** 옛 상대를 유지한다.
   * 무조건 유지하면 옛 상대가 자기 짝을 따라 멀어졌을 때 지원 부대가 혼전을 뚫고
   * 영영 쫓아다닌다 — 타격은 짝에게만 허용되므로(duel 게이트) 그동안 한 대도 못 때린다.
   * 닿지 않으면 아래 3차(가까운 순)로 떨어져 손닿는 상대로 갈아탄다. */
  for (const e of edges) {
    if (!focus.has(e.a) && e.a._focusFoe === e.b && canReach(e.a, e.b)) assign(e.a, e.b, e);
    if (!focus.has(e.b) && e.b._focusFoe === e.a && canReach(e.b, e.a)) assign(e.b, e.a, e);
  }
  for (const e of edges) {
    if (!focus.has(e.a)) assign(e.a, e.b, e);
    if (!focus.has(e.b)) assign(e.b, e.a, e);
  }
  return focus;
}
let battlePairHueSeq = 0;
function syncBattleFocusVisuals(focus = pairedBattleFoes()) {
  const active = new Set(focus.keys());
  const playerInBattle = typeof player !== 'undefined' && player && active.has(player);
  const ringSize = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.BATTLE_PAIR_RING_SIZE_PX ?? 58) : 58));
  const hueBase = Number(typeof TUNE === 'object' ? (TUNE.BATTLE_PAIR_HUE_BASE ?? 8) : 8);
  const hueStep = Number(typeof TUNE === 'object' ? (TUNE.BATTLE_PAIR_HUE_STEP ?? 67) : 67);
  const idleBrightness = Math.max(0, Math.min(1, Number(typeof TUNE === 'object' ? (TUNE.BATTLE_IDLE_BRIGHTNESS ?? 0.62) : 0.62)));
  const idleSaturation = Math.max(0, Math.min(1, Number(typeof TUNE === 'object' ? (TUNE.BATTLE_IDLE_SATURATION ?? 0.4) : 0.4)));
  for (const [s, hit] of focus) {
    if (!s || !s.el || !hit || !hit.battle) continue;
    if (!Number.isFinite(hit.battle._pairHue)) {
      hit.battle._pairHue = ((hueBase + battlePairHueSeq++ * hueStep) % 360 + 360) % 360;
    }
    if (s._battlePairVisual !== hit.battle) {
      s._battlePairVisual = hit.battle;
      s.el.classList.add('battle-paired');
      s.el.style.setProperty('--battle-pair-ring-size', `${ringSize}px`);
      s.el.style.setProperty('--battle-pair-hue', String(hit.battle._pairHue));
    }
  }
  const all = [];
  if (typeof player !== 'undefined' && player) all.push(player);
  if (typeof enemies !== 'undefined' && Array.isArray(enemies)) all.push(...enemies);
  for (const s of all) {
    if (!s || !s.el) continue;
    if (!active.has(s) && s._battlePairVisual) {
      s._battlePairVisual = null;
      s.el.classList.remove('battle-paired');
      s.el.style.removeProperty('--battle-pair-ring-size');
      s.el.style.removeProperty('--battle-pair-hue');
    }
    const muted = playerInBattle && s !== player && !active.has(s) && s.state !== 'dead';
    if (s._battleMutedVisual !== muted) {
      s._battleMutedVisual = muted;
      s.el.classList.toggle('battle-muted', muted);
      if (muted) {
        s.el.style.setProperty('--battle-idle-brightness', String(idleBrightness));
        s.el.style.setProperty('--battle-idle-saturation', String(idleSaturation));
      } else {
        s.el.style.removeProperty('--battle-idle-brightness');
        s.el.style.removeProperty('--battle-idle-saturation');
      }
    }
  }
}
function squadScreenX(s) { return screenXOf(squadVisualGeo(s)); }
function squadFacesLeft(s, foe, force = false) {
  const dx = squadScreenX(foe) - squadScreenX(s);
  const deadzone = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.FACE_FLIP_DEADZONE_PX ?? 8) : 8));
  const cur = s.el.classList.contains('flip');
  if (Math.abs(dx) < deadzone) { s._faceWant = null; return cur; }
  const want = dx < 0;
  if (want === cur) { s._faceWant = null; return cur; }
  /* 실제 타격은 방향이 곧 판정이다 — 화살·창끝이 몸과 따로 놀지 않게 지연 없이 돌린다.
   * 대기 자세 보정만 아래 확인·잠금을 탄다. */
  if (force) { s._faceWant = null; s._flipLockAt = performance.now(); return want; }
  /* 반대 방향이 확인 시간 내내 유지될 때만 뒤집는다. 데드존을 간헐적으로 넘는 투영
   * 노이즈는 확인 시간을 채우지 못하고, 실제로 상대가 반대편으로 넘어가면 한 번만 바뀐다. */
  const now = performance.now();
  const confirm = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.FACE_FLIP_CONFIRM_MS ?? 250) : 250));
  if (s._faceWant !== want) { s._faceWant = want; s._faceWantAt = now; return cur; }
  if (now - s._faceWantAt < confirm) return cur;
  const hold = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.FACE_FLIP_HOLD_MS ?? 350) : 350));
  if (s._flipLockAt && now - s._flipLockAt < hold) return cur;
  s._flipLockAt = now;
  s._faceWant = null;
  return want;
}
/* 행군·순찰 방향은 모두 이 함수로 결정한다. 작은 투영 노이즈를 버리고 전투 방향과
 * 같은 부대별 잠금을 공유해야 이동과 교전이 서로 방향을 되뒤집지 않는다. */
function applyMarchFlip(s, dxs) {
  if (!s || !s.el || !Number.isFinite(dxs)) return;
  const th = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.FACE_FLIP_MOVE_PX ?? 0.6) : 0.6));
  if (Math.abs(dxs) <= th) return;                 // 세로 행군의 좌우 노이즈 — 방향 판단 근거가 아니다
  const want = dxs < 0;
  if (want === s.el.classList.contains('flip')) return;
  const hold = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.FACE_FLIP_HOLD_MS ?? 350) : 350));
  const now = performance.now();
  if (s._flipLockAt && now - s._flipLockAt < hold) return;
  s._flipLockAt = now;
  s.el.classList.toggle('flip', want);
}

const CROWD_JOIN_PX = 76, CROWD_GROUP_ZOOM = 15;
const CROWD_PAIR_GAP = 60, CROWD_LANE_X = 94, CROWD_LANE_Y = 66;
let crowdOrderSeq = 0, crowdShown = new Set(), lastCrowdAt = -Infinity;
function crowdEaseRoots(s) {
  const shadowEl = s && s.shadowMarker && s.shadowMarker.getElement
    ? s.shadowMarker.getElement() : null;
  return [s && s.el, shadowEl].filter(Boolean);
}
function enableCrowdEase(s) {
  if (!s || !s.el) return;
  const raw = typeof TUNE === 'object' ? (TUNE.CROWD_EASE_MS ?? 300) : 300;
  const ms = Number.isFinite(Number(raw)) ? Math.max(0, Number(raw)) : 300;
  for (const root of crowdEaseRoots(s)) {
    root.style.setProperty('--crowd-ease-ms', `${ms}ms`);
    root.classList.add('crowd-ease');
  }
  if (s._crowdEaseTimer) clearTimeout(s._crowdEaseTimer);
  s._crowdEaseTimer = setTimeout(() => {
    for (const root of crowdEaseRoots(s)) root.classList.remove('crowd-ease');
    s._crowdEaseTimer = null;
  }, ms + 50);
}
function crowdShadowOffset(x, y, bearing = null, pitch = null) {
  const b = bearing != null && Number.isFinite(Number(bearing)) ? Number(bearing)
    : (map && typeof map.getBearing === 'function' ? map.getBearing() : 0);
  const p = pitch != null && Number.isFinite(Number(pitch)) ? Number(pitch)
    : (map && typeof map.getPitch === 'function' ? map.getPitch() : 0);
  const angle = -b * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const pitchScale = Math.max(0.1, Math.cos(p * Math.PI / 180));
  const flatY = y / pitchScale;
  return { x: cos * x + sin * flatY, y: -sin * x + cos * flatY };
}
function setCrowdOffset(s, x, y) {
  if (!s || !s.el) return;
  x = Math.round(x * 10) / 10;
  y = Math.round(y * 10) / 10;
  s.el.style.setProperty('--crowd-x', `${x}px`);
  s.el.style.setProperty('--crowd-y', `${y}px`);
  s.el.dataset.depthOffsetY = String(y);
  const shadowEl = s.shadowMarker && s.shadowMarker.getElement ? s.shadowMarker.getElement() : null;
  if (shadowEl) {
    /* 병사는 viewport 정렬, 지면 원반은 map 정렬이라 같은 픽셀 델타를 그대로 넣으면
     * 회전·기울기 때 발과 그림자가 갈라진다. 지도 변환의 역행렬로 원반의 로컬 델타를 만든다. */
    const shadow = crowdShadowOffset(x, y);
    const sx = Math.round(shadow.x * 10) / 10, sy = Math.round(shadow.y * 10) / 10;
    // 카메라 bearing/pitch가 바뀌면 같은 화면 델타도 원반의 로컬 델타가 달라진다.
    shadowEl.style.setProperty('--crowd-x', `${sx}px`);
    shadowEl.style.setProperty('--crowd-y', `${sy}px`);
  }
}
/* 슬롯 중심과 지리 저장은 현재 줌과 무관한 z15 투영에서 계산한다. */
function crowdGroupPoint(pos) {
  const lng = Number(pos[0]);
  const lat = Math.max(-85.05112878, Math.min(85.05112878, Number(pos[1])));
  const sin = Math.sin(lat * Math.PI / 180);
  const worldSize = 512 * Math.pow(2, CROWD_GROUP_ZOOM);
  return {
    x: (lng + 180) / 360 * worldSize,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize,
  };
}
function crowdGroupLngLat(point) {
  const worldSize = 512 * Math.pow(2, CROWD_GROUP_ZOOM);
  const lng = Number(point.x) / worldSize * 360 - 180;
  const mercatorY = Math.PI - 2 * Math.PI * Number(point.y) / worldSize;
  const lat = Math.atan(Math.sinh(mercatorY)) * 180 / Math.PI;
  return [lng, lat];
}
function crowdSlotVisualPos(s) {
  if (!s || !Array.isArray(s._crowdSlotPos)) return s && s.pos;
  if (!Array.isArray(s._crowdSlotAnchor) || !Array.isArray(s.pos)) return s._crowdSlotPos;
  const moved = haversine(s._crowdSlotAnchor, s.pos);
  if (!(moved > 0.01)) return s._crowdSlotPos;
  return offsetPoint(s._crowdSlotPos, moved, bearingBetween(s._crowdSlotAnchor, s.pos));
}
function squadVisualGeo(s) {
  return s && Array.isArray(s._crowdSlotPos) ? crowdSlotVisualPos(s) : s.pos;
}
function refreshCrowdSlotOffset(s) {
  if (!s || !Array.isArray(s._crowdSlotPos)) return;
  const visualPos = crowdSlotVisualPos(s);
  /* 표시 위치는 매 틱 실제 이동량을 따라간다. 40m 재앵커는 같은 지리 위치를 새 기준으로
   * 접어 넣는 값 정리일 뿐이라, 그 프레임에 캐릭터가 튀거나 전이 게이트가 켜지지 않는다. */
  if (s._crowdSlotAnchor && haversine(s._crowdSlotAnchor, s.pos) >= 40) {
    s._crowdSlotPos = visualPos.slice();
    s._crowdSlotAnchor = s.pos.slice();
  }
  const shown = map.project(visualPos);
  const actual = map.project(s.pos);
  setCrowdOffset(s, shown.x - actual.x, shown.y - actual.y);
}
function refreshBattleCrowdOffsets() {
  for (const s of crowdShown) refreshCrowdSlotOffset(s);
}
function assignCrowdSlot(s, center, laneX, laneY) {
  enableCrowdEase(s);
  const clampX = Math.max(1, Number(typeof TUNE === 'object' ? (TUNE.CROWD_CLAMP_X_PX ?? 180) : 180));
  const clampY = Math.max(1, Number(typeof TUNE === 'object' ? (TUNE.CROWD_CLAMP_Y_PX ?? 260) : 260));
  const zoom = typeof map.getZoom === 'function' ? Number(map.getZoom()) : CROWD_GROUP_ZOOM;
  const k = Math.pow(2, CROWD_GROUP_ZOOM - (Number.isFinite(zoom) ? zoom : CROWD_GROUP_ZOOM));
  const slotPoint = {
    x: center.x + Math.max(-clampX, Math.min(clampX, laneX)) * k,
    y: center.y + Math.max(-clampY, Math.min(clampY, laneY)) * k,
  };
  s._crowdSlotPos = crowdGroupLngLat(slotPoint);
  s._crowdSlotAnchor = s.pos.slice();
  refreshCrowdSlotOffset(s);
}
function clearCrowdSlot(s) {
  if (!s) return;
  enableCrowdEase(s);
  s._crowdSlotPos = null;
  s._crowdSlotAnchor = null;
  setCrowdOffset(s, 0, 0);
}
/* 실제 좌표·사거리·점령 판정은 그대로 두고, 3명 이상이 76px 안에 뭉친 경우에만
 * 캐릭터·이름표·게이지·지면 그림자를 화면 슬롯으로 분산한다(2026-08-12 사용자 지시). */
function spreadBattleCrowds(focus, force = false) {
  const now = performance.now();
  if (!force && now - lastCrowdAt < 120) {
    // 그룹 배정은 120ms로 제한하되, 움직이는 마커와 고정 슬롯의 화면 차이는 매 전투 틱 맞춘다.
    // 둘을 함께 제한하면 실제 마커가 먼저 움직인 뒤 내부 그림이 뒤늦게 따라가 순간이동해 보인다.
    refreshBattleCrowdOffsets();
    return;
  }
  lastCrowdAt = now;
  const units = [...focus.keys()].filter(s => s && s.el && s.state === 'battle');
  const point = new Map(units.map(s => [s, map.project(s.pos)]));
  const groupPoint = new Map(units.map(s => [s, crowdGroupPoint(s.pos)]));
  const parent = units.map((_, i) => i);
  const root = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (i, j) => { i = root(i); j = root(j); if (i !== j) parent[j] = i; };
  for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
    const a = point.get(units[i]), b = point.get(units[j]);
    if (Math.hypot(a.x - b.x, a.y - b.y) < CROWD_JOIN_PX) join(i, j);
  }
  const groups = new Map();
  for (let i = 0; i < units.length; i++) {
    const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(units[i]);
  }
  const nextShown = new Set();
  /* 2026-08-14: 대규모 덩어리는 분산하지 않는다.
   * 이 슬롯 체계는 "3명 이상이 76px 안"의 소규모 뭉침(2026-08-12)을 읽히게 하는 장치다.
   * 공성은 30부대가 사슬 병합으로 한 그룹이 되어 2열 격자가 화면 ±230px 로 퍼진다 —
   * 그림이 실제 전투 위치에서 그만큼 떨어져 "여기저기 흩어져 서 있는데 어디선가 맞는"
   * 화면이 된다. 상한을 넘는 그룹은 슬롯을 걷어 실제 위치로 되돌린다(300ms 전이) —
   * 짝 단위 접근 이동이 자리를 잡아 주므로 실제 위치가 곧 읽히는 전선이다. */
  const spreadMax = Math.max(2, Number(typeof TUNE === 'object' ? (TUNE.CROWD_SPREAD_MAX ?? 12) : 12));
  const oversize = new Set();
  for (const group of groups.values()) {
    if (group.length < 3) continue;
    if (group.length > spreadMax) { for (const s of group) oversize.add(s); continue; }
    const inside = new Set(group), used = new Set(), items = [];
    for (const s of group) {
      if (used.has(s)) continue;
      const foe = focus.get(s) && focus.get(s).foe;
      if (foe && inside.has(foe) && !used.has(foe) && focus.get(foe) && focus.get(foe).foe === s) {
        items.push([s, foe]); used.add(s); used.add(foe);
      }
    }
    for (const s of group) if (!used.has(s)) items.push([s]);
    for (const s of group) if (!s._crowdOrder) s._crowdOrder = ++crowdOrderSeq;
    items.sort((x, y) => {
      const xp = x.includes(player) ? -1 : 0, yp = y.includes(player) ? -1 : 0;
      return xp - yp || Math.min(...x.map(s => s._crowdOrder)) - Math.min(...y.map(s => s._crowdOrder));
    });
    const center = group.reduce((p, s) => ({
      x: p.x + groupPoint.get(s).x, y: p.y + groupPoint.get(s).y,
    }), { x: 0, y: 0 });
    center.x /= group.length; center.y /= group.length;
    const cols = items.length >= 3 ? 2 : 1, rows = Math.ceil(items.length / cols);
    for (let k = 0; k < items.length; k++) {
      const row = Math.floor(k / cols), rowStart = row * cols;
      const rowCount = Math.min(cols, items.length - rowStart), col = k - rowStart;
      const rowStaggerX = (row % 2) * (CROWD_LANE_X / 2);
      const laneX = (col - (rowCount - 1) / 2) * CROWD_LANE_X + rowStaggerX;
      const laneY = (row - (rows - 1) / 2) * CROWD_LANE_Y;
      const item = items[k].slice().sort((a, b) => point.get(a).x - point.get(b).x || a._crowdOrder - b._crowdOrder);
      for (let n = 0; n < item.length; n++) {
        const s = item[n];
        const pairX = item.length === 2 ? (n ? CROWD_PAIR_GAP / 2 : -CROWD_PAIR_GAP / 2) : 0;
        /* 전투 짝·연결 그룹은 이동 중 바뀔 수 있으므로, 한 번 받은 슬롯은 교전이 끝날
         * 때까지 유지한다. 카메라 픽셀이 아니라 고정 투영에서 얻은 지리 좌표를 저장한다. */
        if (!crowdShown.has(s))
          assignCrowdSlot(s, center, laneX + pairX, laneY);
        nextShown.add(s);
      }
    }
  }
  for (const s of crowdShown) if (!nextShown.has(s)) {
    // 3명 경계가 잠깐 깨져도 전투 중이면 슬롯을 유지한다. 실제 교전 종료 때만 원위치한다.
    // 단 상한 초과 그룹에 속한 부대는 유지하지 않고 걷는다 — 반쯤만 분산된 화면 방지.
    if (!oversize.has(s) && s.state === 'battle' && focus.has(s)) nextShown.add(s);
    else clearCrowdSlot(s);
  }
  crowdShown = nextShown;
  // 120ms 틱마다 현재 실제 위치와 고정 지리 슬롯을 다시 투영한다. 슬롯 배정은 바꾸지 않는다.
  refreshBattleCrowdOffsets();
}
function faceCurrentBattleFoes(focus = pairedBattleFoes()) {
  for (const [s, hit] of focus) {
    // 타격 모션 중에는 strike()가 정한 실제 공격 대상 방향을 보존한다.
    // 여기서 매 틱 가장 가까운 적 방향으로 덮으면 다중 교전 때 뒤돌아 공격해 보인다.
    const charWrap = s.el && s.el.querySelector('.char-wrap');
    if (s.el && !(charWrap && (charWrap.classList.contains('strike')
      || charWrap.classList.contains('skill1') || charWrap.classList.contains('skill2')
      || charWrap.classList.contains('skill3') || charWrap.classList.contains('skill4')))) {
      s.el.classList.toggle('flip', squadFacesLeft(s, hit.foe));
    }
  }
}
function endBattlesOf(sq) {
  for (const b of battles.filter(x => x.a === sq || x.b === sq)) {
    /* 상대가 AI 면 **판단 쿨다운을 지금 당장 끝낸다**(2026-08-08).
     * 그러지 않으면 도망친 뒤 적이 최대 (5~10초 × 부대수/12) = 실측 75초까지 제자리에 서 있었다
     * — 쫓아오지도 돌아가지도 않아 바보처럼 보였다. 그 쿨다운은 경로 서버 요청을 아끼려는
     * 값이므로 **방금 전투가 끝난 그 부대에만** 손대고 나머지 88개 부대는 건드리지 않는다. */
    const foe = b.a === sq ? b.b : b.a;
    if (foe && foe.faction !== 'player') foe.aiCd = TUNE.AI_REACT_AFTER_BATTLE || 0.5; // 부모 표엔 이 키가 없다 — undefined 면 0.5
    removeBattle(b);
  }
}
function tickBattles(gdt) {
  const ready = [];
  for (const b of battles.slice()) {
    // 한쪽이라도 전투 상태가 아니면 유령 전투 → 정리 (영구 멈춤 방지)
    if (b.a.state !== 'battle' || b.b.state !== 'battle') { removeBattle(b); continue; }
    /* 2026-08-18 — 죽거나 후퇴하지 않아도 충분히 멀어지면 교전을 끊는다. 궁병은 자기
     * 150m 사거리 안에서 끊기지 않도록 두 부대 사거리보다 작게 자르지 않는다. */
    const breakAt = typeof TUNE === 'object' ? (TUNE.BATTLE_BREAK_RANGE ?? 75) : 75;
    if (haversine(b.a.pos, b.b.pos) > Math.max(breakAt, b.a.engageRange, b.b.engageRange)) {
      removeBattle(b); continue;
    }
    b.timer += gdt;
    if (b.timer >= DUEL_INTERVAL) {
      b.timer = 0;
      ready.push(b);
    }
  }
  const faceFoes = pairedBattleFoes();
  /* 2026-08-14: 접근 이동은 **짝(focus) 하나만** 따라 걷는다.
   * 전에는 걸린 전투마다 closeIn(b.a,b.b)를 불러, 다중 교전 부대가 한 틱에 여러 방향으로
   * 걸음을 겹쳐 밟았다 — 이동량 상한이 교전 수×기본속도가 되고 방향은 지그재그가 된다.
   * 그런데 타격은 짝에게만 허용되므로(duel·추가타의 focus 게이트) 짝 아닌 상대를 향한
   * 걸음은 전부 "때리지도 못할 곳으로의 배회"였다. 공성(부대당 3~5교전)에서
   * 부대가 전투는 안 하고 이리저리 몰려다니던 원인. 사거리 밖인 쪽이 걸어 들어가고
   * 닿는 쪽은 closeIn 첫 줄에서 바로 나간다 — 그 계약은 그대로다. */
  for (const [s, hit] of faceFoes) {
    if (s.state === 'battle' && hit.foe.state === 'battle') closeIn(s, hit.foe, gdt);
  }
  syncPlayerTargetIndicator(faceFoes);
  syncBattleFocusVisuals(faceFoes);
  spreadBattleCrowds(faceFoes);
  faceCurrentBattleFoes(faceFoes);
  tickEnemySkills(faceFoes);
  // 준비된 battle끼리 다시 짝을 뽑으면 타이머가 어긋날 때 주 상대가 매 타격마다 바뀐다.
  // 화면이 보고 있는 전역 짝을 그 틱의 공격도 그대로 사용한다.
  const duelFoes = faceFoes;
  for (const b of ready) {
    if (b.a.state !== 'battle' || b.b.state !== 'battle') continue;
    duel(b.a, b.b, b, duelFoes);
  }
  // 공격속도 추가타는 부대별 타이머다. 교전 수만큼 타이머를 더하던 옛 루프를 제거한다.
  for (const [s, hit] of pairedBattleFoes()) {
    if (s.state !== 'battle' || hit.foe.state !== 'battle') continue;
    const extra = s.atkSpeedMul - 1;
    if (extra <= 0) continue;
    s.extraTimer = (s.extraTimer || 0) + gdt * extra;
    if (s.extraTimer < DUEL_INTERVAL || !canReach(s, hit.foe)) continue;
    if (s.strike(hit.foe.pos, hit.foe) === false) continue;
    s.extraTimer = 0;
    if (Math.random() < winProb(s, hit.foe)) {
      const c = s.critRoll(duelHitDamage(s, hit.foe));
      hit.foe.loseTroop(gangDmg(c.dmg, hit.foe, hit.battle), c.crit, s);
    }
  }
}
function winProb(a, b) {
  // 1) 병종 상성 기본 승률
  let base = 0.5;
  if (TYPES[a.type].beats === b.type) base = 0.72;
  else if (TYPES[b.type].beats === a.type) base = 0.28;
  // 2) 전투력 = 상성 × 공격력 × 방어력 (공격은 명중, 방어는 생존 → 둘 다 승산에 기여)
  const sa = base * a.atkMul * a.defMul;
  const sb = (1 - base) * b.atkMul * b.defMul;
  return sa / (sa + sb);
}
/* 평타 피해의 단일 경로. 공격·방어 배수의 정본은 Squad.atkMul/defMul 이며,
 * 결투·추가타·스킬이 이 함수를 공유해야 전투 공식 변경 때 한쪽만 어긋나지 않는다. */
function duelHitDamage(attacker, defender, damageMul = 1) {
  return Math.max(1, Math.round(DUEL_DAMAGE * attacker.atkMul / defender.defMul * damageMul));
}
/* 지금 이 순간 그쪽이 상대에게 닿는가 — **자기 사거리**로만 판정한다(2026-08-08 비대칭 전투).
 * 이게 없으면 교전 거리가 '둘 중 긴 쪽'이라 궁병과 붙은 검병이 궁병 거리에서 칼을 휘둘렀다.
 * 궁병은 150m부터 일방적으로 쏘고, 검병·창병은 ENGAGE_RANGE 안으로 들어와야 반격한다. */
function canReach(s, foe) {
  return haversine(s.pos, foe.pos) <= s.engageRange;
}
/* 사거리 밖이면 상대에게 **직선으로 걸어 들어간다**(2026-08-08 리뷰 — 비대칭 전투의 다리).
 * 이게 없으면 전투가 걸린 자리(궁병전은 최대 150m)에서 둘 다 얼어붙어 근접이 영영 못 붙고
 * 일방 사격만 남았다 — startBattle 이 양쪽을 stop() 하고, battle 상태는 경로 전진이 없고,
 * tickAI 도 battle 을 건너뛰어 붙는 통로가 어디에도 없었다. 여기가 유일한 통로다.
 * ⚠ 직선 이동 — 수비대 순찰과 같은 예외다(150m 접근에 경로 서버를 부르면 폭주한다).
 * ⚠ 속도 공식은 squad.tick 의 행군 공식과 같다(도주 3배만 뺀다) — 다르게 쓰면
 *   '전투 중에만 빨라지는' 유령 배수가 생긴다.
 * ⚠ 멈추는 지점은 자기 사거리의 90% — 정확히 사거리에 세우면 부동소수 오차로
 *   canReach 가 참·거짓을 오가며 한 발짝씩 떤다. */
function closeIn(s, foe, gdt) {
  /* 2026-08-18 — WASD 플레이어는 자기 입력으로만 움직인다. 원판에는 wasdMode가 없으므로
   * typeof 가드 뒤에서만 확인한다. */
  if (s.faction === 'player' && typeof wasdMode === 'function' && wasdMode()) return;
  if (canReach(s, foe)) { s.el.classList.remove('walking'); return; }
  const dist = haversine(s.pos, foe.pos);
  const step = Math.min(
    BASE_SPEED * gdt * s.speedMul * s.moveBoost * typeMod(s.type).speed * (1 + s.depotSpeedBonus),
    dist - s.engageRange * 0.9);
  if (step <= 0) return;
  s.pos = offsetPoint(s.pos, step, bearingBetween(s.pos, foe.pos)).slice();
  s.marker.setLngLat(s.pos); s.shadowMarker.setLngLat(s.pos);
  s.el.classList.add('walking');
  // 교전 접근도 대기·타격과 같은 데드존을 탄다. 이동량으로 직접 뒤집으면 두 판정이 매 틱 충돌한다.
  s.el.classList.toggle('flip', squadFacesLeft(s, foe));
}
function duel(a, b, battle, focus = null) {
  // 맨 앞 병사 1명끼리 1:1 결투, 상성·공격력·방어력이 승률 결정
  const aHit = canReach(a, b), bHit = canReach(b, a);
  if (!aHit && !bHit) return;          // 둘 다 못 닿는다 — 서로 노려보는 상태(추격이 붙이면 다시 시작)
  /* 판정 근거는 '닿는가 + 지금 이 상대를 보고 있는가'까지다.
   * strike()의 false(모션 재생 중)는 그림 사정이라 승패에 섞지 않는다 —
   * 섞으면 스킬 시전 직후 결투가 자동 패배가 된다(2026-08-18 리뷰). */
  const aActs = aHit && (!focus || (focus.get(a) && focus.get(a).foe === b));
  const bActs = bHit && (!focus || (focus.get(b) && focus.get(b).foe === a));
  if (!aActs && !bActs) return;
  if (aActs) a.strike(b.pos, b);
  if (bActs) b.strike(a.pos, a);
  /* 한쪽만 닿으면 그쪽이 **무조건** 이긴다(일방적 사격). 승률을 굴리지 않는 이유:
   * 못 닿는 쪽이 이긴다는 것은 '닿지 않는데 피해를 준다'는 뜻이라 규칙과 모순이다. */
  /* focus 밖 상대에겐 반격하지 않는다 — 포위가 유리한 것은 설계다 */
  const pa = !bActs ? 1 : !aActs ? 0 : winProb(a, b);
  const loser = Math.random() < pa ? b : a;
  // 치명타는 **이긴 쪽**이 굴린다. 아이템 보정은 공격자의 것이라 맞는 쪽에서 굴리면
  // 내 아이템으로 적의 피해가 커지는 거꾸로 된 일이 벌어진다.
  const winner = loser === a ? b : a;
  // 이 틱에 이미 다른 교전을 공격한 승자는 같은 타격을 새 상대에게 복제하지 않는다.
  if ((winner === a && !aActs) || (winner === b && !bActs)) return;
  const c1 = winner.critRoll(duelHitDamage(winner, loser));
  if (c1.crit && (winner.faction === 'player' || loser.faction === 'player'))
    log(`💥 [${winner.name}] 치명타! 피해 ×${winner.critMul.toFixed(2).replace(/0$/, '')}`, 't-battle');
  loser.loseTroop(gangDmg(c1.dmg, loser, battle), c1.crit, winner);
  /* 옛 '궁병 추가 사상'(frail 은 2026-08-05 에 폐지) — 여기 있던 35% 추가피해는
   * 유효 체력 -26% 짜리였는데, 그 대가인 선제사격은 1명이라 부대전에서 약 1% 였다.
   * 숨은 확률 굴리기 대신 눈에 보이는 병력 숫자(TYPE_MOD.arc.hp)로 옮겼다. */
}

/* ==================== 플레이어 스킬 ==================== */
function playerSkill1Cost() { return TUNE.MP_MAX * (TUNE.SKILL1_MP_COST ?? 0.1); }
function playerSkill1Damage(attacker, defender) {
  return duelHitDamage(attacker, defender, TUNE.SKILL1_DMG_MUL ?? 2.5);
}
function playerSkill1MobDamage(attacker) {
  return Math.max(1, Math.round((TUNE.MOB_PLAYER_DMG || 1) * attacker.atkMul * (TUNE.SKILL1_DMG_MUL ?? 2.5)));
}
function playerSkill1Cooldown() { return TUNE.SKILL1_COOLDOWN || 5; }
function playerSkill1Allowed(sq = player) { return !!sq && (sq.type === 'inf' || sq.type === 'spear' || sq.type === 'arc'); }
function playerSkillCastAllowed(sq = player) {
  return playerSkill1Allowed(sq) && !sq.combatMotionTimer
    && !['dead', 'retreat', 'ferry'].includes(sq.state);
}
function playerSkillBlockedLog(skillNo) {
  log(player && player.combatMotionTimer
    ? `스킬 ${skillNo}: 이전 공격이 끝난 뒤 사용할 수 있습니다`
    : `스킬 ${skillNo}을 사용할 수 없는 상태입니다`, 't-info');
}
function playerSkillMpEnough(cost) {
  return typeof canSpendMp === 'function'
    ? canSpendMp(cost)
    : (typeof playerMp === 'number' && playerMp >= cost);
}
function playerSkillCastFeedback(skillNo) {
  if (typeof playerSkillCastFx === 'function') playerSkillCastFx(skillNo); // 링 등 부가 연출(비공유 hit_fx.js)
  const mul = Number(TUNE[`SKILL${skillNo}_CAST_SHAKE_MUL`] ?? 1);
  if (!(mul > 0)) return;
  if (typeof triggerSkillScreenShake === 'function') triggerSkillScreenShake(mul);
}
function playerSkill1CooldownRemain() {
  return player ? Math.max(0, (player.skill1ReadyAt || 0) - gameTime) : 0;
}
function playerSkill1Battle() {
  if (!playerSkill1Allowed() || ['dead', 'retreat', 'ferry'].includes(player.state)) return null;
  const hits = [];
  if (player.state === 'battle') {
    for (const battle of battles) {
      const foe = battle.a === player ? battle.b : battle.b === player ? battle.a : null;
      if (!foe || foe.state !== 'battle' || !canReach(player, foe)) continue;
      hits.push({ kind: 'squad', foe, battle });
    }
  }
  /* 2026-08-22 — 클릭 대상이 없거나 풀렸어도 사거리 안의 가장 가까운 공격 가능 몹을 강타한다. */
  if (typeof mobs !== 'undefined' && Array.isArray(mobs)) {
    const engageRange = typeof mobEngageRange === 'function' ? mobEngageRange() : (TUNE.MOB_HUNT_RADIUS || 150);
    const pickable = m => m && !m.dead && !m.isLair
      && haversine(player.pos, m.pos) <= engageRange
      && (typeof playerCanAttackMob !== 'function' || playerCanAttackMob(m));
    const aimed = typeof mobTarget !== 'undefined' && pickable(mobTarget) ? mobTarget : null;
    const near = aimed || mobs.filter(pickable)
      .sort((a, b) => haversine(player.pos, a.pos) - haversine(player.pos, b.pos))[0] || null;
    if (near) hits.push({ kind: 'mob', foe: near, battle: null });
  }
  hits.sort((a, b) => haversine(player.pos, a.foe.pos) - haversine(player.pos, b.foe.pos));
  return hits[0] || null;
}
/* 스킬1 강타 — 대상이 없어도 시트와 비용·쿨다운은 실행한다. 피해만 현재 교전 대상이 있을 때 준다. */
function usePlayerSkill1() {
  if (!playerSkillCastAllowed()) { playerSkillBlockedLog(1); return false; }
  const remain = playerSkill1CooldownRemain();
  if (remain > 0) { log(`스킬 1 재사용 대기 ${remain.toFixed(1)}초`, 't-info'); return false; }
  const hit = playerSkill1Battle();
  const cost = playerSkill1Cost();
  if (!playerSkillMpEnough(cost)) { log(`공력이 부족합니다 (필요 ${cost})`, 't-info'); return false; }
  if (player.skill1(hit ? hit.foe.pos : null, hit && hit.kind === 'squad' ? hit.foe : null) === false) return false;
  if (typeof playSkillSound === 'function') playSkillSound(player.type, 1);
  if (!spendMp(cost)) { log(`공력이 부족합니다 (필요 ${cost})`, 't-info'); return false; }
  player.skill1ReadyAt = gameTime + playerSkill1Cooldown();
  playerSkillCastFeedback(1);
  const shownDamage = Math.round(player.attackTotal * (TUNE.SKILL1_DMG_MUL ?? 2.5));
  if (!hit) {
    log('⚔️ 스킬 1 강타 발동! 대상 없음', 't-battle');
  } else if (hit.kind === 'mob') {
    const c = player.critRoll(playerSkill1MobDamage(player));
    const killed = damageMob(hit.foe, c.dmg, c.crit, shownDamage);
    if (!killed) hit.foe.aggro = true;
  } else {
    const c = player.critRoll(playerSkill1Damage(player, hit.foe));
    hit.foe.loseTroop(gangDmg(c.dmg, hit.foe, hit.battle), c.crit, player, shownDamage);
  }
  if (hit) log(`⚔️ 스킬 1 강타! 공격력 ×${TUNE.SKILL1_DMG_MUL ?? 2.5}`, 't-battle');
  updateHUD();
  return true;
}

function playerSkill2Cost() { return TUNE.MP_MAX * (TUNE.SKILL2_MP_COST ?? 0.1); }
function playerSkill2Damage(attacker, defender) {
  return duelHitDamage(attacker, defender, TUNE.SKILL2_DMG_MUL ?? 2.5);
}
function playerSkill2MobDamage(attacker) {
  return Math.max(1, Math.round((TUNE.MOB_PLAYER_DMG || 1) * attacker.atkMul * (TUNE.SKILL2_DMG_MUL ?? 2.5)));
}
function playerSkill2Radius() { return Math.max(1, TUNE.SKILL2_RADIUS || 60); }
/* 2026-08-26 — 플레이어 광역기를 넓혀도 적군 난이도가 함께 뛰지 않도록 반경을 분리한다. */
function enemySkill2Radius() {
  return Math.max(1, typeof TUNE === 'object'
    ? (TUNE.ENEMY_SKILL2_RADIUS ?? TUNE.SKILL2_RADIUS ?? 60) : 60);
}
function playerSkill2Cooldown() { return TUNE.SKILL2_COOLDOWN || 5; }
function playerSkill2CooldownRemain() {
  return player ? Math.max(0, (player.skill2ReadyAt || 0) - gameTime) : 0;
}

/* 적군은 공력 없이 스킬1·2 중 하나를 쓴다. 둘을 각각 돌리면 같은 순간 두 번 발동해
 * "플레이어 빈도의 절반"이 아니게 되므로 공용 쿨다운 하나만 둔다. */
function enemySkillCooldown() {
  const mul = typeof TUNE === 'object' ? (TUNE.ENEMY_SKILL_COOLDOWN_MUL ?? 2) : 2;
  return Math.max(0.1, Math.min(playerSkill1Cooldown(), playerSkill2Cooldown()) * Math.max(0, mul));
}
function enemySkillDamageMul(skillNo) {
  const playerMul = skillNo === 1
    ? (typeof TUNE === 'object' ? (TUNE.SKILL1_DMG_MUL ?? 2.5) : 2.5)
    : (typeof TUNE === 'object' ? (TUNE.SKILL2_DMG_MUL ?? 2.5) : 2.5);
  const enemyMul = typeof TUNE === 'object' ? (TUNE.ENEMY_SKILL_DAMAGE_MUL ?? 0.7) : 0.7;
  return playerMul * Math.max(0, enemyMul);
}
function enemySkillAreaTargets(caster) {
  const kingdom = squadKingdom(caster), radius = enemySkill2Radius();
  const all = (player ? [player] : []).concat(enemies || []);
  return all.filter(target => target && target !== caster
    && target.state !== 'dead' && target.state !== 'retreat'
    && squadKingdom(target) !== kingdom && haversine(caster.pos, target.pos) <= radius)
    .sort((a, b) => haversine(caster.pos, a.pos) - haversine(caster.pos, b.pos));
}
function enemySkillHit(caster, target, skillNo) {
  const battle = battles.find(b => (b.a === caster && b.b === target) || (b.b === caster && b.a === target));
  const mul = enemySkillDamageMul(skillNo);
  const c = caster.critRoll(duelHitDamage(caster, target, mul));
  const dmg = battle ? gangDmg(c.dmg, target, battle) : c.dmg;
  const shown = Math.round(caster.attackTotal * mul);
  target.loseTroop(dmg, c.crit, caster, shown);
}
function tickEnemySkills(focus = pairedBattleFoes()) {
  for (const [caster, hit] of focus) {
    if (!caster || caster.faction === 'player' || caster.state !== 'battle'
        || !playerSkill1Allowed(caster) || gameTime < (caster.enemySkillReadyAt || 0)) continue;
    const one = hit && hit.foe && hit.foe.state === 'battle' && canReach(caster, hit.foe) ? hit.foe : null;
    const area = enemySkillAreaTargets(caster);
    if (!one && !area.length) continue;
    const skillNo = one && area.length ? (Math.random() < 0.5 ? 1 : 2) : one ? 1 : 2;
    const targets = skillNo === 1 ? [one] : area;
    const primary = targets[0];
    if (!primary) continue;
    const cast = skillNo === 2 ? caster.skill2 : caster.skill1;
    if (typeof cast !== 'function' || cast.call(caster, primary.pos, primary) === false) continue;
    caster.enemySkillReadyAt = gameTime + enemySkillCooldown();
    for (const target of targets) {
      if (target && target.state !== 'dead') enemySkillHit(caster, target, skillNo);
    }
    if (targets.includes(player)) {
      log(`⚠️ [${caster.name}] 적군 스킬 ${skillNo}! 피해 ${Math.round((TUNE.ENEMY_SKILL_DAMAGE_MUL ?? 0.7) * 100)}%`, 't-battle');
    }
  }
}
function playerSkill2Targets() {
  if (!playerSkill1Allowed() || ['dead', 'retreat', 'ferry'].includes(player.state)) return [];
  const radius = playerSkill2Radius();
  const targets = enemies
    .filter(e => e && e.state !== 'dead' && e.state !== 'retreat'
      && e.kingdom !== playerKingdom && haversine(player.pos, e.pos) <= radius)
    .map(foe => ({ kind: 'squad', foe,
      battle: battles.find(b => (b.a === player && b.b === foe) || (b.b === player && b.a === foe)) || null }));
  if (typeof mobs !== 'undefined') {
    for (const mob of mobs) {
      if (!mob || mob.dead || mob.isLair || haversine(player.pos, mob.pos) > radius
          || (typeof playerCanAttackMob === 'function' && !playerCanAttackMob(mob))) continue;
      targets.push({ kind: 'mob', foe: mob, battle: null });
    }
  }
  targets.sort((a, b) => haversine(player.pos, a.foe.pos) - haversine(player.pos, b.foe.pos));
  return targets;
}
/* 스킬2 범위공격 — 주변 적 전체를 타격한다. 대상이 없어도 시트와 비용·쿨다운은 실행한다. */
function usePlayerSkill2() {
  if (!playerSkillCastAllowed()) { playerSkillBlockedLog(2); return false; }
  const remain = playerSkill2CooldownRemain();
  if (remain > 0) { log(`스킬 2 재사용 대기 ${remain.toFixed(1)}초`, 't-info'); return false; }
  const hits = playerSkill2Targets();
  const cost = playerSkill2Cost();
  if (!playerSkillMpEnough(cost)) { log(`공력이 부족합니다 (필요 ${cost})`, 't-info'); return false; }
  const primary = hits[0] || null;
  if (player.skill2(primary ? primary.foe.pos : null,
      primary && primary.kind === 'squad' ? primary.foe : null) === false) return false;
  if (typeof playSkillSound === 'function') playSkillSound(player.type, 2);
  if (!spendMp(cost)) { log(`공력이 부족합니다 (필요 ${cost})`, 't-info'); return false; }
  player.skill2ReadyAt = gameTime + playerSkill2Cooldown();
  playerSkillCastFeedback(2);
  const shownDamage = Math.round(player.attackTotal * (TUNE.SKILL2_DMG_MUL ?? 2.5));
  for (const hit of hits) {
    if (hit.kind === 'mob') {
      if (hit.foe.dead) continue;
      const c = player.critRoll(playerSkill2MobDamage(player));
      const killed = damageMob(hit.foe, c.dmg, c.crit, shownDamage);
      if (!killed) hit.foe.aggro = true;
      if (typeof mobTarget !== 'undefined' && !mobTarget && !killed) mobTarget = hit.foe;
      continue;
    }
    if (hit.foe.state === 'dead') continue;
    const c = player.critRoll(playerSkill2Damage(player, hit.foe));
    hit.foe.loseTroop(gangDmg(c.dmg, hit.foe, hit.battle), c.crit, player, shownDamage);
  }
  log(`⚔️ 스킬 2 범위공격! ${hits.length}개 대상 · 반경 ${playerSkill2Radius()}m`, 't-battle');
  updateHUD();
  return true;
}

function playerSkill3Cost() { return TUNE.MP_MAX * (TUNE.SKILL3_MP_COST ?? 0.1); }
function playerSkill3HitCount() { return Math.max(2, Math.round(TUNE.SKILL3_HITS || 2)); }
function playerSkill3SplitDamage(total) {
  const count = playerSkill3HitCount();
  const whole = Math.max(count, Math.round(total));
  const base = Math.floor(whole / count), extra = whole - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < extra ? 1 : 0));
}
function playerSkill3Damage(attacker, defender) {
  return playerSkill3SplitDamage(duelHitDamage(attacker, defender, TUNE.SKILL3_DMG_MUL ?? 2.5));
}
function playerSkill3MobDamage(attacker) {
  const total = (TUNE.MOB_PLAYER_DMG || 1) * attacker.atkMul * (TUNE.SKILL3_DMG_MUL ?? 2.5);
  return playerSkill3SplitDamage(total);
}
function playerSkill3Cooldown() { return TUNE.SKILL3_COOLDOWN || 5; }
function playerSkill3CooldownRemain() {
  return player ? Math.max(0, (player.skill3ReadyAt || 0) - gameTime) : 0;
}
const playerSkill3HitTimers = new Set();
function playerSkill3CastEpoch() {
  return typeof gameEpoch === 'number' ? gameEpoch : null;
}
function playerSkill3CastActive(caster, castEpoch) {
  if (!caster || player !== caster || caster.state === 'dead') return false;
  return castEpoch == null || (typeof gameEpoch === 'number' && gameEpoch === castEpoch);
}
function playerSkill3ScheduleHit(callback, gapMs) {
  if (!(gapMs > 0)) { callback(); return 0; }
  const timer = setTimeout(() => {
    playerSkill3HitTimers.delete(timer);
    callback();
  }, gapMs);
  playerSkill3HitTimers.add(timer);
  return timer;
}
/* 스킬3 연속기 — 한 시트 안에서 빠르게 두 번 타격한다. 총 기본 피해는 평타의 2.5배다. */
function usePlayerSkill3() {
  if (!playerSkillCastAllowed()) {
    playerSkillBlockedLog(3); return false;
  }
  const remain = playerSkill3CooldownRemain();
  if (remain > 0) { log(`스킬 3 재사용 대기 ${remain.toFixed(1)}초`, 't-info'); return false; }
  const hit = playerSkill1Battle();
  const cost = playerSkill3Cost();
  if (!playerSkillMpEnough(cost)) { log(`공력이 부족합니다 (필요 ${cost})`, 't-info'); return false; }
  if (player.skill3(hit ? hit.foe.pos : null, hit && hit.kind === 'squad' ? hit.foe : null) === false) return false;
  if (typeof playSkillSound === 'function') playSkillSound(player.type, 3);
  if (!spendMp(cost)) { log(`공력이 부족합니다 (필요 ${cost})`, 't-info'); return false; }
  player.skill3ReadyAt = gameTime + playerSkill3Cooldown();
  playerSkillCastFeedback(3);
  if (hit) {
    const caster = player, castEpoch = playerSkill3CastEpoch();
    const shownHits = playerSkill3SplitDamage(caster.attackTotal * (TUNE.SKILL3_DMG_MUL ?? 2.5));
    const damages = hit.kind === 'mob' ? playerSkill3MobDamage(caster) : playerSkill3Damage(caster, hit.foe);
    /* 2026-08-25 — 2타부터는 실시간 간격을 두고 떨어뜨린다. 동기 루프로 한 번에 넣으면
     * 피해 숫자가 같은 자리에 겹쳐 1타로 보인다. 대상·플레이어가 그 사이 죽으면 남은
     * 타격은 버린다(원래 루프의 break 와 같은 규칙). gangDmg 는 끝난 battle 을 받아도
     * indexOf 미발견 → 배수 1 이라 안전하다. */
    const gapMs = Math.max(0, Number(TUNE.SKILL3_HIT_GAP_MS ?? 140));
    const applyHit = i => {
      if (i >= damages.length) return;
      if (!playerSkill3CastActive(caster, castEpoch)) return;
      if ((hit.kind === 'mob' && hit.foe.dead) || (hit.kind === 'squad' && hit.foe.state === 'dead')) return;
      const c = caster.critRoll(damages[i]);
      if (hit.kind === 'mob') {
        const killed = damageMob(hit.foe, c.dmg, c.crit, shownHits[i]);
        if (!killed) hit.foe.aggro = true;
      } else {
        hit.foe.loseTroop(gangDmg(c.dmg, hit.foe, hit.battle), c.crit, caster, shownHits[i]);
      }
      if (i + 1 < damages.length) playerSkill3ScheduleHit(() => applyHit(i + 1), gapMs);
    };
    applyHit(0);
  }
  log(`⚔️ 스킬 3 연속기! ${playerSkill3HitCount()}연속 · 총 피해 ×${TUNE.SKILL3_DMG_MUL ?? 2.5}`
    + (hit ? '' : ' · 대상 없음'), 't-battle');
  updateHUD();
  return true;
}

let playerSkill4Until = 0;
function playerSkill4Cost() { return TUNE.MP_MAX * (TUNE.SKILL4_MP_COST ?? 0.1); }
function playerSkill4Cooldown() { return TUNE.SKILL4_COOLDOWN || 5; }
function playerSkill4DurationMs() { return Math.max(1000, TUNE.SKILL4_DURATION_MS || 60000); }
function playerSkill4CooldownRemain() {
  return player ? Math.max(0, (player.skill4ReadyAt || 0) - gameTime) : 0;
}
function playerSkill4RemainMs(now = Date.now()) { return Math.max(0, playerSkill4Until - now); }
function playerSkill4Multiplier(now = Date.now()) {
  return playerSkill4RemainMs(now) > 0 ? (TUNE.SKILL4_MUL ?? 1.5) : 1;
}
function resetPlayerSkills() {
  playerSkill4Until = 0;
  for (const timer of playerSkill3HitTimers) clearTimeout(timer);
  playerSkill3HitTimers.clear();
}
function usePlayerSkill4() {
  if (!playerSkillCastAllowed()) {
    playerSkillBlockedLog(4); return false;
  }
  const remain = playerSkill4CooldownRemain();
  if (remain > 0) { log(`스킬 4 재사용 대기 ${remain.toFixed(1)}초`, 't-info'); return false; }
  const cost = playerSkill4Cost();
  if (!playerSkillMpEnough(cost)) { log(`공력이 부족합니다 (필요 ${cost})`, 't-info'); return false; }
  if (player.skill4(null, null) === false) return false;
  if (typeof playSkillSound === 'function') playSkillSound(player.type, 4);
  if (!spendMp(cost)) { log(`공력이 부족합니다 (필요 ${cost})`, 't-info'); return false; }
  player.skill4ReadyAt = gameTime + playerSkill4Cooldown();
  playerSkill4Until = Date.now() + playerSkill4DurationMs();
  playerSkillCastFeedback(4);
  const mul = TUNE.SKILL4_MUL ?? 1.5;
  log(`🔥 스킬 4 강화! 1분간 공격·방어·치명타 계열 ×${mul}`, 't-battle');
  updateHUD();
  return true;
}
function nextRank() {
  return player && player.rankIdx < RANKS.length - 1 ? RANKS[player.rankIdx + 1] : null;
}
/* 승급 재화인 전과. 적 부대=1, 소굴 몹=0.25를 같은 값에 합산한다.
 * 소수 덧셈 오차(0.25 × 40 = 9.999...)가 승급을 막지 않도록 매번 정규화한다. */
function meritText(value = wins) {
  const n = Math.round((Number(value) || 0) * 100) / 100;
  return Number.isInteger(n) ? String(n) : String(n).replace(/0+$/, '');
}
function addWarMerit(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return wins;
  wins = Math.round((wins + n) * 100) / 100;
  const hud = document.getElementById('hud-wins');
  if (hud) hud.textContent = meritText();
  return wins;
}
function updatePromoteBtn() {
  const btn = document.getElementById('promote-btn');
  const nr = nextRank();
  if (nr && wins >= nr.need) {
    btn.disabled = false;
    btn.textContent = nr.elite
      ? `${TYPES[player.type].eliteName} 전직 (병력 ${nr.troops}·공방 ×1.25)`
      : `${nr.name} 승급 (병력 ${nr.troops})`;
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
  updateMeritLeft();
}
/* 2026-08-26 — 전직까지 남은 전과를 "적 몇 · 몹 몇" 으로 풀어 장착창에 띄운다.
 * 적 1 : 몹 0.25 라 같은 숫자도 4배 차이인데 그 사실이 화면 어디에도 없었다. */
function updateMeritLeft() {
  const el = document.getElementById('merit-left');
  if (!el) return;
  const nr = nextRank();
  if (!nr) {
    el.className = 'merit-left ready';
    el.textContent = player && player.mounted
      ? '🏆 최고 계급 · 기병' : '🐎 기마훈련소에서 기병 전직 가능';
    el.classList.remove('hidden');
    return;
  }
  const remain = Math.max(0, nr.need - wins);
  const label = nr.elite ? '특임대 전직' : nr.name + ' 승급';
  if (remain <= 0) {
    el.className = 'merit-left ready';
    el.textContent = '⭐ ' + label + ' 가능! 전직 버튼을 누르세요';
  } else {
    el.className = 'merit-left';
    el.innerHTML = label + '까지 전과 <b>' + meritText(remain) + '</b>'
      + ' — 적 부대 <b>' + Math.ceil(remain) + '</b>'
      + ' 또는 몹 <b>' + Math.ceil(remain / 0.25) + '</b>';
  }
  el.classList.remove('hidden');
}
function playerJoinedEnemyBattle(e) {
  return !!(player && e && battles.some(b => (b.a === player && b.b === e) || (b.b === player && b.a === e)));
}
function playerCreditedEnemyDefeat(e, playerJoined = false) {
  return !!(player && e && (playerJoined || !e.lastFoe || e.lastFoe === player));
}
function onEnemyGone(e, outcome = null) {
  // 2026-08-20: 연습 전장 부대는 본편 증원·전과·격파 로그에 반영하지 않는다.
  if (e && e.tutorialUnit) return;
  const defeated = !!(outcome && outcome.defeated);
  const playerJoined = !!(outcome && outcome.playerJoined);
  const playerCredit = defeated && playerCreditedEnemyDefeat(e, playerJoined);
  // 성 수비군 격파 = 성 함락 — 일반 처치 카운트/증원 대신 함락 보상 + 재공격 쿨다운
  if (e.cityDefender) {
    const city = e.cityDefender;
    delete cityDefenders[city];
    cityAttackCd[city] = Date.now() + TUNE.CITY_ATTACK_CD_HOURS * 3600 * 1000;
    if (playerCredit && typeof recordPlayerKill === 'function') {
      recordPlayerKill(e.pos);
      if (typeof rewardPlayerKillMp === 'function') rewardPlayerKillMp();
    }
    const baseLoot = Math.round(TUNE.VILLAGE_GOLD * 5);
    const rewardLoot = playerCredit && typeof killStreakGoldAmount === 'function'
      ? killStreakGoldAmount(baseLoot) : baseLoot;
    const loot = player ? addGold(rewardLoot) : 0;
    if (player) updateHUD();
    floatText(player ? player.pos : e.pos, `🏆 ${city} 함락! +${loot}냥`, true);
    if (typeof playEtcSound === 'function') playEtcSound('castleFall');
    log(`🏆 ${city} 함락! 수비군 전멸 — +${loot}냥 · ${TUNE.CITY_ATTACK_CD_HOURS}시간 재공격 불가`, 't-win');
    /* 2026-08-23 — 성을 무너뜨리고 금만 받던 보상에 확정 상급 버프 전리품을 더한다. */
    if (playerCredit && typeof grantBuffItem === 'function') {
      const n = Math.max(0, Math.floor(Number(
        typeof TUNE === 'object' ? (TUNE.CITY_BUFF_ITEMS ?? 2) : 2)));
      for (let i = 0; i < n; i++) grantBuffItem(player ? player.pos : e.pos, 6, `${city} 함락 전리품`);
    }
    if (playerCredit && typeof grantMpPotion === 'function') {
      const mp = Math.max(0, Math.floor(Number(
        typeof TUNE === 'object' ? (TUNE.MP_POTION_CITY ?? 2) : 2)));
      for (let i = 0; i < mp; i++) grantMpPotion(player ? player.pos : e.pos, 6, `${city} 함락 전리품`);
    }
    return;
  }
  // 아군 수비대가 죽은 것은 '전과'가 아니다 — 손실이다 (아군 동에도 수비대가 서므로 여기로 들어온다)
  if (e.kingdom === playerKingdom) {
    log(`🛡 아군 [${e.name}] 전멸 — 방어선이 뚫렸습니다`, 't-battle');
    return; // 재편성은 tickGarrison이 담당
  }
  // 처치 귀속 — AI가 잡은 부대(lastFoe가 플레이어가 아님)는 플레이어 승수·격파 로그를 타지 않는다.
  // lastFoe가 없으면(콘솔 e.die() 등) 종전대로 플레이어 전과로 간주한다.
  if (e.lastFoe && e.lastFoe !== player && !playerJoined) {
    const kk = e.lastFoe.kingdom && KINGDOMS[e.lastFoe.kingdom];
    if (kk) log(`💀 [${e.name}] ${kk.label.split(' ')[0]}군에게 전멸`, 't-info');
    // 전사 보충 — 진영 야전 상한(AI_FIELD_CAP) 내에서만. 전쟁이 계속되도 부대가 증발하지 않는다.
    // ⚠ 영웅(e.hero)은 야전부대가 아니다 — 여기서 보충하면 진영당 1명 규칙이 깨진다.
    //   영웅의 부활은 territory.js tickHero 가 따로 맡는다. (부모판엔 hero 가 없어 늘 undefined)
    if (!e.garrison && !e.hero) {
      const ep = gameEpoch, k = e.kingdom;
      setTimeout(() => {
        if (ep !== gameEpoch) return;
        const n = enemies.filter(x => x.kingdom === k && !x.garrison && !x.hero && x.state !== 'dead').length;
        if (n < TUNE.AI_FIELD_CAP) spawnOneEnemy(null, k, true);
      }, 8000);
    }
    return;
  }
  if (playerCredit && typeof recordPlayerKill === 'function') {
    recordPlayerKill(e.pos);
    if (typeof rewardPlayerKillMp === 'function') rewardPlayerKillMp();
  }
  /* 2026-08-23 — 플레이어가 격파한 부대와 던전 원정대에도 버프 전리품 굴림을 연다. */
  if (playerCredit && typeof grantBuffItem === 'function' && typeof squadDropTier === 'function') {
    grantBuffItem(e.pos, squadDropTier(), `적 부대 [${e.name}] 격파`,
      (typeof TUNE === 'object' ? (TUNE.SQUAD_BUFF_ITEM_DROP ?? 0.2) : 0.2));
  }
  if (playerCredit && typeof grantMpPotion === 'function' && typeof squadDropTier === 'function') {
    grantMpPotion(e.pos, squadDropTier(), `적 부대 [${e.name}] 격파`,
      (typeof TUNE === 'object' ? (TUNE.MP_POTION_SQUAD_DROP ?? 0.3) : 0.3));
  }
  addWarMerit(1);
  log(`🎉 적 부대 [${e.name}] 격파! (전과 +1 · 누적 ${meritText()})`, 't-win');
  floatText(player ? player.pos : e.pos, '승리!', true);
  const nr = nextRank();
  if (nr && wins >= nr.need) log(`⭐ ${nr.elite ? TYPES[player.type].eliteName + ' 전직' : nr.name + ' 승급'} 가능!`, 't-win');
  updatePromoteBtn();
  // 일정 시간 후 새 적 부대 증원 — 수비대 격파는 증원을 부르지 않음
  // (수비대는 판마다 수십 부대라, 사냥할 때마다 배회 부대가 폭증한다. 리스폰은 tickGarrison 담당)
  // gameEpoch 가드: 주소변경 재시작 시 이전 게임의 예약 스폰이 새 게임에 유입되는 것 방지
  if (!e.garrison && !e.hero) {
    const ep = gameEpoch;
    setTimeout(() => { if (ep === gameEpoch) spawnOneEnemy(); }, 8000);
  }
}

/* ==================== 전선 ==================== */
function addFrontline(pos) {
  // 전선 급행 판정용 좌표만 보관한다. 같은 대량전 안의 가까운 교전은 한 점으로 합쳐
  // nearFrontline()의 선형 검색 비용과 장시간 전투 중 좌표 누적을 제한한다.
  const mergeRadius = Math.min(250, FRONTLINE_RADIUS * 0.25);
  const nearby = frontlines.find(f => haversine(pos, f.pos) <= mergeRadius);
  if (nearby) {
    nearby.pos = pos.slice();
    nearby.expire = gameTime + FRONTLINE_LINGER;
    return;
  }
  frontlines.push({ pos: pos.slice(), expire: gameTime + FRONTLINE_LINGER });
  if (frontlines.length > 64) frontlines.splice(0, frontlines.length - 64);
}
function tickFrontlines() {
  frontlines = frontlines.filter(f => gameTime <= f.expire);
}
function nearFrontline(pos) {
  return frontlines.some(f => haversine(pos, f.pos) <= FRONTLINE_RADIUS);
}
function frontlineRushOn(pos) {
  // 전선 급행 아이템이 정해질 때 별도 조건을 연결한다. 인삼과는 중첩·공유하지 않는다.
  return false;
}
function setFrontBadge(on) {
  document.getElementById('front-badge').classList.toggle('hidden', !on);
}

/* ==================== 공격 타겟팅 (호버 + 좌클릭) ==================== */
let markedPlayerTarget = null;
function setTargetRing(enemy) {
  if (!enemy || !enemy.el) { clearTargetRing(); return; }
  if (markedPlayerTarget === enemy) return;
  clearTargetRing();
  markedPlayerTarget = enemy;
  const ringSize = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.TARGET_RING_SIZE_PX ?? 68) : 68));
  const pulseMs = Math.max(1, Number(typeof TUNE === 'object' ? (TUNE.TARGET_RING_PULSE_MS ?? 900) : 900));
  const hpScale = Math.max(1, Number(typeof TUNE === 'object' ? (TUNE.TARGET_HP_SCALE ?? 1.35) : 1.35));
  enemy.el.style.setProperty('--target-ring-size', `${ringSize}px`);
  enemy.el.style.setProperty('--target-ring-pulse', `${pulseMs}ms`);
  enemy.el.style.setProperty('--target-hp-scale', String(hpScale));
  enemy.el.classList.add('player-target');
}
function clearTargetRing() {
  if (!markedPlayerTarget) return;
  const el = markedPlayerTarget.el;
  if (el) {
    el.classList.remove('player-target');
    el.style.removeProperty('--target-ring-size');
    el.style.removeProperty('--target-ring-pulse');
    el.style.removeProperty('--target-hp-scale');
  }
  markedPlayerTarget = null;
}
function syncPlayerTargetIndicator(focus = null) {
  let target = null;
  if (player && player.state === 'battle') {
    const hit = (focus || pairedBattleFoes()).get(player);
    if (hit && hit.foe && hit.foe.state !== 'dead') target = hit.foe;
  } else if (player && player.attackTarget && player.attackTarget.state !== 'dead') {
    target = player.attackTarget;
  }
  if (target) setTargetRing(target);
  else clearTargetRing();
}
function playerTargetLeash() {
  return Math.max(1, typeof TUNE === 'object' ? (TUNE.PLAYER_TARGET_LEASH ?? 300) : 300);
}
function playerTargetBeyondLeash(target, from = player && player.pos) {
  return !!(target && from && target.pos && haversine(from, target.pos) > playerTargetLeash());
}
function releasePlayerAttackTarget(message = '') {
  if (!player || !player.attackTarget) return false;
  player.attackTarget = null;
  if (player.state === 'moving' && player.path) player.stop();
  clearTargetRing(); setFrontBadge(false);
  if (message) log(message, 't-info');
  return true;
}
async function commandAttack(enemy) {
  if (!player || enemy.state === 'dead') return;
  // 아군 수비대도 faction 'enemy'로 그려진다(같은 Squad 클래스) → 아군은 때리지 않는다
  if (enemy.kingdom === playerKingdom) { log(`🛡 [${enemy.name}]은 아군입니다`, 't-info'); return; }
  if (player.state === 'battle') {
    if (pairInBattle(player, enemy)) { log(`⚔️ 이미 [${enemy.name}]과 교전 중입니다`, 't-info'); return; }
    if (playerBattleCapReached()) { log(`⚔️ 지금은 ${player.tutorialEnemyCap}개 부대와 교전 중입니다`, 't-info'); return; }
    const range = Math.max(player.engageRange, enemy.engageRange);
    if (haversine(player.pos, enemy.pos) <= range) {
      startBattle(player, enemy);
      if (typeof tutorialNoteAttack === 'function') tutorialNoteAttack(enemy);
      log(`⚔️ [${enemy.name}]과의 전투에 가세합니다!`, 't-battle');
    } else {
      log('⚔️ 기존 교전 중에는 사거리 안의 적 전투에만 가세할 수 있습니다', 't-info');
    }
    return;
  }
  if (['dead', 'retreat', 'ferry'].includes(player.state)) return;
  if (playerTargetBeyondLeash(enemy)) {
    log(`🎯 공격 목표가 너무 멉니다 — ${playerTargetLeash()}m 안에서 지정하세요`, 't-info');
    return;
  }
  // 몹 추격과 부대 타겟팅이 동시에 걸리면 tickMobFight(2.5초)와 tickTargeting(5초)이
  // 서로 다른 목적지로 번갈아 재경로를 잡는다 → 부대 타겟이 우선, 몹 추격은 해제
  mobTarget = null;
  player.attackTarget = enemy;
  if (typeof tutorialNoteAttack === 'function') tutorialNoteAttack(enemy);
  player.retargetCd = 0;
  setTargetRing(enemy);
  log(`🎯 [${enemy.name}] 공격 목표 지정! 접근합니다`, 't-battle');
  const toFront = frontlineRushOn(enemy.pos);
  setFrontBadge(toFront);
  const reached = await player.moveTo(enemy.pos.slice(), player.moveMul);
  if (reached && haversine(reached, enemy.pos) > 1) {
    player.attackTarget = null; clearTargetRing(); setFrontBadge(false);
    log('🌊 한강 너머 부대는 걸어서 공격할 수 없습니다 — 나룻배를 이용하세요', 't-info');
  }
}
function tickTargeting(dt) { // 타겟이 움직이면 주기적으로 재추적
  if (!player || !player.attackTarget) { syncPlayerTargetIndicator(); return; }
  const t = player.attackTarget;
  if (t.state === 'dead' || player.state === 'dead') {
    releasePlayerAttackTarget(); syncPlayerTargetIndicator(); return;
  }
  if (player.state === 'battle') {
    player.attackTarget = null; syncPlayerTargetIndicator(); return;
  }
  if (playerTargetBeyondLeash(t)) {
    releasePlayerAttackTarget(`🎯 목표와 ${playerTargetLeash()}m 이상 멀어져 타겟을 해제했습니다`);
    return;
  }
  player.retargetCd = (player.retargetCd || 0) - dt;
  if (player.retargetCd <= 0 && player.state === 'moving' && player.path) {
    player.retargetCd = 5; // 움직이는 목표 위치를 실시간 5초마다 갱신
    const routeEnd = player.path.coords[player.path.coords.length - 1];
    if (haversine(routeEnd, t.pos) > 150) player.moveTo(t.pos.slice(), player.speedMul);
  }
}

/* ==================== 도망 (2026-08-08 · 舊 임의 후퇴를 대체) ====================
 * 옛 모델: [후퇴] 버튼 — 2냥 내고, 퇴로가 뚫렸는지 검사하고, 12초 무적으로 빠져나갔다.
 * 새 모델: **이동 명령이 곧 도망이다.** 버튼도 비용도 퇴로 검사도 없다.
 *   불리하면 그냥 걸어 나가고, 적은 쫓아온다(적 AI 는 HUNT_RANGE 안이면 이미 추격한다).
 *   ⚠ 이게 성립하려면 두 자물쇠가 풀려야 한다 — `Squad.moveTo` 의 상태 검사(squad.js)와
 *     `commandMove` 의 '교전 중 이동 불가'(아래). 둘 중 하나만 풀면 조용히 안 움직인다.
 * ⚠ 30% 자동 퇴각(`startRetreat`)은 **그대로 남는다** — 그건 사실상 전멸이라 게임을 접는 문이고,
 *   여기서 말하는 도망은 30% 위에서 내가 판단해 빠지는 일이다(사용자 결정).
 * ⚠ angleDiff 는 옛 퇴로 부채꼴 검사가 쓰던 함수지만 **지우면 안 된다** —
 *   territory.js 의 거점 밀어내기(siteSpot)가 같은 이름을 쓴다. 이 파일이 먼저 로드돼
 *   전역에 올려 주는 구조라, 여기서 지우면 그쪽이 ReferenceError 로 죽는다. */
function angleDiff(a, b) {
  return Math.abs(((a - b + 540) % 360) - 180);
}
function fleeFromBattle() {
  /* 전투에서 빠져나오기만 한다 — **어디로 갈지는 부르는 쪽이 정한다**(지도를 클릭한 지점).
   * 옛 후퇴는 방향까지 스스로 골라 600m 를 뛰었는데, 그건 '내가 판단해 도망간다'가 아니었다. */
  if (!player || player.state !== 'battle') return false;
  endBattlesOf(player);
  player.state = 'idle';
  player.attackTarget = null; clearTargetRing(); setFrontBadge(false);
  /* 재교전 유예 — 없으면 한 발짝 떼는 순간 사거리(근접 50m·궁병 150m) 안이라 즉시 다시 붙어
   * 도망이라는 행동 자체가 성립하지 않는다. 짧게 준다(사용자 결정: 3게임초).
   * ⚠ 유예가 끝난 뒤에는 순수 거리 싸움이다 — 못 벗어났으면 다시 붙는 게 맞다. */
  player.retreatGrace = (typeof TUNE === 'object' && TUNE.FLEE_GRACE) || 3;
  log('전투에서 이탈합니다 — 적이 쫓아올 수 있습니다', 't-battle');
  return true;
}

/* ==================== 플레이어 이동 명령 ==================== */
function drawPlayerRoute(coords) {
  const src = map.getSource('player-route');
  if (!src) return;
  /* 2026-08-18 — WASD 판은 직접 이동이라 상점·거점의 자동 접근이 내부 경로를 쓰더라도
   * 옛 클릭 이동 점선을 노출하지 않는다. 클래식 판은 wasdMode()가 false라 그대로 보인다. */
  if (typeof wasdMode === 'function' && wasdMode()) coords = null;
  src.setData(coords
    ? { type: 'Feature', geometry: { type: 'LineString', coordinates: coords } }
    : { type: 'FeatureCollection', features: [] });
}
async function commandMove(dest, flagIcon = '🚩', markerKind = 'move') { // flagIcon: 목적지 깃발 (상점 이동은 💰)
  if (!player) return;
  // 교전 중 이동 = 도망(2026-08-08). 막지 않고 전투만 끊고 나서 평소처럼 이동한다.
  if (player.state === 'battle') fleeFromBattle();
  if (player.state === 'ferry') { log('⛵ 승선 중 — 내릴 나루터(⚓)를 클릭하세요', 't-info'); return; }
  if (['dead', 'retreat'].includes(player.state)) return;
  // 수동 이동 명령 = 진행 중이던 적 타겟팅 취소 (이동 중 tickTargeting이 타겟으로 자동 재경로 잡는 버그 방지)
  if (player.attackTarget) { player.attackTarget = null; clearTargetRing(); setFrontBadge(false); log('🎯 타겟 해제 — 지정 위치로 이동합니다', 't-info'); }
  // 몹 교전 해제 (몹 클릭으로 온 호출이면 huntMob이 곧바로 다시 지정한다).
  // ⚠ aggro는 건드리지 않는다 — 추격 재경로도 이 함수를 거치므로 여기서 끄면
  //   쫓기던 몹의 상태가 2.5초마다 깜빡여 도주/추격이 끊긴다. 포기 판정은 MOB_LEASH가 담당.
  mobTarget = null;
  // 말 아이템: 점령지(아군 영토) 안이면 즉시 이동
  if (player.horseCharge) {
    if (factionAt(dest) === playerKingdom) {
      player.horseCharge = false;
      player.stop();
      if (destMarker) { destMarker.remove(); destMarker = null; }
      player.pos = dest.slice();
      player.marker.setLngLat(dest); player.shadowMarker.setLngLat(dest);
      player.guName = guAt(dest);
      floatText(dest, '🐎 순간이동!', true);
      log('🐎 말을 타고 점령지로 즉시 이동했습니다!', 't-win');
      return;
    }
    log('🐴 말은 우리 점령지 안으로만 즉시 이동할 수 있습니다 (지금은 일반 행군)', 't-info');
  }
  if (destMarker) destMarker.remove();
  const el = document.createElement('div');
  el.className = 'dest-flag';
  const inner = document.createElement('span');
  inner.className = 'flag-inner'; // bob은 내부에만 (헌법 1조)
  if (markerKind === 'attack') {
    el.classList.add('attack-target');
    const img = document.createElement('img');
    img.className = 'attack-target-img';
    img.src = 'img/ui/icons/target_a.png';
    img.alt = '공격 목표';
    inner.appendChild(img);
  } else {
    inner.textContent = flagIcon || '';
  }
  el.appendChild(inner);
  destMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(dest).addTo(map);
  // 인삼 효과 중 전선 부근으로 이동할 때만 급행. 실제 ×4.55는 moveBoost가 한 번만 적용한다.
  const toFront = frontlineRushOn(dest);
  setFrontBadge(toFront);
  const mounted = player.mounted;
  log(toFront ? `🔥 전선으로 급행! 이동속도 ×${mounted ? 5 : 3}` : (mounted ? '🐎 기병 기동 — 목적지를 향해 질주' : '🧭 목적지를 향해 행군합니다'), toFront ? 't-battle' : 't-info');
  const reached = await player.moveTo(dest, player.moveMul);
  if (reached && haversine(reached, dest) > 1) {
    log('🌊 한강은 걸어서 건널 수 없습니다 — 나룻배를 이용하세요', 't-info');
  }
}

/* ==================== 적 AI ==================== */
/* from→to 직선상에서 아군 영토에 들어가기 직전 지점 (전선 대치 지점) */
function borderToward(from, to) {
  if (factionAt(from) === playerKingdom) return from.slice();
  let a = from.slice(), b = to.slice();
  if (factionAt(b) !== playerKingdom) return b; // 목적지가 아군 땅이 아니면 그대로
  for (let i = 0; i < 22; i++) {
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (factionAt(mid) !== playerKingdom) a = mid; else b = mid;
  }
  return a;
}
/* 2026-08-18 — 적군도 플레이어 영토로 침공한다. 호출점 호환을 위해 함수 이름은 유지한다. */
function safeEnemyDest(from, dest) {
  return dest.slice();
}
/* 여러 부대가 같은 성·플레이어 좌표를 받으면 마커와 이름표가 한 점에 포개진다. 부대마다
 * 안정적인 슬롯을 주고 목표 둘레에 작은 대형을 만든다. 점령 반경 안에는 그대로 머물며,
 * 물·판 밖 후보는 쓰지 않는다. 플레이어 영토도 침공 대형의 정상 목적지다. */
function formationDest(e, center, radius = 70) {
  const slot = Number.isFinite(e.warSlot) ? e.warSlot : (Number.isFinite(e.aiSlot) ? e.aiSlot : 0);
  const ring = radius + Math.floor((slot % 16) / 8) * radius * 0.55;
  const angle = (slot * 137.508 + 23) % 360;
  for (const da of [0, 35, -35, 70, -70]) {
    const p = offsetPoint(center, ring, angle + da);
    if (guAt(p) && !nearHanRiver(p)) return p;
  }
  return safeEnemyDest(e.pos, center.slice());
}
/* ---------- AI 전쟁 지휘부 — 진영이 돌아가며 서로의 거점에 공세를 편다 ----------
 * 팔콘 4.0식 캠페인 감각의 원천: 플레이어가 없는 곳에서도 전선이 실제로 움직인다.
 * 주기는 실시간 기준이라 게임 배속을 올려도 판단 횟수는 늘지 않는다. */
let warCd = 15, warIdx = 0; // 시작 15초 뒤 첫 공세
function tickWar(dt) {
  warCd -= dt;
  if (warCd > 0) return;
  warCd = TUNE.AI_WAR_EVERY;
  if (!player || player.state === 'dead') return;
  const ks = enemyKingdoms();
  if (ks.length < 2) return; // 서로 싸울 AI가 2진영은 있어야 전쟁이 된다
  const k = ks[warIdx++ % ks.length]; // 진영이 번갈아 공세 (한쪽만 일방적으로 밀리는 것 방지)
  const K = KINGDOMS[k];
  const cap = CAPITAL_POS[K.capital];
  // 목표: 다른 진영 소유 거점. 플레이어 땅도 같은 공세·점령 규칙으로 공격한다.
  const targets = Object.keys(GU_OFFICE).filter(n => {
    const f = guFaction(n);
    /* 강남판의 직선 이동은 한강 본류 앞에서 멈춘다. 수도→목적지가 강에 막히는 동을
     * 공세 목표로 잡으면 부대가 강가에서 영구 대기하므로 처음부터 후보에서 제외한다.
     * 공유 부모판에는 clampMoveBeforeHan 이 없어서 기존 후보 판정을 그대로 쓴다. */
    const canReach = typeof clampMoveBeforeHan !== 'function'
      || haversine(clampMoveBeforeHan(cap, GU_OFFICE[n]), GU_OFFICE[n]) <= 1;
    return n !== '용산구' && f !== k && f !== 'neutral' && canReach;
  });
  if (!targets.length) return;
  // 목표 선정 — '가장 가까운 동'만 노리면 값싼 1★·동맹성만 뺏고 뺏겨 서열(★)이 정지한 채
  // 화면만 소란해진다. ★값/거리 점수 + '1위 진영 견제' 가중(패러독스식 밴드왜건)으로
  // 전쟁이 실제로 서열을 흔들게 한다. dongPoints(동맹성 ½★)는 강남판에만 있어 typeof 가드.
  const starOf = n => ((typeof dongPoints === 'function' ? dongPoints(n) : GU_POINTS[n]) || 0.5);
  const total = {};
  for (const n of Object.keys(GU_OFFICE)) {
    const f = guFaction(n);
    if (f && f !== 'neutral') total[f] = (total[f] || 0) + starOf(n);
  }
  let lead = null, lv = -1; // ★ 1위 진영 — 플레이어도 견제 대상이다
  for (const [f, v] of Object.entries(total)) if (v > lv) { lv = v; lead = f; }
  let target = targets[0], bestScore = -1;
  for (const n of targets) {
    const s = starOf(n) * (guFaction(n) === lead ? TUNE.AI_WAR_LEAD_BIAS : 1)
      / (1 + haversine(cap, GU_OFFICE[n]) / 1500);
    if (s > bestScore) { bestScore = s; target = n; }
  }
  // 공세 부대 소집: 유휴 야전 부대 우선, 모자라면 야전 상한 내에서 수도 증원
  // ⚠ 영웅은 공세에 안 끌려간다 — 자기 영지 순찰·지원이라는 별도 역할을 유지한다.
  const mine = enemies.filter(e => e.kingdom === k && !e.garrison && !e.hero && e.state !== 'dead');
  const party = mine.filter(e => e.state === 'idle' && !inAnyBattle(e) && !e.warTarget)
    .slice(0, TUNE.AI_WAR_PARTY);
  let fielded = mine.length;
  while (party.length < TUNE.AI_WAR_PARTY && fielded < TUNE.AI_FIELD_CAP) {
    const e = spawnOneEnemy(null, k, true);
    if (!e) break;
    party.push(e); fielded++;
  }
  if (!party.length) return;
  party.forEach((e, i) => { e.warTarget = target; e.warSlot = i; e.aiCd = 0; });
  log(`🔥 ${K.label.split(' ')[0]}군 ${party.length}개 부대가 ${target} 공세를 개시!`, 't-battle');
}
function tickAI(dt) { // 실제 시간 기준 — 배속을 올려도 AI 판단 횟수는 늘지 않는다
  tickWar(dt);
  // 적응형 쿨다운: 부대 수에 비례해 개별 결정 주기를 늘려 총 판단량을 일정하게 유지
  const alive = enemies.filter(x => x.state !== 'dead').length;
  const cdScale = Math.max(1, alive / 12);
  for (const e of enemies) {
    if (e.garrison || e.hero) continue; // 수비대는 자리를 지키고, 영웅은 자기 순찰 AI(tickHero)를 쓴다
    if (['dead', 'retreat', 'battle'].includes(e.state)) continue;

    // 서울 밖 이탈만 복귀시킨다. 플레이어 영토 진입은 이제 정상 침공이다.
    e.terrCd = (e.terrCd || 0) - dt;
    if (e.terrCd <= 0) {
      e.terrCd = 2;
      if (!guAt(e.pos)) {
        const cap = CAPITAL_POS[KINGDOMS[e.kingdom].capital];
        e.stop();
        e.moveTo(cap.slice(), 1);
        e.aiCd = 8;
        continue;
      }
    }

    e.aiCd -= dt;
    if (e.aiCd > 0) continue;
    e.aiCd = (5 + Math.random() * 5) * cdScale;
    const playerAlive = player && player.state !== 'dead' && player.state !== 'retreat';
    const distP = playerAlive ? haversine(e.pos, player.pos) : Infinity;
    if (distP < HUNT_RANGE) {
      // 추격 — 플레이어 영토 안까지 들어와 교전을 건다
      e.moveTo(formationDest(e, safeEnemyDest(e.pos, player.pos.slice()), 32), 1);
    } else if (e.warTarget) {
      // 공세 명령 수행 — 목표가 자국 소유가 됐을 때만 해제
      const f = guFaction(e.warTarget);
      if (f === e.kingdom || !GU_OFFICE[e.warTarget]) { e.warTarget = null; e.warSlot = null; }
      else if (e.state === 'idle') e.moveTo(formationDest(e, GU_OFFICE[e.warTarget], 70), 1);
    } else if (e.state === 'idle' && Math.random() < TUNE.AI_ATTACK_CHANCE) {
      // 점령 진군: 자국 소유가 아닌 가장 가까운 구청으로 (플레이어 영토 포함·중립 제외)
      const targets = Object.keys(GU_OFFICE).filter(n =>
        n !== '용산구' && guFaction(n) !== e.kingdom);
      if (targets.length) {
        targets.sort((a, b) => haversine(e.pos, GU_OFFICE[a]) - haversine(e.pos, GU_OFFICE[b]));
        e.moveTo(formationDest(e, GU_OFFICE[targets[0]], 70), 1);
      }
    } else if (e.state === 'idle' || Math.random() < 0.3) {
      // 배회 — 서울 안이면 플레이어 영토도 통과한다 (서울 밖 랜덤워크 표류만 방지)
      for (let i = 0; i < 6; i++) {
        const cand = offsetPoint(e.pos, 400 + Math.random() * 1000, Math.random() * 360);
        if (guAt(cand)) { e.moveTo(cand, 1); break; }
      }
    }
  }
}
let enemyNo = 0;
const enemyCounts = {}; // 국가별 부대 번호
function enemyKingdoms() {
  return Object.keys(KINGDOMS).filter(k => k !== playerKingdom && k !== 'neutral');
}
function spawnOneEnemy(type, kingdom, quiet) {
  if (!player || player.state === 'dead') return;
  const k = kingdom || rand(enemyKingdoms());
  const K = KINGDOMS[k];
  const cap = CAPITAL_POS[K.capital];
  // ⚠ .npc 갈래(영웅)는 제외 — 안 거르면 평범한 적 백인대가 대장군 그림으로 스폰된다.
  //   부모판 TYPES 에는 npc 표시가 붙은 줄이 없어 이 필터가 무해하다(0-diff 유지).
  const t = type || (TEST_ARCHER_ONLY ? 'arc' : rand(Object.keys(TYPES).filter(x => !TYPES[x].npc)));
  // 배치: 절반은 수도 부근, 절반은 아군 영토와 맞닿은 전선 부근
  // (플레이어가 서울 밖 지원군/원군이면 수도 부근만 — 서울 밖 추격 스폰 방지)
  let pos;
  if (!guAt(player.pos) || Math.random() < 0.5) {
    pos = offsetPoint(cap, 300 + Math.random() * 700, Math.random() * 360); // 수도 주둔
  } else {
    const front = borderToward(cap, player.pos.slice()); // 수도→플레이어 방향 전선 지점
    pos = offsetPoint(front, 100 + Math.random() * 400, Math.random() * 360);
  }
  if (factionAt(pos) === playerKingdom) pos = offsetPoint(cap, 300, Math.random() * 360); // 안전장치
  enemyCounts[k] = (enemyCounts[k] || 0) + 1;
  const shortName = K.label.split(' ')[0]; // 강남: '반포'/'압구정'/'잠실'/'대치' · 부모: '고구려'…
  /* 이름 규칙 (2026-08-08 사용자 지시): 舊 `반포군 제12백인대` → **`제12 반포보병`**.
   * '백인대'를 빼고 병종을 드러낸다 — 이름표가 짧아지고 상대 병종이 바로 읽힌다.
   * ⚠ 병종 이름은 TYPES 표에서 가져온다(하드코딩 금지) — 병종을 늘리면 이름도 따라온다. */
  const name = `제${enemyCounts[k]} ${shortName}${TYPES[t].name}`;
  const e = new Squad('enemy', t, pos, name, TUNE.ROAM_ENEMY_TROOPS, k); // 기본 100명
  e.aiSlot = enemyCounts[k] - 1;
  enemies.push(e);
  if (!quiet) log(`🚨 ${shortName} 부대 출현! [${name}]`, 't-battle');
  return e;
}

/* ---------- 스트레스 테스트 / 성능 측정 (콘솔 도구) ----------
 * 로컬 개발에서만 노출 — 외부 배포 시 stressTest(10000) 같은 자해성 호출 차단 */
const IS_LOCAL_DEV = ['localhost', '127.0.0.1', ''].includes(location.hostname); // ''=file://
let perfAcc = { frames: 0, tickMs: 0, since: 0 };
if (IS_LOCAL_DEV) {
window.stressTest = function (n = 100) {
  const ks = enemyKingdoms();
  let made = 0;
  for (let i = 0; i < n; i++) {
    if (spawnOneEnemy(rand(Object.keys(TYPES).filter(x => !TYPES[x].npc)), ks[i % ks.length], true)) made++;
  }
  const alive = enemies.filter(e => e.state !== 'dead').length;
  log(`🧪 스트레스 테스트: AI ${made}기 투입 (현재 총 ${alive}기 가동)`, 't-info');
  perfAcc = { frames: 0, tickMs: 0, since: performance.now() };
  return { spawned: made, alive };
};
window.perfStats = function () {
  const now = performance.now();
  const sec = (now - perfAcc.since) / 1000;
  const s = {
    가동부대: enemies.filter(e => e.state !== 'dead').length + 1,
    평균틱ms: +(perfAcc.tickMs / Math.max(1, perfAcc.frames)).toFixed(2),
    초당틱수: +(perfAcc.frames / Math.max(0.001, sec)).toFixed(1),
    전투수: battles.length,
    마커수: document.querySelectorAll('.maplibregl-marker').length,
  };
  perfAcc = { frames: 0, tickMs: 0, since: now };
  return s;
};
/* 실측 검증용 상태 덤프 — 모듈 스코프 변수(timescale·버프·몹)를 콘솔에서 읽는 읽기 전용 창구.
 * 배속/이동속도/공격속도가 실제로 적용됐는지 눈이 아니라 숫자로 확인할 때 쓴다. */
window.dbgState = function () {
  return {
    timescale, gameTime: +gameTime.toFixed(1),
    state: player ? player.state : null,
    speedMul: player ? player.speedMul : null,
    moveBoost: player ? player.moveBoost : null,
    atkSpeedMul: player ? player.atkSpeedMul : null,
    ginsengLeft: Math.max(0, Math.round((ginsengUntil - Date.now()) / 1000)),
    redLeft: Math.round(timedRemainMs('red') / 1000),
    jerkyLeft: Math.round(timedRemainMs('jerky') / 1000),
    have: player ? { ginseng: player.ginseng, jerky: player.jerky } : null,
    mobs: mobs.map(m => ({ n: m.name, boss: !!m.boss, hp: Math.max(0, Math.ceil(m.hp)), max: m.maxHp, aggro: m.aggro })),
  };
};
/* 테스트 서버(index_test.html)용 데이터 창구 — 읽기 전용.
 * 왜 필요한가: 이 게임은 클래식 <script>라 최상위 const/let이 window에 붙지 않는다
 *   (함수 선언만 붙는다). 그래서 index_test.html이 iframe으로 게임을 띄워도
 *   SEOUL_GU·player 같은 값이 바깥에서 보이지 않는다. CSP가 eval과 인라인 <script> 주입을
 *   둘 다 막으므로 우회도 불가능하다 → 필요한 것만 여기서 명시적으로 넘긴다.
 * 값이 아니라 '호출 시점의 값'을 돌려주는 함수다 (player·items는 계속 바뀐다).
 * ⚠ 이 파일은 양판 0-diff다. 한쪽에만 있는 이름을 넣으면 다른 판에서 ReferenceError가 난다
 *   — 넣기 전에 양쪽에 다 있는지 확인할 것. */
window.__testbed = function () {
  return {
    SEOUL_GU, KINGDOMS, GU_OFFICE, GU_POINTS, DONG_COORDS, TUNE,
    DEPOT_POS, CLINIC_POS, TRAIN_POS, TRADE_STATIONS, WORLD_POST,
    // ⚠ GARRISON_PER_GU 를 여기서 내보내지 않는다 — 판마다 존재 여부가 다르다.
    //   서울판은 살아 있는 노브(territory.js 가 배치 수로 직접 쓴다)지만, 강남판은 성급별
    //   편성(★3+ 6 · ★2 4 · ★1 2 · 동맹성 1) 도입 후 상수 자체를 없앴다. 공유 파일이
    //   한쪽에만 있는 이름을 참조하면 그 판에서 ReferenceError 로 테스트베드가 통째로 죽는다.
    //   필요하면 각 판의 index_test.html 이 TUNE 에서 직접 읽는다.
    MOB_TYPES, MOB_KIND,
    player, playerKingdom, enemies, items, mobs, battles, gameTime, timescale,
    academyPending,
    map, guState, // 최상위 let/const라 window에 없다 — 테스트 서버 지도 대기가 이 경로로 읽는다
  };
};
} // IS_LOCAL_DEV
function spawnInitialEnemies() {
  // 처음엔 보병/궁병/창병 3종 생성 — 적국들에 분배 (병종은 숨김)
  const types = TEST_ARCHER_ONLY ? ['arc', 'arc', 'arc'] : ['inf', 'arc', 'spear'].sort(() => Math.random() - 0.5);
  const ks = enemyKingdoms();
  types.forEach((t, i) => setTimeout(() => spawnOneEnemy(t, ks[i % ks.length]), i * 1500));
}
