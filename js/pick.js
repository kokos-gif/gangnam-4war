/* ===================================================================
 * pick.js — 카드로 국가·병종 고르기 「패를 받는다」
 *
 * 2026-08-24 — 기존 튜토리얼 버튼을 대신 눌러 새 카드 화면만 흐름 위에 덮는다.
 * =================================================================== */
'use strict';

const PICK_LAUNCH_MS = 460;
const PICK_TYPES = new Set(['inf', 'arc', 'spear']);
/* 2026-08-24 — 국가 대사와 병종 설명은 빈 표를 폴백으로 두어 사용자가 이 두 줄만 채운다. */
const PICK_STAGE_LINES = { wei: '', wu: '', shu: '', jin: '' };
const PICK_TYPE_LINES = { inf: '', arc: '', spear: '' };
let pickK = null;
let pickType = null;
let pickWired = false;
let pickLaunchTimer = null;
let pickStartObserver = null;

function pickShortName(k) {
  return (KINGDOMS[k] && KINGDOMS[k].label.split(' ')[0]) || k;
}

function pickKingdom(k) {
  if (!KINGDOMS[k]) return;
  const ov = document.getElementById('pick-overlay');
  const stage = document.getElementById('pick-stage');
  if (!ov || !stage || ov.classList.contains('launching')) return;
  const again = pickK && pickK !== k;
  pickK = k;

  /* 2026-08-24 — 국가를 바꿀 때 같은 애니메이션 클래스를 다시 시작해야 한다. */
  if (again) {
    ov.classList.remove('chosen');
    stage.classList.add('hidden');
    ov.querySelectorAll('.kc').forEach(c => c.classList.remove('chosen'));
    void ov.offsetWidth;
  }

  const card = ov.querySelector(`.kc[data-k="${k}"]`);
  if (!card) return;
  card.classList.add('chosen');
  ov.classList.add('chosen');

  const cfg = typeof tutorialBattleConfig === 'function' ? tutorialBattleConfig(k) : null;
  const enemy = cfg ? cfg.target.replace(/동$/, '') : '';
  document.getElementById('pick-stage-title').textContent = `${pickShortName(k)}군 · 첫 출정`;
  document.getElementById('pick-stage-line').textContent =
    PICK_STAGE_LINES[k] || (enemy ? `${enemy}성이 신고가를 갱신했다. 뺏어라.` : '');
  stage.dataset.k = k;
  stage.classList.remove('hidden');

  if (pickType) pickChooseType(pickType);
}

function pickChooseType(t) {
  if (!PICK_TYPES.has(t)) return;
  pickType = t;
  const box = document.getElementById('pick-types');
  if (!box) return;
  box.classList.add('chose');
  box.querySelectorAll('.tc').forEach(c => c.classList.toggle('on', c.dataset.type === t));
  document.getElementById('pick-go').disabled = !(pickK && pickType);
}

/* 2026-08-24 — 어두워진 카드는 바꿀 수 있는 선택지로 보이지 않아 눈에 보이는 손잡이를 둔다.
 * 부채꼴로 되돌려 네 장을 다시 고르게 한다. 병종 선택도 함께 지운다. */
function pickBack() {
  const ov = document.getElementById('pick-overlay');
  const stage = document.getElementById('pick-stage');
  if (!ov || !stage || ov.classList.contains('launching')) return;
  pickK = null;
  pickType = null;
  ov.classList.remove('chosen');
  stage.classList.add('hidden');
  stage.removeAttribute('data-k');
  ov.querySelectorAll('.kc').forEach(c => c.classList.remove('chosen'));
  const box = document.getElementById('pick-types');
  if (box) {
    box.classList.remove('chose');
    box.querySelectorAll('.tc').forEach(c => c.classList.remove('on'));
  }
  const go = document.getElementById('pick-go');
  if (go) go.disabled = true;
}

function pickApplyToTutorial() {
  if (typeof tutorialPickKingdom !== 'undefined') tutorialPickKingdom = pickK;
  const b = document.querySelector(`.type-choice[data-type="${pickType}"]`);
  if (!b) return false;
  b.click();
  return true;
}

function pickHide() {
  const ov = document.getElementById('pick-overlay');
  if (ov) ov.classList.add('hidden');
  window.removeEventListener('keydown', pickOnKeydown);
  if (typeof syncGameBgmPool === 'function') syncGameBgmPool();
}

function pickLaunch() {
  if (!pickK || !pickType || pickLaunchTimer) return;
  const ov = document.getElementById('pick-overlay');
  if (!ov) return;
  ov.classList.add('launching');
  document.getElementById('pick-go').disabled = true;
  window.removeEventListener('keydown', pickOnKeydown);
  pickWatchStartOverlay();
  pickLaunchTimer = setTimeout(() => {
    pickLaunchTimer = null;
    if (!pickApplyToTutorial()) {
      ov.classList.remove('launching');
      document.getElementById('pick-go').disabled = false;
      window.addEventListener('keydown', pickOnKeydown);
      return;
    }
    const go = document.getElementById('tutorial-begin-btn');
    if (go) go.click();
    pickHide();
  }, PICK_LAUNCH_MS);
}

function pickSkipTraining() {
  if (!pickK || !pickType || pickLaunchTimer) return;
  if (typeof tutorialSetStartType === 'function') tutorialSetStartType(pickType);
  pickWatchStartOverlay();
  pickHide();
  const b = document.getElementById('tutorial-skip-btn');
  if (b) b.click();
}

function pickWatchStartOverlay() {
  const so = document.getElementById('start-overlay');
  if (!so || !pickK) return;
  if (pickStartObserver) pickStartObserver.disconnect();
  const fire = () => {
    if (so.classList.contains('hidden')) return false;
    const b = document.querySelector(`.main-kingdom-btn[data-k="${pickK}"]`);
    if (!b) return false;
    b.click();
    if (pickStartObserver) {
      pickStartObserver.disconnect();
      pickStartObserver = null;
    }
    return true;
  };
  if (fire()) return;
  pickStartObserver = new MutationObserver(fire);
  pickStartObserver.observe(so, { attributes: true, attributeFilter: ['class'] });
}

function pickOnKeydown(e) {
  const ov = document.getElementById('pick-overlay');
  if (!ov || ov.classList.contains('hidden') || ov.classList.contains('launching')) return;
  if (e.key === 'Escape' && pickK) { e.preventDefault(); pickBack(); return; }
  const t = { '1': 'inf', '2': 'arc', '3': 'spear' }[e.key];
  if (t && pickK) { e.preventDefault(); pickChooseType(t); return; }
  if (e.key === 'Enter' && pickK && pickType) { e.preventDefault(); pickLaunch(); }
}

function pickWire() {
  if (pickWired) return;
  const ov = document.getElementById('pick-overlay');
  if (!ov) return;
  pickWired = true;
  /* 2026-08-24 — 상성이 .tc-vs 로 빠져 윗줄만 갈아 끼우면 된다. */
  ov.querySelectorAll('.tc').forEach(c => {
    const line = PICK_TYPE_LINES[c.dataset.type];
    const el = c.querySelector('.tc-line');
    if (line && el) el.textContent = line;
  });
  /* 2026-08-24 — 선택 전의 비활성 버튼이 고장처럼 보이지 않도록 상태에 맞춰 이름을 바꾼다. */
  const goBtn = document.getElementById('pick-go');
  const goLabel = () => { goBtn.textContent = goBtn.disabled ? '병종을 고르시오' : '출정'; };
  new MutationObserver(goLabel).observe(goBtn, { attributes: true, attributeFilter: ['disabled'] });
  goLabel();
  ov.querySelectorAll('.kc').forEach(c =>
    c.addEventListener('click', () => pickKingdom(c.dataset.k)));
  ov.querySelectorAll('.tc').forEach(c =>
    c.addEventListener('click', () => pickChooseType(c.dataset.type)));
  document.getElementById('pick-go').addEventListener('click', pickLaunch);
  document.getElementById('pick-back').addEventListener('click', pickBack);
  document.getElementById('pick-notrain').addEventListener('click', pickSkipTraining);
  document.getElementById('pick-skip').addEventListener('click', () => ov.classList.add('skipped'));
}

function pickShow() {
  const ov = document.getElementById('pick-overlay');
  const tut = document.getElementById('tutorial-overlay');
  if (!ov || !tut || tut.classList.contains('hidden')) return;
  if (typeof running !== 'undefined' && (running || player)) return;
  pickWire();
  ov.classList.remove('hidden');
  window.removeEventListener('keydown', pickOnKeydown);
  window.addEventListener('keydown', pickOnKeydown);
  if (typeof syncGameBgmPool === 'function') syncGameBgmPool();
}
