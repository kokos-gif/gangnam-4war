/* ⚙ 메뉴 — 강남 전용 (UI 2단계 · 2026-08-08)
 * 저장·주소변경·시점·배속은 원래 버튼이 id 그대로 이사 온 것이라 여기서 배선하지 않는다
 * (app.js 가 id 로 찾는다). 이 파일이 하는 일은 둘뿐이다:
 *   ① 메뉴 여닫이(바깥 클릭 시 닫힘)  ② 알림 띠 표시 토글(.off)
 * ⚠ 기본은 숨김(index.html 에 .off) — 합의: 상시 노출은 자원·프로필·전투버튼·⚙ 만. */
(() => {
  const btn = document.getElementById('menu-btn'), pop = document.getElementById('menu-pop');
  if (!btn || !pop) return;
  btn.addEventListener('click', (e) => { e.stopPropagation(); pop.classList.toggle('hidden'); });
  document.addEventListener('click', (e) => {
    if (!pop.classList.contains('hidden') && !pop.contains(e.target) && e.target !== btn) pop.classList.add('hidden');
  });
  const wire = (btnId, targetId) => {
    const b = document.getElementById(btnId), t = document.getElementById(targetId);
    if (!b || !t) return;
    const paint = () => b.classList.toggle('on', !t.classList.contains('off'));
    b.addEventListener('click', () => { t.classList.toggle('off'); paint(); });
    paint();
  };
  wire('ticker-toggle', 'panel-ticker');
  wire('quest-toggle', 'quest-tour');
})();
