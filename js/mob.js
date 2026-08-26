/* ===================================================================
 * 서울 점령전 — mob.js (8/10): 몹(야수·도적·우두머리·좀도둑) — 배회·추격·교전·드롭
 * 舊 game.js를 원본 순서 그대로 분할한 것 — 클래식 <script>라 최상위 let/const가
 * 전역 렉시컬 스코프를 공유한다. index.html 로드 순서 유지 필수:
 *   data → util → squad → combat → hud → loop → territory → sites_lairs → mob → sites → save → app
 * =================================================================== */
'use strict';

/* ==================== 몹 (야수·도적) ====================
 * 플레이어 주변을 느긋하게 배회하는 단일 개체. 부대(Squad) 전투와 별개로 '클릭 사냥'만 한다.
 * ⚠ 이동은 직선 배회 — 몹은 짧은 거리만 어슬렁대므로 일반 부대 경로와 분리한다.
 * [아이콘 교체 지점] 지금은 이모지. PNG 준비되면 각 종류에 png: '경로'만 채우면
 *   mobIconHTML()이 자동으로 <div class="mob-png">로 바꿔 그린다(코드 수정 불필요).
 * [시트 재생] MOB_TYPES 항목에 sheet:{fam,vars} 를 달면 그림 한 장 대신 8칸 걷기 시트를 쓴다
 *   (곰이 그렇다). 그림이 없는 종은 png/icon 그대로 — 섞여 있어도 된다. */
/* ⚠ 몹 표(MOB_TYPES·MOB_KIND)는 data.js에 있다 — 판마다 서식 몹이 다르기 때문(sites.js의
 *   "함수는 공유, 좌표 테이블은 분기"와 같은 원칙). 이 파일은 표를 해석하는 엔진만 갖는다.
 *
 * 수치 해석 규칙: 개체(MOB_TYPES 항목)에 값이 있으면 그것을, 없으면 종류(MOB_KIND) 기본값을 쓴다.
 *   값은 리터럴 숫자이거나 TUNE 키 문자열 — 관리자 패널로 조절할 값은 TUNE 키로 둔다.
 *   덕분에 "늑대만 반격 1.5", "곰만 홍삼 2개" 같은 개체별 편차를 표 한 줄로 표현할 수 있다. */
function mobStat(type, kind, field, dflt) {
  const K = MOB_KIND[kind] || {};
  const src = (type && type[field] !== undefined) ? type[field] : K[field];
  if (src === undefined || src === null) return dflt;
  if (typeof src !== 'string') return src;
  /* ⚠ TUNE 키 문자열인데 그 키가 없으면 **기본값으로 떨어뜨린다**. 예전엔 undefined 를 그대로
   *   돌려줘, 표에 오타 한 글자가 나면 세 갈래로 조용히 번졌다(2026-08-07 감사):
   *     ① 체력 → Math.max(1, undefined*mul) = NaN → damageMob 의 `NaN > 0` 이 false 라 **1타 즉사**
   *     ② 피해 → mobBite 의 `raw <= 0` 을 NaN 이 통과 → 플레이어 병력이 NaN 으로 영구 오염
   *     ③ 리스폰 → `gameTime >= NaN` 이 영영 false → 그 종이 **조용히 멸종**
   *   몹 표는 판별 데이터라 판마다 손으로 적는다 — 오타를 못 막으면 엔진이 막아야 한다. */
  const v = TUNE[src];
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    if (!mobStat._warned) mobStat._warned = new Set();
    if (!mobStat._warned.has(src)) {
      mobStat._warned.add(src);
      console.warn(`[mobStat] TUNE.${src} 가 없거나 숫자가 아닙니다 — 기본값 ${dflt} 을 씁니다(${kind}/${field}).`);
    }
    return dflt;
  }
  return v;
}
/* 종류 안에서 개체를 뽑을 때의 상대 출현빈도 (기본 1 — 0.5면 절반, 0.25면 1/4로 나온다) */
function mobWeight(t) { return t.weight === undefined ? 1 : t.weight; }
function mobTune(key, dflt) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? dflt) : dflt;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : dflt;
}
function mobHasOwnCount(t) { return !!(t && t.count !== undefined); }
/* 몹 공격력·방어력 전역 배수 — 개체 표(MOB_TYPES)를 건드리지 않고 한 번에 조절하는 단일 출처.
 * 몹에겐 방어 배수가 따로 없다(체력이 곧 맷집) → '방어력' = 체력에 곱한다.
 * ⚠ 반드시 이 두 함수를 거칠 것. mobStat을 직접 부르면 배수가 빠져 툴팁이 거짓말을 한다. */
function mobMaxHp(t, kind) { return Math.max(1, mobStat(t, kind, 'hp', 10) * TUNE.MOB_DEF_MUL); }
function mobDmg(t, kind) { return mobStat(t, kind, 'dmg', 0) * TUNE.MOB_ATK_MUL; }
let mobs = [];            // {type, kind, pos, home, target, marker, el, dead, hp, maxHp, aggro, boss}
let mobRespawn = [];      // 처치 후 재등장 예정 시각(gameTime) 목록 — {kind, at}
let mobTarget = null;     // 지금 교전(추격) 중인 몹 — 클릭으로 지정
let mobChaseCd = 0;       // 추격 목적지 갱신 쿨다운(실시간 초)
let mobChaseTries = 0;    // 목적지 갱신 횟수 — 계속 놓치면 추격 포기
let mobSpawnOrigin = null;// 본게임에서 고른 시작 동 — 신규 사냥 링은 이동하는 플레이어를 따라가지 않는다
let mobFixedSpawnRetryAt = Object.create(null); // 고정 정원 종의 실패 재시도 시각(실시간 ms)
let dokkaebiAttackWarnAt = 0; // 실시간 ms — 누르고 있는 공격이 경고 로그를 도배하지 않게 한다

function showDokkaebiAttackLock(mob) {
  if (!mob || !Array.isArray(mob.pos) || typeof floatText !== 'function') return;
  const notice = floatText(mob.pos, '🔒 만렙 전 공격 불가');
  if (!notice) return;
  notice.classList.add('attack-lock-warning');
  const layer = document.getElementById('fx-layer');
  const sprite = mob.el && mob.el.querySelector
    ? mob.el.querySelector('.mob-png, .mob-emoji') : null;
  if (!layer || !sprite || typeof sprite.getBoundingClientRect !== 'function') return;
  const layerRect = layer.getBoundingClientRect();
  const rect = sprite.getBoundingClientRect();
  if (!(rect.width > 0) || !(rect.height > 0)) return;
  notice.style.left = `${rect.left - layerRect.left + rect.width / 2}px`;
  notice.style.top = `${rect.top - layerRect.top - 34}px`;
}

function playerAtMaxRank(sq = player) {
  return !!(sq && typeof RANKS !== 'undefined' && RANKS.length
    && sq.rankIdx >= RANKS.length - 1);
}
function playerCanAttackMob(mob, notify = false, sq = player) {
  if (!mob || !mob.dokkaebiRaidTeamId || playerAtMaxRank(sq)) return true;
  const now = performance.now();
  if (notify && now >= dokkaebiAttackWarnAt) {
    dokkaebiAttackWarnAt = now + 1200;
    showDokkaebiAttackLock(mob);
    log('👹 돈깨비 순찰대는 너무 강합니다 — 만렙이 되어야 공격할 수 있습니다', 't-info');
  }
  return false;
}

function fixedMobSpawnReady(key, now = performance.now()) {
  return now >= (mobFixedSpawnRetryAt[key] || 0);
}
function noteFixedMobSpawnResult(key, spawned, now = performance.now()) {
  if (spawned) delete mobFixedSpawnRetryAt[key];
  else mobFixedSpawnRetryAt[key] = now
    + Math.max(50, mobTune('MOB_FIXED_SPAWN_RETRY_MS', 1000));
  return spawned;
}

function mobInFight(mob) {
  return !!(mob && !mob.dead && (mob.aggro || mobTarget === mob));
}
function banditFightActive() {
  return mobs.some(m => m.kind === 'bandit' && mobInFight(m));
}

function mobIconHTML(t, boss, visualOptions = null) {
  /* 시트가 있는 종은 걷기 8칸 + 반격 4칸으로 그린다 (에셋 툴 char_make_tool 산출물).
   * 파일 이름 규칙은 툴의 config.game_sheet_rel 과 **같은 계약**이다 —
   *   img/sheet/mob/{종}/[boss_]{변종}_{종}_{walking|atk}_sheet_A.png
   * 추적 필수 시트는 저장소 검사가 파일을 보장한다. optional 선택 시트만 생성 직후 두 파일을
   * 확인해 하나라도 없으면 이모지로 돌아간다. 재생은 style.css 의 .mob-png.sheet8 이 맡는다. */
  if (t.sheet) {
    const s = t.sheet;
    const visual = visualOptions && typeof visualOptions === 'object' ? visualOptions : {};
    /* 목록은 전부 **실제로 있는 파일**의 변종 이름이다(에셋 툴 pipeline/wire.py 가 적는다).
     *   vars/atk 일반 걷기·공격 변종 · boss/bossAtk 우두머리 걷기·공격 변종
     * 이름 규칙은 툴의 config.game_sheet_rel 과 같은 계약이다:
     *   img/sheet/mob/{종}/[boss_]{변종}_{종}_{walking|atk}_sheet_A.png
     * ⚠ 종 단위 참/거짓이 아니라 **변종 단위 목록**인 이유: 한 종의 변종끼리 가진 것이
     *   다르다. 탈주병은 몽둥이만 공격 시트를 채택했는데 종 단위로 '공격 있음' 을 적었더니
     *   검 탈주병이 반격하는 순간 404 로 빈 칸이 됐다(2026-08-05 실측).
     *   없는 파일을 가리키면 이모지 폴백도 못 하고 그냥 사라진다 — 목록이 유일한 안전장치다. */
    const has = (k, v) => Array.isArray(s[k]) && s[k].includes(v);
    const regularPool = Array.isArray(s.vars) ? s.vars : [];
    const bossPool = Array.isArray(s.boss) ? s.boss : [];
    const forcedVariant = typeof visual.sheetVariant === 'string' ? visual.sheetVariant : null;
    // 2026-08-21 — 왕 전용 변형이 있으면 일반 목록과 섞지 않아 수행원이 왕 외형을 쓰지 않게 한다.
    const pool = boss && bossPool.length ? bossPool : regularPool;
    if (forcedVariant === null && !pool.length) return `<span class="mob-emoji">${t.icon}</span>`;
    // 변종(흑곰·불곰…)은 **한 번만** 뽑아 걷기·공격에 같이 쓴다. 두 번 뽑으면 때릴 때 색이 바뀐다
    const v = forcedVariant === null ? pool[Math.floor(Math.random() * pool.length)] : forcedVariant;
    // 우두머리 그림이 없는 변종은 일반 그림을 쓴다 — CSS 가 --mob-boss-h 로 크게 그리므로
    // 화면에선 '큰 도적' 으로 제대로 보인다(빈 칸보다 훨씬 낫다).
    const useBoss = boss && has('boss', v);
    const p = a => `img/sheet/mob/${s.fam}/${[useBoss ? 'boss' : '', v, s.fam].filter(Boolean).join('_')}_${a}_sheet_A.png`;
    // ⚠ 이름을 --mob-walk 로 하지 말 것. :root 의 --mob-walk 는 걷기 **속도**(초)라
    //   같은 이름을 쓰면 이 요소에서만 속도가 url(...) 로 덮여 애니메이션이 죽는다.
    // ⚠ 공격 시트가 없으면 --mob-sheet-atk 을 **아예 안 꽂는다**. 빈 값이라도 꽂으면 변수가
    //   '정의됨'이 되어 style.css 의 폴백 var(--mob-sheet-atk, var(--mob-sheet-walk)) 가
    //   원리상 발동하지 못하고, 반격하는 순간 404 로 몹이 통째로 사라진다.
    const hasAtk = forcedVariant !== null && typeof visual.sheetHasAtk === 'boolean'
      ? visual.sheetHasAtk : has(useBoss ? 'bossAtk' : 'atk', v);
    const walkPath = p('walking');
    const atkPath = hasAtk ? p('atk') : '';
    const atk = atkPath ? `--mob-sheet-atk:url('${atkPath}')` : '';
    /* 에셋 툴(char_make_tool)의 캐릭터 보정 — 종마다 크기·걷기 주기가 다를 수 있다.
     * 왜 여기서 꽂나: 이 요소의 클래스는 `mob-{부류}`(beast/human)라 **CSS 로는 종을 못 가른다**
     *   (늑대와 곰이 같은 클래스다). 그림을 이미 인라인으로 꽂고 있으니 같은 자리에 얹는다.
     * 값은 완성된 px·s 다(배수가 아니다) — 여기서는 곱할 상대(:root 숫자)를 읽을 수 없다.
     * 없으면 아무것도 안 꽂는다 → :root 의 전역값 그대로다. */
    /* 2026-08-23 — 변종별 덮어쓰기(lookVars). 종 하나에 값 하나뿐이라 돈깨비
     * 10 변종이 한 줄을 나눠 썼는데, 공격 시트 속 인물 크기가 변종마다
     * 0.72~1.00 으로 갈려서(땅 0.72 · 기본 1.00) 한 값으로 둘을 동시에 못 맞췄다.
     * look 위에 **겹쳐** 읽는 이유: 변종 줄에는 종과 다른 항목만 들어 있다.
     * 통째로 갈아 끼우면 h·walk 를 안 적은 변종이 크기·속도를 잃는다. */
    /* ⚠ **우두머리는 lookVars 를 안 읽는다.** 변종 문자열이 같아도 그림이 다르다:
     *   일반 v='black' -> black_bear_…      우두머리 v='black' -> boss_black_bear_…
     * 돈깨비는 더 심하다 — 'big' 은 boss 목록에만 있어서 v='big' 은 **항상**
     * 우두머리다. 그런데 그 값은 아무도 안 쓰는 big_dokkaebi_… 를 재서 나온 것이라,
     * 그대로 먹이면 우두머리가 15% 크게 선다(실측 2026-08-23 리뷰).
     * 우두머리 몫은 bossH·bossWalk 라는 제 통로가 이미 있다. */
    const lkv = (!useBoss && t.lookVars && t.lookVars[v]) || {};
    const lk = visual.useTypeLook === false ? {} : { ...(t.look || {}), ...lkv };
    /* ⚠ 우두머리 높이도 **제 종 값으로 떨어진다**(bossWalk ?? walk 와 같은 관용구).
     * 폴백이 없던 동안 돈깨비왕은 :root 의 --mob-boss-h(72px)로 서고 부하는 종 값
     * 139.7px 로 서서, 왕이 부하의 절반 크기였다(2026-08-23 리뷰 실측).
     * 영향은 '우두머리가 있고 look.h 도 있는' 항목뿐이다 — 지금은 돈깨비 하나다
     * (곰·표범은 우두머리는 있지만 look 이 없어 전과 같이 :root 를 쓴다). */
    const sz = useBoss ? (lk.bossH ?? lk.h) : lk.h,
          wk = useBoss ? (lk.bossWalk ?? lk.walk) : lk.walk;
    // 공격 배수도 우두머리 몫이 따로다 — 위 sz·wk 와 **같은 관용구**(bossWalk ?? walk).
    // 그림이 다르므로(boss_big_… 와 big_…) 한 값을 나눠 쓰면 한쪽이 반드시 틀어진다.
    const ak = useBoss ? (lk.bossAtkK ?? lk.atkK) : lk.atkK;
    const look = [sz ? `--mob-${useBoss ? 'boss-' : ''}h:${sz}px` : '',
                  wk ? `--mob-walk:${wk}s` : '',
                  ak ? `--mob-atk-k:${ak}` : ''].filter(Boolean).join(';');
    const style = [`--mob-sheet-walk:url('${walkPath}')`, atk, look].filter(Boolean).join(';');
    const optional = s.optional === true;
    const walkData = optional ? ` data-mob-sheet-walk="${walkPath}"` : '';
    const atkData = optional && atkPath ? ` data-mob-sheet-atk="${atkPath}"` : '';
    const fallback = optional ? `<span class="mob-emoji mob-sheet-fallback hidden">${t.icon}</span>` : '';
    return `<div class="mob-png sheet8"${walkData}${atkData} style="${style}"></div>${fallback}`;
  }
  return t.png
    ? `<div class="mob-png" style="background-image:url('${t.png}')"></div>`
    : `<span class="mob-emoji">${t.icon}</span>`;
}
/* 2026-08-23 — 로컬 선택 시트를 커밋하지 않은 배포에서도 몹이 투명해지지 않게 한다.
 * 걷기·공격 중 하나라도 없으면 그 개체만 이모지로 바꾸며, 확인용 Image는 DOM 개체에
 * 붙였다가 두 요청이 끝나면 놓아 전역 캐시·타이머·리스너를 만들지 않는다. */
function wireMobSheetFallback(root) {
  const sprite = root && root.querySelector('.mob-png.sheet8[data-mob-sheet-walk]');
  const fallback = root && root.querySelector('.mob-sheet-fallback');
  if (!sprite || !fallback || typeof Image !== 'function') return;
  const urls = [sprite.dataset.mobSheetWalk, sprite.dataset.mobSheetAtk].filter(Boolean);
  if (!urls.length) return;
  let pending = urls.length;
  const showFallback = () => {
    sprite.classList.add('hidden');
    fallback.classList.remove('hidden');
  };
  const settled = () => {
    pending--;
    if (pending <= 0) delete sprite._mobSheetProbes;
  };
  const probes = [];
  sprite._mobSheetProbes = probes;
  for (const url of urls) {
    try {
      const probe = new Image();
      probes.push(probe);
      probe.onload = settled;
      probe.onerror = () => { showFallback(); settled(); };
      probe.src = url;
    } catch (_) {
      showFallback();
      settled();
    }
  }
}
/* 내 공격이 닿는 거리 — 궁병은 리치 2배(헌법 5조: 궁병 선제사격).
 * 몹의 반격은 항상 MOB_HUNT_RADIUS 안에서만 → 궁병은 몹이 붙기 전 몇 대 공짜로 때린다. */
function mobEngageRange() {
  return TUNE.MOB_HUNT_RADIUS * (player && player.type === 'arc' ? 2 : 1);
}
function mobSpawnRange(t) {
  if (!t || !t.spawnRing) return [TUNE.MOB_SPAWN_MIN, TUNE.MOB_SPAWN_MAX];
  const r1 = Math.max(0, mobTune('MOB_HUNT_RING1_RADIUS', 450));
  const r2 = Math.max(r1, mobTune('MOB_HUNT_RING2_RADIUS', 1100));
  const r3 = Math.max(r2, mobTune('MOB_HUNT_RING3_RADIUS', 1800));
  if (t.spawnRing === 1) return [Math.min(TUNE.MOB_SPAWN_MIN, r1), r1];
  if (t.spawnRing === 2) return [r1, r2];
  return [r2, r3];
}
const MOB_WU_CORE_DONGS = new Set(['압구정동', '신사동', '논현동', '청담동', '삼성동']);
function mobRegionalSpreadMul(origin) {
  if (!Array.isArray(origin) || typeof guAt !== 'function') return 1;
  return MOB_WU_CORE_DONGS.has(guAt(origin))
    ? Math.max(0, mobTune('MOB_WU_SPREAD_MUL', 1.25)) : 1;
}
/* 2026-08-20 — 좁은 한강변인 압구정 본토는 같은 원형 반경의 육지 후보가 한쪽에 압축된다.
 * 종별 링 구조는 유지하고 생성 반경만 넓혀 몹을 주변 동까지 조금 더 분산한다. */
function mobSpawnRangeAt(t, origin) {
  const range = mobSpawnRange(t);
  const spread = mobRegionalSpreadMul(origin);
  return [range[0] * spread, range[1] * spread];
}
function mobPointInWater(pos) {
  if (typeof WATER_RINGS === 'undefined' || typeof pointInRing !== 'function') return false;
  return WATER_RINGS.some(w => pos[0] >= w.x0 && pos[0] <= w.x1
    && pos[1] >= w.y0 && pos[1] <= w.y1 && pointInRing(pos, w.r));
}
/* 개구리는 시작 링 반경을 무시하고 가장 가까운 수면 경계의 육지 쪽에 선다.
 * 수면 표는 자동 생성물이라 손대지 않고, 각 선분의 양쪽 법선 후보 중 물이 아닌 쪽을 고른다. */
function mobShoreSpawnPoint(origin) {
  if (typeof WATER_RINGS === 'undefined' || !WATER_RINGS.length) return null;
  const gap = Math.max(1, mobTune('MOB_FROG_SHORE_GAP', 15));
  const originDong = typeof guAt === 'function' ? guAt(origin) : null;
  const candidates = [];
  for (const w of WATER_RINGS) {
    for (let i = 0, j = w.r.length - 1; i < w.r.length; j = i++) {
      const a = w.r[j], b = w.r[i];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const along = bearingBetween(a, b);
      for (const side of [-90, 90]) {
        const p = offsetPoint(mid, gap, along + side);
        if (mobPointInWater(p)) continue;
        if (originDong && typeof guAt === 'function' && !guAt(p)) continue;
        candidates.push({ p, d: haversine(origin, p) });
      }
    }
  }
  candidates.sort((a, b) => a.d - b.d);
  for (const c of candidates) {
    if (mobs.some(m => haversine(m.pos, c.p) < TUNE.MOB_MIN_GAP)) continue;
    return c.p;
  }
  return null;
}
function spawnMob(kind, forcedKey = null, options = null) {
  if (!player || player.state === 'dead') return null;
  const spawnOptions = options && typeof options === 'object' ? options : {};
  const pool = Object.entries(MOB_TYPES).filter(([key, t]) => t.kind === kind
    && (forcedKey ? key === forcedKey : !mobHasOwnCount(t)));
  if (!pool.length) return null;
  // 가중 추첨 — weight가 낮은 개체(곰·표범 등)는 그만큼 드물게 뽑힌다
  let roll = Math.random() * pool.reduce((s, e) => s + mobWeight(e[1]), 0);
  let picked = pool[pool.length - 1];
  for (const e of pool) { roll -= mobWeight(e[1]); if (roll <= 0) { picked = e; break; } }
  const [key, t] = picked;
  /* 판별 데이터가 선택적 배치 훅을 제공하면 그 자리를 우선한다.
   * 강남판의 도적·탈주병은 소굴에 고정되고, 훅이 없는 부모판·야수는 아래 옛 링 배치 그대로다.
   * undefined=옛 방식, null=이번 보충 보류, {pos,lairId}=고정 서식지. */
  const forcedPos = Array.isArray(spawnOptions.pos) ? spawnOptions.pos.slice() : null;
  const customSpawn = forcedPos ? undefined
    : (typeof mobSpawnPoint === 'function' ? mobSpawnPoint(key, t) : undefined);
  let pos = null, lairId = null;
  if (forcedPos) {
    pos = forcedPos;
  } else if (customSpawn !== undefined) {
    if (!customSpawn) return null;
    pos = (Array.isArray(customSpawn) ? customSpawn : customSpawn.pos).slice();
    lairId = Array.isArray(customSpawn) ? null : (customSpawn.lairId || null);
  } else {
    // 기존 몹은 플레이어 주변, 종별 정원이 있는 신규 몹은 본게임 시작점 주변에 고정 배치한다.
    const center = mobHasOwnCount(t) && mobSpawnOrigin ? mobSpawnOrigin : player.pos;
    if (t.shoreOnly) pos = mobShoreSpawnPoint(center);
    // 개구리 외 몹은 해당 링의 육지에 배치한다.
    if (!t.shoreOnly) {
      const [spawnMin, spawnMax] = mobSpawnRangeAt(t, center);
      // zone이 지정된 개체(예: 동맹성 주변에만 사는 표범)는 그 구역 안에서만 자리를 잡는다.
      // 구역을 못 찾으면 이번 보충은 건너뛴다 — 다음 틱에 다른 개체가 뽑힐 기회가 된다.
      // ⚠ 각도를 완전 랜덤으로 뽑으면 한쪽에 뭉치고 반대편이 통째로 빈다(실제 관측된 문제).
      //   주변을 8섹터로 나눠 '지금 가장 비어 있는 섹터'부터 시도한다 → 사방에 고르게 깔린다.
      const SECT = 8, mine = Array(SECT).fill(0);
      for (const m of mobs) {
        const d = haversine(center, m.pos);
        if (d > spawnMax * 1.5) continue; // 멀리 떨어진 개체는 분포 계산에서 제외
        mine[Math.floor(((bearingBetween(center, m.pos) % 360) + 360) % 360 / (360 / SECT)) % SECT]++;
      }
      const order = Array.from({ length: SECT }, (_, i) => i)
        .sort((a, b) => (mine[a] - mine[b]) || (Math.random() - 0.5)); // 동수면 무작위 — 매번 같은 자리 방지
      for (const s of order) {
        for (let i = 0; i < 8 && !pos; i++) {
          const ang = s * (360 / SECT) + Math.random() * (360 / SECT);
          const p = offsetPoint(center, spawnMin + Math.random() * (spawnMax - spawnMin), ang);
          if (nearHanRiver(p)) continue;
          // 판 밖(경계 밖)엔 두지 않는다. 단 플레이어 자신이 판 밖(지원군 지역)이면 이 검사를 건다
          // — 그러면 그 지역에서 몹이 아예 안 나오기 때문이다.
          if (!guAt(p) && guAt(center)) continue;
          if (mobs.some(m => haversine(m.pos, p) < TUNE.MOB_MIN_GAP)) continue; // 서로 뭉치지 않게
          if (t.zone && typeof mobZoneOk === 'function' && !mobZoneOk(t.zone, p)) continue;
          pos = p;
        }
        if (pos) break;
      }
    }
  }
  if (!pos) return null;

  // 우두머리 변종 — 같은 종류인데 체력 MOB_BOSS_HP_MUL배, 드롭 MOB_BOSS_DROP_MUL배
  const boss = typeof spawnOptions.boss === 'boolean'
    ? (!t.noBoss && spawnOptions.boss)
    : (!t.noBoss && Math.random() < TUNE.MOB_BOSS_PCT);
  const name = boss ? t.boss : t.name;
  const maxHp = Math.round(mobMaxHp(t, kind) * (boss ? TUNE.MOB_BOSS_HP_MUL : 1));
  const K = MOB_KIND[kind];

  const el = document.createElement('div');
  el.className = `mob-marker mob-${kind}` + (boss ? ' mob-boss' : '');
  // 애니메이션·스케일은 반드시 내부 래퍼에만 (헌법 1조: 마커 루트 transform 금지)
  el.innerHTML = `<div class="mob-inner">${mobIconHTML(t, boss, spawnOptions)}</div>`
    + `<div class="mob-hp"><i></i></div><span class="mob-label">${boss ? '👑' : ''}${name}</span>`;
  wireMobSheetFallback(el.querySelector('.mob-inner'));
  const mob = {
    key, type: t, kind, name, boss, lairId, pos: pos.slice(), home: pos.slice(), target: null, el, dead: false,
    hp: maxHp, maxHp, aggro: false, myTimer: 0, hisTimer: 0, fleeTimer: 0,
  };
  el.addEventListener('click', ev => { ev.stopPropagation(); huntMob(mob); });
  mob.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(pos).addTo(map);
  // 전투를 가리지 않도록 지도 정보창은 이름과 현재 남은 수만 한 줄로 제한한다.
  addTip(el, () => `${name} · ${mobCountLabel(mob)}`);
  mobs.push(mob);
  return mob;
}
/* 2026-08-21 — 여우·늑대·도깨비에게 '명'은 안 맞는다. 사람(도적)만 병력 단위를 쓴다. */
function mobCountLabel(mob) {
  const n = Math.max(0, Math.ceil(mob.hp));
  return mob.kind === 'bandit' ? `${n}명` : `HP ${n}`;
}
/* 드롭량 — 우두머리는 배수 적용. 개체별 오버라이드 우선(mobStat), 없는 항목은 0 */
function mobDrop(mob, what) {
  const base = mobStat(mob.type, mob.kind, what, 0);
  return Math.round(base * (mob.boss ? TUNE.MOB_BOSS_DROP_MUL : 1));
}
function mobRespawnTicket(mob, at) {
  if (mob && mob.noGenericRespawn) return null;
  const ticket = { kind: mob.kind, at };
  if (mobHasOwnCount(mob.type)) ticket.key = mob.key;
  return ticket;
}
function removeMob(mob) {
  if (typeof continuousRaidMobRemoved === 'function') continuousRaidMobRemoved(mob);
  if (typeof dokkaebiRaidMobRemoved === 'function') dokkaebiRaidMobRemoved(mob);
  if (typeof questTourMobRemoved === 'function') questTourMobRemoved(mob);
  mob.dead = true;
  if (typeof hideMapTipFor === 'function') hideMapTipFor(mob.el);
  mob.marker.remove();
  mobs = mobs.filter(m => m !== mob);
  if (mobTarget === mob) mobTarget = null;
}
function renderMobHp(mob) {
  const bar = mob.el.querySelector('.mob-hp');
  if (!bar) return;
  mob.el.classList.toggle('hurt', mob.hp < mob.maxHp); // 무손상일 땐 체력바 숨김
  bar.firstElementChild.style.width = Math.max(0, mob.hp / mob.maxHp * 100) + '%';
}
/* 몹 공격 모션 — flip은 .mob-inner가 쓰므로 애니메이션은 그 안쪽 아이콘에만 (충돌 방지) */
function mobStrikeFx(mob) {
  mob.el.classList.remove('striking');
  void mob.el.offsetWidth;
  mob.el.classList.add('striking');
  setTimeout(() => mob.el && mob.el.classList.remove('striking'), 320);
}
function damageMob(mob, n, crit = false, shownDamage = null) {
  if (!playerCanAttackMob(mob, true)) return false;
  if (mob && mob.dokkaebiRaidTeamId && typeof dokkaebiRaidEngageTeam === 'function') {
    dokkaebiRaidEngageTeam(mob);
  }
  const hitGrade = typeof hitFxGradeForMob === 'function' ? hitFxGradeForMob(mob, n, crit) : 1;
  mob.hp -= n;
  if (typeof playPlayerHitFeedback === 'function') playPlayerHitFeedback(player, mob, hitGrade);
  // 치명타여도 **새 글자를 하나 더 만들지 않는다** — 원래 뜨던 숫자의 모양만 바꾼다
  // (20배속에서 타격마다 DOM 이 늘면 화면이 멈춘다. 무적 표시로 실측했다.)
  const scale = typeof hitFxDamageScale === 'function' ? hitFxDamageScale(hitGrade) : 1;
  if (typeof allowCombatFloat !== 'function' || allowCombatFloat()) {
    const attackPower = Number.isFinite(shownDamage) ? shownDamage
      : (player && Number.isFinite(player.attackTotal) ? player.attackTotal : n);
    const criticalMultiplier = player && Number.isFinite(player.critMul) ? player.critMul : 1;
    if (typeof showCombatDamage === 'function') {
      showCombatDamage(mob.pos, attackPower, crit, criticalMultiplier, scale);
    } else {
      floatText(mob.pos, `-${Math.round(attackPower)}`, false, true, scale, crit);
    }
  }
  renderMobHp(mob);
  if (mob.hp > 0) return false;
  if (mob.isLair && typeof destroyMobLair === 'function') {
    destroyMobLair(mob);
    return true;
  }
  killMob(mob);
  return true;
}
/* 처치 — 드롭 지급 + 재등장 예약 */
function killMob(mob) {
  const K = MOB_KIND[mob.kind];
  if (typeof noteContinuousRaidCombat === 'function') noteContinuousRaidCombat();
  if (typeof recordPlayerKill === 'function') {
    recordPlayerKill(mob.pos);
    if (typeof rewardPlayerKillMp === 'function') rewardPlayerKillMp();
  }
  const baseGold = mobDrop(mob, 'gold');
  const rewardGold = typeof killStreakGoldAmount === 'function' ? killStreakGoldAmount(baseGold) : baseGold;
  const gold = addGold(rewardGold);
  // 인삼 드롭 — 2026-08-06 개편으로 홍삼 계통(여우·곰·표범)도 인삼을 문다
  const before = player.ginseng || 0;
  player.ginseng = Math.min(TUNE.GINSENG_MAX, before + mobDrop(mob, 'ginseng'));
  const gin = player.ginseng - before;
  floatText(mob.pos, `${mob.type.icon} 처치! +${gold}냥`, true);
  log(`${mob.boss ? '👑 ' : ''}${mob.type.icon} ${mob.name} 처치! +${gold}냥`
    + (gin ? ` · 🌿인삼 +${gin}개` : ''), 't-win');
  mobLootDrop(mob, !!K.flee);   // 확률·티어 판정은 안에서 (도망꾼 여부는 옛 판 호환용)
  if (typeof awardMobExperience === 'function') awardMobExperience(mob);
  if (typeof continuousRaidMobDefeated === 'function') continuousRaidMobDefeated(mob);
  if (typeof dokkaebiRaidMobDefeated === 'function') dokkaebiRaidMobDefeated(mob);
  if (typeof questTourMobDefeated === 'function') questTourMobDefeated(mob);
  removeMob(mob);
  const ticket = mobRespawnTicket(mob, gameTime + TUNE[K.respawn || 'MOB_RESPAWN']);
  if (ticket) mobRespawn.push(ticket);
  renderInventory();
  updateHUD();
}
/* 대장군의 사냥은 플레이어 처치가 아니다. 전과·금·장비를 플레이어에게 주지 않고, 같은
 * 종류의 정상 재등장만 예약한다. */
function killMobByHero(mob) {
  if (!mob || mob.dead || mob.isLair) return false;
  const K = MOB_KIND[mob.kind];
  const nearPlayer = player && haversine(player.pos, mob.pos) <= 700;
  if (nearPlayer) floatText(mob.pos, `${mob.type.icon} 장군 사냥`, true);
  if (typeof dokkaebiRaidMobDefeated === 'function') dokkaebiRaidMobDefeated(mob);
  removeMob(mob);
  const ticket = mobRespawnTicket(mob, gameTime + TUNE[K.respawn || 'MOB_RESPAWN']);
  if (ticket) mobRespawn.push(ticket);
  return true;
}
/* 우두머리는 장비를 확정 지급한다. 옛 4티어 0.5% 굴림은 3단 체계의 상급 당첨선으로 쓴다.
 * 높은 티어부터 판정해야 4티어 0.5%가 3티어 3% 안에 먹히지 않는다. roll을 받는 이유는
 * 실제 드롭과 확률 경계 테스트가 같은 함수를 쓰게 하기 위해서다. */
function bossItemTierFromRoll(roll = Math.random()) {
  const t4 = Math.max(0, Math.min(1, TUNE.BOSS_ITEM_T4_RATE ?? 0.005));
  const t3 = Math.max(0, Math.min(1 - t4, TUNE.BOSS_ITEM_T3_RATE ?? 0.03));
  if (roll < t4) return 4;
  if (roll < t4 + t3) return 3;
  return 2;
}
function normalMobItemDropRate(mob) {
  const normal = mobTune('MOB_ITEM_DROP', 0);
  const base = mob.lairId ? mobTune('MOB_LAIR_ITEM_DROP', normal)
    : Math.max(0, Math.min(1, mobStat(mob.type, mob.kind, 'itemDrop', normal)));
  return typeof killStreakDropRate === 'function' ? killStreakDropRate(base) : base;
}
function normalMobItemTier(mob, roll = Math.random()) {
  const fixed = mob && mob.type ? Number(mob.type.itemTier) : 0;
  /* 표의 고정 등급을 유통 티어로 스냅한다. 링1 몹의 옛 T2 굴림은 기본 0으로 폐지해
   * 초반에는 하급만 나오고, 늑대·여우부터 중급이 확실히 체감되게 한다. */
  if (Number.isInteger(fixed) && fixed > 0) return snapItemTier(fixed);
  return roll < mobTune('MOB_ITEM_T2_SHARE', 0) ? snapItemTier(2) : 1;
}
function dokkaebiRaidTopItemDrop(mob, roll = Math.random()) {
  const rate = Math.max(0, Math.min(1, mobTune('DOKKAEBI_RAID_TOP_ITEM_RATE', 0.1)));
  return !!(mob && mob.dokkaebiRaidTeamId && roll < rate);
}
function dokkaebiRaidBossWeapon(type) {
  if (typeof itemsOfTier !== 'function') return null;
  const pool = itemsOfTier(6).filter(d =>
    (typeof itemEquipSlot !== 'function' || itemEquipSlot(d) === 'weapon')
    && (typeof itemUsable !== 'function' || itemUsable(d, type)));
  return pool.length ? rand(pool) : null;
}
/** 돈깨비왕 확정 전리품 둘째 — 종부의 옥세. 장신구라 병종을 안 가려 누구나 낀다.
 *  2026-08-26 — 옛 판은 옥세가 최상급 무작위 풀에만 있어 10% × 8분의 1 = 1.25%였고,
 *  사실상 아무도 본 적이 없다. 왕을 잡은 값은 확정으로 준다. */
function dokkaebiRaidBossSeal() {
  if (typeof ITEM_BY_ID !== 'object') return null;
  const d = ITEM_BY_ID.royal_seal;
  return d && (typeof itemInPlay !== 'function' || itemInPlay(d)) ? d : null;
}
/** 장비와 별도 굴림인 현지 모병책. 등급만 같은 몹의 장비 출처를 따른다.
 *  ⚠ 2026-08-26 — 보유 상한(hold)에 걸리면 addPotion 이 0 을 돌려준다. 예전엔 그대로
 *  false 로 끝나 로그 한 줄 없이 사라졌고, 25% 굴림인데 "모병책이 안 나온다" 로 보였다.
 *  먹은 당첨은 먹었다고 말해 준다 — 4마리에 한 번꼴이라 안내에는 쿨다운을 준다. */
function mobRecruitBookDrop(mob, tier, roll = Math.random()) {
  const rate = Math.max(0, Math.min(1, mobTune('RECRUIT_BOOK_DROP', 0.08)));
  if (!mob || roll >= rate || typeof addPotion !== 'function') return false;
  const id = { 1: 'recruit_book_c', 3: 'recruit_book_b', 6: 'recruit_book_a' }[snapItemTier(tier)];
  const d = id && typeof POTION_BY_ID === 'object' ? POTION_BY_ID[id] : null;
  if (!d) return false;
  if (addPotion(id, 1) < 1) {
    const now = typeof gameTime === 'number' ? gameTime : 0;
    const said = mobRecruitBookDrop.saidAt;
    if (said === undefined || now - said >= mobTune('RECRUIT_BOOK_FULL_CD', 30)) {
      mobRecruitBookDrop.saidAt = now;
      log(`📜 ${d.name} — 더 들 수 없습니다(가득 참). 가진 것을 쓰면 다시 나옵니다`, 't-info');
    }
    return false;
  }
  floatText(mob.pos, `📜 ${d.name}!`, true);
  log(`📜 [${mob.type.name}] ${d.name} 획득`, 't-win');
  if (typeof renderInventory === 'function') renderInventory();
  return true;
}
/** 장비·모병책과 별도 굴림인 소모품. 공력 물약은 grantMpPotion이 따로 굴린다. */
function mobBuffItemDrop(mob, tier, roll = Math.random()) {
  const rate = Math.max(0, Math.min(1, mobTune('BUFF_ITEM_DROP', 0.15)));
  if (!mob || roll >= rate || typeof addPotion !== 'function'
      || typeof POTION_DEFS === 'undefined') return false;
  const snapped = snapItemTier(tier);
  const pool = POTION_DEFS.filter(d => itemTier(d) === snapped && !d.recruitPct && !d.mp && !d.permaAll
    && typeof POTION_BY_ID === 'object' && POTION_BY_ID[d.id]);
  /* 2026-08-26 — 먼저 뽑힌 종류가 보유 상한이면 다른 빈 종류가 남아 있어도 당첨이
   * 사라졌다. grantBuffItem(js/data.js)이 쓰는 재시도와 같은 방식으로 맞춘다. */
  while (pool.length) {
    const d = rand(pool);
    pool.splice(pool.indexOf(d), 1);
    if (addPotion(d.id, 1) < 1) continue;
    const icon = d.icon || '🧪';
    floatText(mob.pos, `${icon} ${d.name}!`, true);
    log(`${icon} [${mob.type.name}] ${d.name} 획득`, 't-win');
    if (typeof renderInventory === 'function') renderInventory();
    return true;
  }
  return false;
}
/* [아이템 확장 지점] 좀도둑·우두머리 전리품 — UNIQUE_ITEMS에 등록만 하면 여기서 지급된다.
 * 군영 '소환창' 계통(tryUniqueDrop)과는 일부러 분리 — 서로의 기회를 잡아먹지 않게. */
function mobLootDrop(mob, flees) {
  if (!UNIQUE_ITEMS.length) { // 아직 아이템 미지정 — 자리만 잡아둔 상태
    log(`✨ ${mob.name}${josa(mob.name, '이', '가')} 보따리를 떨어뜨렸다 — 아이템 목록은 추후 지정 (현재 미획득)`, 't-info');
    return;
  }
  /* 2026-08-08 개편 — 전리품은 **가방으로** 간다. 예전엔 주우면 즉시 갈아 끼워서,
   * 1티어가 떨어지면 끼고 있던 6티어가 말없이 버려졌다. 드롭률을 5%로 열면 그 사고가 잦아진다.
   * ⚠ 가방·티어 계통이 없는 판(부모)에서는 아래 옛 길로 간다 — 도망꾼·우두머리만 즉시 장착.
   *   `typeof` 로 계통 유무를 보는 것은 이 리포의 오랜 규약이다(sageAtk·heroAtk 와 같다). */
  const hasBag = typeof bagAdd === 'function' && typeof itemsOfTier === 'function';
  if (!hasBag) {
    if (!(flees || mob.boss)) return;
    const drop = rand(UNIQUE_ITEMS);
    const slot = typeof itemEquipSlot === 'function' ? itemEquipSlot(drop) : 'trinket';
    const targetSlot = slot !== 'trinket' ? slot
      : !player.trinketItem1 ? 'trinket1' : !player.trinketItem2 ? 'trinket2' : 'trinket1';
    const key = targetSlot === 'weapon' ? 'weaponItem' : targetSlot === 'shield' ? 'shieldItem'
      : targetSlot === 'trinket2' ? 'trinketItem2' : 'trinketItem1';
    const had = player[key];                       // 갈아 끼우는 것이라 **버려지는 것**을 말해 줘야 한다
    player.equipItem(drop, targetSlot);            // 수치까지 같이 들어간다(그냥 대입하면 그림만 바뀐다)
    const gained = player[key];
    floatText(player.pos, `✨ ${gained.name}!`, true);
    log(`✨ ${mob.name} 전리품 [${gained.name}] 획득! ${(typeof itemStatText === 'function' && itemStatText(gained.stats)) || '(수치 없음)'}`
      + (had && had.id !== gained.id ? ` — [${had.name}] 을 대신 내려놓았다` : ''), 't-win');
    renderInventory();
    return;
  }
  // 등급 뽑기 — 돈깨비는 낱개마다 10% 최상급, 우두머리는 중급 이상 확정,
  // 일반 몹은 표 등급을 유통 티어로 스냅한다.
  let tier, equipmentDrop = true, guaranteedDropAdded = false;
  if (mob.dokkaebiRaidTeamId) {
    tier = 6;
    if (mob.dokkaebiRaidRole === 'boss') {
      /* 2026-08-26 — 확정 전리품이 무기 + 옥세 둘이 되어 지급을 함수로 접는다.
       * 가방이 가득이면 각각 따로 안내한다 — 무기는 들어갔는데 옥세만 못 든 경우가 있다. */
      const grantGuaranteed = (d) => {
        if (!d) return;
        if (bagAdd(d.id)) {
          guaranteedDropAdded = true;
          floatText(player.pos, `✨ ${d.name}!`, true);
          log(`✨ ${mob.name} 확정 전리품 [${d.name}] 획득 (${itemTierLabel(d)}) — 가방에서 눌러 장착`, 't-win');
        } else {
          log(`🎒 가방이 가득 차 [${d.name}]을(를) 못 주웠습니다 — 쓰지 않는 것을 상점에 파세요`, 't-info');
        }
      };
      grantGuaranteed(dokkaebiRaidBossWeapon(player.type));
      grantGuaranteed(dokkaebiRaidBossSeal());
    }
    equipmentDrop = dokkaebiRaidTopItemDrop(mob);
  } else if (mob.boss) {
    /* 2026-08-18 — 3단 체계의 우두머리는 중급 확정 + 저확률 상급이다.
     * 옛 T4 굴림(0.5%)만 상급 당첨선으로 남겨 데모 중 환호 지점을 만든다. */
    tier = bossItemTierFromRoll() >= 4 ? 6 : 3;
  } else {
    equipmentDrop = Math.random() < normalMobItemDropRate(mob);
    tier = normalMobItemTier(mob);
  }
  mobRecruitBookDrop(mob, tier);                     // 장비 가방·드롭 성공과 무관한 별도 굴림
  mobBuffItemDrop(mob, tier);                        // 모병책과도 겹치지 않는 소모품 별도 굴림
  if (typeof grantMpPotion === 'function') {
    grantMpPotion(mob.pos, tier, `[${mob.type.name}]`, mobTune('MP_POTION_DROP', 0.12));
  }
  const renderGuaranteedDrop = () => {
    if (guaranteedDropAdded && typeof renderInventory === 'function') renderInventory();
  };
  if (!equipmentDrop) { renderGuaranteedDrop(); return; }
  const pool = itemsOfTier(tier);
  if (!pool.length) { renderGuaranteedDrop(); return; } // 그 티어에 도는 물건이 없으면 조용히 넘어간다
  const d = rand(pool);
  if (!bagAdd(d.id)) {
    log(`🎒 가방이 가득 차 [${d.name}]을(를) 못 주웠습니다 — 쓰지 않는 것을 상점에 파세요`, 't-info');
    renderGuaranteedDrop();
    return;
  }
  const usable = typeof itemUsable !== 'function' || itemUsable(d, player.type);
  floatText(player.pos, `✨ ${d.name}!`, true);
  log(`✨ ${mob.name} 전리품 [${d.name}] 획득 (${itemTierLabel(d)}) — ${(typeof itemStatText === 'function' && itemStatText(d.stats)) || '(수치 없음)'}`
    + (usable ? ' · 가방에서 눌러 장착' : ` · ${typeof itemWhyNot === 'function' ? itemWhyNot(d, player.type) : ''}이라 팔 물건입니다`), 't-win');
  renderInventory();
}
/* 클릭 = 공격 명령. 멀면 자동 직선 추격 → 사거리에 들면 tickMobFight가 공방을 시작한다.
 * 부대 전투(battles)와는 별개 계통 — 몹은 Squad가 아니라 단일 개체다. */
function huntMob(mob) {
  if (!player || ['dead', 'ferry', 'retreat'].includes(player.state)) return;
  if (!playerCanAttackMob(mob, true)) return;
  /* ⌨ WASD 판에서는 몹 마커 클릭 자동추격을 쓰지 않는다 (2026-08-18 대개편).
   * 좌클릭이 공격이라, 때리려고 누른 클릭이 곧바로 진군 명령이 되어 조작을 잡아먹는다.
   * 소굴 목책도 예외 없이 좌클릭 공격 대상으로 처리한다(js/wasd_move.js). */
  if (typeof wasdMode === 'function' && wasdMode()) return;
  if (player.state === 'battle') { log('⚔️ 교전 중에는 몹을 공격할 수 없습니다!', 't-battle'); return; }
  const leash = typeof playerTargetLeash === 'function' ? playerTargetLeash() : 300;
  if (haversine(player.pos, mob.pos) > leash) {
    log(`🎯 ${mob.name}${josa(mob.name, '은', '는')} 너무 멉니다 — ${leash}m 안에서 지정하세요`, 't-info');
    return;
  }
  // 부대 타겟팅 해제 — 남겨두면 근접 교전 중 tickTargeting이 적 부대 쪽으로 재경로를 잡는다
  if (player.attackTarget) { player.attackTarget = null; clearTargetRing(); setFrontBadge(false); }
  mob.myTimer = 0; mob.hisTimer = 0;
  mobChaseTries = 0;
  if (haversine(player.pos, mob.pos) > mobEngageRange()) {
    mobChaseCd = 2.5;
    commandMove(mob.pos.slice(), null, 'attack'); // 내부에서 mobTarget을 비운다 → 아래에서 다시 지정
    log(`${mob.type.icon} ${mob.name}에게 진군 — 사거리에 들면 자동 교전`, 't-info');
  } else {
    log(`${mob.type.icon} ${mob.name}${josa(mob.name, '과', '와')} 교전!`, 't-battle');
  }
  mobTarget = mob;
}
function clearMobs() {
  mobs.slice().forEach(removeMob); mobs = []; mobRespawn = []; mobTarget = null;
  delete mobRecruitBookDrop.saidAt;
  dokkaebiAttackWarnAt = 0;
  mobFixedSpawnRetryAt = Object.create(null);
  mobSpawnOrigin = player && Array.isArray(player.pos) ? player.pos.slice() : null;
  if (typeof resetDokkaebiRaidPatrol === 'function') resetDokkaebiRaidPatrol();
  if (typeof resetMobLairs === 'function') resetMobLairs();
}

/* 교전 처리 — 사거리 안이면 행군을 멈추고 서로 주고받는다 */
function tickMobFight(gdt, dt) {
  if (mobChaseCd > 0) mobChaseCd -= dt;
  if (!mobTarget) return;
  if (mobTarget.dead || ['dead', 'ferry', 'retreat', 'battle'].includes(player.state)) { mobTarget = null; return; }
  const mob = mobTarget;
  if (!playerCanAttackMob(mob, true)) { mobTarget = null; return; }
  const d = haversine(player.pos, mob.pos);
  const leash = typeof playerTargetLeash === 'function' ? playerTargetLeash() : 300;
  if (d > leash) {
    if (player.state === 'moving' && player.path) player.stop();
    if (destMarker) { destMarker.remove(); destMarker = null; }
    setFrontBadge(false);
    mobTarget = null;
    log(`🎯 ${mob.name}${josa(mob.name, '과', '와')} ${leash}m 이상 멀어져 타겟을 해제했습니다`, 't-info');
    return;
  }
  if (d > mobEngageRange()) {
    if (typeof wasdMode === 'function' && wasdMode()) return;
    // 아직 접근 중. 몹이 어슬렁대며 옮겨갔고 내가 멈춰 있으면 경로를 다시 잡는다.
    // 추격 목적지 갱신은 실시간 쿨다운으로만 — 게임 배속을 올려도 판단 횟수는 늘리지 않는다
    if (player.state === 'idle' && mobChaseCd <= 0) {
      if (++mobChaseTries > 8) { // 계속 놓치면 포기 — 무한 추격 방지
        log(`${mob.type.icon} ${mob.name}${josa(mob.name, '을', '를')} 놓쳤습니다`, 't-info');
        mobTarget = null; return;
      }
      mobChaseCd = 2.5;
      commandMove(mob.pos.slice(), null, 'attack');
      mobTarget = mob;
    }
    return;
  }
  if (player.state === 'moving') { // 사거리 진입 → 행군 중단하고 붙는다
    player.stop();
    if (destMarker) { destMarker.remove(); destMarker = null; }
  }
  // 링1 비선공 몹은 클릭·접근만으로 선공하지 않고, 실제 첫 피해를 받은 뒤에만 반격한다.
  const waitsForHit = !!(mob.type && mob.type.passive && !mob.aggro);
  if (!waitsForHit) mob.aggro = true;
  /* 내 공격과 몹의 반격은 각자 타이머 — 이래야 '공격속도'(육포)가 내 쪽만 빨라지는
   * 진짜 버프가 된다. 한 타이머로 주고받으면 간격을 줄여도 몹도 같이 빨라져 의미가 없다.
   * (몹의 반격은 mobBite — 타겟 여부와 무관하게 aggro면 문다) */
  mob.myTimer += gdt * player.atkSpeedMul;
  if (mob.myTimer >= TUNE.MOB_DUEL_INTERVAL) {
    if (player.strike(mob.pos, mob) === false) return;
    mob.myTimer = 0;
    const c = player.critRoll(Math.max(1, Math.round(TUNE.MOB_PLAYER_DMG * player.atkMul)));
    if (c.crit) log(`💥 치명타! [${mob.name}] 에게 피해 ${c.dmg}`, 't-battle');
    const killed = damageMob(mob, c.dmg, c.crit);
    if (waitsForHit && !killed) mob.aggro = true;
  }
}
/* 2026-08-21 — 일반 몹들이 플레이어 좌표 한 점에 겹치지 않도록 처음 접근 방향을 유지한다.
 * 새 튜닝 키가 없는 부모판에서는 반경 0으로 옛 추격을 그대로 쓴다. */
function mobChaseSpot(mob) {
  const want = mobTune('MOB_CHASE_SPREAD_M', 0);
  const cap = Math.max(0, (TUNE.MOB_HUNT_RADIUS || 60) * 0.5);
  const gap = Math.min(want, cap);
  if (!(gap > 0)) return player.pos.slice();
  if (mob.chaseSlot == null) {
    mob.chaseSlot = bearingBetween(player.pos, mob.pos) + (Math.random() * 40 - 20);
  }
  return offsetPoint(player.pos, gap, mob.chaseSlot);
}

/* 몹의 물기 — 화난(aggro) 몹은 내가 딴 데를 보고 있어도 사거리 안이면 문다.
 * (예전엔 mobTarget일 때만 반격 → 얻어맞고 쫓아온 늑대가 붙어서 구경만 하던 논리 공백)
 * 좀도둑처럼 피해 0인 종류는 아예 안 때린다 (관리자 패널 '0=반격 없음') */
function mobBite(mob, gdt) {
  const raw = mobDmg(mob.type, mob.kind) * (mob.dungeonPowerMul || 1);
  if (raw <= 0 || ['dead', 'ferry', 'retreat', 'battle'].includes(player.state)) return;
  if (haversine(player.pos, mob.pos) > TUNE.MOB_HUNT_RADIUS) return;
  mob.hisTimer += gdt;
  if (mob.hisTimer >= TUNE.MOB_DUEL_INTERVAL) {
    mob.hisTimer = 0;
    mobStrikeFx(mob);
    player.loseTroop(Math.max(1, Math.round(raw / player.defMul)), false, mob);
  }
}

function tickMobs(gdt, dt) {
  if (!player || player.state === 'dead') return;
  // 재등장 대기 처리
  for (const r of mobRespawn.slice()) {
    if (gameTime >= r.at) {
      if (r.kind === 'bandit' && banditFightActive()) continue;
      if (r.key && !fixedMobSpawnReady(r.key)) continue;
      const spawned = spawnMob(r.kind, r.key || null);
      if (r.key) noteFixedMobSpawnResult(r.key, spawned);
      if (spawned || !r.key) mobRespawn = mobRespawn.filter(x => x !== r);
    }
  }
  // 신규 사냥 링 종은 기존 야수 정원과 섞지 않고 표의 종별 TUNE 정원을 유지한다.
  for (const [key, t] of Object.entries(MOB_TYPES)) {
    if (!mobHasOwnCount(t)) continue;
    const target = Math.max(0, Math.floor(mobStat(t, t.kind, 'count', 0)));
    const alive = mobs.filter(m => m.key === key).length;
    const pending = mobRespawn.filter(r => r.key === key).length;
    if (alive + pending < target && fixedMobSpawnReady(key)) {
      noteFixedMobSpawnResult(key, spawnMob(t.kind, key));
    }
  }
  // 종류별 정원 유지 (멀어져 사라진 만큼 즉시 보충)
  // spawnPct가 있는 종류(좀도둑)는 보충 시도마다 확률 판정 → 아주 드물게만 등장한다
  for (const [kind, K] of Object.entries(MOB_KIND)) {
    if (kind === 'bandit' && banditFightActive()) continue;
    // 돈깨비는 raid.js가 왕 1 + 수행 2의 편대로 유지한다. 여기서 개별 보충하면 6명 밖에 더 생긴다.
    if (kind === 'monster' && typeof tickDokkaebiRaidPatrol === 'function') continue;
    const alive = mobs.filter(m => m.kind === kind && !mobHasOwnCount(m.type)).length;
    const pending = mobRespawn.filter(r => r.kind === kind && !r.key).length;
    if (alive + pending >= TUNE[K.count]) continue;
    if (K.spawnPct && Math.random() >= TUNE[K.spawnPct]) continue;
    spawnMob(kind);
  }
  // 이동: 평소엔 home 주변 배회, 얻어맞으면(aggro) 플레이어를 쫓는다.
  // 단 좀도둑(flee)은 반대로 플레이어에게서 달아난다.
  // 전부 짧은 직선 이동 — 일반 부대의 장거리 목적지와 분리한다
  /* 2026-08-22 — 지상용 몹 속도는 337m짜리 던전에서 주인공보다 너무 느려 정지한 듯 보였다.
   * 부모판에 키가 없으면 폴백 1로 옛 동작을 그대로 유지한다. */
  const arenaMul = typeof dungeonActive === 'function' && dungeonActive()
    ? mobTune('DUNGEON_MOB_SPEED_MUL', 1) : 1;
  const wanderStep = BASE_SPEED * TUNE.MOB_SPEED_MUL * arenaMul * gdt;
  const chaseStep = BASE_SPEED * TUNE.MOB_CHASE_SPEED_MUL * arenaMul * gdt;
  const fleeStep = BASE_SPEED * TUNE.MOB_THIEF_SPEED_MUL * arenaMul * gdt;
  for (const mob of mobs.slice()) {
    const flees = !!MOB_KIND[mob.kind].flee;
    const toPlayer = haversine(player.pos, mob.pos);
    if (!mobHasOwnCount(mob.type) && !mob.dokkaebiRaidTeamId && toPlayer > TUNE.MOB_DESPAWN
        && !(mob.kind === 'bandit' && mobInFight(mob))) {
      removeMob(mob); continue;
    } // 전투 중인 도적·탈주병은 거리 정리로 사라지지 않는다
    // 도주 성공 판정 — 정해진 시간을 버티면 보따리째 사라진다 (놓친 것)
    if (flees && mob.aggro) {
      mob.fleeTimer += gdt;
      if (mob.fleeTimer >= TUNE.MOB_THIEF_ESCAPE) {
        floatText(mob.pos, '💨 도주!');
        log(`💨 ${mob.name}${josa(mob.name, '이', '가')} 달아났습니다 — 다음 기회에`, 't-info');
        removeMob(mob);
        mobRespawn.push({ kind: mob.kind, at: gameTime + TUNE.MOB_THIEF_RESPAWN });
        continue;
      }
    }
    // 추격 이탈: 제자리에서 너무 멀어졌거나 상대가 사라지면 포기하고 귀환 (도망꾼은 해당 없음)
    if (mob.aggro && !mob.continuousRaidId && !flees
        && (haversine(mob.home, mob.pos) > TUNE.MOB_LEASH || toPlayer > TUNE.MOB_LEASH)) {
      mob.aggro = false; mob.chaseSlot = null; mob.target = mob.home.slice();
      if (mobTarget === mob) mobTarget = null;
    }
    const typeSpeed = Math.max(0, mobStat(mob.type, mob.kind, 'speedMul', 1));
    let step = wanderStep * typeSpeed;
    if (mob.aggro && flees) {
      step = fleeStep;
      // 플레이어 반대 방향으로 계속 달아난다 (강물로는 들어가지 않게 각도를 틀어본다)
      const away = bearingBetween(player.pos, mob.pos);
      let t = offsetPoint(mob.pos, 60, away);
      for (let i = 0; nearHanRiver(t) && i < 8; i++) t = offsetPoint(mob.pos, 60, away + (i + 1) * 40);
      mob.target = t;
    } else if (mob.aggro) {
      step = chaseStep * typeSpeed;
      mob.target = mob.dokkaebiRaidTeamId && typeof dokkaebiRaidCombatTarget === 'function'
        ? (dokkaebiRaidCombatTarget(mob) || player.pos.slice())
        : mobChaseSpot(mob);  // 편대 몹은 대형을 지키고 일반 몹은 플레이어 둘레로 산개한다
    } else if (mob.dokkaebiRaidTeamId && typeof dokkaebiRaidMemberTarget === 'function') {
      mob.target = dokkaebiRaidMemberTarget(mob) || mob.home.slice();
      step = BASE_SPEED * mobTune('DOKKAEBI_RAID_PATROL_SPEED_MUL', 0.35) * gdt;
      mob.restWait = null;
    } else if (!mob.target || haversine(mob.pos, mob.target) < 6) {
      /* 도착 → 잠시 쉬었다 다음 목표. 예전엔 쉬는 자리가 없어 몹이 쉼 없이 걸었고,
       * 수십 마리가 동시에 움직여 지도가 부산스러웠다(2026-08-08 사용자 지시 · 수비대와 같은 처방).
       * ⚠ `TUNE.MOB_PAUSE || 0` — 이 키가 없는 판(부모)에서는 0 이라 옛 동작 그대로다.
       *   0-diff 공유 파일이 새 TUNE 키를 **직접** 읽을 때의 NaN 사고를 이 한 글자가 막는다. */
      /* ⚠ 쉬는 시간은 **도착한 뒤에** 채운다(`null` = 걷는 중). 출발할 때 채우면 걷는 내내
       *   restWait > 0 이라 '쉬는 중' 표시가 켜진 채로 이동한다 — 2026-08-08 사용자 신고
       *   "몹이 대기 상태에서도 움직인다"의 정체가 이 한 줄의 순서였다. */
      if (mob.restWait == null) mob.restWait = (TUNE.MOB_PAUSE || 0) * (0.5 + Math.random());
      if (mob.restWait > 0) {
        mob.restWait -= gdt;
        mob.target = mob.pos.slice();   // 제자리 — 아래 이동 계산은 목표가 null 이면 터진다
      } else {
        const wander = Math.max(0, mobStat(mob.type, mob.kind, 'wander', TUNE.MOB_WANDER));
        mob.target = offsetPoint(mob.home, Math.random() * wander, Math.random() * 360);
        if (nearHanRiver(mob.target)) mob.target = mob.home.slice(); // 강물로 걸어들어가지 않게
        mob.restWait = null;            // 걷는 동안은 null — 다음 도착 때 다시 채운다
      }
    }
    const d = haversine(mob.pos, mob.target);
    const brg = bearingBetween(mob.pos, mob.target);
    // 추격 중엔 공격 반경의 75% 앞에서 멈춘다. 12m까지 파고들면 대형 몹과 사람이 겹쳐 보인다.
    const bodyGap = TUNE.MOB_HUNT_RADIUS * 0.75;
    const stopGap = mob.aggro && !flees ? bodyGap : 0;
    const travel = Math.min(step, Math.max(0, d - stopGap));
    if (travel > 0) mob.pos = offsetPoint(mob.pos, travel, brg);
    mob.marker.setLngLat(mob.pos);
    // 2026-08-20: 이동 중에는 진행 방향을 봐 편대 수행원이 플레이어 옆 대형으로 갈 때 뒷걸음질하지 않는다.
    const look = travel > 0.05
      ? offsetPoint(mob.pos, 10, brg)
      : ((mob.aggro && !flees) ? player.pos : mob.target);
    if (mob.aggro || d > 1) mob.el.classList.toggle('face-left', facesLeft(mob.pos, look));
    mob.el.classList.toggle('aggro', mob.aggro);
    // 쉬는 중엔 걷기 시트를 멈춘다 — 안 멈추면 제자리에서 다리만 젓는다(옛 코드엔 '멈춤'이 없어 필요 없던 상태)
    // 표시는 타이머가 아니라 **실제로 안 움직이는가**(d)로 판정한다 — 타이머로 판정하면
    // 추격에서 돌아오는 길처럼 타이머가 남아 있는 이동 중에도 '쉬는 중'이 켜져 거짓말을 한다.
    mob.el.classList.toggle('resting', !mob.aggro && d < 1);
    if (mob.aggro && !flees) mobBite(mob, gdt); // 화난 몹은 타겟 여부와 무관하게 사거리 안이면 문다
  }
  tickMobFight(gdt, dt);
}
