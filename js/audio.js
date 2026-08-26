/* ===================================================================
 * 강남 4국 대장전 — WebAudio 파일/합성 효과음과 캐릭터 전용 히트스톱
 * 첫 사용자 입력 뒤에만 AudioContext를 열고 전투 음원을 지연 로드한다.
 * =================================================================== */
'use strict';

const GAME_AUDIO_MUTE_KEY = 'gangnamAudioMuted_v1';
let gameAudioContext = null;
let gameAudioMuted = false;
const gameSoundWindows = new Map();
const gameAudioBuffers = new Map();
const gameAudioLoads = new Map();
const gameAudioWarnedPaths = new Set();
const gameAudioLastVariant = new Map();
const gameAudioPendingKeys = new Set();
const gameAudioHitTimers = new Set();
let gameCombatAudioPreloadStarted = false;
let gameAudioGeneration = 0;
let gameBgmHudObserver = null;

const GAME_AUDIO_FILES = Object.freeze({
  heroMelee: [
    'audio/sfx/hero_atk_1_dagger.mp3',
    'audio/sfx/hero_atk_2_hack.mp3',
    'audio/sfx/hero_atk_3_deep.mp3',
    'audio/sfx/hero_atk_4_fast.mp3',
  ],
  bowShot: ['audio/sfx/bow_shot.mp3'],
  bowHit: ['audio/sfx/bow_hit.mp3'],
  troopMelee: [
    'audio/sfx/troop_atk_1_sword.mp3',
    'audio/sfx/troop_atk_2_light.mp3',
    'audio/sfx/troop_atk_3_heavy.mp3',
    'audio/sfx/troop_atk_4_scrape.mp3',
  ],
  bandit: ['audio/sfx/bandit_atk.mp3'],
  deserter: ['audio/sfx/deserter_atk.mp3'],
  beastBite: ['audio/sfx/beast_bite.mp3'],
  bear: ['audio/sfx/beast_big_claw.mp3'],
  leopard: ['audio/sfx/beast_big_claw.mp3'],
  bee: ['audio/sfx/bee_sting.mp3'],
  siege: ['audio/sfx/siege_hit.mp3'],
  /* 2026-08-26 — 원본이 -39.2dB로 근접 베드보다 24dB 작아 들리지 않았다.
   * 루프 이음매를 보존한 +23dB 교정본을 쓰고 원본은 그대로 둔다. */
  crowdFar: ['audio/etc/crowd_bed_far.mp3'],
  crowdNear: ['audio/amb/crowd_bed_near.mp3'],
  crowdSurge: ['audio/amb/crowd_surge.mp3'],
  skillInf1: ['audio/sfx/skill/inf/skill1_cleave.mp3'],
  skillInf2: ['audio/sfx/skill/inf/skill2_sweep.mp3'],
  skillInf3: ['audio/sfx/skill/inf/skill3_flurry.mp3'],
  skillInf4: ['audio/sfx/skill/inf/skill4_buff.mp3'],
  skillSpear1: ['audio/sfx/skill/spear/skill1_thrust.mp3'],
  skillSpear2: ['audio/sfx/skill/spear/skill2_sweep.mp3'],
  skillSpear3: ['audio/sfx/skill/spear/skill3_flurry.mp3'],
  skillSpear4: ['audio/sfx/skill/spear/skill4_buff.mp3'],
  skillArc1: ['audio/sfx/skill/arc/skill1_aimshot.mp3'],
  skillArc2: ['audio/sfx/skill/arc/skill2_multishot.mp3'],
  skillArc3: ['audio/sfx/skill/arc/skill3_rapid.mp3'],
  skillArc4: ['audio/sfx/skill/arc/skill4_buff.mp3'],
  /* 2026-08-26 — 잦은 클릭음은 세 변형으로 돌려 반복 피로를 줄인다. */
  uiClick: ['audio/etc/ui_click_a.mp3', 'audio/etc/ui_click_b.mp3', 'audio/etc/ui_click_c.mp3'],
  uiOpen: ['audio/etc/ui_open.mp3'],
  uiClose: ['audio/etc/ui_close.mp3'],
  uiDeny: ['audio/etc/ui_deny.mp3'],
  buyCoin: ['audio/etc/buy_coin.mp3'],
  researchDone: ['audio/etc/research_done.mp3'],
  promote: ['audio/etc/promote.mp3'],
  itemGet: ['audio/etc/item_get.mp3'],
  castleFall: ['audio/etc/castle_fall.mp3'],
  victory: ['audio/etc/victory.mp3'],
  defeat: ['audio/etc/defeat.mp3'],
  questStep: ['audio/etc/quest_step.mp3'],
  advisor: ['audio/etc/advisor.mp3'],
  alarmRaid: ['audio/etc/alarm_raid.mp3'],
  npcTalk: ['audio/etc/npc_talk.mp3'],
  dungeonEnter: ['audio/etc/dungeon_enter.mp3'],
});
const GAME_BGM_FILES = Object.freeze([
  'audio/bgm/bgm_spring_calm.mp3',
  'audio/bgm/bgm_autumn_march.mp3',
  'audio/bgm/bgm_battle_march.mp3',
  'audio/bgm/bgm_battle_clash.mp3',
  'audio/bgm/bgm_rts_hybrid.mp3',
  'audio/bgm/bgm_rts_west.mp3',
]);
const BGM_SIEGE = 'audio/bgm/bgm_battle_clash.mp3';
/* 2026-08-24 — 메인 인트로와 국가 선택 화면은 본게임 순환곡과 분리한 전용곡을 쓴다. */
const BGM_INTRO_MAIN = 'audio/bgm/bgm_intro_fanfare.mp3';
const BGM_INTRO_PICK = 'audio/bgm/bgm_intro_march.mp3';
// 2026-08-21 — 던전에서는 밝은 지상 곡과 섞이지 않도록 전용 풀만 순환한다.
const DUNGEON_BGM_FILES = Object.freeze([
  'audio/bgm/dungeon/bgm_dungeon_deep.mp3',
  'audio/bgm/dungeon/bgm_dungeon_ritual.mp3',
]);
const gameBgm = {
  active: false, generation: 0, bag: [], lastPath: null,
  forcedPath: null,
  currentNode: null, nextPath: null, sources: new Set(),
  preloadTimer: null, transitionTimer: null,
};
const gameSiegeCrowd = {
  active: false, key: null, generation: 0, surgePlayed: false,
  sources: new Set(), scheduleTimers: new Set(), idleTimer: null,
};

try { gameAudioMuted = localStorage.getItem(GAME_AUDIO_MUTE_KEY) === '1'; } catch (_) { /* 저장 차단 환경 */ }

function audioTune(key, fallback) {
  return typeof TUNE === 'object' ? (TUNE[key] ?? fallback) : fallback;
}

function updateSoundToggle() {
  const btn = document.getElementById('sound-toggle');
  if (!btn) return;
  btn.textContent = gameAudioMuted ? '소리 꺼짐' : '소리 켜짐';
  btn.classList.toggle('active', !gameAudioMuted);
  btn.setAttribute('aria-pressed', String(!gameAudioMuted));
}

function finishGameAudioUnlock() {
  if (!gameAudioContext || gameAudioContext.state !== 'running') return false;
  preloadCombatAudio();
  startGameBgmIfReady();
  return true;
}

function primeGameAudioContext() {
  if (!gameAudioContext || gameAudioContext.state === 'closed') return;
  try {
    const source = gameAudioContext.createBufferSource();
    source.buffer = gameAudioContext.createBuffer(1, 1, 22050);
    source.connect(gameAudioContext.destination);
    source.start(0);
  } catch (_) { /* 다음 사용자 입력에서 다시 시도 */ }
}

function unlockGameAudioFromGesture() {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return false;
  try {
    if (!gameAudioContext || gameAudioContext.state === 'closed') gameAudioContext = new AudioCtor();
    if (finishGameAudioUnlock()) return true;
    // 일부 브라우저는 click에서 resume 또는 source.start가 호출돼야 잠금이 확실히 풀린다.
    // 첫 시도가 보류돼도 이후 입력이 다시 시도할 수 있게 Promise 잠금을 두지 않는다.
    primeGameAudioContext();
    const pending = gameAudioContext.resume();
    if (pending && typeof pending.then === 'function') pending.then(finishGameAudioUnlock, () => {});
    return finishGameAudioUnlock();
  } catch (_) { return false; }
}

function setGameAudioMuted(muted) {
  gameAudioMuted = !!muted;
  if (gameAudioMuted) { stopSiegeCrowd(); stopGameBgm(false); }
  else startGameBgmIfReady();
  try { localStorage.setItem(GAME_AUDIO_MUTE_KEY, gameAudioMuted ? '1' : '0'); } catch (_) { /* 저장 차단 환경 */ }
  updateSoundToggle();
}

function initGameAudio() {
  updateSoundToggle();
  const btn = document.getElementById('sound-toggle');
  if (btn) btn.addEventListener('click', () => setGameAudioMuted(!gameAudioMuted));
  window.addEventListener('pointerdown', unlockGameAudioFromGesture, true);
  window.addEventListener('click', unlockGameAudioFromGesture, true);
  window.addEventListener('touchend', unlockGameAudioFromGesture, true);
  window.addEventListener('keydown', unlockGameAudioFromGesture, true);
  document.addEventListener('click', onUiSfxClick, true);
  const hud = document.getElementById('hud');
  if (hud && typeof MutationObserver === 'function') {
    gameBgmHudObserver = new MutationObserver(startGameBgmIfReady);
    gameBgmHudObserver.observe(hud, { attributes: true, attributeFilter: ['class'] });
  }
}

function allowGameSound(kind) {
  const now = performance.now();
  let entry = gameSoundWindows.get(kind);
  if (!entry || now - entry.at >= 1000) {
    entry = { at: now, count: 0 };
    gameSoundWindows.set(kind, entry);
  }
  const limit = Math.max(0, Math.floor(Number(audioTune('SFX_MAX_PER_SEC', 6))));
  if (entry.count >= limit) return false;
  entry.count++;
  return true;
}

function decodeGameAudioData(data) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = value => { if (!settled) { settled = true; resolve(value); } };
    const fail = error => { if (!settled) { settled = true; reject(error); } };
    try {
      const pending = gameAudioContext.decodeAudioData(data, done, fail);
      if (pending && typeof pending.then === 'function') pending.then(done, fail);
    } catch (error) { fail(error); }
  });
}

function loadGameAudioFile(path) {
  if (gameAudioBuffers.has(path)) return Promise.resolve(gameAudioBuffers.get(path));
  if (gameAudioLoads.has(path)) return gameAudioLoads.get(path);
  if (!gameAudioContext || gameAudioContext.state !== 'running' || typeof fetch !== 'function') {
    return Promise.resolve(null);
  }
  const loading = fetch(path)
    .then(response => {
      if (!response.ok) throw new Error(`audio ${response.status}`);
      return response.arrayBuffer();
    })
    .then(decodeGameAudioData)
    .then(buffer => { gameAudioBuffers.set(path, buffer); return buffer; })
    .catch(error => {
      if (!gameAudioWarnedPaths.has(path)) {
        gameAudioWarnedPaths.add(path);
        console.warn(`오디오 파일 로드 실패: ${path}`, error);
      }
      if (path.startsWith('audio/bgm/')) gameAudioBuffers.delete(path);
      else gameAudioBuffers.set(path, null);
      return null;
    })
    .finally(() => gameAudioLoads.delete(path));
  gameAudioLoads.set(path, loading);
  return loading;
}

function preloadCombatAudio() {
  if (gameCombatAudioPreloadStarted || !gameAudioContext || gameAudioContext.state !== 'running') return;
  gameCombatAudioPreloadStarted = true;
  const paths = [...new Set(Object.values(GAME_AUDIO_FILES).flat())];
  Promise.all(paths.map(loadGameAudioFile)).catch(() => {});
}

function chooseGameAudioVariant(key) {
  const all = GAME_AUDIO_FILES[key] || [];
  const ready = all.filter(path => gameAudioBuffers.get(path));
  if (!ready.length) return null;
  const last = gameAudioLastVariant.get(key);
  const choices = ready.length > 1 ? ready.filter(path => path !== last) : ready;
  const picked = choices[Math.floor(Math.random() * choices.length)];
  gameAudioLastVariant.set(key, picked);
  return picked;
}

function playGameAudioBuffer(path, volume, playbackRate = 1, startAt = null) {
  const buffer = path && gameAudioBuffers.get(path);
  if (gameAudioMuted || !buffer || !gameAudioContext || gameAudioContext.state !== 'running') return false;
  const source = gameAudioContext.createBufferSource();
  const gain = gameAudioContext.createGain();
  source.buffer = buffer;
  source.playbackRate.value = Math.max(0.05, Number(playbackRate) || 1);
  gain.gain.value = Math.max(0, Number(volume) || 0);
  source.connect(gain);
  gain.connect(gameAudioContext.destination);
  source.start(startAt == null ? gameAudioContext.currentTime : startAt);
  return true;
}

function bgmPoolNow() {
  return (typeof dungeonActive === 'function' && dungeonActive())
    ? DUNGEON_BGM_FILES : GAME_BGM_FILES;
}

function refillGameBgmBag() {
  const bag = bgmPoolNow().slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (bag.length > 1 && bag[0] === gameBgm.lastPath) [bag[0], bag[1]] = [bag[1], bag[0]];
  gameBgm.bag = bag;
}

/* 2026-08-24 — 오프닝(인트로+카드)은 팡파르 한 곡으로 덮는다.
 * 행진곡 전환은 보류다 — BGM_INTRO_FANFARE_SEC 를 양수로 올리면 그때부터 다시 넘어간다. */
let introFanfareAt = 0;   /* 팡파르가 실제로 울리기 시작한 시각. 0 = 아직 */

function introFanfareHoldMs() {
  const sec = Number(audioTune('BGM_INTRO_FANFARE_SEC', 0));
  return sec > 0 ? sec * 1000 : Infinity;   /* 0 이하 = 오프닝 내내 안 끊는다 */
}

function introBgmPath() {
  const vis = id => {
    const el = document.getElementById(id);
    return !!el && !el.classList.contains('hidden');
  };
  /* 인트로와 카드 화면을 한 덩어리(오프닝)로 본다 — 화면이 바뀌어도 팡파르가 안 끊긴다. */
  if (!vis('intro-overlay') && !vis('pick-overlay')) return null;
  if (!introFanfareAt) return BGM_INTRO_MAIN;
  if (performance.now() - introFanfareAt < introFanfareHoldMs()) return BGM_INTRO_MAIN;
  return BGM_INTRO_PICK;
}

function forcedBgmPath() {
  const intro = introBgmPath();
  if (intro) return intro;
  if (typeof dungeonActive === 'function' && dungeonActive()) return null;
  if (typeof tutorialModeActive === 'function' && tutorialModeActive()
    && tutorialState && tutorialState.phase === 'battle') return BGM_SIEGE;
  if (typeof siegeBgmActive === 'function' && siegeBgmActive()) return BGM_SIEGE;
  return null;
}

function takeGameBgmPath() {
  const forced = forcedBgmPath();
  if (forced) return forced;
  if (!gameBgm.bag.length) refillGameBgmBag();
  return gameBgm.bag.shift() || null;
}

function clearGameBgmTimers() {
  if (gameBgm.preloadTimer) clearTimeout(gameBgm.preloadTimer);
  if (gameBgm.transitionTimer) clearTimeout(gameBgm.transitionTimer);
  gameBgm.preloadTimer = null;
  gameBgm.transitionTimer = null;
}

function fadeOutGameBgmNode(node, durationSec) {
  if (!node || !gameAudioContext) return;
  const now = gameAudioContext.currentTime;
  const duration = Math.max(0.01, Number(durationSec) || 0.01);
  try {
    node.gain.gain.cancelScheduledValues(now);
    node.gain.gain.setValueAtTime(Math.max(0.0001, node.gain.gain.value), now);
    node.gain.gain.linearRampToValueAtTime(0.0001, now + duration);
    node.source.stop(now + duration + 0.02);
  } catch (_) { /* 이미 끝난 소스 */ }
}

function scheduleNextGameBgm(buffer, generation) {
  clearGameBgmTimers();
  const duration = Math.max(0, Number(buffer.duration) || 0);
  const preloadSec = Math.max(0, Number(audioTune('BGM_PRELOAD_SEC', 10)));
  const crossfadeSec = Math.max(0.05, Number(audioTune('BGM_CROSSFADE_SEC', 2.5)));
  gameBgm.preloadTimer = setTimeout(() => {
    if (!gameBgm.active || generation !== gameBgm.generation) return;
    gameBgm.nextPath = takeGameBgmPath();
    if (gameBgm.nextPath) loadGameAudioFile(gameBgm.nextPath);
  }, Math.max(0, duration - preloadSec) * 1000);
  gameBgm.transitionTimer = setTimeout(() => {
    if (!gameBgm.active || generation !== gameBgm.generation) return;
    const nextPath = gameBgm.nextPath || takeGameBgmPath();
    gameBgm.nextPath = null;
    if (nextPath) loadAndPlayGameBgm(nextPath, generation, 0);
  }, Math.max(0, duration - Math.min(duration / 2, crossfadeSec)) * 1000);
}

function playGameBgmBuffer(path, buffer, generation) {
  if (!gameBgm.active || generation !== gameBgm.generation || gameAudioMuted
      || !gameAudioContext || gameAudioContext.state !== 'running') return false;
  const now = gameAudioContext.currentTime;
  const crossfadeSec = Math.min(buffer.duration / 2,
    Math.max(0.05, Number(audioTune('BGM_CROSSFADE_SEC', 2.5))));
  const volume = Math.max(0, Number(audioTune('BGM_VOLUME', 0.18)));
  const source = gameAudioContext.createBufferSource();
  const gain = gameAudioContext.createGain();
  const previous = gameBgm.currentNode;
  source.buffer = buffer;
  source.connect(gain);
  gain.connect(gameAudioContext.destination);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, volume), now + crossfadeSec);
  const node = { source, gain, path };
  gameBgm.sources.add(node);
  gameBgm.currentNode = node;
  gameBgm.lastPath = path;
  if (path === BGM_INTRO_MAIN && !introFanfareAt) {
    introFanfareAt = performance.now();
    const hold = introFanfareHoldMs();
    /* 보장 구간이 유한할 때만 스스로 행진곡으로 넘어간다. */
    if (Number.isFinite(hold)) {
      setTimeout(() => { if (introBgmPath()) syncGameBgmPool(); }, hold + 50);
    }
  }
  source.onended = () => {
    gameBgm.sources.delete(node);
    if (gameBgm.currentNode === node) gameBgm.currentNode = null;
  };
  source.start(now);
  if (previous && previous !== node) fadeOutGameBgmNode(previous, crossfadeSec);
  scheduleNextGameBgm(buffer, generation);
  return true;
}

function loadAndPlayGameBgm(path, generation, failedCount) {
  return loadGameAudioFile(path).then(buffer => {
    if (!gameBgm.active || generation !== gameBgm.generation || gameAudioMuted) return false;
    if (buffer) return playGameBgmBuffer(path, buffer, generation);
    if (failedCount + 1 >= bgmPoolNow().length) { gameBgm.active = false; return false; }
    const nextPath = takeGameBgmPath();
    return nextPath ? loadAndPlayGameBgm(nextPath, generation, failedCount + 1) : false;
  });
}

function startGameBgm() {
  if (gameBgm.active || gameAudioMuted || !gameAudioContext
      || gameAudioContext.state !== 'running') return false;
  gameBgm.forcedPath = forcedBgmPath();
  const path = takeGameBgmPath();
  if (!path) return false;
  gameBgm.active = true;
  const generation = ++gameBgm.generation;
  loadAndPlayGameBgm(path, generation, 0);
  return true;
}

function startGameBgmIfReady() {
  /* 2026-08-24 — HUD가 숨은 인트로·카드 화면도 첫 사용자 입력에서 전용곡을 시작한다. */
  if (introBgmPath()) return startGameBgm();
  const hud = document.getElementById('hud');
  if (!hud || hud.classList.contains('hidden')) return false;
  return startGameBgm();
}

// 2026-08-21 — 지상과 던전을 오갈 때 이전 풀의 곡이 최대 60초 남지 않도록 즉시 교체한다.
function syncGameBgmPool() {
  const forced = forcedBgmPath();
  /* 2026-08-24 — 화면 전환이 첫 곡의 fetch·decode보다 빠르면 lastPath가 아직 없다.
     그때 이전 화면 곡의 비동기 재생을 취소하고 현재 인트로 화면 곡으로 다시 시작한다. */
  if (!gameBgm.active) return introBgmPath() ? startGameBgmIfReady() : false;
  const path = gameBgm.lastPath;
  if (!path) {
    if (gameBgm.forcedPath === forced) return false;
    stopGameBgm(true);
    return startGameBgmIfReady();
  }
  const forcedEnded = !!gameBgm.forcedPath && !forced;
  gameBgm.forcedPath = forced;
  if (forced ? path === forced : !forcedEnded && bgmPoolNow().includes(path)) return false;
  stopGameBgm(true);
  if (forcedEnded) gameBgm.lastPath = path;
  return startGameBgmIfReady();
}

function stopGameBgm(clearOrder = false) {
  gameBgm.active = false;
  gameBgm.generation++;
  clearGameBgmTimers();
  gameBgm.nextPath = null;
  for (const node of gameBgm.sources) {
    try {
      if (gameAudioContext) node.gain.gain.setValueAtTime(0.0001, gameAudioContext.currentTime);
      node.source.stop();
    } catch (_) { /* 이미 끝난 소스 */ }
  }
  gameBgm.sources.clear();
  gameBgm.currentNode = null;
  if (clearOrder) { gameBgm.bag = []; gameBgm.lastPath = null; }
}

function resetGameBgm() {
  introFanfareAt = 0;
  stopGameBgm(true);
}

function synthTone(freq, startAt, durationSec, volume, type = 'sine') {
  if (!gameAudioContext || !(durationSec > 0) || !(freq > 0) || !(volume > 0)) return;
  const osc = gameAudioContext.createOscillator();
  const gain = gameAudioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(Math.max(0.0001, volume), startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);
  osc.connect(gain);
  gain.connect(gameAudioContext.destination);
  osc.start(startAt);
  osc.stop(startAt + durationSec);
}

function synthGameSound(kind) {
  const now = gameAudioContext.currentTime;
  if (kind === 'hit') {
    const volume = Math.max(0, Number(audioTune('SFX_HIT_VOLUME', 0.16)));
    const freq = Math.max(1, Number(audioTune('SFX_HIT_FREQ', 110)));
    const duration = Math.max(0, Number(audioTune('SFX_HIT_MS', 55))) / 1000;
    synthTone(freq, now, duration, volume, 'square');
    synthTone(freq * 2, now, duration * 0.65, volume * 0.35, 'triangle');
  } else if (kind === 'coin') {
    const volume = Math.max(0, Number(audioTune('SFX_COIN_VOLUME', 0.18)));
    const freq = Math.max(1, Number(audioTune('SFX_COIN_FREQ', 880)));
    const duration = Math.max(0, Number(audioTune('SFX_COIN_MS', 140))) / 1000;
    synthTone(freq, now, duration * 0.55, volume, 'sine');
    synthTone(freq * 1.5, now + duration * 0.38, duration * 0.62, volume * 0.8, 'sine');
  } else if (kind === 'capture') {
    const volume = Math.max(0, Number(audioTune('SFX_CAPTURE_VOLUME', 0.22)));
    const freq = Math.max(1, Number(audioTune('SFX_CAPTURE_FREQ', 392)));
    const duration = Math.max(0, Number(audioTune('SFX_CAPTURE_MS', 480))) / 1000;
    [1, 1.25, 1.5].forEach((ratio, i) => {
      synthTone(freq * ratio, now + duration * i * 0.18, duration * 0.7, volume / 2, 'triangle');
    });
  } else if (kind === 'streak') {
    const volume = Math.max(0, Number(audioTune('SFX_STREAK_VOLUME', 0.2)));
    const freq = Math.max(1, Number(audioTune('SFX_STREAK_FREQ', 520)));
    const duration = Math.max(0, Number(audioTune('SFX_STREAK_MS', 260))) / 1000;
    synthTone(freq, now, duration, volume, 'sawtooth');
  } else {
    return false;
  }
  return true;
}

function playGameSound(kind) {
  if (gameAudioMuted || !gameAudioContext || gameAudioContext.state !== 'running') return false;
  if (!allowGameSound(kind)) return false;
  return synthGameSound(kind);
}

/* 2026-08-26 — UI·진행·알림 음원을 성격별 네 게인으로 묶어 재생한다. */
const ETC_VOLUME_KEY = Object.freeze({
  uiClick: 'SFX_UI_VOLUME', uiOpen: 'SFX_UI_VOLUME',
  uiClose: 'SFX_UI_VOLUME', uiDeny: 'SFX_UI_VOLUME',
  buyCoin: 'SFX_FLOW_VOLUME', researchDone: 'SFX_FLOW_VOLUME',
  promote: 'SFX_FLOW_VOLUME', itemGet: 'SFX_FLOW_VOLUME',
  castleFall: 'SFX_CINE_VOLUME', victory: 'SFX_CINE_VOLUME',
  defeat: 'SFX_CINE_VOLUME', questStep: 'SFX_CINE_VOLUME',
  advisor: 'SFX_ALERT_VOLUME', alarmRaid: 'SFX_ALERT_VOLUME',
  npcTalk: 'SFX_ALERT_VOLUME', dungeonEnter: 'SFX_ALERT_VOLUME',
});

/* 2026-08-26 — 잦은 소리만 피치를 흔든다. 같은 파일도 매번 다르게 들린다.
 * 연출과 경보는 위엄을 유지하도록 고정 피치로 둔다. */
const ETC_PITCH_JITTER = new Set(['uiClick', 'uiOpen', 'uiClose', 'buyCoin', 'itemGet']);

function etcPlaybackRate(key) {
  if (!ETC_PITCH_JITTER.has(key)) return 1;
  const j = Math.max(0, Number(audioTune('SFX_UI_PITCH_JITTER', 0.06)));
  return 1 - j + Math.random() * j * 2;
}

function playEtcSound(key) {
  if (gameAudioMuted || !gameAudioContext || gameAudioContext.state !== 'running') return false;
  if (!ETC_VOLUME_KEY[key] || !allowGameSound(key)) return false;
  const volume = Math.max(0, Number(audioTune(ETC_VOLUME_KEY[key], 0.4)));
  const rate = etcPlaybackRate(key);
  preloadCombatAudio();
  if (playGameAudioBuffer(chooseGameAudioVariant(key), volume, rate)) return true;
  /* 디코드가 아직 끝나지 않았으면 완료 뒤 한 번 재생해 첫 사건음이 사라지지 않게 한다. */
  if (gameAudioPendingKeys.has(key)) return true;
  gameAudioPendingKeys.add(key);
  const generation = gameAudioGeneration;
  Promise.all((GAME_AUDIO_FILES[key] || []).map(loadGameAudioFile)).then(() => {
    if (generation !== gameAudioGeneration || gameAudioMuted) return;
    playGameAudioBuffer(chooseGameAudioVariant(key), volume, rate);
  }).finally(() => gameAudioPendingKeys.delete(key));
  return true;
}

/* 2026-08-26 — 버튼별 수동 배선 대신 캡처 단계 위임으로 UI 클릭음을 한 곳에서 관리한다.
 * 개별 요소에서 소리를 빼야 하면 data-no-sfx를 붙인다. */
const UI_SFX_SELECTOR = 'button, .ptab, .kc, .tc, .type-choice, .shop-buy, [data-tab], [data-k]';
const UI_SFX_CLOSE_RE = /(close|cancel|back|skip|exit)/i;
let uiSfxLastAt = 0;

function uiSfxKeyFor(el) {
  const id = String(el.id || '');
  const cls = typeof el.className === 'string' ? el.className : '';
  if (UI_SFX_CLOSE_RE.test(id) || UI_SFX_CLOSE_RE.test(cls)) return 'uiClose';
  if (el.dataset && el.dataset.tab) return 'uiOpen';
  return 'uiClick';
}

function onUiSfxClick(ev) {
  const el = ev.target && ev.target.closest ? ev.target.closest(UI_SFX_SELECTOR) : null;
  if (!el || (el.dataset && el.dataset.noSfx !== undefined)) return;
  const now = performance.now();
  const gap = Math.max(0, Number(audioTune('SFX_UI_MIN_GAP_MS', 60)));
  if (now - uiSfxLastAt < gap) return;
  uiSfxLastAt = now;
  playEtcSound(uiSfxKeyFor(el));
}

function combatAudioRelevant(attacker, defender) {
  return !!((attacker && attacker.faction === 'player') || (defender && defender.faction === 'player'));
}

function combatAudioKey(attacker, defender, phase = 'impact') {
  if (phase === 'shot') return attacker && attacker.type === 'arc' ? 'bowShot' : null;
  if (defender && defender.cityDefender) return 'siege';
  if (attacker && attacker.kind) {
    if (attacker.key === 'deserter') return 'deserter';
    if (attacker.key === 'bandit' || attacker.kind === 'bandit') return 'bandit';
    if (attacker.key === 'bear') return 'bear';
    if (attacker.key === 'leopard') return 'leopard';
    if (attacker.key === 'bee') return 'bee';
    return 'beastBite';
  }
  if (!attacker) return null;
  if (attacker.type === 'arc') return 'bowHit';
  return attacker.faction === 'player' ? 'heroMelee' : 'troopMelee';
}

function playCombatAudioKey(key, boss = false) {
  if (gameAudioMuted || !gameAudioContext || gameAudioContext.state !== 'running') return false;
  if (!allowGameSound('hit')) return false;
  preloadCombatAudio();
  const path = chooseGameAudioVariant(key);
  const volume = Math.max(0, Number(audioTune('SFX_FILE_VOLUME', 0.55)));
  /* 2026-08-26 — 같은 소리의 반복감을 죽이는 무작위 피치. 보스 저음은 지터 없이 유지. */
  const jitter = Math.max(0, Number(audioTune('SFX_HIT_PITCH_JITTER', 0.08)));
  const pitch = boss ? Math.max(0.05, Number(audioTune('SFX_BOSS_PITCH', 0.8)))
    : 1 + (Math.random() * 2 - 1) * jitter;
  if (playGameAudioBuffer(path, volume, pitch)) return true;
  const variants = GAME_AUDIO_FILES[key] || [];
  if (!variants.length) return synthGameSound('hit');
  if (gameAudioPendingKeys.has(key)) return true;
  gameAudioPendingKeys.add(key);
  const generation = gameAudioGeneration;
  Promise.all(variants.map(loadGameAudioFile)).then(() => {
    if (generation !== gameAudioGeneration || gameAudioMuted
        || !gameAudioContext || gameAudioContext.state !== 'running') return;
    const readyPath = chooseGameAudioVariant(key);
    if (!playGameAudioBuffer(readyPath, volume, pitch)) synthGameSound('hit');
  }).finally(() => gameAudioPendingKeys.delete(key));
  return true;
}

function playSkillSound(type, n) {
  if (type !== 'inf' && type !== 'spear' && type !== 'arc') return false;
  const key = `skill${type.charAt(0).toUpperCase()}${type.slice(1)}${n}`;
  return playCombatAudioKey(key);
}

function playCombatAttackSound(attacker, defender = null, phase = 'shot') {
  if (!combatAudioRelevant(attacker, defender)) return false;
  const key = combatAudioKey(attacker, defender, phase);
  return key ? playCombatAudioKey(key, !!(attacker && attacker.boss)) : false;
}

function scheduleCombatAudioKey(key, boss, delayMs) {
  if (gameAudioMuted || !gameAudioContext || gameAudioContext.state !== 'running') return false;
  const timer = setTimeout(() => {
    gameAudioHitTimers.delete(timer);
    playCombatAudioKey(key, boss);
  }, Math.max(0, Number(delayMs) || 0));
  gameAudioHitTimers.add(timer);
  return true;
}

function siegeCrowdNear(pos) {
  if (!pos || typeof map === 'undefined' || !map || typeof map.project !== 'function') return false;
  const p = map.project(pos);
  const container = typeof map.getContainer === 'function' ? map.getContainer() : null;
  if (!p || !container) return false;
  const cx = (container.clientWidth || 0) / 2;
  const cy = (container.clientHeight || 0) / 2;
  const limit = Math.max(0, Number(audioTune('SFX_CROWD_NEAR_PX', 320)));
  return Math.hypot(p.x - cx, p.y - cy) <= limit;
}

function clearSiegeCrowdSchedule() {
  gameSiegeCrowd.generation++;
  for (const timer of gameSiegeCrowd.scheduleTimers) clearTimeout(timer);
  gameSiegeCrowd.scheduleTimers.clear();
}

function fadeOutSiegeCrowdSources() {
  clearSiegeCrowdSchedule();
  if (!gameAudioContext) { gameSiegeCrowd.sources.clear(); return; }
  const now = gameAudioContext.currentTime;
  const fade = Math.max(0.05, Number(audioTune('SFX_CROWD_CROSSFADE_SEC', 1)));
  for (const node of gameSiegeCrowd.sources) {
    try {
      node.gain.gain.cancelScheduledValues(now);
      node.gain.gain.setValueAtTime(Math.max(0.0001, node.gain.gain.value), now);
      node.gain.gain.linearRampToValueAtTime(0.0001, now + fade);
      node.source.stop(now + fade + 0.02);
    } catch (_) { /* 이미 끝난 소스 */ }
  }
  gameSiegeCrowd.sources.clear();
}

function scheduleSiegeCrowdBed(key, generation, startAt = null) {
  if (!gameSiegeCrowd.active || gameSiegeCrowd.key !== key || generation !== gameSiegeCrowd.generation) return;
  const path = chooseGameAudioVariant(key);
  const buffer = path && gameAudioBuffers.get(path);
  if (!buffer || !gameAudioContext || gameAudioContext.state !== 'running') return;
  const source = gameAudioContext.createBufferSource();
  const gain = gameAudioContext.createGain();
  const now = gameAudioContext.currentTime;
  const at = Math.max(now + 0.01, startAt == null ? now + 0.01 : startAt);
  const fade = Math.min(buffer.duration / 3,
    Math.max(0.05, Number(audioTune('SFX_CROWD_CROSSFADE_SEC', 1))));
  const volume = Math.max(0, Number(audioTune('SFX_CROWD_BED_VOLUME', 0.14)));
  source.buffer = buffer;
  source.connect(gain);
  gain.connect(gameAudioContext.destination);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, volume), at + fade);
  gain.gain.setValueAtTime(Math.max(0.0001, volume), at + buffer.duration - fade);
  gain.gain.linearRampToValueAtTime(0.0001, at + buffer.duration);
  const node = { source, gain };
  gameSiegeCrowd.sources.add(node);
  source.onended = () => gameSiegeCrowd.sources.delete(node);
  source.start(at);
  source.stop(at + buffer.duration + 0.02);
  const nextAt = at + buffer.duration - fade;
  const timer = setTimeout(() => {
    gameSiegeCrowd.scheduleTimers.delete(timer);
    scheduleSiegeCrowdBed(key, generation, nextAt);
  }, Math.max(0, (nextAt - gameAudioContext.currentTime) * 1000));
  gameSiegeCrowd.scheduleTimers.add(timer);
}

function startSiegeCrowd(near) {
  const key = near ? 'crowdNear' : 'crowdFar';
  if (gameSiegeCrowd.active && gameSiegeCrowd.key === key) return;
  fadeOutSiegeCrowdSources();
  gameSiegeCrowd.active = true;
  gameSiegeCrowd.key = key;
  const generation = gameSiegeCrowd.generation;
  const path = GAME_AUDIO_FILES[key][0];
  loadGameAudioFile(path).then(buffer => {
    if (buffer) scheduleSiegeCrowdBed(key, generation);
  });
}

function stopSiegeCrowd() {
  gameSiegeCrowd.active = false;
  gameSiegeCrowd.key = null;
  gameSiegeCrowd.surgePlayed = false;
  if (gameSiegeCrowd.idleTimer) clearTimeout(gameSiegeCrowd.idleTimer);
  gameSiegeCrowd.idleTimer = null;
  fadeOutSiegeCrowdSources();
}

function touchSiegeCrowd(attacker, defender) {
  if (gameAudioMuted || !gameAudioContext || gameAudioContext.state !== 'running') return;
  const siegeUnit = (defender && defender.cityDefender) ? defender
    : (attacker && attacker.cityDefender) ? attacker : null;
  if (!siegeUnit) return;
  preloadCombatAudio();
  startSiegeCrowd(siegeCrowdNear(siegeUnit.pos));
  if (!gameSiegeCrowd.surgePlayed) {
    gameSiegeCrowd.surgePlayed = true;
    if (allowGameSound('crowd-surge')) {
      const volume = Math.max(0, Number(audioTune('SFX_CROWD_SURGE_VOLUME', 0.08)));
      const path = GAME_AUDIO_FILES.crowdSurge[0];
      loadGameAudioFile(path).then(buffer => {
        if (!gameSiegeCrowd.active || gameAudioMuted) return;
        if (!buffer || !playGameAudioBuffer(path, volume)) synthGameSound('capture');
      });
    }
  }
  if (gameSiegeCrowd.idleTimer) clearTimeout(gameSiegeCrowd.idleTimer);
  const idleMs = Math.max(0, Number(audioTune('SFX_SIEGE_IDLE_STOP_MS', 12000)));
  gameSiegeCrowd.idleTimer = setTimeout(stopSiegeCrowd, idleMs);
}

function playCombatImpactSound(attacker, defender) {
  if (!combatAudioRelevant(attacker, defender)) return false;
  const key = combatAudioKey(attacker, defender, 'impact');
  const boss = !!(attacker && attacker.boss);
  const played = key === 'bowHit'
    ? scheduleCombatAudioKey(key, boss, audioTune('SFX_BOW_HIT_DELAY_MS', 320))
    : key ? playCombatAudioKey(key, boss) : false;
  touchSiegeCrowd(attacker, defender);
  return played;
}

function pauseSquadSprite(squad, durationMs) {
  if (!squad || !squad.el) return;
  squad.el.classList.add('hit-stop');
  if (squad.hitStopTimer) clearTimeout(squad.hitStopTimer);
  const now = performance.now();
  squad.hitStopUntil = Math.max(squad.hitStopUntil || 0, now + durationMs);
  squad.hitStopTimer = setTimeout(() => {
    if (squad.el) squad.el.classList.remove('hit-stop');
    squad.hitStopTimer = null;
    squad.hitStopUntil = 0;
  }, Math.max(0, squad.hitStopUntil - now));
}

function resetGameAudioTransient() {
  gameAudioGeneration++;
  uiSfxLastAt = 0;
  gameAudioPendingKeys.clear();
  gameSoundWindows.clear();
  for (const timer of gameAudioHitTimers) clearTimeout(timer);
  gameAudioHitTimers.clear();
  stopSiegeCrowd();
  resetGameBgm();
  const squads = [];
  if (typeof player !== 'undefined' && player) squads.push(player);
  if (typeof enemies !== 'undefined' && Array.isArray(enemies)) squads.push(...enemies);
  for (const squad of squads) {
    if (squad.hitStopTimer) clearTimeout(squad.hitStopTimer);
    squad.hitStopTimer = null;
    squad.hitStopUntil = 0;
    if (squad.el) squad.el.classList.remove('hit-stop');
  }
}

initGameAudio();
