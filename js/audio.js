/* ===================================================================
 * 강남 4국 대장전 — WebAudio 합성 효과음과 캐릭터 전용 히트스톱
 * 외부 음원 없이 첫 사용자 입력 뒤에만 AudioContext를 연다.
 * =================================================================== */
'use strict';

const GAME_AUDIO_MUTE_KEY = 'gangnamAudioMuted_v1';
let gameAudioContext = null;
let gameAudioMuted = false;
let gameAudioUnlocking = false;
const gameSoundWindows = new Map();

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

function removeGameAudioUnlockListeners() {
  window.removeEventListener('pointerdown', unlockGameAudioFromGesture, true);
  window.removeEventListener('keydown', unlockGameAudioFromGesture, true);
}

async function unlockGameAudioFromGesture() {
  if (gameAudioUnlocking) return;
  gameAudioUnlocking = true;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) { removeGameAudioUnlockListeners(); return; }
    if (!gameAudioContext) gameAudioContext = new AudioCtor();
    if (gameAudioContext.state === 'suspended') await gameAudioContext.resume();
    if (gameAudioContext.state === 'running') removeGameAudioUnlockListeners();
  } catch (_) {
    // 브라우저가 아직 입력으로 인정하지 않으면 다음 입력에서 다시 시도한다.
  } finally {
    gameAudioUnlocking = false;
  }
}

function setGameAudioMuted(muted) {
  gameAudioMuted = !!muted;
  try { localStorage.setItem(GAME_AUDIO_MUTE_KEY, gameAudioMuted ? '1' : '0'); } catch (_) { /* 저장 차단 환경 */ }
  updateSoundToggle();
}

function initGameAudio() {
  updateSoundToggle();
  const btn = document.getElementById('sound-toggle');
  if (btn) btn.addEventListener('click', () => setGameAudioMuted(!gameAudioMuted));
  window.addEventListener('pointerdown', unlockGameAudioFromGesture, true);
  window.addEventListener('keydown', unlockGameAudioFromGesture, true);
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

function playGameSound(kind) {
  if (gameAudioMuted || !gameAudioContext || gameAudioContext.state !== 'running') return false;
  if (!allowGameSound(kind)) return false;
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

function pauseSquadSprite(squad, durationMs) {
  if (!squad || !squad.el) return;
  squad.el.classList.add('hit-stop');
  if (squad.hitStopTimer) clearTimeout(squad.hitStopTimer);
  squad.hitStopTimer = setTimeout(() => {
    if (squad.el) squad.el.classList.remove('hit-stop');
    squad.hitStopTimer = null;
  }, durationMs);
}

function playPlayerHitFeedback(attacker, defender) {
  if ((!attacker || attacker.faction !== 'player') && (!defender || defender.faction !== 'player')) return;
  playGameSound('hit');
  const duration = Math.max(0, Number(audioTune('HIT_STOP_MS', 30)));
  pauseSquadSprite(attacker, duration);
  pauseSquadSprite(defender, duration);
}

function resetGameAudioTransient() {
  gameSoundWindows.clear();
  const squads = [];
  if (typeof player !== 'undefined' && player) squads.push(player);
  if (typeof enemies !== 'undefined' && Array.isArray(enemies)) squads.push(...enemies);
  for (const squad of squads) {
    if (squad.hitStopTimer) clearTimeout(squad.hitStopTimer);
    squad.hitStopTimer = null;
    if (squad.el) squad.el.classList.remove('hit-stop');
  }
}

initGameAudio();
