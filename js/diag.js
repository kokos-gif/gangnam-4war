/* 진단 표시 — 주소 끝에 `?diag=1` 을 붙였을 때만 뜬다 (2026-08-14).
 *
 * 왜 만들었나: "팔랑거린다"는 신고와 개발 쪽 계측이 정반대였다. 계측 화면에서는
 * 10초에 6회인데 신고 화면에서는 상시 팔랑임이었고, 서버가 보낸 바이트·주소·지도
 * 라이브러리 버전이 전부 같다는 것까지 확인된 상태였다. 남은 차이는 **그 브라우저가
 * 실제로 무엇을 받아 무엇을 그리고 있는가**뿐인데, 그건 신고자 화면에서만 읽을 수 있다.
 * 그래서 그 숫자를 화면에 직접 띄운다.
 *
 * 읽는 법:
 *   · 「전투코드」가 최신 표식이 아니면 → 그 브라우저가 옛 파일을 쓰고 있다(전달 문제).
 *   · 「좌우반전」이 크면 → 방향 판정이 실제로 떨리는 것이다(코드 문제).
 *   · 「좌우반전」이 작은데도 눈에 팔랑거리면 → 팔랑임의 정체가 좌우반전이 아니다.
 *     그때는 걷기 애니메이션 재시작·타격 반동·혼전 자리 이동 쪽을 봐야 한다.
 *   · 「마커 튐」은 카메라 이동분을 뺀 값이다 — 다 같이 움직이면 0, 혼자 튀면 그 거리.
 *
 * 게임 로직은 하나도 건드리지 않는다. DOM 을 읽기만 하고, `diag=1` 이 없으면
 * 이 파일은 첫 줄에서 그대로 끝난다. */
(function () {
  if (!/[?&]diag=1/.test(location.search)) return;

  const WINDOW_MS = 10000;      // 모든 수치는 최근 10초 창
  const SAMPLE_MS = 200;        // 거울·튐 표본 주기
  const MAX_UNITS = 60;         // 표본 상한 (진단 자체가 화면을 느리게 만들지 않도록)

  const flipTimes = [];         // .flip 클래스가 붙거나 떨어진 시각
  const mirrorTimes = [];       // 실제로 그려진 좌우(scaleX 부호)가 뒤집힌 시각
  const jumps = [];             // { t, px } 카메라 이동분을 뺀 마커 튐
  const lastSign = new WeakMap();
  let lastRect = new WeakMap();
  let cameraSettlePending = false;

  const box = document.createElement('div');
  box.id = 'diag-box';
  box.style.cssText =
    'position:fixed;left:8px;top:8px;z-index:99999;background:rgba(0,0,0,.8);color:#9fe6ff;' +
    'font:12px/1.5 ui-monospace,Consolas,monospace;padding:8px 11px;border-radius:6px;' +
    'white-space:pre;pointer-events:none;text-shadow:0 1px 2px rgba(0,0,0,.8)';
  const mount = () => { if (document.body && !box.parentNode) document.body.appendChild(box); };
  mount();
  document.addEventListener('DOMContentLoaded', mount);

  const trim = (arr, now) => { while (arr.length && now - arr[0].t > WINDOW_MS) arr.shift(); };

  /* 클래스 변화는 부대가 만들어지고 사라지는 내내 잡아야 하므로 본문 전체를 본다.
   * `.unit` 이 아닌 변화는 즉시 버린다. */
  new MutationObserver((muts) => {
    const now = performance.now();
    for (const m of muts) {
      const el = m.target;
      if (!el.classList || !el.classList.contains('unit')) continue;
      const had = (m.oldValue || '').split(/\s+/).includes('flip');
      if (had !== el.classList.contains('flip')) flipTimes.push({ t: now });
    }
  }).observe(document.documentElement, {
    subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true,
  });

  function sample() {
    const now = performance.now();
    const cameraMoving = typeof map !== 'undefined' && map
      && typeof map.isMoving === 'function' && map.isMoving();
    if (cameraMoving) { lastRect = new WeakMap(); cameraSettlePending = true; }
    const skipJumpSample = cameraMoving || cameraSettlePending;
    const units = [].slice.call(document.querySelectorAll('.unit'), 0, MAX_UNITS);
    const moves = [];
    for (const u of units) {
      const png = u.querySelector('.char-png');
      if (png) {
        const tr = getComputedStyle(png).transform;
        if (tr && tr !== 'none') {
          const a = parseFloat(tr.slice(tr.indexOf('(') + 1));
          if (isFinite(a) && a !== 0) {
            const sign = a > 0 ? 1 : -1;
            const prev = lastSign.get(png);
            if (prev !== undefined && prev !== sign) mirrorTimes.push({ t: now });
            lastSign.set(png, sign);
          }
        }
      }
      const visual = u.querySelector('.unit-inner') || u;
      const r = visual.getBoundingClientRect();
      const x = (r.left + r.right) / 2, y = r.bottom;
      const prev = lastRect.get(u);
      if (prev) moves.push({ u, dx: x - prev.x, dy: y - prev.y });
      lastRect.set(u, { x, y });
    }
    /* 회전·줌·피치는 화면 위치마다 이동량이 달라 중앙값으로 제거할 수 없다. 카메라가
     * 멈춘 표본에서만 공통 평행 이동을 빼고, 그때 혼자 튄 부대를 기록한다. */
    if (!skipJumpSample && moves.length >= 3) {
      const mid = (key) => {
        const v = moves.map((m) => m[key]).sort((p, q) => p - q);
        return v[v.length >> 1];
      };
      const mx = mid('dx'), my = mid('dy');
      let worst = 0;
      for (const m of moves) worst = Math.max(worst, Math.hypot(m.dx - mx, m.dy - my));
      jumps.push({ t: now, px: worst });
    }
    if (!cameraMoving) cameraSettlePending = false;
    trim(flipTimes, now); trim(mirrorTimes, now); trim(jumps, now);
  }

  function combatVersion() {
    for (const s of document.scripts) {
      if (s.src && s.src.indexOf('combat.js') >= 0) {
        const q = s.src.indexOf('?');
        return q < 0 ? 'combat.js (버전 표식 없음)' : 'combat.js' + s.src.slice(q);
      }
    }
    return '(못 찾음)';
  }

  function paint() {
    const now = performance.now();
    trim(flipTimes, now); trim(mirrorTimes, now); trim(jumps, now);
    let worst = 0;
    for (const j of jumps) worst = Math.max(worst, j.px);
    const nUnit = document.querySelectorAll('.unit').length;
    const nBattle = (typeof battles !== 'undefined' && battles) ? battles.length : '?';
    const ts = (typeof timescale !== 'undefined') ? timescale : '?';
    const z = (typeof map !== 'undefined' && map && map.getZoom) ? map.getZoom().toFixed(2) : '?';
    const pit = (typeof map !== 'undefined' && map && map.getPitch) ? Math.round(map.getPitch()) : '?';
    box.textContent =
      '전투코드 ' + combatVersion() + '\n' +
      '부대 ' + nUnit + ' · 교전 ' + nBattle + ' · 배속 x' + ts + '\n' +
      '좌우반전(명령) 10초간 ' + flipTimes.length + '회\n' +
      '좌우반전(화면) 10초간 ' + mirrorTimes.length + '회\n' +
      '마커 튐 최대 ' + worst.toFixed(0) + 'px\n' +
      '줌 ' + z + ' · 기울기 ' + pit + '도';
  }

  setInterval(sample, SAMPLE_MS);
  setInterval(paint, 500);
})();
