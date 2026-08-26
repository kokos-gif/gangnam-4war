/* ===================================================================
 * 강남 4국 대장전 — siege_alert.js : 성 공격 알림 상단 배너 (강남 전용)
 *
 * 2026-08-26 — 점령 시도는 대응해야 하는 정보인데 알림 띠가 기본 숨김이고
 * 켜도 한 줄에서 잘렸다. 화면 상단에 따로 세우되 판단은 hud.js 한 곳에 둔다.
 * =================================================================== */
'use strict';

const SIEGE_ALERT = { timer: 0 };

function siegeAlertSec() {
  const raw = typeof TUNE === 'object' ? TUNE.SIEGE_ALERT_SEC : undefined;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 6;
}

function siegeAlertPush(msg) {
  const el = document.getElementById('siege-alert');
  if (!el) return;
  el.textContent = String(msg == null ? '' : msg);
  el.classList.remove('hidden', 'flash');
  void el.offsetWidth;
  el.classList.add('flash');
  if (SIEGE_ALERT.timer) clearTimeout(SIEGE_ALERT.timer);
  SIEGE_ALERT.timer = setTimeout(() => {
    el.classList.add('hidden');
    SIEGE_ALERT.timer = 0;
  }, siegeAlertSec() * 1000);
}

/* 2026-08-26 — 새 판이 이전 판의 알림과 타이머를 이어받지 않게 한다. */
function resetSiegeAlert() {
  if (SIEGE_ALERT.timer) clearTimeout(SIEGE_ALERT.timer);
  SIEGE_ALERT.timer = 0;
  const el = document.getElementById('siege-alert');
  if (!el) return;
  el.classList.remove('flash');
  el.classList.add('hidden');
  el.textContent = '';
}
