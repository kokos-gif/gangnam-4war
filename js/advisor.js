/* ===================================================================
 * 강남 4국 대장전 — advisor.js : 손절부인 우상향(右上向) 안내 배너 (강남 전용)
 *
 * 본게임 중간중간 조작·자원 요령을 두루마리 배너로 알려준다. 전투를 멈추지 않고
 * 몇 초 뒤 스스로 사라지며, 같은 안내는 세션당 한 번만 나온다(심사 첫 방문 기준).
 * 튜토리얼의 #tutorial-guide 와는 별개 — 이 파일은 본게임에서만 돈다.
 * =================================================================== */
'use strict';

function advisorTune(key, dflt) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? dflt) : dflt;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : dflt;
}

const ADVISOR_TIPS = Object.freeze([
  Object.freeze({
    key: 'intro',
    text: 'W·A·S·D로 움직이고, Shift로 질주하고, 좌클릭으로 앞쪽을 벱니다. 지도를 클릭해도 행군합니다. 무릇 판세란 우상향이어야 하는 법.',
    ready(s) { return s.mainElapsed >= advisorTune('ADVISOR_INTRO_DELAY_SEC', 2); },
  }),
  Object.freeze({
    key: 'merit',
    /* 2026-08-26 — 전과는 적 1 : 몹 0.25 라 몹만 잡으면 특임대까지 40마리다.
     * 그 사실이 화면에 없어 초보가 헤맸다. 초반에 한 번만 말한다. */
    ready(s) {
      if (s.mainElapsed < advisorTune('ADVISOR_MERIT_TIP_SEC', 25)) return false;
      const nr = typeof nextRank === 'function' ? nextRank() : null;
      return !!nr && typeof wins === 'number' && wins < nr.need;
    },
    text: '계급을 올리려면 전과가 필요합니다. 적 부대를 물리치면 1, 소굴 몹은 0.25입니다 — '
      + '넷을 잡아야 하나 값입니다. 특임대가 되어야 기마훈련소가 열립니다. '
      + '잔챙이만 모아서는 우상향이 오지 않습니다.',
  }),
  Object.freeze({
    key: 'mp',
    text: '공력은 스킬 넷이 함께 쓰는 자원입니다. 적을 처치하면 차오르고, 급할 땐 T의 공력 물약을 드십시오. 바닥에서 파는 자, 고점에서 웁니다.',
    ready() {
      if (typeof playerMp !== 'number' || typeof mpMax !== 'function') return false;
      const max = mpMax();
      return max > 0 && playerMp < max * advisorTune('ADVISOR_MP_TIP_PCT', 30) / 100;
    },
  }),
  Object.freeze({
    key: 'stamina',
    text: 'Shift 질주는 초록 스태미너를 씁니다. 바닥나면 걸으면서 차오르길 기다려야 합니다. 급등 뒤엔 조정이 오는 법 — 배분이 승부입니다.',
    ready() {
      return typeof player !== 'undefined' && !!player && player.stamina <= 0;
    },
  }),
  Object.freeze({
    key: 'injured',
    text: '부상병은 죽은 것이 아니라 물려 있는 것입니다. 본전치료소에서 탕약연구를 해금하면 '
      + '어디서든 한 번에 일으켜 세웁니다. 손실은 확정하기 전까지 손실이 아닙니다.',
    ready() {
      if (typeof player === 'undefined' || !player) return false;
      if (typeof tonicUnlocked === 'function' && tonicUnlocked()) return false;
      return (Number(player.injured) || 0) >= advisorTune('ADVISOR_INJURED_TIP', 12);
    },
  }),
  Object.freeze({
    key: 'research',
    text: '성을 늘리는 것만이 성장이 아닙니다. 훈련소·병참·치료소의 개발은 부대 전체에 '
      + '영구히 얹힙니다. 우상향은 종목이 아니라 복리에서 옵니다.',
    ready() {
      if (typeof player === 'undefined' || !player) return false;
      return (Number(player.gold) || 0) >= advisorTune('ADVISOR_RESEARCH_TIP_GOLD', 40);
    },
  }),
  Object.freeze({
    key: 'cavalry',
    text: '특임대에 오르셨으면 이제 말에 오르실 때입니다. 진영의 기마훈련소에서 기병으로 '
      + '전직하면 이동 ×1.67에 공격 +30%, 그리고 본성 공성이 열립니다. '
      + '끝까지 가는 자만 아는 구간이 있는 법.',
    ready() {
      if (typeof player === 'undefined' || !player) return false;
      return !!player.elite && !player.mounted;
    },
  }),
  Object.freeze({
    key: 'endgame',
    text: '기병이 되셨으면 남은 길은 둘입니다. 지하 탑을 돌아 장비를 채우고, 그 다음이 '
      + '적 본성 공성입니다. 우상향의 끝은 언제나 남의 집 대문이었습니다.',
    ready() {
      if (typeof player === 'undefined' || !player) return false;
      return !!player.mounted;
    },
  }),
]);

const advisorState = { mainElapsed: 0, lastShownAt: -Infinity, hideTimer: 0, wired: false, seen: {} };

function advisorSeen(key) {
  if (advisorState.seen[key]) return true;
  // 2026-08-26 — 저장소가 막히면 안내를 차단하지 않고 이 판의 메모리 기록만 쓴다.
  try { return sessionStorage.getItem(`advisorSeen_${key}_v1`) === '1'; } catch (e) { return false; }
}
function advisorMarkSeen(key) {
  advisorState.seen[key] = true;
  try { sessionStorage.setItem(`advisorSeen_${key}_v1`, '1'); } catch (e) {}
}
function advisorBannerEl() { return document.getElementById('advisor-banner'); }
function advisorVisible() {
  const el = advisorBannerEl();
  return !!(el && !el.classList.contains('hidden'));
}
function hideAdvisorBanner() {
  const el = advisorBannerEl();
  if (!el || el.classList.contains('hidden')) return;
  if (advisorState.hideTimer) { clearTimeout(advisorState.hideTimer); advisorState.hideTimer = 0; }
  el.classList.remove('show');
  el.classList.add('leave');
  // 2026-08-26 — 탭이 비활성이어도 퇴장 애니메이션 뒤 확실히 치운다.
  advisorState.hideTimer = setTimeout(() => {
    el.classList.remove('leave');
    el.classList.add('hidden');
    advisorState.hideTimer = 0;
  }, 320);
}
function showAdvisorBanner(tip) {
  const el = advisorBannerEl();
  if (!el) return false;
  const textEl = el.querySelector('.advisor-text');
  if (!textEl) return false;
  if (advisorState.hideTimer) { clearTimeout(advisorState.hideTimer); advisorState.hideTimer = 0; }
  textEl.textContent = tip.text;
  el.classList.remove('hidden', 'leave');
  void el.offsetWidth;
  el.classList.add('show');
  if (typeof playEtcSound === 'function') playEtcSound('advisor');
  if (!advisorState.wired) {
    el.addEventListener('click', hideAdvisorBanner);
    advisorState.wired = true;
  }
  advisorState.hideTimer = setTimeout(hideAdvisorBanner, advisorTune('ADVISOR_SHOW_SEC', 8) * 1000);
  return true;
}
/* loop.js 의 typeof 가드가 부른다. gdt = 게임초. */
function tickAdvisor(gdt) {
  if (typeof document === 'undefined') return;
  if (typeof tutorialModeActive === 'function' && tutorialModeActive()) return;
  advisorState.mainElapsed += Math.max(0, Number(gdt) || 0);
  if (advisorVisible()) return;
  if (advisorState.mainElapsed - advisorState.lastShownAt < advisorTune('ADVISOR_GAP_SEC', 12)) return;
  for (const tip of ADVISOR_TIPS) {
    if (advisorSeen(tip.key)) continue;
    let ok = false;
    try { ok = !!tip.ready(advisorState); } catch (e) { ok = false; }
    if (!ok) continue;
    if (showAdvisorBanner(tip)) {
      advisorMarkSeen(tip.key);
      advisorState.lastShownAt = advisorState.mainElapsed;
    }
    return;
  }
}

/* 2026-08-26 — 새 게임이 이전 판의 배너 타이머와 화면 상태를 이어받지 않게 한다. */
function resetAdvisorRuntimeState() {
  if (advisorState.hideTimer) clearTimeout(advisorState.hideTimer);
  /* 2026-08-26 — 새 판에서도 세션 기록이 남아 안내가 영구 차단되던 문제를 막는다. */
  advisorState.seen = {};
  try {
    Object.keys(sessionStorage)
      .filter(k => k.startsWith('advisorSeen_'))
      .forEach(k => sessionStorage.removeItem(k));
  } catch (e) {}
  advisorState.mainElapsed = 0;
  advisorState.lastShownAt = -Infinity;
  advisorState.hideTimer = 0;
  const el = advisorBannerEl();
  if (!el) return;
  el.classList.remove('show', 'leave');
  el.classList.add('hidden');
}

/* 2026-08-26 — 던전 입장은 사건이라 경과 시간 표와 분리해 최심부 보상을 세션당 한 번 알린다. */
function advisorDungeonTip() {
  if (advisorSeen('dungeonPill')) return false;
  advisorMarkSeen('dungeonPill');
  advisorState.lastShownAt = advisorState.mainElapsed;
  return showAdvisorBanner({
    key: 'dungeonPill',
    text: '최상층까지 밀면 황금상자가 열립니다. 안의 황금환약을 드시면 공격·방어·이동·공격속도가 '
      + '영구히 10% 오릅니다. 한 번 산 우량주는 팔지 않는 법입니다.',
  });
}
