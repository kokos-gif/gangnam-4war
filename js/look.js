/* ===================================================================
 * 캐릭터 외형 저장값 — 훈련장(test.html)에서 맞춘 값을 게임 병사 전원에 일괄 적용
 *
 * 기본값의 단일 출처는 style.css :root다 (--char-bob · --char-scale · --char-walk).
 * 여기서는 '저장된 값만' :root에 덮어쓴다 — 저장이 없으면 CSS 기본값 그대로 간다.
 * 부대마다 인라인 스타일을 바르지 않는다: :root 변수 하나만 바꾸면 이미 서 있는
 * 부대·앞으로 생길 부대·전 병종이 동시에 바뀐다(그래서 '일괄 적용'이 공짜다).
 *
 * ⚠ 이 값들은 밸런스가 아니라 보이는 모습이므로 TUNE(admin)에 올리지 않는다.
 *   admin은 승점·전투력 같은 게임 수치만 다룬다 — 헌법의 '단일 출처' 원칙대로,
 *   CSS로 끝나는 것은 CSS에 둔다.
 * =================================================================== */
const LOOK_KEY = 'mapgo_look';
/* 저장 키 → CSS 변수 + 단위. 저장은 숫자만(단위 없이) 하고 단위는 여기서 붙인다 —
 * 슬라이더 값과 저장값이 같은 모양이라 나중에 항목을 늘려도 헷갈리지 않는다. */
const LOOK_VARS = {
  bob:   { css: '--char-bob',   unit: 'px' }, // 걷기 상하 흔들림 폭
  scale: { css: '--char-scale', unit: '' },   // 캐릭터 표시 배율 (줌 배율 --us와는 별개)
  walk:  { css: '--char-walk',  unit: 's' },  // 걷기 프레임·흔들림 주기
  /* 공격 때만 곱하는 배율 — 걷기 그림과 공격 그림이 캔버스를 채우는 비율이 달라서 생긴
   * 크기 차이를 눈으로 맞추는 손잡이다. 1 = 걷기와 같은 크기 (style.css :root 설명 참조). */
  charAtk: { css: '--char-atk-k', unit: '' },
  /* 스킬1 재생 시간(초) — 작을수록 빠르다. 공격(.35s)은 CSS 에 박혀 있고 이것만 변수인 이유는
   * style.css :root 의 --char-sk1 설명 참조. 모션 클래스 길이도 이 값을 따라온다(squad.js). */
  skill: { css: '--char-sk1', unit: 's' },
  /* ── 몹 (2026-08-01) ──
   * 몹은 진영이 없고 표(MOB_TYPES)가 두 판의 공유 계약이라 **양판이 같은 값**이어야 한다.
   * 그런데 localStorage 는 판마다(포트마다) 갈라져 있어 여기 저장만으로는 한쪽만 바뀐다 —
   * 그래서 훈련장의 [게임 적용]은 이 값을 에셋 툴로 보내 양판 style.css :root 에 박는다.
   * 여기 저장은 '그 창에서 미리보기' 용이다. */
  mobH:     { css: '--mob-h',      unit: 'px' },
  mobBossH: { css: '--mob-boss-h', unit: 'px' },
  mobWalk:  { css: '--mob-walk',   unit: 's' },
  mobAtk:   { css: '--mob-atk-k',  unit: '' },   // 반격 때만 곱하는 배율 (1 = 걷기와 같은 크기)
};

function readLook() {
  try {
    const o = JSON.parse(localStorage.getItem(LOOK_KEY) || '{}');
    return (o && typeof o === 'object') ? o : {};
  } catch (e) { return {}; }
}
function applyLook(look) {
  if (!look) return;
  for (const [k, v] of Object.entries(LOOK_VARS)) {
    const n = +look[k];
    if (look[k] === undefined || look[k] === null || look[k] === '' || !isFinite(n)) continue;
    document.documentElement.style.setProperty(v.css, n + v.unit);
  }
}
function saveLook(look) {
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); return true; } catch (e) { return false; }
}
function clearLook() { // 저장 삭제 + 인라인 덮어쓰기 제거 → style.css 기본값으로 복귀
  try { localStorage.removeItem(LOOK_KEY); } catch (e) {}
  for (const v of Object.values(LOOK_VARS)) document.documentElement.style.removeProperty(v.css);
}
/* style.css :root에 적힌 기본값 (덮어쓰기를 지운 뒤 읽어야 참값) — 훈련장 '기본값으로' 버튼용 */
function cssDefaultLook(key) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(LOOK_VARS[key].css);
  return parseFloat(raw);
}

applyLook(readLook()); // 로드 시점에 즉시 — 첫 마커가 그려지기 전에 :root를 확정한다
