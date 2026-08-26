/* ===================================================================
 * 강남 4국 대장전 — npcs.js : 지도 위 인물(도사·의원…) — **싸우지 않는 것들**
 *
 * 왜 별도 파일인가 — 부대(Squad)도 몹도 아니기 때문이다. 이들은 전투 코드가 한 줄도
 * 안 닿는다(교전 판정·병력·상성·사망이 전부 없다). 그래서 territory.js(영토)나
 * combat.js(전투)에 끼워 넣으면 두 파일의 주제가 흐려지고, 무엇보다 combat.js 는
 * 부모판과 글자까지 같아야 하는 0-diff 파일이라 여기 것이 새면 안 된다.
 * 의원이 들어올 자리도 여기다.
 *
 * ⚠ 이동은 짧은 직선 배회다 — 일반 부대의 장거리 목적지와 분리한다.
 * =================================================================== */
'use strict';

/* ---------- 그림 (2026-08-07 채택·설치 완료) ----------
 * ⚠ **영웅과 방식이 다르다.** 영웅 둘은 같은 진영 CSS 변수(--hero-sheet)를 쓰지만,
 *   도사는 **진영당 2명이고 둘의 그림이 서로 다르다**(_1 = 뚱뚱 · _2 = 평범).
 *   진영 클래스로는 못 가르므로 마커를 만들 때 **개체마다** --sage-sheet 를 박는다.
 *
 * ⚠ 표에 없는 자리는 이모지로 남는다 — 전역 스위치 하나로 켜면 그림 없는 개체가
 *   **빈 칸**이 된다(이모지보다 나쁘다. 몹에서 겪은 그 일). 그래서 개체 단위로 판정한다.
 *   SAGE_PER_KINGDOM 을 3 이상으로 올리면 셋째부터는 자동으로 이모지가 된다. */
const SAGE_SHEET_DIR = 'img/sheet/npc/sage/';
const SAGE_SHEETS = {   // 진영 → [1번(뚱뚱), 2번(평범)] 캐릭터 id
  wei: ['sage_blue_1',   'sage_blue_2'],    // 반포
  shu: ['sage_green_1',  'sage_green_2'],   // 잠실
  wu:  ['sage_red_1',    'sage_red_2'],     // 압구정
  jin: ['sage_yellow_1', 'sage_yellow_2'],  // 대치
};
/** 이 진영 i번째 도사의 시트 짝 — 없으면 null(이모지로 떨어진다) */
function sageArtOf(k, i) {
  const id = (SAGE_SHEETS[k] || [])[i];
  if (!id) return null;
  return {
    walk: `url('${SAGE_SHEET_DIR}${id}_walking_sheet_A.png')`,
    heal: `url('${SAGE_SHEET_DIR}${id}_heal_sheet_A.png')`,
  };
}

/* ---------- 병사 NPC · 마을사람 그림 (2026-08-19 설치 자산 배치) ---------- */
const SUPPORT_NPC_SHEET_DIR = 'img/sheet/npc/support/';
const SUPPORT_NPC_COLORS = { wei: 'blue', shu: 'green', wu: 'red', jin: 'yellow' };
const SUPPORT_NPC_ROLES = [
  { key: 'canon',   name: '불장투석기', icon: '🛞' },
  { key: 'drum',    name: '군악대', icon: '🥁' },
  { key: 'scholar', name: '책사',   icon: '📜' },
  { key: 'supply',  name: '배달의보급병', icon: '📦' },
];
/* 2026-08-25 — 지원 NPC 역할별 아군 대사와 적국 공용 응대를 채운다.
 * 문장은 사람이 고른 확정 원고다. 줄 수(5)는 무작위 뽑기 폭이라 늘려도 되지만 줄이지 말 것. */
const SUPPORT_NPC_LINES = Object.freeze({
  canon: Object.freeze([
    '성벽도 호가처럼 높이 쌓았구려. 돌 한 번이면 급매가 되오.',
    '멀리서 치시오. 가까이 가면 우리 평단만 높아지오.',
    '돌은 내가 던지겠소. 책임은 장군께서 지시오.',
    '저 성벽, 매물대가 제법 두껍구려. 몇 번 더 두드려야겠소.',
    '한 발 남았소. 이런 때 꼭 상투에서 돌이 떨어지더이다.',
  ]),
  drum: Object.freeze([
    '북을 크게 치시오. 사람만 몰리면 이유는 나중에 붙소.',
    '장단이 빨라지면 개미들도 따라서 뛰기 마련이오.',
    '북소리가 멎었는데도 달리는 자가 꼭 있소.',
    '북은 내가 치지만 흥분해서 들어간 것은 장군 탓이오.',
    '모두 신이 났구려. 슬슬 북채를 내려놓을 때가 되었소.',
  ]),
  scholar: Object.freeze([
    '모두가 아는 호재라면 적군도 벌써 알고 있소.',
    '이길 자리를 찾지 말고 먼저 도망갈 길부터 보시오.',
    '병법에는 물타기라는 계책이 없소. 그런데 다들 잘 쓰더구려.',
    '장군의 확신이 강할수록 나는 현금을 챙기겠소.',
    '세 번 고민하고 들어가시오. 한 번 들어가면 삼 년을 고민하게 되오.',
  ]),
  supply: Object.freeze([
    '군량 왔소. 문 앞에 두었으니 별점은 후하게 주시오.',
    '싸움은 장군이 하고 나는 배송 완료만 찍겠소.',
    '군량이 떨어지면 용맹도 할인해서 팔리오.',
    '주문은 한 상자인데 병사들은 왜 삼백 명이오?',
    '멀리 출정한다기에 넉넉히 가져왔소. 반품은 안 되오.',
  ]),
});
const SUPPORT_NPC_FOREIGN_LINES = Object.freeze([
  '남의 나라 장수에게 내어 줄 말은 없소.',
  '우리 것부터 지키는 게 순서요.',
  '길을 물으실 것이면 저쪽으로 가시오.',
]);
function supportNpcArtOf(k, kind) {
  const color = SUPPORT_NPC_COLORS[k];
  if (!color || !SUPPORT_NPC_ROLES.some(r => r.key === kind)) return null;
  return { walk: `url('${SUPPORT_NPC_SHEET_DIR}aux_${color}_${kind}_walking_sheet_A.png')` };
}

const TOWN_NPC_SHEET_DIR = 'img/sheet/npc/town/';
const TOWN_NPC_KINDS = [
  { key: 'farmer',   name: '서학농부',       icon: '🧑‍🌾' },
  { key: 'farmwife', name: '장투아낙',       icon: '👩' },
  { key: 'porter',   name: '임장꾼',         icon: '🎒' },
  { key: 'maiden',   name: '공모주 모',      icon: '👧' },
  { key: 'merchant', name: '나락행상',       icon: '🧺' },
  { key: 'smith',    name: '물타기대장장이', icon: '🔨' },
  { key: 'fisher',   name: '저점어부',       icon: '🎣' },
  { key: 'butcher',  name: '큰손백정',       icon: '🔪' },
];
const TOWN_NPC_GIFT_KIND = Object.freeze({
  farmer: 'buff', farmwife: 'peach', porter: 'mp', maiden: 'mp',
  merchant: 'gold', smith: 'equipment', fisher: 'fish', butcher: 'meat',
});
/* 2026-08-24 — 푸주한 선물은 먹지 못하는 재료 대신 기존 상급 동물고기 버프를 쓴다.
 * 등급과 효과는 item_defs.js 정본을 그대로 따른다. */
const BUTCHER_GIFT_ID = 'premium_animal_meat';
const TOWN_NPC_LINES = Object.freeze({
  farmer: [
    '씨를 뿌리고 매일 파보면 싹이 나겠소? 계좌도 마찬가지요.',
    '남의 밭이 늘 더 푸르게 보이는 법이오.',
    '올해 수확이 좋다기에 밭을 더 샀더니 그해부터 흉년이었소.',
    '오래 묵힌 종자는 열매가 되고, 오래 묵힌 잡초는 그냥 잡초요.',
    '밤사이 밭값이 오르내린다니 농사보다 마음고생이 더 크오.',
  ],
  farmwife: [
    '복숭아는 기다리면 익지만 모든 종목이 그런 것은 아니오.',
    '십 년 들고 있다고 명품이 되는 것은 항아리뿐이오.',
    '본전 오면 판다던 양반들이 본전 오면 또 욕심을 내더이다.',
    '남편이 장기투자라 하기에 물어보니 그냥 못 팔고 있더이다.',
    '기다림도 실력이라지만 무엇을 기다리는지는 알아야 하지 않겠소.',
  ],
  porter: [
    '역에서 십 분이라더니 내 다리로는 이십오 분이었소.',
    '중개사는 평지라 했는데 왜 내가 산을 오르고 있소?',
    '사진으로 본 한강과 현장에서 본 한강은 크기가 다르더이다.',
    '발품을 많이 팔면 적어도 남 탓할 거리는 줄어드오.',
    '호가는 천하를 통일했는데 거래는 아직 마을 입구에도 못 왔소.',
  ],
  maiden: [
    '백 명이 줄 섰는데 내 몫은 한 주라 하오.',
    '경쟁률을 보니 전쟁터보다 여기가 더 치열하오.',
    '한 주 받으려고 온 집안 돈을 긁어모았소.',
    '배정받기 전에는 보물이고, 상장하고 나면 운명이오.',
    '아이 이름은 정했는데 배정 수량은 아직도 못 정했소.',
  ],
  merchant: [
    '바닥이라 하여 샀더니 지하에 장터가 하나 더 있더이다.',
    '싸다고 다 물건은 아니오. 안 팔리는 데는 이유가 있소.',
    '어제 반값이라 샀는데 오늘은 반의반값이오.',
    '손님은 없는데 물건만 계속 싸지고 있소. 참 기묘한 장사요.',
    '손해 본 물건은 팔지 않으면 손해가 아니라기에 창고가 꽉 찼소.',
  ],
  smith: [
    '한 번 더 두드리면 평균이 내려간다기에 열 번을 두드렸소.',
    '처음엔 단검 하나였는데 정신 차려보니 대장간을 인수했소.',
    '평단은 낮아졌는데 보유량이 왜 군대가 되었소?',
    '쇠가 휘면 다시 두드리지만 종목이 휘었다고 계속 사면 곤란하오.',
    '더 사면 싸진다 하여 더 샀소. 내 재산도 함께 싸졌소.',
  ],
  fisher: [
    '바닥을 잡으러 왔다가 물고기보다 내가 먼저 물렸소.',
    '가장 큰 놈은 늘 내가 낚싯대를 접고 나서 올라오더이다.',
    '저점은 지나고 나서야 저점인 줄 아는 법이오.',
    '오늘도 바닥이라 들었는데 물 깊이가 상당하구려.',
    '기다린 지 석 달인데 고기는 안 오고 해설자만 늘었소.',
  ],
  butcher: [
    '큰손이라 불러주지만 고기 써는 손이 클 뿐이오.',
    '남들이 몰릴 때 나는 고기를 손질하고, 한산할 때 장을 보오.',
    '살코기만 찾다가는 평생 국물도 못 먹소.',
    '비싸게 사서 싸게 파는 손님이 제일 정직한 단골이오.',
    '칼은 내가 잡았지만 시장에서 칼 맞는 건 늘 따로 있더이다.',
  ],
});
const TOWN_NPC_WAIT_LINES = [
  '아까 드리지 않았소. 잠시 뒤에 다시 오시오.',
  '내어 드릴 것을 다시 마련하고 있소.',
  '서두르지 마시오. 때가 되면 또 나누리다.',
];
// 2026-08-22 — 적지 주민은 대화는 하되 남의 나라 장수에게 선물을 내주지 않는다.
const TOWN_NPC_FOREIGN_LINES = [
  '우리 고을 사람도 아닌데 무얼 드리겠소.',
  '남의 나라 장수에게 줄 것은 없소이다.',
  '이 고을을 지키는 이들에게 먼저 나누어야 하오.',
];
function townNpcArtOf(kind) {
  if (!TOWN_NPC_KINDS.some(r => r.key === kind)) return null;
  return { walk: `url('${TOWN_NPC_SHEET_DIR}npc_${kind}_walking_sheet_A.png')` };
}

/* 축복 3종 — 무작위로 하나가 걸린다. 값은 TUNE, 곱해지는 자리는 squad.js 의
 * atkMul·moveMul·defMul 이다(거기서는 TUNE 을 안 읽고 이 파일이 넣은 수만 곱한다). */
const SAGE_BUFFS = [
  { field: 'sageAtk',  icon: '⚔',  name: '공격력',   tune: 'SAGE_ATK' },
  { field: 'sageMove', icon: '🌀', name: '이동속도', tune: 'SAGE_MOVE' },
  { field: 'sageDef',  icon: '🛡', name: '방어력',   tune: 'SAGE_DEF' },
];
const SAGE_FIELDS = SAGE_BUFFS.map(b => b.field);

let sages = [];        // { kingdom, pos, name, marker, el, to, wait, metAt, talkAt, fleeing }
let sageBuffUntil = 0; // 지금 걸린 축복의 만료 시각(gameTime). 0 = 없음
let ambientNpcs = [];  // 2026-08-19: { scope, kingdom?, dong, kind, pos, marker, el, to, wait }
let npcHomeDong = {};  // 2026-08-23 — 본성 함락 뒤 지원 NPC·도사가 함께 읽는 국별 현재 거처
let npcTalkActor = null; // 2026-08-22 — 열린 주민 대화창을 거리 기준으로 닫기 위한 대상
let npcCueTarget = null; // 2026-08-25 — 근접 단추와 F키가 함께 가리키는 가장 가까운 NPC

/* ---------- 근접 대화/나레이션 연결점 ----------
 * 지금은 대사를 만들지 않는다. 영웅·도사 곁에 처음 들어온 순간 `gangnam:narration-request`
 * 이벤트만 보내고 말풍선(…)을 띄운다. 나중의 나레이션 생성기는 event.detail.speak(text)를
 * 호출하면 된다. 이동·전투 계통은 생성기를 전혀 몰라도 되고, 생성기가 없어도 게임은 돈다. */
function showNpcNarration(actor, text, record = true) {
  const line = String(text || '').trim().slice(0, 180);
  if (!actor || !line) return false;
  floatText(actor.pos, `💬 ${line}`);
  if (record) log(`💬 [${actor.name}] "${line}"`, 't-info');
  return true;
}
function closeNpcTalk() {
  npcTalkActor = null;
  const panel = document.getElementById('npc-talk');
  if (panel) panel.classList.remove('sage-art');
  if (panel) panel.classList.add('hidden');
}
function initNpcTalk() {
  const panel = document.getElementById('npc-talk');
  if (!panel || panel.dataset.bound === '1') return;
  panel.dataset.bound = '1';
  const close = () => closeNpcTalk();
  const x = document.getElementById('npc-talk-close');
  const thanks = document.getElementById('npc-talk-thanks');
  if (x) x.addEventListener('click', close);
  if (thanks) thanks.addEventListener('click', close);
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && !panel.classList.contains('hidden')) close();
  });
}
/** 2026-08-22 — 임시 대화창은 단일 진입점으로 두어 이후 디자인 교체가 지급 로직에 닿지 않게 한다. */
function openNpcTalk({ actor = null, name, icon, line, giftText = '', art = '', portraitSheet = '' }) {
  const spoken = String(line || '').trim();
  if (!spoken) return false;
  if (typeof log === 'function') log(`💬 [${name}] "${spoken}"`, 't-info');
  initNpcTalk();
  const panel = document.getElementById('npc-talk');
  const nameEl = document.getElementById('npc-talk-name');
  const portrait = document.getElementById('npc-talk-portrait');
  const body = document.getElementById('npc-talk-body');
  const gift = document.getElementById('npc-talk-gift');
  if (!panel || !nameEl || !portrait || !body || !gift) return false;
  nameEl.textContent = name || '마을 주민';
  portrait.style.setProperty('--npc-talk-icon', JSON.stringify(icon || '👤'));
  // 2026-08-25 — 걷기 시트가 있으면 첫 칸을 초상화로 쓰고, 없으면 이모지 폴백만 남긴다.
  portrait.classList.toggle('has-sheet', !!portraitSheet);
  portrait.style.setProperty('--npc-portrait-sheet', portraitSheet || 'none');
  if (typeof portrait.setAttribute === 'function') portrait.setAttribute('aria-label', `${name || '마을 주민'} 초상화`);
  body.textContent = spoken;
  gift.textContent = String(giftText || '');
  gift.classList.toggle('hidden', !giftText);
  npcTalkActor = actor;
  // 2026-08-25 — 도사·장군만 창 전체가 그림이다. 주민·지원 NPC는 art가 비어 기존 모양 그대로다.
  panel.classList.toggle('sage-art', !!art);
  if (art) panel.style.setProperty('--sage-art', `url('${art}')`);
  panel.classList.remove('hidden');
  if (typeof playEtcSound === 'function') playEtcSound('npcTalk');
  return true;
}
function requestNpcNarration(actor, role, reason = 'near') {
  let spoken = false;
  const detail = {
    version: 1,
    reason,
    speaker: { name: actor.name, role, kingdom: actor.kingdom || null },
    player: player ? { kingdom: playerKingdom, rank: player.rank, type: player.type } : null,
    speak(text) { spoken = showNpcNarration(actor, text, true) || spoken; },
  };
  if (typeof CustomEvent === 'function' && document && typeof document.dispatchEvent === 'function') {
    document.dispatchEvent(new CustomEvent('gangnam:narration-request', { detail }));
  }
  if (!spoken) showNpcNarration(actor, '…', false); // 생성기 연결 전의 최소 피드백 — 실제 대사는 아님
}
function tickNpcNarration(actor, role, distance) {
  if (!player || player.state === 'dead' || !actor || actor.state === 'dead') return;
  const range = Math.max(1, TUNE.SAGE_TALK_R || 130);
  const d = Number.isFinite(distance) ? distance : haversine(player.pos, actor.pos);
  if (d <= range) {
    if (!actor.narrationNear) {
      actor.narrationNear = true;
      requestNpcNarration(actor, role);
    }
  } else if (d > range * 1.5) {
    actor.narrationNear = false; // 충분히 멀어졌다 다시 오면 새 접촉으로 본다
  }
}
// 나중의 생성기·테스트 프레임이 고전 스크립트의 전역 렉시컬 바인딩을 추측하지 않게 공개한다.
// 실제 대사 공급은 여전히 `gangnam:narration-request` 이벤트의 detail.speak(text)가 정본이다.
if (typeof window !== 'undefined') window.npcNarration = {
  request: requestNpcNarration,
  tick: tickNpcNarration,
};

/* ---------- 배치 ---------- */
/* 2026-08-24 — 그림 순서에 맞춰 [0] 도사와 [1] 거사의 이름을 진영별로 고정한다.
 * 장군과 같은 격의 인물은 이름에 한자를 내고, 직함 한자는 주석으로만 둔다. */
const SAGE_NAMES = {
  wei: ['구축도사 재초환(再超還)', '급매거사 반등(潘騰)'],     // 舊築道士 · 急賣居士
  shu: ['호재도사 실거주(實居住)', '불장거사 마용성(馬龍城)'], // 好材道士 · 佛場居士
  wu:  ['국장도사 고숙피(高宿疲)', '미장거사 나수탁(羅須卓)'], // 國場道士 · 美場居士
  jin: ['기말도사 진도(進度)', '등급거사 입결(入結)'],         // 期末道士 · 等級居士
};
/* 2026-08-25 — 도사 대화창 배경 그림. 자리는 SAGE_NAMES와 1:1이다([0] 도사, [1] 거사).
 * 그림은 인물+빈 족자가 한 장에 든 16:9 판이라 초상화 칸이 아니라 창 배경으로 쓴다.
 * 글자 자리는 style.css의 #npc-talk.sage-art 규칙이 잡는다(그림과 겹치지 않는 실측값).
 * 지도 마커 시트를 고르는 sageArtOf(k, i)와 이름을 분리해 기존 도사 마커를 보존한다. */
const SAGE_TALK_ART_DIR = 'img/ui/dosa/';
const SAGE_TALK_ART = {
  wei: ['dosa_jaechohwan.webp', 'dosa_bandeung.webp'],
  shu: ['dosa_silgeoju.webp',   'dosa_mayongsung.webp'],
  wu:  ['dosa_gosukpi.webp',    'dosa_nasutak.webp'],
  jin: ['dosa_jindo.webp',      'dosa_ipkyul.webp'],
};
function sageTalkArtOf(sage) {
  const file = (SAGE_TALK_ART[sage && sage.kingdom] || [])[sage && sage.slot];
  return file ? `${SAGE_TALK_ART_DIR}${file}` : '';
}
/* 2026-08-25 — 장군 대화창 배경 그림. 지금은 진영당 한 장을 장군 둘이 나눠 쓴다(사용자 결정).
 * 그림이 여덟 장으로 늘면 값을 배열로 바꾸고 heroSlotOf(h)로 고르면 된다.
 * 글자 자리는 도사와 같은 #npc-talk.sage-art 규칙을 쓴다 — 12장 전부를 만족하는 값이다. */
const HERO_TALK_ART_DIR = 'img/ui/general/';
const HERO_TALK_ART = {
  wei: 'banpo_ge.webp',
  shu: 'jam_ge.webp',
  wu:  'ap_ge.webp',
  jin: 'dae_ge.webp',
};
function heroTalkArtOf(h) {
  const file = HERO_TALK_ART[h && h.kingdom];
  return file ? `${HERO_TALK_ART_DIR}${file}` : '';
}
/* 2026-08-25 — 도사·거사 여덟에게 진영 밈 대사를 다섯 줄씩 준다. 사람이 고른 확정 원고다.
 * 키는 [진영][슬롯]이며 0은 도사, 1은 거사다. 한 줄은 접근할 때마다 순서대로 돈다(sageLineFor).
 * 줄 수를 늘리는 것은 되지만 어느 자리도 비우지 말 것 — 비면 '…' 폴백으로 떨어진다. */
const SAGE_LINES = {
  wei: [
    [
      '재건축은 기다리는 자의 것이나 내 수염이 먼저 재건축되겠소.',
      '낡은 것은 집뿐인데 조합원들도 함께 늙어가고 있소.',
      '사업성이 좋다기에 왔더니 분담금도 아주 건강하더이다.',
      '재건축 시계는 하루가 일 년처럼 흐르는 법이오.',
      '새집을 기다렸는데 손자가 입주할 것 같구려.',
    ],
    [
      '급한 매도자가 사라지면 매수자가 갑자기 급해지는 법이오.',
      '어제는 아무도 안 사더니 오늘은 왜 다들 전화부터 하오?',
      '급매 하나 거래되면 모두 그 가격이 자기 집값인 줄 알더이다.',
      '바닥은 소리 없이 지나가고 호가는 시끄럽게 올라오.',
      '싸게 살 때는 무섭고 비싸게 살 때는 안심된다니 인간은 참 묘하오.',
    ],
  ],
  shu: [
    [
      '호재 열 가지보다 출근길 십 분이 더 강하오.',
      '지도 위에서는 역세권인데 비 오는 날 걸어보니 아니더이다.',
      '실거주 한 채라면서 하루에 시세를 열두 번 보는구려.',
      '살기 좋으면 가격을 보고, 가격이 오르면 살기 좋다고들 하오.',
      '호재는 미래에 있고 층간소음은 오늘 밤에 있소.',
    ],
    [
      '모두가 부자가 된 것처럼 말할 때가 제일 시끄러운 때요.',
      '오를 때는 스승이 넘치고 내릴 때는 연락이 끊기오.',
      '장이 좋으면 누구나 책사가 되고 장이 꺾이면 모두 수행자가 되오.',
      '남이 번 돈까지 내 수익처럼 계산하면 마음만 바빠지오.',
      '잔치가 길어질수록 나는 출구가 어디인지 먼저 보오.',
    ],
  ],
  wu: [
    [
      '오 년을 기다려 본전이 왔는데 욕심이 다시 생기더이다.',
      '외인이 사면 이유를 찾고, 외인이 팔면 음모를 찾는구려.',
      '상투는 늘 지나고 나서야 산처럼 보이는 법이오.',
      '종목은 천 개인데 내가 산 것만 수행 중이구려.',
      '나라가 잘되어도 내 계좌가 잘된다는 보장은 없소.',
    ],
    [
      '밤잠을 팔아 수익을 샀더니 건강이 먼저 손절하더이다.',
      '눈을 감으면 오르고 눈을 뜨면 빠져 있으니 신통한 장이오.',
      '새벽 세 시의 확신은 아침 아홉 시가 되면 대개 후회가 되오.',
      '밤마다 세계 경제를 걱정하지만 정작 출근은 늦소.',
      '남의 나라 장을 보느라 우리 집 아침밥을 놓쳤구려.',
    ],
  ],
  jin: [
    [
      '아이는 초등학생인데 진도는 이미 고등학교에 가 있구려.',
      '진도를 앞서니 자리가 보인다 했지 성적이 보인다 하진 않았소.',
      '남의 아이가 한 장 앞서면 부모 마음은 열 장을 뛰는 법이오.',
      '선행도 길을 잃으면 그냥 먼 길을 먼저 걷는 것이오.',
      '아이보다 부모가 문제집 진도를 더 잘 외우고 있구려.',
    ],
    [
      '입결표를 오래 보면 모든 아이가 숫자로 보이기 시작하오.',
      '한 문제 차이에 집값이 움직인다니 천하에서 가장 비싼 문제가 아니겠소.',
      '학교 이름 세 글자에 부모들이 십 년을 걸더이다.',
      '등급은 아이가 받는데 충격은 부모가 받는구려.',
      '발품도 좋지만 아이 발이 먼저 지치지 않았는지 보시오.',
    ],
  ],
};
/* 2026-08-25 — 동명이인 몹을 이름으로 되찾지 않고 개체 키에 직접 연결해 대사를 고른다. */
const MOB_TALK_LINES = {
  deserter: Object.freeze([
    '장군이 장기전이라 했소. 나는 장기투자도 싫소!',
    '퇴각이 아니오. 손절이 빠른 것뿐이오.',
    '명령은 들었소. 따를지는 시장 보고 정하겠소.',
    '본전만 오면 부대로 돌아가려 했는데 아직 못 갔소.',
    '싸움이 무서운 게 아니오. 월급날이 너무 멀었소.',
  ]),
  bandit: Object.freeze([
    '가진 것만 내놓으시오. 평단은 묻지 않겠소.',
    '우린 도적이오. 그런데 저 호가는 우리보다 심하구려.',
    '길목은 우리가 잡았소. 통행료는 시세대로 받겠소.',
    '금은보화는 됐소. 요즘은 좋은 매물부터 챙기오.',
    '털러 나왔는데 우리보다 먼저 털린 얼굴이구려.',
  ]),
  /* 2026-08-25 — 강시는 '물려서 못 떠나는 투자자'로 성격을 고정한다. */
  gangsi: Object.freeze([
    '본전만 오면 성불하려 했는데 아직 이승이오.',
    '물린 지 오래되어 이제 움직이는 것도 귀찮소.',
    '장기투자라 부르시오. 강제로 오래 들고 있을 뿐이오.',
    '내 평단을 듣고 놀라지 마시오. 나도 이미 놀랐소.',
    '한 번만 반등하면 간다 했는데 벌써 몇 해째구려.',
  ]),
  /* 2026-08-25 — 해골은 '계좌가 말라버린 투자자'로 성격을 고정한다. */
  skeleton: Object.freeze([
    '계좌도 비었고 살도 빠졌소. 남은 건 뼈뿐이오.',
    '손절을 미뤘더니 이렇게 되었소. 참고하시오.',
    '시드는 어디 갔냐고? 나도 찾는 중이오.',
    '깡통을 찼더니 갑옷보다 잘 어울리는구려.',
    '살아 있을 때는 저점이라 믿었소. 참 오래된 이야기요.',
  ]),
};
/* 2026-08-25 — 거대 도깨비 여섯 종은 '큰손·강남 허세'라는 한 성격을 나눠 쓴다.
 * 종마다 표를 복사하면 같은 다섯 줄이 서른 줄로 늘어나 손볼 때 반드시 어긋난다.
 * 표는 하나로 두고 키만 걸며, 무작위 색인(m.talkIdx)은 개체마다 따로라 겹치지 않는다. */
const BIG_DOKKAEBI_TALK = Object.freeze([
  '큰손을 찾았느냐? 손 크기만 보면 내가 대장이오.',
  '국평 하나 내놓으시오. 방망이보다 그게 더 귀하더군.',
  '호가가 너무 높아 방망이로도 닿질 않는구려.',
  '금은보화는 됐소. 한강 보이는 성채나 하나 내놓으시오.',
  '내가 도깨비라지만 요즘 강남 호가가 더 신기하오.',
]);
for (const key of ['dokkaebi_earth', 'dokkaebi_pot', 'dokkaebi_ice',
                   'dokkaebi_fat', 'dokkaebi_sage', 'dokkaebi_general']) {
  MOB_TALK_LINES[key] = BIG_DOKKAEBI_TALK;
}
let mobTalkReadyAt = 0; // 2026-08-25 — 다음 전역 대사 허용 시각(gameTime, 게임초)
function mobTalkLineFor(m) {
  const pool = MOB_TALK_LINES[m && m.key] || [];
  if (!pool.length) return null;
  if (pool.length === 1) return pool[0];
  /* 2026-08-25 — 순환에서 무작위로 바꾼다. 옛 방식은 talkIdx 가 없는 새 개체가
   * 늘 0 에서 시작했고, 아래 tickMobTalk 의 talkNear 때문에 한 개체는 사실상 한 번만
   * 말하므로 순환이 돌 기회가 없었다. talkIdx 는 이제 직전에 말한 색인이다. */
  const last = Number.isInteger(m.talkIdx) ? m.talkIdx : -1;
  let i = Math.floor(Math.random() * pool.length);
  if (i >= pool.length) i = pool.length - 1;
  if (i === last) i = (i + 1) % pool.length;
  m.talkIdx = i;
  return pool[i];
}
/* 2026-08-25 — 몹 대사를 머리 위에 세워 읽을 시간을 준다.
 * 옛 floatText 는 1초 뒤 사라지고 화면 좌표에 고정돼 몹을 안 따라갔다(사용자 지적).
 * js/mob.js 는 공유 파일이라 마커 HTML 에 손댈 수 없다 — 여기서 자식으로 붙인다.
 * 마커가 지워질 때 자식도 함께 사라지므로 별도 정리가 필요 없다. */
function showMobBubble(m, line) {
  if (!m || !m.el || !line) return false;
  let bubble = m.el.querySelector('.mob-bubble');
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.className = 'mob-bubble';
    bubble.setAttribute('aria-live', 'polite');
    m.el.appendChild(bubble);
  }
  /* 스프라이트는 .mob-inner 의 transform 으로만 커진다(줌 --us · 편대 배율).
   * transform 은 레이아웃 상자를 안 바꾸므로 상자 위에 붙이면 큰 몹은 배를 가리고
   * 작은 몹은 허공에 뜬다. 실제로 그려진 높이와 상자 높이의 차이를 재서 그만큼 올린다. */
  const inner = m.el.querySelector('.mob-inner');
  const drawn = inner ? inner.getBoundingClientRect().height : 0;
  const box = inner ? inner.offsetHeight : 0;
  if (drawn > 0 && box > 0) bubble.style.setProperty('--mob-bubble-lift', `${(drawn - box).toFixed(1)}px`);
  bubble.textContent = line;
  if (m.talkBubbleTimer) clearTimeout(m.talkBubbleTimer);
  const msRaw = typeof TUNE === 'object' ? (TUNE.MOB_TALK_MS ?? 4200) : 4200;
  const ms = Math.max(400, Number.isFinite(msRaw) ? msRaw : 4200);
  m.talkBubbleTimer = setTimeout(() => { bubble.remove(); m.talkBubbleTimer = 0; }, ms);
  return true;
}
/* 2026-08-25 — 소굴 개체의 동시 말풍선·기록 범람을 막아 가장 가까운 하나만 말한다. */
function tickMobTalk() {
  if (!player || player.state === 'dead') return;
  if (typeof mobs === 'undefined' || !Array.isArray(mobs)) return;
  const radiusRaw = typeof TUNE === 'object' ? (TUNE.MOB_TALK_R ?? 90) : 90;
  const r = Math.max(1, Number.isFinite(radiusRaw) ? radiusRaw : 90);
  let best = null, bestD = Infinity;
  for (const m of mobs) {
    if (!m || m.dead || !MOB_TALK_LINES[m.key]) continue;
    const d = haversine(player.pos, m.pos);
    if (d > r * 1.5) { m.talkNear = false; continue; }
    if (d <= r && !m.talkNear && d < bestD) { best = m; bestD = d; }
  }
  if (!best) return;
  if (gameTime < mobTalkReadyAt) return;
  const line = mobTalkLineFor(best);
  if (!line) return;
  best.talkNear = true;
  if (showMobBubble(best, line) && typeof log === 'function') log(`💬 [${best.name}] "${line}"`, 't-info');
  const cooldownRaw = typeof TUNE === 'object' ? (TUNE.MOB_TALK_CD ?? 6) : 6;
  const cooldown = Math.max(0, Number.isFinite(cooldownRaw) ? cooldownRaw : 6);
  mobTalkReadyAt = gameTime + cooldown;
}
function sageLineFor(sage) {
  const pool = ((SAGE_LINES[sage && sage.kingdom] || [])[sage && sage.slot] || []);
  if (!pool.length) return null;
  const index = Number.isInteger(sage.lineIdx) ? sage.lineIdx : 0;
  sage.lineIdx = (index + 1) % pool.length;
  return pool[index];
}
/* 2026-08-24 — 기존 narration-request 창구에 도사 대사표 공급자를 연결한다. */
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('gangnam:narration-request', (ev) => {
    const d = ev && ev.detail;
    if (!d || !d.speaker || d.speaker.role !== 'sage' || typeof d.speak !== 'function') return;
    const sage = sages.find(s => s.name === d.speaker.name);
    const line = sage ? sageLineFor(sage) : null;
    if (line) d.speak(line);
  });
}
/* 2026-08-25 — 장군 대사표 공급자. 도사와 같은 순환 방식이며 자리는 questHero 로 가른다.
 * 본성 순찰 장군의 클릭(territory.js)이 보내는 narration-request 도 여기로 들어온다. */
function heroSlotOf(h) { return h && h.questHero ? 1 : 0; }
function isHeroActor(a) { return !!(a && a.hero && a.kingdom); }
function heroLinePool(h) {
  if (typeof HERO_LINES !== 'object' || !h) return [];
  return (HERO_LINES[h.kingdom] || [])[heroSlotOf(h)] || [];
}
function heroLineFor(h) {
  const pool = heroLinePool(h);
  if (!pool.length) return null;
  const index = Number.isInteger(h.heroLineIdx) ? h.heroLineIdx : 0;
  h.heroLineIdx = (index + 1) % pool.length;
  return pool[index];
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('gangnam:narration-request', (ev) => {
    const d = ev && ev.detail;
    if (!d || !d.speaker || d.speaker.role !== 'hero' || typeof d.speak !== 'function') return;
    const k = d.speaker.kingdom;
    const found = [heroes[k], capitalHeroes[k]].find(h => h && h.name === d.speaker.name);
    const line = found ? heroLineFor(found) : null;
    if (line) d.speak(line);
  });
}
function sageName(k, i) {
  const fixed = (SAGE_NAMES[k] || [])[i];
  if (fixed) return fixed;
  // 2026-08-24 — 진영이나 슬롯이 늘어나 이름이 비면 지역명·번호로 안전하게 떨어진다.
  const base = (typeof guShort === 'function' && KINGDOMS[k]) ? guShort(KINGDOMS[k].capital) : '';
  return `${base} 도사${i > 0 ? ' ' + (i + 1) : ''}`;
}
/** 도사 둘은 각 진영의 현재 거처 주변에서 등장한다. */
function sageSpot(k) {
  const cap = KINGDOMS[k] && KINGDOMS[k].capital;
  const dong = npcHomeDong[k] || cap;
  if (dong === cap && typeof majorHubSpawnPoint === 'function') return majorHubSpawnPoint(k, 120, 280);
  const center = dong && (CAPITAL_POS[dong] || GU_OFFICE[dong]);
  return spreadAmbientNpcSpot(dong, center, 120, 280, `${k}:sage-home`);
}
/** 이 점이 도사가 있어도 되는 땅인가 — 자기 진영의 현재 거처 동 안 */
function sageLandOK(k, p) {
  if (nearHanRiver(p) || factionAt(p) !== k) return false;
  const dong = npcHomeDong[k] || (KINGDOMS[k] && KINGDOMS[k].capital);
  return !!dong && typeof guAt === 'function' && guAt(p) === dong;
}
function spawnSage(k, i) {
  const pos = sageSpot(k);
  if (!pos) return null;
  const K = KINGDOMS[k] || {};
  const art = sageArtOf(k, i);
  const el = document.createElement('div');
  el.className = 'sage-marker' + (k === playerKingdom ? ' sage-ally' : '') + (art ? ' sage-art' : '');
  // 구조는 병사 마커와 같다(.unit-inner > .char-wrap > .char-png) — 병사 CSS 산수를 그대로 쓴다
  el.innerHTML =
    `<div class="unit-inner">` +
      `<div class="name-tag"></div>` +
      `<div class="char-wrap">` +
        (art ? `<div class="char-png c-sage"></div>` : `<div class="sage-emoji">🧙</div>`) +
      `</div>` +
    `</div>`;
  if (K.color) el.style.setProperty('--sage-color', K.color);
  // ⚠ 개체마다 다른 그림 — 진영 CSS 변수로는 못 가른다(진영당 2명이라). 여기서 박는다.
  if (art) {
    el.style.setProperty('--sage-sheet', art.walk);
    el.style.setProperty('--sage-heal-sheet', art.heal);
  }
  const s = {
    kingdom: k, idx: i, dong: npcHomeDong[k] || K.capital, pos: pos.slice(), name: sageName(k, i), el,
    to: null, wait: Math.random() * TUNE.SAGE_PAUSE, metAt: -1e9, talkAt: -1e9, fleeing: false,
  };
  // ⚠ 이름은 textContent 로 넣는다 — 유저 입력이 아니어도 규칙을 한 곳에서 깨면 다음이 따라 깨진다(헌법)
  el.querySelector('.name-tag').textContent = s.name;
  el.addEventListener('click', (ev) => { ev.stopPropagation(); sageTalk(s); });
  s.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(s.pos).addTo(map);
  s.slot = i;
  sages.push(s);
  return s;
}

function ambientNpcSeed(text) {
  let n = 0;
  for (const ch of String(text || '')) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return n;
}
function ambientNpcGapAt(p) {
  const occupied = sages.concat(ambientNpcs).filter(n => n && Array.isArray(n.pos));
  if (!occupied.length) return Infinity;
  return Math.min(...occupied.map(n => haversine(p, n.pos)));
}
/** 2026-08-20: 같은 중심에서 나온 주민·도사가 한 덩어리로 포개지지 않게 후보를 벌려 고른다. */
function spreadAmbientNpcSpot(dong, center, minM, maxM, seedText) {
  if (!center || !dong) return null;
  const lo = Math.max(0, Number(minM) || 0), hi = Math.max(lo, Number(maxM) || lo);
  const minGapRaw = typeof TUNE === 'object' ? (TUNE.AMBIENT_NPC_MIN_GAP ?? 140) : 140;
  const minGap = Math.max(0, Number(minGapRaw) || 0);
  const seed = ambientNpcSeed(seedText);
  let best = null, bestGap = -1;
  for (let t = 0; t < 48; t++) {
    const ring = lo + (hi - lo) * (((seed + t * 7) % 13) / 12);
    const angle = (seed * 53 + t * 137.508) % 360;
    const p = offsetPoint(center, ring, angle);
    if (nearHanRiver(p) || typeof guAt !== 'function' || guAt(p) !== dong) continue;
    const gap = ambientNpcGapAt(p);
    if (gap >= minGap) return p;
    if (gap > bestGap) { best = p; bestGap = gap; }
  }
  return best || center.slice();
}
/** 병사 NPC는 주요거점 바깥쪽에서 역할별로 서로 다른 자리를 고른다. */
function supportNpcSpot(k, roleKey = '') {
  const cap = KINGDOMS[k] && KINGDOMS[k].capital;
  const dong = npcHomeDong[k] || cap;
  const center = dong && (CAPITAL_POS[dong] || GU_OFFICE[dong]);
  return spreadAmbientNpcSpot(dong, center, 150, 420, `${k}:${roleKey}`);
}
const TOWN_NPC_DONG_COUNT = 37; // 2026-08-20: 기존 총원은 유지하고 52동 전체에서 자리를 나눈다.
/** 2026-08-20: 52동 중 서로 가장 먼 37동을 골라 특정 권역 밀집 없이 같은 총원을 배치한다. */
function townDongNames() {
  const pool = [...new Set(SEOUL_GU.features.map(f => f.properties.name))]
    .filter(n => Array.isArray(GU_OFFICE[n])).sort();
  const wanted = Math.min(TOWN_NPC_DONG_COUNT, pool.length);
  if (pool.length <= wanted) return pool;
  const center = pool.reduce((sum, n) => [sum[0] + GU_OFFICE[n][0], sum[1] + GU_OFFICE[n][1]], [0, 0])
    .map(v => v / pool.length);
  const chosen = [];
  while (chosen.length < wanted) {
    let best = null, bestGap = -1;
    for (const name of pool) {
      if (chosen.includes(name)) continue;
      const gap = chosen.length
        ? Math.min(...chosen.map(other => haversine(GU_OFFICE[name], GU_OFFICE[other])))
        : haversine(GU_OFFICE[name], center);
      if (gap > bestGap) { best = name; bestGap = gap; }
    }
    if (!best) break;
    chosen.push(best);
  }
  return chosen;
}
/** 마을사람도 보정된 GU_OFFICE 주변에서 기존 NPC와 간격을 두고 땅을 고른다. */
function townNpcSpot(dong, roleKey = '') {
  const center = GU_OFFICE[dong];
  if (!center) return null;
  return spreadAmbientNpcSpot(dong, center, 60, 60 + TUNE.SAGE_STEP, `${dong}:${roleKey}`);
}
/** 2026-08-25 — 지도 이동은 막고 주민과 지원 NPC 클릭을 각 대화로 연결한다. */
function blockAmbientNpcMapClick(ev, npc = null) {
  if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
  if (!npc) return;
  if (npc.scope === 'town') townNpcTalk(npc);
  else if (npc.scope === 'support') supportNpcTalk(npc);
}
function spawnAmbientNpc({ scope, kingdom = null, dong, role }) {
  const pos = scope === 'support' ? supportNpcSpot(kingdom, role && role.key) : townNpcSpot(dong, role && role.key);
  if (!pos || !role) return null;
  const art = scope === 'support' ? supportNpcArtOf(kingdom, role.key) : townNpcArtOf(role.key);
  const el = document.createElement('div');
  el.className = `ambient-npc-marker ${scope}-npc-marker` + (art ? ' npc-art' : '');
  el.innerHTML =
    `<div class="unit-inner">` +
      `<div class="name-tag"></div>` +
      `<div class="char-wrap">` +
        (art ? `<div class="char-png c-npc"></div>` : `<div class="npc-emoji">${role.icon}</div>`) +
      `</div>` +
    `</div>`;
  if (scope === 'support') {
    const K = KINGDOMS[kingdom] || {};
    if (K.color) el.style.setProperty('--npc-label-color', K.color);
  }
  // 2026-08-19: 역할마다 그림이 달라 진영 CSS가 아니라 개체에 직접 지정한다.
  if (art) el.style.setProperty('--npc-sheet', art.walk);
  const npc = {
    scope, kingdom, dong, kind: role.key, name: role.name, pos: pos.slice(), el,
    to: null, wait: Math.random() * TUNE.SAGE_PAUSE, talkAt: -1e9,
  };
  el.querySelector('.name-tag').textContent = npc.name;
  el.addEventListener('click', ev => blockAmbientNpcMapClick(ev, npc));
  npc.marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat(npc.pos).addTo(map);
  ambientNpcs.push(npc);
  return npc;
}
function spawnAllAmbientNpcs() {
  for (const k of Object.keys(KINGDOMS)) {
    const K = KINGDOMS[k];
    if (k === 'neutral' || !K.capital) continue;
    for (const role of SUPPORT_NPC_ROLES) spawnAmbientNpc({ scope: 'support', kingdom: k, dong: K.capital, role });
  }
  const perDongValue = typeof TUNE === 'object' ? (TUNE.TOWN_PER_DONG ?? 1) : 1;
  const perDong = Math.max(0, Math.round(Number(perDongValue) || 0));
  let kindIndex = 0;
  for (const dong of townDongNames()) {
    for (let i = 0; i < perDong; i++) {
      const role = TOWN_NPC_KINDS[kindIndex++ % TOWN_NPC_KINDS.length];
      spawnAmbientNpc({ scope: 'town', dong, role });
    }
  }
}
function clearAmbientNpcs() {
  resetNpcCue();
  for (const npc of ambientNpcs) npc.marker.remove();
  ambientNpcs = [];
  closeNpcTalk();
}
function spawnAllSages() {
  clearSages();
  const n = Math.max(0, Math.round(TUNE.SAGE_PER_KINGDOM));
  for (const k of Object.keys(KINGDOMS)) {
    if (k === 'neutral' || !KINGDOMS[k].capital) continue;
    npcHomeDong[k] = KINGDOMS[k].capital;
    for (let i = 0; i < n; i++) spawnSage(k, i);
  }
  spawnAllAmbientNpcs();
  initNpcCue();
}
/* 2026-08-23 — 본성이 함락되면 지원 NPC·도사는 적 땅 한복판에 남는다.
 * 아직 가진 성 중 점수가 가장 높고, 동점이면 잃은 본성에 가까운 동으로 통째로 물린다. */
function kingdomFallbackDong(k, from) {
  if (typeof guFaction !== 'function' || typeof GU_OFFICE !== 'object') return null;
  const mine = Object.keys(GU_OFFICE).filter(g => g !== '용산구' && guFaction(g) === k);
  if (!mine.length) return null;
  const score = g => (typeof GU_POINTS === 'object' ? (GU_POINTS[g] || 0) : 0);
  const base = from && GU_OFFICE[from] ? GU_OFFICE[from] : null;
  return mine.sort((a, b) => score(b) - score(a)
    || (base ? haversine(GU_OFFICE[a], base) - haversine(GU_OFFICE[b], base) : 0))[0];
}
/** 지금 빼앗긴 동이 이 나라 인물들의 현 거처인가 — 첫 피난처를 다시 잃을 때도 쓴다. */
function kingdomNpcHomeIs(k, dong) {
  return !!k && !!dong && npcHomeDong[k] === dong;
}
/** 한 국의 지원 NPC·도사를 남은 성으로 옮긴다. 옮길 성이 없으면 지도에서 내린다. */
function relocateKingdomNpcs(k, from = null) {
  const dong = kingdomFallbackDong(k, from);
  if (dong) npcHomeDong[k] = dong;
  else delete npcHomeDong[k];
  let moved = 0;
  for (const npc of ambientNpcs) {
    if (npc.scope !== 'support' || npc.kingdom !== k) continue;
    if (!dong) { npc.marker.remove(); npc.gone = true; continue; }
    const p = spreadAmbientNpcSpot(dong, GU_OFFICE[dong], 150, 420, `${k}:${npc.kind}`);
    if (!p) continue;
    npc.dong = dong; npc.pos = p.slice(); npc.to = null; npc.wait = TUNE.SAGE_PAUSE;
    npc.marker.setLngLat(p); moved++;
  }
  for (const s of sages) {
    if (s.kingdom !== k) continue;
    if (!dong) { s.marker.remove(); s.gone = true; continue; }
    const p = spreadAmbientNpcSpot(dong, GU_OFFICE[dong], 120, 280, `${k}:sage${s.idx || 0}`);
    if (!p) continue;
    s.dong = dong; s.pos = p.slice(); s.to = null; s.wait = TUNE.SAGE_PAUSE; s.fleeing = false;
    s.marker.setLngLat(p); moved++;
  }
  ambientNpcs = ambientNpcs.filter(npc => !npc.gone);
  sages = sages.filter(s => !s.gone);
  if (dong && moved) {
    log(`🏳 ${KINGDOMS[k].label.split(' ')[0]}군의 인물 ${moved}명이 ${dongShort(dong)}으로 물러났습니다`, 't-info');
  }
  return moved;
}
function clearSages() {
  for (const s of sages) s.marker.remove();
  sages = [];
  npcHomeDong = {};
  mobTalkReadyAt = 0;
  clearAmbientNpcs();
  sageClearBuffs();
}

/* ---------- 축복 ---------- */
function sageClearBuffs() {
  sageBuffUntil = 0;
  if (!player) return;
  for (const f of SAGE_FIELDS) player[f] = 1;
}
/** 축복 하나를 새로 건다 — **한 번에 하나만.** 셋을 겹쳐 쌓으면 '도사 순례'가 최적 플레이가
 *  되어 전선에서 멀어진다. 새로 받으면 앞의 것을 덮는다(지속시간도 다시 찬다). */
function sageBless(s) {
  if (!player || player.state === 'dead') return;
  const b = SAGE_BUFFS[Math.floor(Math.random() * SAGE_BUFFS.length)];
  for (const f of SAGE_FIELDS) player[f] = 1;
  player[b.field] = 1 + TUNE[b.tune];
  sageBuffUntil = gameTime + TUNE.SAGE_BUFF_TIME;
  s.metAt = gameTime;
  const pct = pctUp(1 + TUNE[b.tune]); // ⚠ pctUp 은 **배수**를 받는다 — 0.05 를 그대로 주면 "+-95%"
  log(`${b.icon} [${s.name}]의 축복 — ${b.name} ${pct} (${Math.round(TUNE.SAGE_BUFF_TIME)}초)`, 't-win');
  floatText(player.pos, `${b.icon} ${b.name} ${pct}`, true);
  sageHealMotion(s);
  if (typeof questTourEvent === 'function') questTourEvent('sage');
}
/** 치유 동작 1회 재생 — 축복이 **화면에 보이게** 하는 자리. 그림이 없는 개체면 조용히 지나간다.
 *  병사의 strike 관용구와 같다: 클래스를 뗐다가 리플로우로 애니메이션을 되감아 다시 건다. */
function sageHealMotion(s) {
  const w = s.el && s.el.querySelector('.char-wrap');
  if (!w || !s.el.classList.contains('sage-art')) return;
  w.classList.remove('healing');
  void w.offsetWidth;          // 리플로우 — 이게 없으면 연속 축복 때 두 번째가 안 돈다
  w.classList.add('healing');
  setTimeout(() => w.classList.remove('healing'), 1000); // CSS 재생시간과 같게 (.9s + 여유)
}
function tickSageBuff() { // 만료 처리 — 여기가 축복이 꺼지는 **유일한** 자리다
  if (!sageBuffUntil || gameTime < sageBuffUntil) return;
  sageClearBuffs();
  log('🌫 도사의 축복이 걷혔습니다', 't-info');
}

/* ---------- 말 걸기 (클릭) ---------- */
function townNpcTune(key, fallback) {
  const raw = typeof TUNE === 'object' ? (TUNE[key] ?? fallback) : fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
function townNpcPick(pool, rng = Math.random) {
  return pool.length ? pool[Math.min(pool.length - 1, Math.floor(Math.max(0, rng()) * pool.length))] : null;
}
function townNpcGiftTier(rng = Math.random) {
  const rate = Math.max(0, Math.min(1, townNpcTune('NPC_GIFT_MID_RATE', 0.25)));
  return rng() < rate ? 3 : 1;
}
function townNpcPotionPool(kind, tier) {
  if (typeof POTION_DEFS === 'undefined') return [];
  if (kind === 'farmer') return POTION_DEFS.filter(d => d.cat === 'buff' && itemTier(d) === tier && !d.recruitPct && !d.mp);
  const ids = kind === 'peach' ? ['dried_peach', 'fresh_peaches'] : ['mp_potion_s', 'mp_potion_m'];
  return ids.map(id => POTION_BY_ID[id]).filter(d => d && itemTier(d) === tier);
}
function townNpcSmithPool(tier, type) {
  if (![1, 3].includes(tier) || typeof UNIQUE_ITEMS === 'undefined') return [];
  /* 2026-08-22 — 공용 장비만 남기면 선물 폭이 좁아지므로 병종 무기도 허용하되 상점과 같은 호환 판정을 통과시킨다. */
  return UNIQUE_ITEMS.filter(d => itemTier(d) === tier && itemUsable(d, type));
}
function townNpcGiftResult(npc, d, usePotion, icon) {
  if (!d) return { success: false, itemId: null, giftText: '선물을 준비하지 못했습니다.' };
  const added = usePotion ? addPotion(d.id, 1) > 0 : bagAdd(d.id, 1);
  if (!added) return { success: false, itemId: d.id, giftText: '🎒 짐이 가득 찼습니다.' };
  const itemIcon = icon || d.icon || '🎁';
  return { success: true, itemId: d.id, giftText: `${itemIcon} ${d.name}${josa(d.name, '을', '를')} 받았습니다.` };
}
function townNpcGiveGift(npc, rng = Math.random) {
  const kind = TOWN_NPC_GIFT_KIND[npc.kind];
  let result = { success: false, itemId: null, giftText: '선물을 준비하지 못했습니다.' };
  if (kind === 'gold') {
    const lo = Math.round(townNpcTune('NPC_GOLD_MIN', 1));
    const hi = Math.max(lo, Math.round(townNpcTune('NPC_GOLD_MAX', 3)));
    const roll = Math.min(0.999999999, Math.max(0, rng()));
    const gold = lo + Math.floor(roll * (hi - lo + 1));
    player.gold += gold;
    result = { success: true, itemId: null, gold, giftText: `🪙 군자금 ${gold}냥을 받았습니다.` };
  } else if (kind === 'fish') {
    result = townNpcGiftResult(npc, POTION_BY_ID.dried_rockfish, true, '🐟');
  } else if (kind === 'meat') {
    // 2026-08-24 — 생고기 재료 대신 바로 사용할 수 있는 고기 버프를 물약칸에 넣는다.
    result = townNpcGiftResult(npc, POTION_BY_ID[BUTCHER_GIFT_ID], true, '🥓');
  } else {
    const tier = townNpcGiftTier(rng);
    const pool = kind === 'equipment' ? townNpcSmithPool(tier, player.type) : townNpcPotionPool(kind, tier);
    result = townNpcGiftResult(npc, townNpcPick(pool, rng), kind !== 'equipment',
      kind === 'peach' ? '🍑' : kind === 'mp' ? '🧪' : kind === 'equipment' ? '🛡' : '🎁');
    result.tier = tier;
  }
  if (result.success) {
    log(`🎁 [${npc.name}] ${result.giftText}`, 't-win');
    floatText(player.pos, result.gold ? `+${result.gold}냥` : result.giftText.replace(/ 받았습니다\.$/, ''), true);
    if (typeof updateHUD === 'function') updateHUD();
    if (typeof renderInventory === 'function') renderInventory();
  } else {
    log(`🎒 [${npc.name}] ${result.giftText}`, 't-info');
  }
  return result;
}
function townNpcTalk(npc, rng = Math.random) {
  if (!player || player.state === 'dead' || !npc || npc.scope !== 'town') return false;
  const range = Math.max(1, townNpcTune('TOWN_NPC_TALK_R', 90));
  const d = haversine(player.pos, npc.pos);
  if (d > range) {
    log(`💬 [${npc.name}] 이 너무 멉니다 (${Math.round(d)}m — ${Math.round(range)}m 안으로)`, 't-info');
    return false;
  }
  const cd = Math.max(0, townNpcTune('TOWN_NPC_TALK_CD', 180));
  const cooling = gameTime - npc.talkAt < cd;
  const ownLand = typeof onOwnLand === 'function' ? onOwnLand(npc.pos) : true;
  const lines = !ownLand ? TOWN_NPC_FOREIGN_LINES
    : cooling ? TOWN_NPC_WAIT_LINES : (TOWN_NPC_LINES[npc.kind] || ['…']);
  const line = townNpcPick(lines, rng) || '…';
  let giftText = '';
  if (!cooling && ownLand) {
    npc.talkAt = gameTime;
    giftText = townNpcGiveGift(npc, rng).giftText;
  }
  showNpcNarration(npc, line, false);
  openNpcTalk({ actor: npc, name: npc.name,
    icon: (TOWN_NPC_KINDS.find(r => r.key === npc.kind) || {}).icon, line, giftText,
    portraitSheet: (townNpcArtOf(npc.kind) || {}).walk || '' });
  return true;
}
/** 2026-08-25 — 지원 NPC는 선물 없이, 대사표가 채워졌을 때만 대화한다. */
function supportNpcTalk(npc, rng = Math.random) {
  if (!player || player.state === 'dead' || !npc || npc.scope !== 'support') return false;
  const range = Math.max(1, townNpcTune('SUPPORT_NPC_TALK_R', 90));
  const d = haversine(player.pos, npc.pos);
  if (d > range) {
    log(`💬 [${npc.name}] 이 너무 멉니다 (${Math.round(d)}m — ${Math.round(range)}m 안으로)`, 't-info');
    return false;
  }
  const mine = npc.kingdom === playerKingdom;
  const pool = mine ? (SUPPORT_NPC_LINES[npc.kind] || []) : SUPPORT_NPC_FOREIGN_LINES;
  const line = townNpcPick(pool, rng);
  if (!line) return false;
  const cd = Math.max(0, townNpcTune('SUPPORT_NPC_TALK_CD', 90));
  if (gameTime - npc.talkAt < cd) return false;
  npc.talkAt = gameTime;
  showNpcNarration(npc, line, false);
  openNpcTalk({ actor: npc, name: npc.name,
    icon: (SUPPORT_NPC_ROLES.find(r => r.key === npc.kind) || {}).icon, line,
    portraitSheet: (supportNpcArtOf(npc.kingdom, npc.kind) || {}).walk || '' });
  return true;
}
function sageTalk(s) {
  if (!player || player.state === 'dead') return;
  const d = haversine(player.pos, s.pos);
  if (d > TUNE.SAGE_TALK_R) {
    log(`🧙 [${s.name}] 이 너무 멉니다 (${Math.round(d)}m — ${TUNE.SAGE_TALK_R}m 안으로)`, 't-info');
    return;
  }
  if (s.kingdom !== playerKingdom) {
    // 적국 도사는 말을 섞지 않는다. 다가간 것만으로도 달아난다(잡을 수 없다 — 사용자 결정)
    s.fleeing = true; s.to = null; s.wait = 0;
    log(`🧙 [${s.name}] 이(가) 소매를 떨치고 달아납니다 — 적국의 도사입니다`, 't-battle');
    return;
  }
  if (gameTime - s.talkAt < TUNE.SAGE_TALK_CD) {
    const left = Math.ceil(TUNE.SAGE_TALK_CD - (gameTime - s.talkAt));
    // 2026-08-25 — 대기 중에도 창은 띄운다. 눌렀는데 아무 일도 없으면 고장으로 보인다.
    openNpcTalk({ actor: s, name: s.name, icon: '🧙',
      line: '노잣돈은 아까 주지 않았나.', art: sageTalkArtOf(s) });
    log(`🧙 [${s.name}] "노잣돈은 아까 주지 않았나." (${left}초 뒤 다시)`, 't-info');
    return;
  }
  s.talkAt = gameTime;
  const lo = Math.round(TUNE.SAGE_TALK_GOLD_MIN), hi = Math.round(TUNE.SAGE_TALK_GOLD_MAX);
  const gold = lo + Math.floor(Math.random() * (Math.max(lo, hi) - lo + 1));
  player.gold += gold;
  log(`🧙 [${s.name}] 이(가) 노잣돈 ${gold}냥을 쥐여 줍니다`, 't-win');
  floatText(player.pos, `+${gold}냥`, true);
  // 2026-08-25 — 대사는 접근 말풍선과 같은 표를 순서대로 쓴다(sageLineFor).
  const line = sageLineFor(s) || '…';
  openNpcTalk({ actor: s, name: s.name, icon: '🧙', line,
    art: sageTalkArtOf(s), giftText: `노잣돈 ${gold}냥을 받았소.` });
  if (typeof updateHUD === 'function') updateHUD();
}

/** 2026-08-25 — 장군은 선물도 노잣돈도 없이 대사만 준다. 적국 장군과는 말을 섞지 않는다(도사와 같은 규칙). */
function heroTalkRange() {
  const n = Number(typeof TUNE === 'object' ? (TUNE.HERO_TALK_R ?? 130) : 130);
  return Math.max(1, Number.isFinite(n) ? n : 130);
}
function heroTalkable(h) {
  if (!isHeroActor(h)) return false;
  if (h.state === 'dead' || h.state === 'battle' || h.state === 'retreat') return false;
  if (h.kingdom !== playerKingdom) return false;
  return heroLinePool(h).length > 0;
}
function heroTalk(h) {
  if (!player || player.state === 'dead' || !heroTalkable(h)) return false;
  const range = heroTalkRange();
  const d = haversine(player.pos, h.pos);
  if (d > range) {
    log(`💬 [${h.name}] 이 너무 멉니다 (${Math.round(d)}m — ${Math.round(range)}m 안으로)`, 't-info');
    return false;
  }
  const cd = Math.max(0, Number(typeof TUNE === 'object' ? (TUNE.HERO_TALK_CD ?? 90) : 90));
  if (gameTime - (Number.isFinite(h.heroTalkAt) ? h.heroTalkAt : -1e9) < cd) return false;
  const line = heroLineFor(h);
  if (!line) return false;
  h.heroTalkAt = gameTime;
  showNpcNarration(h, line, false);
  openNpcTalk({ actor: h, name: h.name, icon: '⚔', line, art: heroTalkArtOf(h) });
  return true;
}

/* ---------- 틱 ---------- */
function tickSages(gdt) {
  tickAmbientNpcs(gdt);
  tickSageBuff();
  tickMobTalk();
  if (!sages.length) return;
  const wander = BASE_SPEED * TUNE.SAGE_SPEED * gdt;
  const flee = BASE_SPEED * TUNE.SAGE_FLEE_SPEED * gdt;
  const alive = player && player.state !== 'dead';
  for (const s of sages) {
    const dP = alive ? haversine(s.pos, player.pos) : Infinity;
    if (alive) tickNpcNarration(s, 'sage', dP);

    // ① 적국 도사 — 다가오면 달아난다. 붙잡을 방법은 없다(전투 대상이 아니다).
    if (s.kingdom !== playerKingdom) {
      if (dP < TUNE.SAGE_FLEE_R) s.fleeing = true;
      else if (dP > TUNE.SAGE_FLEE_R * 2.5) s.fleeing = false;
      if (s.fleeing && alive) {
        // 플레이어 반대 방향 — 단, **본진 안으로만.** 밖으로 나가면 본진 안쪽으로 꺾는다
        // (도망은 가장 급한 상황이라, 여기가 빠지면 쫓기다 동맹성으로 흘러나간다)
        const away = bearingBetween(player.pos, s.pos);
        let np = offsetPoint(s.pos, flee, away);
        if (!sageLandOK(s.kingdom, np)) {
          const home = sageSpot(s.kingdom);
          np = home ? offsetPoint(s.pos, flee, bearingBetween(s.pos, home)) : s.pos;
        }
        sageMove(s, np);
        continue;
      }
    } else {
      // ② 아군 도사 — 다가가면 축복. 같은 도사에게는 쿨다운 뒤에 다시 받는다.
      if (alive && dP < TUNE.SAGE_MEET_R && gameTime - s.metAt >= TUNE.SAGE_MEET_CD) sageBless(s);
    }

    // ③ 배회 — **지금 자리 근처**(SAGE_STEP 반경)로 느긋하게.
    //   ⚠ sageSpot(영지 전체에서 뽑기)을 쓰면 목적지가 몇 km 밖 다른 동이 나와, 직선 이동이
    //     한강·남의 영지를 그대로 밟고 지나간다(페이블 감사). 근처 걸음은 양 끝이 다 자기
    //     땅이라 그럴 일이 사실상 없다. 영지 전체 뽑기는 스폰·귀환(sageSpot)에만 남긴다.
    if (s.wait > 0) { s.wait -= gdt; s.el.classList.remove('walking'); continue; }
    if (!s.to) {
      for (let t = 0; t < 12 && !s.to; t++) {
        const p = offsetPoint(s.pos, 60 + Math.random() * TUNE.SAGE_STEP, Math.random() * 360);
        if (sageLandOK(s.kingdom, p)) s.to = p;   // 본진만 — 동맹성으로는 걸어 나가지 않는다
      }
      if (!s.to) { s.wait = TUNE.SAGE_PAUSE; continue; } // 사방이 막힌 자리 — 쉬었다 다시
    }
    if (haversine(s.pos, s.to) <= wander) {
      s.pos = s.to.slice(); s.to = null;
      s.wait = TUNE.SAGE_PAUSE * (0.5 + Math.random());
      s.el.classList.remove('walking');
      s.marker.setLngLat(s.pos);
      continue;
    }
    sageMove(s, offsetPoint(s.pos, wander, bearingBetween(s.pos, s.to)));
  }
}
function sageMove(s, np) {
  const prev = s.pos.slice();
  s.pos = np;
  s.el.classList.add('walking');
  // 2026-08-14: 투영 노이즈를 버리고 수비대·영웅과 같은 방향 잠금을 쓴다.
  applyMarchFlip(s, screenXOf(s.pos) - screenXOf(prev));
  s.marker.setLngLat(s.pos);
}

function ambientNpcLandOK(npc, p) {
  if (nearHanRiver(p) || typeof guAt !== 'function') return false;
  const dong = npc.dong;
  return !!dong && guAt(p) === dong;
}
/* 2026-08-25 — 마커를 정확히 겨냥하지 않아도 가장 가까운 NPC에게 말을 걸게 한다. */
function npcTalkRangeOf(actor) {
  if (!actor) return 0;
  if (actor.scope === 'town') return Math.max(1, townNpcTune('TOWN_NPC_TALK_R', 90));
  if (actor.scope === 'support') return Math.max(1, townNpcTune('SUPPORT_NPC_TALK_R', 90));
  if (isHeroActor(actor)) return heroTalkRange();
  const sageRange = typeof TUNE === 'object' ? (TUNE.SAGE_TALK_R ?? 130) : 130;
  const n = Number(sageRange);
  return Math.max(1, Number.isFinite(n) ? n : 130);
}
/** 2026-08-25 — 대사 없는 지원 NPC는 눌리지 않는 단추가 뜨지 않게 숨긴다. */
function npcHasLine(actor) {
  if (isHeroActor(actor)) return heroTalkable(actor);
  if (!actor || actor.scope !== 'support') return true;
  const mine = actor.kingdom === playerKingdom;
  const pool = mine ? (SUPPORT_NPC_LINES[actor.kind] || []) : SUPPORT_NPC_FOREIGN_LINES;
  return pool.length > 0;
}
function nearestTalkableNpc() {
  if (!player || player.state === 'dead') return null;
  let best = null;
  let bestD = Infinity;
  const consider = (actor) => {
    if (!actor || !Array.isArray(actor.pos) || !actor.el) return;
    if (isHeroActor(actor) && !heroTalkable(actor)) return;
    if (actor.kingdom && SAGE_SHEETS[actor.kingdom] && actor.scope === undefined
        && actor.kingdom !== playerKingdom) return;
    if (!npcHasLine(actor)) return;
    const d = haversine(player.pos, actor.pos);
    if (d <= npcTalkRangeOf(actor) && d < bestD) {
      best = actor;
      bestD = d;
    }
  };
  for (const npc of ambientNpcs) consider(npc);
  for (const s of sages) consider(s);
  for (const k of Object.keys(heroes)) consider(heroes[k]);
  for (const k of Object.keys(capitalHeroes)) consider(capitalHeroes[k]);
  return best;
}
function npcTalkTo(actor) {
  if (!actor) return false;
  if (actor.scope === 'town') return townNpcTalk(actor);
  if (actor.scope === 'support') return supportNpcTalk(actor);
  if (isHeroActor(actor)) return heroTalk(actor);
  sageTalk(actor);
  return true;
}
function tickNpcCue() {
  const cue = document.getElementById('npc-cue');
  if (!cue) return;
  const blocked = typeof gameplayInputBlocked === 'function' && gameplayInputBlocked();
  const next = blocked ? null : nearestTalkableNpc();
  if (npcCueTarget && npcCueTarget !== next && npcCueTarget.el) {
    npcCueTarget.el.classList.remove('talk-ready');
  }
  npcCueTarget = next;
  if (!next) {
    cue.classList.add('hidden');
    return;
  }
  next.el.classList.add('talk-ready');
  cue.textContent = `💬 ${next.name} (F)`;
  const px = map.project(next.pos);
  cue.style.left = `${Math.round(px.x)}px`;
  cue.style.top = `${Math.round(px.y - 74)}px`;
  cue.classList.remove('hidden');
}
function npcCueClick(ev) {
  if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
  npcTalkTo(npcCueTarget);
}
function npcCueKeydown(ev) {
  if (ev.code !== 'KeyF' || ev.ctrlKey || ev.altKey || ev.metaKey) return;
  const target = ev.target;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
  if (typeof gameplayInputBlocked === 'function' && gameplayInputBlocked()) return;
  if (!npcCueTarget) return;
  ev.preventDefault();
  npcTalkTo(npcCueTarget);
}
function initNpcCue() {
  const cue = document.getElementById('npc-cue');
  if (!cue || cue.dataset.bound === '1') return;
  cue.dataset.bound = '1';
  cue.addEventListener('click', npcCueClick);
  document.addEventListener('keydown', npcCueKeydown);
}
/** 2026-08-25 — NPC를 다시 배치할 때 전역 키 리스너와 강조 상태도 함께 정리한다. */
function resetNpcCue() {
  if (npcCueTarget && npcCueTarget.el) npcCueTarget.el.classList.remove('talk-ready');
  npcCueTarget = null;
  const cue = document.getElementById('npc-cue');
  if (cue) {
    cue.classList.add('hidden');
    if (typeof cue.removeEventListener === 'function') cue.removeEventListener('click', npcCueClick);
    delete cue.dataset.bound;
  }
  if (typeof document.removeEventListener === 'function') {
    document.removeEventListener('keydown', npcCueKeydown);
  }
}
function tickAmbientNpcs(gdt) {
  tickNpcCue();
  if (npcTalkActor && player && Array.isArray(npcTalkActor.pos)) {
    const close = npcTalkRangeOf(npcTalkActor)
      * Math.max(1, townNpcTune('TOWN_NPC_TALK_CLOSE_MUL', 1.4));
    if (player.state === 'dead' || haversine(player.pos, npcTalkActor.pos) > close) closeNpcTalk();
  }
  if (!ambientNpcs.length) return;
  const step = BASE_SPEED * TUNE.SAGE_SPEED * gdt;
  for (const npc of ambientNpcs) {
    if (npc.wait > 0) { npc.wait -= gdt; npc.el.classList.remove('walking'); continue; }
    if (!npc.to) {
      for (let t = 0; t < 12 && !npc.to; t++) {
        const p = offsetPoint(npc.pos, 60 + Math.random() * TUNE.SAGE_STEP, Math.random() * 360);
        if (ambientNpcLandOK(npc, p)) npc.to = p;
      }
      if (!npc.to) { npc.wait = TUNE.SAGE_PAUSE; continue; }
    }
    if (haversine(npc.pos, npc.to) <= step) {
      npc.pos = npc.to.slice(); npc.to = null;
      npc.wait = TUNE.SAGE_PAUSE * (0.5 + Math.random());
      npc.el.classList.remove('walking');
      npc.marker.setLngLat(npc.pos);
      continue;
    }
    const prev = npc.pos.slice();
    const next = offsetPoint(npc.pos, step, bearingBetween(npc.pos, npc.to));
    if (!ambientNpcLandOK(npc, next)) {
      npc.to = null; npc.wait = TUNE.SAGE_PAUSE;
      npc.el.classList.remove('walking');
      continue;
    }
    npc.pos = next;
    npc.el.classList.add('walking');
    applyMarchFlip(npc, screenXOf(npc.pos) - screenXOf(prev));
    npc.marker.setLngLat(npc.pos);
  }
}

/* 소속이 바뀌면 아군/적국 판정이 통째로 뒤집힌다 — 표식과 걸려 있던 축복을 다시 맞춘다.
 * (loop.js 가 주소 변경 후에 부른다. 안 부르면 적국 도사가 계속 아군 색으로 남는다) */
function refreshSages() {
  for (const s of sages) {
    s.el.classList.toggle('sage-ally', s.kingdom === playerKingdom);
    s.fleeing = false;
  }
  sageClearBuffs();
}
