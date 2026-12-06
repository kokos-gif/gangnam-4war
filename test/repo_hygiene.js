/* ===================================================================
 * repo_hygiene.js — "조용히 쌓이는 것"을 기계가 잡는 자리
 *
 * 왜 있나
 *   2026-08-08 감사에서 나온 결함은 전부 **코드가 아니라 코드와 다른 무언가**였다:
 *   문서는 몹이 8종이라 적었는데 표에는 6종이었고, 핸드오프는 이미 끝낸 일을
 *   "사용자 지시 대기"로 적어 두고 있었다. 사람이 훑어서 잡으면 매번 새로 훑어야 하고
 *   (그 감사 한 번이 주간 토큰 한도의 10%를 먹었다), 기계가 잡으면 한 번만 만들면 된다.
 *   여기 있는 검사는 전부 **공짜로 반복**된다 — `npm test` 와 pre-push 훅이 부른다.
 *
 * 새 검사를 넣는 기준
 *   ① 사람이 두 번 이상 발견한 종류의 어긋남일 것 ② 근거가 파일 안에 다 있을 것
 *   ③ 실패 메시지가 **고치는 법**까지 말할 것. 셋을 못 지키면 검사보다 주석이 낫다.
 * =================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const { loadGameJoined, TERRITORY_FILES, ITEM_FILES, ROOT } = require('./_load.js');

const read = f => readSrc(path.join(ROOT, f));
const fails = [];
const fail = (what, detail, howto) => fails.push({ what, detail, howto });
let checks = 0;

const G = loadGameJoined(TERRITORY_FILES, '({ MOB_TYPES, KINGDOMS, GU_POINTS, isAlly, dongPoints })');
// 공개 저장소에는 세션 문서(STARTSESSION.md)가 없다. 없으면 문서 대조 검사(1·3)만 건너뛴다.
const hasDoc = fs.existsSync(path.join(ROOT, 'STARTSESSION.md'));
const doc = hasDoc ? read('STARTSESSION.md') : '';

/* ---------- 1. 문서가 말하는 몹 종 수 = 표의 실제 종 수 ---------- */
if (hasDoc) {
checks++;
{
  const real = Object.keys(G.MOB_TYPES).length;
  const m = doc.match(/\*\*몹\s*(\d+)\s*종\*\*/);
  if (!m) {
    fail('핸드오프에 몹 종 수가 없다', "'**몹 N종**' 형식의 줄을 못 찾았다",
      'STARTSESSION.md 의 몹 항목을 **몹 N종** 형태로 적을 것(이 검사가 그 숫자를 지킨다)');
  } else if (+m[1] !== real) {
    fail('문서와 몹 표의 종 수가 다르다', `문서 ${m[1]}종 · js/data.js MOB_TYPES ${real}종`,
      `둘 중 맞는 쪽으로 통일할 것. 실제 종: ${Object.keys(G.MOB_TYPES).join(' ')}`);
  }
}
}

/* ---------- 2. 삭제한 몹이 표에 되살아나 있지 않은가 ----------
 * (엔진·TUNE 노브는 일부러 남겨 뒀다 — 표에만 없으면 된다) */
checks++;
{
  const gone = ['dog', 'thief'].filter(k => G.MOB_TYPES[k]);
  if (gone.length) {
    fail('삭제한 몹이 표에 다시 있다', gone.join(' '),
      '2026-08-08 사용자 지시로 들개·좀도둑은 MOB_TYPES 에서 뺐다. 되살리려면 이 검사부터 고칠 것');
  }
}

/* ---------- 3. 문서의 세력균형 숫자 = 실제 실효 승점 ----------
 * data.js 주석이 옛 값을 달고 있다가 "같은 파일 두 주석이 서로 다른 판을 설명"한 전례가 있다. */
checks++;
{
  const eff = {};
  for (const [k, K] of Object.entries(G.KINGDOMS)) {
    if (!K.gus.length) continue;
    eff[K.label.replace(/\s*\(.*/, '')] = K.gus.reduce((s, d) => s + G.dongPoints(d), 0);
  }
  for (const [name, v] of Object.entries(eff)) {
    const re = new RegExp(name + '\\s*(\\d+(?:\\.\\d+)?)');
    for (const [file, txt] of [['STARTSESSION.md', doc], ['js/data.js', read('js/data.js')]]) {
      // '반포 17' 처럼 진영명 뒤에 숫자가 붙은 자리만 본다(설명문 안의 다른 숫자는 안 건드린다)
      const seg = txt.match(/세력균형[^\n]*\n?[^\n]*/g) || [];
      for (const s of seg) {
        const m = s.match(re);
        if (m && Math.abs(+m[1] - v) > 0.01) {
          fail('세력균형 표기가 실제와 다르다', `${file}: "${name} ${m[1]}" · 실제 ${v}`,
            'GU_POINTS 를 고쳤으면 이 줄들도 같이 고칠 것 (data.js 총평 주석 + STARTSESSION)');
        }
      }
    }
  }
}

/* ---------- 4. 상표·상호가 배포 파일에 섞이지 않았는가 ----------
 * 헌법: 지역명·공공지명은 허용, **회사가 소유한 이름은 주석에도 금지**(js/ 는 그대로 서빙된다).
 * 일반명사(종합병원·백화점)는 허용이므로 실제 상호만 나열한다. */
checks++;
{
  /* ⚠ 두 글자 상호(자이·차병원…)는 넣지 않는다 — '숫자이거나' 가 '자이'에 걸려 오탐이 났다.
   *   오탐이 한 번이라도 나면 사람이 검사를 무시하기 시작하므로, **확실한 것만** 넣는 편이 낫다.
   *   짧은 상호는 실제로 쓰일 때 '○○자이' 처럼 단지명과 붙어 나오니 그 형태로 추가할 것. */
  const BRANDS = ['신세계', '롯데', '현대백화점', '갤러리아', '한양아파트', '미성아파트',
    '래미안', '힐스테이트', '푸르지오', '타워팰리스', '아이파크',
    '삼성서울병원', '아산병원', '세브란스'];
  const files = ['index.html', 'style.css', 'item_defs.js', 'tune_defaults.js']
    .concat(fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f))
    .concat(fs.readdirSync(path.join(ROOT, 'tools')).filter(f => f.endsWith('.js')).map(f => 'tools/' + f));
  for (const f of files) {
    const txt = read(f);
    for (const b of BRANDS) {
      if (!txt.includes(b)) continue;
      const line = txt.split('\n').findIndex(l => l.includes(b)) + 1;
      fail('상호(상표)가 배포 파일에 있다', `${f}:${line} "${b}"`,
        '업종 일반명사로 바꿀 것(백화점·종합병원·체육공원). 주석도 소스 보기로 읽히므로 예외 없다');
    }
  }
}

/* ---------- 5. 승점 1★ 성이 사실상 무방비가 아닌가 ----------
 * 2026-08-08: MINOR 가 3명이라 ★1 이 많은 진영(잠실)만 수비 병력이 절반 이하였다.
 * 진영 간 수비 병력 격차가 2배를 넘으면 실효 승점이 같아도 밸런스가 아니다. */
checks++;
{
  const T = loadGameJoined(TERRITORY_FILES, 'TUNE');
  const men = {};
  for (const [k, K] of Object.entries(G.KINGDOMS)) {
    if (!K.gus.length) continue;
    men[K.label] = K.gus.reduce((s, d) => {
      const p = G.GU_POINTS[d] || 0; if (!p) return s;
      const ally = G.isAlly(d);
      const n = ally ? T.GARRISON_SQ_ALLY : p >= 3 ? T.GARRISON_SQ_S3 : p === 2 ? T.GARRISON_SQ_S2 : T.GARRISON_SQ_S1;
      return s + n * ((ally || p < 2) ? T.GARRISON_TROOPS_MINOR : T.GARRISON_TROOPS);
    }, 0);
  }
  const vals = Object.values(men), ratio = Math.max(...vals) / Math.min(...vals);
  if (ratio > 2) {
    fail('진영 수비 병력 격차가 2배를 넘는다', Object.entries(men).map(([k, v]) => `${k} ${v}`).join(' · ') + ` (${ratio.toFixed(2)}배)`,
      'GU_POINTS 로 성급을 고르게 하거나 GARRISON_TROOPS_MINOR 를 올릴 것 (승점 합은 건드리지 말 것)');
  }
  console.log('  수비 병력:', Object.entries(men).map(([k, v]) => `${k.replace(/\s*\(.*/, '')} ${v}`).join(' · '),
    `(최대/최소 ${ratio.toFixed(2)}배)`);
}

/* ---------- 6. 아이템 배선 — **조용한 실패**를 잡는다 (2026-08-08) ----------
 * 드롭·상점 코드는 "그 티어에 도는 물건이 없으면 조용히 넘어간다"로 짜여 있다(그게 옳다 —
 * 없는 물건을 억지로 주면 더 이상하다). 대신 **비어 있다는 사실 자체**를 여기서 잡는다.
 * 이 검사가 없으면 툴에서 [게임에 넣기]를 잊었을 때 "몹이 아이템을 안 준다"만 남는다. */
checks++;
{
  const { ITEM_FILES } = require('./_load.js');
  const I = loadGameJoined(ITEM_FILES, `({ UNIQUE_ITEMS, POTION_DEFS, ITEM_POOL, ITEM_TIERS_ON, itemsOfTier, itemUsable,
    itemBuyPrice, itemSellPrice, itemTierLabel, snapItemTier,
    ITEM_CAT_TYPE, ITEM_CAT_SLOT, ITEM_CAT_OFF, itemTier, itemCat, itemEquipSlot, TYPES, TUNE })`);
  if (!I.UNIQUE_ITEMS.length) {
    fail('아이템 표가 비었다', 'item_defs.js 에 ITEM_DEFS 가 없다',
      '에셋 툴에서 [게임에 넣기]를 누르면 표가 다시 적힌다');
  } else {
    const noTier = I.UNIQUE_ITEMS.filter(d => !I.itemTier(d));
    if (noTier.length) {
      fail('아이템에 티어가 없다', `${noTier.length}종 (예: ${noTier.slice(0, 3).map(d => d.id).join(' ')})`,
        '옛 내보내기로 적힌 표다 — 툴에서 [게임에 넣기]를 다시 누르면 tier·cat 이 실린다');
    }
    const noCat = I.UNIQUE_ITEMS.filter(d => I.itemCat(d) === 'etc');
    if (noCat.length) {
      fail('아이템에 종류가 없다', `${noCat.length}종 (예: ${noCat.slice(0, 3).map(d => d.id).join(' ')})`,
        '툴의 CATS 에 그 이름을 받는 낱말이 없다 — 낱말을 추가하고 다시 내보낼 것');
    }
    const missingPotionPng = I.POTION_DEFS.filter(d => !d.png || !fs.existsSync(path.join(ROOT, d.png)));
    if (missingPotionPng.length) {
      fail('소모품 그림 파일이 없다', missingPotionPng.map(d => `${d.id}: ${d.png || 'png 없음'}`).join(' · '),
        'item_defs.js POTION_DEFS의 png를 실제 img/item/buff 파일 경로와 맞출 것');
    }
    /* 2026-08-23 — 확정 보상이 처음 뽑은 가득 찬 종류 하나 때문에 사라지지 않아야 한다. */
    const buffRetry = loadGameJoined(ITEM_FILES.concat(['js/hud.js']), `(() => {
      player = { ginseng: 0, jerky: 0, state: 'idle' };
      potionBag = {};
      registerPotions();
      const pool = POTION_DEFS.filter(d => d.cat === 'buff' && itemTier(d) === 6
        && !d.recruitPct && !d.mp && !d.permaAll && POTION_BY_ID[d.id]);
      if (pool.length < 2) return { granted: false, reason: '6티어 버프 후보 부족' };
      for (const d of pool) potionBag[d.id] = 0;
      const first = pool[0];
      potionBag[first.id] = first.hold;
      const oldRandom = Math.random, oldLog = log, oldRender = renderInventory;
      Math.random = () => 0;
      log = () => {};
      renderInventory = () => {};
      try {
        return {
          granted: grantBuffItem(null, 6, '검사', 1, 0),
          full: potionBag[first.id], hold: first.hold,
          other: pool.slice(1).reduce((n, d) => n + (potionBag[d.id] || 0), 0),
        };
      } finally {
        Math.random = oldRandom;
        log = oldLog;
        renderInventory = oldRender;
      }
    })()`);
    if (!buffRetry.granted || buffRetry.full !== buffRetry.hold || buffRetry.other !== 1) {
      fail('확정 버프 보상이 가득 찬 종류에서 사라진다', JSON.stringify(buffRetry),
        'grantBuffItem은 실패한 종류를 후보에서 빼고 다른 종류를 다시 뽑아야 한다');
    }
    const shield = I.UNIQUE_ITEMS.find(d => I.itemCat(d) === 'shield');
    if (!shield || I.itemEquipSlot(shield) !== 'shield') {
      fail('방패가 독립 장착 칸으로 분류되지 않는다', shield ? `실제 ${I.itemEquipSlot(shield)}` : '방패 표본 없음',
        'ITEM_CAT_SLOT에서 shield를 shield 칸으로 연결할 것');
    }
    for (const [cat, slot, label] of [['helm', 'helm', '투구'], ['armor', 'armor', '갑옷']]) {
      const sample = I.UNIQUE_ITEMS.find(d => I.itemCat(d) === cat);
      if (!sample || I.itemEquipSlot(sample) !== slot) {
        fail(`${label}가 독립 장착 칸으로 분류되지 않는다`, sample ? `실제 ${I.itemEquipSlot(sample)}` : `${label} 표본 없음`,
          `ITEM_CAT_SLOT에서 ${cat}을 ${slot} 칸으로 연결할 것`);
      }
    }
    const dollSlots = loadGameJoined(ITEM_FILES.concat(['js/doll.js']), 'DOLL_SLOTS');
    const liveDollSlots = dollSlots.filter(s => s.live).map(s => s.key);
    if (JSON.stringify(liveDollSlots) !== JSON.stringify(['weapon', 'helm', 'armor', 'shield', 'trinket1', 'trinket2'])) {
      fail('장착창의 실사용 칸이 무기·투구·갑옷·방패·장신구 둘이 아니다', liveDollSlots.join(' · '),
        'js/doll.js DOLL_SLOTS에서 weapon·helm·armor·shield·trinket1·trinket2 순서를 유지할 것');
    }
    // 병종마다 낄 수 있는 물건이 있어야 한다 — 병종은 랜덤 배정이라 '못 쓰는 병종'이 생기면 안 된다
    for (const t of Object.keys(I.TYPES).filter(k => !I.TYPES[k].npc)) {
      const n = I.ITEM_POOL.filter(d => I.itemUsable(d, t)).length;
      if (!n) {
        fail('낄 수 있는 아이템이 없는 병종', `${I.TYPES[t].name}`,
          'ITEM_CAT_TYPE 배정을 보거나 ITEM_CAT_OFF 에서 그 병종 계열을 뺄 것');
      }
    }
    const liveTiers = [...new Set(I.ITEM_POOL.map(I.itemTier))].sort((a, b) => a - b);
    if (JSON.stringify(liveTiers) !== JSON.stringify([1, 3, 6])) {
      fail('이번 시즌 유통 티어가 3단이 아니다', `실제 ${liveTiers.join('·') || '없음'}`,
        'ITEM_TIERS_ON은 1·3·6만 유지할 것');
    }
    if (I.snapItemTier(2) !== 3 || I.snapItemTier(4) !== 6 || I.snapItemTier(5) !== 6) {
      fail('미유통 티어 스냅이 위쪽 등급을 향하지 않는다', '2→3, 4·5→6 계약 위반',
        'snapItemTier의 ITEM_TIERS_ON 순회를 확인할 것');
    }
    const labels = I.ITEM_POOL.map(I.itemTierLabel);
    if (labels.some(x => !['하급', '중급', '상급'].includes(x))) {
      fail('유통 아이템 등급명이 3단 표기와 다르다', [...new Set(labels)].join(' · '),
        'ITEM_TIER_LABEL을 확인할 것');
    }
    // 드롭·상점이 실제로 뽑을 수 있는가 (비면 조용히 아무 일도 안 일어난다)
    for (const t of [1, 3, 6, I.TUNE.CARAVAN_ITEM_TIER]) {
      if (!I.itemsOfTier(t).length) {
        fail('그 티어에 도는 아이템이 없다', `${t}티어 — 드롭·상점이 조용히 아무것도 안 준다`,
          `ITEM_CAT_OFF 에서 계열을 되살리거나, 해당 TUNE 티어 값을 실재하는 티어로 바꿀 것`);
      }
    }
    // 떠돌이 재고(무기 계열만) — 비면 상점이 텅 빈다
    const stock = I.ITEM_POOL.filter(d => I.itemTier(d) === I.TUNE.CARAVAN_ITEM_TIER && I.ITEM_CAT_TYPE[I.itemCat(d)]);
    if (!stock.length) {
      fail('국제상인 재고가 비었다', `${I.TUNE.CARAVAN_ITEM_TIER}티어 무기 계열 0종`,
        'CARAVAN_ITEM_TIER 를 실재하는 티어로 바꾸거나 무기 계열을 되살릴 것');
    }
    // 매입가가 붙은 티어는 실제로 팔 수 있어야 한다(값만 있고 물건이 없으면 죽은 규칙이다)
    for (const t of [1, 3, 6]) {
      if (I.TUNE['ITEM_SELL_T' + t] > 0 && !I.itemsOfTier(t).length) {
        fail('매입가만 있고 물건이 없다', `${t}티어 매입가 ${I.TUNE['ITEM_SELL_T' + t]}냥`,
          '그 티어가 이번 시즌에 도는지 확인할 것 (ITEM_CAT_OFF)');
      }
    }
    for (const [tier, expected] of [[1, 5], [3, 30], [6, 300]]) {
      const sample = I.itemsOfTier(tier).find(d => !Object.prototype.hasOwnProperty.call(d, 'sell'));
      if (!sample || I.itemSellPrice(sample) !== expected) {
        fail('3단 유통 매입가가 다르다', `${tier}티어 기대 ${expected}냥 · 실제 ${sample ? I.itemSellPrice(sample) : '표본 없음'}`,
          'ITEM_SELL_T1/T3/T6 기본값을 확인할 것');
      }
    }
    const priced = I.ITEM_POOL[0];
    if (priced && (I.itemBuyPrice({ ...priced, buy: 777 }) !== 777
        || I.itemSellPrice({ ...priced, sell: 333 }) !== 333
        || I.itemBuyPrice({ ...priced, buy: 0 }) !== 0
        || I.itemSellPrice({ ...priced, sell: 0 }) !== 0)) {
      fail('아이템 개별 가격을 무시한다', '툴에서 보낸 buy·sell 값이 상점 가격에 반영되지 않음',
        'itemBuyPrice·itemSellPrice가 명시된 0 포함 개별가를 티어 기본가보다 먼저 읽어야 함');
    }
    /* 2026-08-22 — 같은 상점에서 사고팔아 돈이 늘어나면 안 된다. */
    const arb = [...(I.POTION_DEFS || []), ...(I.ITEM_POOL || [])]
      .filter(d => Object.prototype.hasOwnProperty.call(d, 'buy') && Number(d.buy) > 0)
      .filter(d => I.itemSellPrice(d) > Number(d.buy));
    if (arb.length) {
      fail('사고팔면 돈이 는다', arb.map(d => `${d.id}: 구매 ${d.buy}냥 → 매입 ${I.itemSellPrice(d)}냥`).join(' · '),
        'itemSellPrice가 구매가와 ITEM_SELL_BUY_RATIO를 매입가 상한으로 쓰는지 확인할 것');
    }
    console.log(`  아이템: 표 ${I.UNIQUE_ITEMS.length}종 · 이번 시즌 ${I.ITEM_POOL.length}종 ·`,
      Object.keys(I.TYPES).filter(k => !I.TYPES[k].npc)
        .map(t => `${I.TYPES[t].name} ${I.ITEM_POOL.filter(d => I.itemUsable(d, t)).length}`).join(' · '),
      `· 제외 계열 ${[...I.ITEM_CAT_OFF].join('·')}`);
  }
}

/* ---------- 7. 저장·주소 변경 배선 — 이관 필드가 빠지면 자산이 조용히 사라진다 ---------- */
checks++;
{
  const loop = read('js/loop.js'), app = read('js/app.js');
  if (!loop.includes('troops: Math.min(player.troops, player.permanentMaxTroops)')
      || !app.includes('player.permanentMaxTroops')) {
    fail('저장 또는 주소 변경이 영구 병력 상한을 쓰지 않는다', 'baseMax로 자르면 창병·고급모병 병력이 사라진다',
      'Squad.permanentMaxTroops를 저장과 주소 변경 양쪽에서 사용할 것');
  }
  const battleEnd = loop.indexOf('endBattlesOf(player)'), replacePlayer = loop.indexOf("player = new Squad('player'");
  if (battleEnd < 0 || replacePlayer < 0 || battleEnd > replacePlayer) {
    fail('주소 변경 전에 기존 플레이어 전투를 끝내지 않는다', '옛 Squad가 battles에 남아 새 판에 gameOver를 띄울 수 있다',
      '새 Squad를 만들기 전에 endBattlesOf(player)를 호출할 것');
  }
  if (!loop.includes('weaponItem: player.weaponItem, shieldItem: player.shieldItem,')
      || !loop.includes('helmItem: player.helmItem, armorItem: player.armorItem,')
      || !loop.includes('trinketItem1: player.trinketItem1, trinketItem2: player.trinketItem2')
      || !loop.includes("if (keep && keep.weaponItem) player.equipItem(keep.weaponItem, 'weapon')")
      || !loop.includes("if (keep && keep.shieldItem) player.equipItem(keep.shieldItem, 'shield')")
      || !loop.includes("if (keep && keep.helmItem) player.equipItem(keep.helmItem, 'helm')")
      || !loop.includes("if (keep && keep.armorItem) player.equipItem(keep.armorItem, 'armor')")
      || !loop.includes("if (keep && keep.trinketItem1) player.equipItem(keep.trinketItem1, 'trinket1')")
      || !loop.includes("if (keep && keep.trinketItem2) player.equipItem(keep.trinketItem2, 'trinket2')")) {
    fail('주소 변경이 장착품을 이관하지 않는다', '무기·투구·갑옷·방패·장신구 둘이 가방에도 돌아가지 않고 사라진다',
      'keep에 장착품 여섯 칸을 담고 새 Squad에 equipItem으로 복원할 것');
  }
  if (!loop.includes("if (!keepStats && typeof quickDefaults === 'function')")) {
    fail('주소 변경이 빠른칸을 초기화한다', '사용자가 배치한 빠른칸이 기본값으로 덮인다',
      'quickDefaults는 새 게임과 불러오기에서만 호출할 것');
  }
}

/* ---------- 8. 공개 서버 경계 — 내부 파일과 제거된 채팅 ---------- */
checks++;
{
  const S = require('../server.js');
  const blocked = ['/package.json', '/package-lock.json', '/test/_load.js', '/tools/sync_to_parent.js', '/SERVER.JS'];
  const leaked = blocked.filter(p => !S.isInternalPath(p));
  if (leaked.length) {
    fail('공개 서버가 내부 파일 경로를 허용한다', leaked.join(' · '),
      'server.js의 INTERNAL_ROOTS/INTERNAL_FILES 허용 경계를 확인할 것');
  }
  if (S.isInternalPath('/index.html') || S.isInternalPath('/js/app.js')) {
    fail('공개 게임 자산이 내부 파일로 오인된다', 'index.html 또는 js/app.js 차단',
      '내부 경로 차단은 최상위 test·tools와 패키지/서버 파일로만 제한할 것');
  }

  /* 2026-08-23 — 채팅을 걷어냈다. 조각이 하나라도 남으면 정적 호스팅에서
   * "오프라인" 죽은 창이 되거나 getElementById(null) 로 게임 시작이 죽는다. */
  for (const rel of ['index.html', 'style.css', 'js/app.js', 'js/loop.js',
    'js/tutorial.js', 'js/uimenu.js', 'js/wide_frame_theme.js', 'server.js',
    /* 2026-08-23 — 에셋 툴이 통째로 다시 쓰는 파일이라 이 목록 밖이었다.
     * 그 틈으로 #chat.game-ui-frame 이 되살아났다 — 채팅을 걷어낸 다음에도
     * 툴의 PANELS 에 채팅 칸이 남아 있어, 다음 [게임에 넣기] 가 그 줄을 다시 적었다.
     * 생산물이라고 검사 밖에 두면 지운 것이 저절로 돌아온다. 이제 여기서 잡힌다. */
    'img/ui/frame-vars.css']) {
    const src = readSrc(path.join(ROOT, rel));
    const hit = /chatWs|chatNick|initChat|getElementById\('chat'\)|id="chat|#chat[-.\s{]|WebSocketServer/.exec(src);
    if (hit) fail('걷어낸 채팅 조각이 남아 있다', `${rel}: ${hit[0]}`, '0822HOME/10 지침을 다시 볼 것');
  }
  {
    const pkg = JSON.parse(readSrc(path.join(ROOT, 'package.json')));
    if (pkg.dependencies && pkg.dependencies.ws) {
      fail('ws 의존성이 남아 있다', 'package.json dependencies.ws',
        '채팅을 지웠으므로 런타임 의존성은 0개여야 한다');
    }
  }
}

/* ---------- 9. 저장본 검증·sites 수명주기 — 손상 저장과 호출 누락을 조용히 통과시키지 않는다 ---------- */
checks++;
{
  const S = loadGameJoined(ITEM_FILES.concat(['js/save.js']), `({ normalizeGameSave })`);
  const valid = {
    v: 1, ts: Date.now(), kingdom: 'wei', homeland: true,
    addr: { name: '시험 주둔지', pos: [127.01, 37.51] },
    char: { type: 'inf', rankIdx: 0, rank: '오십인대', baseMax: 100, troops: 90 },
    gold: 12, wins: 3.25,
  };
  const normalized = S.normalizeGameSave(valid);
  if (!normalized || normalized.wins !== 3.25 || normalized.addr.name !== '시험 주둔지') {
    fail('정상 저장본을 거부하거나 전과를 바꾼다', JSON.stringify(normalized),
      'save.js의 필수 필드·소수 전과 정규화를 확인할 것');
  }
  if (normalized.goldPillMul !== 1
      || S.normalizeGameSave({ ...valid, goldPillMul: 1.21 }).goldPillMul !== 1.21
      || S.normalizeGameSave({ ...valid, goldPillMul: 0 }).goldPillMul !== 1) {
    fail('황금환약 영구 배수 저장 하한이 깨졌다', JSON.stringify(normalized),
      '구 저장본·손상된 0은 1배, 정상 1.21배는 그대로 보존할 것');
  }
  if (normalized.char.baseMax !== 100 || normalized.char.troops !== 90 || normalized.char.troopScaleVersion !== 2) {
    fail('구 저장본 병력을 30%로 한 번만 이관하지 않는다', JSON.stringify(normalized.char),
      'troopScaleVersion이 없는 v1 저장본만 현재·최대 병력을 0.3배하고 표식을 남길 것');
  }
  const scaled = S.normalizeGameSave({
    ...valid, char: { ...valid.char, troopScaleVersion: 1, baseMax: 30, troops: 27, injured: 3, permaLost: 6 },
  });
  if (!scaled || scaled.char.baseMax !== 100 || scaled.char.troops !== 90
      || scaled.char.injured !== 10 || scaled.char.permaLost !== 20 || scaled.char.troopScaleVersion !== 2) {
    fail('30% 적용 저장본 병력이 원래 규모로 복구되지 않는다', JSON.stringify(scaled && scaled.char),
      'troopScaleVersion=1 저장본만 현재·최대·부상·영구손실 병력을 10/3배하고 v2를 남길 것');
  }
  const normalizedAgain = S.normalizeGameSave({ ...valid, char: { ...scaled.char } });
  if (!normalizedAgain || normalizedAgain.char.baseMax !== 100 || normalizedAgain.char.troops !== 90) {
    fail('병력 30% 저장 이관이 반복 적용된다', JSON.stringify(normalizedAgain && normalizedAgain.char),
      'troopScaleVersion=1 저장본은 다시 줄이지 말 것');
  }
  const bad = [null, {}, { ...valid, v: 2 }, { ...valid, addr: { name: '깨짐', pos: ['x', 37] } },
    { ...valid, char: { ...valid.char, type: 'ghost' } }];
  if (bad.some(s => S.normalizeGameSave(s) !== null)) {
    fail('손상되거나 미래 버전인 저장본을 받아들인다', '필수 좌표·병종·버전 검증 실패',
      'normalizeGameSave가 지원하지 않는 형식을 null로 거부해야 함');
  }
  const index = read('index.html'), app = read('js/app.js'), loop = read('js/loop.js'), sites = read('js/sites.js');
  if (!index.includes('js/sites_lairs.js') || !index.includes('js/save.js')
      || !app.includes('initSites()') || !loop.includes('tickSites(gdt, dt)')
      || !sites.includes('function initSites()') || !sites.includes('function tickSites(gdt, dt)')
      || !sites.includes('tickMobLairs()')) {
    fail('분리한 sites/save 파일의 수명주기 배선이 빠졌다', '로드·초기화·틱 중 하나가 연결되지 않음',
      'index → initSites → tickSites 진입점을 함께 유지할 것');
  }
}

/* ---------- 10. 이미지 커밋 상한 — 생성 원본·대량 묶음이 Git 기록에 들어가지 않게 ---------- */
checks++;
{
  const pkg = JSON.parse(read('package.json'));
  const guard = read('tools/check_staged_assets.js');
  const hook = read('.githooks/pre-commit');
  if (pkg.scripts['check:assets'] !== 'node tools/check_staged_assets.js'
      || !hook.includes('tools/check_staged_assets.js')
      || !guard.includes('MAX_FILE_BYTES = 5 * 1024 * 1024')
      || !guard.includes('MAX_BATCH_BYTES = 25 * 1024 * 1024')
      || !guard.includes('MAX_BATCH_FILES = 100')) {
    fail('이미지 대량 커밋 방지선이 빠졌다', 'package 스크립트·pre-commit·용량/개수 상한 불일치',
      'check_staged_assets.js와 .githooks/pre-commit 배선을 함께 유지할 것');
  }
}

/* ---------- 11. audio.js가 부르는 BGM 파일이 실제로 있는가 ---------- */
checks++;
{
  const src = read('js/audio.js');
  const paths = (src.match(/'audio\/bgm\/[^']+\.mp3'/g) || []).map(s => s.slice(1, -1));
  if (!paths.length) {
    fail('BGM 목록을 못 찾음', 'js/audio.js에서 audio/bgm/*.mp3 경로가 하나도 안 잡힌다',
      '목록 상수를 지웠거나 따옴표를 바꿨다면 이 검사의 정규식도 같이 고칠 것');
  }
  // 공개 저장소에서 뺀 음원은 audio/EXCLUDED.txt 에 적혀 있다. 그 목록에 있는 것만 없어도 된다.
  const exFile = path.join(ROOT, 'audio', 'EXCLUDED.txt');
  const excluded = new Set(fs.existsSync(exFile)
    ? readSrc(exFile).split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'))
    : []);
  const missing = paths.filter(p => !fs.existsSync(path.join(ROOT, p)) && !excluded.has(p));
  if (missing.length) {
    fail('BGM 파일 없음', missing.join(', '),
      '던전 곡은 tools/mkbgm_dungeon.py로 만든다. 파일 없이 배선만 있으면 404를 삼키고 무음이 된다');
  }
}

/* ---------- 12. 코드가 참조하는 그림이 git 에 추적되고 있는가 ----------
 * 2026-08-22 — 파일이 작업 트리에만 있으면 새 클론에서 404가 나므로 존재가 아닌 추적 여부를 본다. */
checks++;
{
  const { execFileSync } = require('child_process');
  let tracked = null;
  try {
    tracked = new Set(execFileSync('git', ['ls-files', '--', 'img'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n').map(s => s.trim()).filter(Boolean));
  } catch { tracked = null; }
  if (tracked) {
    const want = new Map();
    const addWanted = (assetPath, optional = false) => {
      const before = want.get(assetPath);
      want.set(assetPath, before === undefined ? optional : (before && optional));
    };
    for (const t of Object.values(G.MOB_TYPES)) {
      const s = t && t.sheet;
      if (!s || !s.fam) continue;
      const push = (v, kind, boss = false) => addWanted(
        `img/sheet/mob/${s.fam}/${[boss ? 'boss' : '', v, s.fam].filter(Boolean).join('_')}_${kind}_sheet_A.png`,
        s.optional === true);
      for (const v of s.vars || []) push(v, 'walking');
      for (const v of s.atk || []) push(v, 'atk');
      for (const v of s.boss || []) push(v, 'walking', true);
      for (const v of s.bossAtk || []) push(v, 'atk', true);
    }
    for (const m of read('js/squad.js').match(/img\/ui\/[\w./-]+\.png/g) || []) addWanted(m);
    const untracked = [...want].filter(([p, optional]) => !optional && !tracked.has(p)).map(([p]) => p);
    if (untracked.length) {
      fail('코드가 참조하는 그림이 git 에 없다', untracked.join(' · '),
        '작업 트리에 있어도 커밋하지 않으면 새 클론에서 404가 난다 — 해당 파일을 명시적으로 git add 할 것');
    }
    const optionalUntracked = [...want].filter(([p, optional]) => optional && !tracked.has(p)).map(([p]) => p);
    if (optionalUntracked.length && !read('js/mob.js').includes('function wireMobSheetFallback(')) {
      fail('선택 몹 시트의 이모지 폴백이 없다', optionalUntracked.join(' · '),
        '커밋하지 않는 선택 시트는 걷기·공격 404에서 이모지로 돌아가야 한다');
    }
  }
}

/* ---------- 진영 건물 그림 36장이 제자리에 있는가 (2026-08-25 WebP 개정) ----------
 * 깃발 글자(반·압·잠·대)는 그림 안에 그려져 있어 기계가 못 읽는다.
 * 읽을 수 있는 것만 지킨다 — 36장 존재 · 옛 PNG 잔재 없음 · 크기
 * (반포·잠실·압구정 = 새 그림 600×600 · 대치 = 옛 그림 300×300 그대로) ·
 * 학당 3장 = 그 진영 훈련장과 같은 파일.
 * 2026-08-25 — 변환 산출물은 VP8X 컨테이너라 폭·높이는 24·27바이트째에서 읽는다. */
checks++;
{
  const KINDS = ['academy', 'armory', 'castle', 'clinic', 'depot',
                 'stable', 'station', 'trade', 'training'];
  const DIRS = ['ban', 'ap', 'jam', 'dae'];
  const webpDim = buf => {
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 16) !== 'WEBPVP8X') return null;
    return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  };
  const bad = [];
  for (const d of DIRS) for (const k of KINDS) {
    const rel = `img/bld/${d}/${k}.webp`;
    const abs = path.join(ROOT, rel);
    if (fs.existsSync(path.join(ROOT, `img/bld/${d}/${k}.png`))) bad.push(`img/bld/${d}/${k}.png — 옛 PNG 잔재`);
    if (!fs.existsSync(abs)) { bad.push(`${rel} — 없다`); continue; }
    const dim = webpDim(fs.readFileSync(abs).subarray(0, 30));
    const want = d === 'dae' ? 300 : 600;
    if (!dim) bad.push(`${rel} — VP8X WebP가 아니다`);
    else if (dim.w !== want || dim.h !== want) bad.push(`${rel} — ${dim.w}×${dim.h} (계약 ${want}×${want})`);
  }
  for (const d of ['ban', 'jam', 'ap']) {
    const dir = path.join(ROOT, 'img', 'bld', d);
    if (fs.existsSync(path.join(dir, 'academy.webp')) && fs.existsSync(path.join(dir, 'training.webp'))
        && !fs.readFileSync(path.join(dir, 'academy.webp')).equals(fs.readFileSync(path.join(dir, 'training.webp'))))
      bad.push(`img/bld/${d}/academy.webp — 훈련장과 다른 파일이다`);
  }
  if (bad.length) {
    fail('진영 건물 그림 규격이 어긋난다', bad.join(' · '),
      '건물 변환 대본으로 36장을 다시 검산하고 옛 PNG가 남지 않게 할 것');
  }
}

/* ---------- 결과 ---------- */
console.log(`\n리포 위생 — 검사 ${checks}종`);
if (!fails.length) {
  console.log('🎉 통과 — 문서·표 일치 · 삭제 몹 잔재 없음 · 상표 없음 · 진영 수비 격차 정상\n');
  process.exit(0);
}
console.error(`\n❌ ${fails.length}건`);
for (const f of fails) {
  console.error(`\n  ▸ ${f.what}\n    ${f.detail}\n    → ${f.howto}`);
}
console.error('');
process.exit(1);
