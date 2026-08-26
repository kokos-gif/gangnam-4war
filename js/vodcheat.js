/* ===================================================================
 * 강남 4국 대장전 — vodcheat.js : 영상 촬영용 숨은 치트 (강남 전용)
 *
 * 2026-08-26 — 후반 화면을 촬영할 때만 URL 표식으로 열고, 평상시에는
 * 버튼을 붙이지 않는다. 만렙과 연구만 적용하며 아이템·무기는 건드리지 않는다.
 * =================================================================== */
'use strict';

function vodCheatEnabled() {
  try { return new URLSearchParams(location.search).get('vod') === '1'; } catch (e) { return false; }
}

/* 2026-08-26 — 학당·건물 연구를 최대 단계로 채우고 진행 중 연구를 지운다. */
function vodMaxResearch() {
  if (!player) return 0;
  let n = 0;
  for (const key of Object.keys(ACADEMY_RESEARCH)) {
    const r = academySpec(key);
    if (!r || r.soon || !r.inc) continue;
    player[r.bonusKey] = r.inc * r.max;
    delete academyPending[key];
    n++;
  }
  for (const kind of Object.keys(BUILDING_RESEARCH)) {
    for (const track of Object.keys(BUILDING_RESEARCH[kind].tracks)) {
      const spec = BUILDING_RESEARCH[kind].tracks[track];
      player[spec.key] = bMax(kind, track);
      delete buildingPending[bKey(kind, track)];
      n++;
    }
  }
  return n;
}

/* 2026-08-26 — 촬영에 필요한 만렙과 연구만 적용하고 장비·소모품은 지급하지 않는다. */
function vodMaxOut() {
  if (!vodCheatEnabled()) return false;
  if (!player || player.state === 'dead') {
    log('🎬 게임을 시작한 뒤 사용할 수 있습니다', 't-info');
    return false;
  }
  const maxRank = RANKS[RANKS.length - 1];
  player.rankIdx = RANKS.length - 1;
  player.baseMax = maxRank.troops;
  player.buffUntil = 0;
  player.elite = true;
  player.mounted = true;
  player.rank = `특임대·${TYPES[player.type].eliteName}`;
  const researched = vodMaxResearch();
  player.recalcMax();
  player.troops = player.maxTroops;
  player.injured = 0;
  player.permaLost = 0;
  player.healTimer = 0;
  player.gold = Math.max(player.gold, 999);
  playerMp = typeof mpMax === 'function' ? mpMax() : TUNE.MP_MAX;
  player.stamina = player.staminaMax;
  player.skill1ReadyAt = 0;
  player.skill2ReadyAt = 0;
  player.skill3ReadyAt = 0;
  player.skill4ReadyAt = 0;
  if (typeof resetPlayerSkills === 'function') resetPlayerSkills();
  wins = Math.max(wins, maxRank.need);
  const winsEl = document.getElementById('hud-wins');
  if (winsEl) winsEl.textContent = meritText();
  player.renderChar();
  player.renderGauge();
  updateHUD();
  updatePromoteBtn();
  floatText(player.pos, '🎬 촬영 준비 완료', true);
  log(`🎬 촬영 모드 — 특임대·기병 · 연구 ${researched}건 완료 · 병력/공력/스태미너 최대`, 't-win');
  return true;
}

/* 2026-08-26 — 설정창의 숨은 줄은 URL 표식이 있을 때만 드러낸다. */
function wireVodCheat() {
  const row = document.getElementById('vod-cheat-row');
  const btn = document.getElementById('vod-cheat-btn');
  if (!vodCheatEnabled()) return;
  if (row) row.classList.remove('hidden');
  if (btn) btn.addEventListener('click', vodMaxOut);
}

/* 2026-08-26 — app.js 초기화가 이 파일보다 먼저 끝나므로 로드 직후에도 배선한다. */
if (typeof document !== 'undefined') wireVodCheat();
